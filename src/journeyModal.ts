import { mountSvg } from "./mountSvg";
import { App, Modal, Notice, setIcon } from "obsidian";
import {
	createFooter,
	createPreviewPanel,
	createStatusBar,
	updateEditorTitle,
	withSaving,
	type StatusBar,
} from "./editor/shell";
import { consumeEditorEscape } from "./editor/escape";
import { EditorRuntime } from "./editor/runtime";
import { SnapshotHistory } from "./editor/snapshotHistory";
import { saveFailureMessage, type SaveOutcome } from "./editSession";
import type { ExportBackground } from "./export";
import { friendlyError } from "./validate";
import { showToast } from "./toast";
import { t } from "./i18n";
import {
	cloneJourneyDraft,
	deleteJourneySection,
	journeyDraft,
	journeyTasksOf,
	parseJourney,
	serializeJourney,
	validateJourneyDraft,
	type JourneyDoc,
	type JourneyDraft,
	type JourneyDraftTask,
} from "./journeyModel";
import {
	mountJourneyCanvas,
	type JourneyCanvasChange,
	type JourneyCanvasController,
} from "./editor/journeyCanvas";

interface PeleLike {
	render(source: string, options?: Record<string, unknown>): { svg: string };
}

export interface JourneyOptions {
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

/**
 * User journey 的专用编辑窗口。
 *
 * 只编辑 journey 自己的字段：标题、无障碍信息、分段、任务、评分、参与者。
 * 源码写回由 journeyModel 负责；未编辑的行保持原样，新增/删除按原锚点处理。
 */
export class JourneyModal extends Modal {
	private readonly journey: JourneyDoc;
	private draft: JourneyDraft;
	private runtime: EditorRuntime | null = null;
	private readonly history = new SnapshotHistory(60);
	private dirty = false;
	private baseline = "";
	private previewEl!: HTMLElement;
	private status!: StatusBar;
	private saveBtn: HTMLButtonElement | null = null;
	private undoBtn: HTMLButtonElement | null = null;
	private redoBtn: HTMLButtonElement | null = null;
	private seq = 0;
	private pendingFocus: string | null = null;
	private canvas: JourneyCanvasController | null = null;
	private bodyEl: HTMLElement | null = null;
	private formDrawerEl: HTMLElement | null = null;
	private formEl: HTMLElement | null = null;
	private drawerBtn: HTMLButtonElement | null = null;
	/** 抽屉状态只属于当前编辑会话；每次打开先收起，优先展示画布和预览。 */
	private formCollapsed = true;

	constructor(private readonly opts: JourneyOptions) {
		super(opts.app);
		this.journey = parseJourney(opts.source);
		this.draft = journeyDraft(this.journey);
	}

	close(): void {
		if (this.runtime) this.runtime.requestClose();
		else super.close();
	}

	onOpen(): void {
		this.modalEl.addClass("pg-modal", "pg-journey");
		const runtime = new EditorRuntime({
			app: this.app,
			modalEl: this.modalEl,
			closeNative: () => super.close(),
			isDirty: () => this.dirty,
			save: () => this.save(),
			skin: { decorateOnOpen: true, clearOnClose: true },
		});
		this.runtime = runtime;
		this.applySize(runtime.win);
		this.installResizer(runtime);
		runtime.onDispose(() => this.canvas?.destroy());
		this.dirty = false;
		this.formCollapsed = true;
		this.contentEl.empty();
		updateEditorTitle(this, t("用户旅程"), false);
		this.build();
		this.baseline = this.snapshot();
		this.history.reset(this.baseline);
		this.updateHistoryButtons();
	}

	onClose(): void {
		const runtime = this.runtime;
		this.runtime = null;
		runtime?.dispose();
		this.canvas = null;
		this.bodyEl = null;
		this.formDrawerEl = null;
		this.formEl = null;
		this.drawerBtn = null;
		this.contentEl.empty();
	}

