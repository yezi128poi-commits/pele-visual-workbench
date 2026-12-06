import { Modal, type App } from "obsidian";
import { createFooter, setEditorTitle } from "./editor/shell";
import { t } from "./i18n";
import type { AssistAction } from "./sourceAssist";
import { clearEditorAppearance, decorateEditorSkin } from "./appearance";

/**
 * 语法辅助插入的小表单：字段少、只负责收集值。
 * 真正的“插哪里、插什么”在 `sourceAssist.ts` 里，Modal 不做字符串拼接。
 */
export class AssistModal extends Modal {
	private values: Record<string, string> = {};
	private errorEl: HTMLElement | null = null;

	constructor(
		app: App,
		private readonly action: AssistAction,
		private readonly chip: string,
		/** 返回错误文案表示拒绝插入；返回 null 表示成功 */
		private readonly onSubmit: (values: Record<string, string>) => string | null
	) {
		super(app);
		for (const field of action.fields) {
			if (field.kind === "select" && field.options?.length) {
				this.values[field.key] = field.options[0].value;
			} else {
				this.values[field.key] = "";
			}
		}
	}

	onOpen(): void {
		const { contentEl, modalEl } = this;
		modalEl.addClass("pg-modal");
		modalEl.addClass("pg-assist-modal");
		decorateEditorSkin(modalEl);
		modalEl.style.width = "min(460px, 92vw)";
		setEditorTitle(this, this.chip);
		contentEl.createDiv({ cls: "pg-assist-hint", text: this.action.hint });

		const form = contentEl.createDiv({ cls: "pg-assist-form" });
		for (const field of this.action.fields) {
			const row = form.createDiv({ cls: "pg-assist-field" });
			row.createEl("label", { cls: "pg-assist-label", text: field.label });
			if (field.kind === "select") {
				const sel = row.createEl("select", { cls: "pg-assist-input" });
				for (const opt of field.options ?? []) {
					const o = sel.createEl("option", { text: opt.label, value: opt.value });
					if (opt.value === this.values[field.key]) o.selected = true;
				}
				sel.addEventListener("change", () => {
					this.values[field.key] = sel.value;
				});
			} else {
				const input = row.createEl("input", {
					cls: "pg-assist-input",
					attr: { type: "text", placeholder: field.placeholder ?? "" },
				});
				input.addEventListener("input", () => {
					this.values[field.key] = input.value;
				});
				input.addEventListener("keydown", (e) => {
					if (e.key === "Enter") {
						e.preventDefault();
						this.submit();
					}
				});
			}
		}

		this.errorEl = contentEl.createDiv({ cls: "pg-assist-error is-hidden" });

		createFooter(contentEl, [
			{ label: t("取消"), cls: "pg-cancel", onClick: () => this.close() },
			{ label: t("插入"), primary: true, cls: "pg-save", onClick: () => this.submit() },
		]);

		const first = contentEl.querySelector<HTMLInputElement>(".pg-assist-input");
		first?.focus();
	}

	onClose(): void {
		clearEditorAppearance(this.modalEl);
		this.contentEl.empty();
	}

	private submit(): void {
		const error = this.onSubmit({ ...this.values });
		if (!error) {
			this.close();
			return;
		}
		if (this.errorEl) {
			this.errorEl.setText(error);
			this.errorEl.removeClass("is-hidden");
		}
	}
}