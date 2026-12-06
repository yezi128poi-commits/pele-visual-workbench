import { describe, expect, it } from "vitest";
import { parse as peleParse } from "pele";
import { effectiveEdgeColor, parseFlowchart, serializeFlowchart, type GraphDoc } from "../src/model";
import * as ops from "../src/flow/ops";

const NL = String.fromCharCode(10);
const src = (...rows: string[]): string => rows.join(NL);
const edge = (doc: GraphDoc, from: string, to: string) => doc.edges.find((e) => e.from === from && e.to === to)!;

describe("edge heads", () => {
	it("parses arrow, cross, circle and bidirectional heads", () => {
		const doc = parseFlowchart(
			src("flowchart LR", "    A --> B", "    B --x C", "    C --o D", "    D x--x E", "    E o--o F"),
		);
		expect(edge(doc, "A", "B")).toMatchObject({ arrow: true });
		expect(edge(doc, "A", "B").head).toBeUndefined();
		expect(edge(doc, "B", "C")).toMatchObject({ arrow: false, head: "cross" });
		expect(edge(doc, "C", "D")).toMatchObject({ arrow: false, head: "circle" });
		expect(edge(doc, "D", "E")).toMatchObject({ head: "cross", bidirectional: true });
		expect(edge(doc, "E", "F")).toMatchObject({ head: "circle", bidirectional: true });
	});

	it("changes only the head and keeps bidirectionality", () => {
		const doc = parseFlowchart(src("flowchart LR", "    A x--x B", "    B --o C", "    C --- D"));
		const ab = edge(doc, "A", "B").key;
		const bc = edge(doc, "B", "C").key;
		const cd = edge(doc, "C", "D").key;

		expect(ops.setEdgeHead(doc, ab, "arrow")).toBe(true);
		expect(edge(doc, "A", "B")).toMatchObject({ arrow: true, bidirectional: true });
		expect(edge(doc, "A", "B").head).toBeUndefined();

		expect(ops.setEdgeHead(doc, bc, "cross")).toBe(true);
		expect(edge(doc, "B", "C")).toMatchObject({ arrow: false, head: "cross" });

		// A headless line cannot be bidirectional, and choosing "none" must clear the old direction.
		expect(ops.setEdgeBidirectional(doc, cd, true)).toBe(false);
		expect(ops.setEdgeHead(doc, ab, "none")).toBe(true);
		expect(edge(doc, "A", "B")).toMatchObject({ arrow: false });
		expect(edge(doc, "A", "B").head).toBeUndefined();
		expect(edge(doc, "A", "B").bidirectional).toBeUndefined();
	});

	it("round-trips every endpoint combination through Pele", () => {
		const doc = parseFlowchart(src("flowchart LR", "    A --> B", "    B --x C", "    C --o D", "    D x--x E", "    E o--o F"));
		expect(() => peleParse(serializeFlowchart(doc))).not.toThrow();
		const again = parseFlowchart(serializeFlowchart(doc));
		expect(again.edges.map((e) => [e.from, e.to, e.arrow, e.head, Boolean(e.bidirectional)])).toEqual([
			["A", "B", true, undefined, false],
			["B", "C", false, "cross", false],
			["C", "D", false, "circle", false],
			["D", "E", false, "cross", true],
			["E", "F", false, "circle", true],
		]);
	});
});

