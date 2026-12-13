import { Modal, Notice, setIcon, type App } from "obsidian";
import {
	addGanttSection, addGanttTask, addGanttTasks, deleteGanttSection, deleteGanttTask,
	GANTT_TAGS, parseGantt, renameGanttSection, renameGanttTask, renameGanttTaskId,
	serializeGantt, setGanttDirective, setGanttTaskEnd, setGanttTaskStart, setGanttTaskTag,
	type GanttDoc, type GanttTask,
} from "./ganttModel";
import { GANTT_DATE_FORMAT_OPTIONS, autoAxisFormat } from "./ganttFormats";
import { mountGanttCanvas, resolveGanttDates } from "./editor/ganttCanvas";
import type { Pele } from "./editor/canvas";
import { consumeEditorEscape } from "./editor/escape";
import { bindModalResizer } from "./editor/modalResize";
import { bindDrawerSplitter } from "./editor/drawerSplitter";
import { RealtimeWriteQueue } from "./editor/realtimeWriteQueue";
import { EditorRuntime } from "./editor/runtime";
import { createFooter, createPreviewPanel, createStatusBar, updateEditorTitle, withSaving, type StatusBar } from "./editor/shell";
import { SnapshotHistory } from "./editor/snapshotHistory";
import { saveFailureMessage, type SaveOutcome } from "./editSession";
import type { ExportBackground } from "./exportTypes";
import { t } from "./i18n";
import { mountSvg } from "./mountSvg";
import { friendlyError } from "./validate";

interface GanttOptions {
	app: App;
	source: string;
	pele: Pele;
	onSave(source: string): Promise<SaveOutcome> | SaveOutcome;
	realtime: boolean;
	exportFolder?: string;
	exportName?: string;
	exportScale?: 1 | 2 | 3 | 4;
	exportBackground?: ExportBackground;
	sizeRatio?: { width?: number; height?: number };
	onResize?(width: number, height: number): void;
}

type Edit = (doc: GanttDoc) => GanttDoc;

function fallbackGanttDate(format: string, now: number): string {
	const iso = new Date(now).toISOString();
	if (format === "X" || format === "x") return String(now);
	if (format === "YYYY") return iso.slice(0, 4);
	if (format === "YYYY-MM-DD HH:mm") return iso.slice(0, 16).replace("T", " ");
	if (format === "HH:mm:ss") return iso.slice(11, 19);
	if (format === "HH:mm") return iso.slice(11, 16);
	return iso.slice(0, 10);
}

export class GanttModal extends Modal {
	private model: GanttDoc;
	private baseline: string;
	private readonly history = new SnapshotHistory();
	private readonly now = Date.now();
	private runtime: EditorRuntime | null = null;
	private queue: RealtimeWriteQueue | null = null;
	private canvas: ReturnType<typeof mountGanttCanvas> | null = null;
	private pendingClose: Promise<boolean> | null = null;
	private selected: string | null = null;
	private drawer!: HTMLElement;
	private drawerButton!: HTMLButtonElement;
	private preview!: HTMLElement;
	private status!: StatusBar;
	private feedback!: HTMLElement;
	private saveButton!: HTMLButtonElement;
	private undoButton!: HTMLButtonElement;
	private redoButton!: HTMLButtonElement;
	private applyDrawerSizing: (() => void) | null = null;

	constructor(private readonly opts: GanttOptions) {
		super(opts.app);
		this.model = parseGantt(opts.source);
		this.baseline = opts.source;
	}

	close(): void {
		const runtime = this.runtime;
		if (!runtime) {
			super.close();
			return;
		}
		if (this.queue) void this.saveAndClose();
		else runtime.requestClose();
	}

