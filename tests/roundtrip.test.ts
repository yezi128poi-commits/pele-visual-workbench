/**
 * Round-trip gate: parse → (edit) → serialize must mean the same diagram to
 * Pele itself. The oracle is the real `pele` parser (npm, same major as the
 * Obsidian 1.15 build), so these tests catch drift our own parser cannot see.
 */
import { describe, expect, it } from "vitest";
import { parse as peleParse } from "pele";
import { parseFlowchart, serializeFlowchart, serializeWithAnchors, snapshot, SubgraphSourceError, type GraphDoc } from "../src/model";
import * as ops from "../src/flow/ops";

const NL = String.fromCharCode(10);
const src = (...rows: string[]): string => rows.join(NL);

interface Meaning {
	dir: string;
	nodes: string[];
	edges: string[];
	groups: string[];
}

/** What Pele understands: labels, shapes, classes, styles, edges (in order) and subgraph membership. */
function meaning(text: string): Meaning {
	const m = peleParse(text) as unknown as {
		direction?: string;
		nodes: Map<string, { id: string; text: string; type?: string; classes: string[]; styles: string[] }>;
		edges: Array<{ start: string; end: string; type?: string; stroke?: string; text?: string; length?: number }>;
		subgraphs: Array<{ id: string; title: string; nodes: string[]; dir?: string }>;
	};
	return {
		dir: String(m.direction ?? ""),
		nodes: [...m.nodes.values()]
			.map((n) => `${n.id}|${n.text}|${n.type ?? ""}|${[...n.classes].sort().join(",")}|${[...n.styles].sort().join(";")}`)
			.sort(),
		edges: m.edges.map((e) => `${e.start}>${e.end}|${e.type}|${e.stroke}|${e.length ?? 1}|${e.text ?? ""}`),
		groups: m.subgraphs.map((g) => `${g.id}|${g.title}|${g.dir ?? ""}|${[...g.nodes].sort().join(",")}`).sort(),
	};
}

function roundTrip(text: string, edit?: (doc: GraphDoc) => void): string {
	const doc = parseFlowchart(text);
	edit?.(doc);
	return serializeFlowchart(doc);
}

const CORPUS: Record<string, string> = {
	basic: src("flowchart TB", '    A["开始"] --> B["结束"]'),
	comments: src("flowchart TB", "    %% 头部注释", "    A --> B", "    %% 尾部注释"),
	classDef: src("flowchart TB", "    A --> B", "    classDef hot fill:#f00", "    class A hot"),
	subgraphEdgesOnly: src("flowchart TB", "    subgraph S1 [组一]", "        direction LR", "        A --> B", "    end", "    C --> A"),
	subgraphId: src("flowchart TB", "    subgraph s1 [组一]", "        A", "    end", "    s1 --> B"),
	nested: src("flowchart TB", "    subgraph p [外]", "        subgraph c [内]", "            A", "        end", "        B", "    end", "    A --> B"),
	shorthandClass: src("flowchart TB", "    A:::hot --> B", "    classDef hot fill:#f00"),
	linkStyle: src("flowchart TB", "    A --> B", "    B --> C", "    linkStyle 0 stroke:red"),
	duplicateEdges: src("flowchart TB", "    A --> B", "    A -.->|再试| B"),
	textEdges: src("flowchart TB", "    A -- 是 --> B", "    A -. 否 .-> C", "    A == 粗 ==> D"),
	heads: src("flowchart TB", "    A --x B", "    A --o C", "    A <--> D", "    A ~~~ E", "    A ---> F", "    A --- G"),
	click: src("flowchart TB", "    A --> B", '    click A "https://example.com"'),
	unicodeIds: src("flowchart LR", "    开始 --> 结束", "    my-node --> a.b"),
	chainFan: src("flowchart LR", "    A --> B --> C", "    A --> D & E"),
	oneLiner: src("graph TD; A-->B; B-->C"),
	semicolons: src("flowchart TB", "    A-->B; B-->C"),
	quotes: src("flowchart TB", '    A["他说 &quot;好&quot;"] --> B["a<br/>b"]'),
	styleBeforeNode: src("flowchart TB", "    style A fill:#f00,font-size:20px", "    A --> B"),
	frontmatter: src("---", "title: 测试", "---", "flowchart TB", "    A --> B"),
	shapes: src(
		"flowchart TB",
		'    a["A"]',
		'    b("B")',
		'    c(["C"])',
		'    d[["D"]]',
		'    e[("E")]',
		'    f(("F"))',
		'    g((("G")))',
		'    h>"H"]',
		'    i{"I"}',
		'    j{{"J"}}',
		'    k[/"K"/]',
		'    l[\\"L"\\]',
		'    m[/"M"\\]',
		'    n[\\"N"/]',
	),
};

