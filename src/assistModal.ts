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
		private readonly source: string,
		/** 返回错误文案表示拒绝插入；返回 null 表示成功 */
		private readonly onSubmit: (values: Record<string, string>) => string | null,
		cursorLine?: number,
	) {
		super(app);
		for (const field of action.fields) {
			this.values[field.key] = field.defaultValue?.(source, cursorLine) ?? field.default ?? field.options?.[0]?.value ?? "";
		}
	}

	onOpen(): void {
		const { contentEl, modalEl } = this;
		modalEl.addClass("pg-modal");
		modalEl.addClass("pg-assist-modal");
		decorateEditorSkin(modalEl);
		modalEl.style.width = "min(460px, 92vw)";
		setEditorTitle(this, this.chip + " · " + this.action.label);
		const body = contentEl.createDiv({ cls: "pg-assist-body" });
		body.createDiv({ cls: "pg-assist-hint", text: this.action.hint });

		const form = body.createDiv({ cls: "pg-assist-form" });
		for (const field of this.action.fields) {
			const row = form.createEl("label", { cls: "pg-assist-field" });
			row.createSpan({ cls: "pg-assist-label", text: field.label });
			if (field.kind === "select") {
				const sel = row.createEl("select", { cls: "pg-assist-input" });
				for (const opt of field.options ?? []) {
					const o = sel.createEl("option", { text: opt.label, attr: { value: opt.value } });
					if (opt.value === this.values[field.key]) o.selected = true;
				}
				sel.addEventListener("change", () => {
					this.values[field.key] = sel.value;
					this.validate();
				});
			} else {
				const input = row.createEl("input", {
					cls: "pg-assist-input",
					attr: { type: field.kind === "number" ? "number" : "text", placeholder: field.placeholder ?? "" },
				});
				input.value = this.values[field.key];
				if (field.required) input.required = true;
				input.addEventListener("input", () => {
					this.values[field.key] = input.value;
					this.validate();
				});
				input.addEventListener("keydown", (e) => {
					if (e.key === "Enter" && !e.isComposing) {
						e.preventDefault();
						this.submit();
					}
				});
			}
		}

		this.errorEl = body.createDiv({ cls: "pg-assist-error is-hidden", attr: { role: "alert" } });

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

	private validate(): void {
		if (!this.action.build || !this.errorEl) return;
		const result = this.action.build(this.values, this.source);
		this.errorEl.textContent = result.ok ? "" : result.error;
		this.errorEl.classList.toggle("is-hidden", result.ok);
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
