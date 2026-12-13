import { App, Modal, Notice, setIcon } from "obsidian";
import { mountTimelineCanvas } from "./editor/timelineCanvas";
import { consumeEditorEscape } from "./editor/escape";
import { bindModalResizer } from "./editor/modalResize";
import { bindDrawerSplitter } from "./editor/drawerSplitter";
import { EditorRuntime } from "./editor/runtime";
import { createFooter, createPreviewPanel, createStatusBar, updateEditorTitle, withSaving, type StatusBar } from "./editor/shell";
import { SnapshotHistory } from "./editor/snapshotHistory";
import { saveFailureMessage, type SaveOutcome } from "./editSession";
import type { ExportBackground } from "./exportTypes";
import { t } from "./i18n";
import { mountSvg } from "./mountSvg";
import {
	addTimelineEvent, deleteTimelineEvent, parseTimeline, serializeTimeline, setTimelineDirection,
	updateTimelineAccDescr, updateTimelineAccTitle, updateTimelineEvent, updateTimelineTitle,
	type TimelineDirection, type TimelineDoc,
} from "./timelineModel";
import { friendlyError } from "./validate";

export interface TimelineOptions {
	app: App;
	source: string;
	pele: { render(source: string, options?: Record<string, unknown>): { svg: string } };
	onSave(source: string): Promise<SaveOutcome> | SaveOutcome;
	exportFolder?: string;
	exportName?: string;
	exportScale?: 1 | 2 | 3 | 4;
	exportBackground?: ExportBackground;
	sizeRatio?: { width?: number; height?: number };
	onResize?(width: number, height: number): void;
}

export class TimelineModal extends Modal {
	private model: TimelineDoc;
	private baseline: string;
	private readonly history = new SnapshotHistory();
	private runtime: EditorRuntime | null = null;
	private canvas: ReturnType<typeof mountTimelineCanvas> | null = null;
	private selection: string | null = null;
	private saving = false;
	private drawer!: HTMLElement;
	private drawerButton!: HTMLButtonElement;
	private preview!: HTMLElement;
	private status!: StatusBar;
	private feedback!: HTMLElement;
	private saveButton!: HTMLButtonElement;
	private undoButton!: HTMLButtonElement;
	private redoButton!: HTMLButtonElement;
	private applyDrawerSizing: (() => void) | null = null;

	constructor(private readonly opts: TimelineOptions) {
		super(opts.app);
		this.model = parseTimeline(opts.source);
		this.baseline = opts.source;
	}

	close(): void {
		if (this.runtime) this.runtime.requestClose();
		else super.close();
	}

