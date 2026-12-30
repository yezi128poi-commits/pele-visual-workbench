/**
 * 思维导图（mindmap）的结构模型。
 *
 * 只做一件事：把 `mindmap` 源码解析成一棵树，改完再按原缩进写回去。
 * 节点行上的形状符号（`(( ))`、`( )`、`[ ]`、`{{ }}`、`) (`、`)) ((`）、
 * 可选 id 前缀、`::icon(...)`、`:::class` 都原样保存；改名只替换括号里的标签。
 *
 * 保留策略：注释与空行按“出现在哪个节点之前”记录（`leading`），结尾的挂 `trailing`，
 * 因此未修改时序列化与原文逐字节一致；移动子树时附属行跟着一起缩进。
 * 多个顶层节点不再静默重组，而是抛 `MindmapMultiRootError`，由入口退回源码编辑。
 */

import { t } from "./i18n";
import { diagramPrologue } from "./yamlBlock";

export const MINDMAP_NEWLINE = String.fromCharCode(10);

/** 取源码里第一种换行符；没有换行时按 LF 处理。 */
export function detectEol(source: string): string {
	const index = source.indexOf(MINDMAP_NEWLINE);
	if (index > 0 && source[index - 1] === "\r") return "\r\n";
	return MINDMAP_NEWLINE;
}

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

/** 可视化形状；`none` 表示源码里没有开闭符号。 */
export type MindShape = "none" | "rect" | "rounded" | "circle" | "cloud" | "bang" | "hex";
/** 当前源码形状；`custom` 表示 Pele 能解析、但不是六种规范写法之一。 */
export type MindShapeKey = MindShape | "custom";

export interface MindShapeDef {
	shape: MindShape;
	open: string;
	close: string;
}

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

export interface MindNode {
	id: string;
	/** 可选的 id 前缀（`前端[前端]` 里的 `前端`）；为空表示没有前缀。 */
	prefix: string;
	label: string;
	indent: string;
	open: string;
	close: string;
	extra: string;
	/** 出现在该节点之前的注释与空行（原样，含缩进）。 */
	leading: string[];
	/**
	 * 节点行之后、子节点之前的附属行：`::icon(...)` / `:::class`，
	 * 以及缩进比本节点更深、贴着本节点的注释与空行。保持原文顺序。
	 */
	directives: string[];
	children: MindNode[];
}

