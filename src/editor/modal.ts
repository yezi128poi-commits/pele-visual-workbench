/**
 * Flowchart editor window: toolbar, Pele canvas, inspector, code drawer.
 * All state lives in `EditorStore`; this class only wires views to it.
 */

import { Modal, Notice, setIcon, type App } from "obsidian";
import type { EditSafety, UnknownSyntax } from "../editCapability";
import { saveFailureMessage, type SaveOutcome } from "../editSession";
import { t } from "../i18n";
import { normalizeDirection } from "../model";
import * as ops from "../flow/ops";
import { showExportMenu, type ExportBackground } from "../export";
import { clearEditorAppearance, decorateEditorSkin } from "../appearance";
import { HelpModal } from "../helpModal";
import { EditorStore, type ChangeReason } from "./store";
import { PeleCanvas, type Hit, type Pele } from "./canvas";
import { Inspector } from "./inspector";
import { CodeDrawer } from "./drawer";
import { openContextMenu } from "./menus";
import { placeFixed } from "./floating";
import { edit, type EditorContext } from "./context";
import { friendlyError } from "../validate";
import { DirtyCloseGuard } from "./dirtyClose";
import type { ColorPreset, ColorSeriesPreset } from "../colorSeries";
import { showToast } from "../toast";
import { decideEscapeStep } from "./escape";
import { createFooter, createStatusBar, setEditorTitle, updateEditorTitle, withSaving, type StatusBar } from "./shell";

export interface FlowEditorOptions {
	app: App;
	source: string;
	pele: Pele;
	/** Write the new block body; conflict/failure keeps the window open. */
	onSave(source: string): Promise<SaveOutcome>;
	exportFolder: string;
	exportName: string;
	exportScale?: 1 | 2 | 3 | 4;
	exportBackground?: ExportBackground;
	sizeRatio?: { width?: number; height?: number };
	onResize?(width: number, height: number): void;
	/** 能力判定结果：partial 时在画布上方提示未识别语法。 */
	safety?: EditSafety;
	unknown?: UnknownSyntax[];
	reason?: string;
	/** 把当前草稿转给源码面板；不传则不显示“改用源码编辑”。 */
	onOpenSource?(draft: string): void;
	/** Reusable presets from plugin settings. */
	presets?: { colorPresets?: ColorPreset[]; seriesPresets?: ColorSeriesPreset[] };
	onPresetsChanged?(colorPresets: ColorPreset[], seriesPresets: ColorSeriesPreset[]): void;
}

export class FlowEditorModal extends Modal {
	private store: EditorStore;
	private canvas!: PeleCanvas;
	private inspector!: Inspector;
	private drawer!: CodeDrawer;
	private ctx!: EditorContext;
	private zoomLabel!: HTMLElement;
	private dirSelect!: HTMLSelectElement;
	private undoBtn!: HTMLButtonElement;
	private redoBtn!: HTMLButtonElement;
	private saveBtn!: HTMLButtonElement;
	private status!: StatusBar;
	private inspectorEl!: HTMLElement;
	private inspectorToggle: HTMLButtonElement | null = null;
	private layout: "wide" | "narrow" | "tiny" | null = null;
	private drawerZoomBackup: number | null = null;
	private drawerFitZoom: number | null = null;
	private inspPanBackup: { x: number; y: number } | null = null;
	private inspPanAfter: { x: number; y: number } | null = null;
	private inspZoomAfter: number | null = null;
	private readonly onWindowResize = (): void => this.applyLayout();
	private unsubscribe: (() => void) | null = null;
	private inlineEditor: HTMLInputElement | null = null;
	private readonly guard: DirtyCloseGuard;

	constructor(private readonly opts: FlowEditorOptions) {
		super(opts.app);
		this.store = new EditorStore(opts.source);
		this.guard = new DirtyCloseGuard(
			opts.app,
			() => this.store.dirty,
			() => this.save(),
			() => this.forceClose(),
		);
	}

	/** 绕过未保存询问；必须直接调用 super.close()。 */
	private forceClose(): void {
		super.close();
	}

