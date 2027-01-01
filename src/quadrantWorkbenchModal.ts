import { Modal, Notice, setIcon } from "obsidian";
import { consumeEditorEscape } from "./editor/escape";
import { openAnchoredEditor, placeFixed, type AnchoredEditor } from "./editor/floating";
import { SnapshotHistory } from "./editor/snapshotHistory";
import { EditorModalHost, type EditorModalOptions } from "./editor/modalHost";
import { createFooter, setEditorTitle, updateEditorTitle } from "./editor/shell";
import { hitQuadrantSvg, quadrantDataToUser, quadrantPlotRect, quadrantUserToData, type QuadrantPlotRect } from "./editor/quadrantSvgAdapter";
import { SvgStage } from "./editor/svgStage";
import { renderPartialSafetyBanner, scanPreservedReferences } from "./editor/partialBanner";
import { formatQuadrant, nudgeQuadrant, quadrantKeyboardDelta, parseQuadrantTemplate, serializeQuadrant, type QuadrantHeaderKey, type QuadrantParseResult, type QuadrantRow } from "./quadrantModel";
import { QUADRANT_SPEC } from "./formSpec";
import { detectKind } from "./dataModel";
import { saveFailureMessage, type SaveOutcome } from "./editSession";
import { t } from "./i18n";
import { showToast } from "./toast";

interface QuadrantWorkbenchOptions extends EditorModalOptions {
	source: string;
	initial?: QuadrantParseResult;
	onSave(source: string): Promise<SaveOutcome>;
}

interface DragOverlay {
	circle: SVGCircleElement;
	horizontal: SVGLineElement;
	vertical: SVGLineElement;
	badge: SVGRectElement;
	text: SVGTextElement;
}

const SVG_NS = "http://www.w3.org/2000/svg";
const POINT_FIELDS = () => [
	["label", t("点位名称")], ["x", "X"], ["y", "Y"], ["radius", t("点大小")],
	["color", t("点颜色")], ["strokeColor", t("描边颜色")], ["strokeWidth", t("描边粗细")],
] as const;

export class QuadrantWorkbenchModal extends Modal {
	private host: EditorModalHost | null = null;
	private stage: SvgStage | null = null;
	private template!: QuadrantParseResult["template"];
	private header!: Record<QuadrantHeaderKey, string>;
	private rows: QuadrantRow[] = [];
	private unknown: QuadrantParseResult["issues"] = [];
	private pointLines: number[] = [];
	private titleInput!: HTMLInputElement;
	private saveButton!: HTMLButtonElement;
	private drawerTitle!: HTMLElement;
	private addButton!: HTMLButtonElement;
	private saving = false;
	private dirty = false;
	private baseline = "";
	private draft: string;
	private selectedKey: string | null = null;
	private anchoredEditor: AnchoredEditor | null = null;
	private dragOverlay: DragOverlay | null = null;
	private inspector!: HTMLElement;
	private bannerHost!: HTMLElement;
	private drawer!: HTMLElement;
	private drawerInput!: HTMLTextAreaElement;
	private status!: HTMLElement;
	private undoButton!: HTMLButtonElement;
	private redoButton!: HTMLButtonElement;
	private sourceButton!: HTMLButtonElement;
	private readonly history = new SnapshotHistory(60);

	constructor(private readonly options: QuadrantWorkbenchOptions) {
		super(options.app);
		const parsed = options.initial ?? parseQuadrantTemplate(options.source);
		this.loadModel(parsed);
		this.draft = this.baseline = options.source;
		this.history.reset(this.draft);
	}

	close(): void {
		if (this.host) this.host.runtime.requestClose();
		else super.close();
	}

