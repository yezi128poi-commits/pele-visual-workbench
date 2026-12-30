import type { GraphEdge, NodeStyle } from "./types";

export function parseStyleProps(text: string): NodeStyle {
	const style: NodeStyle = {};
	const extra: string[] = [];
	for (const pair of text.split(",").map((s) => s.trim()).filter(Boolean)) {
		const colon = pair.indexOf(":");
		const key = colon === -1 ? pair : pair.slice(0, colon).trim();
		const value = colon === -1 ? "" : pair.slice(colon + 1).trim();
		if (key === "fill" && value) style.fill = value;
		else if (key === "stroke" && value) style.stroke = value;
		else if (key === "color" && value) style.color = value;
		else if (key === "stroke-width" && value) style.strokeWidth = parseFloat(value);
		else if (key === "stroke-dasharray") style.dashed = true;
		else extra.push(pair);
	}
	if (extra.length) style.extra = extra;
	return style;
}

export function mergeStyle(a: NodeStyle | undefined, b: NodeStyle): NodeStyle {
	const extra = [...(a?.extra ?? []), ...(b.extra ?? [])];
	const merged: NodeStyle = { ...a, ...b };
	if (extra.length) merged.extra = extra;
	else delete merged.extra;
	return merged;
}

export function styleToMermaid(style: NodeStyle | undefined): string {
	if (!style) return "";
	const parts: string[] = [];
	if (style.fill) parts.push(`fill:${style.fill}`);
	if (style.stroke) parts.push(`stroke:${style.stroke}`);
	if (style.color) parts.push(`color:${style.color}`);
	if (style.strokeWidth) parts.push(`stroke-width:${style.strokeWidth}px`);
	if (style.dashed) parts.push("stroke-dasharray:4 3");
	for (const extra of style.extra ?? []) parts.push(extra);
	return parts.join(",");
}

/** Effective stroke: editor override first, then a hand-written linkStyle colour. */
export function effectiveEdgeColor(e: GraphEdge): string | undefined {
	return e.color ?? e.sourceColor;
}

/** `stroke:#f00` / `stroke:rgb(…, …)` inside a linkStyle property list. */
const LINK_STROKE_RE = /(?:^|,)\s*stroke\s*:\s*((?:rgba?|hsla?)\([^)]*\)|var\([^)]*\)|#[0-9a-fA-F]{3,8}|[A-Za-z]+)/i;

export function linkStroke(rest: string): string | undefined {
	return LINK_STROKE_RE.exec(rest)?.[1];
}

const STROKE_PROP_RE = /\bstroke\s*:\s*(?:rgba?\([^)]*\)|hsla?\([^)]*\)|var\([^)]*\)|#[0-9a-fA-F]{3,8}|[A-Za-z]+)/i;

/** Replace only the stroke of a hand-written linkStyle declaration, keeping width / dash / fill. */
export function withStroke(rest: string, color: string): string {
	const merged = rest.replace(STROKE_PROP_RE, `stroke:${color}`);
	if (merged !== rest) return merged;
	return `stroke:${color}${rest.trim() ? "," + rest : ""}`;
}
