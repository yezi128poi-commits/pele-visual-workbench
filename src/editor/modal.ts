/**
 * Flowchart editor window: toolbar, Pele canvas, inspector, code drawer.
 * All state lives in `EditorStore`; this class only wires views to it.
 */

import { Modal, Notice, setIcon } from "obsidian";
import { saveFailureMessage, type SaveOutcome } from "../editSession";
import { t } from "../i18n";
import { isSwimlaneDoc, normalizeDirection } from "../model";
import * as ops from "../flow/ops";
import { parseAppearance, unknownOfFlowchart, type PreparedFlowchart } from "../flow/appearance";
import { HelpModal } from "../helpModal";
import { EditorStore, type ChangeReason } from "./store";
import { PeleCanvas, type Hit } from "./canvas";
import { Inspector } from "./inspector";
import { CodeDrawer } from "./drawer";
import { openContextMenu } from "./menus";
import { placeFixed } from "./floating";
import { addLaneNode, edit, editSubgraph, newLane, packSelection, type EditorContext } from "./context";
import { friendlyError } from "../validate";
import { EditorModalHost, type EditorModalOptions } from "./modalHost";
import type { EditorRuntime } from "./runtime";
import type { ColorPreset, ColorSeriesPreset } from "../colorSeries";
import { showToast } from "../toast";
import { decideEscapeStep } from "./escape";
import { createFooter, createStatusBar, setEditorTitle, updateEditorTitle, withSaving, type StatusBar } from "./shell";

export interface FlowEditorOptions extends EditorModalOptions {
	source: string;
	initial?: PreparedFlowchart;
	/** Write the new block body; conflict/failure keeps the window open. */
	onSave(source: string): Promise<SaveOutcome>;
	/** 能力判定结果：partial 时在画布上方提示未识别语法。 */
	safety?: "full" | "partial";
	unknown?: ReturnType<typeof unknownOfFlowchart>;
	reason?: string;
	/** 把当前草稿转给源码面板；不传则不显示“改用源码编辑”。 */
	onOpenSource?(draft: string): void;
	/** Reusable presets from plugin settings. */
	presets?: { colorPresets?: ColorPreset[]; seriesPresets?: ColorSeriesPreset[] };
	onPresetsChanged?(colorPresets: ColorPreset[], seriesPresets: ColorSeriesPreset[]): void;
}

export class FlowEditorModal extends Modal {
	private readonly store: EditorStore;
	private canvas!: PeleCanvas;
	private inspector!: Inspector;
	private drawer!: CodeDrawer;
	private ctx!: EditorContext;
	private zoomLabel!: HTMLElement;
	private dirSelect!: HTMLSelectElement;
	private laneBtn!: HTMLButtonElement;
	private packBtn!: HTMLButtonElement;
	private undoBtn!: HTMLButtonElement;
	private redoBtn!: HTMLButtonElement;
	private saveBtn!: HTMLButtonElement;
	private status!: StatusBar;
	private safetySlot!: HTMLElement;
	private inspectorEl!: HTMLElement;
	private inspectorToggle: HTMLButtonElement | null = null;
	private layout: "wide" | "narrow" | "tiny" | null = null;
	private drawerZoomBackup: number | null = null;
	private drawerFitZoom: number | null = null;
	private inspPanBackup: { x: number; y: number } | null = null;
	private inspPanAfter: { x: number; y: number } | null = null;
	private inspZoomAfter: number | null = null;
	private readonly onWindowResize = (): void => this.applyLayout();
	private inlineEditor: HTMLInputElement | null = null;
	private runtime: EditorRuntime | null = null;
	private host: EditorModalHost | null = null;

	constructor(private readonly opts: FlowEditorOptions) {
		super(opts.app);
		this.store = new EditorStore(opts.source, opts.initial);
	}

