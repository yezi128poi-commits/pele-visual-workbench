import { describe, expect, it } from "vitest";
import { isFlowchartSource, parseFlowchart, serializeFlowchart, serializeWithAnchors } from "../src/model";
import { addChild, cloneNode, connect, packSubgraph, removeEdges, removeNodes, renameNode, reverseEdge, setNodeStyle } from "../src/flow/ops";

const SRC = `flowchart TB
    behavior["行为"]
    normal["正常"]
    abnormal["异常"]
    behavior --> normal
    behavior --> abnormal
    style normal fill:#ffe3e3
`;

describe("parse / serialize", () => {
	it("detects flowchart headers only after a leading, closed frontmatter block", () => {
		expect(isFlowchartSource("\n%% setup\n---\ntitle: Demo\n---\n%% diagram\ngraph LR")).toBe(true);
		expect(isFlowchartSource("---\ntitle: Demo\nflowchart LR\n  A --> B")).toBe(false);
		expect(isFlowchartSource("sequenceDiagram\n---\ntitle: Demo\n---\nflowchart LR")).toBe(false);
	});

	it.each(["\n", "\r\n"])("round-trips the official flowchart and patches only the renamed node (%j)", (eol) => {
		const source = [
			"---",
			"config:",
			"  theme: default",
			"  look: classic",
			"  layout: dagre",
			"---",
			"flowchart LR",
			"  subgraph Client",
			"    UI[Web app]",
			"    Cache[(Local cache)]",
			"  end",
			"  subgraph Services",
			"    API[API gateway]",
			"    Auth[Auth service]",
			"    Orders[Order service]",
			"  end",
			"  subgraph Storage",
			"    DB[(Orders DB)]",
			"  end",
			"  UI --> API",
			"  UI --> Cache",
			"  API --> Auth",
			"  API --> Orders",
			"  Orders --> DB",
			"  Auth -. token .-> UI",
		].join(eol);
		const doc = parseFlowchart(source);
		expect(doc.unknown).toEqual([]);
		expect(serializeWithAnchors(doc).source).toBe(source);
		expect(renameNode(doc, "UI", "Client portal")).toBe(true);
		const result = serializeWithAnchors(doc);
		expect(result.source).toBe(source.replace("UI[Web app]", "UI[Client portal]"));
		const anchor = result.anchors["node:UI"];
		expect(result.source.slice(anchor.start, anchor.end)).toBe("    UI[Client portal]");
	});

	it("keeps YAML scalars and delimiter whitespace verbatim after editing a node", () => {
		const source = ["---  \r", "title: |", "  graph TB  \r", "  ---", "  %% pele:color", "--- \r", "flowchart LR", "  A[Old]", ""].join("\n");
		const doc = parseFlowchart(source);
		expect(doc.direction).toBe("LR");
		expect(renameNode(doc, "A", "New")).toBe(true);
		expect(serializeWithAnchors(doc).source).toBe(source.replace("A[Old]", "A[New]"));
	});

	it("keeps nodes, edges and raw style lines", () => {
		const doc = parseFlowchart(SRC);
		expect(doc.direction).toBe("TB");
		expect(doc.nodes.map((n) => n.id)).toEqual(["behavior", "normal", "abnormal"]);
		expect(doc.nodes[0].label).toBe("行为");
		expect(doc.edges).toHaveLength(2);
		expect(doc.nodes.find((n) => n.id === "normal")?.style).toMatchObject({ fill: "#ffe3e3" });
		expect(serializeFlowchart(doc)).toContain("style normal fill:#ffe3e3");
	});

	it("round-trips through serialization", () => {
		const doc = parseFlowchart(SRC);
		const again = parseFlowchart(serializeFlowchart(doc));
		expect(again.nodes.map((n) => n.id)).toEqual(doc.nodes.map((n) => n.id));
		expect(again.edges).toHaveLength(doc.edges.length);
	});

	it("parses edge labels and dashed / thick arrows", () => {
		const doc = parseFlowchart(`flowchart LR
    a -->|yes| b
    b -.-> c
    c ==> d
`);
		expect(doc.edges[0]).toMatchObject({ from: "a", to: "b", label: "yes", style: "solid", arrow: true });
		expect(doc.edges[1].style).toBe("dashed");
		expect(doc.edges[2].style).toBe("thick");
	});

	it("parses every shape delimiter Pele understands", () => {
		const doc = parseFlowchart(`flowchart TB
    a["A"]
    round("B")
    stadium(["C"])
    sub[["D"]]
    cyl[("E")]
    circ(("F"))
    dbl((("G")))
    flag>"H"]
    diam{"I"}
    hex{{"J"}}
    para[/"K"/]
    trap[/"M"\\]
`);
		const expected = [
			"rect",
			"round",
			"stadium",
			"subroutine",
			"cylinder",
			"circle",
			"doublecircle",
			"asymmetric",
			"diamond",
			"hexagon",
			"parallelogram",
			"trapezoid",
		];
		expect(doc.nodes.map((n) => n.shape)).toEqual(expected);
		const again = parseFlowchart(serializeFlowchart(doc));
		expect(again.nodes.map((n) => n.shape)).toEqual(expected);
	});

	it("keeps unquoted labels and inline edge targets", () => {
		const doc = parseFlowchart(`graph TD
    A[立克次体目 Rickettsiales] --> B[无形体科 Anaplasmataceae]
    A --> C[立克次体科 Rickettsiaceae]
`);
		expect(doc.nodes.find((n) => n.id === "A")?.label).toBe("立克次体目 Rickettsiales");
		expect(doc.nodes.find((n) => n.id === "B")?.label).toBe("无形体科 Anaplasmataceae");
		expect(doc.nodes.find((n) => n.id === "C")?.label).toBe("立克次体科 Rickettsiaceae");
		expect(doc.edges.map((e) => `${e.from}->${e.to}`)).toEqual(["A->B", "A->C"]);
	});

	it("packs many nodes into one subgraph", () => {
		const doc = parseFlowchart(`flowchart TB
    a["A"]
    b["B"]
    c["C"]
    a --> b
`);
		packSubgraph(doc, ["a", "b"]);
		expect(doc.groups[0].members).toEqual(["a", "b"]);
		expect(doc.nodes.find((n) => n.id === "c")?.label).toBe("C");
	});

	it("parses chained edges, fan-out and titled subgraphs", () => {
		const doc = parseFlowchart(`flowchart LR
    A --> B --> C
    A --> D & E
    subgraph one["分组"]
        C
    end
`);
		expect(doc.direction).toBe("LR");
		expect(doc.edges.map((e) => `${e.from}>${e.to}`)).toEqual(["A>B", "B>C", "A>D", "A>E"]);
		expect(doc.groups[0].title).toBe("分组");
		expect(doc.groups[0].members).toEqual(["C"]);
	});

	it("normalizes TD to TB", () => {
		expect(parseFlowchart("flowchart TD A --> B").direction).toBe("TB");
	});

	it("reads bidirectional and plain edges", () => {
		const doc = parseFlowchart(`flowchart LR
    a <--> b
    b --- c
    c <==> d
`);
		expect(doc.edges[0]).toMatchObject({ from: "a", to: "b", arrow: true, bidirectional: true });
		expect(doc.edges[1]).toMatchObject({ from: "b", to: "c", arrow: false });
		expect(doc.edges[2]).toMatchObject({ style: "thick", bidirectional: true });
	});

	it("reads subgraph membership", () => {
		const doc = parseFlowchart(`flowchart TB
    subgraph 阶段一
        a["A"]
        b["B"]
    end
    a --> c
`);
		expect(doc.groups[0].title).toBe("阶段一");
		expect(doc.groups[0].members).toEqual(["a", "b"]);
		expect(serializeFlowchart(doc)).toContain("subgraph 阶段一");
	});
});

