import type { ArrowHead, EdgeStyle, Shape } from "./syntax";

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
	/** Zero-based physical rows corresponding to GraphDoc.unknown, before appearance composition. */
	unknownRows?: number[];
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
	diagramKind?: "flowchart" | "swimlane";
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

export interface OutLine {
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