	onOpen(): void {
		this.modalEl.addClass("pg-modal", "pg-timeline-modal");
		const runtime = new EditorRuntime({
			app: this.opts.app,
			modalEl: this.modalEl,
			closeNative: () => super.close(),
			isDirty: () => this.source() !== this.baseline,
			save: () => this.save(),
			skin: { decorateOnOpen: true, clearOnClose: true },
		});
		this.runtime = runtime;
		this.selection = null;
		this.history.reset(this.source());
		const { width, height } = this.opts.sizeRatio ?? {};
		this.modalEl.setCssStyles({
			width: width && width > 0.25 && width <= 1 ? Math.round(runtime.win.innerWidth * width) + "px" : "min(1280px, 96vw)",
			height: height && height > 0.25 && height <= 1 ? Math.round(runtime.win.innerHeight * height) + "px" : "min(820px, 92vh)",
		});
		bindModalResizer(this.modalEl, this.modalEl.createDiv({ cls: "pg-resizer", attr: { title: t("拖动调整大小") } }), runtime, this.opts.onResize);
		this.status = createStatusBar(this.contentEl);
		const tools = this.contentEl.createDiv({ cls: "pg-timeline-tools pg-timeline-toolbar" });
		this.undoButton = this.historyButton(tools, "undo-2", t("撤销"), () => this.history.undo());
		this.redoButton = this.historyButton(tools, "redo-2", t("重做"), () => this.history.redo());
		this.drawerButton = tools.createEl("button", { attr: { type: "button", "aria-controls": "pg-timeline-details" } });
		this.drawerButton.addEventListener("click", () => this.setDrawer(this.drawer.hidden));
		this.feedback = tools.createSpan({ cls: "pg-timeline-feedback", attr: { role: "alert" } });

		const layout = this.contentEl.createDiv({ cls: "pg-timeline-layout" });
		const host = layout.createDiv({ cls: "pg-timeline-canvas" });
		this.drawer = layout.createEl("aside", { cls: "pg-timeline-drawer", attr: { id: "pg-timeline-details", "aria-label": t("编辑详情") } });
		this.preview = createPreviewPanel(layout.createDiv({ cls: "pg-timeline-preview" })).body;
		const splitter = layout.createDiv({ cls: "pg-timeline-splitter", attr: { role: "separator", tabindex: "0", "aria-label": t("调整详情高度") } });
		let drawerHeight = Math.round(runtime.win.innerHeight * 0.24);
		let startHeight = drawerHeight;
		this.applyDrawerSizing = () => {
			splitter.hidden = this.drawer.hidden;
			if (this.drawer.hidden) {
				layout.style.gridTemplateRows = "";
				return;
			}
			const stacked = runtime.win.innerWidth <= 900;
			const available = layout.clientHeight;
			const minimumOtherRows = stacked ? 344 : 192;
			drawerHeight = Math.max(150, Math.min(Math.max(150, available - minimumOtherRows), drawerHeight));
			layout.style.gridTemplateRows = stacked
				? "minmax(180px, 1.4fr) " + drawerHeight + "px minmax(140px, 1fr)"
				: "minmax(180px, 1fr) " + drawerHeight + "px";
		};
		const removeResize = () => {
			runtime.win.removeEventListener("resize", this.applyDrawerSizing!);
			this.applyDrawerSizing = null;
		};
		runtime.win.addEventListener("resize", this.applyDrawerSizing);
		runtime.onDispose(removeResize);
		bindDrawerSplitter(splitter, runtime, (_dx, dy, phase) => {
			if (phase === "start") { startHeight = drawerHeight; return; }
			drawerHeight = startHeight - dy;
			this.applyDrawerSizing?.();
		});
		this.canvas = mountTimelineCanvas(host, {
			model: () => this.model,
			edit: (change) => this.edit(change),
			select: (uid) => {
				this.selection = uid;
				if (!this.drawer.hidden) this.renderDetails();
			},
			details: () => this.setDrawer(true),
			blank: () => {
				this.selection = null;
				this.setDrawer(false);
			},
			runtime,
		});
		this.setDrawer(false);
		const footer = createFooter(this.contentEl, [
			{ label: t("还原"), onClick: () => {
				if (this.saving) return;
				this.history.reset(this.baseline);
				this.restore(this.baseline);
			} },
			{ label: t("关闭"), onClick: () => this.close() },
			{ label: t("导出"), cls: "pg-export", onClick: (event) => runtime.openExportMenu(event, () => ({
				pele: this.opts.pele, source: this.source(), name: this.opts.exportName ?? "diagram",
				folder: this.opts.exportFolder ?? t("Pele 导出"), svgEl: this.preview.querySelector<SVGSVGElement>("svg.pele"),
			}), { scale: this.opts.exportScale ?? 3, background: this.opts.exportBackground ?? "skin" }) },
			{ label: t("保存"), primary: true, onClick: () => {
				void this.save().then((ok) => { if (ok) runtime.closeAfterSave(); });
			} },
		]);
		this.saveButton = footer.querySelector("button.mod-cta")!;
		const onKey = (event: KeyboardEvent): void => {
			if (event.defaultPrevented || this.activeInput() || event.altKey || !(event.ctrlKey || event.metaKey)) return;
			const key = event.key.toLowerCase();
			if (key !== "z" && key !== "y") return;
			event.preventDefault();
			this.historyStep(key === "y" || event.shiftKey ? () => this.history.redo() : () => this.history.undo());
		};
		this.modalEl.addEventListener("keydown", onKey);
		runtime.onDispose(() => this.modalEl.removeEventListener("keydown", onKey));
		this.syncHistory();
		this.renderPreview();
	}

	onClose(): void {
		this.canvas?.destroy();
		this.canvas = null;
		this.runtime?.dispose();
		this.runtime = null;
		this.contentEl.empty();
	}

	onEscapeKey(event: KeyboardEvent): void {
		const consumed = consumeEditorEscape(event, [
			() => this.canvas?.cancelDrag() ?? false,
			() => {
				const input = this.activeInput();
				if (!input) return false;
				input.dataset.pgCancelEdit = "true";
				input.blur();
				return true;
			},
			() => {
				if (this.drawer.hidden) return false;
				this.setDrawer(false);
				this.drawerButton.focus();
				return true;
			},
			() => this.canvas?.clearSelection() ?? false,
		]);
		event.preventDefault();
		if (!consumed) this.close();
	}