export interface MindDoc {
	/** 原文使用的换行符（`\n` 或 `\r\n`），序列化时原样复用。 */
	eol: string;
	/** `mindmap` 关键字之前的 frontmatter、注释与空行。 */
	prologue: string[];
	/** 原始 `mindmap` 声明行。 */
	keyword?: string;
	/** `mindmap` 关键字之后、第一个节点之前的注释与空行。 */
	header: string[];
	root: MindNode;
	unit: string;
	/** 最后一个节点之后剩下的注释与空行。 */
	trailing: string[];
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

let counter = 0;
function nextId(): string {
	counter += 1;
	return `m${counter}`;
}

function matchShape(text: string): { prefix: string; open: string; close: string; label: string } | null {
	for (const [open, close] of SHAPE_PAIRS) {
		const start = text.indexOf(open);
		if (start < 0) continue;
		const end = text.lastIndexOf(close);
		if (end <= start + open.length - 1) continue;
		return { prefix: text.slice(0, start), open, close, label: text.slice(start + open.length, end) };
	}
	return null;
}

const MULTILINE_MARKER = '["`';
const MULTILINE_CLOSE = '`"]';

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

export function isMindmapSource(source: string): boolean {
	const lines = source.split(/\r?\n/);
	return /^mindmap\b/.test(lines[diagramPrologue(lines).header]?.trim() ?? "");
}

function shiftLine(line: string, from: string, to: string): string {
	if (from.length === 0) return line;
	return line.startsWith(from) ? to + line.slice(from.length) : line;
}

function shiftSubtree(node: MindNode, from: string, to: string): void {
	if (node.indent.startsWith(from)) node.indent = to + node.indent.slice(from.length);
	node.leading = node.leading.map((line) => shiftLine(line, from, to));
	node.directives = node.directives.map((line) => shiftLine(line, from, to));
	for (const child of node.children) shiftSubtree(child, from, to);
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

function lineOf(node: MindNode): string {
	return node.indent + node.prefix + node.open + node.label + node.close + node.extra;
}

export function serializeMindmap(doc: MindDoc): string {
	const lines: string[] = [...doc.prologue, doc.keyword ?? "mindmap", ...doc.header];
	const walk = (node: MindNode): void => {
		lines.push(...node.leading);
		lines.push(lineOf(node));
		lines.push(...node.directives);
		for (const child of node.children) walk(child);
	};
	walk(doc.root);
	lines.push(...doc.trailing);
	return lines.join(doc.eol);
}

/* --------------------------------- 操作 --------------------------------- */

export function findParent(doc: MindDoc, id: string): MindNode | null {
	const walk = (node: MindNode): MindNode | null => {
		for (const child of node.children) {
			if (child.id === id) return node;
			const hit = walk(child);
			if (hit) return hit;
		}
		return null;
	};
	return walk(doc.root);
}

export function findNode(doc: MindDoc, id: string): MindNode | null {
	if (doc.root.id === id) return doc.root;
	const walk = (node: MindNode): MindNode | null => {
		for (const child of node.children) {
			if (child.id === id) return child;
			const hit = walk(child);
			if (hit) return hit;
		}
		return null;
	};
	return walk(doc.root);
}

/** 从根到目标节点的路径；找不到时返回 null。 */
function findPath(node: MindNode, id: string): MindNode[] | null {
	if (node.id === id) return [node];
	for (const child of node.children) {
		const path = findPath(child, id);
		if (path) return [node, ...path];
	}
	return null;
}

/** 选中节点能否设为根：必须是树里的节点，且不是当前根。 */
export function canPromoteToRoot(doc: MindDoc, id: string): boolean {
	return !!id && doc.root.id !== id && !!findNode(doc, id);
}

/**
 * 把选中节点设为新根，沿根→选中节点的路径反向重挂。
 *
 * 不做“复制一份根”：旧根和路径上的每一级都原样保留，只是父子方向反了。
 * 例如 A→B→C 提升 C，得到 C→B→A（B 的其它子级仍归 B，A 的其它子级仍归 A）。
 * 节点上的注释、`::icon`/`:::class` 与子树顺序跟随节点；最后按旧根缩进和
 * `doc.unit` 重排缩进，避免源码出现非法的同级缩进。
 */
export function promoteToRoot(doc: MindDoc, id: string): boolean {
	const path = findPath(doc.root, id);
	if (!path || path.length < 2) return false;
	const base = doc.root.indent;
	const unit = doc.unit || "  ";
	const indexes: number[] = [];
	for (let index = 0; index < path.length - 1; index += 1) {
		indexes.push(path[index].children.indexOf(path[index + 1]));
	}
	// 先摘掉路径上的边，再从下往上反向接回；indexes 在各自父级内仍然有效。
	for (let index = 0; index < path.length - 1; index += 1) {
		path[index].children.splice(indexes[index], 1);
	}
	for (let index = path.length - 1; index > 0; index -= 1) {
		path[index].children.splice(indexes[index - 1], 0, path[index - 1]);
	}
	doc.root = path[path.length - 1];
	const reindent = (node: MindNode, depth: number, oldIndent: string): void => {
		const next = base + unit.repeat(depth);
		if (next !== oldIndent) {
			node.leading = node.leading.map((line) => shiftLine(line, oldIndent, next));
			node.directives = node.directives.map((line) => shiftLine(line, oldIndent, next));
		}
		node.indent = next;
		for (const child of node.children) reindent(child, depth + 1, child.indent);
	};
	reindent(doc.root, 0, doc.root.indent);
	return true;
}

/** 整张图符合哪种官方写法；形状不符合约定时算混合。 */
export type MindmapNotation = "root" | "id" | "mixed";

function walkNodes(doc: MindDoc): MindNode[] {
	const out: MindNode[] = [];
	const walk = (node: MindNode): void => {
		out.push(node);
		for (const child of node.children) walk(child);
	};
	walk(doc.root);
	return out;
}

/** 裸标签里出现这些字符时，Pele 会把它们当成 id/形状/指令的边界。 */
function bareLabelIssue(label: string): string | null {
	if (!label.trim()) return t("空标签不能写成裸标签。");
	if (/[\[\](){}]/.test(label)) return t("标签里含有括号或花括号，不能写成裸标签。");
	const head = label.trimStart();
	if (head.startsWith("::")) return t("标签以 :: 开头时会被当成指令，不能写成裸标签。");
	if (head.startsWith("%%")) return t("标签以 %% 开头时会被当成注释，不能写成裸标签。");
	return null;
}

function labelCanShape(label: string): boolean {
	return !!label.trim() && !/[)\]}"`]/.test(label);
}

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

