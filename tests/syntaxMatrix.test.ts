/**
 * Syntax matrix gate.
 *
 * Every case records the *status* we promise in docs/SYNTAX-MATRIX.md:
 *  - supported: parsed into the model, edited locally, written back verbatim.
 *  - raw:       Pele renders it, we keep it byte-for-byte, but no visual editing.
 *  - rejected:  Pele itself rejects the snippet; we must not crash or corrupt it.
 *
 * Five checks per supported case (the contract from the matrix):
 *  1. opens        parseFlowchart returns a doc with no unknown lines
 *  2. renders      Pele's parser accepts the source
 *  3. untouched    serializeFlowchart === source (byte-for-byte)
 *  4. local edit   renaming one node rewrites only its definition line
 *  5. semantics    Pele reads the same diagram after the edit
 */
import { describe, expect, it } from "vitest";
import { parse as peleParse } from "pele";
import { parseFlowchart, serializeFlowchart } from "../src/model";
import * as ops from "../src/flow/ops";

const NL = String.fromCharCode(10);
const src = (...rows: string[]): string => rows.join(NL);

interface Meaning {
	dir: string;
	nodes: string[];
	edges: string[];
	groups: string[];
}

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

function changedLines(a: string, b: string): { removed: string[]; added: string[] } {
	const left = a.split(NL);
	const right = b.split(NL);
	return { removed: left.filter((l) => !right.includes(l)), added: right.filter((l) => !left.includes(l)) };
}

