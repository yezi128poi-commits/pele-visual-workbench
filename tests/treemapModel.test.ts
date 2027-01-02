import { readFileSync } from "node:fs";
import { parse, render } from "pele";
import { expect, it } from "vitest";
import { GALLERY2 } from "../src/gallery2";
import {
	applyTreemapAction, canTreemapAction, convertTreemapNode, parseTreemap, serializeTreemap,
	treemapTotal, validTreemapName, validTreemapValue, type TreemapNode,
} from "../src/treemapModel";

const official = readFileSync("docs/samples/examples/treemap.md", "utf8")
	.split("\x60\x60\x60mermaid").slice(1).map(part => part.split("\x60\x60\x60")[0].trim());

function shape(node: TreemapNode): object {
	return {
		name: node.name,
		...(node.className ? { classSelector: node.className } : {}),
		...(node.kind === "leaf" ? { value: node.value } : { children: node.children.map(shape) }),
	};
}

function check(source: string) {
	const doc = parseTreemap(source);
	expect(serializeTreemap(doc)).toBe(source);
	expect(parse(source)).toMatchObject({ type: "treemap", roots: doc.roots.map(shape) });
	expect(render(source).svg).toContain("pele-treemap");
	return doc;
}

it.each(official)("round-trips Pele sample %# with the same AST", source => {
	expect(official).toHaveLength(8);
	check(source);
});

it("models both gallery translations as two real groups with a total of 100", () => {
	const gallery = GALLERY2.find(item => item.type === "treemap-beta")!;
	expect(gallery.variants.length).toBeGreaterThan(0);
	for (const variant of gallery.variants) {
		for (const text of [variant.source, variant.sourceEn]) {
			const [root] = check(text).roots;
			expect(root.children.map(treemapTotal)).toEqual([35, 65]);
			expect(root.children.map(node => node.children.length)).toEqual([2, 2]);
			expect(treemapTotal(root)).toBe(100);
		}
	}
});

it("patches tokens independently and preserves mixed endings, opaque slots and quote style", () => {
	const source = "---\r\nconfig:\n  treemap:\r\n    showValues: false\n---\r\n%% note\n" +
		"treemap\r\ntitle Example\naccTitle: T\r\naccDescr {\n  \"not a node\"\r\n}\n" +
		"'A':::hot\r\n\t'X' , 1,000:::hot\n\t\"Y\": 0.35\r\n\nclassDef hot fill:red;\r\n";
	const doc = parseTreemap(source);
	expect(serializeTreemap(doc)).toBe(source);
	expect(doc.issues.map(x => x.line)).toEqual([8, 9, 10, 17]);
	expect(doc.definedClasses).toEqual(["hot"]);
	const [x, y] = doc.roots[0].children;
	x.name = "Men's";
	y.name = 'say "hi"';
	expect(serializeTreemap(doc)).toBe(source.replace("'X'", '"Men\'s"').replace('"Y"', "'say \"hi\"'"));
	x.value = 0.25;
	y.className = "_blue2";
	expect(serializeTreemap(doc)).toContain("\t\"Men's\" , 0.25:::hot\n\t'say \"hi\"': 0.35:::_blue2");
	applyTreemapAction(doc, x.id, "down", "New");
	const moved = serializeTreemap(doc);
	expect(moved).toContain("accDescr {\n  \"not a node\"\r\n}\n'A':::hot\r\n\t'say \"hi\"': 0.35:::_blue2\n");
	expect(moved.endsWith("\r\n\nclassDef hot fill:red;\r\n")).toBe(true);
});

it("keeps init, blank lines and comments silent, with tabs counted as one character", () => {
	const doc = check('treemap-beta\n%%{init: {"theme":"forest"}}%%\n\n"Root"\n\t"A": 2\n "B"\n  "C": 4');
	expect(doc.issues).toEqual([]);
	expect(doc.roots[0].children.map(node => node.name)).toEqual(["A", "B"]);
});