	onOpen(): void {
		this.modalEl.addClass("pg-modal", "pg-gantt-modal");
		const runtime = new EditorRuntime({
			app: this.opts.app,
			modalEl: this.modalEl,
			closeNative: () => super.close(),
			isDirty: () => this.source() !== this.baseline,
			save: () => this.save(),
			skin: { decorateOnOpen: true, clearOnClose: true },
		});
		this.runtime = runtime;
		this.selected = null;
		this.history.reset(this.source());
		const { width, height } = this.opts.sizeRatio ?? {};
		this.modalEl.setCssStyles({
			width: width && width > 0.25 && width <= 1 ? Math.round(runtime.win.innerWidth * width) + "px" : "min(1360px, 96vw)",
			height: height && height > 0.25 && height <= 1 ? Math.round(runtime.win.innerHeight * height) + "px" : "min(860px, 92vh)",
		});
		bindModalResizer(this.modalEl, this.modalEl.createDiv({ cls: "pg-resizer", attr: { title: t("拖动调整大小") } }), runtime, this.opts.onResize);
		if (this.opts.realtime) {
			const queue = new RealtimeWriteQueue({
				win: runtime.win,
				source: () => this.source(),
				write: (source) => this.write(source),
				onCurrentSaved: () => this.syncHistory(),
			});
			this.queue = queue;
			runtime.onDispose(() => queue.dispose());
		}

		this.status = createStatusBar(this.contentEl);
		const tools = this.contentEl.createDiv({ cls: "pg-gantt-toolbar" });
		this.undoButton = this.historyButton(tools, "undo-2", t("撤销"), () => this.history.undo());
		this.redoButton = this.historyButton(tools, "redo-2", t("重做"), () => this.history.redo());
		this.drawerButton = tools.createEl("button", { attr: { type: "button", "aria-controls": "pg-gantt-details" } });
		this.drawerButton.addEventListener("click", () => this.setDrawer(this.drawer.hidden));
		this.feedback = tools.createSpan({ cls: "pg-gantt-feedback", attr: { role: "alert" } });
		const layout = this.contentEl.createDiv({ cls: "pg-gantt-layout" });
		const host = layout.createDiv({ cls: "pg-gantt-canvas" });
		this.drawer = layout.createEl("aside", { cls: "pg-gantt-drawer", attr: { id: "pg-gantt-details", "aria-label": t("编辑详情") } });
		this.preview = createPreviewPanel(layout.createDiv({ cls: "pg-gantt-preview" })).body;
		const splitter = layout.createDiv({ cls: "pg-gantt-splitter", attr: { role: "separator", tabindex: "0", "aria-label": t("调整详情高度") } });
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
		this.canvas = mountGanttCanvas(host, {
			win: runtime.win as Window & typeof globalThis,
			model: () => this.model,
			edit: (edit, uid) => this.edit(edit, uid),
			select: (uid) => this.select(uid),
			addTask: (uid) => this.openNewTask(uid),
			blank: () => {
				this.selected = null;
				this.setDrawer(false);
			},
			runtime,
		});
		this.setDrawer(false);
		const footer = createFooter(this.contentEl, [
			{ label: t("导出"), cls: "pg-export", onClick: (event) => runtime.openExportMenu(event, () => ({
				pele: this.opts.pele, source: this.source(), name: this.opts.exportName ?? "diagram",
				folder: this.opts.exportFolder ?? t("Pele 导出"), svgEl: this.preview.querySelector<SVGSVGElement>("svg.pele"),
			}), { scale: this.opts.exportScale ?? 3, background: this.opts.exportBackground ?? "skin" }) },
			{ label: t("还原"), onClick: () => this.edit(() => parseGantt(this.opts.source)) },
			{ label: t("关闭"), onClick: () => this.close() },
			{ label: t("保存"), primary: true, onClick: () => { void this.saveAndClose(); } },
		]);
		this.saveButton = footer.querySelector("button.mod-cta")!;
		const onKey = (event: KeyboardEvent): void => {
			if (event.defaultPrevented || this.activeField() || !(event.ctrlKey || event.metaKey) || event.altKey) return;
			const key = event.key.toLowerCase();
			if (key !== "z" && key !== "y") return;
			event.preventDefault();
			this.historyStep(key === "y" || event.shiftKey ? () => this.history.redo() : () => this.history.undo());
		};
		this.modalEl.addEventListener("keydown", onKey);
		runtime.onDispose(() => this.modalEl.removeEventListener("keydown", onKey));
		this.refresh();
	}

	onClose(): void {
		this.canvas?.destroy();
		this.canvas = null;
		this.runtime?.dispose();
		this.runtime = null;
		this.queue = null;
		this.pendingClose = null;
		this.contentEl.empty();
	}

