// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { render } from "pele";
import { expect, it } from "vitest";
import { ishikawaSvgAdapter } from "../src/editor/ishikawaSvgAdapter";
import { parseIshikawa } from "../src/ishikawaModel";
import { mountSvg } from "../src/mountSvg";

const official = readFileSync("docs/samples/examples/ishikawa.md", "utf8")
	.split("\x60\x60\x60mermaid")[1].split("\x60\x60\x60")[0].trim();

function setup(source = official, maxWidth?: number) {
	const { roots } = parseIshikawa(source);
	const markup = render(source, { maxWidth, measurer: { width: (text, size) => text.length * size * 0.6 } }).svg;
	const svg = mountSvg(document.createElement("div"), markup);
	const bind = () => ishikawaSvgAdapter(svg, roots)!;
	return { svg, root: roots[0], adapter: bind(), bind };
}

it("binds head path and category rectangles independently from their causes", () => {
	const { svg, root, adapter } = setup();
	const head = svg.querySelector(".pele-ishikawa-head")!;
	expect(adapter.hit(head.querySelector("tspan"))).toBe(root.id);
	expect(adapter.elementOf(root.id)).toBe(head.querySelector("path"));
	const categories = svg.querySelectorAll(".pele-ishikawa-category");
	expect(categories.length).toBe(4);
	root.children.forEach((node, i) => {
		expect(adapter.hit(categories[i].querySelector(".pele-label"))).toBe(node.id);
		expect(adapter.elementOf(node.id)?.tagName).toBe("rect");
		expect(adapter.elementOf(node.id)).toBe(categories[i].querySelector("rect"));
	});
});

it("reverses siblings at every level of Equipment and preserves SENSOR before Dirty sensor", () => {
	const { svg, root, adapter } = setup();
	const equipment = root.children[2];
	const sensor = equipment.children[1];
	const dirty = sensor.children[1];
	expect([equipment.text, sensor.text, dirty.text]).toEqual(["Equipment", "SENSOR", "Dirty sensor"]);
	const texts = svg.querySelectorAll('[data-id="Equipment"] .pele-ishikawa-causes > text');
	expect(adapter.hit(texts[0])).toBe(sensor.id);
	expect(adapter.hit(texts[1])).toBe(dirty.id);
	expect(adapter.elementOf(dirty.id)).toBe(texts[1]);
	expect(adapter.hit(texts[4])).toBe(equipment.children[0].children[2].id);
});

it("joins wrapped tspans with spaces and maps the entire parent text", () => {
	const { svg, root, adapter } = setup();
	const span = svg.querySelector('[data-id="Process"] .pele-ishikawa-causes > text > tspan')!;
	expect(span).toBeTruthy();
	const id = root.children[0].children[3].id;
	expect(adapter.hit(span)).toBe(id);
	expect(adapter.elementOf(id)).toBe(span.parentElement);
});

it("keeps identical causes separate, including normal order on the lower bone", () => {
	const { svg, root, adapter } = setup("ishikawa-beta\nR\nA\n  X\n  X\nB\n  X\n  Y");
	const labels = Array.from(svg.querySelectorAll(".pele-ishikawa-causes > text"));
	const [a, b] = root.children;
	expect(labels.map(el => adapter.hit(el))).toEqual([a.children[1].id, a.children[0].id, b.children[0].id, b.children[1].id]);
});

it("disables only the mismatched category's causes and never promotes a miss to its parent", () => {
	const { svg, root, bind } = setup();
	const bad = svg.querySelector('[data-id="Process"] .pele-ishikawa-causes > text')!;
	bad.textContent = "drift";
	const adapter = bind();
	expect(adapter.hit(bad)).toBeNull();
	expect(adapter.elementOf(root.children[0].children[0].id)).toBeNull();
	expect(adapter.elementOf(root.children[0].id)?.tagName).toBe("rect");
	expect(adapter.hit(svg.querySelector('[data-id="User"] .pele-ishikawa-causes > text'))).toBe(root.children[1].children[0].id);
});

it("uses only the direct label when a category rectangle is missing", () => {
	const { svg, root, bind } = setup();
	const category = svg.querySelector(".pele-ishikawa-category")!;
	category.querySelector("rect")!.remove();
	expect(bind().elementOf(root.children[0].id)).toBe(category.querySelector(".pele-label"));
	category.querySelector(".pele-label")!.remove();
	expect(bind().elementOf(root.children[0].id)).toBeNull();
});

it("binds all 19 nodes in native 320px tree preorder", () => {
	const { svg, adapter, bind } = setup(official, 320);
	const nodes = Array.from(svg.querySelectorAll(".pele-node[data-id]"));
	expect(nodes.length).toBe(19);
	for (const [index, node] of nodes.entries()) {
		const id = String(index + 1);
		expect(adapter.hit(node.querySelector(".pele-label"))).toBe(id);
		expect(node.contains(adapter.elementOf(id))).toBe(true);
	}
	nodes[2].remove();
	const partial = bind();
	expect(partial.hit(nodes[3])).toBeNull();
	expect(partial.hit(nodes[6])).toBe("7");
	expect(partial.hit(nodes[7])).toBe("8");
});