	onEscapeKey(event: KeyboardEvent): void {
		const consumed = consumeEditorEscape(event, [() => {
			if (!this.canvas?.cancel()) return false;
			event.preventDefault();
			return true;
		}]);
		if (!consumed) this.close();
	}

	private build(): void {
		this.contentEl.empty();
		this.canvas?.destroy();
		this.canvas = null;
		this.contentEl.createEl("p", {
			cls: "pg-hint pg-lead",
			text: t("按分段列出任务；评分只接受 1–5 的整数，未填参与者就留空。"),
		});
		this.status = createStatusBar(this.contentEl);
		const body = this.contentEl.createDiv({ cls: "pg-builder-body pg-journey-body" });
		this.bodyEl = body;
		body.addClass("has-canvas");
		body.addClass("has-form-drawer");
		const canvasWrap = body.createDiv({ cls: "pg-builder-canvas pg-journey-canvas-host" });
		const head = canvasWrap.createDiv({ cls: "pg-builder-canvas-head" });
		head.createSpan({ cls: "pg-label", text: t("旅程画布") });
		const actions = head.createDiv({ cls: "pg-builder-canvas-actions" });
		this.undoBtn = actions.createEl("button", {
			cls: "clickable-icon pg-icon",
			attr: { "aria-label": t("撤销"), title: t("撤销") },
		});
		setIcon(this.undoBtn, "undo-2");
		this.undoBtn.addEventListener("click", () => this.undo());
		this.redoBtn = actions.createEl("button", {
			cls: "clickable-icon pg-icon",
			attr: { "aria-label": t("重做"), title: t("重做") },
		});
		setIcon(this.redoBtn, "redo-2");
		this.redoBtn.addEventListener("click", () => this.redo());
		this.drawerBtn = actions.createEl("button", {
			cls: "pg-mini pg-builder-drawer-toggle",
			attr: { "aria-expanded": "false" },
		});
		this.drawerBtn.addEventListener("click", () => this.toggleFormDrawer());
		this.canvas = mountJourneyCanvas(canvasWrap, this.canvasHost());

		const formHost = body.createDiv({ cls: "pg-builder-form-drawer" });
		formHost.id = "pg-journey-fields";
		this.formDrawerEl = formHost;
		const drawerHead = formHost.createDiv({ cls: "pg-builder-drawer-head" });
		drawerHead.createSpan({ cls: "pg-label", text: t("字段与任务") });
		this.drawerBtn.setAttribute("aria-controls", formHost.id);
		const form = formHost.createDiv({ cls: "pg-builder-form pg-journey-form" });
		this.formEl = form;
		const aside = body.createDiv({ cls: "pg-builder-preview" });
		this.previewEl = createPreviewPanel(aside).body;

		this.renderHeaderFields(form);
		this.renderTaskEditor(form);

		const foot = createFooter(this.contentEl, [
			{ label: t("还原"), onClick: () => this.revertAll() },
			{ label: t("关闭"), onClick: () => this.close() },
			{ label: t("导出"), cls: "pg-export", onClick: (event) => this.openExportMenu(event) },
			{
				label: t("保存"),
				primary: true,
				onClick: () => {
					const runtime = this.runtime;
					void this.save().then((ok) => {
						if (ok) runtime?.closeAfterSave();
					});
				},
			},
		]);
		foot.querySelector<HTMLButtonElement>("button.pg-export")?.setAttribute("title", t("导出当前预览，包含尚未保存的修改"));
		this.saveBtn = foot.querySelector<HTMLButtonElement>("button.mod-cta");
		this.syncDrawerState();
		this.renderPreviewNow();
	}

	private canvasHost() {
		return {
			draft: () => this.draft,
			replaceDraft: (draft: JourneyDraft): void => {
				this.draft = draft;
			},
			markChanged: (options?: JourneyCanvasChange): void => {
				if (options?.history) this.recordHistory();
				if (options?.rebuild) {
					this.rebuild(options.focusTask ?? null);
					return;
				}
				this.schedulePreview();
			},
			addTask: (sectionId: string | null): void => {
				this.addTask(sectionId);
			},
			deleteTask: (taskId: string): void => {
				this.removeTask(taskId);
			},
			openTask: (taskId: string): void => {
				this.openTask(taskId);
			},
			notify: (): void => {},
		};
	}