export type NotationResult = { ok: true; changed: number } | { ok: false; reason: string };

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

function freshId(used: Set<string>, cursor: { value: number }): string {
	while (used.has("id" + cursor.value)) cursor.value += 1;
	const id = "id" + cursor.value;
	used.add(id);
	cursor.value += 1;
	return id;
}

function makeNode(label: string, indent: string): MindNode {
	return { id: nextId(), prefix: "", label, indent, open: "", close: "", extra: "", leading: [], directives: [], children: [] };
}

export function addChild(doc: MindDoc, parentId: string, label = "新节点"): MindNode | null {
	const parent = findNode(doc, parentId);
	if (!parent) return null;
	const node = makeNode(label, parent.indent + (doc.unit || "  "));
	parent.children.push(node);
	return node;
}

export function addSibling(doc: MindDoc, id: string, label = "新节点"): MindNode | null {
	if (doc.root.id === id) return addChild(doc, id, label);
	const parent = findParent(doc, id);
	if (!parent) return null;
	const origin = parent.children.find((child) => child.id === id);
	if (!origin) return null;
	const node = makeNode(label, origin.indent);
	parent.children.splice(parent.children.indexOf(origin) + 1, 0, node);
	return node;
}

export function renameNode(doc: MindDoc, id: string, label: string): boolean {
	const node = findNode(doc, id);
	if (!node) return false;
	node.label = label;
	return true;
}

export function removeNode(doc: MindDoc, id: string): boolean {
	if (doc.root.id === id) return false;
	const parent = findParent(doc, id);
	if (!parent) return false;
	const index = parent.children.findIndex((child) => child.id === id);
	if (index < 0) return false;
	parent.children.splice(index, 1);
	return true;
}

/** 复制分支是否可用；根节点没有“原位置之后”可插入的同级，始终不可用。 */
export function canDuplicateBranch(doc: MindDoc, id: string): boolean {
	return doc.root.id !== id && findNode(doc, id) !== null;
}

function labelWithSuffix(node: MindNode, suffix: string): string {
	const md = markdownLabelContent(node);
	return md === null ? node.label + " " + suffix : '"`' + md + " " + suffix + '`"';
}

function duplicateSubtree(node: MindNode, isRoot: boolean, suffix: string): MindNode {
	const label = isRoot && suffix ? labelWithSuffix(node, suffix) : node.label;
	const copy: MindNode = {
		id: nextId(),
		prefix: node.prefix,
		label,
		indent: node.indent,
		open: node.open,
		close: node.close,
		extra: node.extra,
		// 复制根节点前的注释通常描述原位置（如分区标题）；只保留空行，避免重复注释。
		leading: isRoot ? node.leading.filter((line) => !line.trim()) : node.leading.slice(),
		directives: node.directives.slice(),
		children: node.children.map((child) => duplicateSubtree(child, false, suffix)),
	};
	return copy;
}

/**
 * 复制一个分支（含全部子级），插在原节点之后。
 * 所有节点换新 id；复制根的标签追加 suffix（便于区分，也让预览选中能命中副本）；
 * 复制根前的注释不复制，子树内部附属行与 directives 原样保留。
 */
export function duplicateBranch(doc: MindDoc, id: string, suffix = "副本"): MindNode | null {
	if (!canDuplicateBranch(doc, id)) return null;
	const parent = findParent(doc, id);
	if (!parent) return null;
	const index = parent.children.findIndex((child) => child.id === id);
	if (index < 0) return null;
	const copy = duplicateSubtree(parent.children[index], true, suffix);
	parent.children.splice(index + 1, 0, copy);
	return copy;
}

function isDescendantOf(node: MindNode, targetId: string): boolean {
	for (const child of node.children) {
		if (child.id === targetId) return true;
		if (isDescendantOf(child, targetId)) return true;
	}
	return false;
}

/**
 * 拖拽换父级：把 `id` 变成 `targetId` 的**最后一个子级**，整棵子树跟着缩进。
 * 拒绝：移动根、目标不存在、目标是自己或自己的后代。
 */