	onEscapeKey(event: KeyboardEvent): void {
		const consumed = consumeEditorEscape(event, [
			() => this.canvas?.cancelDrag() ?? false,
			() => {
				const field = this.activeField();
				if (!field) return false;
				field.dataset.pgCancelEdit = "true";
				field.blur();
				return true;
			},
			() => {
				if (this.drawer.hidden) return false;
				this.setDrawer(false);
				this.drawerButton.focus();
				return true;
			},
			() => {
				if (!this.selected) return false;
				this.selected = null;
				this.canvas?.select(null);
				return true;
			},
		]);
		event.preventDefault();
		if (!consumed) this.close();
	}

	private activeField(): HTMLElement | null {
		const active = this.modalEl.ownerDocument.activeElement;
		return active && this.modalEl.contains(active) && active.matches("input, textarea, select, [contenteditable=true]")
			? active as HTMLElement : null;
	}

	private select(uid: string): void {
		this.selected = uid;
		this.canvas?.select(uid);
		this.setDrawer(true);
	}

	private setDrawer(open: boolean): void {
		this.drawer.hidden = !open;
		this.applyDrawerSizing?.();
		this.drawerButton.textContent = open ? t("收起详情") : t("编辑详情");
		this.drawerButton.setAttribute("aria-expanded", String(open));
		if (open) this.renderDrawer();
	}

	private input(parent: HTMLElement, label: string, value = "", multiline = false): HTMLInputElement | HTMLTextAreaElement {
		const field = parent.createEl("label", { cls: "pg-field" });
		field.createSpan({ text: label });
		const input = field.createEl(multiline ? "textarea" : "input");
		input.value = value;
		return input;
	}

	private field(parent: HTMLElement, label: string, value: string, apply: (doc: GanttDoc, value: string) => GanttDoc, multiline = false, wide = false): HTMLInputElement | HTMLTextAreaElement {
		const input = this.input(parent, label, value, multiline);
		if (wide) input.parentElement?.addClass("pg-gantt-field-wide");
		input.addEventListener("keydown", (event) => {
			const keyEvent = event as KeyboardEvent;
			if (keyEvent.key === "Escape") {
				input.dataset.pgCancelEdit = "true";
				input.value = value;
				keyEvent.preventDefault();
				keyEvent.stopPropagation();
				input.blur();
			} else if (keyEvent.key === "Enter" && !multiline && !keyEvent.isComposing) {
				keyEvent.preventDefault();
				input.blur();
			}
		});
		input.addEventListener("blur", () => {
			if (input.dataset.pgCancelEdit === "true") {
				delete input.dataset.pgCancelEdit;
				input.value = value;
				return;
			}
			if (input.value === value) return;
			if (!this.edit((doc) => apply(doc, input.value), this.selected, false)) input.value = value;
			else value = input.value;
		});
		return input;
	}

	private renderDrawer(): void {
		const task = this.model.tasks.find((item) => item.uid === this.selected);
		this.drawer.empty();
		if (task) this.taskFields(task);
		const settings = this.drawer.createEl("details", { attr: task ? {} : { open: "" } });
		settings.createEl("summary", { text: t("图表设置") });
		for (const [key, label] of [["title", "图表标题"], ["axisFormat", "坐标轴格式"]] as const) {
			this.field(settings, t(label), this.model.directives[key] ?? "", (doc, value) => setGanttDirective(doc, key, value));
		}
		const advanced = settings.createEl("details");
		advanced.createEl("summary", { text: t("高级选项") });
		for (const [key, label] of [["accTitle", "无障碍标题"], ["accDescr", "无障碍描述"]] as const) {
			this.field(advanced, t(label), this.model.directives[key] ?? "", (doc, value) => setGanttDirective(doc, key, value), key === "accDescr");
		}
		const date = this.field(settings, t("日期格式"), this.model.dateFormat, (doc, value) => setGanttDirective(doc, "dateFormat", value));
		date.setAttribute("list", "pg-gantt-date-formats");
		const formats = settings.createEl("datalist", { attr: { id: "pg-gantt-date-formats" } });
		for (const option of GANTT_DATE_FORMAT_OPTIONS) formats.createEl("option", { value: option.value, text: t(option.description) });

		const groups = this.drawer.createEl("details");
		groups.createEl("summary", { text: t("分区") });
		for (const section of this.model.sections) {
			const row = groups.createDiv({ cls: "pg-gantt-field-row" });
			this.field(row, t("分区"), section.name, (doc, value) => renameGanttSection(doc, section.uid, value));
			this.removeButton(row, t("删除分区"), () => {
				if (this.model.tasks.some((item) => item.sectionUid === section.uid)
					&& !this.runtime?.win.confirm(t("删除此分区及其中的全部任务？"))) return;
				this.edit((doc) => deleteGanttSection(doc, section.uid));
			});
		}
		const add = groups.createEl("form");
		const name = this.input(add, t("新建分区"));
		add.createEl("button", { text: t("新建分区"), attr: { type: "submit" } });
		add.addEventListener("submit", (event) => {
			event.preventDefault();
			this.edit((doc) => addGanttSection(doc, name.value));
		});
		this.batchFields();
	}

