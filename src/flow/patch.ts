import { NEWLINE as NL } from "../text";
import { edgeLine, nodeDef, remapLinkIdx, subgraphLine } from "./format";
import { groupOf, snapshot } from "./snapshot";
import { styleToMermaid } from "./styles";
import { relocateSubgraphLines } from "./subgraphs";
import type { GraphDoc, GraphGroup, GraphNode, OutLine, SourceMap, SrcLine } from "./types";

/** Re-emit the original lines, rewriting only what changed. */
export function patchLines(doc: GraphDoc, src: SourceMap): OutLine[] {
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
				const keyword = l.headerKeyword ?? (doc.diagramKind === "swimlane" ? "swimlane-beta" : "flowchart");
				out.push({ text: changed ? `${l.indent}${keyword} ${doc.direction}` : l.text });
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
