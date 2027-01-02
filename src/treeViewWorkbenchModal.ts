import { Notice } from "obsidian";
import { OutlineWorkbench, type OutlineOptions } from "./editor/outlineWorkbench";
import { treeViewSvgAdapter } from "./editor/treeViewSvgAdapter";
import { t } from "./i18n";
import {
	applyTreeAction, locateNode, parseTreeView, serializeTreeView,
	type TreeAction, type TreeFields, type TreeViewDoc, type TreeViewNode,
} from "./treeViewModel";

function validName(name: string): boolean {
	return !!name && !/[\\/\r\n]|##|:::|icon\(|^%%|^classDef\b|^[├└│@{}]/i.test(name);
}

function canAct(doc: TreeViewDoc, id: string | null, action: TreeAction): boolean {
	if (action === "child" || action === "sibling") return true;
	const here = id && locateNode(doc.roots, id);
	if (!here) return false;
	switch (action) {
		case "up":
		case "indent": return here.index > 0;
		case "down": return here.index < here.siblings.length - 1;
		case "outdent": return !!here.parent;
		case "delete": return true;
	}
}

export class TreeViewWorkbenchModal extends OutlineWorkbench<TreeViewDoc, TreeViewNode> {
	constructor(options: OutlineOptions<TreeViewDoc>) {
		super(options, {
			title: t("目录树"),
			parse: parseTreeView,
			serialize: serializeTreeView,
			label: node => node.name + (node.isDir ? "/" : ""),
			editValue: node => node.name,
			find: (doc, id) => locateNode(doc.roots, id)?.node ?? null,
			validRename: (_node, name) => validName(name),
			rename(node, name) { node.name = name; },
			canAction: canAct,
			action: (doc, id, action) => applyTreeAction(doc, id, action, t("新建节点")),
			bind: treeViewSvgAdapter,
			claimNodePress: true,
			inspect(panel, _doc, node, _rename, mutate) {
				const field = (key: keyof TreeFields, label: string) => {
					const row = panel.createEl("label");
					row.createSpan({ text: label });
					const input = row.createEl("input", { type: key === "isDir" ? "checkbox" : "text", cls: "pg-input" });
					input.dataset.field = key;
					const sync = () => {
						if (key === "isDir") input.checked = node.isDir;
						else input.value = node[key];
					};
					sync();
					let settled = false;
					const commit = () => {
						if (settled || !input.isConnected) return;
						const value = key === "isDir" ? input.checked : input.value.trim();
						if (value === node[key]) {
							sync();
							return;
						}
						const next = { ...node, [key]: value };
						if (!validName(next.name) || /[()\s]/.test(next.icon) || /[^\w-]/.test(next.className)) {
							sync();
							new Notice(t("请检查目录树节点属性。"));
							return;
						}
						// The same control stays mounted for subsequent changes and Tab navigation.
						settled = true;
						try {
							mutate(() => {
								Object.assign(node, { [key]: value });
								return node.id;
							}, { keepInspector: true });
							sync();
						} finally { settled = false; }
					};
					input.addEventListener("change", commit);
					input.addEventListener("blur", commit);
					input.addEventListener("keydown", event => {
						if (event.isComposing || event.key !== "Enter") return;
						event.preventDefault();
						input.blur();
					});
				};
				field("name", t("名称"));
				field("isDir", t("目录"));
				field("comment", t("行内说明"));
				field("icon", t("图标"));
				field("className", t("样式类"));
			},
		});
	}
}