	private activeInput(): HTMLElement | null {
		const active = this.modalEl.ownerDocument.activeElement;
		if (!active || !this.modalEl.contains(active)) return null;
		return active.matches("input, textarea, select, [contenteditable=true]") ? active as HTMLElement : null;
	}

	private setDrawer(open: boolean): void {
		this.drawer.hidden = !open;
		this.applyDrawerSizing?.();
		this.drawerButton.textContent = open ? t("收起详情") : t("编辑详情");
		this.drawerButton.setAttribute("aria-expanded", String(open));
		if (open) this.renderDetails();
	}

	private renderDetails(): void {
		this.drawer.empty();
		this.field(this.drawer, t("图表标题"), this.model.title, (value) => this.edit((doc) => updateTimelineTitle(doc, value), false));
		const advanced = this.drawer.createEl("details", { cls: "pg-timeline-advanced" });
		advanced.createEl("summary", { text: t("高级选项") });
		this.field(advanced, t("无障碍标题"), this.model.accTitle, (value) => this.edit((doc) => updateTimelineAccTitle(doc, value), false));
		this.field(advanced, t("无障碍描述"), this.model.accDescr, (value) => this.edit((doc) => updateTimelineAccDescr(doc, value), false), true);
		const directionField = this.drawer.createEl("label", { cls: "pg-field" });
		directionField.createSpan({ cls: "pg-label", text: t("方向") });
		const direction = directionField.createEl("select");
		for (const [value, label] of [["auto", t("自动")], ["LR", "LR"], ["TD", "TD"]]) {
			direction.createEl("option", { text: label, value });
		}
		direction.value = this.model.direction;
		direction.addEventListener("change", () => this.edit((doc) => setTimelineDirection(doc, direction.value as TimelineDirection), false));
		const period = this.model.periods.find((item) => item.uid === this.selection);
		if (!period) return;
		const events = this.drawer.createEl("fieldset");
		events.createEl("legend", { text: period.date });
		for (const event of period.events) {
			const row = events.createDiv({ cls: "pg-timeline-event-field" });
			this.field(row, event.continuation ? t("续写事件") : t("同行事件"), event.text, (value) => (
				this.edit((doc) => updateTimelineEvent(doc, event.uid, this.eventText(value)), false)
			));
			const remove = row.createEl("button", { cls: "clickable-icon pg-icon", attr: { type: "button", title: t("删除事件"), "aria-label": t("删除事件") } });
			setIcon(remove, "trash-2");
			remove.addEventListener("click", () => this.edit((doc) => deleteTimelineEvent(doc, event.uid)));
		}
		const add = events.createEl("form", { cls: "pg-timeline-add-event" });
		const input = add.createEl("input", { attr: { "aria-label": t("新事件"), placeholder: t("新事件"), required: "" } });
		const kind = add.createEl("select", { attr: { "aria-label": t("事件类型") } });
		kind.createEl("option", { text: t("同行事件"), value: "inline" });
		kind.createEl("option", { text: t("续写事件"), value: "continuation" });
		add.createEl("button", { text: t("添加事件"), attr: { type: "submit" } });
		add.addEventListener("submit", (event) => {
			event.preventDefault();
			this.edit((doc) => addTimelineEvent(doc, period.uid, this.eventText(input.value), kind.value === "continuation"));
		});
	}

	private eventText(value: string): string {
		if (value.includes(",")) throw new Error(t("单条事件不能含英文逗号，请改用中文逗号或新增一条事件。"));
		if (value.includes(":")) throw new Error(t("单条事件不能含英文冒号，请改用中文冒号。"));
		return value;
	}

	private field(parent: HTMLElement, label: string, value: string, commit: (text: string) => boolean, multiline = false): void {
		const field = parent.createEl("label", { cls: "pg-field" });
		field.createSpan({ cls: "pg-label", text: label });
		const input = field.createEl(multiline ? "textarea" : "input");
		input.value = value;
		input.addEventListener("keydown", (event) => {
			const keyEvent = event as KeyboardEvent;
			if (keyEvent.key !== "Escape") return;
			input.dataset.pgCancelEdit = "true";
			input.value = value;
			keyEvent.preventDefault();
			keyEvent.stopPropagation();
			input.blur();
		});
		input.addEventListener("blur", () => {
			if (input.dataset.pgCancelEdit === "true") {
				delete input.dataset.pgCancelEdit;
				input.value = value;
				return;
			}
			if (input.value === value) return;
			if (!commit(input.value)) input.value = value;
			else value = input.value;
		});
	}

