import { mountSvg } from "./mountSvg";
import { Modal, Notice, setIcon, type App } from "obsidian";
import { createFooter, createPreviewPanel, createStatusBar, setEditorTitle, updateEditorTitle, withSaving, type StatusBar } from "./editor/shell";
import { EditorRuntime } from "./editor/runtime";
import { bindModalResizer } from "./editor/modalResize";
import { consumeEditorEscape } from "./editor/escape";
import type { PeleLike } from "./builderModal";
import { SourceSession, type SourceCheck } from "./sourceSession";
import { decideCommit, saveFailureMessage, type SaveOutcome } from "./editSession";
import { applySequenceAction, detectKind, sequenceActions } from "./sourceAssist";
import { AssistModal } from "./assistModal";
import { friendlyError } from "./validate";
import { t } from "./i18n";
import { showToast } from "./toast";
import type { ExportBackground } from "./exportTypes";

/**
 * 通用“源码 + Pele 实时预览”面板。
 *
 * 用于所有还没有专用编辑器的图表类型（sequence / state / class / ER / sankey / radar …）。
 * 刻意不依赖流程图的 `EditorContext` 与代码抽屉：那套是“图形模型的附属视图”，
 * 这里的主体就是源码本身。
 */

export interface SourceModalOptions {
	app: App;
	/** 打开时显示的草稿；通常就是代码块原文，也可以是从结构编辑器带过来的未保存文本。 */
	source: string;
	/** 草稿的基线。省略时等于 source；结构编辑器转源码时传原始代码块，保住“未改动”判定。 */
	baseline?: string;
	pele: PeleLike;
	/** 类型标签，如 sequenceDiagram；不传就用“源码” */
	chip?: string;
	/** 只写当前代码块；冲突/失败用 SaveOutcome 表达，窗口保留修改。 */
	onSave: (next: string) => Promise<SaveOutcome> | SaveOutcome;
	/** 导出目录与文件名主干；缺省时用默认目录与 mermaid。 */
	exportFolder?: string;
	exportName?: string;
	exportScale?: 1 | 2 | 3 | 4;
	exportBackground?: ExportBackground;
	sizeRatio?: { width?: number; height?: number };
	onResize?: (width: number, height: number) => void;
}

export class SourceModal extends Modal {
	private readonly session: SourceSession;
	private area!: HTMLTextAreaElement;
	private status!: StatusBar;
	private preview: HTMLElement | null = null;
	private previewBody!: HTMLElement;
	private saveBtn: HTMLButtonElement | null = null;
	private previewError = "";
	private runtime: EditorRuntime | null = null;

	constructor(private readonly opts: SourceModalOptions) {
		super(opts.app);
		this.session = new SourceSession(opts.baseline ?? opts.source);
		this.session.update(opts.source);
	}

	close(): void {
		if (this.runtime) this.runtime.requestClose();
		else super.close();
	}

