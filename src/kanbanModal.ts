import { App, Modal, Notice, setIcon } from "obsidian";
import { mountSvg } from "./mountSvg";
import { createFooter, createPreviewPanel, createStatusBar, updateEditorTitle, withSaving, type StatusBar } from "./editor/shell";
import { consumeEditorEscape } from "./editor/escape";
import { bindModalResizer } from "./editor/modalResize";
import { EditorRuntime } from "./editor/runtime";
import { bindDrawerSplitter } from "./editor/drawerSplitter";
import { SnapshotHistory } from "./editor/snapshotHistory";
import {
	moveKanbanCard,
	moveKanbanColumn,
	addKanbanCard,
	addKanbanColumn,
	deleteKanbanCard,
	deleteKanbanColumn,
	parseKanban,
	renameKanbanCard,
	renameKanbanColumn,
	serializeKanban,
	setKanbanCardMetadata,
	type KanbanDoc,
	type KanbanMetadataKey,
} from "./kanbanModel";
import { mountKanbanCanvas, type KanbanCanvasController, type KanbanMove } from "./editor/kanbanCanvas";
import type { ExportBackground } from "./exportTypes";
import { saveFailureMessage, type SaveOutcome } from "./editSession";
import { friendlyError } from "./validate";
import { showToast } from "./toast";
import { t } from "./i18n";

interface PeleLike {
	render(source: string, options?: Record<string, unknown>): { svg: string };
}

export interface KanbanOptions {
	app: App;
	source: string;
	pele: PeleLike;
	onSave(source: string): Promise<SaveOutcome> | SaveOutcome;
	exportFolder?: string;
	exportName?: string;
	exportScale?: 1 | 2 | 3 | 4;
	exportBackground?: ExportBackground;
	sizeRatio?: { width?: number; height?: number };
	onResize?(width: number, height: number): void;
}

const NEWLINE = String.fromCharCode(10);
const METADATA_FIELDS: { key: KanbanMetadataKey; label: string }[] = [
	{ key: "ticket", label: "Ticket" },
	{ key: "assigned", label: "Assigned" },
	{ key: "priority", label: "Priority" },
];

/** Source-preserving semantic Kanban canvas with a collapsed metadata drawer. */
export class KanbanModal extends Modal {
	private kanban: KanbanDoc;
	private runtime: EditorRuntime | null = null;
	private readonly history = new SnapshotHistory(60);
	private canvas: KanbanCanvasController | null = null;
	private dirty = false;
	private baseline = "";
	private selectedCardUid: string | null = null;
	private selectedColumnUid: string | null = null;
	private drawerOpen = false;
	private bodyEl: HTMLElement | null = null;
	private drawerEl: HTMLElement | null = null;
	private drawerContentEl: HTMLElement | null = null;
	private previewEl!: HTMLElement;
	private status!: StatusBar;
	private saveBtn: HTMLButtonElement | null = null;
	private undoBtn: HTMLButtonElement | null = null;
	private redoBtn: HTMLButtonElement | null = null;
	private drawerBtn: HTMLButtonElement | null = null;
	private keysInstalled = false;
	private pendingScrollLeft = 0;
	private drawerWidth = 260;
	private canvasHeight = 360;
	private applyDrawerSizing: (() => void) | null = null;
	private releaseDrawerResize: (() => void) | null = null;

	constructor(private readonly opts: KanbanOptions) {
		super(opts.app);
		this.kanban = parseKanban(opts.source);
	}

	close(): void {
		if (this.runtime) this.runtime.requestClose();
		else super.close();
	}