	onOpen(): void {
		this.modalEl.addClass("pg-modal", "pg-workbench", "pg-quad-workbench");
		this.host = new EditorModalHost(this.options, {
			modalEl: this.modalEl,
			closeNative: () => super.close(),
			isDirty: () => this.dirty,
			save: () => this.save(),
			skin: { decorateOnOpen: true, clearOnClose: true },
			size: { width: "min(1280px, 96vw)", height: "min(900px, 94vh)", minWidthForRatio: 900, minHeightForRatio: 700 },
			getExport: () => ({ source: this.draft, svgEl: this.stage?.currentSvg ?? null }),
		});
		setEditorTitle(this, t("四象限"));
		this.contentEl.empty();
		this.buildToolbar();
		this.bannerHost = this.contentEl.createDiv({ cls: "pg-quad-banner-host" });
		this.buildBanner();
		const body = this.contentEl.createDiv({ cls: "pg-quad-workbench-body" });
		const stageWrap = body.createDiv({ cls: "pg-quad-stage-wrap" });
		this.stage = new SvgStage({
			container: stageWrap,
			runtime: this.host.runtime,
			pele: this.options.pele,
			source: this.draft,
			onBlankClick: () => this.selectPoint(null),
		});
		this.stage.root.tabIndex = -1;
		this.stage.root.addEventListener("pointerdown", this.onStagePointerDown, true);
		this.stage.root.addEventListener("dblclick", this.onStageDoubleClick);
		this.inspector = body.createDiv({ cls: "pg-quad-inspector" });
		this.status = this.contentEl.createDiv({ cls: "pg-quad-status", attr: { role: "status" } });
		this.drawer = this.contentEl.createDiv({ cls: "pg-quad-source-drawer", attr: { hidden: "" } });
		this.drawerTitle = this.drawer.createEl("h3", { text: t("源码抽屉") });
		this.drawerInput = this.drawer.createEl("textarea", { attr: { "aria-label": t("Mermaid 源码") } });
		this.drawerInput.value = this.draft;
		this.drawerInput.wrap = "off";
		this.drawerInput.addEventListener("input", this.onSourceInput);
		this.drawerInput.addEventListener("blur", () => this.commitSourceInput());
		const footer = createFooter(this.contentEl, [
			...this.host.sourceActions(),
			{ label: t("还原"), onClick: () => this.revert() },
			{ label: t("放弃"), onClick: () => this.close() },
			this.host.exportAction(),
			this.host.saveAction("pg-quad-save"),
		]);
		this.saveButton = footer.querySelector<HTMLButtonElement>(".pg-quad-save")!;
		this.refreshStatus();
		this.installKeys();
		this.renderInspector();
		this.updateHistoryButtons();
		this.host.runtime.onDispose(() => {
			this.stage?.root.removeEventListener("pointerdown", this.onStagePointerDown, true);
			this.stage?.root.removeEventListener("dblclick", this.onStageDoubleClick);
			this.drawerInput.removeEventListener("input", this.onSourceInput);
			this.anchoredEditor?.dismiss();
			this.clearDragOverlay();
		});
	}

	onClose(): void {
		this.host?.runtime.dispose();
		this.host = null;
		this.stage = null;
		this.contentEl.empty();
	}

	onEscapeKey(event: KeyboardEvent): void {
		const consumed = consumeEditorEscape(event, [
			() => this.stage?.cancelGesture() ?? false,
			() => {
				if (!this.anchoredEditor) return false;
				this.anchoredEditor.dismiss(true);
				return true;
			},
			() => {
				const active = this.modalEl.ownerDocument.activeElement as HTMLElement | null;
				if (!active || !this.modalEl.contains(active) || !active.matches("input, textarea, select, [contenteditable=true]")) return false;
				active.blur();
				return true;
			},
		]);
		if (consumed) {
			event.preventDefault();
			event.stopPropagation();
			return;
		}
		event.preventDefault();
		this.close();
	}

