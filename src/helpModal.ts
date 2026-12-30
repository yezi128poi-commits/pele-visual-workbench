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
		{ key: "Ctrl/Cmd + S", action: t("保存到笔记") },
		{ key: "Ctrl/Cmd + Z / Ctrl/Cmd + Shift + Z", action: t("撤销 / 重做") },
		{ key: "Esc", action: t("先退出当前手势、输入、浮层或选择，再关闭编辑器。有未保存的修改时会询问。") },
		{ key: t("预览区"), action: t("滚轮缩放、拖动平移，可用「适配」和「重置」恢复视图。") },
	];
}

function flowchartRows(): Row[] {
	return [
		{ key: t("单击"), action: t("选中节点、连线或子图（点子图边框/标题）") },
		{ key: t("双击"), action: t("双击节点、连线或子图标题直接改文字") },
		{ key: t("新建节点"), action: t("点击工具栏的加号新增节点。") },
		{ key: t("从节点拖到另一个节点"), action: t("建立连线，松手后选箭头/线型") },
		{ key: t("Shift + 点击 / Shift + 拖框"), action: t("多选") },
		{ key: "Tab", action: t("给选中节点加子节点并开始输入") },
		{ key: "Enter", action: t("加并列节点；选中连线/子图时改文字") },
		{ key: "F2", action: t("编辑选中对象的文字") },
		{ key: "Delete / Backspace", action: t("删除选中的节点、连线；选中子图时取消子图") },
		{ key: "Ctrl/Cmd + A", action: t("全选节点") },
		{ key: "Ctrl/Cmd + /", action: t("打开 / 关闭代码抽屉") },
		{ key: t("右键"), action: t("形状、配色、打包/移出子图、反转连线等全部操作") },
		{ key: t("滚轮 / Shift + 滚轮"), action: t("缩放 / 横向平移") },
		{ key: t("拖拽空白处"), action: t("平移画布") },
	];
}

function supportedRows(): Array<[string, string]> {
	return [
		["flowchart", t("拖动建立连线，支持嵌套子图和单节点成组。")],
		["mindmap", t("编辑大纲，用 ↑ / ↓ 在节点间切换焦点。")],
		["pie", t("调整扇区比例、顺序和配色。")],
		["xychart", t("编辑坐标轴、系列数据和配色。")],
		["quadrantChart", t("拖动点位调整坐标，双击点位就地编辑。")],
		["journey", t("拖动任务调整分段或评分，双击任务或按 Enter 就地编辑。")],
		["wardley-beta", t("拖动组件调整位置，用连线模式添加组件关系。")],
		["kanban", t("添加和移动列与卡片，在详情中编辑卡片元数据。")],
		["timeline", t("在画布上编辑分组、时间点和事件。")],
		["gantt", t("双击任务名称或任务条编辑，在快捷浮层或详情中勾选前置任务。")],
	];
}

function renderShortcuts(host: HTMLElement, heading: string, rows: Row[]): void {
	host.createEl("h4", { text: heading });
	const table = host.createEl("table", { cls: "pg-help-table" });
	for (const row of rows) {
		const tr = table.createEl("tr");
		tr.createEl("td", { cls: "pg-help-key", text: row.key });
		tr.createEl("td", { text: row.action });
	}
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

		renderShortcuts(c, t("常用操作"), shortcutRows());
		renderShortcuts(c, t("流程图快捷键"), flowchartRows());

		c.createEl("h4", { text: t("可视化编辑器") });
		const list = c.createEl("div", { cls: "pg-help-list" });
		for (const [type, what] of supportedRows()) {
			const line = list.createDiv({ cls: "pg-help-line" });
			line.createEl("strong", { text: type });
			line.createEl("span", { text: what });
		}

		c.createEl("p", {
			cls: "pg-help-note",
			text: t("其他图表或无法安全保真的写法会打开源码编辑器，保留原文并尽量标明问题行。预览和导出使用当前草稿。"),
		});
	}

	onClose(): void {
		clearEditorAppearance(this.modalEl);
		this.contentEl.empty();
	}
}
