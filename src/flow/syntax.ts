/**
 * Flowchart statement lexer.
 *
 * Turns one Mermaid flowchart statement (a line, or a `;`-separated part of a
 * line) into a small structure that records *where* every node and edge came
 * from, so the serializer can rewrite only the parts the user touched.
 *
 * The grammar follows what Pele (Mermaid 12 compatible) accepts. Anything we do
 * not understand is reported as `null` and kept verbatim by the caller.
 */

export type Shape =
	| "rect"
	| "round"
	| "stadium"
	| "subroutine"
	| "cylinder"
	| "circle"
	| "doublecircle"
	| "asymmetric"
	| "diamond"
	| "hexagon"
	| "parallelogram"
	| "parallelogram-alt"
	| "trapezoid"
	| "trapezoid-alt";

export type EdgeStyle = "solid" | "dashed" | "thick";

/** Arrow heads at the target end of an edge (Pele: point / cross / circle / none). */
export type ArrowHead = "arrow" | "cross" | "circle" | "none";

export interface ShapeDelims {
	shape: Shape;
	open: string;
	close: string;
}

/** Longest opener first so `(((` wins over `((` and `[[` over `[`. */
export const SHAPE_DELIMS: ShapeDelims[] = [
	{ shape: "doublecircle", open: "(((", close: ")))" },
	{ shape: "stadium", open: "([", close: "])" },
	{ shape: "subroutine", open: "[[", close: "]]" },
	{ shape: "cylinder", open: "[(", close: ")]" },
	{ shape: "circle", open: "((", close: "))" },
	{ shape: "hexagon", open: "{{", close: "}}" },
	{ shape: "parallelogram", open: "[/", close: "/]" },
	{ shape: "trapezoid", open: "[/", close: "\\]" },
	{ shape: "parallelogram-alt", open: "[\\", close: "\\]" },
	{ shape: "trapezoid-alt", open: "[\\", close: "/]" },
	{ shape: "rect", open: "[", close: "]" },
	{ shape: "round", open: "(", close: ")" },
	{ shape: "diamond", open: "{", close: "}" },
	{ shape: "asymmetric", open: ">", close: "]" },
];

export function delimsOf(shape: Shape): ShapeDelims {
	return SHAPE_DELIMS.find((d) => d.shape === shape) ?? SHAPE_DELIMS.find((d) => d.shape === "rect")!;
}

/* ------------------------------- primitives ------------------------------- */

