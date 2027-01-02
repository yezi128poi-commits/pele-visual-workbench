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

export type { ArrowHead, EdgeStyle, Shape } from "./flow/syntax";

export type {
	NodeStyle,
	GraphNode,
	GraphEdge,
	GraphGroup,
	SrcLine,
	SourceMap,
	Snapshot,
	GraphDoc,
	SerializeResult,
} from "./flow/types";

export { SHAPES, shapeDelims } from "./flow/shapes";

export { DIRECTIONS, normalizeDirection } from "./flow/direction";

export type { Direction } from "./flow/direction";

export { styleToMermaid, effectiveEdgeColor } from "./flow/styles";

export { isFlowchartSource, isSwimlaneDoc, isSwimlaneSource, parseFlowchart } from "./flow/parse";

export { escapeLabel } from "./flow/format";

export { snapshot } from "./flow/snapshot";

export { SubgraphSourceError } from "./flow/subgraphs";

export { serializeWithAnchors, serializeFlowchart } from "./flow/serialize";
