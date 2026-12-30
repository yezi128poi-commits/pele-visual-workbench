/**
 * 快捷键与帮助：一个按钮，说清怎么用、当前支持什么、不支持什么。
 */

import { Modal, type App } from "obsidian";
import { t } from "./i18n";
import { clearEditorAppearance, decorateEditorSkin } from "./appearance";

interface Row {
	key: string;
	action: string;
}

function shortcutRows(): Row[] {
	return [
		{ key: t("单击"), action: t("选中节点、连线或子图（点子图边框/标题）") },
		{ key: t("双击"), action: t("直接改文字；双击空白处新建节点") },
		{ key: t("从节点拖到另一个节点"), action: t("建立连线，松手后选箭头/线型") },
		{ key: t("Shift + 点击 / Shift + 拖框"), action: t("多选") },
		{ key: "Tab", action: t("给选中节点加子节点并开始输入") },
		{ key: "Enter", action: t("加并列节点；选中连线/子图时改文字") },
		{ key: "F2", action: t("编辑选中对象的文字") },
		{ key: "Delete / Backspace", action: t("删除选中的节点、连线；选中子图时取消子图") },
		{ key: "Ctrl + A", action: t("全选节点") },
		{ key: "Ctrl + Z / Ctrl + Shift + Z", action: t("撤销 / 重做") },
		{ key: "Ctrl + S", action: t("保存到笔记") },
		{ key: "Ctrl + /", action: t("打开 / 关闭代码抽屉") },
		{ key: t("右键"), action: t("形状、配色、打包/移出子图、反转连线等全部操作") },
		{ key: t("滚轮 / Shift + 滚轮"), action: t("缩放 / 横向平移") },
		{ key: t("拖拽空白处"), action: t("平移画布") },
		{ key: "Esc", action: t("先取消选择，再按一次关闭（有改动会询问）") },
	];
}

function supportedRows(): Array<[string, string]> {
	return [
		["flowchart", t("节点、连线、子图、方向、class/classDef/style/click、链式与扇出写法")],
		["gantt / kanban / timeline / pie / xychart / sankey / radar / venn …", t("以模板插入，源码编辑")],
		[t("classDef / style / click / linkStyle / %% 注释"), t("原样保留；只改动过的行会被重写")],
		["timeline / kanban / quadrant / pie / gantt", t("表单编辑")],
	];
}

export class HelpModal extends Modal {
	constructor(app: App) {
		super(app);
	}

	onOpen(): void {
		this.modalEl.addClass("pg-help-modal");
		decorateEditorSkin(this.modalEl);
		const c = this.contentEl;
		c.createEl("h3", { text: t("快捷键与帮助") });

		c.createEl("h4", { text: t("常用操作") });
		const table = c.createEl("table", { cls: "pg-help-table" });
		for (const row of shortcutRows()) {
			const tr = table.createEl("tr");
			tr.createEl("td", { cls: "pg-help-key", text: row.key });
			tr.createEl("td", { text: row.action });
		}

		c.createEl("h4", { text: t("语法覆盖") });
		const list = c.createEl("div", { cls: "pg-help-list" });
		for (const [type, what] of supportedRows()) {
			const line = list.createDiv({ cls: "pg-help-line" });
			line.createEl("strong", { text: type });
			line.createEl("span", { text: what });
		}

		c.createEl("p", {
			cls: "pg-help-note",
			text: t("解析器不认识的写法会原样保留，并在代码抽屉上方提示行数——不会静默丢掉。"),
		});
		c.createEl("p", {
			cls: "pg-help-note",
			text: t("画布、笔记、导出用的是同一份 Pele SVG，所以三者永远一致。"),
		});
	}

	onClose(): void {
		clearEditorAppearance(this.modalEl);
		this.contentEl.empty();
	}
}