	onOpen(): void {
		this.modalEl.addClass("pg-modal", "pg-kanban-modal");
		const runtime = new EditorRuntime({
			app: this.opts.app,
			modalEl: this.modalEl,
			closeNative: () => super.close(),
			isDirty: () => this.dirty,
			save: () => this.save(),
			skin: { decorateOnOpen: true, clearOnClose: true },
		});
		this.runtime = runtime;
		this.applySize(runtime.win);
		const handle = this.modalEl.createDiv({ cls: "pg-resizer", attr: { "aria-label": t("拖动调整大小"), title: t("拖动调整大小") } });
		bindModalResizer(this.modalEl, handle, runtime, this.opts.onResize);
		this.dirty = false;
		this.drawerOpen = false;
		this.selectedCardUid = null;
		this.selectedColumnUid = null;
		updateEditorTitle(this, t("看板"), false);
		this.build();
		this.baseline = this.snapshot();
		this.history.reset(this.baseline);
		this.updateHistoryButtons();
		this.installKeys();
	}

	onClose(): void {
		this.runtime?.dispose();
		this.runtime = null;
		this.canvas?.destroy();
		this.canvas = null;
		this.bodyEl = null;
		this.drawerEl = null;
		this.drawerContentEl = null;
		this.contentEl.empty();
	}

	onEscapeKey(event: KeyboardEvent): void {
		const consumed = consumeEditorEscape(event, [
			() => {
				if (!this.canvas?.cancelDrag()) return false;
				event.preventDefault();
				return true;
			},
			() => {
				if (!this.isTyping()) return false;
				(event.target as HTMLElement | null)?.blur?.();
				event.preventDefault();
				return true;
			},
			() => {
				if (!this.drawerOpen) return false;
				this.setDrawerOpen(false);
				event.preventDefault();
				return true;
			},
			() => {
				if (!this.canvas?.clearSelection()) return false;
				this.selectedCardUid = null;
				this.selectedColumnUid = null;
				this.renderDrawer();
				event.preventDefault();
				return true;
			},
		]);
		if (!consumed) this.close();
	}

