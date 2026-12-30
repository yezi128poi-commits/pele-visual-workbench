/**
 * Flowchart document model.
 *
 * Parsing keeps a line-level map of the original source (`doc.src`). On save
 * the serializer patches only the lines whose nodes / edges / groups changed;
 * comments, ordering, unknown syntax and formatting survive untouched. Every
 * patched result is re-parsed and compared with the model; if the meaning
 * differs (e.g. a subgraph move Pele would resolve differently) we fall back
 * to a clean canonical rendering that is checked the same way.
 */

import { t } from "./i18n";
import { diagramPrologue } from "./yamlBlock";
import {
	delimsOf,
	opText,
	scanEdgeOp,
	scanNode,
	type ArrowHead,
	type EdgeOp,
	type EdgeStyle,
	type NodeRef,
	type Shape,
} from "./flow/syntax";

export type { ArrowHead, EdgeStyle, Shape } from "./flow/syntax";

export interface NodeStyle {
	fill?: string;
	stroke?: string;
	color?: string;
	strokeWidth?: number;
	dashed?: boolean;
	/** Properties we do not edit (`font-size:20px`…), kept verbatim. */
	extra?: string[];
}

export interface GraphNode {
	id: string;
	label: string;
	shape: Shape;
	style?: NodeStyle;
	classes?: string[];
	/** Label is a Mermaid markdown string (wrapped in backticks). */
	markdown?: boolean;
	/** False when the source wrote the label without quotes (`A[开始]`), so edits keep that style. */
	quoted?: boolean;
}

export interface GraphEdge {
	/** Stable identity inside one editing session (duplicate A→B edges are allowed). */
	key: number;
	from: string;
	to: string;
	label?: string;
	style: EdgeStyle;
	arrow: boolean;
	bidirectional?: boolean;
	/** Non-arrow heads (`--x`, `--o`). */
	head?: ArrowHead;
	invisible?: boolean;
	/** Extra link length (`--->`). */
	extra?: number;
	/** Mermaid edge id (`A e1@--> B`), preserved on rewrite. */
	eid?: string;
	/** Colour written by Pele-managed `linkStyle` lines (`%% pele:color` marker). */
	color?: string;
	/** Colour inherited from a hand-written `linkStyle` line; not edited in place. */
	sourceColor?: string;
	/** Rest of the hand-written `linkStyle` declaration, kept when adding a managed colour. */
	sourceStyle?: string;
}

export interface GraphGroup {
	id: string;
	title: string;
	/** Direct member node ids (Pele: the first subgraph that closes over a node owns it). */
	members: string[];
	/** Enclosing subgraph id for nested groups. */
	parent?: string;
	/** `direction LR` inside the subgraph. */
	direction?: string;
}

/** One physical source line and what it contributed. JSON-safe (history snapshots). */
export interface SrcLine {
	text: string;
	/** Physical line index in the original source (`;`-split statements share a row). */
	row: number;
	indent: string;
	kind: "keep" | "header" | "stmt" | "subgraph" | "end" | "dir" | "class" | "style" | "linkStyle";
	/** Innermost open subgraph when the line was read. */
	group?: string;
	/** subgraph / end / dir lines: the group they belong to. */
	gid?: string;
	/** stmt: node refs and edge keys found on the line. */
	/** Offsets are relative to the statement text, which starts right after `indent`. */
	refs?: Array<{ id: string; def: boolean; classes: string[]; start: number; end: number }>;
	edges?: number[];
	/** class line: ids and class names. */
	ids?: string[];
	names?: string[];
	/** linkStyle: original edge indices (null = `default`) and the style text. */
	linkIdx?: number[] | null;
	linkRest?: string;
	/** Preceded by `%% pele:color`; regenerated from `GraphEdge.color` on save. */
	managedColor?: boolean;
	/** style line: the property text after the ids. */
	rest?: string;
	/** header: text after the direction (`; A-->B` style one-liners are split into stmt lines). */
	headerKeyword?: string;
}

export interface SourceMap {
	/** The exact text that was parsed; returned untouched when nothing changed. */
	text: string;
	lines: SrcLine[];
	/** Semantic snapshot taken at parse time; changed entities are re-emitted. */
	orig: Snapshot;
	/** Original edge order (keys) for `linkStyle` index remapping. */
	edgeOrder: number[];
}

/** Semantic fingerprint used to find what changed since parsing. */
export interface Snapshot {
	direction: string;
	nodes: Record<string, string>;
	edges: Record<string, string>;
	groups: Record<string, string>;
	styles: Record<string, string>;
	classes: Record<string, string[]>;
	/** node id → owning group id */
	member: Record<string, string>;
}

export interface GraphDoc {
	direction: string;
	nodes: GraphNode[];
	groups: GraphGroup[];
	edges: GraphEdge[];
	/** Lines kept verbatim (`classDef`, `click`, `%%` …); informational. */
	raw: string[];
	/** Lines the parser did not understand — shown as a warning, still preserved. */
	unknown: string[];
	/** Original source layout; absent for documents built from scratch. */
	src?: SourceMap;
	nextKey: number;
}

/* ------------------------------ shape catalog ------------------------------ */

export const SHAPES: Array<{ shape: Shape; label: string; open: string; close: string }> = (
	[
		["rect", () => t("矩形")],
		["round", () => t("圆角")],
		["stadium", () => t("胶囊")],
		["subroutine", () => t("子程序")],
		["cylinder", () => t("数据库")],
		["circle", () => t("圆形")],
		["doublecircle", () => t("双圆")],
		["asymmetric", () => t("旗帜")],
		["diamond", () => t("菱形")],
		["hexagon", () => t("六边形")],
		["parallelogram", () => t("平行四边形")],
		["parallelogram-alt", () => t("反平行四边形")],
		["trapezoid", () => t("梯形")],
		["trapezoid-alt", () => t("反梯形")],
	] as Array<[Shape, () => string]>
).map(([shape, label]) => ({ ...delimsOf(shape), shape, get label() { return label(); } }));

export function shapeDelims(shape: Shape): { open: string; close: string } {
	const d = delimsOf(shape);
	return { open: d.open, close: d.close };
}

/* --------------------------------- helpers -------------------------------- */

const NL = String.fromCharCode(10);
const HEADER_RE = /^(flowchart-elk|flowchart|graph)(?:[ \t]+([A-Za-z]{2}))?[ \t]*;?[ \t]*(.*)$/i;
const KEEP_KEYWORDS = /^(classDef|click|accTitle|accDescr|title)\b/;

export const DIRECTIONS = ["TB", "LR", "BT", "RL"] as const;
export type Direction = (typeof DIRECTIONS)[number];

export function normalizeDirection(value: string): string {
	const up = (value || "").toUpperCase();
	if (up === "TD") return "TB";
	return up === "TB" || up === "LR" || up === "BT" || up === "RL" ? up : "TB";
}

