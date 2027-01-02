import { NEWLINE as NL } from "../text";
import { diagramPrologue } from "../yamlBlock";
import { edgeLine, nodeDef, remapLinkIdx, subgraphLine } from "./format";
import { parseFlowchart } from "./parse";
import { patchLines } from "./patch";
import { edgeSig, groupOf, sameRecord, sameSnapshot, snapshot } from "./snapshot";
import { styleToMermaid, withStroke } from "./styles";
import { SubgraphSourceError } from "./subgraphs";
import type { GraphDoc, GraphGroup, OutLine, SerializeResult, Snapshot, SourceMap } from "./types";

/** Does `text` mean the same diagram as `doc`, with edges in `order`? */
function sameMeaning(text: string, doc: GraphDoc, order: number[]): boolean {
	const back = parseFlowchart(text);
	if (back.diagramKind !== doc.diagramKind) return false;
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

/** Regenerate the whole block from the model (used for new docs and as fallback). */
function canonicalLines(doc: GraphDoc): OutLine[] {
	const out: OutLine[] = [];
	const src = doc.src;
	const pre = src ? src.lines.slice(0, Math.max(0, src.lines.findIndex((l) => l.kind === "header"))) : [];
	for (const l of pre) out.push({ text: l.text });
	const header = src?.lines.find((line) => line.kind === "header");
	const keyword = doc.diagramKind === "swimlane" ? "swimlane-beta" : header?.headerKeyword ?? "flowchart";
	const implicitDirection = keyword === "swimlane-beta" && header?.text.trim() === keyword && doc.direction === "TB";
	out.push({ text: implicitDirection ? header.text : `${keyword} ${doc.direction || "TB"}` });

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

export function serializeFlowchart(doc: GraphDoc): string {
	return serializeWithAnchors(doc).source;
}
