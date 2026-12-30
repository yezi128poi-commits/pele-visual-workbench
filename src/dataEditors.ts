import { Modal, Notice } from "obsidian";
import { saveFailureMessage, type SaveOutcome } from "./editSession";
import type { Pele } from "./pele";
import { consumeEditorEscape } from "./editor/escape";
import { PieForm } from "./editor/pieForm";
import { EditorModalHost, type EditorModalOptions } from "./editor/modalHost";
import type { EditorRuntime } from "./editor/runtime";
import { createFooter, createPreviewPanel, createStatusBar, updateEditorTitle, withSaving, type FooterAction, type PreviewViewportController, type StatusBar } from "./editor/shell";
import { t } from "./i18n";
import { mountSvg } from "./mountSvg";
import { showToast } from "./toast";
import { friendlyRendererError } from "./validate";
import { parsePie, type PieDoc } from "./dataModel";

export { detectKind, parsePie, serializePie } from "./dataModel";
export type { DataKind, PieDoc } from "./dataModel";

export interface DataEditorOptions extends EditorModalOptions {
	initial?: PieDoc;
	source: string;
	/** 写回冲突/失败时窗口保持打开，草稿仍在表单里。 */
	onSave(source: string): Promise<SaveOutcome> | SaveOutcome;
}

export class DataEditorModal extends Modal {
	private host: EditorModalHost | null = null;
	private readonly form: PieForm;
	private previewEl!: HTMLElement;
	private viewport?: PreviewViewportController;
	private status!: StatusBar;
	private chip = "";
	private dirty = false;
	private saveBtn: HTMLButtonElement | null = null;
	private runtime: EditorRuntime | null = null;

	constructor(private readonly opts: DataEditorOptions) {
		super(opts.app);
		this.form = new PieForm(opts.initial ?? parsePie(opts.source), {
			touch: (writeBack) => this.touch(writeBack),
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
		const host = new EditorModalHost(this.opts, {
			modalEl: this.modalEl,
			closeNative: () => super.close(),
			isDirty: () => this.dirty,
			save: () => this.save(),
			skin: { decorateOnOpen: true, clearOnClose: true },
			size: { width: "min(1040px, 92vw)", height: "min(860px, 86vh)" },
			getExport: () => ({ source: this.currentSource(), svgEl: this.previewEl?.querySelector<SVGSVGElement>("svg.pele") }),
		});
		this.host = host;
		const runtime = host.runtime;
		this.runtime = runtime;
		this.chip = t("饼图");
		this.dirty = false;
		this.form.resetHistory();
		updateEditorTitle(this, this.chip, false);
		this.buildBody();
	}

	private buildBody(): void {
		const host = this.host;
		if (!host) return;
		const { runtime } = host;
		const body = this.contentEl;
		this.form.unmount();
		body.empty();
		this.status = createStatusBar(body);
		host.createTitleSlot(body, {
			value: this.form.title,
			onInput: (value) => { this.form.title = value; },
			onChange: (value) => { this.form.title = value; },
		});
		this.form.build(body, runtime);
		const preview = createPreviewPanel(body, undefined, runtime);
		this.previewEl = preview.body;
		this.viewport = preview.viewport;

		const actions: FooterAction[] = [
			{ label: t("导出"), cls: "pg-export", onClick: (event) => this.openExportMenu(event) },
			{ label: t("还原"), onClick: () => this.revertAll() },
		];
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
		const foot = createFooter(body, actions);
		this.saveBtn = foot.querySelector<HTMLButtonElement>("button.mod-cta");
		this.renderPreview();
	}

	private revertAll(): void {
		this.form.reset(this.opts.source);
		this.markClean();
		// 重建标题和 showData 控件，使其与还原后的模型一致。
		this.buildBody();
	}

	private async save(): Promise<boolean> {
		if (!this.dirty) return true;
		const source = this.currentSource();
		try {
			this.opts.pele.render(source, { idPrefix: "pg-data" });
		} catch (err) {
			new Notice(t("这一版还渲染不了，先没写回：{0}", friendlyRendererError(err)));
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
		this.host?.openExportMenu(event);
	}

	private currentSource(): string {
		return this.form.source();
	}

	private touch(writeBack = true): void {
		this.markDirty();
		this.renderPreview();
		void writeBack;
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

	private renderPreview(): void {
		const source = this.currentSource();
		this.previewEl.empty();
		try {
			const svg = mountSvg(this.previewEl, this.opts.pele.render(source, { idPrefix: "pg-data" }).svg);
			const transform = svg.querySelector(".pele-slices")?.getAttribute("transform") ?? "";
			// Pele moves the slice group when small labels switch to the outer ring.
			const center = /^translate\(\s*(-?[\d.]+)[,\s]+(-?[\d.]+)\s*\)$/.exec(transform);
			this.viewport?.preserveScale(svg, center ? { x: Number(center[1]), y: Number(center[2]) } : undefined);
			this.status.set("ok", t("语法有效 · {0} 行", source.split(String.fromCharCode(10)).length));
			this.setSaveEnabled(true);
		} catch (err) {
			const message = friendlyRendererError(err);
			this.previewEl.createEl("p", { cls: "pg-preview-error", text: message });
			this.status.set("error", message);
			this.setSaveEnabled(false);
		}
		this.form.updateStats(this.previewEl);
	}

	onEscapeKey(event: KeyboardEvent): void {
		const consumed = consumeEditorEscape(event, [
			(key) => this.form.consumeEscape(key),
			() => {
				const active = this.modalEl.ownerDocument.activeElement;
				if (
					!active ||
					!this.modalEl.contains(active) ||
					active.nodeType !== 1 ||
					typeof (active as Element).matches !== "function" ||
					!(active as Element).matches("input, textarea, select, [contenteditable=true]")
				) return false;
				(active as HTMLElement).blur();
				event.preventDefault();
				return true;
			},
		]);
		if (!consumed) this.close();
	}

	onClose(): void {
		const runtime = this.runtime;
		this.runtime = null;
		this.host = null;
		this.viewport = undefined;
		runtime?.dispose();
		this.form.unmount();
		this.contentEl.empty();
	}
}