export function isFlowchartSource(source: string): boolean {
	const lines = source.split(NL);
	return /^(flowchart|graph)\b/i.test(lines[diagramPrologue(lines).header]?.trim() ?? "");
}

function emptyDoc(): GraphDoc {
	return { direction: "TB", nodes: [], groups: [], edges: [], raw: [], unknown: [], nextKey: 1 };
}

/** Split on `;` outside double quotes. */
function splitStatements(text: string): string[] {
	const parts: string[] = [];
	let quoted = false;
	let start = 0;
	for (let i = 0; i < text.length; i++) {
		const ch = text[i];
		if (ch === '"') quoted = !quoted;
		else if (ch === ";" && !quoted) {
			parts.push(text.slice(start, i));
			start = i + 1;
		}
	}
	parts.push(text.slice(start));
	return parts.map((p) => p.trim()).filter(Boolean);
}

function parseStyleProps(text: string): NodeStyle {
	const style: NodeStyle = {};
	const extra: string[] = [];
	for (const pair of text.split(",").map((s) => s.trim()).filter(Boolean)) {
		const colon = pair.indexOf(":");
		const key = colon === -1 ? pair : pair.slice(0, colon).trim();
		const value = colon === -1 ? "" : pair.slice(colon + 1).trim();
		if (key === "fill" && value) style.fill = value;
		else if (key === "stroke" && value) style.stroke = value;
		else if (key === "color" && value) style.color = value;
		else if (key === "stroke-width" && value) style.strokeWidth = parseFloat(value);
		else if (key === "stroke-dasharray") style.dashed = true;
		else extra.push(pair);
	}
	if (extra.length) style.extra = extra;
	return style;
}

function mergeStyle(a: NodeStyle | undefined, b: NodeStyle): NodeStyle {
	const extra = [...(a?.extra ?? []), ...(b.extra ?? [])];
	const merged: NodeStyle = { ...a, ...b };
	if (extra.length) merged.extra = extra;
	else delete merged.extra;
	return merged;
}

export function styleToMermaid(style: NodeStyle | undefined): string {
	if (!style) return "";
	const parts: string[] = [];
	if (style.fill) parts.push(`fill:${style.fill}`);
	if (style.stroke) parts.push(`stroke:${style.stroke}`);
	if (style.color) parts.push(`color:${style.color}`);
	if (style.strokeWidth) parts.push(`stroke-width:${style.strokeWidth}px`);
	if (style.dashed) parts.push("stroke-dasharray:4 3");
	for (const extra of style.extra ?? []) parts.push(extra);
	return parts.join(",");
}

/** `subgraph id["title"]`, `subgraph id [title]`, `subgraph "title"`, `subgraph title`. */
function parseSubgraphSpec(spec: string, fallbackIndex: number): { id: string; title: string } {
	const text = spec.trim();
	const bracket = /^([^\s\["]+)\s*\[\s*"?([^"\]]*)"?\s*\]$/.exec(text);
	if (bracket) return { id: bracket[1], title: bracket[2].trim() || bracket[1] };
	const quoted = /^"([^"]*)"$/.exec(text);
	if (quoted) {
		const title = quoted[1];
		return { id: /\s/.test(title) || !title ? `subGraph${fallbackIndex}` : title, title };
	}
	return { id: text || `subGraph${fallbackIndex}`, title: text };
}

/* --------------------------------- parsing -------------------------------- */

interface ParsedStmt {
	segments: NodeRef[][];
	ops: EdgeOp[];
}

function parseStatement(text: string): ParsedStmt | null {
	const segments: NodeRef[][] = [];
	const ops: EdgeOp[] = [];
	let pos = 0;
	for (;;) {
		const group: NodeRef[] = [];
		let node = scanNode(text, pos);
		if (!node) return null;
		group.push(node);
		pos = node.end;
		for (;;) {
			const amp = /^\s*&\s*/.exec(text.slice(pos));
			if (!amp) break;
			node = scanNode(text, pos + amp[0].length);
			if (!node) return null;
			group.push(node);
			pos = node.end;
		}
		segments.push(group);
		const rest = text.slice(pos).trim();
		if (!rest) break;
		const eid = /^\s+([A-Za-z_][\w-]*)@/.exec(text.slice(pos));
		const op = scanEdgeOp(text, eid ? pos + eid[0].length : pos);
		if (!op) return null;
		ops.push(eid ? { ...op.op, eid: eid[1] } : op.op);
		pos = op.end;
	}
	return segments.length === ops.length + 1 ? { segments, ops } : null;
}

/** `&quot;` / `#quot;` → `"` so the inspector shows what the reader sees. */
function decodeLabel(label: string): string {
	return label.replace(/&quot;|#quot;/g, '"');
}

/** Effective stroke: editor override first, then a hand-written linkStyle colour. */
export function effectiveEdgeColor(e: GraphEdge): string | undefined {
	return e.color ?? e.sourceColor;
}

/** `stroke:#f00` / `stroke:rgb(…, …)` inside a linkStyle property list. */
const LINK_STROKE_RE = /(?:^|,)\s*stroke\s*:\s*((?:rgba?|hsla?)\([^)]*\)|var\([^)]*\)|#[0-9a-fA-F]{3,8}|[A-Za-z]+)/i;

function linkStroke(rest: string): string | undefined {
	return LINK_STROKE_RE.exec(rest)?.[1];
}

const STROKE_PROP_RE = /\bstroke\s*:\s*(?:rgba?\([^)]*\)|hsla?\([^)]*\)|var\([^)]*\)|#[0-9a-fA-F]{3,8}|[A-Za-z]+)/i;

/** Replace only the stroke of a hand-written linkStyle declaration, keeping width / dash / fill. */
function withStroke(rest: string, color: string): string {
	const merged = rest.replace(STROKE_PROP_RE, `stroke:${color}`);
	if (merged !== rest) return merged;
	return `stroke:${color}${rest.trim() ? "," + rest : ""}`;
}

function edgeFromOp(key: number, from: string, to: string, op: EdgeOp): GraphEdge {
	const edge: GraphEdge = {
		key,
		from,
		to,
		style: op.style,
		arrow: op.head === "arrow",
	};
	if (op.label) edge.label = decodeLabel(op.label);
	if (op.bidirectional) edge.bidirectional = true;
	if (op.head === "cross" || op.head === "circle") edge.head = op.head;
	if (op.invisible) edge.invisible = true;
	if (op.extra) edge.extra = op.extra;
	if (op.eid) edge.eid = op.eid;
	return edge;
}

