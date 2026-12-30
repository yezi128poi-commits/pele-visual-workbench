import { t } from "../i18n";
import type { MindNode, MindShape, MindShapeDef, MindShapeKey } from "./types";

/** 按“最长优先”的顺序尝试；`((x))` 必须排在 `(x)` 前面。 */
const SHAPE_PAIRS: Array<[string, string]> = [
	["((", "))"],
	["))", "(("],
	["{{", "}}"],
	["((", ")"],
	["(", ")"],
	["[", "]"],
	[")", "("],
];

/** 下拉里的六种规范形状；`none` 仍是第一项，写回时删除开闭符号。 */
export const MIND_SHAPES: readonly MindShapeDef[] = [
	{ shape: "none", open: "", close: "" },
	{ shape: "rect", open: "[", close: "]" },
	{ shape: "rounded", open: "(", close: ")" },
	{ shape: "circle", open: "((", close: "))" },
	{ shape: "cloud", open: ")", close: "(" },
	{ shape: "bang", open: "))", close: "((" },
	{ shape: "hex", open: "{{", close: "}}" },
];

export function matchShape(text: string): { prefix: string; open: string; close: string; label: string } | null {
	for (const [open, close] of SHAPE_PAIRS) {
		const start = text.indexOf(open);
		if (start < 0) continue;
		const end = text.lastIndexOf(close);
		if (end <= start + open.length - 1) continue;
		return { prefix: text.slice(0, start), open, close, label: text.slice(start + open.length, end) };
	}
	return null;
}

export const MULTILINE_MARKER = '["`';

export const MULTILINE_CLOSE = '`"]';

/** 节点标签是否是 `["`…`"]` 形式的多行 Markdown 标签。 */
export function isMarkdownLabel(node: MindNode): boolean {
	return (
		node.open === "[" &&
		node.close === "]" &&
		node.label.length >= 4 &&
		node.label.startsWith('"`') &&
		node.label.endsWith('`"')
	);
}

/** 取 Markdown 标签里真正可编辑的内容（去掉 `["` 与 `"]` 包装）；其它标签返回 null。 */
export function markdownLabelContent(node: MindNode): string | null {
	if (!isMarkdownLabel(node)) return null;
	return node.label.slice(2, -2);
}

/** 行内编辑应显示的文本：Markdown 标签只显示内容，普通标签原样显示。 */
export function nodeLabelText(node: MindNode): string {
	return markdownLabelContent(node) ?? node.label;
}

/**
 * 把行内编辑结果写回节点。Markdown 标签保留原有包装；
 * 内容里出现会提前闭合标签的 `"` 序列时拒绝写入，交给预览/保存报错。
 */
export function setNodeLabelText(node: MindNode, text: string): boolean {
	const md = markdownLabelContent(node);
	if (md === null) {
		node.label = text;
		return true;
	}
	if (text.includes(MULTILINE_CLOSE.slice(0, 2))) return false;
	node.label = '"`' + text + '`"';
	return true;
}

/** 当前节点在源码里的形状；多行 Markdown 标签固定是矩形。 */
export function nodeShape(node: MindNode): MindShapeKey {
	if (!node.open && !node.close) return "none";
	if (isMarkdownLabel(node)) return "rect";
	const found = MIND_SHAPES.find((entry) => entry.open === node.open && entry.close === node.close);
	return found ? found.shape : "custom";
}

/** 某个形状是否可以安全写给这个节点；不能写时给出可读原因。 */
export function canSetNodeShape(node: MindNode, shape: MindShape): { ok: boolean; reason?: string } {
	if (shape === "none") {
		if (isMarkdownLabel(node)) {
			return { ok: false, reason: t("多行 Markdown 标签固定为矩形，不能直接去掉形状。") };
		}
		if (node.prefix) {
			return {
				ok: false,
				reason: t("带 id 前缀的节点不能直接去掉形状；Mermaid 没有保留 id 的无形状写法，请先改标签或直接编辑源码。"),
			};
		}
		const bareIssue = bareLabelIssue(node.label);
		if (bareIssue) return { ok: false, reason: bareIssue };
		return { ok: true };
	}
	if (isMarkdownLabel(node)) {
		if (shape === "rect") return { ok: true };
		return { ok: false, reason: t("多行 Markdown 标签只能是矩形；先改成普通标签再换形状。") };
	}
	if (shape === nodeShape(node)) return { ok: true };
	const text = nodeLabelText(node);
	if (!text.trim()) return { ok: false, reason: t("标签为空时不能套形状。") };
	if (/[)\]}"`]/.test(text)) {
		return { ok: false, reason: t("标签里含有 ) ] } 或引号，套形状后会提前结束；请先改标签。") };
	}
	return { ok: true };
}

/**
 * 只改节点的开闭符号，不动 prefix、label、extra、子级和 directives。
 * 返回 false 时节点保持原样，调用方应提示原因并回退下拉值。
 */
export function setNodeShape(node: MindNode, shape: MindShape): boolean {
	if (!canSetNodeShape(node, shape).ok) return false;
	const def = MIND_SHAPES.find((entry) => entry.shape === shape);
	if (!def) return false;
	if (node.open === def.open && node.close === def.close) return true;
	node.open = def.open;
	node.close = def.close;
	return true;
}

/** 裸标签里出现这些字符时，Pele 会把它们当成 id/形状/指令的边界。 */
export function bareLabelIssue(label: string): string | null {
	if (!label.trim()) return t("空标签不能写成裸标签。");
	if (/[\[\](){}]/.test(label)) return t("标签里含有括号或花括号，不能写成裸标签。");
	const head = label.trimStart();
	if (head.startsWith("::")) return t("标签以 :: 开头时会被当成指令，不能写成裸标签。");
	if (head.startsWith("%%")) return t("标签以 %% 开头时会被当成注释，不能写成裸标签。");
	return null;
}

export function labelCanShape(label: string): boolean {
	return !!label.trim() && !/[)\]}"`]/.test(label);
}