describe("verbatim when untouched", () => {
	for (const [name, text] of Object.entries(CORPUS)) {
		it(name, () => {
			expect(roundTrip(text)).toBe(text);
		});
	}
});

describe("same meaning after a no-op edit cycle", () => {
	for (const [name, text] of Object.entries(CORPUS)) {
		it(name, () => {
			// Rename and rename back forces the patch path without changing meaning.
			const out = roundTrip(text, (doc) => {
				const first = doc.nodes[0];
				if (!first) return;
				const label = first.label;
				ops.renameNode(doc, first.id, label + "x");
				ops.renameNode(doc, first.id, label);
			});
			expect(meaning(out)).toEqual(meaning(text));
		});
	}
});

/** Lines that differ between two texts (order-insensitive multiset diff). */
function changedLines(a: string, b: string): { removed: string[]; added: string[] } {
	const left = a.split(NL);
	const right = b.split(NL);
	const removed = left.filter((l) => !right.includes(l));
	const added = right.filter((l) => !left.includes(l));
	return { removed, added };
}

const FIG1 = src(
	"flowchart TB",
	'    behavior["行为"]',
	'    normal["正常"]',
	'    abnormal["异常"]',
	'    see_table["内科学v9-c11-表1"]',
	"    %% 分类",
	"    behavior --> abnormal",
	"    behavior --> normal",
	"    abnormal --> see_table",
	"    class see_table xref,internal-link",
	"    classDef xref fill:#fff4e6",
	"    style behavior fill:#ebfbee,stroke:#2f9e44",
);

