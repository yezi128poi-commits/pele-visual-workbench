import { quantizeQuadrant, type QuadrantRow, type QuadrantHeaderKey } from "../quadrantModel";

export interface QuadrantPlotRect {
	x: number;
	y: number;
	width: number;
	height: number;
}

export type QuadrantSvgHit =
	| { kind: "point"; row: QuadrantRow; element: SVGCircleElement; level: "id-order" }
	| { kind: "quadrant"; index: number; element: Element; level: "data-id" }
	| { kind: "label"; key: QuadrantHeaderKey; element: Element; level: "semantic" };

function validRect(rect: QuadrantPlotRect): boolean {
	return Number.isFinite(rect.x) && Number.isFinite(rect.y) && Number.isFinite(rect.width) && Number.isFinite(rect.height) && rect.width > 0 && rect.height > 0;
}

export function quadrantPlotRect(svg: SVGSVGElement): QuadrantPlotRect | null {
	const plot = svg.querySelector<SVGGElement>("g.pele-quadrants");
	if (plot) {
		try {
			const box = plot.getBBox();
			const rect = { x: box.x, y: box.y, width: box.width, height: box.height };
			if (validRect(rect)) return rect;
		} catch {
			// Old embedded SVG implementations can reject getBBox before layout.
		}
	}
	const boxes: QuadrantPlotRect[] = [];
	for (const rect of Array.from(svg.querySelectorAll<SVGRectElement>("g.pele-quadrant rect"))) {
		try {
			const box = rect.getBBox();
			const next = { x: box.x, y: box.y, width: box.width, height: box.height };
			if (validRect(next)) boxes.push(next);
		} catch {
			// Continue with other quadrants.
		}
	}
	if (boxes.length !== 4) return null;
	const x = Math.min(...boxes.map((box) => box.x));
	const y = Math.min(...boxes.map((box) => box.y));
	const right = Math.max(...boxes.map((box) => box.x + box.width));
	const bottom = Math.max(...boxes.map((box) => box.y + box.height));
	return { x, y, width: right - x, height: bottom - y };
}

export function quadrantPointRows(rows: readonly QuadrantRow[]): QuadrantRow[] {
	return rows.filter((row) => row.label.trim() && row.x.trim() && row.y.trim() && Number.isFinite(Number(row.x)) && Number.isFinite(Number(row.y)));
}

/** Pele 1.13 paints circles back-to-front but emits labels in source order.
 * Check both orders against the measured centers, including repeated names. */
function rowForCircle(svg: SVGSVGElement, circle: SVGCircleElement, rows: readonly QuadrantRow[]): QuadrantRow | null {
	const circles = Array.from(svg.querySelectorAll<SVGCircleElement>("circle.pele-point"));
	const index = circles.indexOf(circle);
	const points = quadrantPointRows(rows);
	if (index < 0 || points.length !== circles.length) return null;
	const plot = quadrantPlotRect(svg);
	const matches = (row: QuadrantRow): boolean => {
		const id = circle.getAttribute("data-id");
		if (id !== null && id !== row.label) return false;
		if (!plot || !circle.hasAttribute("cx") || !circle.hasAttribute("cy")) return true;
		const center = quadrantDataToUser({ x: Number(row.x), y: Number(row.y) }, plot);
		return !!center && Math.abs(center.x - Number(circle.getAttribute("cx"))) < 0.1 &&
			Math.abs(center.y - Number(circle.getAttribute("cy"))) < 0.1;
	};
	const direct = points[index];
	const reverse = points[points.length - 1 - index];
	if (circle.closest("g.pele-points") && matches(reverse)) return reverse;
	if (matches(direct)) return direct;
	return matches(reverse) ? reverse : null;
}

export function hitQuadrantSvg(svg: SVGSVGElement, target: Element, rows: readonly QuadrantRow[]): QuadrantSvgHit | null {
	const circle = target.closest<SVGCircleElement>("circle.pele-point");
	if (circle) {
		const row = rowForCircle(svg, circle, rows);
		return row ? { kind: "point", row, element: circle, level: "id-order" } : null;
	}
	const text = target.closest("text");
	if (!text) return null; // Quadrant background rects are empty canvas.
	const quadrant = text.closest("g.pele-quadrant[data-id]");
	if (quadrant) {
		const index = Number(quadrant.getAttribute("data-id"));
		if (index >= 1 && index <= 4) return { kind: "quadrant", index, element: quadrant, level: "data-id" };
	}
	if (text.matches(".pele-title")) return { kind: "label", key: "title", element: text, level: "semantic" };
	const pointLabels = text.closest("g.pele-point-labels");
	if (pointLabels) {
		const labels = Array.from(pointLabels.querySelectorAll<SVGTextElement>("text.pele-label"));
		const index = labels.indexOf(text as SVGTextElement);
		const row = quadrantPointRows(rows)[index];
		if (row && labels[index].textContent?.trim() === row.label) {
			const circle = Array.from(svg.querySelectorAll<SVGCircleElement>("circle.pele-point"))
				.find((item) => rowForCircle(svg, item, rows)?.__key === row.__key);
			if (circle) return { kind: "point", row, element: circle, level: "id-order" };
		}
	}
	const axes = text.closest("g.pele-axis-labels");
	if (axes) {
		const vertical = text.parentElement !== axes;
		const labels = Array.from(axes.querySelectorAll("text")).filter((item) => (item.parentElement !== axes) === vertical);
		const index = labels.indexOf(text as SVGTextElement);
		if (index < 0 || index > 1) return null;
		const key = vertical ? (index ? "yHigh" : "yLow") : (index ? "xHigh" : "xLow");
		return { kind: "label", key, element: text, level: "semantic" };
	}
	return null;
}

export function quadrantUserToData(point: { x: number; y: number }, plot: QuadrantPlotRect): { x: number; y: number } | null {
	if (!validRect(plot) || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
	return {
		x: quantizeQuadrant((point.x - plot.x) / plot.width),
		y: quantizeQuadrant(1 - (point.y - plot.y) / plot.height),
	};
}

export function quadrantDataToUser(point: { x: number; y: number }, plot: QuadrantPlotRect): { x: number; y: number } | null {
	if (!validRect(plot) || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
	return {
		x: plot.x + point.x * plot.width,
		y: plot.y + (1 - point.y) * plot.height,
	};
}
