import { Modal, Notice } from "obsidian";
import { saveFailureMessage, type SaveOutcome } from "../editSession";
import { t } from "../i18n";
import { showToast } from "../toast";
import { friendlyRendererError } from "../validate";
import { EditorModalHost, type EditorModalOptions } from "./modalHost";
import type { ModalSizePolicy } from "./modalResize";
import { createFooter, createStatusBar, updateEditorTitle, withSaving, type StatusBar } from "./shell";
import { SvgStage } from "./svgStage";

export interface StageEditorOptions extends EditorModalOptions {
	source: string;
	onSave(source: string): Promise<SaveOutcome> | SaveOutcome;
}

/** One modal lifetime, with a replaceable stage and a source-based save baseline. */
export abstract class SvgStageModal extends Modal {
	private host: EditorModalHost | null = null;
	private savedSource: string;
	private saving = false;
	private dirty = false;
	private chip = "";
	private saveBtn: HTMLButtonElement | null = null;
	private status!: StatusBar;
	protected stage!: SvgStage;

	constructor(protected readonly opts: StageEditorOptions, private readonly idPrefix: string) {
		super(opts.app);
		this.savedSource = opts.source;
	}

	protected abstract currentSource(): string;
	protected abstract revertAll(): void;

	protected get runtime() {
		return this.host?.runtime;
	}

	protected openWorkbench(chip: string, size: ModalSizePolicy): void {
		this.chip = chip;
		this.modalEl.addClass("pg-workbench");
		this.host = new EditorModalHost(this.opts, {
			modalEl: this.modalEl,
			closeNative: () => super.close(),
			isDirty: () => this.dirty,
			save: () => this.save(),
			skin: { decorateOnOpen: true, clearOnClose: true },
			size,
			getExport: () => ({ source: this.currentSource(), svgEl: this.stage.currentSvg }),
		});
		updateEditorTitle(this, chip, this.dirty);
	}

	protected buildHeader(value: string, onInput: (value: string) => void, onChange: (value: string) => void): HTMLInputElement {
		this.status = createStatusBar(this.contentEl);
		return this.host!.createTitleSlot(this.contentEl, { value, onInput, onChange });
	}

	protected mountStage(container: HTMLElement, controls: HTMLElement, fit?: () => void): SvgStage {
		this.stage?.destroy();
		const zoom = controls.createSpan({ cls: "pg-preview-zoom-value", text: "100%", attr: { "aria-label": t("缩放比例") } });
		const stage = new SvgStage({
			container, runtime: this.host!.runtime, pele: this.opts.pele, idPrefix: this.idPrefix,
			onZoom: scale => { zoom.textContent = Math.round(scale * 100) + "%"; },
		});
		controls.createEl("button", { cls: "pg-preview-fit", text: t("适配") }).onclick = () => {
			fit?.();
			stage.zoomFit();
		};
		controls.createEl("button", { cls: "pg-preview-reset", text: t("重置") }).onclick = () => stage.zoomReset();
		this.stage = stage;
		return stage;
	}

	protected buildFooter(closeLabel: string): void {
		const host = this.host!;
		const foot = createFooter(this.contentEl, [
			...host.sourceActions(), host.exportAction(),
			{ label: t("还原"), onClick: () => this.revertAll() },
			{ label: closeLabel, onClick: () => this.close() },
			host.saveAction(),
		]);
		foot.querySelector("button.pg-export")?.setAttribute("title", t("导出当前预览，包含尚未保存的修改"));
		this.saveBtn = foot.querySelector("button.mod-cta");
	}

	protected setDirty(dirty: boolean): void {
		if (this.dirty === dirty) return;
		this.dirty = dirty;
		updateEditorTitle(this, this.chip, dirty);
	}

	protected abstract afterRender(): void;

	protected renderStage(forSave = false): string | null {
		this.runtime?.cancelPreview();
		let source: string | undefined;
		try {
			source = this.currentSource();
			this.setDirty(source !== this.savedSource);
			if (forSave) {
				if (!this.opts.pele.parse) throw new Error(t("Pele 缺少源码解析能力，无法安全保存。"));
				this.opts.pele.parse(source);
			}
			if (!this.stage.render(source)) throw this.stage.renderError;
			this.status.set("ok", t("语法有效 · {0} 行", source.split("\n").length));
			this.setSaveEnabled(true);
			return source;
		} catch (error) {
			this.setDirty(source !== this.savedSource);
			if (this.stage.currentSvg) this.stage.markStale(error);
			this.status.set("error", friendlyRendererError(error));
			this.setSaveEnabled(false);
			return null;
		} finally {
			this.afterRender();
		}
	}

	private setSaveEnabled(enabled: boolean): void {
		if (!this.saveBtn) return;
		this.saveBtn.disabled = !enabled || this.saving;
		this.saveBtn.toggleClass("is-disabled", !enabled);
	}

	protected async save(): Promise<boolean> {
		const host = this.host;
		if (!host || this.saving || this.stage.hasActiveGesture) return false;
		if (!this.dirty) return true;
		const source = this.renderStage(true);
		if (source === null) {
			new Notice(t("保存前校验未通过，源码仍保留在编辑器中。"));
			return false;
		}
		if (!this.dirty) return true;
		this.saving = true;
		this.setSaveEnabled(false);
		try {
			const outcome = await withSaving(this.saveBtn, () => this.opts.onSave(source));
			if (this.host !== host) return false;
			if (!outcome.ok) {
				new Notice(saveFailureMessage(outcome) ?? t("写回失败，这次修改没有写入。"));
				return false;
			}
			this.savedSource = source;
			this.setDirty(this.currentSource() !== source);
			showToast(t("已保存到笔记"));
			return !this.dirty;
		} catch (error) {
			new Notice(error instanceof Error ? error.message : String(error));
			return false;
		} finally {
			this.saving = false;
			if (this.host === host) this.setSaveEnabled(Boolean(this.stage.currentSvg));
		}
	}

	close(): void {
		if (this.host) this.host.runtime.requestClose();
		else super.close();
	}

	onClose(): void {
		this.host?.dispose();
		this.host = null;
		this.contentEl.empty();
	}
}
