/** Small SVG line samples shared by the drag menu and the property panel. */

import type { ArrowHead, EdgeStyle } from "../model";

export interface EdgeSampleSpec {
	style: EdgeStyle;
	arrow: boolean;
	bidirectional?: boolean;
	/** `--x` / `--o`: a non-arrow target head. */
	head?: ArrowHead;
}

const NS = "http://www.w3.org/2000/svg";
let edgeSampleSeq = 0;

/** A real line sample: dashed / thick / arrow / both / cross / circle, not a glyph. */
export function edgeSample(choice: EdgeSampleSpec): SVGSVGElement {
	const svg = document.createElementNS(NS, "svg");
	svg.setAttribute("viewBox", "0 0 56 18");
	svg.setAttribute("class", "pg-edge-sample");
	svg.setAttribute("aria-hidden", "true");
	const id = `pg-edge-arrow-${++edgeSampleSeq}`;
	const defs = document.createElementNS(NS, "defs");
	const marker = document.createElementNS(NS, "marker");
	marker.setAttribute("id", id);
	marker.setAttribute("markerWidth", "6");
	marker.setAttribute("markerHeight", "6");
	marker.setAttribute("refX", "5");
	marker.setAttribute("refY", "3");
	marker.setAttribute("orient", "auto-start-reverse");
	marker.setAttribute("markerUnits", "strokeWidth");
	const head = document.createElementNS(NS, "path");
	head.setAttribute("d", "M0,0 L6,3 L0,6 z");
	head.setAttribute("fill", "currentColor");
	marker.appendChild(head);
	defs.appendChild(marker);
	svg.appendChild(defs);

	const y = 9;
	const end = 45;
	const path = document.createElementNS(NS, "path");
	path.setAttribute("d", `M 7 ${y} L ${end} ${y}`);
	path.setAttribute("fill", "none");
	path.setAttribute("stroke", "currentColor");
	path.setAttribute("stroke-width", choice.style === "thick" ? "3" : "1.6");
	if (choice.style === "dashed") path.setAttribute("stroke-dasharray", "4 3");
	if (choice.arrow) path.setAttribute("marker-end", `url(#${id})`);
	if (choice.bidirectional) path.setAttribute("marker-start", `url(#${id})`);
	svg.appendChild(path);

	if (choice.head === "cross") {
		for (const d of ["M42 6 L48 12", "M48 6 L42 12"]) {
			const cross = document.createElementNS(NS, "path");
			cross.setAttribute("d", d);
			cross.setAttribute("stroke", "currentColor");
			cross.setAttribute("stroke-width", "1.6");
			svg.appendChild(cross);
		}
	} else if (choice.head === "circle") {
		const circle = document.createElementNS(NS, "circle");
		circle.setAttribute("cx", String(end - 2));
		circle.setAttribute("cy", String(y));
		circle.setAttribute("r", "3");
		circle.setAttribute("fill", "none");
		circle.setAttribute("stroke", "currentColor");
		circle.setAttribute("stroke-width", "1.6");
		svg.appendChild(circle);
	}
	return svg;
}