	onOpen(): void {
		this.modalEl.addClass("pg-modal");
		const host = new EditorModalHost(this.opts, {
			modalEl: this.modalEl,
			closeNative: () => super.close(),
			isDirty: () => this.store.dirty,
			save: () => this.save(),
			skin: { decorateOnOpen: true, clearOnClose: true },
			size: { width: "min(1180px, 94vw)", height: "min(820px, 88vh)", minWidthForRatio: 900, minHeightForRatio: 700 },
			getExport: () => ({ source: this.store.source, svgEl: this.canvas?.svgElement ?? null }),
		});
		this.host = host;
		const runtime = host.runtime;
		this.runtime = runtime;
		setEditorTitle(this, isSwimlaneDoc(this.store.doc) ? t("泳道图") : t("流程图"));
		this.buildToolbar();
		this.status = createStatusBar(this.contentEl);
		this.safetySlot = this.contentEl.createDiv();

		const main = this.contentEl.createDiv({ cls: "pg-main" });
		const left = main.createDiv({ cls: "pg-left" });
		const canvasWrap = left.createDiv({ cls: "pg-canvas-wrap" });
		this.canvas = new PeleCanvas(
			canvasWrap,
			{
				onSelect: (hit, additive) => this.onCanvasSelect(hit, additive),
				onSelectMany: (ids, additive) => {
					const base = additive ? this.store.selectedNodes : [];
					this.store.select(ids.length || base.length ? { kind: "nodes", ids: [...new Set([...base, ...ids])] } : { kind: "none" });
				},
				onConnect: (from, to, choice) => {
					let created: number | null = null;
					edit(this.ctx, (d) => {
						created = ops.connect(d, from, to, choice, true);
						return created !== null;
					});
					// Select the new edge together with its creation: the inspector
					// then opens on the edge, where colour / width continue.
					if (created !== null) this.store.select({ kind: "edge", key: created });
				},
				onContextMenu: (hit, x, y) => openContextMenu(this.ctx, hit, x, y),
				onDoubleClick: (hit) => {
					// 只在节点/连线/子图上双击改名；空白处双击不再新建节点
					// （0.11.0 的 addNodeAndEdit 会在每次双击时追加“新节点”并弹改名框，
					//   连点两下就叠出多个框，体感像窗口乱飞）。
					if (hit.kind === "node" || hit.kind === "edge" || hit.kind === "group") this.editText(hit);
				},
				onZoom: (zoom) => this.zoomLabel?.setText(`${Math.round(zoom * 100)}%`),
			},
			this.opts.pele,
		);
		this.buildZoomBar(canvasWrap);
		const statusHost = left.createDiv({ cls: "pg-status-host" });
		this.ctx = {
			app: this.app,
			store: this.store,
			canvas: this.canvas,
			editText: (target) => this.editText(target),
			validateSubgraph: (source) => { this.opts.pele.render(source, { autoDirection: false }); },
			openSource: this.opts.onOpenSource
				? () => {
					this.commitFocusedField();
					const draft = this.sourceDraft();
					host.openSource(draft);
				}
				: undefined,
		};
		this.drawer = new CodeDrawer(left, statusHost, this.ctx);
		this.inspectorEl = main.createDiv({ cls: "pg-inspector" });
		this.inspector = new Inspector(this.inspectorEl, this.ctx, {
			colorPresets: this.opts.presets?.colorPresets ?? [],
			seriesPresets: this.opts.presets?.seriesPresets ?? [],
			onChange: (colors, series) => this.opts.onPresetsChanged?.(colors, series),
		});

		this.applyLayout();
		const foot = createFooter(this.contentEl, [
			...host.sourceActions(),
			{ label: t("还原"), cls: "pg-cancel", onClick: () => this.revertToOriginal() },
			{
				label: t("保存"),
				primary: true,
				cls: "pg-save",
				onClick: () => {
					void this.save().then((ok) => {
						if (ok) runtime.closeAfterSave();
					});
				},
			},
		]);
		this.saveBtn = foot.querySelector<HTMLButtonElement>(".pg-save")!;
		runtime.win.addEventListener("resize", this.onWindowResize);
		runtime.onDispose(() => runtime.win.removeEventListener("resize", this.onWindowResize));
		runtime.onDispose(this.store.subscribe((reason) => this.refresh(reason)));
		runtime.onDispose(() => {
			this.drawer.dispose();
			this.canvas.dispose();
			this.inlineEditor?.remove();
			this.inlineEditor = null;
		});
		this.refresh("edit");
		this.registerKeys(runtime);
	}