	private build(): void {
		this.releaseDrawerResize?.();
		this.releaseDrawerResize = null;
		this.pendingScrollLeft = this.contentEl.querySelector<HTMLElement>(".pg-kanban-board-host")?.scrollLeft ?? this.pendingScrollLeft;
		this.canvas?.destroy();
		this.canvas = null;
		this.contentEl.empty();
		this.status = createStatusBar(this.contentEl);
		const body = this.contentEl.createDiv({ cls: "pg-builder-body pg-kanban-layout" });
		this.bodyEl = body;
		body.addClass("has-canvas", "has-form-drawer");
		const canvasWrap = body.createDiv({ cls: "pg-builder-canvas pg-kanban-canvas-wrap" });
		const splitter = canvasWrap.createDiv({ cls: "pg-kanban-splitter", attr: { role: "separator", tabindex: "0", "aria-label": t("调整看板与详情宽度或高度") } });
		let startWidth = this.drawerWidth;
		let startHeight = this.canvasHeight;
		const applySizing = (): void => {
			splitter.hidden = !this.drawerOpen;
			if (!this.drawerOpen) {
				body.style.gridTemplateColumns = "";
				body.style.gridTemplateRows = "";
				return;
			}
			if (this.runtime!.win.innerWidth <= 900) {
				const maxCanvasHeight = Math.max(240, body.clientHeight - 362);
				this.canvasHeight = Math.max(240, Math.min(maxCanvasHeight, this.canvasHeight));
				body.style.gridTemplateColumns = "minmax(0, 1fr)";
				body.style.gridTemplateRows = this.canvasHeight + "px minmax(150px, 0.45fr) minmax(180px, 0.55fr)";
				return;
			}
			const maxWidth = Math.max(220, Math.min(440, body.clientWidth - 220 - 260 - 64));
			this.drawerWidth = Math.max(220, Math.min(maxWidth, this.drawerWidth));
			body.style.gridTemplateRows = "minmax(0, 1fr)";
			body.style.gridTemplateColumns = "minmax(220px, 1fr) " + this.drawerWidth + "px minmax(260px, 0.8fr)";
		};
		this.applyDrawerSizing = applySizing;
		const removeResize = () => {
			this.runtime!.win.removeEventListener("resize", applySizing);
			if (this.applyDrawerSizing === applySizing) this.applyDrawerSizing = null;
			if (this.releaseDrawerResize === releaseResize) this.releaseDrawerResize = null;
		};
		this.runtime!.win.addEventListener("resize", applySizing);
		const releaseResize = this.runtime!.onDispose(removeResize);
		this.releaseDrawerResize = releaseResize;
		bindDrawerSplitter(splitter, this.runtime!, (_deltaX, deltaY, phase) => {
			if (phase === "start") {
				startWidth = this.drawerWidth;
				startHeight = this.canvasHeight;
				return;
			}
			if (this.runtime!.win.innerWidth <= 900) {
				this.canvasHeight = startHeight + deltaY;
				this.applyDrawerSizing?.();
				return;
			}
			this.drawerWidth = startWidth - _deltaX;
			this.applyDrawerSizing?.();
		});
		const head = canvasWrap.createDiv({ cls: "pg-builder-canvas-head" });
		head.createSpan({ cls: "pg-label", text: t("看板") });
		const actions = head.createDiv({ cls: "pg-builder-canvas-actions" });
		this.undoBtn = actions.createEl("button", { cls: "clickable-icon pg-icon", attr: { "aria-label": t("撤销"), title: t("撤销") } });
		setIcon(this.undoBtn, "undo-2");
		this.undoBtn.addEventListener("click", () => this.undo());
		this.redoBtn = actions.createEl("button", { cls: "clickable-icon pg-icon", attr: { "aria-label": t("重做"), title: t("重做") } });
		setIcon(this.redoBtn, "redo-2");
		this.redoBtn.addEventListener("click", () => this.redo());
		const scrollLeft = actions.createEl("button", { cls: "pg-mini", text: "左移", attr: { type: "button", "aria-label": "向左浏览看板" } });
		scrollLeft.addEventListener("click", () => this.canvas?.scrollBy(-320));
		const scrollRight = actions.createEl("button", { cls: "pg-mini", text: "右移", attr: { type: "button", "aria-label": "向右浏览看板" } });
		scrollRight.addEventListener("click", () => this.canvas?.scrollBy(320));
		const addColumn = actions.createEl("button", { cls: "pg-mini", text: "+ 新建列", attr: { type: "button", "aria-label": "新建列" } });
		addColumn.addEventListener("click", () => this.addColumn());
		this.drawerBtn = actions.createEl("button", { cls: "pg-mini pg-builder-drawer-toggle", attr: { "aria-expanded": "false" } });
		this.drawerBtn.addEventListener("click", () => this.setDrawerOpen(!this.drawerOpen));
		const board = canvasWrap.createDiv({ cls: "pg-kanban-board-host" });
		this.canvas = mountKanbanCanvas(board, {
			columns: () => this.kanban.columns,
			selectCard: (uid) => {
				this.selectedCardUid = uid;
				this.selectedColumnUid = null;
				this.renderDrawer();
			},
			selectColumn: (uid) => {
				this.selectedColumnUid = uid;
				this.selectedCardUid = null;
				this.renderDrawer();
			},
			move: (move) => this.move(move),
			addColumn: () => this.addColumn(),
			addCard: (columnUid) => this.addCard(columnUid),
			renameColumn: (uid, title) => this.renameColumn(uid, title),
			renameCard: (uid, title) => this.renameCard(uid, title),
			deleteColumn: (uid) => this.deleteColumn(uid),
			deleteCard: (uid) => this.deleteCard(uid),
			clearSelection: () => {
				this.selectedCardUid = null;
				this.selectedColumnUid = null;
			},
			blank: () => {
				this.selectedCardUid = null;
				this.selectedColumnUid = null;
				this.setDrawerOpen(false);
				this.renderDrawer();
			},
			runtime: this.runtime!,
		});
		board.scrollLeft = this.pendingScrollLeft;

		const drawer = body.createDiv({ cls: "pg-builder-form-drawer pg-kanban-drawer", attr: { id: "pg-kanban-fields" } });
		this.drawerEl = drawer;
		const drawerHead = drawer.createDiv({ cls: "pg-builder-drawer-head" });
		drawerHead.createSpan({ cls: "pg-label", text: t("卡片详情") });
		this.drawerBtn.setAttribute("aria-controls", drawer.id);
		this.drawerContentEl = drawer.createDiv({ cls: "pg-builder-form pg-kanban-details" });
		const previewHost = body.createDiv({ cls: "pg-builder-preview" });
		this.previewEl = createPreviewPanel(previewHost).body;
		const footer = createFooter(this.contentEl, [
			{ label: t("还原"), onClick: () => this.revertAll() },
			{ label: t("关闭"), onClick: () => this.close() },
			{ label: t("导出"), cls: "pg-export", onClick: (event) => this.openExportMenu(event) },
			{ label: t("保存"), primary: true, onClick: () => {
				const runtime = this.runtime;
				void this.save().then((ok) => { if (ok) runtime?.closeAfterSave(); });
			} },
		]);
		footer.querySelector<HTMLButtonElement>("button.pg-export")?.setAttribute("title", t("导出当前预览，包含尚未保存的修改"));
		this.saveBtn = footer.querySelector<HTMLButtonElement>("button.mod-cta");
		this.setDrawerOpen(false);
		this.renderDrawer();
		this.renderPreviewNow();
	}

