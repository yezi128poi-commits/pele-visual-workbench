// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { render } from "pele";
import { expect, it } from "vitest";
import { treemapSvgAdapter } from "../src/editor/treemapSvgAdapter";
import { mountSvg } from "../src/mountSvg";
import { parseTreemap } from "../src/treemapModel";

const official = readFileSync("docs/samples/examples/treemap.md", "utf8")
	.split("\x60\x60\x60mermaid").slice(1).map(part => part.split("\x60\x60\x60")[0].trim());

function setup(source: string) {
	const doc = parseTreemap(source);
	const markup = render(source, { measurer: { width: (text, size) => text.length * size * 0.6 } }).svg;
	const svg = mountSvg(globalThis.document.createElement("div"), markup);
	const bind = () => treemapSvgAdapter(svg, doc.roots);
	return { svg, doc, bind };
}

it.each(official)("binds every visible section and leaf in official example %#", source => {
	const { svg, bind, doc } = setup(source);
	const adapter = bind()!;
	const groups = Array.from(svg.querySelectorAll(".pele-node[data-id]"));
	expect(groups).toHaveLength(doc.slots.length);
	expect(new Set(groups.map(group => adapter.hit(group))).size).toBe(groups.length);
	for (const group of groups) {
		const id = adapter.hit(group);
		expect(id).toBeTruthy();
		const rect = group.querySelector("rect")!;
		expect(adapter.elementOf(id!)).toBe(rect);
		expect(adapter.hit(rect)).toBe(id);
	}
});

it("binds duplicate sections, equal leaves, mixed depths and names in stable BFS order", () => {
	const { svg, bind } = setup('treemap\n"X"\n  "Same": 20\n  "Same": 20\n"X"\n  "Same": 10\n  "Same": 30\n  "X": 1\n"Same": 1');
	const adapter = bind()!;
	const ids = (selector: string) => Array.from(svg.querySelectorAll(selector), el => adapter.hit(el));
	expect(ids(".pele-section")).toEqual(["4", "1"]);
	expect(ids(".pele-leaf")).toEqual(["8", "6", "5", "7", "2", "3"]);
	expect(adapter.hit(svg)).toBeNull();
});

it("skips zero weights, empty groups and groups containing only zeros", () => {
	const { svg, bind } = setup('treemap\n"Empty"\n"Zero"\n  "Same": 0\n"Live"\n  "Same": 1');
	const adapter = bind()!;
	for (const id of ["1", "2", "3"]) expect(adapter.elementOf(id)).toBeNull();
	expect(adapter.hit(svg.querySelector(".pele-section")!)).toBe("4");
	expect(adapter.hit(svg.querySelector(".pele-leaf")!)).toBe("5");
	expect(setup('treemap\n"Zero": 0').bind()).toBeNull();
});

it.each(["section", "leaf"])("drops only the %s bucket on drift, never matching through unbound nodes", kind => {
	const { svg, bind } = setup(official[0]);
	const bad = svg.querySelectorAll(".pele-" + kind);
	const other = svg.querySelector(kind === "leaf" ? ".pele-section" : ".pele-leaf")!;
	bad[1].setAttribute("data-id", "drift");
	expect(bind()!.hit(bad[0])).toBeNull();
	bad[1].remove();
	expect(bind()!.hit(bad[0])).toBeNull();
	other.append(bad[0]);
	const partial = bind()!;
	expect(partial.hit(other)).toBeTruthy();
	expect(partial.hit(bad[0].querySelector("rect")!)).toBeNull();
	other.remove();
	expect(bind()).toBeNull();
});

it("uses the group itself when the direct rectangle is absent", () => {
	const { svg, bind } = setup('treemap\n"A": 1');
	const leaf = svg.querySelector(".pele-leaf")!;
	leaf.querySelector("rect")!.remove();
	expect(bind()!.elementOf("1")).toBe(leaf);
});
