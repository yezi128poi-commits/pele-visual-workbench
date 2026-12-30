import { edgeOp } from "./format";
import { styleToMermaid } from "./styles";
import type { GraphDoc, GraphEdge, Snapshot } from "./types";

/** Semantic identity of an edge (no key). */
export function edgeSig(e: GraphEdge): string {
	return `${e.from}\u0000${edgeOp(e)}\u0000${e.label ?? ""}\u0000${e.to}\u0000${e.color ?? ""}\u0000${e.sourceColor ?? ""}\u0000${e.sourceStyle ?? ""}`;
}

export function groupOf(doc: GraphDoc): Map<string, string> {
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

export function sameRecord(a: Record<string, string>, b: Record<string, string>): boolean {
	const ka = Object.keys(a);
	if (ka.length !== Object.keys(b).length) return false;
	return ka.every((k) => a[k] === b[k]);
}

export function sameSnapshot(a: Snapshot, b: Snapshot): boolean {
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
