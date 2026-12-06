import { Modal, Notice, type App } from "obsidian";
import { detectKind } from "./dataModel";
import { saveFailureMessage, type SaveOutcome } from "./editSession";
import type { Pele } from "./editor/canvas";
import { consumeEditorEscape } from "./editor/escape";
import { GanttForm } from "./editor/ganttForm";
import { bindModalResizer } from "./editor/modalResize";
import { PieForm } from "./editor/pieForm";
import { RealtimeWriteQueue } from "./editor/realtimeWriteQueue";
import { EditorRuntime } from "./editor/runtime";
import { createFooter, createPreviewPanel, createStatusBar, updateEditorTitle, withSaving, type FooterAction, type StatusBar } from "./editor/shell";
import type { ExportBackground } from "./export";
import { t } from "./i18n";
import { mountSvg } from "./mountSvg";
import { showToast } from "./toast";
import { friendlyError } from "./validate";

export { detectKind, parseGantt, parsePie, serializeGantt, serializePie } from "./dataModel";
export type { DataKind, GanttDoc, PieDoc } from "./dataModel";

export interface DataEditorOptions {
	app: App;
	source: string;
	pele: Pele;
	/** 写回冲突/失败时窗口保持打开，草稿仍在表单里。 */
	onSave(source: string): Promise<SaveOutcome> | SaveOutcome;
	realtime: boolean;
	/** 导出目录与文件名主干；缺省时用默认目录与 diagram。 */
	exportFolder?: string;
	exportName?: string;
	exportScale?: 1 | 2 | 3 | 4;
	exportBackground?: ExportBackground;
}

export class DataEditorModal extends Modal {
	private readonly form: PieForm | GanttForm;
	private previewEl!: HTMLElement;
	private status!: StatusBar;
	private writeQueue: RealtimeWriteQueue | null = null;
	private chip = "";
	private dirty = false;
	private saveBtn: HTMLButtonElement | null = null;
	private runtime: EditorRuntime | null = null;

	constructor(private readonly opts: DataEditorOptions) {
		super(opts.app);
		this.form = detectKind(opts.source) === "gantt"
			? new GanttForm(opts.source, { touch: () => this.touch(), rebuild: () => this.buildBody() })
			: new PieForm(opts.source, {
				touch: (writeBack) => this.touch(writeBack),
				scheduleWrite: () => this.writeQueue?.schedule(),
				renderPreview: () => this.renderPreview(),
				setStatus: (state, message) => this.status.set(state, message),
			});
	}

	close(): void {
		if (this.runtime) this.runtime.requestClose();
		else super.close();
	}

	onOpen(): void {
		this.modalEl.addClass("pg-data-modal");
		const runtime = new EditorRuntime({
			app: this.app,
			modalEl: this.modalEl,
			closeNative: () => super.close(),
			isDirty: () => this.dirty,
			save: () => this.save(),
			skin: { decorateOnOpen: true, clearOnClose: true },
		});
		this.runtime = runtime;
		if (this.opts.realtime) {
			const queue = new RealtimeWriteQueue({
				win: runtime.win,
				source: () => this.currentSource(),
				write: (source) => this.flush(source),
				onCurrentSaved: () => this.markClean(),
			});
			this.writeQueue = queue;
			runtime.onDispose(() => queue.dispose());
		}
		const isPie = this.form instanceof PieForm;
		this.chip = isPie ? t("饼图") : t("甘特图");
		this.dirty = false;
		if (isPie) this.form.resetHistory();
		updateEditorTitle(this, this.chip, false);
		this.modalEl.style.width = "min(1040px, 92vw)";
		// 饼图在 0.30.0 增加逐行滑块与占比后字段更高；给预览多留一点高度，
		// 否则宽窗下预览仍被压到 140px 左右。甘特表单保持原高度。
		this.modalEl.style.height = isPie ? "min(860px, 86vh)" : "min(720px, 86vh)";
		const handle = this.modalEl.createDiv({ cls: "pg-resizer", attr: { "aria-label": "拖动调整大小" } });
		bindModalResizer(this.modalEl, handle, runtime);
		this.buildBody();
	}

	private buildBody(): void {
		const runtime = this.runtime;
		if (!runtime) return;
		const body = this.contentEl;
		this.form.unmount();
		body.empty();
		this.status = createStatusBar(body);
		this.form.build(body, runtime);
		this.previewEl = createPreviewPanel(body).body;

		const actions: FooterAction[] = [
			{ label: t("导出"), cls: "pg-export", onClick: (event) => this.openExportMenu(event) },
			{ label: t("还原"), onClick: () => this.revertAll() },
		];
		if (this.opts.realtime) {
			actions.push({ label: t("关闭"), primary: true, onClick: () => this.close() });
		} else {
			actions.push({ label: t("放弃"), onClick: () => this.close() });
			actions.push({
				label: t("保存"),
				primary: true,
				onClick: () => {
					const runtime = this.runtime;
					void this.save().then((ok) => {
						if (ok) runtime?.closeAfterSave();
					});
				},
			});
		}
		const foot = createFooter(body, actions);
		this.saveBtn = this.opts.realtime ? null : foot.querySelector<HTMLButtonElement>("button.mod-cta");
		this.renderPreview();
	}

