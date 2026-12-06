import { describe, expect, it } from "vitest";
import {
	canConvertToRoot,
	canSetNodeShape,
	isMarkdownLabel,
	mindmapNotation,
	parseMindmap,
	serializeMindmap,
	toIdNotation,
	toRootNotation,
} from "../src/mindmapModel";

const NL = String.fromCharCode(10);
const BT = String.fromCharCode(96);

function lines(...parts: string[]): string {
	return parts.join(NL);
}

function multilineLabel(one: string, two: string): string {
	return '"' + BT + one + NL + two + BT + '"';
}

describe("mindmap whole-diagram notation", () => {
	it("detects root, id and mixed notation by prefix and shape convention", () => {
		const root = parseMindmap(lines("mindmap", "  root((Hawaiʻi))", "    History", "    Nature"));
		expect(mindmapNotation(root)).toBe("root");

		const ids = parseMindmap(lines("mindmap", "  id1[Hawaiʻi]", "    id2[History]", "    id3[Nature]"));
		expect(mindmapNotation(ids)).toBe("id");

		const roundedIds = parseMindmap(lines("mindmap", "  id1((Hawaiʻi))", "    id2(History)", "    id3[Nature]"));
		expect(mindmapNotation(roundedIds)).toBe("mixed");

		const rootWithBox = parseMindmap(lines("mindmap", "  root[Hawaiʻi]", "    History"));
		expect(mindmapNotation(rootWithBox)).toBe("mixed");

		const mixed = parseMindmap(lines("mindmap", "  root((Hawaiʻi))", "    id2(History)", "    Nature"));
		expect(mindmapNotation(mixed)).toBe("mixed");
	});

	it("turns a root diagram into all-id boxes for every node", () => {
		const doc = parseMindmap(lines("mindmap", "  root((Hawaiʻi))", "    History", "      Old legends", "    Nature"));
		const result = toIdNotation(doc);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.changed).toBeGreaterThan(0);
		expect(serializeMindmap(doc)).toBe(
			lines(
				"mindmap",
				"  id1[Hawaiʻi]",
				"    id2[History]",
				"      id3[Old legends]",
				"    id4[Nature]",
			),
		);
		expect(mindmapNotation(doc)).toBe("id");
	});

	it("turns an id diagram into a circular root and bare children", () => {
		const doc = parseMindmap(
			lines("mindmap", "  id1[Hawaiʻi]", "    id2[History]", "      id3[Old legends]", "    id4[Nature]"),
		);
		expect(canConvertToRoot(doc)).toEqual({ ok: true });
		const result = toRootNotation(doc);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.changed).toBeGreaterThan(0);
		expect(serializeMindmap(doc)).toBe(
			lines("mindmap", "  root((Hawaiʻi))", "    History", "      Old legends", "    Nature"),
		);
		expect(mindmapNotation(doc)).toBe("root");
	});

	it("changes the root shape even when the source already uses root", () => {
		const doc = parseMindmap(lines("mindmap", "  root[根]", "    id2[甲]", "      id3[乙]"));
		const result = toRootNotation(doc);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(serializeMindmap(doc)).toBe(lines("mindmap", "  root((根))", "    甲", "      乙"));
	});

	it("keeps multiline Markdown labels rectangular in both conventions", () => {
		const label = multilineLabel("第一行", "第二行");
		const idDoc = parseMindmap(lines("mindmap", "  id1[根]", "    id2[" + label + "]"));
		expect(toRootNotation(idDoc).ok).toBe(true);
		expect(serializeMindmap(idDoc)).toBe(lines("mindmap", "  root((根))", "    [" + label + "]"));
		expect(isMarkdownLabel(idDoc.root.children[0])).toBe(true);
		expect(mindmapNotation(idDoc)).toBe("root");
	});

	it("preserves comments, directives, CRLF and indentation", () => {
		const source = lines(
			"mindmap",
			"  id1[根]",
			"    %% before a",
			"    id2[A]",
			"      ::icon(fa fa-star)",
			"      id3[A1]",
		).replace(/\n/g, "\r\n");
		const doc = parseMindmap(source);
		expect(toRootNotation(doc)).toEqual({ ok: true, changed: 6 });
		expect(serializeMindmap(doc)).toBe(
			lines(
				"mindmap",
				"  root((根))",
				"    %% before a",
				"    A",
				"      ::icon(fa fa-star)",
				"      A1",
			).replace(/\n/g, "\r\n"),
		);
		const again = parseMindmap(serializeMindmap(doc));
		expect(again.root.label).toBe("根");
		expect(again.root.children[0].directives).toEqual(["      ::icon(fa fa-star)"]);
	});

	it("falls back to rounded labels when a bare label would be ambiguous", () => {
		const doc = parseMindmap(lines("mindmap", "  id1[根]", "    id2((甲[))"));
		const result = toRootNotation(doc);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(serializeMindmap(doc)).toBe(lines("mindmap", "  root((根))", "    (甲[)"));
	});

	it("refuses unsafe labels before changing the source", () => {
		const doc = parseMindmap(lines("mindmap", "  id1[根]", "    id2[甲]"));
		doc.root.label = "根)";
		const result = toRootNotation(doc);
		expect(result.ok).toBe(false);
		expect(doc.root.prefix).toBe("id1");
		expect(doc.root.label).toBe("根)");
	});

	it("refuses a child whose label cannot be wrapped safely", () => {
		const doc = parseMindmap(lines("mindmap", "  id1[根]", "    id2[甲]"));
		const child = doc.root.children[0];
		child.prefix = "";
		child.open = "";
		child.close = "";
		child.label = "甲)";
		const result = toIdNotation(doc);
		expect(result.ok).toBe(false);
		expect(child.prefix).toBe("");
	});

	it("round-trips id boxes to root and back without losing labels or hierarchy", () => {
		const source = lines(
			"mindmap",
			"  id1[Hawaiʻi]",
			"    id2[History]",
			"      id3[Old legends]",
			"    id4[Nature]",
			"    id5[" + multilineLabel("第一行", "第二行") + "]",
		);
		const doc = parseMindmap(source);
		expect(toRootNotation(doc).ok).toBe(true);
		expect(toIdNotation(doc).ok).toBe(true);
		expect(serializeMindmap(doc)).toBe(source);
	});

	it("fills missing ids around existing ones", () => {
		const doc = parseMindmap(lines("mindmap", "  root[根]", "    id5[甲]", "      乙"));
		const result = toIdNotation(doc);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(serializeMindmap(doc)).toBe(lines("mindmap", "  id1[根]", "    id5[甲]", "      id2[乙]"));
	});

	it("is a no-op when the diagram already matches the target convention", () => {
		const root = parseMindmap(lines("mindmap", "  root((Hawaiʻi))", "    History"));
		expect(toRootNotation(root)).toEqual({ ok: true, changed: 0 });
		expect(toIdNotation(root).ok).toBe(true);

		const ids = parseMindmap(lines("mindmap", "  id1[Hawaiʻi]", "    id2[History]"));
		expect(toIdNotation(ids)).toEqual({ ok: true, changed: 0 });
		expect(toRootNotation(ids).ok).toBe(true);
	});

	it("does not allow a bare shape for labels with brackets", () => {
		const doc = parseMindmap(lines("mindmap", "  id1((甲[))"));
		expect(canSetNodeShape(doc.root, "none")).toMatchObject({ ok: false });
	});
});