	onOpen(): void {
		this.modalEl.addClass("pg-modal");
		decorateEditorSkin(this.modalEl);
		this.applySize();
		setEditorTitle(this, t("流程图"));
		this.installResizer();
		this.buildToolbar();
		this.status = createStatusBar(this.contentEl);
		this.buildSafetyBanner();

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
			openSource: this.opts.onOpenSource
				? () => {
					const draft = this.sourceDraft();
					// Do not leave two editors for the same block open at once.
					this.guard.forceClose();
					this.opts.onOpenSource?.(draft);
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
			{ label: t("还原"), cls: "pg-cancel", onClick: () => this.revertToOriginal() },
			{
				label: t("保存"),
				primary: true,
				cls: "pg-save",
				onClick: () => {
					void this.save().then((ok) => {
						if (ok) this.guard.forceClose();
					});
				},
			},
		]);
		const footButtons = foot.querySelectorAll("button");
		this.saveBtn = footButtons[1] as HTMLButtonElement;
		window.addEventListener("resize", this.onWindowResize);

		this.unsubscribe = this.store.subscribe((reason) => this.refresh(reason));
		this.refresh("edit");
		this.registerKeys();
	}

	onClose(): void {
		clearEditorAppearance(this.modalEl);
		this.unsubscribe?.();
		window.removeEventListener("resize", this.onWindowResize);
		this.drawer?.dispose();
		this.canvas?.dispose();
		this.inlineEditor?.remove();
		this.contentEl.empty();
	}

	/** Closing with unsaved changes asks first (Esc, ×, click outside). */
	close(): void {
		this.guard.close();
	}

	/* -------------------------------- refresh -------------------------------- */

	private refresh(reason: ChangeReason): void {
		const { source, edgeOrder } = this.store.output;
		// Selecting another node while a text field still has focus: the canvas
		// calls preventDefault() on pointerdown so the field never blurs and the
		// inspector would keep showing the previous node. Commit and blur first.
		if (reason === "selection") this.inspector.blurActiveField();
		if (reason !== "selection") {
			this.canvas.render(source, this.store.doc, edgeOrder);
			this.dirSelect.value = normalizeDirection(this.store.doc.direction);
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
			window.setTimeout(() => this.fitSelectionAroundInspector(true, true), 0);
		}
		this.drawer.sync(reason === "selection");
		this.undoBtn.toggleClass("is-disabled", !this.store.canUndo);
		this.redoBtn.toggleClass("is-disabled", !this.store.canRedo);
		this.saveBtn.toggleClass("is-dirty", this.store.dirty);
		this.saveBtn.disabled = Boolean(this.drawer.error) || Boolean(this.store.appearanceIssue);
		updateEditorTitle(this, t("流程图"), this.store.dirty);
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
		const el = document.activeElement;
		if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return;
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
		this.saving = true;
		try {
			const outcome = await withSaving(this.saveBtn, () => this.opts.onSave(this.store.source));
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
	private buildSafetyBanner(): void {
		if (this.opts.safety !== "partial") return;
		const unknown = this.opts.unknown ?? [];
		const banner = this.contentEl.createDiv({ cls: "pg-safety-banner" });
		const text = banner.createDiv({ cls: "pg-safety-text" });
		text.createEl("strong", { text: t("部分支持") });
		const count = unknown.length;
		const lineMapped = unknown.filter((item) => item.line !== null).length;
		const detail = count > 0 ? (lineMapped === count ? `${count} 行` : `${count} 处`) : t("部分语法");
		text.createSpan({
			text: ` · ${detail}${t("解析器未识别，已原样保留；结构编辑可能影响这些语句。")}`,
		});
		if (this.opts.reason) text.createEl("p", { cls: "pg-safety-reason", text: this.opts.reason });
		if (unknown.length) {
			const sample = unknown
				.slice(0, 3)
				.map((item) => (item.line !== null ? `第 ${item.line} 行：${item.text}` : item.text))
				.join(" · ");
			text.createEl("p", { cls: "pg-safety-sample", text: sample });
		}
		if (this.opts.onOpenSource) {
			const btn = banner.createEl("button", { cls: "pg-safety-action", text: t("改用源码编辑") });
			btn.addEventListener("click", () => {
				const draft = this.sourceDraft();
				// 先关结构编辑器，再开源码面板，避免两个 Modal 叠在一起。
				this.guard.forceClose();
				this.opts.onOpenSource?.(draft);
			});
		}
	}

	private addNodeAndEdit(): void {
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
		else if (s.kind === "group") edit(this.ctx, (d) => ops.unpackSubgraph(d, s.id), { kind: "none" });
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
		if (target.kind === "node") {
			current = doc.nodes.find((n) => n.id === target.id)?.label ?? "";
			this.canvas.reveal(target.id);
			rect = this.canvas.nodeRect(target.id);
		} else if (target.kind === "edge") {
			current = doc.edges.find((e) => e.key === target.key)?.label ?? "";
			rect = this.canvas.edgeRect(target.key);
		} else if (target.kind === "group") {
			current = doc.groups.find((g) => g.id === target.id)?.title ?? "";
			rect = this.modalEl.querySelector(`g.pele-cluster[data-id="${CSS.escape(target.id)}"]`)?.getBoundingClientRect() ?? null;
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
		placeFixed(input, rect.left + rect.width / 2 - width / 2, target.kind === "group" ? rect.top : rect.top + rect.height / 2 - 16);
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
			else if (target.kind === "group") edit(this.ctx, (d) => ops.renameGroup(d, target.id, value));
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
		window.requestAnimationFrame(() => {
			input.focus();
			input.select();
		});
	}
	/* ---------------------------------- UI ---------------------------------- */

	private buildToolbar(): void {
		const bar = this.contentEl.createDiv({ cls: "pg-toolbar" });
		this.undoBtn = this.icon(bar, "undo-2", `${t("撤销")} (Ctrl+Z)`, () => this.store.undo());
		this.redoBtn = this.icon(bar, "redo-2", `${t("重做")} (Ctrl+Shift+Z)`, () => this.store.redo());
		bar.createSpan({ cls: "pg-sep" });
		this.icon(bar, "plus", t("新建节点"), () => this.addNodeAndEdit());
		this.icon(bar, "git-branch-plus", `${t("添加子节点")} (Tab)`, () => this.addRelative("child"));
		this.icon(bar, "box-select", t("打包为子图"), () => {
			const ids = this.store.selectedNodes;
			if (!ids.length) {
				new Notice(t("先选中节点（Shift+点击或 Shift+拖框可多选）"));
				return;
			}
			let gid: string | null = null;
			edit(this.ctx, (d) => void (gid = ops.packSubgraph(d, ids)));
			if (gid) this.editText({ kind: "group", id: gid });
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
			this.dirSelect.createEl("option", { text: label, value });
		}
		this.dirSelect.addEventListener("change", () => edit(this.ctx, (d) => ops.setDirection(d, this.dirSelect.value)));

		bar.createSpan({ cls: "pg-spacer" });
		this.icon(bar, "code-2", `${t("查看代码")} (Ctrl+/)`, () => this.toggleDrawer());
		this.inspectorToggle = this.icon(bar, "panel-right", t("属性面板"), () => this.toggleInspector());
		this.inspectorToggle.addClass("pg-inspector-toggle", "is-hidden");
		this.inspectorToggle.setAttribute("aria-expanded", "false");
		this.icon(bar, "download", t("导出"), (event) =>
			showExportMenu(event, {
				app: this.app,
				pele: this.opts.pele,
				source: this.store.source,
				name: this.opts.exportName,
				folder: this.opts.exportFolder,
				svgEl: this.canvas?.svgElement ?? null,
				scopeEl: this.modalEl,
			}, { scale: this.opts.exportScale ?? 3, background: this.opts.exportBackground ?? "skin" }),
		);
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
		const btn = parent.createEl("button", { cls: "clickable-icon pg-icon", attr: { "aria-label": label } });
		setIcon(btn, name);
		btn.addEventListener("click", onClick);
		return btn;
	}

	private isTyping(): boolean {
		const el = document.activeElement;
		return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el as HTMLElement | null)?.isContentEditable === true;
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
		const step = decideEscapeStep({
			typing: this.isTyping(),
			overlayOpen: this.canvas?.edgeMenuOpen ?? false,
			hasSelection: this.store.selection.kind !== "none",
		});
		event.preventDefault();
		if (step === "blur-input") {
			const active = document.activeElement;
			if (active instanceof HTMLElement) active.blur();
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
	private registerKeys(): void {
		// Returning true lets the event through (native text undo inside inputs).
		const canvasOnly = (fn: () => void) => (): boolean => {
			if (this.isTyping()) return true;
			fn();
			return false;
		};
		this.scope.register(["Mod"], "z", canvasOnly(() => this.store.undo()));
		this.scope.register(["Mod", "Shift"], "z", canvasOnly(() => this.store.redo()));
		this.scope.register(["Mod"], "y", canvasOnly(() => this.store.redo()));
		this.scope.register(["Mod"], "s", () => {
			void this.save();
			return false;
		});
		this.scope.register(["Mod"], "/", () => {
			this.toggleDrawer();
			return false;
		});
		this.scope.register(["Mod"], "a", canvasOnly(() => this.store.select({ kind: "nodes", ids: this.store.doc.nodes.map((n) => n.id) })));
		this.scope.register([], "Delete", canvasOnly(() => this.deleteSelection()));
		this.scope.register([], "Backspace", canvasOnly(() => this.deleteSelection()));
		this.scope.register([], "Tab", canvasOnly(() => this.addRelative("child")));
		this.scope.register([], "Enter", canvasOnly(() => {
			const s = this.store.selection;
			if (s.kind === "nodes" && s.ids.length === 1) this.addRelative("sibling");
			else if (s.kind === "edge" || s.kind === "group") this.editText(s.kind === "edge" ? { kind: "edge", key: s.key } : { kind: "group", id: s.id });
		}));
		this.scope.register([], "F2", canvasOnly(() => {
			const s = this.store.selection;
			if (s.kind === "nodes" && s.ids.length === 1) this.editText({ kind: "node", id: s.ids[0] });
			else if (s.kind === "edge") this.editText({ kind: "edge", key: s.key });
			else if (s.kind === "group") this.editText({ kind: "group", id: s.id });
		}));
	}

	/* ----------------------------- responsive layout ---------------------------- */

	/** wide: ≥900（属性栏常驻）｜narrow: 560–899（属性栏覆盖层，默认收起）｜tiny: <560（上下堆叠）。 */
	private layoutMode(): "wide" | "narrow" | "tiny" {
		const w = window.innerWidth;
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
				window.setTimeout(() => this.fitSelectionAroundInspector(true, true), 0);
			}
			return;
		}
		this.layout = mode;
		this.inspectorEl.removeClass("is-open");
		this.inspectorToggle?.toggleClass("is-hidden", mode === "wide");
		this.inspectorToggle?.setAttribute("aria-expanded", "false");
		// 断点切换后画布尺寸真正变了，才重新“适配”。tiny 下不让适配把图缩到看不清：保底 62%。
		window.setTimeout(() => this.canvas?.zoomFit(4, mode === "tiny" ? 0.55 : 0.2), 0);
	}

	private toggleInspector(): void {
		if (this.layoutMode() === "wide") return;
		const open = !this.inspectorEl.hasClass("is-open");
		this.inspectorEl.toggleClass("is-open", open);
		this.inspectorToggle?.setAttribute("aria-expanded", String(open));
		window.setTimeout(() => this.fitSelectionAroundInspector(open), 0);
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
		window.setTimeout(() => {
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
		}, 0);
	}

	private applySize(): void {
		const vw = window.innerWidth;
		const vh = window.innerHeight;
		const ratio = this.opts.sizeRatio;
		const ratioW = ratio?.width && ratio.width > 0.25 && ratio.width <= 1 ? ratio.width : null;
		const ratioH = ratio?.height && ratio.height > 0.25 && ratio.height <= 1 ? ratio.height : null;
		// 记忆比例是从大窗口拖出来的：700px 窗口上 0.65 会把弹窗压到 455px、画布只剩 160px。
		// 视口 < 900 时忽略宽度比例，改用默认尺寸；只影响本次显示，不回写 settings。
		const w = vw >= 900 && ratioW ? `${Math.round(vw * ratioW)}px` : "min(1180px, 94vw)";
		const h = vh >= 700 && ratioH ? `${Math.round(vh * ratioH)}px` : "min(820px, 88vh)";
		this.modalEl.setCssStyles({ width: w, height: h });
	}

	/** Bottom-right grip: drag to resize, remembered as a viewport ratio. */
	private installResizer(): void {
		const handle = this.modalEl.createDiv({ cls: "pg-resizer", attr: { "aria-label": t("拖动调整大小") } });
		handle.addEventListener("pointerdown", (evt) => {
			evt.preventDefault();
			evt.stopPropagation();
			const rect = this.modalEl.getBoundingClientRect();
			const onMove = (e: PointerEvent): void => {
				const w = Math.min(Math.max(620, rect.width + e.clientX - evt.clientX), window.innerWidth - 48);
				const h = Math.min(Math.max(420, rect.height + e.clientY - evt.clientY), window.innerHeight - 48);
				this.modalEl.setCssStyles({ width: `${Math.round(w)}px`, height: `${Math.round(h)}px` });
			};
			const onUp = (): void => {
				window.removeEventListener("pointermove", onMove);
				window.removeEventListener("pointerup", onUp);
				document.body.removeClass("pg-resizing");
				const next = this.modalEl.getBoundingClientRect();
				this.opts.onResize?.(next.width / window.innerWidth, next.height / window.innerHeight);
			};
			document.body.addClass("pg-resizing");
			window.addEventListener("pointermove", onMove);
			window.addEventListener("pointerup", onUp);
		});
	}
}