	onClose(): void {
		const runtime = this.runtime;
		this.runtime = null;
		this.host = null;
		runtime?.dispose();
		this.layout = null;
		this.drawerZoomBackup = null;
		this.drawerFitZoom = null;
		this.inspPanBackup = null;
		this.inspPanAfter = null;
		this.inspZoomAfter = null;
		this.contentEl.empty();
	}

	/** Closing with unsaved changes asks first (Esc, ×, click outside). */
	close(): void {
		if (this.runtime) this.runtime.requestClose();
		else super.close();
	}

	/* -------------------------------- refresh -------------------------------- */

	private refresh(reason: ChangeReason): void {
		const { source, edgeOrder } = this.store.output;
		const swimlane = isSwimlaneDoc(this.store.doc);
		// Selecting another node while a text field still has focus: the canvas
		// calls preventDefault() on pointerdown so the field never blurs and the
		// inspector would keep showing the previous node. Commit and blur first.
		if (reason === "selection") this.inspector.blurActiveField();
		if (reason !== "selection") {
			this.refreshSafetyBanner(source);
			this.canvas.render(source, this.store.doc, edgeOrder);
			this.dirSelect.value = normalizeDirection(this.store.doc.direction);
			if (swimlane && !this.laneBtn.parentElement) this.packBtn.before(this.laneBtn);
			if (!swimlane) this.laneBtn.remove();
			this.packBtn.title = swimlane ? t("打包为泳道") : t("打包为子图");
			this.packBtn.setAttribute("aria-label", this.packBtn.title);
		}
		const s = this.store.selection;
		this.canvas.showSelection(
			s.kind === "nodes" ? s.ids : [],
			s.kind === "edge" ? s.key : null,
			s.kind === "group" ? s.id : null,
		);
		this.inspector.render();
		// 属性栏已打开时，点击另一个节点/连线或多选：可见区域比整块画布窄，
		// 只重画选中态不够，必须重新把新的选择挪进面板之外的边界。
		if (reason === "selection" && this.inspectorEl.hasClass("is-open") && this.layoutMode() !== "wide") {
			this.runtime?.defer(() => this.fitSelectionAroundInspector(true, true));
		}
		this.drawer.sync(reason === "selection");
		this.undoBtn.disabled = !this.store.canUndo;
		this.redoBtn.disabled = !this.store.canRedo;
		this.saveBtn.toggleClass("is-dirty", this.store.dirty);
		this.saveBtn.disabled = Boolean(this.drawer.error) || Boolean(this.store.appearanceIssue);
		updateEditorTitle(this, swimlane ? t("泳道图") : t("流程图"), this.store.dirty);
		if (this.store.appearanceIssue) {
			this.status.set("error", this.store.appearanceIssue);
		} else if (this.drawer.error) {
			this.status.set("error", friendlyError(this.drawer.error.message).split(String.fromCharCode(10))[0]);
		} else {
			this.status.set("ok", `${t("结构有效")} · ${this.store.doc.nodes.length} ${t("节点")} · ${this.store.doc.edges.length} ${t("连线")}`);
		}
	}

	private onCanvasSelect(hit: Hit, additive: boolean): void {
		const s = this.store.selection;
		if (hit.kind === "node") {
			if (additive) {
				const ids = s.kind === "nodes" ? s.ids : [];
				const next = ids.includes(hit.id) ? ids.filter((x) => x !== hit.id) : [...ids, hit.id];
				this.store.select(next.length ? { kind: "nodes", ids: next } : { kind: "none" });
			} else if (!(s.kind === "nodes" && s.ids.includes(hit.id))) {
				this.store.select({ kind: "nodes", ids: [hit.id] });
			}
		} else if (hit.kind === "edge") this.store.select({ kind: "edge", key: hit.key });
		else if (hit.kind === "group") this.store.select({ kind: "group", id: hit.id });
		else this.store.select({ kind: "none" });
	}

	/* -------------------------------- actions -------------------------------- */

	private saving = false;

	/** Text inputs commit on change/blur; Ctrl+S must flush the focused field first. */
	private commitFocusedField(): void {
		const el = this.modalEl.ownerDocument.activeElement as HTMLElement | null;
		if (!el?.matches("input, textarea")) return;
		if (!this.contentEl.contains(el)) return;
		el.blur();
	}

