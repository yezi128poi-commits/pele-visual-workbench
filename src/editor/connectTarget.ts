/**
 * The only illegal connection target is the source node itself: Pele/Mermaid
 * draws no self-loop edge, and the flowchart ops layer rejects it. Everything
 * else is treated as a valid target (duplicate A→B edges are allowed by the
 * editor's onConnect call).
 */
export type ConnectDropState = "none" | "valid" | "forbidden";

export function connectDropState(from: string, target: string | null): ConnectDropState {
	if (!target) return "none";
	return target === from ? "forbidden" : "valid";
}