	private toggleFormDrawer(): void {
		const willOpen = this.formCollapsed;
		if (!willOpen && this.formDrawerEl?.contains(this.modalEl.ownerDocument.activeElement)) {
			this.drawerBtn?.focus({ preventScroll: true });
		}
		this.formCollapsed = !this.formCollapsed;
		this.syncDrawerState();
	}

	private syncDrawerState(): void {
		const open = !this.formCollapsed;
		this.bodyEl?.toggleClass("is-form-open", open);
		if (this.formDrawerEl) this.formDrawerEl.hidden = !open;
		if (!this.drawerBtn) return;
		const label = open ? t("收起字段编辑面板") : t("展开字段编辑面板");
		this.drawerBtn.setAttribute("aria-expanded", String(open));
		this.drawerBtn.setAttribute("aria-label", label);
		this.drawerBtn.title = label;
		this.drawerBtn.setText(open ? t("收起字段") : t("编辑字段"));
	}

	private openTask(taskId: string): void {
		this.formCollapsed = false;
		this.syncDrawerState();
		const row = this.formDrawerEl
			? Array.from(this.formDrawerEl.querySelectorAll<HTMLElement>(".pg-journey-task")).find(
				(item) => item.dataset.taskId === taskId,
			)
			: null;
		row?.querySelector<HTMLInputElement>(".pg-journey-task-name")?.focus();
	}

	private field(host: HTMLElement, label: string, value: string, onChange: (value: string) => void, multiline = false): void {
		const wrap = host.createDiv({ cls: "pg-field" });
		wrap.createEl("label", { cls: "pg-label", text: label });
		const input = multiline
			? wrap.createEl("textarea", { cls: "pg-input pg-journey-accdescr" })
			: wrap.createEl("input", { cls: "pg-input" });
		if ("rows" in input) input.rows = 3;
		else input.type = "text";
		input.value = value;
		input.addEventListener("input", () => {
			onChange(input.value);
			this.schedulePreview();
		});
		input.addEventListener("change", () => this.recordHistory());
	}

	private renderHeaderFields(host: HTMLElement): void {
		this.field(host, t("标题"), this.draft.title, (value) => {
			this.draft.title = value;
		});
		this.field(host, t("无障碍标题"), this.draft.accTitle, (value) => {
			this.draft.accTitle = value;
		});
		this.field(host, t("无障碍描述"), this.draft.accDescr, (value) => {
			this.draft.accDescr = value;
		}, true);
	}

	private renderTaskEditor(host: HTMLElement): void {
		const toolbar = host.createDiv({ cls: "pg-journey-toolbar" });
		const addSection = toolbar.createEl("button", { cls: "pg-mini", text: t("添加分段") });
		addSection.addEventListener("click", () => this.addSection());
		toolbar.createSpan({ cls: "pg-hint", text: t("分段和任务按当前顺序写回；删除分段时任务会按原顺序并入前一分段。") });

		for (const section of this.draft.sections) {
			this.renderSection(host, section.id, section.name);
		}
		this.renderSection(host, null, t("未分段任务"));

		const addTask = host.createEl("button", { cls: "pg-mini pg-journey-add-unfiled", text: t("添加未分段任务") });
		addTask.addEventListener("click", () => this.addTask(null));
	}