	private async save(): Promise<boolean> {
		this.commitFocusedField();
		if (this.store.appearanceIssue) {
			new Notice(this.store.appearanceIssue);
			return false;
		}
		if (this.drawer.error) {
			new Notice(t("语法有错误，先没写回笔记。"));
			return false;
		}
		if (!this.store.dirty) return true;
		if (this.saving) return false;
		const runtime = this.runtime;
		this.saving = true;
		try {
			const outcome = await withSaving(this.saveBtn, () => this.opts.onSave(this.store.source));
			if (this.runtime !== runtime) return outcome.ok;
			if (!outcome.ok) {
				new Notice(saveFailureMessage(outcome) ?? t("写回失败，这次修改没有写入。"));
				return false;
			}
			this.store.markSaved();
			showToast(t("已保存到笔记"));
			return true;
		} finally {
			this.saving = false;
		}
	}

	/**
	 * Source handed to the source panel. A conflicting managed block is not
	 * reconstructed from metadata: give the user the text they actually have.
	 */
	private sourceDraft(): string {
		return this.store.appearanceIssue ? this.store.original : this.store.source;
	}

	/** 解析器没认出的源码行：明确告知，并提供转到源码编辑的出口。 */
	private refreshSafetyBanner(source: string): void {
		const { doc } = this.store;
		const unknown = doc.unknown.length ? unknownOfFlowchart(doc, parseAppearance(source)) : [];
		if (!unknown.length) {
			this.safetySlot.empty();
			return;
		}
		const banner = this.safetySlot.querySelector<HTMLElement>(".pg-safety-banner")
			?? this.safetySlot.createDiv({ cls: "pg-safety-banner" });
		const text = banner.querySelector<HTMLElement>(".pg-safety-text") ?? banner.createDiv({ cls: "pg-safety-text" });
		text.empty();
		text.createEl("strong", { text: t("部分支持") });
		const lines = new Set(unknown.map(item => item.line));
		const detail = lines.has(null) ? t("{0} 处", unknown.length) : t("{0} 行", lines.size);
		text.createSpan({
			text: ` · ${t("{0}解析器未识别，已原样保留；结构编辑可能影响这些语句。", detail)}`,
		});
		if (this.opts.reason && source === this.opts.source) text.createEl("p", { cls: "pg-safety-reason", text: this.opts.reason });
		const sample = unknown.slice(0, 3)
			.map(item => item.line !== null ? t("第 {0} 行：{1}", item.line, item.text) : item.text)
			.join(" · ");
		text.createEl("p", { cls: "pg-safety-sample", text: sample });
		if (this.ctx.openSource && !banner.querySelector(".pg-safety-action")) {
			const btn = banner.createEl("button", { cls: "pg-safety-action", text: t("改用源码编辑") });
			// A drawer blur can remove the last warning and its button before click.
			btn.addEventListener("mousedown", event => {
				if (event.button === 0) event.preventDefault();
			});
			btn.addEventListener("click", this.ctx.openSource);
		}
	}

	private addNodeAndEdit(): void {
		const selection = this.store.selection;
		if (isSwimlaneDoc(this.store.doc) && selection.kind === "group") {
			addLaneNode(this.ctx, selection.id);
			return;
		}
		let id = "";
		edit(this.ctx, (d) => void (id = ops.addRoot(d, t("新节点"))), undefined);
		this.store.select({ kind: "nodes", ids: [id] });
	}

	/** Tab: child of the selected node; Enter: sibling. Naming happens in the inspector. */
	private addRelative(kind: "child" | "sibling"): void {
		const [id] = this.store.selectedNodes;
		if (!id) {
			new Notice(t("先选中一个节点"));
			return;
		}
		let next = "";
		edit(this.ctx, (d) => void (next = kind === "child" ? ops.addChild(d, id, t("子节点")) : ops.addSibling(d, id, t("并列节点"))));
		this.store.select({ kind: "nodes", ids: [next] });
	}

	private deleteSelection(): void {
		const s = this.store.selection;
		if (s.kind === "nodes") edit(this.ctx, (d) => ops.removeNodes(d, s.ids), { kind: "none" });
		else if (s.kind === "edge") edit(this.ctx, (d) => ops.removeEdges(d, [s.key]), { kind: "none" });
		else if (s.kind === "group") editSubgraph(this.ctx, (d) => ops.unpackSubgraph(d, s.id) && { kind: "none" });
	}