export function canMoveNode(doc: MindDoc, id: string, targetId: string): boolean {
	if (doc.root.id === id || id === targetId) return false;
	const node = findNode(doc, id);
	const target = findNode(doc, targetId);
	if (!node || !target) return false;
	return !isDescendantOf(node, targetId);
}

export type MovePosition = "before" | "after";

/**
 * 拖到同级位置：把 `id` 放到 `targetId` 的前面或后面，成为它的同级。
 * 拒绝：移动根、目标是根（根没有同级）、目标是自己或自己的后代。
 */
export function canMoveNodeRelative(doc: MindDoc, id: string, targetId: string): boolean {
	if (doc.root.id === id || id === targetId) return false;
	if (doc.root.id === targetId) return false;
	const node = findNode(doc, id);
	const target = findNode(doc, targetId);
	if (!node || !target) return false;
	return !isDescendantOf(node, targetId);
}

export function moveNodeRelative(doc: MindDoc, id: string, targetId: string, position: MovePosition): boolean {
	if (!canMoveNodeRelative(doc, id, targetId)) return false;
	const node = findNode(doc, id) as MindNode;
	const target = findNode(doc, targetId) as MindNode;
	const targetParent = findParent(doc, targetId);
	const parent = findParent(doc, id);
	if (!targetParent || !parent) return false;

	// 已经挨着目标时视为成功但不动，避免无意义的 dirty。
	const at0 = targetParent.children.indexOf(target);
	const neighbor = targetParent.children[at0 + (position === "after" ? 1 : -1)];
	if (neighbor && neighbor.id === id && parent === targetParent) return true;

	parent.children.splice(parent.children.indexOf(node), 1);
	const at = targetParent.children.indexOf(target);
	const insertAt = position === "before" ? at : at + 1;
	if (node.indent !== target.indent) shiftSubtree(node, node.indent, target.indent);
	targetParent.children.splice(insertAt, 0, node);
	return true;
}

export function moveNode(doc: MindDoc, id: string, targetId: string): boolean {
	if (!canMoveNode(doc, id, targetId)) return false;
	const node = findNode(doc, id) as MindNode;
	const target = findNode(doc, targetId) as MindNode;

	const parent = findParent(doc, id);
	if (!parent) return false;
	const index = parent.children.findIndex((child) => child.id === id);
	if (index < 0) return false;
	parent.children.splice(index, 1);

	const from = node.indent;
	const to = target.indent + (doc.unit || "  ");
	if (from !== to) shiftSubtree(node, from, to);
	target.children.push(node);
	return true;
}

/**
 * 目标节点整棵子树在“全部展开”时的最后一个可见节点。
 * 拖到目标下沿时，落点线要画在这棵子树的末尾，而不是目标自己的下沿；
 * 折叠的子树不再向下展开，所以遇到 collapsed 节点就停在它本身。
 */
export function lastVisibleInSubtree(doc: MindDoc, id: string, collapsed: ReadonlySet<string>): string {
	let last = id;
	const walk = (node: MindNode): void => {
		if (collapsed.has(node.id)) return;
		for (const child of node.children) {
			last = child.id;
			walk(child);
		}
	};
	const start = findNode(doc, id);
	if (start) walk(start);
	return last;
}

/** 降级：成为前一个同级节点的子节点；整棵子树跟着缩进。 */export function indentNode(doc: MindDoc, id: string): boolean {
	const parent = findParent(doc, id);
	if (!parent) return false;
	const index = parent.children.findIndex((child) => child.id === id);
	if (index <= 0) return false;
	const previous = parent.children[index - 1];
	const node = parent.children.splice(index, 1)[0];
	const from = node.indent;
	const to = previous.indent + (doc.unit || "  ");
	shiftSubtree(node, from, to);
	previous.children.push(node);
	return true;
}

/** 升级：成为父节点的下一个同级；根的子节点无法再升（单根约束）。 */
export function outdentNode(doc: MindDoc, id: string): boolean {
	const parent = findParent(doc, id);
	if (!parent || parent.id === doc.root.id) return false;
	const grand = findParent(doc, parent.id);
	if (!grand) return false;
	const index = parent.children.findIndex((child) => child.id === id);
	if (index < 0) return false;
	const node = parent.children.splice(index, 1)[0];
	shiftSubtree(node, node.indent, parent.indent);
	const at = grand.children.indexOf(parent);
	grand.children.splice(at + 1, 0, node);
	return true;
}