	private buildToolbar(): void {
		const toolbar = this.contentEl.createDiv({ cls: "pg-quad-toolbar" });
		this.titleInput = this.host!.createTitleSlot(toolbar, {
			value: this.header.title,
			placeholder: t("需求优先级"),
			onChange: (value) => {
				this.header.title = value;
				this.commitModelChange();
			},
		});
		const actions = toolbar.createDiv({ cls: "pg-quad-toolbar-actions" });
		this.undoButton = actions.createEl("button", { cls: "clickable-icon pg-icon", attr: { title: t("撤销"), "aria-label": t("撤销") } });
		setIcon(this.undoButton, "undo-2");
		this.undoButton.addEventListener("click", () => this.undo());
		this.redoButton = actions.createEl("button", { cls: "clickable-icon pg-icon", attr: { title: t("重做"), "aria-label": t("重做") } });
		setIcon(this.redoButton, "redo-2");
		this.redoButton.addEventListener("click", () => this.redo());
		this.addButton = actions.createEl("button", { cls: "pg-mini", text: t("添加点") });
		this.addButton.addEventListener("click", () => this.addPoint(0.5, 0.5));
		const fit = actions.createEl("button", { cls: "pg-mini", text: t("适配") });
		fit.addEventListener("click", () => this.stage?.zoomFit());
		const reset = actions.createEl("button", { cls: "pg-mini", text: t("重置缩放") });
		reset.addEventListener("click", () => this.stage?.zoomReset());
		this.sourceButton = actions.createEl("button", { cls: "pg-mini", text: t("代码抽屉") });
		this.sourceButton.setAttribute("aria-expanded", "false");
		this.sourceButton.addEventListener("click", () => this.toggleDrawer());
		toolbar.createSpan({ cls: "pg-quad-toolbar-hint", text: t("拖动平移，滚轮缩放，双击点位编辑，双击空白添加点。") });
	}

	private buildBanner(): void {
		this.bannerHost.replaceChildren();
		if (this.unknown.length) {
			renderPartialSafetyBanner(this.bannerHost, {
				unknown: this.unknown,
				onOpenSource: () => {
					this.toggleDrawer(true);
					this.highlightLine(this.unknown[0]?.line);
				},
			});
		}
	}

	private renderInspector(): void {
		this.inspector.replaceChildren();
		if (this.selectedKey) {
			const row = this.rows.find((item) => item.__key === this.selectedKey);
			if (row) {
				this.inspector.createEl("h3", { text: t("点位属性") });
				const fields = this.inspector.createDiv({ cls: "pg-quad-inspector-fields" });
				for (const [key, label] of POINT_FIELDS()) {
					this.appendInput(fields, label, row[key], (value) => {
						if (key === "label" && value !== row.label) this.warnPreservedReferences(row.label);
						row[key] = value;
						this.commitModelChange();
						if (key === "x" || key === "y") quadrant.value = String(this.quadrantOf(row));
					}, key === "label" ? "is-wide" : "");
				}
				const quadrant = fields.createEl("select", { cls: "pg-input is-wide", attr: { "aria-label": t("所属象限") } });
				for (let index = 1; index <= 4; index += 1) {
					quadrant.createEl("option", { value: String(index), text: String(this.header[`q${index}` as QuadrantHeaderKey] || index) });
				}
				quadrant.value = String(this.quadrantOf(row));
				quadrant.addEventListener("change", () => {
					const coordinates: Record<string, [number, number]> = { "1": [0.75, 0.75], "2": [0.25, 0.75], "3": [0.25, 0.25], "4": [0.75, 0.25] };
					const [x, y] = coordinates[quadrant.value] ?? [0.5, 0.5];
					row.x = formatQuadrant(x);
					row.y = formatQuadrant(y);
					this.commitModelChange();
					this.renderInspector();
				});
				const remove = this.inspector.createEl("button", { cls: "pg-mini", text: t("删除点位") });
				remove.addEventListener("click", () => this.deletePoint(row));
				const back = this.inspector.createEl("button", { cls: "pg-mini", text: t("点位列表") });
				back.addEventListener("click", () => this.selectPoint(null));
				return;
			}
		}
		this.inspector.createEl("h3", { text: t("点位列表") });
		const list = this.inspector.createEl("ul", { cls: "pg-quad-list" });
		for (const row of this.rows) {
			const item = list.createEl("li");
			const button = item.createEl("button", { cls: "pg-mini", text: `${row.label}  [${row.x}, ${row.y}]` });
			button.addEventListener("click", () => this.selectPoint(row.__key));
		}
		this.inspector.createEl("h3", { text: t("图表与四象限轴配置") });
		const fields = this.inspector.createDiv({ cls: "pg-quad-inspector-fields" });
		for (const field of QUADRANT_SPEC.fields) {
			if (field.key === "title" || field.type === "rows") continue;
			const key = field.key as QuadrantHeaderKey;
			this.appendInput(fields, field.label, this.header[key], (value) => {
				this.header[key] = value;
				this.commitModelChange();
			});
		}
	}