	private renderSection(host: HTMLElement, sectionId: string | null, name: string): void {
		const section = host.createDiv({ cls: "pg-journey-section" });
		const head = section.createDiv({ cls: "pg-journey-section-head" });
		if (sectionId) {
			const input = head.createEl("input", { cls: "pg-input pg-journey-section-name" });
			input.value = name;
			input.setAttribute("aria-label", t("分段名"));
			input.addEventListener("input", () => {
				const target = this.draft.sections.find((item) => item.id === sectionId);
				if (target) target.name = input.value;
				this.schedulePreview();
				this.canvas?.refresh();
			});
			input.addEventListener("change", () => this.recordHistory());
			const remove = head.createEl("button", {
				cls: "clickable-icon pg-icon",
				attr: { "aria-label": t("删除分段"), title: t("删除分段") },
			});
			setIcon(remove, "trash-2");
			remove.addEventListener("click", () => this.removeSection(sectionId));
		} else {
			head.createSpan({ cls: "pg-label", text: name });
		}
		const add = head.createEl("button", { cls: "pg-mini", text: t("添加任务") });
		add.addEventListener("click", () => this.addTask(sectionId));

		const tasks = this.draft.tasks.filter((task) => task.sectionId === sectionId);
		if (tasks.length === 0) {
			section.createEl("p", { cls: "pg-hint", text: t("这个分段还没有任务。") });
			return;
		}
		for (const task of tasks) this.renderTask(section, task);
	}

	private renderTask(host: HTMLElement, task: JourneyDraftTask): void {
		const row = host.createDiv({ cls: "pg-journey-task" });
		row.dataset.taskId = task.id;
		const name = row.createEl("input", { cls: "pg-input pg-journey-task-name" });
		name.value = task.name;
		name.setAttribute("aria-label", t("任务名"));
		name.addEventListener("input", () => {
			task.name = name.value;
			this.schedulePreview();
		});
		name.addEventListener("change", () => this.recordHistory());

		const score = row.createEl("select", { cls: "pg-input pg-journey-score" });
		score.setAttribute("aria-label", t("评分"));
		for (const value of [1, 2, 3, 4, 5]) score.createEl("option", { value: String(value), text: String(value) });
		score.value = String(task.score);
		score.addEventListener("change", () => {
			task.score = Number(score.value) as JourneyDraftTask["score"];
			this.schedulePreview();
			this.recordHistory();
		});

		const actors = row.createEl("input", { cls: "pg-input pg-journey-actors" });
		actors.value = task.actors.join(", ");
		actors.placeholder = t("参与者，用逗号分隔");
		actors.setAttribute("aria-label", t("参与者"));
		actors.addEventListener("input", () => {
			task.actors = actors.value.split(",").map((actor) => actor.trim()).filter((actor) => actor !== "");
			this.schedulePreview();
		});
		actors.addEventListener("change", () => this.recordHistory());

		const remove = row.createEl("button", {
			cls: "clickable-icon pg-icon",
			attr: { "aria-label": t("删除任务"), title: t("删除任务") },
		});
		setIcon(remove, "trash-2");
		remove.addEventListener("click", () => this.removeTask(task.id));

		if (this.pendingFocus === task.id) {
			this.pendingFocus = null;
			const runtime = this.runtime;
			if (runtime) {
				const timer = runtime.win.setTimeout(() => {
					release();
					name.focus();
				}, 0);
				const release = runtime.onDispose(() => runtime.win.clearTimeout(timer));
			}
		}
	}

	private addSection(): void {
		this.seq += 1;
		const id = "new-s-" + this.seq;
		this.draft.sections.push({ id, name: t("新分段") });
		this.recordHistory();
		this.rebuild();
		this.schedulePreview();
	}

	private addTask(sectionId: string | null): void {
		this.seq += 1;
		const id = "new-t-" + this.seq;
		this.draft.tasks.push({ id, sectionId, name: t("新任务"), score: 3, actors: [] });
		this.recordHistory();
		if (this.formCollapsed) {
			this.rebuild(id);
		} else {
			this.pendingFocus = id;
			this.rebuild(null);
		}
	}

	private removeSection(sectionId: string): void {
		const at = this.draft.sections.findIndex((section) => section.id === sectionId);
		const previous = at > 0 ? this.draft.sections[at - 1].id : null;
		this.draft = deleteJourneySection(this.draft, sectionId);
		const focus = journeyTasksOf(this.draft, previous)[0]?.id ?? null;
		this.recordHistory();
		this.rebuild(focus);
	}