describe("operations", () => {
	it("adds a child and an edge", () => {
		const doc = parseFlowchart(SRC);
		const id = addChild(doc, "normal", "新分支");
		expect(doc.nodes.find((n) => n.id === id)?.label).toBe("新分支");
		expect(doc.edges.some((e) => e.from === "normal" && e.to === id)).toBe(true);
	});

	it("connects nodes once and refuses self loops", () => {
		const doc = parseFlowchart(SRC);
		expect(connect(doc, "normal", "abnormal")).not.toBeNull();
		expect(connect(doc, "normal", "abnormal")).toBeNull();
		expect(connect(doc, "normal", "normal")).toBeNull();
	});

	it("removes a node and its edges", () => {
		const doc = parseFlowchart(SRC);
		removeNodes(doc, ["normal"]);
		expect(doc.nodes.some((n) => n.id === "normal")).toBe(false);
		expect(doc.edges.some((e) => e.to === "normal")).toBe(false);
	});

	it("renames without touching the id", () => {
		const doc = parseFlowchart(SRC);
		renameNode(doc, "abnormal", "异常行为");
		expect(doc.nodes.find((n) => n.id === "abnormal")?.label).toBe("异常行为");
		expect(serializeFlowchart(doc)).toContain('abnormal["异常行为"]');
	});

	it("clones a node with a fresh id", () => {
		const doc = parseFlowchart(SRC);
		const copy = cloneNode(doc, "normal");
		expect(copy).toBeTruthy();
		expect(doc.nodes.some((n) => n.id === copy && n.label.includes("副本"))).toBe(true);
	});

	it("reverses and removes edges", () => {
		const doc = parseFlowchart(SRC);
		const key = doc.edges.find((e) => e.from === "behavior" && e.to === "normal")!.key;
		expect(reverseEdge(doc, key)).toBe(true);
		expect(doc.edges.some((e) => e.from === "normal" && e.to === "behavior")).toBe(true);
		expect(removeEdges(doc, [key])).toBe(true);
		expect(doc.edges.some((e) => e.from === "normal")).toBe(false);
	});

	it("applies colour styles and drops them on reset", () => {
		const doc = parseFlowchart(SRC);
		setNodeStyle(doc, ["abnormal"], { fill: "#ffe3e3", stroke: "#e03131", color: "#5c0011", strokeWidth: 2 });
		const text = serializeFlowchart(doc);
		expect(text).toContain("style abnormal fill:#ffe3e3,stroke:#e03131,color:#5c0011,stroke-width:2px");
		setNodeStyle(doc, ["abnormal"], { fill: undefined, stroke: undefined, color: undefined, strokeWidth: undefined });
		expect(serializeFlowchart(doc)).not.toContain("style abnormal");
	});

	it("packs nodes into a subgraph", () => {
		const doc = parseFlowchart(SRC);
		const id = packSubgraph(doc, ["normal", "abnormal"], "分组");
		expect(doc.groups[0]).toMatchObject({ id, title: "分组", members: ["normal", "abnormal"] });
		expect(serializeFlowchart(doc)).toContain(`subgraph ${id}["分组"]`);
	});
});