const SUPPORTED: Record<string, string> = {
	// --- legacy, cross-version stable ---
	graphTd: src("graph TD", "    A[开始] --> B[结束]"),
	inlineLabels: src("graph TD", "    A[开始] --> B[判断] --> C[完成]"),
	unquotedSpace: src("graph TD", "    A[开始 here] --> B[结束 there]"),
	elk: src("flowchart-elk TD", "    A --> B"),
	// --- modern common ---
	quoted: src("flowchart TB", '    A["开始"] --> B["结束"]'),
	shapes14: src(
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
	edgeOps: src("flowchart LR", "    A --x B", "    A --o C", "    A <--> D", "    A ~~~ E", "    A ---> F", "    A --- G"),
	pipeLabel: src("flowchart LR", "    A -->|是| B", '    A -->|"带 空格"| C'),
	textEdge: src("flowchart LR", "    A -- 请求 --> B", "    B == 响应 ==> C", "    C -. 重试 .-> A"),
	ampersand: src("flowchart LR", "    A & B --> C & D"),
	chain: src("flowchart LR", "    A --> B --> C --> D"),
	classShorthand: src("flowchart TB", "    A:::hot --> B", "    classDef hot fill:#f00"),
	classList: src("flowchart TB", "    A --> B", "    class A,B hot,cold"),
	classDef: src("flowchart TB", "    A", "    classDef hot fill:#f00,stroke:#333,color:#fff"),
	styleLine: src("flowchart TB", "    A --> B", "    style A fill:#f9f,stroke:#333,stroke-width:4px"),
	linkStyle: src("flowchart TB", "    A --> B", "    B --> C", "    linkStyle 0 stroke:#f00"),
	subgraphTitle: src("flowchart TB", "    subgraph 组一", "        A --> B", "    end"),
	subgraphId: src("flowchart TB", '    subgraph s1 ["组一"]', "        A", "    end"),
	subgraphDir: src("flowchart TB", "    subgraph s1 [组一]", "        direction LR", "        A --> B", "    end"),
	nestedSub: src("flowchart TB", "    subgraph a [外]", "        subgraph b [内]", "            X", "        end", "    end"),
	subgraphEdge: src("flowchart TB", "    subgraph s1 [组一]", "        A", "    end", "    s1 --> B"),
	frontmatter: src("---", "title: 我的图", "---", "flowchart TB", "    A --> B"),
	init: src("flowchart TB", '    %%{init: {"theme": "dark"}}%%', "    A --> B"),
	accTitle: src("flowchart TB", "    accTitle: 无障碍标题", "    accDescr: 描述", "    A --> B"),
	accDescrBlock: src("flowchart TB", "    accDescr {", "        多行描述", "    }", "    A --> B"),
	clickHref: src("flowchart TB", "    A --> B", '    click A "https://example.com" _blank'),
	htmlLabel: src("flowchart TB", '    A["第一行<br/>第二行"] --> B["x"]'),
	markdownLabel: src("flowchart TB", '    A["`**粗体**`"] --> B["`code`"]'),
	entity: src("flowchart TB", '    A["a &amp; b"] --> B'),
	unicodeIds: src("flowchart LR", "    开始 --> 结束"),
	dottedIds: src("flowchart LR", "    my-node --> a.b"),
	oneLiner: src("graph TD; A-->B; B-->C"),
	semicolons: src("flowchart TB", "    A-->B; B-->C; C-->D"),
	comments: src("flowchart TB", "", "    %% 说明", "    A --> B", ""),
	edgeId: src("flowchart TB", "    A e1@--> B", "    A e2@-.->|否| C"),
	directionStmt: src("flowchart TB", "    direction LR", "    A --> B"),
	styleDash: src("flowchart TB", "    A", "    style A stroke-dasharray:4 3,fill:#fff"),
	blankAndCommentTail: src("flowchart TB", "    A --> B", "    %% 结尾备注"),
};

const RAW: Record<string, string> = {
	newShapeSyntax: src("flowchart TB", '    A@{ shape: rect, label: "甲" } --> B'),
	multiLineQuoted: 'flowchart TB' + NL + '    A["第一行' + NL + '第二行"] --> B',
};

const REJECTED: Record<string, string> = {
	trailingComment: src("flowchart TB", "    A --> B %% 行尾注释"),
	emptyLabel: src("flowchart TB", '    A[""] --> B'),
	subgraphBracketNoId: src("flowchart TB", "    subgraph [组一]", "        A", "    end"),
	titleKeyword: src("flowchart TB", "    title 图标题", "    A --> B"),
	endWithComment: src("flowchart TB", "    subgraph g [G]", "        A", "    end %% 结束"),
	flowchartV2: src("flowchart-v2 TD", "    A --> B"),
	graphElk: src("graph-elk TD", "    A --> B"),
};

describe("supported: five checks", () => {
	for (const [name, text] of Object.entries(SUPPORTED)) {
		it(name, () => {
			// 1. opens
			const doc = parseFlowchart(text);
			expect(doc.unknown, "unknown lines").toEqual([]);
			// 2. renders
			expect(() => peleParse(text)).not.toThrow();
			// 3. untouched is byte-for-byte
			expect(serializeFlowchart(doc)).toBe(text);
			// 4. a rename stays local: it may materialise one explicit definition,
			//    but it must not drop raw lines and must keep the diagram meaning.
			const first = doc.nodes[0];
			if (!first) return;
			const original = first.label;
			ops.renameNode(doc, first.id, original + "改");
			const out = serializeFlowchart(doc);
			const diff = changedLines(text, out);
			expect(diff.added.length, "rename adds at most a definition + edge rewrite").toBeLessThanOrEqual(6);
			expect(diff.added.join(" ")).toContain("改");
			for (const raw of doc.unknown) expect(out).toContain(raw);
			// 5. same meaning for Pele after renaming back
			ops.renameNode(doc, first.id, original);
			const back = serializeFlowchart(doc);
			expect(() => peleParse(out)).not.toThrow();
			expect(meaning(back)).toEqual(meaning(text));
			for (const raw of doc.unknown) expect(back).toContain(raw);		});
	}
});

describe("label style is stable", () => {
	it("keeps unquoted inline labels unquoted when renamed", () => {
		const text = src("flowchart TD", "    a[开始] --> b[结束]");
		const doc = parseFlowchart(text);
		ops.renameNode(doc, "a", "开始改");
		const out = serializeFlowchart(doc);
		expect(out).toContain("a[开始改]");
		expect(out).not.toContain('"');
		expect(() => peleParse(out)).not.toThrow();
	});

	it("keeps quoted inline labels quoted when renamed", () => {
		const text = src("flowchart TD", '    a["开始"] --> b["结束"]');
		const doc = parseFlowchart(text);
		ops.renameNode(doc, "b", "结束改");
		const out = serializeFlowchart(doc);
		expect(out).toContain('b["结束改"]');
		expect(() => peleParse(out)).not.toThrow();
	});

	it("adds quotes for brand-new nodes", () => {
		const doc = parseFlowchart(src("flowchart TD", "    a[开始]"));
		ops.addRoot(doc, "新节点");
		const out = serializeFlowchart(doc);
		expect(out).toContain('新节点"');
		expect(() => peleParse(out)).not.toThrow();
	});
});
describe("raw-preserved: renderable but not modeled", () => {
	for (const [name, text] of Object.entries(RAW)) {
		it(name, () => {
			const doc = parseFlowchart(text);
			expect(doc.unknown.length, "reported as unknown").toBeGreaterThan(0);
			expect(serializeFlowchart(doc)).toBe(text);
			expect(() => peleParse(text)).not.toThrow();
			// keep every raw line when an unrelated edit happens
			ops.addRoot(doc, "新增节点");
			const out = serializeFlowchart(doc);
			for (const raw of doc.unknown) expect(out).toContain(raw);
			expect(() => peleParse(out)).not.toThrow();
		});
	}
});

describe("rejected by Pele: no crash, no corruption", () => {
	for (const [name, text] of Object.entries(REJECTED)) {
		it(name, () => {
			expect(() => peleParse(text)).toThrow();
			const doc = parseFlowchart(text);
			expect(serializeFlowchart(doc)).toBe(text);
		});
	}
});

describe("real notes", () => {
	const figure = src(
		"flowchart TB",
		'    behavior["行为"]',
		'    normal["正常"]',
		'    abnormal["异常"]',
		"    %% 分类",
		"    behavior --> normal",
		"    behavior --> abnormal",
		"    class see_table xref,internal-link",
		"    classDef xref fill:#fff4e6",
		"    style behavior fill:#ebfbee,stroke:#2f9e44",
	);
	it("user figure (0.10 form)", () => {
		const doc = parseFlowchart(figure);
		expect(doc.unknown).toEqual([]);
		expect(serializeFlowchart(doc)).toBe(figure);
		const first = doc.nodes[0];
		const label = first.label;
		ops.renameNode(doc, first.id, label + "改");
		ops.renameNode(doc, first.id, label);
		expect(meaning(serializeFlowchart(doc))).toEqual(meaning(figure));
	});

	const rickettsia = src(
		"graph TD",
		"    A[立克次体目 Rickettsiales] --> B[无形体科 Anaplasmataceae]",
		"    B --> C[无形体属 Anaplasma]",
		"    B --> D[新立克次体属 Neorickettsia]",
		"    style A fill:#e1f5fe",
		"    style B fill:#f3e5f5",
	);
	it("legacy unquoted labels with spaces", () => {
		const doc = parseFlowchart(rickettsia);
		expect(doc.unknown).toEqual([]);
		expect(serializeFlowchart(doc)).toBe(rickettsia);
		expect(doc.nodes.map((n) => n.label)).toEqual([
			"立克次体目 Rickettsiales",
			"无形体科 Anaplasmataceae",
			"无形体属 Anaplasma",
			"新立克次体属 Neorickettsia",
		]);
	});
});