	/**
	 * Inline text editor positioned over the node / edge / subgraph title.
	 * Enter commits, Esc cancels, blur commits.
	 */
	private editText(target: Hit): void {
		this.inlineEditor?.remove();
		const doc = this.store.doc;
		let current = "";
		let rect: DOMRect | null = null;
		let lane = false;
		if (target.kind === "node") {
			current = doc.nodes.find((n) => n.id === target.id)?.label ?? "";
			this.canvas.reveal(target.id);
			rect = this.canvas.nodeRect(target.id);
		} else if (target.kind === "edge") {
			current = doc.edges.find((e) => e.key === target.key)?.label ?? "";
			rect = this.canvas.edgeRect(target.key);
		} else if (target.kind === "group") {
			const group = doc.groups.find((g) => g.id === target.id);
			if (!group) return;
			current = group.title;
			const cluster = Array.from(this.modalEl.querySelectorAll("g.pele-cluster-title[data-id], g.pele-cluster[data-id]"))
				.find((element) => element.getAttribute("data-id") === target.id);
			if (!cluster) return;
			lane = cluster.classList.contains("pele-lane");
			const anchor = lane ? cluster.querySelector("text.pele-cluster-label") ?? cluster.querySelectorAll("rect")[1] ?? cluster : cluster;
			rect = anchor.getBoundingClientRect();
		} else return;
		if (!rect) return;

		// Inside the modal: Obsidian's modal focus trap would blur an input mounted on <body>.
		const input = this.modalEl.createEl("input", { cls: "pg-inline-edit", type: "text" });
		input.value = current.replace(/<br\s*\/?>/gi, " ⏎ ");
		const width = Math.max(140, Math.min(360, rect.width + 40));
		input.setCssStyles({ width: `${width}px` });
		// `position: fixed` may be anchored to a transformed ancestor (Obsidian's
		// modal container animates), so measure the real origin instead of using
		// client coordinates directly — otherwise the box lands far from the node.
		placeFixed(input, rect.left + rect.width / 2 - width / 2, target.kind === "group" && !lane ? rect.top : rect.top + rect.height / 2 - 16);
		this.inlineEditor = input;
		let done = false;
		const finish = (commit: boolean): void => {
			if (done) return;
			done = true;
			input.remove();
			this.inlineEditor = null;
			if (!commit) return;
			const value = input.value.replace(/\s*⏎\s*/g, "<br/>");
			if (target.kind === "node") edit(this.ctx, (d) => ops.renameNode(d, target.id, value));
			else if (target.kind === "edge") edit(this.ctx, (d) => ops.setEdgeLabel(d, target.key, value));
			else if (target.kind === "group") editSubgraph(this.ctx, (d) => ops.renameGroup(d, target.id, value));
		};
		input.addEventListener("keydown", (event) => {
			event.stopPropagation();
			if (event.key === "Enter" && !event.isComposing) {
				event.preventDefault();
				finish(true);
			} else if (event.key === "Escape") {
				event.preventDefault();
				finish(false);
			}
		});
		input.addEventListener("blur", () => finish(true));
		const runtime = this.runtime;
		if (runtime) {
			const frame = runtime.win.requestAnimationFrame(() => {
				release();
				if (this.inlineEditor !== input) return;
				input.focus();
				input.select();
			});
			const release = runtime.onDispose(() => runtime.win.cancelAnimationFrame(frame));
		}
	}
	/* ---------------------------------- UI ---------------------------------- */