	private removeTask(taskId: string): void {
		const at = this.draft.tasks.findIndex((task) => task.id === taskId);
		if (at < 0) return;
		const focus = this.draft.tasks[at + 1]?.id ?? this.draft.tasks[at - 1]?.id ?? null;
		this.draft.tasks.splice(at, 1);
		this.recordHistory();
		this.rebuild(focus);
	}

	/**
	 * 只重绘字段与任务，不重建画布。
	 *
	 * build() 会销毁画布 DOM，而拖动后 refresh 需要保留横向滚动位置；
	 * 字段区本身不持有画布状态，所以这里局部清空、重绘即可。
	 */
	private rebuild(focusTask: string | null = null): void {
		if (!this.formEl) {
			this.build();
			this.updateHistoryButtons();
			this.markDirty();
			this.canvas?.refresh(focusTask);
			return;
		}
		this.formEl.empty();
		this.renderHeaderFields(this.formEl);
		this.renderTaskEditor(this.formEl);
		this.updateHistoryButtons();
		this.markDirty();
		this.canvas?.refresh(focusTask);
		this.renderPreviewNow();
	}

	/** 与其它编辑器共用同一份弹窗尺寸比例；视口较小时退回默认尺寸。 */
	private applySize(win: Window): void {
		const vw = win.innerWidth;
		const vh = win.innerHeight;
		const ratio = this.opts.sizeRatio;
		const ratioW = ratio?.width && ratio.width > 0.25 && ratio.width <= 1 ? ratio.width : null;
		const ratioH = ratio?.height && ratio.height > 0.25 && ratio.height <= 1 ? ratio.height : null;
		const narrow = vw < 900;
		const width = !narrow && ratioW ? `${Math.round(vw * ratioW)}px` : "min(1080px, 94vw)";
		// 窄窗优先用满可用高度，避免记住的宽屏比例把画布压到评分轴被裁切。
		const height = narrow
			? "min(860px, calc(100vh - 36px))"
			: `${Math.min(vh - 36, Math.max(800, Math.round(vh * (ratioH ?? 0.86))))}px`;
		this.modalEl.setCssStyles({ width, height });
	}

	/** 右下角把手：拖动改大小，松手把比例交回 settings 保存。 */
	private installResizer(runtime: EditorRuntime): void {
		const { doc, win } = runtime;
		const handle = this.modalEl.createDiv({
			cls: "pg-resizer",
			attr: { "aria-label": t("拖动调整大小"), title: t("拖动调整大小") },
		});
		runtime.onDispose(() => handle.remove());
		let releaseResize: (() => void) | undefined;
		handle.addEventListener("pointerdown", (evt) => {
			evt.preventDefault();
			evt.stopPropagation();
			releaseResize?.();
			const rect = this.modalEl.getBoundingClientRect();
			const onMove = (e: PointerEvent): void => {
				const w = Math.min(Math.max(620, rect.width + e.clientX - evt.clientX), win.innerWidth - 48);
				const h = Math.min(Math.max(420, rect.height + e.clientY - evt.clientY), win.innerHeight - 48);
				this.modalEl.setCssStyles({ width: `${Math.round(w)}px`, height: `${Math.round(h)}px` });
			};
			const onUp = (): void => {
				releaseResize?.();
				const next = this.modalEl.getBoundingClientRect();
				this.opts.onResize?.(next.width / win.innerWidth, next.height / win.innerHeight);
			};
			const onCancel = (): void => releaseResize?.();
			releaseResize = runtime.onDispose(() => {
				win.removeEventListener("pointermove", onMove);
				win.removeEventListener("pointerup", onUp);
				win.removeEventListener("pointercancel", onCancel);
				doc.body.removeClass("pg-resizing");
				releaseResize = undefined;
			});
			doc.body.addClass("pg-resizing");
			win.addEventListener("pointermove", onMove);
			win.addEventListener("pointerup", onUp);
			win.addEventListener("pointercancel", onCancel);
		});
	}

