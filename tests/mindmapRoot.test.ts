import { describe, expect, it } from "vitest";
import {
	canPromoteToRoot,
	findNode,
	parseMindmap,
	promoteToRoot,
	serializeMindmap,
} from "../src/mindmapModel";

const NL = String.fromCharCode(10);

function labels(doc: ReturnType<typeof parseMindmap>): string[] {
	const out: string[] = [];
	const walk = (node: { label: string; children: unknown[] }): void => {
		out.push(node.label);
		for (const child of node.children) walk(child as { label: string; children: unknown[] });
	};
	walk(doc.root);
	return out;
}

describe("mindmap make root", () => {
	it("turns a direct child into the root and keeps every node", () => {
		const doc = parseMindmap(
			["mindmap", "  root[根]", "    a[A]", "      a1[A1]", "    b[B]"].join(NL),
		);
		const a = doc.root.children[0];
		expect(canPromoteToRoot(doc, a.id)).toBe(true);
		expect(promoteToRoot(doc, a.id)).toBe(true);
		expect(doc.root.label).toBe("A");
		expect(doc.root.prefix).toBe("a");
		expect(doc.root.children.map((node) => node.label)).toEqual(["根", "A1"]);
		expect(doc.root.children[0].children.map((node) => node.label)).toEqual(["B"]);
		expect(labels(doc).sort()).toEqual(["A", "A1", "B", "根"].sort());
		expect(serializeMindmap(doc)).toBe(
			["mindmap", "  a[A]", "    root[根]", "      b[B]", "    a1[A1]"].join(NL),
		);
	});

	it("re-roots a deep branch and keeps the other children in place", () => {
		const doc = parseMindmap(
			["mindmap", "  root[根]", "    a[A]", "      b[B]", "        c[C]", "        e[E]", "      d[D]"].join(NL),
		);
		const c = findNode(doc, doc.root.children[0].children[0].children[0].id);
		expect(c).not.toBeNull();
		expect(promoteToRoot(doc, c!.id)).toBe(true);
		expect(doc.root.label).toBe("C");
		expect(doc.root.children.map((node) => node.label)).toEqual(["B"]);
		expect(doc.root.children[0].children.map((node) => node.label)).toEqual(["A", "E"]);
		expect(doc.root.children[0].children[0].children.map((node) => node.label)).toEqual(["根", "D"]);
		expect(serializeMindmap(doc)).toBe(
			["mindmap", "  c[C]", "    b[B]", "      a[A]", "        root[根]", "        d[D]", "      e[E]"].join(NL),
		);
	});

	it("disables the current root and unknown ids", () => {
		const doc = parseMindmap(["mindmap", "  root[根]", "    a[A]"].join(NL));
		expect(canPromoteToRoot(doc, doc.root.id)).toBe(false);
		expect(promoteToRoot(doc, doc.root.id)).toBe(false);
		expect(canPromoteToRoot(doc, "missing")).toBe(false);
		expect(promoteToRoot(doc, "missing")).toBe(false);
	});

	it("moves comments, directives and indentation with their nodes", () => {
		const source = [
			"mindmap",
			"  root[根]",
			"    %% attached to root",
			"    a[A]",
			"      ::icon(fa fa-star)",
			"      a1[A1]",
		].join(NL);
		const doc = parseMindmap(source);
		const a = doc.root.children[0];
		expect(promoteToRoot(doc, a.id)).toBe(true);
		expect(doc.root.label).toBe("A");
		expect(doc.root.directives).toEqual(["    ::icon(fa fa-star)"]);
		expect(serializeMindmap(doc)).toBe(
			[
				"mindmap",
				"  a[A]",
				"    ::icon(fa fa-star)",
				"    root[根]",
				"      %% attached to root",
				"    a1[A1]",
			].join(NL),
		);
	});

	it("preserves CRLF and can be parsed again", () => {
		const source = ["mindmap", "  root[根]", "    a[A]", "      a1[A1]"].join("\r\n");
		const doc = parseMindmap(source);
		expect(promoteToRoot(doc, doc.root.children[0].id)).toBe(true);
		const out = serializeMindmap(doc);
		expect(out).toBe(["mindmap", "  a[A]", "    root[根]", "    a1[A1]"].join("\r\n"));
		const again = parseMindmap(out);
		expect(again.root.label).toBe("A");
		expect(again.root.children[0].label).toBe("根");
	});

	it("round-trips back to the original shape after undo-like promotion", () => {
		const doc = parseMindmap(["mindmap", "  root[根]", "    a[A]", "    b[B]"].join(NL));
		const a = doc.root.children[0];
		expect(promoteToRoot(doc, a.id)).toBe(true);
		const oldRoot = doc.root.children[0];
		expect(promoteToRoot(doc, oldRoot.id)).toBe(true);
		expect(serializeMindmap(doc)).toBe(
			["mindmap", "  root[根]", "    a[A]", "    b[B]"].join(NL),
		);
	});
});