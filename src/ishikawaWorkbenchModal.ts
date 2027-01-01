import { OutlineWorkbench, type OutlineOptions } from "./editor/outlineWorkbench";
import { ishikawaSvgAdapter } from "./editor/ishikawaSvgAdapter";
import { t } from "./i18n";
import {
	applyIshikawaAction, canIshikawaAction, locateIshikawa, parseIshikawa, serializeIshikawa,
	validIshikawaText, type IshikawaDoc, type IshikawaNode,
} from "./ishikawaModel";

export class IshikawaWorkbenchModal extends OutlineWorkbench<IshikawaDoc, IshikawaNode> {
	constructor(options: OutlineOptions<IshikawaDoc>) {
		super(options, {
			title: t("鱼骨图"),
			parse: parseIshikawa,
			serialize: serializeIshikawa,
			label: node => node.text,
			find: (doc, id) => locateIshikawa(doc.roots, id)?.node ?? null,
			validRename: (_node, text) => validIshikawaText(text),
			rename(node, text) {
				node.text = text;
			},
			canAction: canIshikawaAction,
			action: (doc, id, action) => applyIshikawaAction(doc, id, action, t("新建节点")),
			bind: ishikawaSvgAdapter,
			inspect(panel, doc, node, rename) {
				const root = doc.roots[0];
				const role = node === root ? t("鱼头") : root.children.includes(node) ? t("大骨") : t("原因");
				panel.createDiv({ cls: "pg-outline-role", text: role });
				const field = panel.createEl("label");
				field.createSpan({ text: t("节点文本") });
				const input = field.createEl("input", { type: "text", cls: "pg-input" });
				input.dataset.field = "text";
				input.value = node.text;
				const commit = () => {
					if (input.isConnected && !rename(input.value.trim())) input.value = node.text;
				};
				input.addEventListener("change", commit);
				input.addEventListener("blur", commit);
				input.addEventListener("keydown", event => {
					if (event.isComposing || event.key !== "Enter") return;
					event.preventDefault();
					input.blur();
				});
			},
		});
	}
}