describe("edits stay local and mean what was asked", () => {
	it("rename touches one line", () => {
		const out = roundTrip(FIG1, (d) => ops.renameNode(d, "normal", "正常行为"));
		expect(changedLines(FIG1, out)).toEqual({ removed: ['    normal["正常"]'], added: ['    normal["正常行为"]'] });
	});

	it("delete edge removes only that line", () => {
		const out = roundTrip(FIG1, (d) => ops.removeEdges(d, [d.edges.find((e) => e.to === "normal")!.key]));
		expect(changedLines(FIG1, out)).toEqual({ removed: ["    behavior --> normal"], added: [] });
	});

	it("delete node drops its lines, keeps comments and classDef", () => {
		const out = roundTrip(FIG1, (d) => ops.removeNodes(d, ["see_table"]));
		expect(out).toContain("    %% 分类");
		expect(out).toContain("    classDef xref fill:#fff4e6");
		expect(out).not.toContain("see_table");
		expect(meaning(out).edges).toHaveLength(2);
	});

	it("new edge and child land before the class/style block", () => {
		const out = roundTrip(FIG1, (d) => {
			ops.connect(d, "normal", "abnormal");
			ops.addChild(d, "normal", "期望行为");
		});
		const rows = out.split(NL);
		expect(rows.indexOf("    normal --> abnormal")).toBeLessThan(rows.indexOf("    class see_table xref,internal-link"));
		expect(meaning(out).edges).toHaveLength(5);
		expect(out).toContain('"期望行为"');
	});

	it("a new child of a top-level node is a two-line insert (no fallback rewrite)", () => {
		const out = roundTrip(FIG1, (d) => ops.addChild(d, "abnormal", "新"));
		const diff = changedLines(FIG1, out);
		expect(diff.removed).toEqual([]);
		expect(diff.added).toEqual(['    n5["新"]', "    abnormal --> n5"]);
	});

	it("packing top-level nodes only adds a subgraph block", () => {
		const out = roundTrip(FIG1, (d) => ops.packSubgraph(d, ["normal", "abnormal"], "分类"));
		const diff = changedLines(FIG1, out);
		expect(diff.removed).toEqual([]);
		expect(diff.added).toEqual(['    subgraph sg1["分类"]', "        normal", "        abnormal", "    end"]);
	});

	it("style change rewrites one style line", () => {
		const out = roundTrip(FIG1, (d) => ops.setNodeStyle(d, ["behavior"], { fill: "#ffe3e3" }));
		const diff = changedLines(FIG1, out);
		expect(diff.removed).toEqual(["    style behavior fill:#ebfbee,stroke:#2f9e44"]);
		expect(diff.added).toEqual(["    style behavior fill:#ffe3e3,stroke:#2f9e44"]);
	});

	it("unlink keeps other classes", () => {
		const out = roundTrip(FIG1, (d) => ops.clearNodeLink(d, "see_table"));
		expect(meaning(out).nodes.find((n) => n.startsWith("see_table|"))).toContain("|xref|");
		expect(out).not.toContain("internal-link");
	});

	it("direction change rewrites the header only", () => {
		const out = roundTrip(FIG1, (d) => ops.setDirection(d, "LR"));
		expect(changedLines(FIG1, out)).toEqual({ removed: ["flowchart TB"], added: ["flowchart LR"] });
	});

	it("edits on duplicate edges hit the right one and keep linkStyle aligned", () => {
		const text = src("flowchart TB", "    A --> B", "    A -.->|再试| B", "    B --> C", "    linkStyle 2 stroke:red");
		const out = roundTrip(text, (d) => ops.removeEdges(d, [d.edges[0].key]));
		expect(out).toContain("A -.->|再试| B");
		expect(out).toContain("linkStyle 1 stroke:red");
		expect(meaning(out).edges).toEqual(meaning(src("flowchart TB", "    A -.->|再试| B", "    B --> C")).edges);
	});

	it("removing a chained edge splits the chain but keeps the rest", () => {
		const text = src("flowchart LR", '    A["甲"] --> B["乙"] --> C["丙"]');
		const out = roundTrip(text, (d) => ops.removeEdges(d, [d.edges[0].key]));
		const m = meaning(out);
		expect(m.edges).toEqual(["B>C|arrow_point|normal|1|"]);
		expect(m.nodes.map((n) => n.split("|").slice(0, 2).join("|"))).toEqual(["A|甲", "B|乙", "C|丙"]);
	});

	it("packing nodes that sit in an existing subgraph nests the new one", () => {
		const text = src("flowchart TB", "    subgraph s1 [组一]", "        A --> B", "        C", "    end");
		const out = roundTrip(text, (d) => ops.packSubgraph(d, ["A", "B"], "内层"));
		const groups = meaning(out).groups;
		expect(groups).toContain("s1|组一||C,sg2");
		expect(groups).toContain("sg2|内层||A,B");
	});

	it("creates a nested subgraph around one node without rewriting unrelated source", () => {
		const text = src(
			"flowchart TB",
			"    %% outer comment stays in place",
			"    subgraph outer [外层]",
			"        A --> B",
			"        %% keep beside C",
			"        C",
			"    end",
			"    D --> A",
		);
		const doc = parseFlowchart(text);
		const group = ops.packSubgraph(doc, ["A"], "单节点组");
		expect(group).toBe("sg2");
		doc.groups.find((item) => item.id === group)!.direction = "LR";
		const out = serializeWithAnchors(doc, true).source;
		expect(snapshot(parseFlowchart(out))).toEqual(snapshot(doc));
		expect(out).toContain("        subgraph sg2[\"单节点组\"]\n            direction LR\n            A\n        end");
		expect(out).toContain("        A --> B");
		expect(out).toContain("        %% keep beside C\n        C");
		expect(out).toContain("    D --> A");
		expect(meaning(out).groups).toContain("sg2|单节点组|LR|A");
	});

	it("moves a nested subgraph as a local block and preserves unrelated physical rows", () => {
		const text = src(
			"---", "title: Keep", "---", "flowchart LR", "    subgraph left [Left]", "        A",
			"        %% attached", "        subgraph child [Child]", "            direction LR", "            B", "        end",
			"    end", "", "    subgraph right [Right]", "        C", "    end", "    B-->D;  D-->A", "",
		).split(NL).join("\r\n");
		const doc = parseFlowchart(text);
		expect(ops.moveSubgraph(doc, "child", "right")).toBe(true);
		expect(ops.moveSubgraph(doc, "right", "child")).toBe(false);
		const out = serializeWithAnchors(doc, true).source;
		const block = ["        %% attached", "        subgraph child [Child]", "            direction LR", "            B", "        end", ""].join("\r\n");
		expect(out).toBe(text.replace(block, "").replace("        C\r\n", `        C\r\n${block}`));
		expect(meaning(out).groups).toContain("right|Right||C,child");
	});

	it("moves an edge-linked node out of a nested group and remaps edge styles", () => {
		const text = src("flowchart LR", "    subgraph outer [Outer]", "        subgraph child [Child]", "            A --> B", "        end", "        C", "    end", "    D-->E", "    linkStyle 0 stroke:red");
		const doc = parseFlowchart(text);
		expect(ops.moveNodesToGroup(doc, ["A"], "outer")).toBe(true);
		const out = serializeWithAnchors(doc, true).source;
		expect(out).toContain("        subgraph child [Child]\n            B\n        end");
		expect(out).toContain("        A --> B");
		expect(out).toContain("    D-->E\n    linkStyle 0 stroke:red");
		expect(meaning(out).groups).toContain("child|Child||B");
		expect(meaning(out).groups).toContain("outer|Outer||A,C,child");
	});

	it("rejects local subgraph edits when a moved node shares a physical statement row", () => {
		const text = src("flowchart LR", "    subgraph left [Left]", "        A; B", "    end", "    subgraph right [Right]", "        C", "    end");
		const doc = parseFlowchart(text);
		ops.moveNodesToGroup(doc, ["A"], "right");
		expect(() => serializeWithAnchors(doc, true)).toThrow(new SubgraphSourceError(3));
		expect(serializeFlowchart(parseFlowchart(text))).toBe(text);
	});

	it("creates and edits subgraphs at three nesting levels", () => {
		const text = src("flowchart TB", "    subgraph outer [外层]", "        A", "    end");
		const out = roundTrip(text, (doc) => {
			const second = ops.packSubgraph(doc, ["A"], "中层");
			const third = ops.packSubgraph(doc, ["A"], "内层");
			doc.groups.find((group) => group.id === third)!.direction = "RL";
			expect(second).toBe("sg2");
			expect(third).toBe("sg3");
		});
		expect(meaning(out).groups).toContain("sg2|中层||sg3");
		expect(meaning(out).groups).toContain("sg3|内层|RL|A");
		expect(out).toContain("            subgraph sg3[\"内层\"]\n                direction RL\n                A\n            end");
	});

	it("unpacking keeps members and drops only the subgraph", () => {
		const text = src("flowchart TB", "    subgraph s1 [组一]", "        A --> B", "    end", "    B --> C");
		const out = roundTrip(text, (d) => ops.unpackSubgraph(d, "s1"));
		expect(meaning(out).groups).toEqual([]);
		expect(meaning(out).edges).toHaveLength(2);
	});

	it("child of a grouped node joins the group", () => {
		const text = src("flowchart TB", "    subgraph s1 [组一]", "        A --> B", "    end");
		const out = roundTrip(text, (d) => ops.addChild(d, "B", "新"));
		expect(meaning(out).groups[0]).toMatch(/^s1\|组一\|\|A,B,n\d+$/);
	});

	it("subgraph direction survives edits inside the group", () => {
		const text = CORPUS.subgraphEdgesOnly;
		const out = roundTrip(text, (d) => ops.renameNode(d, "A", "改名"));
		expect(meaning(out).groups).toEqual(meaning(text).groups);
	});

	it("shorthand classes survive a rename", () => {
		const out = roundTrip(CORPUS.shorthandClass, (d) => ops.renameNode(d, "A", "热"));
		expect(meaning(out).nodes[0]).toBe("A|热|square|hot|");
	});

	it("text-form edge labels are preserved when another edge changes", () => {
		const out = roundTrip(CORPUS.textEdges, (d) => ops.removeEdges(d, [d.edges[2].key]));
		expect(out).toContain("A -- 是 --> B");
		expect(out).toContain("A -. 否 .-> C");
	});

	it("canonical output for documents built from scratch is valid Pele", () => {
		const doc = parseFlowchart("flowchart TB");
		const a = ops.addRoot(doc, '带 "引号" 的节点');
		const b = ops.addChild(doc, a, "子");
		ops.packSubgraph(doc, [b], "分组 一");
		const out = serializeFlowchart(doc);
		expect(() => peleParse(out)).not.toThrow();
		expect(meaning(out).groups[0]).toMatch(/\|分组 一\|\|n2$/);
	});
});
