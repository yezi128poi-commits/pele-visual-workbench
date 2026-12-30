import { t } from "../i18n";
import { diagramPrologue } from "../yamlBlock";
import { matchShape, MULTILINE_CLOSE, MULTILINE_MARKER } from "./labels";
import { nextId } from "./nodes";
import { serializeMindmap } from "./serialize";
import type { MindDoc, MindNode } from "./types";

export const MINDMAP_NEWLINE = String.fromCharCode(10);

/** 取源码里第一种换行符；没有换行时按 LF 处理。 */
export function detectEol(source: string): string {
	const index = source.indexOf(MINDMAP_NEWLINE);
	if (index > 0 && source[index - 1] === "\r") return "\r\n";
	return MINDMAP_NEWLINE;
}

export class MindmapMultiRootError extends Error {
	constructor(public readonly roots: number) {
		super(`mindmap has ${roots} top-level nodes`);
		this.name = "MindmapMultiRootError";
	}
}

/** 多行 Markdown 标签边界无法安全确定；入口应回退源码而不是猜结构。 */
export class MindmapUnsupportedError extends Error {
	constructor(public readonly reason: string) {
		super(reason);
		this.name = "MindmapUnsupportedError";
	}
}

export function unclosedMultilineLabel(): string {
	return t("这个思维导图的多行 Markdown 标签没有结束反引号或右方括号，暂不能结构化编辑，请直接编辑源码。");
}

function readMultilineMarkdown(
	lines: string[],
	start: number,
	content: string,
	eol: string,
): { prefix: string; label: string; open: string; close: string; extra: string; last: number } | null {
	const marker = content.indexOf(MULTILINE_MARKER);
	if (marker < 0) return null;
	let text = content;
	let last = start;
	let close = text.indexOf(MULTILINE_CLOSE, marker + MULTILINE_MARKER.length);
	while (close < 0 && last + 1 < lines.length) {
		last += 1;
		text += eol + lines[last];
		close = text.indexOf(MULTILINE_CLOSE, marker + MULTILINE_MARKER.length);
	}
	if (close < 0) throw new MindmapUnsupportedError(unclosedMultilineLabel());
	// label 保留开头的双引号、反引号、Markdown 内容和结尾的反引号/双引号；
	// close + 2 指向最后的 ]，所以切片到这里正好排除 ]。
	return {
		prefix: text.slice(0, marker),
		label: text.slice(marker + 1, close + 2),
		open: "[",
		close: "]",
		extra: text.slice(close + 3),
		last,
	};
}

export function isMindmapSource(source: string): boolean {
	const lines = source.split(/\r?\n/);
	return /^mindmap\b/.test(lines[diagramPrologue(lines).header]?.trim() ?? "");
}

export function parseMindmap(source: string): MindDoc {
	const eol = detectEol(source);
	const lines = source.split(/\r?\n/);
	const { frontmatter } = diagramPrologue(lines);
	const prologue: string[] = [];
	let keyword: string | undefined;
	const header: string[] = [];
	const pending: string[] = [];
	const tops: MindNode[] = [];
	const stack: Array<{ node: MindNode; size: number }> = [];
	let unit = "";
	let seenNode = false;

	const takePending = (): string[] => {
		if (!pending.length) return [];
		const copy = pending.slice();
		pending.length = 0;
		return copy;
	};
	const lastNode = (): MindNode | null => (stack.length ? stack[stack.length - 1].node : null);

	for (let index = 0; index < lines.length; index += 1) {
		const line = lines[index];
		const indentMatch = /^[ \t]*/.exec(line);
		const indent = indentMatch ? indentMatch[0] : "";
		const content = line.slice(indent.length);

		if (keyword === undefined) {
			if (index > (frontmatter?.end ?? -1) && /^mindmap\b/.test(line.trimStart())) {
				keyword = line;
				continue;
			}
			prologue.push(line);
			continue;
		}

		if (!line.trim()) {
			const owner = lastNode();
			if (seenNode && owner) owner.directives.push(line);
			else pending.push(line);
			continue;
		}
		if (content.startsWith("%%")) {
			const owner = lastNode();
			// 缩进比当前节点更深的注释属于该节点的附属行；同级注释留给下一个节点。
			if (!seenNode) header.push(line);
			else if (owner && indent.length > owner.indent.length) owner.directives.push(line);
			else pending.push(line);
			continue;
		}
		// `::icon(...)` / `:::class` 是贴在节点后面的指令行，不是节点。
		if (/^::(icon|class)\b/.test(content) || /^:::\w/.test(content)) {
			const target = lastNode();
			if (target) target.directives.push(line);
			else header.push(line);
			continue;
		}
		if (!seenNode && !unit && indent.length > 0) unit = indent;
		seenNode = true;
		const multiline = readMultilineMarkdown(lines, index, content, eol);
		if (multiline) index = multiline.last;
		const shape = multiline ?? matchShape(content);
		const leading = takePending();
		const node: MindNode = shape
			? {
					id: nextId(),
					prefix: shape.prefix,
					label: shape.label,
					indent,
					open: shape.open,
					close: shape.close,
					extra: multiline ? multiline.extra : "",
					leading,
					directives: [],
					children: [],
				}
			: { id: nextId(), prefix: "", label: content, indent, open: "", close: "", extra: "", leading, directives: [], children: [] };
		while (stack.length && stack[stack.length - 1].size >= indent.length) stack.pop();
		if (stack.length) stack[stack.length - 1].node.children.push(node);
		else tops.push(node);
		stack.push({ node, size: indent.length });
	}

	const trailing = pending.slice();
	if (tops.length > 1) throw new MindmapMultiRootError(tops.length);
	if (!tops.length) {
		const root: MindNode = {
			id: nextId(),
			prefix: "",
			label: "中心主题",
			indent: unit,
			open: "((",
			close: "))",
			extra: "",
			leading: [],
			directives: [],
			children: [],
		};
		tops.push(root);
	}
	const doc = { eol, prologue, keyword, header, root: tops[0], unit: unit || "  ", trailing };
	if (frontmatter) {
		const saved = serializeMindmap(doc);
		if (saved !== source) {
			const savedLines = saved.split(MINDMAP_NEWLINE);
			const line = source.split(MINDMAP_NEWLINE).findIndex((text, i) => text !== savedLines[i]);
			throw new MindmapUnsupportedError(t("第{0}行：这个带 frontmatter 的思维导图无法原样往返，请直接编辑源码。", (line < 0 ? lines.length : line) + 1));
		}
	}
	return doc;
}
