/**
 * 未保存修改的统一关闭策略。
 *
 * 只管“关窗时问什么”，不管保存动作本身：保存闸门在
 * `editSession.decideCommit()`，写回在 `writeback.writeBlock()`。
 *
 * 所有 modal 的 `close()`（Esc、×、点遮罩）都经过这里；保存按钮成功后
 * 用 `forceClose()` 绕过询问。这样“取消”不会误关，“保存失败”会留在
 * 窗口里。
 */

import { Modal, type App } from "obsidian";
import { t } from "../i18n";

export type DirtyCloseChoice = "save" | "discard" | "cancel";

/** 三选对话框；Esc / 点遮罩都按 cancel 处理。 */
export function askDirtyClose(app: App): Promise<DirtyCloseChoice> {
	return new Promise((resolve) => {
		const ask = new Modal(app);
		let settled = false;
		const finish = (choice: DirtyCloseChoice): void => {
			if (settled) return;
			settled = true;
			ask.close();
			resolve(choice);
		};
		ask.titleEl.setText(t("有未保存的修改"));
		ask.contentEl.createEl("p", { text: t("保存到笔记，还是放弃这些修改？") });
		const row = ask.contentEl.createDiv({ cls: "modal-button-container" });
		const save = row.createEl("button", { cls: "mod-cta", text: t("保存") });
		const discard = row.createEl("button", { cls: "mod-warning", text: t("放弃") });
		const back = row.createEl("button", { text: t("继续编辑") });
		save.addEventListener("click", () => finish("save"));
		discard.addEventListener("click", () => finish("discard"));
		back.addEventListener("click", () => finish("cancel"));
		// 关闭对话框（包括 Esc）而没有点按钮时一律视为继续编辑。
		ask.onClose = () => {
			if (!settled) {
				settled = true;
				resolve("cancel");
			}
		};
		ask.open();
	});
}

export class DirtyCloseGuard {
	private bypass = false;
	private asking = false;

	constructor(
		private readonly app: App,
		private readonly isDirty: () => boolean,
		private readonly save: () => Promise<boolean>,
		private readonly closeNow: () => void,
	) {}

	/** modal.close() 的统一入口。 */
	close(): void {
		if (this.bypass || !this.isDirty()) {
			this.forceClose();
			return;
		}
		if (this.asking) return;
		this.asking = true;
		void askDirtyClose(this.app)
			.then(async (choice) => {
				if (choice === "discard") {
					this.forceClose();
					return;
				}
				if (choice === "save" && (await this.save())) this.forceClose();
			})
			.finally(() => {
				this.asking = false;
			});
	}

	/** 已保存 / 明确放弃后直接关闭，不再询问。 */
	forceClose(): void {
		this.bypass = true;
		this.closeNow();
	}
}
