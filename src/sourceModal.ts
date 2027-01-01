import { mountSvg } from "./mountSvg";
import { Modal, Notice, setIcon } from "obsidian";
import { createFooter, createPreviewPanel, createStatusBar, setEditorTitle, updateEditorTitle, withSaving, type StatusBar } from "./editor/shell";
import { EditorModalHost, type EditorModalOptions } from "./editor/modalHost";
import { consumeEditorEscape } from "./editor/escape";
import { SourceSession, type SourceCheck } from "./sourceSession";
import { decideCommit, saveFailureMessage, type SaveOutcome } from "./editSession";
import { applySequenceAction, sequenceActions, type AssistAction } from "./sourceAssist";
import { createSmartCodeEditor, type SmartCodeEditor } from "./editor/smartCodeEditor";
import { bindSourceFocusSync } from "./editor/sourceFocusSync";
import { guideFor, type SyntaxGuide } from "./syntaxGuides";
import { wizardExample } from "./syntaxWizards";
import { AssistModal } from "./assistModal";
import { friendlyError, validateSource } from "./validate";
import { t } from "./i18n";
import { showToast } from "./toast";

/**
 * 通用“源码 + Pele 实时预览”面板。
 *
 * 用于所有还没有专用编辑器的图表类型（sequence / state / class / ER / sankey / radar …）。
 * 刻意不依赖流程图的 `EditorContext` 与代码抽屉：那套是“图形模型的附属视图”，
 * 这里的主体就是源码本身。
 */

export interface SourceModalOptions extends EditorModalOptions {
	/** 打开时显示的草稿；通常就是代码块原文，也可以是从结构编辑器带过来的未保存文本。 */
	source: string;
	/** 草稿的基线。省略时等于 source；结构编辑器转源码时传原始代码块，保住“未改动”判定。 */
	baseline?: string;
	/** 类型标签，如 sequenceDiagram；不传就用“源码” */
	chip?: string;
	/** 只写当前代码块；冲突/失败用 SaveOutcome 表达，窗口保留修改。 */
	onSave: (next: string) => Promise<SaveOutcome> | SaveOutcome;
}

export class SourceModal extends Modal {
	private readonly session: SourceSession;
	private editor!: SmartCodeEditor;
	private assist!: HTMLElement;
	private guide?: SyntaxGuide | null;
	private status!: StatusBar;
	private previewBody!: HTMLElement;
	private focusSync!: ReturnType<typeof bindSourceFocusSync>;
	private saveBtn: HTMLButtonElement | null = null;
	private host: EditorModalHost | null = null;

	private get runtime() { return this.host?.runtime ?? null; }

	constructor(private readonly opts: SourceModalOptions) {
		super(opts.app);
		this.session = new SourceSession(opts.baseline ?? opts.source, text => validateSource(text, opts.pele));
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
		const host = new EditorModalHost(this.opts, {
			modalEl,
			closeNative: () => super.close(),
			isDirty: () => this.editor.getValue() !== this.session.originalText,
			save: () => this.save(),
			skin: { decorateOnOpen: true, clearOnClose: true },
			size: { width: "min(1120px, 94vw)", height: "min(760px, 88vh)" },
			// EditorRuntime supplies the skin scope. Snapshots use a fresh render of the draft.
			getExport: () => ({ source: this.editor.getValue(), svgEl: null }),
		});
		this.host = host;
		const runtime = host.runtime;
		contentEl.addClass("pg-source-content");
		titleEl.addClass("pg-title");
		setEditorTitle(this, this.opts.chip ?? t("源码"));

		this.status = createStatusBar(contentEl);
		this.guide = undefined;

		const split = contentEl.createDiv({ cls: "pg-source-split" });

		const left = split.createDiv({ cls: "pg-source-pane" });
		this.assist = left.createDiv({ cls: "pg-source-tools" });
		left.createDiv({ cls: "pg-source-hint", text: t("左侧是原文，右侧是 Pele 实时预览；保存只写这一段 Mermaid。") });
		this.editor = createSmartCodeEditor(left, {
			value: this.session.text,
			onChange: () => {
				this.focusSync.invalidate();
				runtime.schedulePreview(240, () => this.refresh());
			},
		});
		if (guideFor(this.session.text)?.kind === "packet") {
			this.editor.setValue(this.session.text, { cursorAtEnd: true });
		}
		runtime.onDispose(() => this.editor.dispose());

		const right = split.createDiv({ cls: "pg-source-preview-col" });
		this.previewBody = createPreviewPanel(right, undefined, runtime).body;
		this.focusSync = bindSourceFocusSync(this.previewBody, this.editor);
		runtime.onDispose(() => this.focusSync.dispose());

		createFooter(contentEl, [
			host.exportAction(),
			{ label: t("取消"), cls: "pg-cancel", onClick: () => this.close() },
			host.saveAction("pg-save"),
		]);
		this.saveBtn = contentEl.querySelector<HTMLButtonElement>(".pg-footer .mod-cta");

		this.refresh();
	}

	onClose(): void {
		this.runtime?.dispose();
		this.host = null;
		this.contentEl.empty();
		this.saveBtn = null;
	}