it("never pushes leaves even in the old gallery layout", () => {
	const doc = check('treemap\n"R"\n  "A": 35\n    "X": 10\n    "Y": 25');
	expect(doc.roots[0].children.map(node => node.name)).toEqual(["A", "X", "Y"]);
});

it.each(["Treemap", "TREEMAP-beta", "treemap beta", "treemap-beta2"])("rejects header %s", header => {
	expect(() => parseTreemap(header)).toThrow();
});

it.each(["other", '""', '"X": -1', '"X": 1e4', '"X" :::hot', '"X": 3 :::hot', '"X":::5a',
	'"X": 2 %% tail', '"X": 2 ', 'accDescr {\n"X"'])("rejects invalid syntax %s", line => {
	expect(() => parseTreemap("treemap\n" + line)).toThrow();
});

it("guards non-finite values and unquotable names", () => {
	for (const text of ["", "1,00", "9".repeat(400), "NaN", "-5", "1e-3"]) expect(validTreemapValue(text)).toBe(false);
	for (const text of [" ", "a\nb", "a\rb", "a'\"b"]) expect(validTreemapName(text)).toBe(false);
});

it.each(["child", "sibling"] as const)("creates the first root via %s and returns to an empty diagram", action => {
	const source = "treemap-beta\r\n%% keep\r\n";
	const doc = check(source);
	expect(canTreemapAction(doc, null, action)).toBe(true);
	expect(applyTreemapAction(doc, null, action, "New")).toBe("1");
	expect(serializeTreemap(doc)).toBe(source + '"New": 10\r\n');
	expect(applyTreemapAction(doc, "1", "delete", "New")).toBeNull();
	expect(serializeTreemap(doc)).toBe(source);
});

it.each(["0", "1,234.56", "0.00000001"])("promotes %s and preserves the class on the parent", raw => {
	const doc = parseTreemap('treemap\n"X": ' + raw + ":::hot");
	const id = applyTreemapAction(doc, "1", "child", "New")!;
	expect(serializeTreemap(doc)).toBe('treemap\n"X":::hot\n    "New": ' + (raw === "0" ? "10" : raw));
	expect(convertTreemapNode(doc, "1", "leaf")).toBeUndefined();
	applyTreemapAction(doc, id, "delete", "New");
	expect(serializeTreemap(doc)).toBe('treemap\n"X":::hot');
	expect(convertTreemapNode(doc, "1", "leaf")).toBe("1");
	expect(serializeTreemap(doc)).toBe('treemap\n"X": 10:::hot');
});

it("moves between roots, outdents to the top and refuses a leaf parent", () => {
	const doc = parseTreemap('treemap\n"A"\n  "X": 2\n"B": 3');
	const act = (action: "indent" | "outdent" | "up" | "down") => applyTreemapAction(doc, "3", action, "New");
	act("indent");
	expect(act("indent")).toBeUndefined();
	expect(serializeTreemap(doc)).toBe('treemap\n"A"\n  "X": 2\n  "B": 3');
	act("outdent");
	act("up");
	expect(serializeTreemap(doc)).toBe('treemap\n"B": 3\n"A"\n  "X": 2');
	act("down");
	expect(serializeTreemap(doc)).toBe(doc.source);
});

it("repairs only drifting prefixes after a move and leaves comments in place", () => {
	const doc = parseTreemap('treemap\n"A"\n     "X": 2\n%% anchor\n  "B"\n   "Y": 3\n"Keep"\n\t"Leaf": 1');
	applyTreemapAction(doc, "2", "down", "New");
	const text = serializeTreemap(doc);
	expect(text).toBe('treemap\n"A"\n  "B"\n%% anchor\n   "Y": 3\n  "X": 2\n"Keep"\n\t"Leaf": 1');
	check(text);
});

it("repairs deeper siblings when a former leaf becomes a section", () => {
	const doc = parseTreemap('treemap\n"X": 10\n    "Y": 3');
	convertTreemapNode(doc, "1", "section");
	expect(serializeTreemap(doc)).toBe('treemap\n"X"\n"Y": 3');
});
