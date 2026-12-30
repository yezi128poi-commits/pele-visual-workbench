import { matchShape } from "./labels";
import { findNode, nextId } from "./nodes";
import type { MindDoc, MindNode, PasteOutlineResult } from "./types";

/** 粘贴大纲时的一行；只保留映射需要的缩进宽度和内容。 */
interface PastedLine {
	kind: "node" | "comment" | "directive";
	indent: number;
	text: string;
}

function visualIndent(text: string): number {
	let width = 0;
	for (const ch of text) width += ch === "\t" ? 4 : 1;
	return width;
}

const PASTED_BULLET = /^(?:[-*+•>]\s+(?:\[[ xX]\]\s*)?|\d+[.)]\s+)/;

function stripPastedMarker(text: string): string {
	let out = text.trim();
	while (PASTED_BULLET.test(out)) out = out.replace(PASTED_BULLET, "").trimStart();
	return out.trimEnd();
}

/** 只接受“前缀 + 形状”的 Mermaid 节点，避免把普通文字里的括号误当形状。 */
function parsePastedNode(text: string): Pick<MindNode, "prefix" | "label" | "open" | "close"> {
	const shape = matchShape(text);
	if (shape && shape.prefix && !/\s/.test(shape.prefix)) {
		return { prefix: shape.prefix, label: shape.label, open: shape.open, close: shape.close };
	}
	return { prefix: "", label: text, open: "", close: "" };
}

/**
 * 把多行大纲粘贴为 `parentId` 的子分支。
 *
 * 映射规则：
 *  - 缩进决定层级；制表符按 4 列计，整体左移最小缩进后再按相对深度挂到前一个节点；
 *  - 空行忽略，不生成空节点；
 *  - Markdown 列表/复选框前缀会去掉，普通文字保持原样；
 *  - `%%` 注释附着到下一个节点之前，末尾注释附着到最后一个节点之后；
 *  - `::icon(...)` / `:::class` 附着到前一个节点；
 *  - `前缀[标签]` / `前缀((标签))` 之类保留前缀与形状。
 */
export function pasteOutline(doc: MindDoc, parentId: string, text: string): PasteOutlineResult | null {
	const parent = findNode(doc, parentId);
	if (!parent) return null;

	const raw: PastedLine[] = [];
	let sawNode = false;
	for (const sourceLine of text.split(/\r?\n/)) {
		const line = sourceLine.replace(/^\uFEFF/, "");
		const indentText = /^[ \t]*/.exec(line)?.[0] ?? "";
		const content = stripPastedMarker(line.slice(indentText.length));
		if (!content) continue;
		if (!sawNode && /^mindmap\b/i.test(content)) continue;
		const indent = visualIndent(indentText);
		if (content.startsWith("%%")) {
			raw.push({ kind: "comment", indent, text: content });
		} else if (/^::(?:icon|class)\b/.test(content) || /^:::\w/.test(content)) {
			raw.push({ kind: "directive", indent, text: content });
		} else {
			sawNode = true;
			raw.push({ kind: "node", indent, text: content });
		}
	}

	const nodeLines = raw.filter((entry) => entry.kind === "node");
	if (!nodeLines.length) return null;
	const minIndent = Math.min(...nodeLines.map((entry) => entry.indent));
	const baseIndent = parent.indent + (doc.unit || "  ");
	const stack: Array<{ width: number; node: MindNode }> = [];
	const pendingComments: string[] = [];
	let last: MindNode | null = null;
	const inserted: MindNode[] = [];

	for (const entry of raw) {
		if (entry.kind === "comment") {
			pendingComments.push(entry.text);
			continue;
		}
		if (entry.kind === "directive") {
			if (last) last.directives.push(last.indent + entry.text);
			continue;
		}
		const width = Math.max(0, entry.indent - minIndent);
		while (stack.length && stack[stack.length - 1].width >= width) stack.pop();
		const owner = stack.length ? stack[stack.length - 1].node : null;
		const parsed = parsePastedNode(entry.text);
		const node: MindNode = {
			id: nextId(),
			indent: owner ? owner.indent + (doc.unit || "  ") : baseIndent,
			leading: [],
			directives: [],
			children: [],
			extra: "",
			...parsed,
		};
		node.leading = pendingComments.map((comment) => node.indent + comment);
		pendingComments.length = 0;
		if (owner) owner.children.push(node);
		else parent.children.push(node);
		stack.push({ width, node });
		last = node;
		inserted.push(node);
	}
	if (pendingComments.length && last) {
		for (const comment of pendingComments) last.directives.push(last.indent + comment);
	}
	if (!inserted.length) return null;
	return { first: inserted[0], count: inserted.length };
}
