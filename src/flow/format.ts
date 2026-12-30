import { delimsOf, opText } from "./syntax";
import type { GraphEdge, GraphGroup, GraphNode } from "./types";

export function escapeLabel(label: string): string {
	return label.replace(/"/g, "&quot;");
}

export function edgeOp(e: GraphEdge): string {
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

export function remapLinkIdx(idx: number[] | null, origOrder: number[], order: number[]): number[] | null | "default" {
	if (idx === null) return "default";
	const pos = new Map(order.map((k, i) => [k, i]));
	const next = idx.map((i) => origOrder[i]).filter((k) => k !== undefined && pos.has(k)).map((k) => pos.get(k)!);
	return next.length ? next : null;
}

/** Unquoted labels cannot contain brackets, quotes or a pipe, and cannot be padded. */
function canStayUnquoted(label: string): boolean {
	return label.length > 0 && label === label.trim() && !/["[\]{}()|`]/.test(label);
}

export function nodeDef(n: GraphNode): string {
	const d = delimsOf(n.shape);
	if (n.quoted === false && canStayUnquoted(n.label)) return `${n.id}${d.open}${n.label}${d.close}`;
	const body = n.markdown ? "`" + escapeLabel(n.label) + "`" : escapeLabel(n.label);
	return `${n.id}${d.open}"${body}"${d.close}`;
}

export function subgraphLine(g: GraphGroup): string {
	return g.title && g.title !== g.id ? `subgraph ${g.id}["${escapeLabel(g.title)}"]` : `subgraph ${g.id}`;
}

export function edgeLine(e: GraphEdge, from: string, to: string): string {
	const id = e.eid ? e.eid + "@" : "";
	return `${from} ${id}${edgeOp(e)}${edgeLabelText(e.label)} ${to}`;
}
