import { describe, expect, it } from "vitest";
import {
	MIND_SHAPES,
	canSetNodeShape,
	nodeShape,
	parseMindmap,
	serializeMindmap,
	setNodeShape,
} from "../src/mindmapModel";

const NL = String.fromCharCode(10);

const SHAPES = [
	"mindmap",
	"  root[根]",
	"    a[矩形]",
	"    b(圆角)",
	"    c((圆形))",
	"    d)云形(",
	"    e))爆炸((",
	"    f{{六边形}}",
	"    g",
].join(NL);

describe("mindmap node shapes", () => {
	it("recognizes every canonical shape and no shape", () => {
		const doc = parseMindmap(SHAPES);
		expect(nodeShape(doc.root)).toBe("rect");
		expect(doc.root.children.map((node) => nodeShape(node))).toEqual([
			"rect",
			"rounded",
			"circle",
			"cloud",
			"bang",
			"hex",
			"none",
		]);
		expect(MIND_SHAPES.map((entry) => entry.shape)).toEqual([
			"none",
			"rect",
			"rounded",
			"circle",
			"cloud",
			"bang",
			"hex",
		]);
	});

	it("changes only the shape symbols and keeps labels, prefix and tree", () => {
		const source = [
			"mindmap",
			"  root[根]",
			"    a[矩形]",
			"      child[子级]",
			"        ::icon(fa fa-star)",
			"    b(圆角)",
		].join(NL);
		const doc = parseMindmap(source);
		const a = doc.root.children[0];
		expect(setNodeShape(a, "circle")).toBe(true);
		expect(a.prefix).toBe("a");
		expect(a.label).toBe("矩形");
		expect(nodeShape(a)).toBe("circle");
		expect(a.children[0].label).toBe("子级");
		expect(a.children[0].directives).toEqual(["        ::icon(fa fa-star)"]);
		expect(serializeMindmap(doc)).toBe(
			["mindmap", "  root[根]", "    a((矩形))", "      child[子级]", "        ::icon(fa fa-star)", "    b(圆角)"].join(NL),
		);
	});

	it("supports root and prefix-free nodes", () => {
		const doc = parseMindmap(["mindmap", "  root(根)", "    (无前缀圆角)"].join(NL));
		expect(setNodeShape(doc.root, "circle")).toBe(true);
		expect(setNodeShape(doc.root.children[0], "hex")).toBe(true);
		expect(serializeMindmap(doc)).toBe(["mindmap", "  root((根))", "    {{无前缀圆角}}"].join(NL));
	});

	it("removes shape symbols only when there is no id prefix", () => {
		const doc = parseMindmap(["mindmap", "  root", "    (圆角)", "    b(圆角)"].join(NL));
		const plain = doc.root.children[0];
		const prefixed = doc.root.children[1];
		expect(setNodeShape(plain, "none")).toBe(true);
		expect(nodeShape(plain)).toBe("none");
		expect(serializeMindmap(doc)).toContain("    圆角" + NL);
		expect(canSetNodeShape(prefixed, "none").ok).toBe(false);
		expect(setNodeShape(prefixed, "none")).toBe(false);
		expect(nodeShape(prefixed)).toBe("rounded");
	});

	it("treats multiline markdown labels as fixed rectangles", () => {
		const source = ["mindmap", '  root["`Root`"]', '    id2["`Line one', 'line two`"]'].join(NL);
		const doc = parseMindmap(source);
		const child = doc.root.children[0];
		expect(nodeShape(child)).toBe("rect");
		expect(canSetNodeShape(child, "circle").ok).toBe(false);
		expect(setNodeShape(child, "circle")).toBe(false);
		expect(setNodeShape(child, "rect")).toBe(true);
		expect(serializeMindmap(doc)).toBe(source);
	});

	it("keeps non-canonical but parseable shapes as custom until normalized", () => {
		const doc = parseMindmap(["mindmap", "  root", "    a((半开)"].join(NL));
		const a = doc.root.children[0];
		expect(nodeShape(a)).toBe("custom");
		expect(canSetNodeShape(a, "hex").ok).toBe(true);
		expect(setNodeShape(a, "hex")).toBe(true);
		expect(serializeMindmap(doc)).toContain("    a{{半开}}");
	});

	it("rejects shapes that would terminate the label early", () => {
		const doc = parseMindmap(["mindmap", "  root", "    a[x)]"].join(NL));
		const a = doc.root.children[0];
		expect(canSetNodeShape(a, "circle").ok).toBe(false);
		expect(setNodeShape(a, "circle")).toBe(false);
		expect(nodeShape(a)).toBe("rect");
	});

	it("rejects an empty label", () => {
		const doc = parseMindmap(["mindmap", "  root", "    a[ ]"].join(NL));
		const a = doc.root.children[0];
		expect(canSetNodeShape(a, "rounded").ok).toBe(false);
		expect(setNodeShape(a, "rounded")).toBe(false);
	});

	it("preserves CRLF when changing a shape", () => {
		const source = ["mindmap", "  root[根]", "    a[矩形]"].join("\r\n");
		const doc = parseMindmap(source);
		expect(setNodeShape(doc.root.children[0], "cloud")).toBe(true);
		expect(serializeMindmap(doc)).toBe(["mindmap", "  root[根]", "    a)矩形("].join("\r\n"));
	});
});