	private renderDrawer(): void {
		const content = this.drawerContentEl;
		if (!content) return;
		content.empty();
		const card = this.kanban.columns.flatMap((column) => column.cards).find((item) => item.uid === this.selectedCardUid);
		if (!card) {
			if (this.selectedColumnUid) {
				const column = this.kanban.columns.find((item) => item.uid === this.selectedColumnUid);
				content.createEl("p", { cls: "pg-hint", text: t("已选择此列。") });
				if (column) {
					const title = content.createEl("input", { cls: "pg-input", attr: { type: "text", "aria-label": "列标题" } });
					title.value = column.title;
					title.addEventListener("change", () => this.renameColumn(column.uid, title.value));
					const remove = content.createEl("button", { cls: "pg-mini", text: "删除列", attr: { type: "button" } });
					remove.addEventListener("click", () => this.deleteColumn(column.uid));
				}
			} else content.createEl("p", { cls: "pg-hint", text: t("选择一张卡片以编辑元数据。") });
			return;
		}
		content.createEl("h3", { cls: "pg-kanban-detail-title", text: card.title });
		const title = content.createEl("input", { cls: "pg-input", attr: { type: "text", "aria-label": "卡片标题" } });
		title.value = card.title;
		title.addEventListener("change", () => this.renameCard(card.uid, title.value));
		for (const field of METADATA_FIELDS) {
			const wrap = content.createDiv({ cls: "pg-field" });
			const inputId = `pg-kanban-${field.key}`;
			wrap.createEl("label", { cls: "pg-label", text: field.label, attr: { for: inputId } });
			const input = wrap.createEl("input", { cls: "pg-input", attr: { id: inputId, type: "text" } });
			input.value = card.metadata[field.key] ?? "";
			input.addEventListener("change", () => {
				const previous = this.kanban.columns.flatMap((column) => column.cards)
					.find((item) => item.uid === card.uid)?.metadata[field.key] ?? "";
				if (input.value === previous) return;
				try {
					const next = structuredClone(this.kanban);
					setKanbanCardMetadata(next, card.uid, field.key, input.value);
					const source = serializeKanban(next);
					this.mountPreview(source);
					this.kanban = next;
				} catch (error) {
					const message = error instanceof Error ? error.message : String(error);
					new Notice(friendlyError(message).split(NEWLINE)[0] ?? message);
					input.value = previous;
					return;
				}
				this.runtime?.cancelPreview();
				this.markChanged(true, false);
				this.canvas?.refresh();
			});
		}
		const remove = content.createEl("button", { cls: "pg-mini", text: "删除卡片", attr: { type: "button" } });
		remove.addEventListener("click", () => this.deleteCard(card.uid));
	}

