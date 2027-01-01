// @vitest-environment jsdom
import { render } from "pele";
import { beforeAll, expect, it } from "vitest";

beforeAll(() => Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { configurable: true, value: () => null }));
import { hitQuadrantSvg, quadrantDataToUser, quadrantPlotRect, quadrantUserToData } from "../src/editor/quadrantSvgAdapter";
import { parseQuadrantTemplate } from "../src/quadrantModel";

it("maps measured plot geometry to and from normalized coordinates", () => {
	const plot = { x: 100, y: 50, width: 400, height: 200 };
	expect(quadrantUserToData({ x: 300, y: 90 }, plot)).toEqual({ x: 0.5, y: 0.8 });
	expect(quadrantDataToUser({ x: 0.5, y: 0.8 }, plot)).toEqual({ x: 300, y: 90 });
	expect(quadrantUserToData({ x: Number.NaN, y: 1 }, plot)).toBeNull();
});

it("matches Pele's reversed circle paint order with duplicate labels by measured coordinates", () => {
	const source = ["quadrantChart", " A: [0.2, 0.8]", " A: [0.7, 0.3]"].join("\n");
	const rows = parseQuadrantTemplate(source).rows;
	const svg = new DOMParser().parseFromString(render(source).svg, "image/svg+xml").documentElement as unknown as SVGSVGElement;
	const plot = svg.querySelector("g.pele-quadrants")!;
	Object.defineProperty(plot, "getBBox", { value: () => ({ x: 8, y: 8, width: 484, height: 484 }) });
	const circles = Array.from(svg.querySelectorAll<SVGCircleElement>("circle.pele-point"));
	expect(hitQuadrantSvg(svg, circles[0], rows)).toMatchObject({ kind: "point", row: { __key: "p1" } });
	expect(hitQuadrantSvg(svg, circles[1], rows)).toMatchObject({ kind: "point", row: { __key: "p0" } });
	circles[0].setAttribute("data-id", "wrong");
	expect(hitQuadrantSvg(svg, circles[0], rows)).toBeNull();
});

it("recognizes Pele title and axis text", () => {
	const source = ["quadrantChart", " title Demo", " x-axis Low --> High", " y-axis Low --> High"].join("\n");
	const svg = new DOMParser().parseFromString(render(source).svg, "image/svg+xml").documentElement as unknown as SVGSVGElement;
	const title = svg.querySelector(".pele-title")!;
	const axes = Array.from(svg.querySelectorAll("g.pele-axis-labels text"));
	expect(hitQuadrantSvg(svg, title, [])).toMatchObject({ kind: "label", key: "title" });
	expect(hitQuadrantSvg(svg, axes[0], [])).toMatchObject({ kind: "label", key: "xLow" });
	expect(hitQuadrantSvg(svg, axes[1], [])).toMatchObject({ kind: "label", key: "xHigh" });
	const pointSource = ["quadrantChart", " A: [0.2, 0.8]", " B: [0.7, 0.3]"].join("\n");
	const pointSvg = new DOMParser().parseFromString(render(pointSource).svg, "image/svg+xml").documentElement as unknown as SVGSVGElement;
	const points = parseQuadrantTemplate(pointSource).rows;
	const pointLabels = Array.from(pointSvg.querySelectorAll("g.pele-point-labels text"));
	expect(hitQuadrantSvg(pointSvg, pointLabels[0], points)).toMatchObject({ kind: "point", row: { __key: "p0" } });
});

it("uses the four quadrant rectangle union when the container geometry is unavailable", () => {
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	for (let index = 0; index < 4; index += 1) {
		const group = document.createElementNS(svg.namespaceURI, "g");
		group.classList.add("pele-quadrant");
		const rect = document.createElementNS(svg.namespaceURI, "rect");
		group.append(rect);
		svg.append(group);
		Object.defineProperty(rect, "getBBox", { value: () => ({ x: 10 + (index % 2) * 50, y: 20 + Math.floor(index / 2) * 40, width: 50, height: 40 }) });
	}
	expect(quadrantPlotRect(svg)).toEqual({ x: 10, y: 20, width: 100, height: 80 });
	expect(quadrantPlotRect(document.createElementNS(svg.namespaceURI, "svg") as SVGSVGElement)).toBeNull();
});