describe("edge colour", () => {
	const SRC = src(
		"flowchart TB",
		"    A --> B",
		"    B --> C",
		"    linkStyle 0 stroke:#ff0000",
	);

	it("reads a hand-written linkStyle as the inherited colour", () => {
		const doc = parseFlowchart(SRC);
		expect(doc.unknown).toEqual([]);
		expect(edge(doc, "A", "B")).toMatchObject({ sourceColor: "#ff0000" });
		expect(effectiveEdgeColor(edge(doc, "A", "B"))).toBe("#ff0000");
		expect(edge(doc, "B", "C").sourceColor).toBeUndefined();
	});

	it("writes a managed override without rewriting the source linkStyle", () => {
		const doc = parseFlowchart(SRC);
		const bc = edge(doc, "B", "C").key;
		expect(ops.setEdgeColor(doc, bc, "#00ff00")).toBe(true);
		const text = serializeFlowchart(doc);
		expect(text).toContain("linkStyle 0 stroke:#ff0000");
		expect(text).toContain("%% pele:color");
		expect(text).toContain("linkStyle 1 stroke:#00ff00");
		const parsed = peleParse(text) as unknown as { edges: Array<{ style: string[] }> };
		expect(parsed.edges[1].style).toContain("stroke:#00ff00");

		const again = parseFlowchart(text);
		expect(again.unknown).toEqual([]);
		expect(edge(again, "A", "B")).toMatchObject({ sourceColor: "#ff0000" });
		expect(edge(again, "B", "C")).toMatchObject({ color: "#00ff00" });
		expect(effectiveEdgeColor(edge(again, "B", "C"))).toBe("#00ff00");
	});

	it("falls back to the inherited colour when cleared", () => {
		const doc = parseFlowchart(SRC);
		const ab = edge(doc, "A", "B").key;
		ops.setEdgeColor(doc, ab, "#0000ff");
		const painted = parseFlowchart(serializeFlowchart(doc));
		expect(edge(painted, "A", "B").color).toBe("#0000ff");

		const ab2 = edge(painted, "A", "B").key;
		expect(ops.setEdgeColor(painted, ab2, undefined)).toBe(true);
		const text = serializeFlowchart(painted);
		expect(text).not.toContain("%% pele:color");
		expect(text).toContain("linkStyle 0 stroke:#ff0000");
		const plain = parseFlowchart(text);
		expect(edge(plain, "A", "B").color).toBeUndefined();
		expect(effectiveEdgeColor(edge(plain, "A", "B"))).toBe("#ff0000");
	});

	it("re-maps managed colours after deleting an earlier edge", () => {
		const doc = parseFlowchart(SRC);
		const bc = edge(doc, "B", "C").key;
		ops.setEdgeColor(doc, bc, "#00ff00");
		expect(ops.removeEdges(doc, [edge(doc, "A", "B").key])).toBe(true);
		const text = serializeFlowchart(doc);
		expect(text).not.toContain("linkStyle 1 stroke:#00ff00");
		expect(text).toContain("linkStyle 0 stroke:#00ff00");
		const again = parseFlowchart(text);
		expect(again.edges).toHaveLength(1);
		expect(edge(again, "B", "C").color).toBe("#00ff00");
	});

	it("keeps colour on the right edge after edge order changes", () => {
		const doc = parseFlowchart(SRC);
		const bc = edge(doc, "B", "C").key;
		ops.setEdgeColor(doc, bc, "#00ff00");
		doc.edges.unshift(doc.edges.pop()!);
		const text = serializeFlowchart(doc);
		// The serialized statement order still decides linkStyle numbering.
		expect(text).toContain("linkStyle 1 stroke:#00ff00");
		const again = parseFlowchart(text);
		expect(edge(again, "B", "C").color).toBe("#00ff00");
		expect(edge(again, "A", "B").color).toBeUndefined();
	});

	it("keeps the other declarations of a hand-written linkStyle", () => {
		const text = src("flowchart TB", "    A --> B", "    linkStyle 0 stroke:#ff0000,stroke-width:2,fill:none");
		const doc = parseFlowchart(text);
		const ab = edge(doc, "A", "B").key;
		ops.setEdgeColor(doc, ab, "#00ff00");
		const out = serializeFlowchart(doc);
		expect(out).toContain("linkStyle 0 stroke:#00ff00,stroke-width:2,fill:none");
		const parsed = peleParse(out) as unknown as { edges: Array<{ style: string[] }> };
		expect(parsed.edges[0].style).toContain("stroke:#00ff00");
		expect(parsed.edges[0].style).toContain("stroke-width:2");
		const again = parseFlowchart(out);
		expect(edge(again, "A", "B").sourceStyle).toBe("stroke:#ff0000,stroke-width:2,fill:none");
	});

	it("uses only the last non-managed linkStyle for the inherited style", () => {
		// Pele replaces a linkStyle entry wholesale; a later stroke-width must not
		// leave the earlier red showing in the inspector.
		const two = src("flowchart TB", "    A --> B", "    linkStyle 0 stroke:#ff0000", "    linkStyle 0 stroke-width:5");
		const doc = parseFlowchart(two);
		expect(edge(doc, "A", "B")).toMatchObject({ sourceStyle: "stroke-width:5" });
		expect(edge(doc, "A", "B").sourceColor).toBeUndefined();
		expect(effectiveEdgeColor(edge(doc, "A", "B"))).toBeUndefined();
		expect(serializeFlowchart(doc)).toBe(two);

		const later = src("flowchart TB", "    A --> B", "    linkStyle 0 stroke-width:5", "    linkStyle 0 stroke:#0000ff");
		const blue = parseFlowchart(later);
		expect(edge(blue, "A", "B").sourceStyle).toBe("stroke:#0000ff");
		expect(edge(blue, "A", "B").sourceColor).toBe("#0000ff");
		expect(effectiveEdgeColor(edge(blue, "A", "B"))).toBe("#0000ff");
	});

	it("lets a later non-managed linkStyle cancel an earlier managed colour", () => {
		const text = src(
			"flowchart TB",
			"    A --> B",
			"    %% pele:color",
			"    linkStyle 0 stroke:#00ff00",
			"    linkStyle 0 stroke-width:5",
		);
		const doc = parseFlowchart(text);
		expect(edge(doc, "A", "B").color).toBeUndefined();
		expect(edge(doc, "A", "B").sourceStyle).toBe("stroke-width:5");
		expect(effectiveEdgeColor(edge(doc, "A", "B"))).toBeUndefined();
		expect(serializeFlowchart(doc)).toBe(text);
	});

	it("supports linkStyle default", () => {
		const text = src("flowchart TB", "    A --> B", "    B --> C", "    linkStyle default stroke:#123456");
		const doc = parseFlowchart(text);
		expect(edge(doc, "A", "B").sourceColor).toBe("#123456");
		expect(edge(doc, "B", "C").sourceColor).toBe("#123456");
		expect(serializeFlowchart(doc)).toBe(text);
	});

	it("applies one linkStyle line to several indices", () => {
		const doc = parseFlowchart(src("flowchart TB", "    A --> B", "    B --> C", "    linkStyle 0,1 stroke:rgba(255,0,0,0.5)"));
		expect(edge(doc, "A", "B").sourceColor).toBe("rgba(255,0,0,0.5)");
		expect(edge(doc, "B", "C").sourceColor).toBe("rgba(255,0,0,0.5)");
		expect(serializeFlowchart(doc)).toBe(src("flowchart TB", "    A --> B", "    B --> C", "    linkStyle 0,1 stroke:rgba(255,0,0,0.5)"));
	});
});
