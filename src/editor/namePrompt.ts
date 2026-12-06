/** Small text prompt for naming presets. Obsidian disables window.prompt(). */

import { App, Modal, Setting } from "obsidian";
import { t } from "../i18n";

class NamePromptModal extends Modal {
	private value: string;

	constructor(
		app: App,
		private readonly title: string,
		initial: string,
		private readonly onSubmit: (name: string) => void,
	) {
		super(app);
		this.value = initial;
	}

	onOpen(): void {
		this.titleEl.setText(this.title);
		const setting = new Setting(this.contentEl).addText((text) => {
			text.setValue(this.value).onChange((value) => {
				this.value = value;
			});
			text.inputEl.addEventListener("keydown", (event) => {
				if (event.key === "Enter") {
					event.preventDefault();
					this.submit();
				}
			});
			window.setTimeout(() => text.inputEl.focus(), 0);
		});
		setting.addButton((button) => button.setButtonText(t("取消")).onClick(() => this.close()));
		setting.addButton((button) =>
			button
				.setButtonText(t("确定"))
				.setCta()
				.onClick(() => this.submit()),
		);
	}

	private submit(): void {
		const name = this.value.trim();
		this.close();
		if (name) this.onSubmit(name);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

/** Ask for a preset name without using the unsupported window.prompt(). */
export function promptName(app: App, title: string, initial: string, onSubmit: (name: string) => void): void {
	new NamePromptModal(app, title, initial, onSubmit).open();
}