	private buildToolbar(): void {
		const bar = this.contentEl.createDiv({ cls: "pg-toolbar" });
		this.undoBtn = this.icon(bar, "undo-2", t("撤销"), () => this.store.undo());
		this.redoBtn = this.icon(bar, "redo-2", t("重做"), () => this.store.redo());
		bar.createSpan({ cls: "pg-sep" });
		this.icon(bar, "plus", t("新建节点"), () => this.addNodeAndEdit());
		this.icon(bar, "git-branch-plus", `${t("添加子节点")} (Tab)`, () => this.addRelative("child"));
		this.laneBtn = this.icon(bar, "rows-3", t("新建泳道"), () => newLane(this.ctx));
		this.packBtn = this.icon(bar, "box-select", t("打包为子图"), () => {
			const ids = this.store.selectedNodes;
			if (!ids.length) {
				new Notice(t("先选中节点（Shift+点击或 Shift+拖框可多选）"));
				return;
			}
			packSelection(this.ctx, ids);
		});
		this.icon(bar, "trash-2", `${t("删除")} (Delete)`, () => this.deleteSelection());
		bar.createSpan({ cls: "pg-sep" });

		const dir = bar.createSpan({ cls: "pg-dir" });
		dir.createSpan({ cls: "pg-dir-label", text: t("方向") });
		this.dirSelect = dir.createEl("select", { cls: "pg-dir-select dropdown" });
		for (const [value, label] of [
			["TB", t("从上到下")],
			["LR", t("从左到右")],
			["BT", t("从下到上")],
			["RL", t("从右到左")],
		] as const) {
			this.dirSelect.createEl("option", { text: label, attr: { value } });
		}
		this.dirSelect.addEventListener("change", () => edit(this.ctx, (d) => ops.setDirection(d, this.dirSelect.value)));

		bar.createSpan({ cls: "pg-spacer" });
		this.icon(bar, "code-2", `${t("查看代码")} (Ctrl+/)`, () => this.toggleDrawer());
		this.inspectorToggle = this.icon(bar, "panel-right", t("属性面板"), () => this.toggleInspector());
		this.inspectorToggle.addClass("pg-inspector-toggle", "is-hidden");
		this.inspectorToggle.setAttribute("aria-expanded", "false");
		this.icon(bar, "download", t("导出"), (event) => this.host?.openExportMenu(event));
		this.icon(bar, "help-circle", t("快捷键与帮助"), () => new HelpModal(this.app).open());
	}

	private revertToOriginal(): void {
		if (!this.store.dirty) return;
		this.store.loadSource(this.store.original);
		new Notice(t("已还原到打开时的内容"));
	}

	private buildZoomBar(parent: HTMLElement): void {
		const bar = parent.createDiv({ cls: "pg-zoombar" });
		const out = bar.createEl("button", { cls: "pg-zoom", text: "−", attr: { "aria-label": t("缩小") } });
		this.zoomLabel = bar.createEl("button", { cls: "pg-zoom pg-zoom-value", text: "100%", attr: { "aria-label": t("原始大小") } });
		const zin = bar.createEl("button", { cls: "pg-zoom", text: "+", attr: { "aria-label": t("放大") } });
		const fit = bar.createEl("button", { cls: "pg-zoom", text: t("适配") });
		out.addEventListener("click", () => this.canvas.zoomBy(0.8));
		zin.addEventListener("click", () => this.canvas.zoomBy(1.25));
		this.zoomLabel.addEventListener("click", () => this.canvas.zoomReset());
		fit.addEventListener("click", () => this.canvas.zoomFit());
	}

	private icon(parent: HTMLElement, name: string, label: string, onClick: (event: MouseEvent) => void): HTMLButtonElement {
		const btn = parent.createEl("button", { cls: "clickable-icon pg-icon", attr: { type: "button", title: label, "aria-label": label } });
		setIcon(btn, name);
		btn.addEventListener("click", onClick);
		return btn;
	}

	private isTyping(): boolean {
		const el = this.modalEl.ownerDocument.activeElement as HTMLElement | null;
		return el?.matches("input, textarea") === true || el?.isContentEditable === true;
	}

	/**
	 * Esc consumes one layer at a time: input focus → overlay → selection → editor.
	 * A focused field only loses focus on the first Esc; it must not close the
	 * editor by itself. Obsidian's Modal registers its own Esc handler on
	 * this.scope in the constructor, so overriding this method is the only hook
	 * that runs before the built-in close and still reaches the dirty guard.
	 */
	onEscapeKey(event: KeyboardEvent): void {
		if (event.defaultPrevented) return;
		if (this.canvas?.cancelGesture()) {
			event.preventDefault();
			return;
		}
		const step = decideEscapeStep({
			typing: this.isTyping(),
			overlayOpen: this.canvas?.edgeMenuOpen ?? false,
			hasSelection: this.store.selection.kind !== "none",
		});
		event.preventDefault();
		if (step === "blur-input") {
			(this.modalEl.ownerDocument.activeElement as HTMLElement | null)?.blur();
			return;
		}
		if (step === "close-overlay") {
			this.canvas?.closeEdgeMenu();
			return;
		}
		if (step === "clear-selection") {
			this.store.select({ kind: "none" });
			return;
		}
		this.close();
	}