export function parseFlowchart(source: string): GraphDoc {
	const doc = emptyDoc();
	const lines: SrcLine[] = [];
	const rows = source.split(NL);
	const { frontmatter, header: headerRow } = diagramPrologue(rows);
	let row = 0;
	const emit = (line: Omit<SrcLine, "row">): void => {
		lines.push({ ...line, row } as SrcLine);
	};
	const nodeById = new Map<string, GraphNode>();
	const owned = new Set<string>();
	const stack: Array<{ group: GraphGroup; mentions: string[] }> = [];
	let subgraphCount = 0;
	let inFrontmatter = false;
	let inAccDescrBlock = false;
	let sawHeader = false;
	const pendingStyles: Array<{ ids: string[]; props: NodeStyle }> = [];
	const pendingClasses: Array<{ ids: string[]; names: string[] }> = [];
	const pendingLinks: Array<{ idx: number[] | null; rest: string; managed: boolean }> = [];
	let colorMark = false;

	const touch = (id: string): GraphNode => {
		let node = nodeById.get(id);
		if (!node) {
			node = { id, label: id, shape: "rect" };
			nodeById.set(id, node);
			doc.nodes.push(node);
		}
		for (const frame of stack) frame.mentions.push(id);
		return node;
	};

	const readStatement = (text: string, parsed = parseStatement(text)): SrcLine | null => {
		if (!parsed) return null;
		const line: SrcLine = { text, row: 0, indent: "", kind: "stmt", refs: [], edges: [] };
		for (const group of parsed.segments) {
			for (const ref of group) {
				const node = touch(ref.id);
				if (ref.label !== undefined && ref.shape) {
					const raw = ref.label.trim();
					node.markdown = raw.length > 2 && raw.startsWith("`") && raw.endsWith("`");
					node.quoted = ref.quoted ?? true;
					node.label = decodeLabel(node.markdown ? raw.slice(1, -1) : ref.label);
					node.shape = ref.shape;
				}
				if (ref.classes.length) node.classes = [...new Set([...(node.classes ?? []), ...ref.classes])];
				line.refs!.push({ id: ref.id, def: ref.label !== undefined, classes: ref.classes, start: ref.start, end: ref.end });
			}
		}
		for (let i = 0; i < parsed.ops.length; i++) {
			for (const from of parsed.segments[i]) {
				for (const to of parsed.segments[i + 1]) {
					const edge = edgeFromOp(doc.nextKey++, from.id, to.id, parsed.ops[i]);
					doc.edges.push(edge);
					line.edges!.push(edge.key);
				}
			}
		}
		return line;
	};

	const keep = (raw: string, indent: string, unknown: boolean): void => {
		emit({ text: raw, indent, kind: "keep", group: stack[stack.length - 1]?.group.id });
		if (!raw.trim() || raw.trim().startsWith("%%")) return;
		doc.raw.push(raw.trim());
		if (unknown) doc.unknown.push(raw.trim());
	};

	for (const [index, rawLine] of rows.entries()) {
		row = index;
		const line = rawLine.replace(/\r$/, "");
		const trimmed = line.trim();
		const indent = /^[ \t]*/.exec(line)?.[0] ?? "";
		if (frontmatter && index < headerRow) {
			emit({ text: line, indent, kind: "keep" });
			continue;
		}
		const group = stack[stack.length - 1]?.group.id;
		const marked = colorMark;
		colorMark = false;

		// A marker emitted by the editor keeps its generated linkStyle editable after reload.
		if (trimmed === "%% pele:color") {
			colorMark = true;
			continue;
		}

		if (!sawHeader) {
			if (trimmed === "---") inFrontmatter = !inFrontmatter;
			const header = !inFrontmatter && trimmed !== "---" ? HEADER_RE.exec(trimmed) : null;
			if (!header) {
				emit({ text: line, indent, kind: "keep" });
				continue;
			}
			sawHeader = true;
			doc.direction = normalizeDirection(header[2] ?? "TB");
			const rest = header[3]?.trim();
			const headerText = rest && header[2] ? `${indent}${header[1]} ${header[2]}` : line;
			emit({ text: headerText, indent, kind: "header", headerKeyword: header[1] });
			// One-liners such as `graph TD; A-->B; B-->C` keep working: each statement
			// becomes its own logical line, emitted after the header.
			if (rest) {
				if (!header[2]) {
					keep(line, indent, true);
					continue;
				}
				for (const part of splitStatements(rest)) {
					const stmt = readStatement(part);
					if (stmt) emit({ ...stmt, text: "    " + part, indent: "    ", group });
					else keep("    " + part, "    ", true);
				}
			}
			continue;
		}

		if (!trimmed || trimmed.startsWith("%%")) {
			emit({ text: line, indent, kind: "keep", group });
			continue;
		}

		if (inAccDescrBlock) {
			keep(line, indent, false);
			if (trimmed === "}") inAccDescrBlock = false;
			continue;
		}
		if (/^accDescr\s*\{\s*$/i.test(trimmed)) {
			inAccDescrBlock = true;
			keep(line, indent, false);
			continue;
		}

		const sub = /^subgraph\b\s*(.*)$/i.exec(trimmed);
		if (sub) {
			const spec = parseSubgraphSpec(sub[1], subgraphCount++);
			const grp: GraphGroup = { id: spec.id, title: spec.title, members: [] };
			if (group) grp.parent = group;
			doc.groups.push(grp);
			// A subgraph id is itself a node reference for its parent.
			for (const frame of stack) frame.mentions.push(spec.id);
			stack.push({ group: grp, mentions: [] });
			emit({ text: line, indent, kind: "subgraph", group, gid: grp.id });
			continue;
		}

		if (/^end\s*;?$/i.test(trimmed) && stack.length) {
			const frame = stack.pop()!;
			const groupIds = new Set(doc.groups.map((g) => g.id));
			for (const id of frame.mentions) {
				if (owned.has(id) || id === frame.group.id || groupIds.has(id)) continue;
				owned.add(id);
				frame.group.members.push(id);
			}
			emit({ text: line, indent, kind: "end", group: frame.group.parent, gid: frame.group.id });
			continue;
		}

		const dir = /^direction\s+(\w+)\s*;?$/i.exec(trimmed);
		if (dir) {
			const owner = stack[stack.length - 1]?.group;
			if (owner) owner.direction = normalizeDirection(dir[1]);
			else doc.direction = normalizeDirection(dir[1]);
			emit({ text: line, indent, kind: "dir", group, gid: owner?.id });
			continue;
		}

		const cls = /^class\s+(\S+(?:\s*,\s*\S+)*)\s+([\w,-]+)\s*;?$/i.exec(trimmed);
		if (cls) {
			const ids = cls[1].split(",").map((s) => s.trim()).filter(Boolean);
			const names = cls[2].split(",").filter(Boolean);
			pendingClasses.push({ ids, names });
			emit({ text: line, indent, kind: "class", group, ids, names });
			continue;
		}

		const style = /^style\s+(\S+)\s+(.+?)\s*;?$/i.exec(trimmed);
		if (style) {
			const ids = style[1].split(",").map((s) => s.trim()).filter(Boolean);
			// Applied after the whole block is read: Pele styles nodes regardless of order.
			pendingStyles.push({ ids, props: parseStyleProps(style[2]) });
			emit({ text: line, indent, kind: "style", group, ids, rest: style[2] });
			continue;
		}

		const link = /^linkStyle\s+(default|\d+(?:\s*,\s*\d+)*)\s+(.+)$/i.exec(trimmed);
		if (link) {
			const linkIdx = link[1] === "default" ? null : link[1].split(",").map((s) => Number(s.trim()));
			emit({ text: line, indent, kind: "linkStyle", group, linkIdx, linkRest: link[2], managedColor: marked });
			pendingLinks.push({ idx: linkIdx, rest: link[2], managed: marked });
			if (!marked) doc.raw.push(trimmed);
			continue;
		}

		if (KEEP_KEYWORDS.test(trimmed)) {
			keep(line, indent, false);
			continue;
		}

		const parts = splitStatements(trimmed);
		const pre = parts.map((part) => parseStatement(part));
		if (pre.length && pre.every(Boolean)) {
			const stmts = parts.map((part, i) => readStatement(part, pre[i])!);
			if (stmts.length === 1) {
				emit({ ...stmts[0], text: line, indent, group });
			} else {
				for (const stmt of stmts) emit({ ...stmt, text: indent + stmt.text, indent, group });
			}
			continue;
		}
		keep(line, indent, true);
	}

	// Unclosed subgraphs: still resolve membership so the model is usable.
	while (stack.length) {
		const frame = stack.pop()!;
		for (const id of frame.mentions) {
			if (owned.has(id) || id === frame.group.id) continue;
			owned.add(id);
			frame.group.members.push(id);
		}
	}
	for (const { ids, props } of pendingStyles) {
		for (const id of ids) {
			const node = nodeById.get(id) ?? touch(id);
			node.style = mergeStyle(node.style, props);
		}
	}
	for (const { ids, names } of pendingClasses) {
		for (const id of ids) {
			const node = nodeById.get(id);
			if (node) node.classes = [...new Set([...(node.classes ?? []), ...names])];
		}
	}
	// linkStyle indices refer to source edge order, which is `doc.edges` here.
	// Pele replaces the whole style of a later linkStyle for the same edge, so the
	// last hand-written line owns sourceStyle/sourceColor. A managed colour is our
	// own override and only survives if no later hand-written line replaces it.
	for (const pending of pendingLinks) {
		const color = linkStroke(pending.rest);
		const targets = pending.idx === null ? doc.edges : pending.idx.map((i) => doc.edges[i]).filter(Boolean);
		for (const e of targets) {
			if (pending.managed) {
				if (color) e.color = color;
			} else {
				e.sourceStyle = pending.rest;
				e.sourceColor = color;
				delete e.color;
			}
		}
	}

	// Subgraph ids that only appear as group names are not nodes.
	const groupIds = new Set(doc.groups.map((g) => g.id));
	doc.nodes = doc.nodes.filter((n) => !groupIds.has(n.id) || n.label !== n.id);

	doc.src = { text: source, lines, orig: snapshot(doc), edgeOrder: doc.edges.map((e) => e.key) };
	return doc;
}

/* ------------------------------- fingerprints ------------------------------ */

export function escapeLabel(label: string): string {
	return label.replace(/"/g, "&quot;");
}

function edgeOp(e: GraphEdge): string {
	return opText({
		style: e.style,
		head: e.arrow ? "arrow" : e.head ?? "none",
		bidirectional: Boolean(e.bidirectional),
		invisible: Boolean(e.invisible),
		extra: e.extra ?? 0,
	});
}

function edgeLabelText(label: string | undefined): string {
	if (!label) return "";
	return /[|"]/.test(label) ? `|"${escapeLabel(label)}"|` : `|${label}|`;
}

/** Semantic identity of an edge (no key). */
function edgeSig(e: GraphEdge): string {
	return `${e.from}\u0000${edgeOp(e)}\u0000${e.label ?? ""}\u0000${e.to}\u0000${e.color ?? ""}\u0000${e.sourceColor ?? ""}\u0000${e.sourceStyle ?? ""}`;
}

function groupOf(doc: GraphDoc): Map<string, string> {
	const map = new Map<string, string>();
	for (const g of doc.groups) for (const m of g.members) if (!map.has(m)) map.set(m, g.id);
	return map;
}

export function snapshot(doc: GraphDoc): Snapshot {
	const snap: Snapshot = { direction: doc.direction, nodes: {}, edges: {}, groups: {}, styles: {}, classes: {}, member: {} };
	for (const n of doc.nodes) {
		snap.nodes[n.id] = `${n.shape}\u0000${n.label}`;
		const style = styleToMermaid(n.style);
		if (style) snap.styles[n.id] = style;
		if (n.classes?.length) snap.classes[n.id] = [...n.classes];
	}
	for (const e of doc.edges) snap.edges[String(e.key)] = edgeSig(e);
	for (const g of doc.groups) snap.groups[g.id] = `${g.title}\u0000${g.parent ?? ""}\u0000${g.direction ?? ""}`;
	const groupIds = new Set(doc.groups.map((group) => group.id));
	for (const [id, gid] of groupOf(doc)) {
		if (!groupIds.has(id)) snap.member[id] = gid;
	}
	return snap;
}

function sameRecord(a: Record<string, string>, b: Record<string, string>): boolean {
	const ka = Object.keys(a);
	if (ka.length !== Object.keys(b).length) return false;
	return ka.every((k) => a[k] === b[k]);
}

/** Does `text` mean the same diagram as `doc`, with edges in `order`? */
function sameMeaning(text: string, doc: GraphDoc, order: number[]): boolean {
	const back = parseFlowchart(text);
	const a = snapshot(back);
	const b = snapshot(doc);
	if (a.direction !== b.direction) return false;
	if (!sameRecord(a.nodes, b.nodes) || !sameRecord(a.groups, b.groups) || !sameRecord(a.styles, b.styles)) return false;
	if (!sameRecord(a.member, b.member)) return false;
	const classes = (s: Snapshot): Record<string, string> =>
		Object.fromEntries(Object.entries(s.classes).map(([k, v]) => [k, [...v].sort().join(",")]));
	if (!sameRecord(classes(a), classes(b))) return false;
	const byKey = new Map(doc.edges.map((e) => [e.key, e]));
	const want = order.map((k) => edgeSig(byKey.get(k)!));
	const got = back.edges.map(edgeSig);
	return want.length === got.length && want.every((s, i) => s === got[i]);
}

/* ------------------------------- output lines ------------------------------ */

interface OutLine {
	text: string | null;
	/** Original physical row, for preserving delimiters and line endings. */
	row?: number;
	/** Subgraph the line sits in (patch mode bookkeeping). */
	group?: string;
	/** Evaluated after the edge order is known (`linkStyle` remapping). */
	lazy?: (order: number[]) => string | null;
	defs?: string[];
	mentions?: string[];
	edges?: number[];
}

export interface SerializeResult {
	source: string;
	/** `node:<id>` / `edge:<key>` → character range in `source`. */
	anchors: Record<string, { start: number; end: number }>;
	/** Edge keys in the order Pele will number them. */
	edgeOrder: number[];
}

function finalize(lines: OutLine[], doc?: GraphDoc): SerializeResult {
	const originalRows = doc?.src?.text.split(NL) ?? [];
	const { frontmatter, header } = diagramPrologue(originalRows);
	const eol = originalRows[frontmatter ? header : 0]?.endsWith("\r") ? "\r\n" : NL;
	const edgeOrder: number[] = [];
	for (const l of lines) if (l.edges) edgeOrder.push(...l.edges);
	// Managed colours are appended last so they override hand-written linkStyle lines.
	// The marker lets a later session keep editing / clearing this colour.
	if (doc) {
		for (const e of doc.edges) {
			if (!e.color) continue;
			lines.push({
				text: null,
				lazy: (order) => {
					const idx = order.indexOf(e.key);
					if (idx < 0) return null;
					const style = withStroke(e.sourceStyle ?? "", e.color!);
					return `    %% pele:color${eol}    linkStyle ${idx} ${style}`;
				},
			});
		}
	}
	const texts: Array<{ text: string; line: OutLine }> = [];
	for (const l of lines) {
		const text = l.lazy ? l.lazy(edgeOrder) : l.text;
		if (text !== null) texts.push({ text, line: l });
	}
	const anchors: SerializeResult["anchors"] = {};
	const mentionAnchors: SerializeResult["anchors"] = {};
	const source: string[] = [];
	let offset = 0;
	for (const [index, { text, line }] of texts.entries()) {
		const range = { start: offset, end: offset + text.length };
		for (const id of line.defs ?? []) anchors[`node:${id}`] ??= range;
		for (const id of line.mentions ?? []) mentionAnchors[`node:${id}`] ??= range;
		for (const key of line.edges ?? []) anchors[`edge:${key}`] ??= range;
		const originalRow = line.row === undefined ? undefined : originalRows[line.row];
		const separator = originalRow !== undefined && line.row !== originalRows.length - 1
			? (originalRow.endsWith("\r") ? "\r\n" : NL)
			: eol;
		source.push(text);
		if (index < texts.length - 1) source.push(separator);
		offset += text.length + separator.length;
	}
	for (const [k, v] of Object.entries(mentionAnchors)) anchors[k] ??= v;
	return { source: source.join(""), anchors, edgeOrder };
}

function remapLinkIdx(idx: number[] | null, origOrder: number[], order: number[]): number[] | null | "default" {
	if (idx === null) return "default";
	const pos = new Map(order.map((k, i) => [k, i]));
	const next = idx.map((i) => origOrder[i]).filter((k) => k !== undefined && pos.has(k)).map((k) => pos.get(k)!);
	return next.length ? next : null;
}

/** Unquoted labels cannot contain brackets, quotes or a pipe, and cannot be padded. */
function canStayUnquoted(label: string): boolean {
	return label.length > 0 && label === label.trim() && !/["[\]{}()|`]/.test(label);
}

function nodeDef(n: GraphNode): string {
	const d = delimsOf(n.shape);
	if (n.quoted === false && canStayUnquoted(n.label)) return `${n.id}${d.open}${n.label}${d.close}`;
	const body = n.markdown ? "`" + escapeLabel(n.label) + "`" : escapeLabel(n.label);
	return `${n.id}${d.open}"${body}"${d.close}`;
}

function subgraphLine(g: GraphGroup): string {
	return g.title && g.title !== g.id ? `subgraph ${g.id}["${escapeLabel(g.title)}"]` : `subgraph ${g.id}`;
}

function edgeLine(e: GraphEdge, from: string, to: string): string {
	const id = e.eid ? e.eid + "@" : "";
	return `${from} ${id}${edgeOp(e)}${edgeLabelText(e.label)} ${to}`;
}

/* ------------------------------ canonical form ----------------------------- */

/** Regenerate the whole block from the model (used for new docs and as fallback). */
function canonicalLines(doc: GraphDoc): OutLine[] {
	const out: OutLine[] = [];
	const src = doc.src;
	const pre = src ? src.lines.slice(0, Math.max(0, src.lines.findIndex((l) => l.kind === "header"))) : [];
	for (const l of pre) out.push({ text: l.text });
	const keyword = src?.lines.find((l) => l.kind === "header")?.headerKeyword ?? "flowchart";
	out.push({ text: `${keyword} ${doc.direction || "TB"}` });

	// Verbatim lines that are not tied to a subgraph keep their relative order up front.
	const keeps = src ? src.lines.filter((l) => l.kind === "keep" && src.lines.indexOf(l) > pre.length && l.text.trim()) : [];
	for (const l of keeps.filter((l) => /^\s*%%/.test(l.text))) out.push({ text: "    " + l.text.trim() });

	const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
	const groupIds = new Set(doc.groups.map((g) => g.id));
	const owner = groupOf(doc);
	const emitted = new Set<string>();
	const emitGroup = (g: GraphGroup, depth: number): void => {
		const pad = "    ".repeat(depth);
		out.push({ text: pad + subgraphLine(g) });
		if (g.direction) out.push({ text: `${pad}    direction ${g.direction}` });
		for (const child of doc.groups.filter((c) => c.parent === g.id)) emitGroup(child, depth + 1);
		for (const id of g.members) {
			if (owner.get(id) !== g.id || emitted.has(id)) continue;
			const n = nodes.get(id);
			if (n) {
				emitted.add(id);
				out.push({ text: `${pad}    ${nodeDef(n)}`, defs: [id] });
			} else if (!groupIds.has(id)) {
				out.push({ text: `${pad}    ${id}`, mentions: [id] });
			}
		}
		out.push({ text: pad + "end" });
	};
	for (const g of doc.groups.filter((g) => !g.parent || !groupIds.has(g.parent))) emitGroup(g, 1);

	for (const n of doc.nodes) {
		if (emitted.has(n.id)) continue;
		out.push({ text: `    ${nodeDef(n)}`, defs: [n.id] });
	}
	for (const e of doc.edges) out.push({ text: `    ${edgeLine(e, e.from, e.to)}`, edges: [e.key], mentions: [e.from, e.to] });

	const byClasses = new Map<string, string[]>();
	for (const n of doc.nodes) {
		if (!n.classes?.length) continue;
		const key = n.classes.join(",");
		byClasses.set(key, [...(byClasses.get(key) ?? []), n.id]);
	}
	for (const [key, ids] of byClasses) out.push({ text: `    class ${ids.join(",")} ${key}`, mentions: ids });
	for (const n of doc.nodes) {
		const style = styleToMermaid(n.style);
		if (style) out.push({ text: `    style ${n.id} ${style}`, mentions: [n.id] });
	}

	for (const l of keeps.filter((l) => !/^\s*%%/.test(l.text))) out.push({ text: "    " + l.text.trim() });
	if (src) {
		for (const l of src.lines.filter((l) => l.kind === "linkStyle" && !l.managedColor)) {
			out.push({
				text: null,
				lazy: (order) => {
					const idx = remapLinkIdx(l.linkIdx ?? null, src.edgeOrder, order);
					if (idx === null) return null;
					return `    linkStyle ${idx === "default" ? "default" : idx.join(",")} ${l.linkRest}`;
				},
			});
		}
	}
	return out;
}

/* ------------------------------ patch in place ----------------------------- */

export class SubgraphSourceError extends Error {
	constructor(readonly line: number) {
		super(`Cannot preserve subgraph source at line ${line}`);
	}
}

/** Relocate whole source statements before the anchored emitter updates membership. */
function relocateSubgraphLines(doc: GraphDoc, src: SourceMap, now: Snapshot): SrcLine[] {
	const lines = [...src.lines];
	const original = src.text.split(NL);
	const scopes = new Map(doc.groups.map((group) => [group.id, group.parent]));
	const indentFor = (id: string | undefined): string => {
		if (!id) return "    ";
		const opener = lines.find((line) => line.kind === "subgraph" && line.gid === id);
		const content = lines.find((line) => line.group === id && line.text.trim());
		return content?.indent ?? `${opener?.indent ?? "    "}    `;
	};
	const move = (start: number, last: number, from: string | undefined, target: string | undefined): void => {
		const row = lines[start].row;
		let targetIndex = target ? lines.findIndex((line) => line.kind === "end" && line.gid === target) : lines.length;
		if (!target) {
			while (targetIndex > 0) {
				const line = lines[targetIndex - 1];
				if (!line.group && (line.kind === "header" || line.kind === "stmt" || line.kind === "end")) break;
				targetIndex -= 1;
			}
		}
		if (targetIndex < 0 || targetIndex > start && targetIndex <= last ||
			lines[start - 1]?.row === row || lines[last + 1]?.row === lines[last].row) {
			throw new SubgraphSourceError(row + 1);
		}
		const indent = lines[start].indent;
		const targetIndent = indentFor(target);
		while (start > 0) {
			const prev = lines[start - 1];
			if (prev.group !== from || prev.indent !== indent || !prev.text.trimStart().startsWith("%%") || prev.text.trim() === "%% pele:color") break;
			start -= 1;
		}
		const moved = lines.splice(start, last - start + 1).map((line) => {
			const nextIndent = line.indent.startsWith(indent) ? targetIndent + line.indent.slice(indent.length) : line.indent;
			return {
				...line,
				group: line.group === from ? target : line.group,
				indent: line.text.trim() ? nextIndent : line.indent,
				text: line.text.trim() ? nextIndent + line.text.slice(line.indent.length) : line.text,
			};
		});
		if (targetIndex > last) targetIndex -= moved.length;
		lines.splice(targetIndex, 0, ...moved);
	};

	for (const group of doc.groups) {
		const previous = src.orig.groups[group.id];
		if (!previous || previous.split("\u0000")[1] === (group.parent ?? "")) continue;
		const start = lines.findIndex((line) => line.kind === "subgraph" && line.gid === group.id);
		const end = lines.findIndex((line) => line.kind === "end" && line.gid === group.id);
		if (start < 0 || end < start || lines.slice(start, end + 1).some((line) => doc.unknown.includes(line.text.trim()))) {
			throw new SubgraphSourceError((lines[start]?.row ?? 0) + 1);
		}
		move(start, end, lines[start].group, group.parent);
	}

	const ancestry = (id: string | undefined): Array<string | undefined> => {
		const path: Array<string | undefined> = [];
		while (id && !path.includes(id)) {
			path.push(id);
			id = scopes.get(id);
		}
		path.push(undefined);
		return path;
	};
	for (const line of [...lines]) {
		const refs = line.refs?.filter((ref) => !scopes.has(ref.id));
		if (!refs?.some(({ id }) => src.orig.member[id] !== now.member[id])) continue;
		const parents = refs.map(({ id }) => ancestry(now.member[id]));
		const scope = ancestry(line.group);
		const common = parents[0].find((id) => parents.every((path) => path.includes(id)));
		const standalone = refs.length === 1 && !line.edges?.length;
		let destination = standalone ? now.member[refs[0].id] : undefined;
		if (!standalone || (destination && !src.orig.groups[destination])) {
			if (parents.every((path) => path.includes(line.group))) continue;
			destination = scope.find((id) => parents.every((path) => path.includes(id))) ?? common;
		}
		if (destination === line.group) continue;
		const index = lines.indexOf(line);
		if (line.text !== original[line.row].replace(/\r$/, "")) throw new SubgraphSourceError(line.row + 1);
		move(index, index, line.group, destination);
	}
	return lines;
}

/** Re-emit the original lines, rewriting only what changed. */
function patchLines(doc: GraphDoc, src: SourceMap): OutLine[] {
	const now = snapshot(doc);
	const orig = src.orig;
	const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
	const edges = new Map(doc.edges.map((e) => [e.key, e]));
	const groups = new Map(doc.groups.map((g) => [g.id, g]));
	const defChanged = (id: string): boolean => nodes.has(id) && now.nodes[id] !== orig.nodes[id];
	const classChanged = (id: string): boolean =>
		(now.classes[id] ?? []).join(",") !== (orig.classes[id] ?? []).join(",");
	const styleChanged = (id: string): boolean => (now.styles[id] ?? "") !== (orig.styles[id] ?? "");
	const edgeChanged = (key: number): boolean => !edges.has(key) || now.edges[String(key)] !== orig.edges[String(key)];

	const lines = relocateSubgraphLines(doc, src, now);

	const defined = new Set<string>();
	const out: OutLine[] = [];
	const groupEndSlot = new Map<string, number>();
	const firstHeader = lines.findIndex((l) => l.kind === "header");
	// Brand-new top-level content goes after the last top-level statement / subgraph,
	// so a trailing `class` / `style` / `classDef` block stays at the bottom.
	let insertAt = firstHeader;
	lines.forEach((l, i) => {
		if (!l.group && (l.kind === "stmt" || l.kind === "end")) insertAt = i;
	});

	const pendingIn = (gid: string): GraphNode[] =>
		doc.nodes.filter((n) => now.member[n.id] === gid && orig.member[n.id] !== gid);

	const refText = (stmt: string, ref: NonNullable<SrcLine["refs"]>[number]): string => {
		const n = nodes.get(ref.id)!;
		const keepClasses = !classChanged(ref.id);
		const original = stmt.slice(ref.start, ref.end);
		if (!defChanged(ref.id) && keepClasses) return original;
		const base = ref.def ? (defChanged(ref.id) ? nodeDef(n) : original.replace(/(:::[\w-]+)+$/, "")) : ref.id;
		return base + (keepClasses ? ref.classes.map((c) => `:::${c}`).join("") : "");
	};

	const emitStmt = (l: SrcLine): void => {
		const refs = l.refs ?? [];
		const keys = l.edges ?? [];
		const stmt = l.text.slice(l.indent.length);
		const anyEdge = keys.some(edgeChanged);
		const anyRemoved = refs.some((r) => !nodes.has(r.id));
		const anyRef = refs.some((r) => nodes.has(r.id) && ((r.def && defChanged(r.id)) || (r.classes.length && classChanged(r.id))));
		const liveKeys = keys.filter((k) => edges.has(k));
		for (const r of refs) if (r.def && nodes.has(r.id)) defined.add(r.id);
		if (!anyEdge && !anyRemoved) {
			if (!anyRef) {
				out.push({ text: l.text, defs: refs.filter((r) => r.def).map((r) => r.id), mentions: refs.map((r) => r.id), edges: keys });
				return;
			}
			let text = stmt;
			for (const r of [...refs].sort((a, b) => b.start - a.start)) text = text.slice(0, r.start) + refText(stmt, r) + text.slice(r.end);
			out.push({ text: l.indent + text, defs: refs.filter((r) => r.def).map((r) => r.id), mentions: refs.map((r) => r.id), edges: keys });
			return;
		}
		// Structural change on this line: one statement per surviving edge, then loose nodes.
		const used = new Set<string>();
		const refFor = (id: string): string => {
			const r = refs.find((x) => x.id === id && x.def) ?? refs.find((x) => x.id === id);
			if (!r || used.has(id)) return id;
			used.add(id);
			return refText(stmt, r);
		};
		for (const key of liveKeys) {
			const e = edges.get(key)!;
			const from = refs.some((r) => r.id === e.from) ? refFor(e.from) : e.from;
			const to = refs.some((r) => r.id === e.to) ? refFor(e.to) : e.to;
			out.push({ text: l.indent + edgeLine(e, from, to), edges: [key], mentions: [e.from, e.to] });
		}
		for (const r of refs) {
			if (!nodes.has(r.id) || used.has(r.id)) continue;
			if (!r.def && !l.group) continue;
			used.add(r.id);
			out.push({ text: l.indent + refText(stmt, r), defs: r.def ? [r.id] : [], mentions: [r.id] });
		}
	};

	const mentioned = new Set<string>();
	const groupSlot = new Map<string, number>();
	let topSlot = -1;
	const original = src.text.split(NL);
	lines.forEach((l, i) => {
		const before = out.length;
		switch (l.kind) {
			case "header": {
				const changed = doc.direction !== orig.direction;
				out.push({ text: changed ? `${l.indent}${l.headerKeyword ?? "flowchart"} ${doc.direction}` : l.text });
				break;
			}
			case "subgraph": {
				const g = groups.get(l.gid!);
				if (!g) break;
				const changed = orig.groups[g.id] && orig.groups[g.id].split("\u0000")[0] !== g.title;
				out.push({ text: changed ? l.indent + subgraphLine(g) : l.text });
				const hasDir = src.lines.some((x) => x.kind === "dir" && x.gid === g.id);
				if (g.direction && !hasDir) out.push({ text: `${l.indent}    direction ${g.direction}` });
				groupSlot.set(g.id, out.length);
				break;
			}
			case "end":
				if (groups.has(l.gid!)) {
					groupEndSlot.set(l.gid!, out.length);
					out.push({ text: l.text });
				}
				break;
			case "dir": {
				if (!l.gid) {
					out.push({ text: doc.direction !== orig.direction ? `${l.indent}direction ${doc.direction}` : l.text });
					break;
				}
				const g = groups.get(l.gid);
				if (!g?.direction) break;
				const before = (orig.groups[g.id] ?? "").split("\u0000")[2];
				out.push({ text: before === g.direction ? l.text : `${l.indent}direction ${g.direction}` });
				break;
			}
			case "class": {
				const ids = (l.ids ?? []).filter((id) => nodes.has(id) && !classChanged(id));
				if (!ids.length) break;
				out.push({ text: ids.length === l.ids!.length ? l.text : `${l.indent}class ${ids.join(",")} ${l.names!.join(",")}`, mentions: ids });
				break;
			}
			case "style": {
				const ids = (l.ids ?? []).filter((id) => nodes.has(id) && !styleChanged(id));
				if (!ids.length) break;
				out.push({ text: ids.length === l.ids!.length ? l.text : `${l.indent}style ${ids.join(",")} ${l.rest}`, mentions: ids });
				break;
			}
			case "linkStyle":
				if (l.managedColor) break;
				out.push({
					text: null,
					lazy: (order) => {
						const idx = remapLinkIdx(l.linkIdx ?? null, src.edgeOrder, order);
						if (idx === null) return null;
						const text = `${l.indent}linkStyle ${idx === "default" ? "default" : idx.join(",")} ${l.linkRest}`;
						const same = idx === "default" || (l.linkIdx ?? []).join(",") === idx.join(",");
						return same ? l.text : text;
					},
				});
				break;
			case "stmt":
				emitStmt(l);
				break;
			default:
				out.push({ text: l.text });
		}
		if (out.length === before + 1) out[before].row = l.row;
		for (let k = before; k < out.length; k++) out[k].group = l.kind === "subgraph" || l.kind === "end" ? undefined : l.group;
		if (i === insertAt) topSlot = out.length;
	});
	for (const o of out) for (const id of [...(o.mentions ?? []), ...(o.defs ?? [])]) mentioned.add(id);
	if (topSlot === -1) topSlot = out.length;

	const needsDef = (n: GraphNode): boolean => !defined.has(n.id) && (n.label !== n.id || n.shape !== "rect" || !mentioned.has(n.id));
	const nodeText = (n: GraphNode): OutLine => {
		const def = needsDef(n);
		if (def) defined.add(n.id);
		mentioned.add(n.id);
		return { text: def ? nodeDef(n) : n.id, defs: def ? [n.id] : [], mentions: [n.id] };
	};
	const inserts: Array<{ at: number; lines: OutLine[] }> = [];

	// Members that joined an existing group, or lost their only mention inside it.
	for (const g of doc.groups) {
		const slot = groupSlot.get(g.id);
		if (slot === undefined) continue;
		const pad = (src.lines.find((l) => l.kind === "subgraph" && l.gid === g.id)?.indent ?? "    ") + "    ";
		const joined = pendingIn(g.id);
		const inside = new Set(out.filter((o) => o.group === g.id).flatMap((o) => [...(o.mentions ?? []), ...(o.defs ?? [])]));
		const lost = g.members.filter((id) => nodes.has(id) && orig.member[id] === g.id && !inside.has(id)).map((id) => nodes.get(id)!);
		const lines = [...joined, ...lost].map((n) => {
			const o = nodeText(n);
			return { ...o, text: pad + o.text };
		});
		if (lines.length) inserts.push({ at: slot, lines });
	}

	// Brand-new groups, nodes and edges.
	const top: OutLine[] = [];
	const owner = groupOf(doc);
	const emitNewGroup = (g: GraphGroup, lines: OutLine[], indent: string): void => {
		lines.push({ text: indent + subgraphLine(g) });
		if (g.direction) lines.push({ text: `${indent}    direction ${g.direction}` });
		for (const id of g.members) {
			const child = groups.get(id);
			if (child && !orig.groups[child.id] && child.parent === g.id) {
				emitNewGroup(child, lines, `${indent}    `);
				continue;
			}
			const n = nodes.get(id);
			if (!n || owner.get(id) !== g.id) continue;
			const o = nodeText(n);
			lines.push({ ...o, text: `${indent}    ${o.text}` });
		}
		lines.push({ text: `${indent}end` });
	};
	const newGroups = doc.groups.filter((g) => !orig.groups[g.id]);
	for (const g of newGroups) {
		if (g.parent && !orig.groups[g.parent]) continue;
		const lines: OutLine[] = [];
		const parentIndent = g.parent
			? src.lines.find((line) => line.kind === "subgraph" && line.gid === g.parent)?.indent ?? "    "
			: "";
		emitNewGroup(g, lines, `${parentIndent}    `);
		const at = g.parent ? groupEndSlot.get(g.parent) : undefined;
		inserts.push({ at: at ?? topSlot, lines });
	}
	const knownEdges = new Set(src.edgeOrder);
	const newEdges = doc.edges.filter((e) => !knownEdges.has(e.key));
	for (const n of doc.nodes) {
		if (owner.has(n.id)) continue;
		const usedByNewEdge = newEdges.some((e) => e.from === n.id || e.to === n.id);
		if (!needsDef(n) || (usedByNewEdge && n.label === n.id && n.shape === "rect")) continue;
		const o = nodeText(n);
		top.push({ ...o, text: "    " + o.text });
	}
	for (const e of newEdges) top.push({ text: `    ${edgeLine(e, e.from, e.to)}`, edges: [e.key], mentions: [e.from, e.to] });
	if (top.length) inserts.push({ at: topSlot, lines: top });

	// Re-emit class / style for nodes whose classes or style changed.
	for (const n of doc.nodes) {
		if (classChanged(n.id) && n.classes?.length) out.push({ text: `    class ${n.id} ${n.classes.join(",")}`, mentions: [n.id] });
	}
	for (const n of doc.nodes) {
		const style = styleToMermaid(n.style);
		if (styleChanged(n.id) && style) out.push({ text: `    style ${n.id} ${style}`, mentions: [n.id] });
	}

	for (const { at, lines } of inserts.sort((a, b) => b.at - a.at)) out.splice(at, 0, ...lines);
	// Unedited parts of a semicolon-delimited row retain the original separators.
	for (let i = out.length - 1; i > 0; i--) {
		const row = out[i].row;
		if (row === undefined || row !== out[i - 1].row) continue;
		let start = i - 1;
		while (out[start - 1]?.row === row) start -= 1;
		const parts = out.slice(start, i + 1);
		const physical = original[row].replace(/\r$/, "");
		const statements = src.lines.filter((line) => line.row === row);
		if (parts.length === statements.length && parts.every((line, index) => line.text === statements[index].text)) {
			out.splice(start, parts.length, {
				text: physical, row,
				defs: parts.flatMap((line) => line.defs ?? []),
				mentions: parts.flatMap((line) => line.mentions ?? []),
				edges: parts.flatMap((line) => line.edges ?? []),
			});
		}
		i = start;
	}
	return out;
}

/* ------------------------------- public API -------------------------------- */

/** Serialize the document and record the character range of every node / edge. */
export function serializeWithAnchors(doc: GraphDoc, localOnly = false): SerializeResult {
	const src = doc.src;
	if (src) {
		const current = snapshot(doc);
		const unchanged = sameSnapshot(current, src.orig);
		if (unchanged) return verbatim(src);
		if (localOnly) {
			const seen = new Set<string>();
			for (const line of src.lines) {
				if (line.kind !== "subgraph" || !line.gid) continue;
				const explicit = /^subgraph\s+[\w\p{L}.-]+(?:\s*\[|\s*$)/iu.test(line.text.trim());
				if (!explicit || seen.has(line.gid) || !src.lines.some((end) => end.kind === "end" && end.gid === line.gid)) {
					throw new SubgraphSourceError(line.row + 1);
				}
				seen.add(line.gid);
			}
		}
		try {
			const result = finalize(patchLines(doc, src), doc);
			if (sameMeaning(result.source, doc, result.edgeOrder)) return result;
		} catch (error) {
			if (localOnly || !(error instanceof SubgraphSourceError)) throw error;
		}
		if (localOnly) {
			const firstAffected = src.lines.find((line) =>
			(line.gid && src.orig.groups[line.gid] !== current.groups[line.gid]) ||
			line.refs?.some(({ id }) => src.orig.member[id] !== current.member[id]));
			throw new SubgraphSourceError((firstAffected?.row ?? 0) + 1);
		}
	}
	return finalize(canonicalLines(doc), doc);
}

/** Untouched document: the original text, with anchors taken from physical rows. */
function verbatim(src: SourceMap): SerializeResult {
	const rows = src.text.split(NL);
	const starts: number[] = [];
	let offset = 0;
	for (const row of rows) {
		starts.push(offset);
		offset += row.length + 1;
	}
	const anchors: SerializeResult["anchors"] = {};
	const mentions: SerializeResult["anchors"] = {};
	for (const l of src.lines) {
		const range = { start: starts[l.row] ?? 0, end: (starts[l.row] ?? 0) + (rows[l.row]?.length ?? 0) };
		for (const r of l.refs ?? []) {
			if (r.def) anchors[`node:${r.id}`] ??= range;
			mentions[`node:${r.id}`] ??= range;
		}
		for (const key of l.edges ?? []) anchors[`edge:${key}`] ??= range;
	}
	for (const [k, v] of Object.entries(mentions)) anchors[k] ??= v;
	return { source: src.text, anchors, edgeOrder: [...src.edgeOrder] };
}

function sameSnapshot(a: Snapshot, b: Snapshot): boolean {
	return (
		a.direction === b.direction &&
		sameRecord(a.nodes, b.nodes) &&
		sameRecord(a.edges, b.edges) &&
		sameRecord(a.groups, b.groups) &&
		sameRecord(a.styles, b.styles) &&
		sameRecord(a.member, b.member) &&
		sameRecord(
			Object.fromEntries(Object.entries(a.classes).map(([k, v]) => [k, v.join(",")])),
			Object.fromEntries(Object.entries(b.classes).map(([k, v]) => [k, v.join(",")])),
		)
	);
}

export function serializeFlowchart(doc: GraphDoc): string {
	return serializeWithAnchors(doc).source;
}

