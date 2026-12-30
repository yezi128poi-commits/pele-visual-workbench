import { t } from "../i18n";
import { bareLabelIssue, isMarkdownLabel, labelCanShape, nodeLabelText, nodeShape, setNodeShape } from "./labels";
import { freshId, walkNodes } from "./nodes";
import type { MindDoc, MindmapNotation, MindNode, MindShape, NotationResult } from "./types";

/** root 写法：根节点是圆形，非根节点是裸标签（多行标签保持矩形）。 */
function rootShapePlan(node: MindNode, isRoot: boolean): { shape: MindShape } | { reason: string } {
	if (isMarkdownLabel(node)) return { shape: "rect" };
	const label = nodeLabelText(node);
	if (isRoot) {
		return labelCanShape(label)
			? { shape: "circle" }
			: { reason: t("根节点标签里含有会提前结束形状的符号，不能自动补 root 的圆形括号。") };
	}
	if (!bareLabelIssue(label)) return { shape: "none" };
	return labelCanShape(label)
		? { shape: "rounded" }
		: { reason: t("节点「{0}」的标签无法安全套用 root 写法的形状，请先改标签。", label.slice(0, 24)) };
}

function idShapePlan(node: MindNode): { shape: MindShape } | { reason: string } {
	if (isMarkdownLabel(node)) return { shape: "rect" };
	const label = nodeLabelText(node);
	return labelCanShape(label)
		? { shape: "rect" }
		: { reason: t("节点「{0}」的标签里含有会提前结束方框的符号，不能自动补 id 写法的方括号。", label.slice(0, 24)) };
}

/** 根节点 root + 圆根 + 裸子级，或每个节点都有 id 且都是方框。 */
export function mindmapNotation(doc: MindDoc): MindmapNotation {
	const nodes = walkNodes(doc);
	const rootShape = nodeShape(doc.root);
	const rootOk =
		doc.root.prefix === "root" &&
		(rootShape === "circle" || (rootShape === "rect" && isMarkdownLabel(doc.root)));
	const childrenOk = nodes.every(
		(node) =>
			node === doc.root ||
			(!node.prefix && (nodeShape(node) === "none" || (nodeShape(node) === "rect" && isMarkdownLabel(node)))),
	);
	if (rootOk && childrenOk) return "root";
	if (nodes.every((node) => !!node.prefix && nodeShape(node) === "rect")) return "id";
	return "mixed";
}

/** 整张图能否改成 root 写法：预检每个节点的标签，失败时不动源码。 */
export function canConvertToRoot(doc: MindDoc): { ok: boolean; reason?: string } {
	for (const node of walkNodes(doc)) {
		const plan = rootShapePlan(node, node === doc.root);
		if ("reason" in plan) return { ok: false, reason: plan.reason };
	}
	return { ok: true };
}

/**
 * 整张图翻成 root 写法：根节点改为 root 圆形，非根节点去掉 id 前缀并改成裸标签；
 * 多行 Markdown 标签保持矩形，无法裸写的标签退回圆角。层级、标签、注释与 directives 不变。
 */
export function toRootNotation(doc: MindDoc): NotationResult {
	const nodes = walkNodes(doc);
	const plans = new Map<MindNode, MindShape>();
	for (const node of nodes) {
		const plan = rootShapePlan(node, node === doc.root);
		if ("reason" in plan) return { ok: false, reason: plan.reason };
		plans.set(node, plan.shape);
	}
	let changed = 0;
	for (const node of nodes) {
		if (node === doc.root) {
			if (node.prefix !== "root") {
				node.prefix = "root";
				changed += 1;
			}
		} else if (node.prefix) {
			node.prefix = "";
			changed += 1;
		}
		const shape = plans.get(node) ?? "rect";
		if (nodeShape(node) !== shape) {
			if (!setNodeShape(node, shape)) {
				return { ok: false, reason: t("节点「{0}」无法改成 root 写法的形状。", nodeLabelText(node).slice(0, 24)) };
			}
			changed += 1;
		}
	}
	return { ok: true, changed };
}

/**
 * 整张图翻成 id 写法：每个节点（含根）补 idN 前缀并改成方框；
 * 多行 Markdown 标签保持方框。层级、标签、注释与 directives 不变。
 */
export function toIdNotation(doc: MindDoc): NotationResult {
	const nodes = walkNodes(doc);
	for (const node of nodes) {
		const plan = idShapePlan(node);
		if ("reason" in plan) return { ok: false, reason: plan.reason };
	}
	const used = new Set<string>();
	for (const node of nodes) {
		if (node.prefix && node.prefix !== "root") used.add(node.prefix);
	}
	const cursor = { value: 1 };
	let changed = 0;
	for (const node of nodes) {
		if (!node.prefix || node.prefix === "root") {
			node.prefix = freshId(used, cursor);
			changed += 1;
		}
		if (nodeShape(node) !== "rect") {
			if (!setNodeShape(node, "rect")) {
				return { ok: false, reason: t("节点「{0}」无法改成 id 写法的方框。", nodeLabelText(node).slice(0, 24)) };
			}
			changed += 1;
		}
	}
	return { ok: true, changed };
}