	private schedulePreview(): void {
		this.markDirty();
		this.runtime?.schedulePreview(200, () => this.renderPreviewNow());
	}

	private renderPreviewNow(): void {
		if (!this.contentEl.isConnected) return;
		const source = serializeJourney(this.journey, this.draft);
		this.previewEl.empty();
		const issues = validateJourneyDraft(this.draft);
		if (issues.length > 0) {
			this.previewEl.createEl("p", { cls: "pg-preview-error", text: issues[0].message });
			this.status.set("error", issues[0].message);
			this.setSaveEnabled(false);
			return;
		}
		try {
			const result = this.opts.pele.render(source, { idPrefix: "pg-journey" });
			mountSvg(this.previewEl, result.svg);
			this.status.set("ok", t("语法有效 · {n} 行").replace("{n}", String(source.split(NEWLINE).length)));
			this.setSaveEnabled(true);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			const first = friendlyError(message).split(NEWLINE)[0];
			this.previewEl.createEl("p", { cls: "pg-preview-error", text: first });
			this.status.set("error", first);
			this.setSaveEnabled(false);
		}
	}

	private setSaveEnabled(enabled: boolean): void {
		if (!this.saveBtn) return;
		this.saveBtn.disabled = !enabled;
		this.saveBtn.toggleClass("is-disabled", !enabled);
	}

	private revertAll(): void {
		this.draft = journeyDraft(this.journey);
		this.dirty = false;
		this.baseline = this.snapshot();
		this.history.reset(this.baseline);
		updateEditorTitle(this, t("用户旅程"), false);
		this.build();
		this.updateHistoryButtons();
		this.renderPreviewNow();
	}

	private async save(): Promise<boolean> {
		if (!this.dirty) return true;
		const issues = validateJourneyDraft(this.draft);
		if (issues.length > 0) {
			new Notice(issues[0].message);
			return false;
		}
		const source = serializeJourney(this.journey, this.draft);
		try {
			this.opts.pele.render(source, { idPrefix: "pg-journey" });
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
		this.baseline = this.snapshot();
		updateEditorTitle(this, t("用户旅程"), false);
		showToast(t("已保存到笔记"));
		return true;
	}

	private openExportMenu(event: MouseEvent): void {
		this.runtime?.openExportMenu(
			event,
			() => ({
				pele: this.opts.pele,
				source: serializeJourney(this.journey, this.draft),
				name: this.opts.exportName ?? "diagram",
				folder: this.opts.exportFolder ?? t("Pele 导出"),
				svgEl: this.previewEl.querySelector<SVGSVGElement>("svg.pele"),
			}),
			{ scale: this.opts.exportScale ?? 3, background: this.opts.exportBackground ?? "skin" },
		);
	}

	private snapshot(): string {
		return JSON.stringify(this.draft);
	}

	private markDirty(): void {
		const dirty = this.snapshot() !== this.baseline;
		if (dirty === this.dirty) return;
		this.dirty = dirty;
		updateEditorTitle(this, t("用户旅程"), dirty);
	}

	private recordHistory(): void {
		this.history.push(this.snapshot());
		this.updateHistoryButtons();
	}

	private updateHistoryButtons(): void {
		if (this.undoBtn) this.undoBtn.disabled = !this.history.canUndo;
		if (this.redoBtn) this.redoBtn.disabled = !this.history.canRedo;
	}

	private undo(): void {
		if (this.canvas?.cancel()) return;
		const snapshot = this.history.undo();
		if (snapshot === null) return;
		this.applySnapshot(snapshot);
	}

	private redo(): void {
		if (this.canvas?.cancel()) return;
		const snapshot = this.history.redo();
		if (snapshot === null) return;
		this.applySnapshot(snapshot);
	}

	private applySnapshot(snapshot: string): void {
		this.draft = cloneJourneyDraft(JSON.parse(snapshot) as JourneyDraft);
		this.rebuild();
		this.schedulePreview();
	}
}
