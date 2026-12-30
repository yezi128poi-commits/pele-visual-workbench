import { type EdgeOp, type NodeRef, scanEdgeOp, scanNode } from "./syntax";
import type { GraphEdge } from "./types";

/** Split on `;` outside double quotes. */
export function splitStatements(text: string): string[] {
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

/** `subgraph id["title"]`, `subgraph id [title]`, `subgraph "title"`, `subgraph title`. */
export function parseSubgraphSpec(spec: string, fallbackIndex: number): { id: string; title: string } {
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

interface ParsedStmt {
	segments: NodeRef[][];
	ops: EdgeOp[];
}

export function parseStatement(text: string): ParsedStmt | null {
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
export function decodeLabel(label: string): string {
	return label.replace(/&quot;|#quot;/g, '"');
}

export function edgeFromOp(key: number, from: string, to: string, op: EdgeOp): GraphEdge {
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