/** 粘贴大纲时的一行；只保留映射需要的缩进宽度和内容。 */
interface PastedLine {
	kind: "node" | "comment" | "directive";
	indent: number;
	text: string;
}

export interface PasteOutlineResult {
	first: MindNode;
	count: number;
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

export function countNodes(doc: MindDoc): number {
	let total = 0;
	const walk = (node: MindNode): void => {
		total += 1;
		for (const child of node.children) walk(child);
	};
	walk(doc.root);
	return total;
}

/** 预览中定位一个节点所需的信息：Pele 的 data-id 与同名节点的第几次出现。 */
export interface PreviewTarget {
	key: string;
	occurrence: number;
	isRoot: boolean;
}

/**
 * 复制分支会保留 Mermaid prefix，原节点和副本可能同标签、同 data-id。
 * Pele 仍然按源码前序输出非根节点，因此用“data-id + 同名序号”定位，而不是按标签找第一个。
 */
function previewKey(node: MindNode): string {
	// Pele 的 data-id：有 prefix 用 prefix；没有 prefix 时用标签文本，
	// 多行 Markdown 标签的标签文本是去掉 `["`…`"]` 包装后的内容。
	return node.prefix || nodeLabelText(node);
}

export function previewTarget(doc: MindDoc, id: string): PreviewTarget | null {
	const selected = findNode(doc, id);
	if (!selected) return null;
	const key = previewKey(selected);
	if (selected.id === doc.root.id) return { key, occurrence: 0, isRoot: true };

	let occurrence = 0;
	let found: PreviewTarget | null = null;
	const walk = (node: MindNode, isRoot: boolean): void => {
		if (found) return;
		if (isRoot) {
			for (const child of node.children) walk(child, false);
			return;
		}
		if (node.id === id) {
			found = { key, occurrence, isRoot: false };
			return;
		}
		if (previewKey(node) === key) occurrence += 1;
		for (const child of node.children) walk(child, false);
	};
	walk(doc.root, true);
	return found;
}

export type SiblingDirection = -1 | 1;

/** 同级上移/下移是否可用；根节点没有同级，始终不可用。 */
export function canMoveSibling(doc: MindDoc, id: string, direction: SiblingDirection): boolean {
	if (doc.root.id === id) return false;
	const parent = findParent(doc, id);
	if (!parent) return false;
	const index = parent.children.findIndex((child) => child.id === id);
	if (index < 0) return false;
	const target = index + direction;
	return target >= 0 && target < parent.children.length;
}

/** 在同一个父级内上移或下移一位，整棵子树跟着移动。 */
export function moveSibling(doc: MindDoc, id: string, direction: SiblingDirection): boolean {
	if (!canMoveSibling(doc, id, direction)) return false;
	const parent = findParent(doc, id);
	if (!parent) return false;
	const index = parent.children.findIndex((child) => child.id === id);
	const target = parent.children[index + direction];
	if (!target) return false;
	return moveNodeRelative(doc, id, target.id, direction < 0 ? "before" : "after");
}

/** 有子级的节点 id；默认排除根节点，用于“折叠全部”保留顶层分支可见。 */
export function branchIds(doc: MindDoc, includeRoot = false): string[] {
	const out: string[] = [];
	const walk = (node: MindNode): void => {
		if (node.children.length && (includeRoot || node !== doc.root)) out.push(node.id);
		for (const child of node.children) walk(child);
	};
	walk(doc.root);
	return out;
}

/**
 * 折叠后仍然可见的选中节点：
 * 如果选中节点的祖先被折叠，返回从根往下第一个被折叠的祖先；否则原样返回。
 */
export function selectionAfterCollapse(doc: MindDoc, id: string, collapsed: ReadonlySet<string>): string {
	const path: MindNode[] = [];
	const walk = (node: MindNode): boolean => {
		path.push(node);
		if (node.id === id) return true;
		for (const child of node.children) {
			if (walk(child)) return true;
		}
		path.pop();
		return false;
	};
	if (!walk(doc.root)) return doc.root.id;
	for (let i = 0; i < path.length - 1; i += 1) {
		if (collapsed.has(path[i].id)) return path[i].id;
	}
	return id;
}

export function cloneDoc(doc: MindDoc): MindDoc {
	return JSON.parse(JSON.stringify(doc)) as MindDoc;
}