	/** Shortcuts go through the modal scope, so they never leak to the note editor. */
	private registerKeys(runtime: EditorRuntime): void {
		const register: typeof this.scope.register = (modifiers, key, callback) => {
			const binding = this.scope.register(modifiers, key, callback);
			runtime.onDispose(() => this.scope.unregister(binding));
			return binding;
		};
		// Returning true lets the event through (native text undo inside inputs).
		const canvasOnly = (fn: () => void) => (): boolean => {
			if (this.isTyping()) return true;
			fn();
			return false;
		};
		register(["Mod"], "z", canvasOnly(() => this.store.undo()));
		register(["Mod", "Shift"], "z", canvasOnly(() => this.store.redo()));
		register(["Mod"], "y", canvasOnly(() => this.store.redo()));
		register(["Mod"], "s", () => {
			void this.save();
			return false;
		});
		register(["Mod"], "/", () => {
			this.toggleDrawer();
			return false;
		});
		register(["Mod"], "a", canvasOnly(() => this.store.select({ kind: "nodes", ids: this.store.doc.nodes.map((n) => n.id) })));
		register([], "Delete", canvasOnly(() => this.deleteSelection()));
		register([], "Backspace", canvasOnly(() => this.deleteSelection()));
		register([], "Tab", canvasOnly(() => this.addRelative("child")));
		register([], "Enter", canvasOnly(() => {
			const s = this.store.selection;
			if (s.kind === "nodes" && s.ids.length === 1) this.addRelative("sibling");
			else if (s.kind === "edge" || s.kind === "group") this.editText(s.kind === "edge" ? { kind: "edge", key: s.key } : { kind: "group", id: s.id });
		}));
		register([], "F2", canvasOnly(() => {
			const s = this.store.selection;
			if (s.kind === "nodes" && s.ids.length === 1) this.editText({ kind: "node", id: s.ids[0] });
			else if (s.kind === "edge") this.editText({ kind: "edge", key: s.key });
			else if (s.kind === "group") this.editText({ kind: "group", id: s.id });
		}));
	}

	/* ----------------------------- responsive layout ---------------------------- */

	/** wide: ≥900（属性栏常驻）｜narrow: 560–899（属性栏覆盖层，默认收起）｜tiny: <560（上下堆叠）。 */
	private layoutMode(): "wide" | "narrow" | "tiny" {
		const w = (this.runtime?.win ?? window).innerWidth;
		if (w >= 900) return "wide";
		if (w >= 560) return "narrow";
		return "tiny";
	}

	private applyLayout(): void {
		if (!this.inspectorEl) return;
		const mode = this.layoutMode();
		const changed = mode !== this.layout;
		this.modalEl.toggleClass("is-narrow", mode === "narrow");
		this.modalEl.toggleClass("is-tiny", mode === "tiny");
		this.modalEl.toggleClass("drawer-open", this.drawer?.open ?? false);
		if (!changed) {
			// 同一断点内窗口变窄/变宽时，属性栏的覆盖区域也变了。状态和用户缩放保留，
			// 但重新把当前选中对象挪进新的可用边界，否则面板会直接盖住它。
			if (this.inspectorEl.hasClass("is-open")) {
				this.runtime?.defer(() => this.fitSelectionAroundInspector(true, true));
			}
			return;
		}
		this.layout = mode;
		this.inspectorEl.removeClass("is-open");
		this.inspectorToggle?.toggleClass("is-hidden", mode === "wide");
		this.inspectorToggle?.setAttribute("aria-expanded", "false");
		// 断点切换后画布尺寸真正变了，才重新“适配”。tiny 下不让适配把图缩到看不清：保底 62%。
		this.runtime?.defer(() => this.canvas?.zoomFit(4, mode === "tiny" ? 0.55 : 0.2));
	}