	onOpen(): void {
		const { contentEl, modalEl, titleEl } = this;
		modalEl.addClass("pg-modal");
		modalEl.addClass("pg-source-modal");
		const runtime = new EditorRuntime({
			app: this.opts.app,
			modalEl,
			closeNative: () => super.close(),
			isDirty: () => this.area.value !== this.session.originalText,
			save: () => this.save(),
			skin: { decorateOnOpen: true, clearOnClose: true },
		});
		this.runtime = runtime;
		contentEl.addClass("pg-source-content");
		const width = this.opts.sizeRatio?.width && this.opts.sizeRatio.width > 0.25 && this.opts.sizeRatio.width <= 1
			? `${Math.round(runtime.win.innerWidth * this.opts.sizeRatio.width)}px`
			: "min(1120px, 94vw)";
		const height = this.opts.sizeRatio?.height && this.opts.sizeRatio.height > 0.25 && this.opts.sizeRatio.height <= 1
			? `${Math.round(runtime.win.innerHeight * this.opts.sizeRatio.height)}px`
			: "min(760px, 88vh)";
		modalEl.setCssStyles({ width, height });
		bindModalResizer(modalEl, modalEl.createDiv({ cls: "pg-resizer", attr: { "aria-label": t("拖动调整大小") } }), runtime, this.opts.onResize);
		titleEl.addClass("pg-title");
		setEditorTitle(this, this.opts.chip ?? t("源码"));

		this.status = createStatusBar(contentEl);
		if (detectKind(this.session.text) === "sequence") this.buildAssistBar(contentEl);

		const split = contentEl.createDiv({ cls: "pg-source-split" });

		const left = split.createDiv({ cls: "pg-source-pane" });
		left.createDiv({ cls: "pg-source-hint", text: t("左侧是原文，右侧是 Pele 实时预览；保存只写这一段 Mermaid。") });
		this.area = left.createEl("textarea", {
			cls: "pg-source-input",
			attr: { spellcheck: "false", "aria-label": t("Mermaid 源码") },
		});
		this.area.value = this.session.text;
		const area = this.area;
		const onInput = (): void => runtime.schedulePreview(240, () => this.refresh());
		area.addEventListener("input", onInput);
		runtime.onDispose(() => area.removeEventListener("input", onInput));

		const right = split.createDiv({ cls: "pg-source-preview-col" });
		const panel = createPreviewPanel(right);
		this.preview = panel.panel;
		this.previewBody = panel.body;

		createFooter(contentEl, [
			{ label: t("导出"), cls: "pg-export", onClick: (event) => this.openExportMenu(event) },
			{ label: t("取消"), cls: "pg-cancel", onClick: () => this.close() },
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
		this.saveBtn = contentEl.querySelector<HTMLButtonElement>(".pg-footer .mod-cta");

		this.refresh();
	}

	onClose(): void {
		this.runtime?.dispose();
		this.runtime = null;
		this.contentEl.empty();
		this.preview = null;
		this.saveBtn = null;
	}

	onEscapeKey(event: KeyboardEvent): void {
		const consumed = consumeEditorEscape(event, [
			() => {
				if (this.area !== this.modalEl.ownerDocument.activeElement) return false;
				this.area.blur();
				return true;
			},
		]);
		event.preventDefault();
		if (!consumed) this.close();
	}

	/** 导出当前 textarea 草稿；未保存的修改也会体现在文件里。 */
	private openExportMenu(event: MouseEvent): void {
		this.runtime?.openExportMenu(
			event,
			() => ({
				pele: this.opts.pele,
				source: this.area.value,
				name: this.opts.exportName ?? "diagram",
				folder: this.opts.exportFolder ?? t("Pele 导出"),
				svgEl: this.previewBody.querySelector<SVGSVGElement>("svg.pele"),
			}),
			{ scale: this.opts.exportScale ?? 3, background: this.opts.exportBackground ?? "skin" },
		);
	}

	/**
	 * sequenceDiagram 的源码辅助按钮。
	 *
	 * 边界：只**追加**标准片段（参与者 / 消息 / Note），从不重写已有行；
	 * alt / par / loop / critical / box 等嵌套块与注释保持逐字节不变。
	 */
	private buildAssistBar(parent: HTMLElement): void {
		const bar = parent.createDiv({ cls: "pg-source-assist" });
		bar.createSpan({ cls: "pg-assist-title", text: t("插入") });
		for (const action of sequenceActions()) {
			const btn = bar.createEl("button", {
				cls: "pg-assist-btn",
				text: t(action.label),
				attr: { title: action.hint, type: "button" },
			});
			btn.addEventListener("click", () => this.openAssist(action.id));
		}
	}

	private openAssist(actionId: string): void {
		const action = sequenceActions().find((a) => a.id === actionId);
		if (!action) return;
		new AssistModal(this.app, action, this.opts.chip ?? t("源码"), (values) => {
			const res = applySequenceAction(this.area.value, action.id, values);
			if (!res.ok) return res.error ?? t("插入失败");
			this.area.value = res.source ?? this.area.value;
			this.area.focus();
			const end = this.area.value.length;
			this.area.setSelectionRange(end, end);
			this.area.scrollTop = this.area.scrollHeight;
			this.refresh();
			return null;
		}).open();
	}

	/** 校验 + 预览 + 状态条 + 脏标记一起刷新。 */
	private refresh(): void {
		this.applyCheck(this.session.update(this.area.value));
	}

	/**
	 * 把一次校验结果落到界面。
	 *
	 * 刻意不移动光标：实时校验失败是写源码时的常态，自动选中错误行会在用户继续输入时被整行覆盖。
	 * 只有用户点「定位第 N 行」时才跳转（`selectLine`）。
	 */
	/** 落界面并返回“当前内容是否可渲染”；保存闸门会用到这个返回值。 */
	private applyCheck(check: SourceCheck): boolean {
		updateEditorTitle(this, this.opts.chip ?? t("源码"), check.dirty);
		if (!check.valid) {
			const raw = friendlyError(check.message);
			const prefix = check.line ? t("第 %s 行：").replace("%s", String(check.line)) : "";
			this.status.set("error", `${prefix}${raw}`.trim());
			if (check.line) this.addLocateAction(check.line);
			this.setSaveEnabled(false);
			this.showPreviewError(raw);
			return false;
		}
		return this.render(this.session.text, this.session.lineCount);
	}

	/** 在错误状态条末尾挂一个“定位”按钮；不主动抢焦点。 */
	private addLocateAction(line: number): void {
		const btn = this.status.el.createEl("button", {
			cls: "pg-status-action",
			text: t("定位第 %s 行").replace("%s", String(line)),
		});
		btn.addEventListener("click", () => this.selectLine(line));
	}

	private render(text: string, lines: number): boolean {
		try {
			const out = this.opts.pele.render(text);
			mountSvg(this.previewBody, out.svg);
			this.status.set("ok", t("源码有效 · %s 行").replace("%s", String(lines)));
			this.setSaveEnabled(true);
			return true;
		} catch (error) {
			const raw = friendlyError(String((error as Error)?.message ?? error));
			this.status.set("error", raw);
			this.showPreviewError(raw);
			this.setSaveEnabled(false);
			return false;
		}
	}

	private showPreviewError(message: string): void {
		this.previewError = message;
		this.previewBody.empty();
		const box = this.previewBody.createDiv({ cls: "pg-preview-error" });
		const icon = box.createSpan({ cls: "pg-preview-error-icon" });
		setIcon(icon, "alert-triangle");
		box.createSpan({ text: message });
	}

	private setSaveEnabled(enabled: boolean): void {
		if (!this.saveBtn) return;
		this.saveBtn.disabled = !enabled;
		this.saveBtn.toggleClass("is-disabled", !enabled);
	}

	private selectLine(line: number): void {
		const lines = this.area.value.split("\n");
		const index = Math.min(Math.max(line - 1, 0), lines.length - 1);
		let start = 0;
		for (let i = 0; i < index; i++) start += lines[i].length + 1;
		const end = start + lines[index].length;
		this.area.focus();
		this.area.setSelectionRange(start, end);
		const lineHeight = 18;
		this.area.scrollTop = Math.max(0, index * lineHeight - this.area.clientHeight / 2);
	}

	private async save(): Promise<boolean> {
		// 防抖只延迟预览，不决定“保存什么”。保存前必须用当前 textarea 冲刷会话，
		// 否则“输入后立刻点保存”会写入旧文本，甚至误判未修改而直接关窗。
		this.runtime?.cancelPreview();
		const { payload, check } = this.session.flush(this.area.value);
		// applyCheck 会同步渲染一次；它的返回值就是“能不能画出来”，保存不再重复渲染。
		const renderable = this.applyCheck(check);
		const action = decideCommit(check, renderable, payload);
		if (action === "reject-invalid") {
			new Notice(t("源码还有语法错误，先修好再保存。"));
			return false;
		}
		if (action === "close") {
			// 没有改动：不触发写盘，保证零字节变化；由调用方关闭。
			return true;
		}
		if (action === "reject-render") {
			new Notice(t("这段源码能解析，但渲染失败，保存已拦下。"));
			return false;
		}
		const outcome = await withSaving(this.saveBtn, () => this.opts.onSave(payload as string));
		if (!outcome.ok) {
			new Notice(saveFailureMessage(outcome) ?? t("写回失败，这次修改没有写入。"));
			return false;
		}
		this.session.commitSaved(payload as string);
		updateEditorTitle(this, this.opts.chip ?? t("源码"), false);
		if (check.dirty) showToast(t("已保存到笔记"));
		return true;
	}

}