	private appendInput(parent: HTMLElement, label: string, value: string, onChange: (value: string) => void, extraClass = ""): HTMLInputElement {
		const wrap = parent.createDiv({ cls: `pg-quad-inspector-field ${extraClass}`.trim() });
		wrap.createEl("label", { cls: "pg-label", text: label });
		const input = wrap.createEl("input", { cls: "pg-input", type: "text" });
		input.setAttribute("aria-label", label);
		input.value = value;
		const commit = (): void => {
			if (input.value === value) return;
			value = input.value;
			onChange(value);
		};
		input.addEventListener("change", commit);
		input.addEventListener("blur", commit);
		return input;
	}

	private installKeys(): void {
		const runtime = this.host!.runtime;
		const register = (modifiers: Array<"Mod" | "Shift">, key: string, callback: () => boolean): void => {
			const binding = this.scope.register(modifiers, key, callback);
			runtime.onDispose(() => this.scope.unregister(binding));
		};
		register(["Mod"], "/", () => { this.toggleDrawer(); return false; });
		register(["Mod"], "z", () => { if (this.isTyping()) return true; this.undo(); return false; });
		register(["Mod", "Shift"], "z", () => { if (this.isTyping()) return true; this.redo(); return false; });
		register(["Mod"], "y", () => { if (this.isTyping()) return true; this.redo(); return false; });
		const onKey = (event: KeyboardEvent): void => {
			if (event.defaultPrevented || event.isComposing) return;
			if ((event.ctrlKey || event.metaKey) && event.key === "/") {
				event.preventDefault();
				event.stopPropagation();
				this.toggleDrawer();
				return;
			}
			if (this.isTyping() || !this.selectedKey || this.stage?.hasActiveGesture) return;
			const row = this.rows.find((item) => item.__key === this.selectedKey);
			if (!row) return;
			if (event.key === "Delete" || event.key === "Backspace") {
				event.preventDefault();
				this.deletePoint(row);
				return;
			}
			const delta = quadrantKeyboardDelta(event.key, event.shiftKey);
			if (!delta) return;
			event.preventDefault();
			if (delta.x) row.x = nudgeQuadrant(row.x, delta.x);
			if (delta.y) row.y = nudgeQuadrant(row.y, delta.y);
			this.commitModelChange();
			this.renderInspector();
		};
		this.modalEl.addEventListener("keydown", onKey);
		runtime.onDispose(() => this.modalEl.removeEventListener("keydown", onKey));
	}

	private selectPoint(key: string | null): void {
		if (key !== this.selectedKey) {
			this.selectedKey = key;
			this.renderInspector();
		}
		this.highlightSelection();
	}

	private deletePoint(row: QuadrantRow): void {
		this.warnPreservedReferences(row.label);
		this.rows = this.rows.filter((item) => item !== row);
		this.selectedKey = null;
		this.commitModelChange();
		this.renderInspector();
	}