	private addColumn(): void {
		const uid = addKanbanColumn(this.kanban, "新建列");
		this.selectedColumnUid = uid;
		this.selectedCardUid = null;
		this.markChanged(true);
		this.canvas?.refresh();
		this.renderDrawer();
	}

	private addCard(columnUid: string): void {
		const uid = addKanbanCard(this.kanban, columnUid, "新建卡片");
		this.selectedCardUid = uid;
		this.selectedColumnUid = null;
		this.markChanged(true);
		this.canvas?.refresh();
		this.renderDrawer();
		this.setDrawerOpen(true);
	}

	private renameColumn(uid: string, title: string): void {
		if (!title.trim()) return;
		renameKanbanColumn(this.kanban, uid, title.trim());
		this.markChanged(true);
		this.canvas?.refresh();
		this.renderDrawer();
	}

	private renameCard(uid: string, title: string): void {
		if (!title.trim()) return;
		renameKanbanCard(this.kanban, uid, title.trim());
		this.markChanged(true);
		this.canvas?.refresh();
		this.renderDrawer();
	}

	private deleteColumn(uid: string): void {
		deleteKanbanColumn(this.kanban, uid);
		this.selectedColumnUid = null;
		this.selectedCardUid = null;
		this.markChanged(true);
		this.canvas?.refresh();
		this.renderDrawer();
	}

	private deleteCard(uid: string): void {
		deleteKanbanCard(this.kanban, uid);
		this.selectedCardUid = null;
		this.markChanged(true);
		this.canvas?.refresh();
		this.renderDrawer();
	}

	private move(move: KanbanMove): void {
		if (move.kind === "card") {
			moveKanbanCard(this.kanban, move.uid, move.columnUid, move.index);
			this.selectedCardUid = move.uid;
			this.selectedColumnUid = null;
		} else {
			moveKanbanColumn(this.kanban, move.uid, move.index);
			this.selectedColumnUid = move.uid;
			this.selectedCardUid = null;
		}
		this.markChanged(true);
		this.canvas?.refresh();
		this.renderDrawer();
	}

	private setDrawerOpen(open: boolean): void {
		this.drawerOpen = open;
		this.bodyEl?.toggleClass("is-form-open", open);
		this.applyDrawerSizing?.();
		if (this.drawerEl) this.drawerEl.hidden = !open;
		if (this.drawerBtn) {
			this.drawerBtn.setAttribute("aria-expanded", String(open));
			this.drawerBtn.setAttribute("aria-label", open ? t("收起卡片详情") : t("展开卡片详情"));
			this.drawerBtn.textContent = open ? t("收起详情") : t("编辑详情");
		}
	}

	private markChanged(pushHistory: boolean, schedulePreview = true): void {
		if (pushHistory) {
			this.history.push(this.snapshot());
			this.updateHistoryButtons();
		}
		this.markDirty();
		if (schedulePreview) this.runtime?.schedulePreview(200, () => this.renderPreviewNow());
	}

	private snapshot(): string {
		return serializeKanban(this.kanban);
	}

	private markDirty(): void {
		const dirty = this.snapshot() !== this.baseline;
		if (dirty === this.dirty) return;
		this.dirty = dirty;
		updateEditorTitle(this, t("看板"), dirty);
	}

	private renderPreviewNow(): void {
		if (!this.contentEl.isConnected) return;
		const source = this.snapshot();
		try {
			this.mountPreview(source);
		} catch (error) {
			this.previewEl.empty();
			const message = error instanceof Error ? error.message : String(error);
			const first = friendlyError(message).split(NEWLINE)[0] ?? message;
			this.previewEl.createEl("p", { cls: "pg-preview-error", text: first });
			this.status.set("error", first);
			this.setSaveEnabled(false);
		}
	}

	private mountPreview(source: string): void {
		const result = this.opts.pele.render(source, { idPrefix: "pg-kanban" });
		mountSvg(this.previewEl, result.svg);
		this.status.set("ok", t("语法有效 · {n} 行").replace("{n}", String(source.split(NEWLINE).length)));
		this.setSaveEnabled(true);
	}