	private revertAll(): void {
		this.form.reset(this.opts.source);
		this.writeQueue?.changed();
		this.markClean();
		// 重建整张表单：只重置模型会让标题 / 日期格式 / showData 控件停在旧值。
		this.buildBody();
		void this.writeQueue?.flushNow(this.opts.source);
	}

	private async save(): Promise<boolean> {
		if (this.writeQueue) return this.writeQueue.flushLatest();
		if (!this.dirty) return true;
		const source = this.currentSource();
		try {
			this.opts.pele.render(source, { idPrefix: "pg-data" });
		} catch (err) {
			new Notice(`这一版还渲染不了，先没写回：${friendly(err)}`);
			return false;
		}
		const runtime = this.runtime;
		const outcome = await withSaving(this.saveBtn, () => this.opts.onSave(source));
		if (this.runtime !== runtime) return outcome.ok;
		if (!outcome.ok) {
			new Notice(saveFailureMessage(outcome) ?? t("写回失败，这次修改没有写入。"));
			return false;
		}
		this.markClean();
		showToast(t("已保存到笔记"));
		return true;
	}

	private openExportMenu(event: MouseEvent): void {
		this.runtime?.openExportMenu(
			event,
			() => ({
				pele: this.opts.pele,
				source: this.currentSource(),
				name: this.opts.exportName ?? "diagram",
				folder: this.opts.exportFolder ?? t("Pele 导出"),
				svgEl: this.previewEl.querySelector<SVGSVGElement>("svg.pele"),
			}),
			{ scale: this.opts.exportScale ?? 3, background: this.opts.exportBackground ?? "skin" },
		);
	}

	private currentSource(): string {
		return this.form.source();
	}

	private touch(writeBack = true): void {
		this.markDirty();
		this.writeQueue?.changed();
		this.renderPreview();
		if (writeBack) this.writeQueue?.schedule();
	}

	private markClean(): void {
		this.dirty = false;
		updateEditorTitle(this, this.chip, false);
	}

	private markDirty(): void {
		if (this.dirty) return;
		this.dirty = true;
		updateEditorTitle(this, this.chip, true);
	}

	private setSaveEnabled(enabled: boolean): void {
		if (!this.saveBtn) return;
		this.saveBtn.disabled = !enabled;
		this.saveBtn.toggleClass("is-disabled", !enabled);
	}

	private async flush(source: string): Promise<boolean> {
		try {
			this.opts.pele.render(source, { idPrefix: "pg-data" });
		} catch (err) {
			new Notice(`这一版还渲染不了，先没写回：${friendly(err)}`);
			return false;
		}
		try {
			const outcome = await this.opts.onSave(source);
			if (!outcome.ok) {
				new Notice(saveFailureMessage(outcome) ?? t("写回失败，这次修改没有写入。"));
				return false;
			}
			return true;
		} catch (err) {
			new Notice(saveFailureMessage({ ok: false, reason: "failed", message: friendly(err) }) ?? friendly(err));
			return false;
		}
	}

	private renderPreview(): void {
		const source = this.currentSource();
		this.previewEl.empty();
		try {
			mountSvg(this.previewEl, this.opts.pele.render(source, { idPrefix: "pg-data" }).svg);
			this.status.set("ok", `语法有效 · ${source.split(String.fromCharCode(10)).length} 行`);
			this.setSaveEnabled(true);
		} catch (err) {
			const message = friendly(err);
			this.previewEl.createEl("p", { cls: "pg-preview-error", text: message });
			this.status.set("error", message);
			this.setSaveEnabled(false);
		}
		if (this.form instanceof PieForm) this.form.updateStats(this.previewEl);
	}

	onEscapeKey(event: KeyboardEvent): void {
		if (!consumeEditorEscape(event, [(key) => this.form.consumeEscape(key)])) this.close();
	}

	onClose(): void {
		const runtime = this.runtime;
		this.runtime = null;
		this.writeQueue = null;
		runtime?.dispose();
		this.form.unmount();
		this.contentEl.empty();
	}
}

function friendly(err: unknown): string {
	const message = String((err as Error)?.message ?? err);
	return friendlyError(message).split(/\r?\n/)[0] ?? message;
}
