import { NEWLINE as NL } from "../text";
import { diagramPrologue } from "../yamlBlock";
import { normalizeDirection } from "./direction";
import { snapshot } from "./snapshot";
import { decodeLabel, edgeFromOp, parseStatement, parseSubgraphSpec, splitStatements } from "./statements";
import { linkStroke, mergeStyle, parseStyleProps } from "./styles";
import type { GraphDoc, GraphGroup, GraphNode, NodeStyle, SrcLine } from "./types";

const SWIMLANE_HEADER = /^swimlane-beta(?=$|[\s;])/;
const HEADER_RE = /^(flowchart-elk|flowchart|graph|swimlane-beta)(?=$|[\s;])(?:[ \t]+([A-Za-z]{2})(?=$|[\s;]))?[ \t]*(;?)[ \t]*(.*)$/i;

export function matchFlowHeader(trimmed: string): RegExpExecArray | null {
	const match = HEADER_RE.exec(trimmed);
	if (match?.[1].toLowerCase() === "swimlane-beta" && !SWIMLANE_HEADER.test(trimmed)) return null;
	return match;
}

const KEEP_KEYWORDS = /^(classDef|click|accTitle|accDescr|title)\b/;

export function isFlowchartSource(source: string): boolean {
	const lines = source.split(NL);
	return /^(flowchart|graph)\b/i.test(lines[diagramPrologue(lines).header]?.trim() ?? "");
}

export function isSwimlaneSource(source: string): boolean {
	const lines = source.split(NL);
	return SWIMLANE_HEADER.test(lines[diagramPrologue(lines).header]?.trim() ?? "");
}

export function isSwimlaneDoc(doc: GraphDoc): boolean {
	return doc.diagramKind === "swimlane";
}

function emptyDoc(): GraphDoc {
	return { direction: "TB", nodes: [], groups: [], edges: [], raw: [], unknown: [], nextKey: 1 };
}

export function parseFlowchart(source: string): GraphDoc {
	const doc = emptyDoc();
	const lines: SrcLine[] = [];
	const unknownRows: number[] = [];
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
		if (unknown) {
			doc.unknown.push(raw.trim());
			unknownRows.push(row);
		}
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
			const header = !inFrontmatter && trimmed !== "---" ? matchFlowHeader(trimmed) : null;
			if (!header) {
				emit({ text: line, indent, kind: "keep" });
				continue;
			}
			sawHeader = true;
			const [, keyword, direction, separator, tail] = header;
			doc.diagramKind = keyword === "swimlane-beta" ? "swimlane" : "flowchart";
			doc.direction = normalizeDirection(direction ?? "TB");
			const rest = tail.trim();
			const headerText = rest && (direction || separator) ? indent + keyword + (direction ? " " + direction : "") : line;
			emit({ text: headerText, indent, kind: "header", headerKeyword: keyword });
			// One-liners such as `graph TD; A-->B; B-->C` keep working: each statement
			// becomes its own logical line, emitted after the header.
			if (rest) {
				if (!direction && !separator) {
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
			if (!owner && isSwimlaneDoc(doc)) {
				// Pele takes the swimlane direction from the header only.
				keep(line, indent, false);
				continue;
			}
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

	doc.src = { text: source, lines, unknownRows, orig: snapshot(doc), edgeOrder: doc.edges.map((e) => e.key) };
	return doc;
}