/** Characters that can never be part of a node id. */
const ID_STOP = /[\s\[\](){}<>|&;:"'`,@=~]/;

function skipSpace(text: string, pos: number): number {
	while (pos < text.length && (text[pos] === " " || text[pos] === "\t")) pos++;
	return pos;
}

/** Edge operators start with these; an id stops before one. */
function looksLikeOp(text: string, pos: number): boolean {
	const rest = text.slice(pos, pos + 3);
	return /^(--|==|-\.|~~|<-|<=|\.-)/.test(rest);
}

/** Read a node id. Unicode, `-`, `.` and `_` are allowed (Pele accepts `开始`, `a.b`, `my-node`). */
export function scanId(text: string, pos: number): { id: string; end: number } | null {
	let end = pos;
	while (end < text.length) {
		const ch = text[end];
		if (ID_STOP.test(ch)) break;
		if ((ch === "-" || ch === "=" || ch === ".") && looksLikeOp(text, end)) break;
		end++;
	}
	// Trailing `-`/`.` belong to an operator such as `A-->B` handled above; strip stragglers.
	while (end > pos && /[-.]/.test(text[end - 1]) && looksLikeOp(text, end - 1)) end--;
	if (end === pos) return null;
	return { id: text.slice(pos, end), end };
}

export interface NodeRef {
	id: string;
	/** Present when the reference carries a shape + label (`A["x"]`). */
	shape?: Shape;
	label?: string;
	/** `true` when the label was written in quotes (`A["x"]`), so edits keep the style. */
	quoted?: boolean;
	/** `A:::cls` shorthand classes. */
	classes: string[];
	/** Offsets of the whole reference (id … closing delimiter … `:::cls`) within the statement. */
	start: number;
	end: number;
}

/** Read the label between `open`/`close`; quoted labels may contain the closer. */
function scanLabel(text: string, pos: number, close: string): { label: string; end: number; quoted: boolean } | null {
	const lead = skipSpace(text, pos);
	if (text[lead] === '"') {
		const quote = text.indexOf('"', lead + 1);
		if (quote === -1) return null;
		const after = skipSpace(text, quote + 1);
		if (!text.startsWith(close, after)) return null;
		return { label: text.slice(lead + 1, quote), end: after + close.length, quoted: true };
	}
	const at = text.indexOf(close, pos);
	if (at === -1) return null;
	const label = text.slice(pos, at).trim();
	// Unquoted labels cannot contain brackets or quotes; this also stops `[/x\]`
	// from matching a far-away `/]` that belongs to the next node.
	if (!label || /["\[\]{}()|]/.test(label)) return null;
	return { label, end: at + close.length, quoted: false };
}

/** `id`, `id["label"]`, `id(label)`, … optionally followed by `:::class`. */
export function scanNode(text: string, pos: number): NodeRef | null {
	const start = skipSpace(text, pos);
	const head = scanId(text, start);
	if (!head) return null;
	let end = head.end;
	const ref: NodeRef = { id: head.id, classes: [], start, end };
	for (const d of SHAPE_DELIMS) {
		if (!text.startsWith(d.open, end)) continue;
		const body = scanLabel(text, end + d.open.length, d.close);
		if (!body) continue;
		// `[/x/]` vs `[/x\]` share an opener: make sure we matched the intended closer.
		ref.shape = d.shape;
		ref.label = body.label;
		ref.quoted = body.quoted;
		end = body.end;
		break;
	}
	while (text.startsWith(":::", end)) {
		const cls = /^:::([\w-]+)/.exec(text.slice(end));
		if (!cls) break;
		ref.classes.push(cls[1]);
		end += cls[0].length;
	}
	ref.end = end;
	return ref;
}

/* --------------------------------- edges --------------------------------- */

export interface EdgeOp {
	style: EdgeStyle;
	head: ArrowHead;
	/** `<-->` style: arrow at both ends. */
	bidirectional: boolean;
	/** Invisible link `~~~`. */
	invisible: boolean;
	/** Number of extra dashes (`--->` = 1); kept so re-emission does not shrink links. */
	extra: number;
	label?: string;
	/** Source text of the operator including any `|label|` or `-- text -->` form. */
	text: string;
	/** Mermaid edge id (`A e1@--> B`). */
	eid?: string;
}

/** Plain operators: `-->`, `---`, `-.->`, `==>`, `<-->`, `--x`, `--o`, `~~~`, `--->`… */
const OP_RE = /^(<|x|o)?(?:(-{2,})|(={2,})|(-\.+-?)|(~{3,}))(>|x|o|-)?/;

function opFromMatch(m: RegExpExecArray): Omit<EdgeOp, "text" | "label"> | null {
	const [, lead, dashes, equals, dots, tildes, tail] = m;
	if (tildes) return { style: "solid", head: "none", bidirectional: false, invisible: true, extra: 0 };
	let style: EdgeStyle = "solid";
	let length = 0;
	if (equals) {
		style = "thick";
		length = equals.length;
	} else if (dots) {
		style = "dashed";
		// `-.-` / `-.->` have one dot; every extra dot lengthens the link.
		length = (dots.match(/\./g) ?? []).length + 1;
	} else if (dashes) {
		length = dashes.length;
	}
	let head: ArrowHead = "none";
	if (tail === ">") head = "arrow";
	else if (tail === "x") head = "cross";
	else if (tail === "o") head = "circle";
	else if (tail === "-" && dashes) length += 1;
	const base = style === "dashed" ? 2 : head === "none" ? 3 : 2;
	return {
		style,
		head,
		bidirectional: Boolean(lead) && head !== "none",
		invisible: false,
		extra: Math.max(0, length - base),
	};
}

/** Scan an edge operator at `pos`, including `|label|` and the `-- text -->` form. */
export function scanEdgeOp(text: string, pos: number): { op: EdgeOp; end: number } | null {
	const start = skipSpace(text, pos);
	const rest = text.slice(start);

	// `-- text -->` / `== text ==>` / `-. text .->`
	const open = /^(<)?(--|==|-\.)(?=\s)/.exec(rest);
	if (open) {
		const closers: Record<string, RegExp> = {
			"--": /\s(-{2,}[->xo]|-{3,})/,
			"==": /\s(={2,}[=>xo]|={3,})/,
			"-.": /\s(\.+-[->xo]?)/,
		};
		const body = rest.slice(open[0].length);
		const close = closers[open[2]].exec(body);
		if (close && close.index > 0) {
			const label = body.slice(0, close.index).trim();
			const closeText = close[1];
			const synthetic = (open[1] ?? "") + (open[2] === "-." ? "-" + closeText : closeText);
			const m = OP_RE.exec(synthetic);
			const parsed = m ? opFromMatch(m) : null;
			if (parsed && label && !label.includes("|")) {
				const end = start + open[0].length + close.index + close[0].length;
				return { op: { ...parsed, label, text: text.slice(start, end) }, end };
			}
		}
	}

	const m = OP_RE.exec(rest);
	if (!m || !m[0]) return null;
	const parsed = opFromMatch(m);
	if (!parsed) return null;
	// `A --o B` vs `A -- oval`: Mermaid needs the head glued to the dashes, which the regex enforces.
	let end = start + m[0].length;
	let label: string | undefined;
	const pipe = /^\s*\|([^|]*)\|/.exec(text.slice(end));
	if (pipe) {
		label = unquote(pipe[1].trim()) || undefined;
		end += pipe[0].length;
	}
	return { op: { ...parsed, label, text: text.slice(start, end) }, end };
}

function unquote(text: string): string {
	return text.length >= 2 && text.startsWith('"') && text.endsWith('"') ? text.slice(1, -1) : text;
}

/** Canonical operator text for a style (used when an edge is created or edited). */
export function opText(op: Pick<EdgeOp, "style" | "head" | "bidirectional" | "invisible" | "extra">): string {
	if (op.invisible) return "~~~";
	const n = op.extra ?? 0;
	const tail = op.head === "arrow" ? ">" : op.head === "cross" ? "x" : op.head === "circle" ? "o" : "";
	const lead = op.bidirectional ? (op.head === "cross" ? "x" : op.head === "circle" ? "o" : "<") : "";
	if (op.style === "thick") return lead + "=".repeat(2 + n + (tail ? 0 : 1)) + tail;
	if (op.style === "dashed") return lead + "-" + ".".repeat(1 + n) + (tail ? "-" + tail : "-");
	return lead + "-".repeat(2 + n + (tail ? 0 : 1)) + tail;
}