	private onStagePointerDown = (event: PointerEvent): void => {
		const stage = this.stage;
		const svg = stage?.currentSvg;
		const target = event.target;
		if (!stage || !svg || stage.hasActiveGesture || event.button !== 0 ||
			!(target instanceof this.modalEl.ownerDocument.defaultView!.Element)) return;
		const hit = hitQuadrantSvg(svg, target, this.rows);
		if (hit?.kind !== "point") return;
		const plot = quadrantPlotRect(svg);
		const start = stage.toUser(event.clientX, event.clientY);
		if (!start || !plot) return;
		const { row } = hit;
		const original = { x: Number(row.x), y: Number(row.y) };
		const center = quadrantDataToUser(original, plot);
		if (!center) return;
		// Preserve the grab offset. A stationary click must never round a high-precision point.
		const position = (point: DOMPoint) => quadrantUserToData({
			x: center.x + point.x - start.x, y: center.y + point.y - start.y,
		}, plot);
		const moved = (e: PointerEvent) => Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) >= 2;
		event.preventDefault();
		this.selectPoint(row.__key);
		stage.root.focus({ preventScroll: true });
		this.createDragOverlay(center, plot, row);
		hit.element.classList.add("is-workbench-dragging");
		stage.beginGesture(event, {
			move: (move, point) => {
				const data = point && moved(move) ? position(point) : original;
				const preview = data && quadrantDataToUser(data, plot);
				if (preview) this.updateDragOverlay(preview, plot);
			},
			finish: (up, point) => {
				this.clearDragOverlay();
				if (!point || !moved(up)) return;
				const next = position(point);
				if (!next) return;
				if (point.x !== start.x && next.x !== original.x) row.x = formatQuadrant(next.x);
				if (point.y !== start.y && next.y !== original.y) row.y = formatQuadrant(next.y);
				this.commitModelChange();
				this.renderInspector();
			},
			cancel: () => this.clearDragOverlay(),
		});
	};

	private onStageDoubleClick = (event: MouseEvent): void => {
		const svg = this.stage?.currentSvg;
		const target = event.target;
		if (!svg || !(target instanceof this.modalEl.ownerDocument.defaultView!.Element)) return;
		const point = this.stage?.toUser(event.clientX, event.clientY);
		const plot = quadrantPlotRect(svg);
		if (!point || !plot) return;
		const hit = hitQuadrantSvg(svg, target, this.rows);
		event.preventDefault();
		if (hit?.kind === "point") {
			this.selectPoint(hit.row.__key);
			this.openPointEditor(hit.row, event.clientX, event.clientY);
			return;
		}
		if (hit) {
			const key = hit.kind === "label" ? hit.key : `q${hit.index}` as QuadrantHeaderKey;
			this.openHeaderEditor(key, event.clientX, event.clientY);
			return;
		}
		if (target.closest("circle, text") || point.x < plot.x || point.x > plot.x + plot.width ||
			point.y < plot.y || point.y > plot.y + plot.height) return;
		const coordinates = quadrantUserToData(point, plot);
		if (coordinates) this.addPoint(coordinates.x, coordinates.y);
	};

	private openPointEditor(row: QuadrantRow, clientX: number, clientY: number): void {
		this.openAnchored(clientX, clientY, t("编辑点位"), (form) => {
			const fields = new Map<string, HTMLInputElement>();
			for (const [key, label] of POINT_FIELDS()) {
				const wrap = form.ownerDocument.createElement("label");
				wrap.textContent = label;
				const input = form.ownerDocument.createElement("input");
				input.className = "pg-input";
				input.value = row[key];
				wrap.append(input);
				form.append(wrap);
				fields.set(key, input);
			}
			return () => {
				const nextRow = { ...row };
				for (const [key] of POINT_FIELDS()) nextRow[key] = fields.get(key)!.value.trim();
				const issue = this.rowIssue(nextRow);
				if (issue) return issue;
				if (nextRow.label !== row.label) this.warnPreservedReferences(row.label);
				Object.assign(row, nextRow);
				this.commitModelChange();
				this.renderInspector();
				return null;
			};
		});
	}

	private openHeaderEditor(key: QuadrantHeaderKey, clientX: number, clientY: number): void {
		this.openAnchored(clientX, clientY, t("编辑图表文本"), (form) => {
			const input = form.ownerDocument.createElement("input");
			input.className = "pg-input";
			input.value = this.header[key];
			form.append(input);
			return () => {
				this.header[key] = input.value.trim();
				this.commitModelChange();
				this.renderInspector();
				return null;
			};
		});
	}

	private openAnchored(
		clientX: number,
		clientY: number,
		label: string,
		build: (form: HTMLFormElement) => () => string | null,
	): void {
		this.anchoredEditor?.dismiss();
		const marker = this.modalEl.ownerDocument.createElement("span");
		marker.className = "pg-quad-editor-anchor";
		marker.style.cssText = "position:fixed;width:1px;height:1px;pointer-events:none";
		this.modalEl.append(marker);
		placeFixed(marker, clientX, clientY);
		this.anchoredEditor = openAnchoredEditor(
			this.modalEl,
			marker,
			label,
			build,
			() => { marker.remove(); this.anchoredEditor = null; },
			() => this.stage?.root ?? null,
		);
	}

	private createDragOverlay(point: { x: number; y: number }, plot: QuadrantPlotRect, row: QuadrantRow): void {
		this.clearDragOverlay();
		const doc = this.modalEl.ownerDocument;
		const circle = doc.createElementNS(SVG_NS, "circle");
		circle.classList.add("pg-quad-point-preview");
		circle.setAttribute("r", row.radius || "7");
		const horizontal = doc.createElementNS(SVG_NS, "line");
		horizontal.classList.add("pg-quad-crosshair");
		const vertical = doc.createElementNS(SVG_NS, "line");
		vertical.classList.add("pg-quad-crosshair");
		const badge = doc.createElementNS(SVG_NS, "rect");
		badge.classList.add("pg-quad-coordinate-badge");
		badge.setAttribute("width", "82");
		badge.setAttribute("height", "24");
		badge.setAttribute("rx", "5");
		const text = doc.createElementNS(SVG_NS, "text");
		text.classList.add("pg-quad-coordinate-text");
		this.dragOverlay = { circle, horizontal, vertical, badge, text };
		this.stage?.overlay.append(horizontal, vertical, circle, badge, text);
		this.updateDragOverlay(point, plot);
	}

	private updateDragOverlay(point: { x: number; y: number }, plot: QuadrantPlotRect): void {
		const overlay = this.dragOverlay;
		const data = quadrantUserToData(point, plot);
		if (!overlay || !data) return;
		overlay.circle.setAttribute("cx", String(point.x));
		overlay.circle.setAttribute("cy", String(point.y));
		overlay.horizontal.setAttribute("x1", String(plot.x));
		overlay.horizontal.setAttribute("x2", String(plot.x + plot.width));
		overlay.horizontal.setAttribute("y1", String(point.y));
		overlay.horizontal.setAttribute("y2", String(point.y));
		overlay.vertical.setAttribute("x1", String(point.x));
		overlay.vertical.setAttribute("x2", String(point.x));
		overlay.vertical.setAttribute("y1", String(plot.y));
		overlay.vertical.setAttribute("y2", String(plot.y + plot.height));
		const badgeX = point.x + 94 > plot.x + plot.width ? point.x - 94 : point.x + 12;
		const badgeY = point.y - 32 < plot.y ? point.y + 8 : point.y - 32;
		overlay.badge.setAttribute("x", String(badgeX));
		overlay.badge.setAttribute("y", String(badgeY));
		overlay.text.setAttribute("x", String(badgeX + 6));
		overlay.text.setAttribute("y", String(badgeY + 16));
		overlay.text.textContent = `[${formatQuadrant(data.x)}, ${formatQuadrant(data.y)}]`;
	}

	private clearDragOverlay(): void {
		this.dragOverlay?.circle.remove();
		this.dragOverlay?.horizontal.remove();
		this.dragOverlay?.vertical.remove();
		this.dragOverlay?.badge.remove();
		this.dragOverlay?.text.remove();
		this.dragOverlay = null;
		this.stage?.svgSlot.querySelectorAll(".is-workbench-dragging").forEach((element) => element.classList.remove("is-workbench-dragging"));
	}

	private addPoint(x: number, y: number): void {
		const name = this.uniquePointName();
		const row = {
			label: name, x: formatQuadrant(x), y: formatQuadrant(y), radius: "", color: "", strokeColor: "", strokeWidth: "",
			__key: `new-${Date.now()}-${this.rows.length}`, __indent: "4", __raw: "", __labelToken: name, __className: "", __unsupported: [],
			__o: JSON.stringify({ label: "", x: "", y: "", radius: "", color: "", strokeColor: "", strokeWidth: "" }),
		} satisfies QuadrantRow;
		this.rows.push(row);
		this.selectedKey = row.__key;
		this.commitModelChange();
		this.renderInspector();
	}

	private uniquePointName(): string {
		const existing = new Set(this.rows.map((row) => row.label));
		const base = t("新点");
		if (!existing.has(base)) return base;
		let index = 2;
		while (existing.has(`${base} ${index}`)) index += 1;
		return `${base} ${index}`;
	}

	private quadrantOf(row: QuadrantRow): number {
		const x = Number(row.x);
		const y = Number(row.y);
		return y >= 0.5 ? x >= 0.5 ? 1 : 2 : x >= 0.5 ? 4 : 3;
	}

	private loadModel(parsed: QuadrantParseResult): void {
		this.template = parsed.template;
		this.header = { ...parsed.template.header };
		this.rows = parsed.rows.map((row) => ({ ...row }));
		this.indexSource(parsed);
	}

	private indexSource(parsed: QuadrantParseResult): void {
		this.unknown = parsed.issues;
		const { leading, entries } = parsed.template;
		this.pointLines = entries.flatMap((entry, index) => entry.kind === "point" ? [leading.length + index + 2] : []);
	}

	private commitModelChange(): void {
		const source = serializeQuadrant(this.template, this.header, this.rows);
		if (source === this.draft) {
			this.refreshStatus();
			return;
		}
		this.history.push(source);
		this.indexSource(parseQuadrantTemplate(source));
		this.refreshDraft(source);
		this.highlightSelection();
	}

	private refreshDraft(source: string): void {
		this.draft = source;
		this.dirty = source !== this.baseline;
		this.titleInput.value = this.titleInput.defaultValue = this.header.title;
		if (this.drawerInput.value !== source.replace(/\r\n/g, "\n")) this.drawerInput.value = source;
		this.stage?.render(source);
		this.buildBanner();
		this.updateHistoryButtons();
		this.refreshStatus();
		updateEditorTitle(this, t("四象限"), this.dirty);
	}

	private refreshStatus(): void {
		const isQuadrant = detectKind(this.draft) === "quadrantchart";
		this.titleInput.disabled = this.addButton.disabled = !isQuadrant;
		this.inspector.inert = !isQuadrant;
		let error = "";
		if (!isQuadrant || !this.stage?.currentSvg) error = t("当前源码无法渲染，保存已暂停。");
		else {
			for (const row of this.rows) {
				const issue = this.rowIssue(row);
				if (issue) {
					error = issue;
					break;
				}
			}
		}
		this.saveButton.disabled = this.saving || !!error;
		this.status.textContent = error || QUADRANT_SPEC.validate?.({ __template: JSON.stringify(this.template) }) || "";
	}

	private restoreSnapshot(source: string): void {
		this.loadModel(parseQuadrantTemplate(source));
		this.selectedKey = null;
		this.refreshDraft(source);
		this.highlightSelection();
		this.renderInspector();
	}

	private undo(): void {
		if (this.stage?.cancelGesture()) return;
		const snapshot = this.history.undo();
		if (snapshot) this.restoreSnapshot(snapshot);
	}

	private redo(): void {
		if (this.stage?.cancelGesture()) return;
		const snapshot = this.history.redo();
		if (snapshot) this.restoreSnapshot(snapshot);
	}

	private updateHistoryButtons(): void {
		this.undoButton.disabled = !this.history.canUndo;
		this.redoButton.disabled = !this.history.canRedo;
	}

	private toggleDrawer(forceOpen?: boolean): void {
		const open = forceOpen ?? this.drawer.hidden;
		this.stage?.cancelGesture();
		if (!open) this.drawerInput.blur();
		this.drawer.hidden = !open;
		this.sourceButton.setAttribute("aria-expanded", String(open));
		this.stage?.adjustToViewport();
		if (open) this.highlightSelection();
	}

	private highlightSelection(): void {
		const index = this.rows.findIndex((row) => row.__key === this.selectedKey);
		this.highlightLine(this.pointLines[index]);
	}

	private highlightLine(line?: number): void {
		if (this.drawer.hidden) return;
		this.drawerTitle.textContent = line ? t("源码抽屉 · 第 {0} 行", line) : t("源码抽屉");
		const area = this.drawerInput;
		if (!line || area.ownerDocument.activeElement === area) return;
		const lines = area.value.split("\n");
		const start = lines.slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0);
		area.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0));
		const style = area.ownerDocument.defaultView?.getComputedStyle(area);
		const height = parseFloat(style?.lineHeight ?? "") || 20;
		area.scrollTop = Math.max(0, (line - 1) * height - area.clientHeight / 2);
	}

	private onSourceInput = (): void => {
		// Textareas expose LF even when the note uses CRLF.
		const source = this.drawerInput.value.replace(/\n/g, this.template.newline ?? "\n");
		this.stage?.cancelGesture();
		this.restoreSnapshot(source);
	};

	private commitSourceInput(): void {
		this.history.push(this.draft);
		this.updateHistoryButtons();
	}

	private warnPreservedReferences(token: string): void {
		const selectedLine = this.pointLines[this.rows.findIndex((row) => row.__key === this.selectedKey)];
		const preserved = this.unknown.filter((item) => item.line !== selectedLine);
		const matches = scanPreservedReferences(preserved.map((item) => item.text), [token]);
		if (matches.length) new Notice(t("保留的高级语法可能引用了 {0}，请在源码中检查。", matches.join(", ")));
	}

	private rowIssue(row: Pick<QuadrantRow, "label" | "x" | "y" | "radius" | "color" | "strokeColor" | "strokeWidth">): string | null {
		if (/%%|:::|:\s*\[/.test(row.label)) return t("点位名称包含无法安全写入的语法。");
		return QUADRANT_SPEC.rowIssue?.({
			label: row.label,
			x: row.x,
			y: row.y,
			radius: row.radius,
			color: row.color,
			strokeColor: row.strokeColor,
			strokeWidth: row.strokeWidth,
		}) ?? null;
	}

	private isTyping(): boolean {
		const active = this.modalEl.ownerDocument.activeElement as HTMLElement | null;
		return Boolean(active && this.modalEl.contains(active) && active.matches("input, textarea, select, [contenteditable=true]"));
	}

	private async save(): Promise<boolean> {
		if (this.saving || this.stage?.hasActiveGesture) return false;
		if (this.anchoredEditor && !this.anchoredEditor.commit()) return false;
		if (this.saveButton.disabled) return false;
		if (!this.dirty) return true;
		const source = this.draft;
		try {
			if (!this.options.pele.parse) throw new Error(t("Pele 缺少源码解析能力，无法安全保存。"));
			this.options.pele.parse(source);
			if (!this.stage?.render(source)) throw new Error(t("Pele 无法渲染当前四象限图"));
		} catch (error) {
			this.status.textContent = error instanceof Error ? error.message : String(error);
			this.saveButton.disabled = true;
			new Notice(t("保存前校验未通过，源码仍保留在编辑器中。"));
			return false;
		}
		this.saving = this.saveButton.disabled = true;
		try {
			const outcome = await this.options.onSave(source);
			if (!outcome.ok) {
				new Notice(saveFailureMessage(outcome) ?? t("写回失败，这次修改没有写入。"));
				return false;
			}
			this.baseline = source;
			this.dirty = this.draft !== source;
			updateEditorTitle(this, t("四象限"), this.dirty);
			showToast(t("已保存到笔记"));
			return !this.dirty;
		} catch (error) {
			new Notice(error instanceof Error ? error.message : String(error));
			return false;
		} finally {
			this.saving = false;
			this.refreshStatus();
		}
	}

	private revert(): void {
		this.stage?.cancelGesture();
		this.history.reset(this.baseline);
		this.restoreSnapshot(this.baseline);
	}
}