	private source(): string {
		return serializeTimeline(this.model);
	}

	private edit(change: (doc: TimelineDoc) => void, rebuildDetails = true): boolean {
		if (this.saving || !this.runtime) return false;
		const next = structuredClone(this.model);
		try {
			change(next);
			// Reparse to catch edits that turned a literal into a directive.
			const source = serializeTimeline(next);
			const parsed = parseTimeline(source);
			const structure = (model: TimelineDoc) => model.periods.map((period) => [
				model.sections.findIndex((section) => section.uid === period.sectionUid),
				period.date,
				period.events.map((event) => [event.text, event.continuation]),
			]);
			if (JSON.stringify(structure(parsed)) !== JSON.stringify(structure(next))) {
				throw new Error(t("此内容会改变时间轴的语法结构。"));
			}
			this.model = next;
			if (this.history.push(source)) {
				this.canvas?.refresh();
				if (this.selection && !next.periods.some((period) => period.uid === this.selection)) this.selection = null;
				if (rebuildDetails && !this.drawer.hidden) this.renderDetails();
				this.syncHistory();
				this.runtime.schedulePreview(160, () => this.renderPreview());
			}
			this.feedback.textContent = "";
			return true;
		} catch (error) {
			this.feedback.textContent = error instanceof Error ? error.message : String(error);
			return false;
		}
	}

	private historyButton(host: HTMLElement, icon: string, title: string, snapshot: () => string | null): HTMLButtonElement {
		const button = host.createEl("button", { cls: "clickable-icon pg-icon", attr: { type: "button", title, "aria-label": title } });
		setIcon(button, icon);
		button.addEventListener("click", () => this.historyStep(snapshot));
		return button;
	}

	private historyStep(snapshot: () => string | null): void {
		if (this.saving) return;
		const source = snapshot();
		if (source !== null) this.restore(source);
	}

	private restore(source: string): void {
		this.runtime?.cancelPreview();
		this.canvas?.clearSelection();
		this.model = parseTimeline(source);
		this.canvas?.refresh();
		if (!this.drawer.hidden) this.renderDetails();
		this.feedback.textContent = "";
		this.syncHistory();
		this.renderPreview();
	}

	private syncHistory(): void {
		updateEditorTitle(this, t("时间线"), this.source() !== this.baseline);
		this.undoButton.disabled = !this.history.canUndo;
		this.redoButton.disabled = !this.history.canRedo;
	}

	private renderPreview(): void {
		if (!this.runtime) return;
		const source = this.source();
		try {
			mountSvg(this.preview, this.opts.pele.render(source, { idPrefix: "pg-timeline" }).svg);
			this.status.set("ok", t("语法有效 · {n} 行").replace("{n}", String(source.split("\n").length)));
			this.saveButton.disabled = this.saving;
		} catch (error) {
			const message = friendlyError(error instanceof Error ? error.message : String(error));
			this.preview.empty();
			this.preview.createEl("p", { cls: "pg-preview-error", text: message });
			this.status.set("error", message);
			this.saveButton.disabled = true;
		}
	}

	private async save(): Promise<boolean> {
		if (this.saving) return false;
		const runtime = this.runtime;
		const source = this.source();
		if (!runtime) return false;
		if (source === this.baseline) return true;
		this.saving = true;
		try {
			this.opts.pele.render(source, { idPrefix: "pg-timeline" });
			const outcome = await withSaving(this.saveButton, () => this.opts.onSave(source));
			if (this.runtime !== runtime) return false;
			if (!outcome.ok) {
				new Notice(saveFailureMessage(outcome) ?? t("写回失败，这次修改没有写入。"));
				return false;
			}
			this.baseline = source;
			this.syncHistory();
			new Notice(t("已保存到笔记"));
			return true;
		} catch (error) {
			new Notice(friendlyError(error instanceof Error ? error.message : String(error)));
			return false;
		} finally {
			this.saving = false;
		}
	}
}