	onEscapeKey(event: KeyboardEvent): void {
		const consumed = consumeEditorEscape(event, [
			() => event.isComposing || this.editor.consumeEscape(),
		]);
		event.preventDefault();
		if (!consumed) this.close();
	}

	private insertLine(code: string, literal = false): void {
		this.editor.insertSnippet(code, { asLine: true, literal });
		this.runtime?.cancelPreview();
		this.refresh();
	}

	private openAssist(action: AssistAction): void {
		if (this.guide?.kind === "packet") {
			const later = this.editor.getValue().split(/\r?\n/).slice(this.editor.getCursorLine());
			if (later.some(line => /^\s*\+?\d+(?:\s*-\s*\d+)?\s*:/.test(line))) {
				new Notice(t("位段必须连续，请把光标移到最后一个位段或其下方的空行。"));
				this.editor.focus();
				return;
			}
		}
		new AssistModal(this.app, action, this.opts.chip ?? t("源码"), this.editor.getValue(), values => {
			const source = this.editor.getValue();
			const result = action.build ? action.build(values, source) : applySequenceAction(source, action.id, values);
			if (!result.ok) return result.error ?? t("插入失败");
			this.insertLine(result.code, true);
			return null;
		}, this.editor.getCursorLine()).open();
	}

	/** 校验 + 预览 + 状态条 + 脏标记一起刷新。 */
	private refresh(): void {
		this.applyCheck(this.session.update(this.editor.getValue()));
	}

	private updateGuide(): void {
		const guide = guideFor(this.session.text);
		if (guide === this.guide) return;
		this.guide = guide;
		this.editor.setGuide(guide);
		this.assist.empty();
		this.assist.hidden = !guide;
		if (!guide) return;
		if (guide.kind === "sequenceDiagram") {
			const actions = this.assist.createDiv({ cls: "pg-source-assist" });
			actions.createSpan({ cls: "pg-assist-title", text: t("插入") });
			for (const action of sequenceActions()) {
				const button = actions.createEl("button", { text: action.label, cls: "pg-assist-btn", attr: { title: action.hint } });
				button.addEventListener("click", () => this.openAssist(action));
			}
		}
		const row = this.assist.createDiv({ cls: "pg-source-assist" });
		row.createSpan({ cls: "pg-assist-title", text: t("插入片段") });
		const details = this.assist.createEl("details", { cls: "pg-source-guide" });
		details.createEl("summary", { text: t("语法速查") + " · " + guide.title });
		details.createEl("p", { text: guide.lineHints[0].text });
		details.createEl("p", { text: guide.summary });
		for (const snippet of guide.snippets) {
			const button = row.createEl("button", { text: snippet.label, cls: "pg-assist-btn", attr: { title: snippet.description } });
			button.addEventListener("click", () => {
				const { keyword, label, description, fields, build, code } = snippet;
				if (fields && build) {
					const hint = wizardExample(snippet, this.editor.getValue(), this.editor.getCursorLine()).trim() || description;
					this.openAssist({ id: keyword, label, hint, fields, build });
				} else this.insertLine(code);
			});
			details.createEl("pre", { text: snippet.description });
		}
	}

	/** Show errors without taking the caret. Only the locate button moves selection. */
	private applyCheck(check: SourceCheck): boolean {
		this.updateGuide();
		this.editor.setErrorLine(check.line);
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
			const svg = mountSvg(this.previewBody, out.svg);
			this.previewBody.classList.remove("pg-stale");
			this.focusSync.mount(svg, text, this.guide?.kind ?? "");
			this.status.set("ok", t("源码有效 · %s 行").replace("%s", String(lines)));
			this.setSaveEnabled(true);
			return true;
		} catch (error) {
			const message = String((error as Error)?.message ?? error);
			const line = /line (\d+)/i.exec(message);
			if (line) this.editor.setErrorLine(Number(line[1]));
			const raw = friendlyError(message);
			this.status.set("error", raw);
			this.showPreviewError(raw);
			this.setSaveEnabled(false);
			return false;
		}
	}

	private showPreviewError(message: string): void {
		this.focusSync.invalidate();
		if (this.previewBody.querySelector("svg.pele")) {
			this.previewBody.classList.add("pg-stale");
			return;
		}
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
		this.editor.scrollToLine(line);
	}

	private async save(): Promise<boolean> {
		// 防抖只延迟预览，不决定“保存什么”。保存前必须用当前编辑器冲刷会话，
		// 否则“输入后立刻点保存”会写入旧文本，甚至误判未修改而直接关窗。
		this.runtime?.cancelPreview();
		const { payload, check } = this.session.flush(this.editor.getValue());
		if (check.dirty && !this.opts.pele.parse) {
			new Notice(t("Pele 缺少源码解析能力，无法安全保存。"));
			return false;
		}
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
		if (this.editor.getValue() !== payload) {
			this.refresh();
			return false;
		}
		updateEditorTitle(this, this.opts.chip ?? t("源码"), false);
		if (check.dirty) showToast(t("已保存到笔记"));
		return true;
	}

}