	private removeButton(parent: HTMLElement, title: string, action: () => void): void {
		const button = parent.createEl("button", { cls: "clickable-icon pg-icon", attr: { type: "button", title, "aria-label": title } });
		setIcon(button, "trash-2");
		button.addEventListener("click", action);
	}

	private taskFields(task: GanttTask): void {
		const fields = this.drawer.createEl("fieldset", { cls: "pg-gantt-task-fields" });
		fields.createEl("legend", { text: task.name });
		this.field(fields, t("任务"), task.name, (doc, value) => renameGanttTask(doc, task.uid, value));
		if (task.explicitId !== null) {
			this.field(fields, "ID", task.id, (doc, value) => renameGanttTaskId(doc, task.uid, value));
		} else {
			const id = this.input(fields, "ID", task.id);
			id.readOnly = true;
		}
		const start = task.start.kind === "date" ? task.start.value : "";
		const startInput = this.field(fields, t("开始时间"), start, (doc, value) => setGanttTaskStart(doc, task.uid, value), false, true);
		if (task.start.kind === "after") startInput.setAttribute("placeholder", t("由前置任务决定"));
		this.field(fields, task.end.kind === "duration" ? t("时长") : t("结束时间"), task.end.value,
			(doc, value) => setGanttTaskEnd(doc, task.uid, value), false, true);
		const dependencies = fields.createEl("fieldset", { cls: "pg-field pg-gantt-field-wide pg-gantt-dependencies" });
		dependencies.createEl("legend", { text: t("前置任务") });
		const choices = dependencies.createDiv({ cls: "pg-gantt-dependency-list" });
		for (const item of this.model.tasks) {
			if (item.uid === task.uid) continue;
			const label = choices.createEl("label", { cls: "pg-gantt-dependency-option" });
			const check = label.createEl("input", { attr: { type: "checkbox", value: item.id } });
			check.checked = task.start.kind === "after" && task.start.ids.includes(item.id);
			check.disabled = item.explicitId === null;
			label.createSpan({ text: item.name + " · " + item.id });
			if (item.explicitId === null) label.createSpan({ cls: "pg-gantt-dependency-note", text: t("需显式 ID") });
		}
		const apply = fields.createEl("button", { text: t("应用依赖"), attr: { type: "button" } });
		apply.addEventListener("click", () => {
			const ids = Array.from(choices.querySelectorAll<HTMLInputElement>("input:checked"), (check) => check.value);
			if (ids.length) {
				this.edit((doc) => setGanttTaskStart(doc, task.uid, "after " + ids.join(" ")), task.uid);
				return;
			}
			if (task.start.kind !== "after") {
				this.feedback.textContent = t("当前任务没有前置依赖。");
				return;
			}
			const absoluteStart = this.model.tasks.find((item) => item.uid !== task.uid && item.start.kind === "date")?.start;
			const absoluteEnd = this.model.tasks.find((item) => item.uid !== task.uid && item.end.kind === "date")?.end;
			const fallback = absoluteStart?.kind === "date" ? absoluteStart.value
				: absoluteEnd?.kind === "date" ? absoluteEnd.value
					: fallbackGanttDate(this.model.dateFormat, this.now);
			if (this.edit((doc) => setGanttTaskStart(doc, task.uid, fallback), task.uid)) {
				this.feedback.textContent = t("前置依赖已清除，开始时间回退为 ") + fallback;
			}
		});
		const tags = fields.createDiv({ cls: "pg-gantt-field-row" });
		for (const tag of GANTT_TAGS) {
			const label = tags.createEl("label");
			const check = label.createEl("input", { attr: { type: "checkbox" } });
			check.checked = task.tags.includes(tag);
			label.createSpan({ text: tag });
			check.addEventListener("change", () => this.edit((doc) => setGanttTaskTag(doc, task.uid, tag, check.checked), task.uid));
		}
		this.removeButton(fields, t("删除任务"), () => this.edit((doc) => deleteGanttTask(doc, task.uid)));
	}

