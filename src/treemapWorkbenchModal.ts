import { Notice } from "obsidian";
import { OutlineWorkbench, type OutlineOptions } from "./editor/outlineWorkbench";
import { treemapSvgAdapter } from "./editor/treemapSvgAdapter";
import { t } from "./i18n";
import {
	applyTreemapAction, canTreemapAction, convertTreemapNode, locateTreemap, parseTreemap, serializeTreemap,
	treemapTotal, treemapValue, validTreemapClass, validTreemapName, validTreemapValue,
	type TreemapDoc, type TreemapNode,
} from "./treemapModel";

let listId = 0;

function field(panel: HTMLElement, key: string, label: string, original: string, submit?: (value: string) => boolean) {
	const row = panel.createEl("label");
	row.createSpan({ text: label });
	const input = row.createEl("input", { type: "text", cls: "pg-input" });
	input.dataset.field = key;
	input.value = original;
	if (!submit) {
		input.readOnly = true;
		return input;
	}
	let settled = false;
	const commit = () => {
		if (settled || !input.isConnected || input.value === original) return;
		const value = input.value.trim();
		if (value === original) {
			input.value = original;
			return;
		}
		// Refresh can synchronously blur this input before it leaves the DOM.
		settled = true;
		if (!submit(value)) {
			settled = false;
			if (input.isConnected) input.value = original;
		}
	};
	input.addEventListener("change", commit);
	input.addEventListener("blur", commit);
	input.addEventListener("keydown", event => {
		if (event.isComposing || event.key !== "Enter") return;
		event.preventDefault();
		input.blur();
	});
	return input;
}

export class TreemapWorkbenchModal extends OutlineWorkbench<TreemapDoc, TreemapNode> {
	constructor(options: OutlineOptions<TreemapDoc>) {
		super(options, {
			title: t("矩形树图"),
			parse: parseTreemap,
			serialize: serializeTreemap,
			label: node => node.name,
			badge: node => String(treemapTotal(node)),
			find: (doc, id) => locateTreemap(doc.roots, id)?.node ?? null,
			validRename: (_node, text) => validTreemapName(text),
			rename(node, text) { node.name = text; },
			canAction: canTreemapAction,
			action: (doc, id, action) => applyTreemapAction(doc, id, action, t("新建节点")),
			bind: treemapSvgAdapter,
			inspect(panel, doc, node, rename, mutate) {
				const leaf = node.kind === "leaf";
				panel.createDiv({ cls: "pg-outline-role", text: leaf ? t("叶子") : t("分组") });
				const convert = panel.createEl("button", {
					text: leaf ? t("转为分组") : t("转为叶子"), attr: { type: "button" },
				});
				convert.disabled = node.children.length > 0;
				convert.addEventListener("click", () => mutate(() =>
					convertTreemapNode(doc, node.id, leaf ? "section" : "leaf")));
				field(panel, "name", t("节点名称"), node.name, rename);
				if (leaf) {
					field(panel, "value", t("数值"), node.rawValue ?? String(node.value), raw => {
						if (!validTreemapValue(raw)) {
							new Notice(t("请检查节点数值。"));
							return false;
						}
						return mutate(() => {
							node.value = treemapValue(raw);
							node.rawValue = raw;
							return node.id;
						});
					});
				} else field(panel, "total", t("汇总数值"), String(treemapTotal(node)));
				const style = field(panel, "className", t("样式类"), node.className ?? "", name => {
					if (!validTreemapClass(name)) {
						new Notice(t("请检查样式类名。"));
						return false;
					}
					return mutate(() => {
						node.className = name || undefined;
						return node.id;
					});
				});
				if (doc.definedClasses.length) {
					const list = panel.createEl("datalist");
					list.id = "pg-treemap-classes-" + ++listId;
					for (const name of doc.definedClasses) list.createEl("option").value = name;
					style.setAttribute("list", list.id);
				}
			},
		});
	}
}