	private toggleInspector(): void {
		if (this.layoutMode() === "wide") return;
		const open = !this.inspectorEl.hasClass("is-open");
		this.inspectorEl.toggleClass("is-open", open);
		this.inspectorToggle?.setAttribute("aria-expanded", String(open));
		this.runtime?.defer(() => this.fitSelectionAroundInspector(open));
	}

	/**
	 * 属性面板打开时只让“当前选中对象”露出来（必要时最小幅度平移），不整图上推、不改缩放；
	 * 关闭时若用户期间没自己平移/缩放，就把视图恢复原样。
	 */
	private fitSelectionAroundInspector(open: boolean, refit = false): void {
		if (!this.canvas || !this.inspectorEl) return;
		const canvas = this.canvas;
		if (open) {
			const wrap = this.modalEl.querySelector(".pg-canvas") as HTMLElement | null;
			if (!wrap) return;
			const cr = wrap.getBoundingClientRect();
			const or = this.inspectorEl.getBoundingClientRect();
			if (!cr.width || !or.width) return;
			// 首次打开记录原始位置；同一断点内重算避让时保留这份备份，关闭才能回到最初视图。
			if (!refit || !this.inspPanBackup) this.inspPanBackup = canvas.panOffset;
			const bounds = { left: cr.left + 6, top: cr.top + 6, right: cr.right - 6, bottom: cr.bottom - 6 };
			if (this.layoutMode() === "tiny") bounds.bottom = Math.min(bounds.bottom, or.top - 6);
			else bounds.right = Math.min(bounds.right, or.left - 6);
			canvas.bringSelectionInto(bounds, 14);
			this.inspPanAfter = canvas.panOffset;
			this.inspZoomAfter = canvas.zoomLevel;
			return;
		}
		const backup = this.inspPanBackup;
		const after = this.inspPanAfter;
		const zoomAfter = this.inspZoomAfter;
		this.inspPanBackup = null;
		this.inspPanAfter = null;
		this.inspZoomAfter = null;
		if (!backup || !after || zoomAfter === null) return;
		const pan = canvas.panOffset;
		const panSame = Math.abs(pan.x - after.x) < 0.5 && Math.abs(pan.y - after.y) < 0.5;
		const zoomSame = Math.abs(canvas.zoomLevel - zoomAfter) < 0.001;
		if (panSame && zoomSame) canvas.setPanOffset(backup.x, backup.y);
	}

	/** 窄窗下代码抽屉要占满弹窗宽度，所以打开时收起属性覆盖层，避免两者争同一块画布。 */
	private toggleDrawer(): void {
		this.drawer.toggle();
		const open = this.drawer.open;
		this.modalEl.toggleClass("drawer-open", open);
		if (open && this.layoutMode() !== "wide") {
			this.inspectorEl.removeClass("is-open");
			this.inspectorToggle?.setAttribute("aria-expanded", "false");
		}
		// 抽屉占据画布高度：只在图放不下时缩小并修正平移，不重置用户手动设置的缩放。
		const mode = this.layoutMode();
		const minZoom = mode === "tiny" ? 0.55 : 0.2;
		this.runtime?.defer(() => {
			if (!this.canvas) return;
			if (open) {
				// 记住打开前的比例，关抽屉时若用户没手动改过就还原，避免图被永久缩小。
				const before = this.canvas.zoomLevel;
				this.canvas.adjustToViewport(minZoom);
				this.drawerZoomBackup = this.canvas.zoomLevel < before ? before : null;
				this.drawerFitZoom = this.canvas.zoomLevel;
			} else if (!this.drawerZoomBackup && !this.drawerFitZoom) {
				this.canvas.adjustToViewport(minZoom);
			} else {
				const restore = this.drawerZoomBackup;
				const fit = this.drawerFitZoom;
				this.drawerZoomBackup = null;
				this.drawerFitZoom = null;
				// 只有“用户没在抽屉里手动改过缩放”时才还原；否则尊重用户当前比例，不再强行缩到适配。
				if (restore !== null && fit !== null && Math.abs(this.canvas.zoomLevel - fit) < 0.001) {
					this.canvas.setZoomLevel(restore);
				}
			}
		});
	}

}