	private openNewTask(section: string | null): void {
		this.setDrawer(true);
		const form = this.drawer.createEl("form", { cls: "pg-gantt-new-task" });
		const name = this.input(form, t("任务"), t("新任务"));
		const firstStart = this.model.tasks.find((task) => task.start.kind === "date")?.start;
		const start = this.input(form, t("开始 / after"), firstStart?.kind === "date" ? firstStart.value : "");
		const end = this.input(form, t("时长 / 结束"), "1d");
		form.createEl("button", { text: t("添加任务"), attr: { type: "submit" } });
		form.addEventListener("submit", (event) => {
			event.preventDefault();
			const before = new Set(this.model.tasks.map((task) => task.uid));
			if (this.edit((doc) => addGanttTask(doc, section, { name: name.value, start: start.value, end: end.value }))) {
				const added = this.model.tasks.find((task) => !before.has(task.uid));
				if (added) this.select(added.uid);
			}
		});
		this.drawer.prepend(form);
		name.focus();
		name.select();
	}

	private batchFields(): void {
		const panel = this.drawer.createEl("details");
		panel.createEl("summary", { text: t("按时间生成") });
		const form = panel.createEl("form");
		const start = this.input(form, t("起始"), "11:00");
		const step = this.input(form, t("间隔/分"), "30");
		const count = this.input(form, t("条数"), "2");
		const duration = this.input(form, t("每条/分"), "5");
		const name = this.input(form, t("名称"), t("任务"));
		const section = this.input(form, t("分区"), this.model.sections.at(-1)?.name ?? "");
		const times = this.input(form, t("时刻表"));
		times.placeholder = "12:00, 14:00";
		form.createEl("button", { text: t("生成"), attr: { type: "submit" } });
		form.addEventListener("submit", (event) => {
			event.preventDefault();
			this.edit((doc) => {
				const generated = batchTimes(start.value, times.value, Number(step.value), Number(count.value));
				const minutes = Number(duration.value);
				if (!Number.isInteger(minutes) || minutes < 1) throw new Error(t("工期请输入正整数分钟。"));
				const format = generated[0]!.length > 5 ? "YYYY-MM-DD HH:mm" : "HH:mm";
				if (doc.dateFormat !== format && doc.tasks.length) throw new Error(t("批量任务的时刻格式须与现有日期格式一致。"));
				let next = doc.dateFormat === format ? doc : setGanttDirective(doc, "dateFormat", format);
				const axis = autoAxisFormat(format, next.directives.axisFormat ?? "");
				if (!next.tasks.length && axis && axis !== next.directives.axisFormat) next = setGanttDirective(next, "axisFormat", axis);
				const group = section.value.trim();
				let uid = next.sections.find((item) => item.name === group)?.uid ?? null;
				if (group && uid === null) {
					next = addGanttSection(next, group);
					uid = next.sections.at(-1)!.uid;
				}
				const prefix = name.value.trim() || t("任务");
				return addGanttTasks(next, uid, generated.map((time, index) => ({
					name: generated.length === 1 ? prefix : prefix + " " + (index + 1), start: time, end: minutes + "m",
				})));
			});
		});
	}

	private source(): string {
		return serializeGantt(this.model);
	}

	private edit(change: Edit, selection = this.selected, rebuildDrawer = true): boolean {
		if (!this.runtime || (this.pendingClose && !this.queue)) return false;
		try {
			const next = change(this.model);
			const source = serializeGantt(next);
			this.feedback.textContent = "";
			if (!this.history.push(source)) return true;
			this.model = next;
			this.selected = next.tasks.some((task) => task.uid === selection) ? selection : null;
			this.changed(rebuildDrawer);
			return true;
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			this.feedback.textContent = message;
			return false;
		}
	}

	private changed(rebuildDrawer = true): void {
		this.queue?.changed();
		this.refresh();
		if (rebuildDrawer && !this.drawer.hidden) this.renderDrawer();
		this.queue?.schedule();
	}