	private setSaveEnabled(enabled: boolean): void {
		if (!this.saveBtn) return;
		this.saveBtn.disabled = !enabled;
		this.saveBtn.toggleClass("is-disabled", !enabled);
	}

	private revertAll(): void {
		this.kanban = parseKanban(this.baseline);
		this.dirty = false;
		this.selectedCardUid = null;
		this.selectedColumnUid = null;
		this.history.reset(this.baseline);
		updateEditorTitle(this, t("看板"), false);
		this.build();
		this.updateHistoryButtons();
	}

	private async save(): Promise<boolean> {
		if (!this.dirty) return true;
		const source = this.snapshot();
		try {
			this.opts.pele.render(source, { idPrefix: "pg-kanban" });
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			new Notice(t("这一版还渲染不了，先没写回：") + friendlyError(message).split(NEWLINE)[0]);
			return false;
		}
		const runtime = this.runtime;
		const outcome = await withSaving(this.saveBtn, () => this.opts.onSave(source));
		if (this.runtime !== runtime) return outcome.ok;
		if (!outcome.ok) {
			new Notice(saveFailureMessage(outcome) ?? t("写回失败，这次修改没有写入。"));
			return false;
		}
		this.dirty = false;
		this.baseline = source;
		updateEditorTitle(this, t("看板"), false);
		showToast(t("已保存到笔记"));
		return true;
	}

	private openExportMenu(event: MouseEvent): void {
		this.runtime?.openExportMenu(event, () => ({
			pele: this.opts.pele,
			source: this.snapshot(),
			name: this.opts.exportName ?? "diagram",
			folder: this.opts.exportFolder ?? t("Pele 导出"),
			svgEl: this.previewEl.querySelector<SVGSVGElement>("svg.pele"),
		}), { scale: this.opts.exportScale ?? 3, background: this.opts.exportBackground ?? "skin" });
	}

	private updateHistoryButtons(): void {
		if (this.undoBtn) this.undoBtn.disabled = !this.history.canUndo;
		if (this.redoBtn) this.redoBtn.disabled = !this.history.canRedo;
	}

	private undo(): void {
		const snapshot = this.history.undo();
		if (snapshot === null) return;
		this.applySnapshot(snapshot);
	}

	private redo(): void {
		const snapshot = this.history.redo();
		if (snapshot === null) return;
		this.applySnapshot(snapshot);
	}

	private applySnapshot(snapshot: string): void {
		this.kanban = parseKanban(snapshot);
		this.selectedCardUid = null;
		this.selectedColumnUid = null;
		this.markDirty();
		this.build();
		this.updateHistoryButtons();
	}

	private installKeys(): void {
		if (this.keysInstalled) return;
		this.keysInstalled = true;
		const historyOnly = (run: () => void) => (): boolean => {
			if (this.isTyping()) return true;
			run();
			return false;
		};
		this.scope.register(["Mod"], "z", historyOnly(() => this.undo()));
		this.scope.register(["Mod", "Shift"], "z", historyOnly(() => this.redo()));
		this.scope.register(["Mod"], "y", historyOnly(() => this.redo()));
		this.scope.register([], "Delete", () => {
			if (this.isTyping() || !this.selectedCardUid) return true;
			this.deleteCard(this.selectedCardUid);
			return false;
		});
	}

	private isTyping(): boolean {
		const active = this.modalEl.ownerDocument.activeElement as HTMLElement | null;
		return active?.localName === "input" || active?.localName === "textarea" || active?.isContentEditable === true;
	}

	private applySize(win: Window): void {
		const ratio = this.opts.sizeRatio;
		const width = ratio?.width && ratio.width > 0.25 && ratio.width <= 1 ? `${Math.round(win.innerWidth * ratio.width)}px` : "min(1280px, 96vw)";
		const height = ratio?.height && ratio.height > 0.25 && ratio.height <= 1 ? `${Math.round(win.innerHeight * ratio.height)}px` : "min(820px, 92vh)";
		this.modalEl.setCssStyles({ width, height });
	}
}