	private historyButton(host: HTMLElement, icon: string, label: string, snapshot: () => string | null): HTMLButtonElement {
		const button = host.createEl("button", { cls: "clickable-icon pg-icon", attr: { type: "button", title: label, "aria-label": label } });
		setIcon(button, icon);
		button.addEventListener("click", () => this.historyStep(snapshot));
		return button;
	}

	private historyStep(snapshot: () => string | null): void {
		if (this.pendingClose && !this.queue) return;
		const source = snapshot();
		if (source === null) return;
		this.model = parseGantt(source);
		this.selected = null;
		this.feedback.textContent = "";
		this.changed();
	}

	private syncHistory(): void {
		updateEditorTitle(this, t("甘特图"), this.source() !== this.baseline);
		this.undoButton.disabled = !this.history.canUndo;
		this.redoButton.disabled = !this.history.canRedo;
	}

	private refresh(): void {
		this.syncHistory();
		const source = this.source();
		let dates: ReturnType<typeof resolveGanttDates> = new Map();
		try {
			dates = resolveGanttDates(this.opts.pele, source, this.now);
			mountSvg(this.preview, this.opts.pele.render(source, { idPrefix: "pg-gantt", now: this.now }).svg);
			this.status.set("ok", t("语法有效 · {n} 行").replace("{n}", String(source.split("\n").length)));
			this.saveButton.disabled = false;
		} catch (error) {
			const message = friendlyError(error instanceof Error ? error.message : String(error));
			this.status.set("error", message);
			this.saveButton.disabled = true;
		}
		this.canvas?.refresh(dates);
		this.canvas?.select(this.selected);
	}

	private async write(source: string): Promise<boolean> {
		const runtime = this.runtime;
		if (!runtime) return false;
		if (source === this.baseline) return true;
		try {
			this.opts.pele.render(source, { idPrefix: "pg-gantt", now: this.now });
			const outcome = await this.opts.onSave(source);
			if (this.runtime !== runtime) return false;
			if (!outcome.ok) {
				new Notice(saveFailureMessage(outcome) ?? t("写回失败，这次修改没有写入。"));
				return false;
			}
			this.baseline = source;
			this.syncHistory();
			return true;
		} catch (error) {
			new Notice(friendlyError(error instanceof Error ? error.message : String(error)));
			return false;
		}
	}

	private save(): Promise<boolean> {
		return this.queue?.flushLatest() ?? this.write(this.source());
	}

	private saveAndClose(): Promise<boolean> {
		if (this.pendingClose) return this.pendingClose;
		const runtime = this.runtime;
		this.pendingClose = withSaving(this.saveButton, () => this.save()).then((ok) => {
			if (ok && this.runtime === runtime) runtime?.closeAfterSave();
			return ok;
		}).finally(() => { if (this.runtime === runtime) this.pendingClose = null; });
		return this.pendingClose;
	}
}

function batchTimes(start: string, list: string, step: number, count: number): string[] {
	const times = list.trim().split(/[,，;；\s]+/).filter(Boolean);
	const time = /^(?:[01]?\d|2[0-3]):[0-5]\d$/;
	const pad = (value: string) => value.padStart(5, "0");
	if (times.length) {
		if (times.length > 60 || !times.every((value) => time.test(value))) throw new Error(t("时刻表请按 12:00, 14:00 写，最多 60 条。"));
		return times.map(pad);
	}
	const match = /^(?:(\d{4}-\d{2}-\d{2})[ T])?(\d{1,2}:\d{2})$/.exec(start.trim());
	if (!match || !time.test(match[2]!)) throw new Error(t("起始时间请写 11:00 或 2025-01-06 11:00"));
	if (!Number.isInteger(step) || step < 1 || !Number.isInteger(count) || count < 1 || count > 60) {
		throw new Error(t("间隔需为正整数，条数须在 1 至 60 之间。"));
	}
	const [hour, minute] = match[2]!.split(":").map(Number);
	const base = (hour! * 60 + minute!) * 60000;
	const day = match[1] ? Date.parse(match[1] + "T00:00:00Z") : 0;
	if (!Number.isFinite(day) || (match[1] && new Date(day).toISOString().slice(0, 10) !== match[1])) throw new Error(t("起始日期无效。"));
	return Array.from({ length: count }, (_, index) => {
		const at = base + index * step * 60000;
		const iso = new Date(day + at).toISOString();
		return match[1] ? iso.slice(0, 16).replace("T", " ") : iso.slice(11, 16);
	});
}
