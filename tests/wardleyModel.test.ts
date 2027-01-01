import { readFileSync } from "node:fs";
import { parse as peleParse, render } from "pele";
import { describe, expect, it } from "vitest";
import {
	WardleyUnsupportedError,
	cloneWardleyDraft,
	parseWardley,
	validateWardleyDraft,
	wardleyDraft,
	wardleyDraftEqual,
	serializeWardley,
} from "../src/wardleyModel";

const corpus: string[] = JSON.parse(readFileSync(new URL("./fixtures/wardley-corpus.json", import.meta.url), "utf8"));

describe("Wardley corpus", () => {
	it("round-trips all 19 upstream samples including advanced syntax byte for byte", () => {
		expect(corpus).toHaveLength(19);
		for (const source of corpus) {
			const doc = parseWardley(source);
			const result = serializeWardley(doc, wardleyDraft(doc));
			expect(result).toBe(source);
			expect(() => peleParse(result)).not.toThrow();
			expect(render(result).svg).toContain("pele-wardley");
		}
	});

	it("keeps edited coordinates parseable by Pele", () => {
		const source2 = "wardley-beta\ncomponent A [0.50, 0.800]\ncomponent B [0.20, 0.30]\nA -> B\n";
		const doc = parseWardley(source2);
		const draft = wardleyDraft(doc);
		draft.nodes[0].visibility = 1.04;
		const out = serializeWardley(doc, draft);
		expect(() => peleParse(out)).not.toThrow();
	});

	it.each([10, 15, 16, 18])("preserves read-only syntax and physical ranges in sample %i", index => {
		const source = corpus[index].replace(/\n/g, "\r\n");
		const doc = parseWardley(source);
		expect(doc.readOnlyBlocks.length).toBeGreaterThan(0);
		for (const block of doc.readOnlyBlocks) {
			expect(block.readOnly).toBe(true);
			expect(block.raw).toBe(source.split("\r\n").slice(block.line - 1, block.endLine).join("\r\n"));
		}
		const draft = wardleyDraft(doc);
		draft.title = "Edited";
		const edited = serializeWardley(doc, draft);
		expect(edited).toBe(source.replace(doc.title, "Edited"));
		expect(render(edited).svg).toContain("pele-wardley");
	});

	it("locks the pipeline parent and excludes its nested components from the editable draft", () => {
		const doc = parseWardley(corpus[10]);
		const draft = wardleyDraft(doc);
		expect(draft.nodes).toHaveLength(1);
		expect(draft.nodes[0]).toMatchObject({ name: "Database", readOnly: true });
		draft.nodes[0].name = "Other";
		expect(() => serializeWardley(doc, draft)).toThrow(/只读/);
		draft.nodes = [];
		expect(() => serializeWardley(doc, draft)).toThrow(/只读/);
		expect(() => parseWardley(corpus[10].replace("}", ""))).toThrow(WardleyUnsupportedError);
	});

	it("preserves pipeline references and mixed line endings when editing another node", () => {
		const source = 'wardley-beta\r\ncomponent DB [0.4, 0.5]\npipeline DB {\r\n  component SQL [0.7]\n} %% end\r\nDB -> SQL\nevolve DB_SQL 0.8\ncomponent API [0.1, 0.2]';
		const doc = parseWardley(source);
		expect(doc.readOnlyBlocks.map(block => block.kind)).toEqual(["pipeline", "link", "evolve"]);
		const draft = wardleyDraft(doc);
		expect(serializeWardley(doc, draft)).toBe(source);
		draft.nodes[1].evolution = 30;
		const result = serializeWardley(doc, draft);
		expect(result).toBe(source.replace("0.2]", "0.3]"));
		expect(render(result).svg).toContain("DB_SQL");
	});

	it("keeps coordinates editable for a normal node referenced by a read-only link", () => {
		const source = corpus[10] + "component API [0.5, 0.2]\nAPI -> Database_NoSQL\n";
		const doc = parseWardley(source);
		const draft = wardleyDraft(doc);
		const api = draft.nodes[1];
		expect(api.nameLocked).toBe(true);
		api.evolution = 40;
		expect(serializeWardley(doc, draft)).toBe(source.replace("0.2]", "0.4]"));
		api.name = "Other";
		expect(() => serializeWardley(doc, draft)).toThrow(/只读/);
	});
});

describe("Wardley draft fidelity", () => {
	const source = [
		"---",
		"config:",
		"  theme: default",
		"---",
		"wardley-beta",
		"title Tea Shop",
		"accTitle: 茶铺价值链",
		"accDescr {",
		"  两行描述",
		"  第二行",
		"}",
		"evolution Genesis@0.3 -> Custom@0.7 -> Product@1.0",
		"anchor Business [0.95, 0.63] %% 业务",
		"component Cup of Tea [0.79, 0.61] label [10, -4] (build)",
		"component Kettle [0.43, 0.35] (buy) (inertia)",
		"Business -> Cup of Tea",
		"Cup of Tea +'热水'> Kettle",
		"evolve Kettle 0.62",
		"note \"标准电源\" [0.30, 0.49]",
		"",
	].join("\n");

	it("returns the original source for an untouched draft", () => {
		const doc = parseWardley(source);
		expect(serializeWardley(doc, wardleyDraft(doc))).toBe(source);
	});

	it("preserves CRLF, frontmatter and attached comments", () => {
		const crlf = source.split("\n").join("\r\n");
		const doc = parseWardley(crlf);
		expect(doc.eol).toBe("\r\n");
		expect(serializeWardley(doc, wardleyDraft(doc))).toBe(crlf);
	});

	it("rewrites only the changed node row and keeps its label and suffix", () => {
		const doc = parseWardley(source);
		const draft = wardleyDraft(doc);
		const tea = draft.nodes.find((node) => node.name === "Cup of Tea")!;
		tea.visibility = 80;
		const out = serializeWardley(doc, draft);
		expect(out).toContain("component Cup of Tea [0.8, 0.61] label [10, -4] (build)");
		expect(out).toContain("component Kettle [0.43, 0.35] (buy) (inertia)");
		expect(out.split("\n").length).toBe(source.split("\n").length);
	});

	it("renames a node and every link/evolve reference in one draft", () => {
		const doc = parseWardley(source);
		const draft = wardleyDraft(doc);
		draft.nodes.find((node) => node.name === "Kettle")!.name = "Electric Kettle";
		for (const link of draft.links) {
			if (link.from === "Kettle") link.from = "Electric Kettle";
			if (link.to === "Kettle") link.to = "Electric Kettle";
		}
		for (const evolve of draft.evolves) if (evolve.component === "Kettle") evolve.component = "Electric Kettle";
		const out = serializeWardley(doc, draft);
		expect(out).toContain("component Electric Kettle [0.43, 0.35]");
		expect(out).toContain("Cup of Tea +'热水'> Electric Kettle");
		expect(out).toContain("evolve Electric Kettle 0.62");
		expect(out).not.toContain("component Kettle ");
	});

	it("keeps quoted Chinese names quoted and bare Cup of Tea bare on rename", () => {
		const doc = parseWardley(source);
		const draft = wardleyDraft(doc);
		draft.nodes.find((node) => node.name === "Cup of Tea")!.name = "茶";
		for (const link of draft.links) {
			if (link.from === "Cup of Tea") link.from = "茶";
			if (link.to === "Cup of Tea") link.to = "茶";
		}
		const out = serializeWardley(doc, draft);
		expect(out).toContain('component "茶" [0.79, 0.61]');
		expect(out).toContain('"茶" +\'热水\'> Kettle');
	});

	it("writes 1% and 1.04% without collapsing to 1.0", () => {
		const percent = "wardley-beta\ncomponent A [1.04, 0.50]\ncomponent B [0.20, 0.30]\nA -> B\n";
		const doc = parseWardley(percent);
		const draft = wardleyDraft(doc);
		draft.nodes[0].visibility = 1;
		draft.nodes[0].evolution = 1.04;
		draft.nodes[0].evolutionStyle = "percent";
		const out = serializeWardley(doc, draft);
		expect(out).toContain("component A [0.01, 1.04]");
		const again = parseWardley(out);
		expect(again.nodes[0].visibility).toBe(1);
		expect(again.nodes[0].evolution).toBe(1.04);
	});

	it("keeps the untouched axis token when only one axis changes", () => {
		const source2 = "wardley-beta\ncomponent A [0.50, 0.800]\ncomponent B [0.20, 0.30]\nA -> B\n";
		const doc = parseWardley(source2);
		const draft = wardleyDraft(doc);
		draft.nodes[0].visibility = 1.04;
		const out = serializeWardley(doc, draft);
		expect(out).toContain("component A [0.0104, 0.800]");
	});

	it("serializes dashed and flow combinations, then reparses them", () => {
		const links = "wardley-beta\ncomponent A [0.5, 0.5]\ncomponent B [0.2, 0.3]\nA -.-> B\nA +> B\nA +< B\nA +<> B\n";
		const doc = parseWardley(links);
		const draft = wardleyDraft(doc);
		draft.links[0].dashed = true;
		draft.links[0].flow = "none";
		draft.links[1].dashed = true;
		draft.links[1].flow = "forward";
		draft.links[2].dashed = true;
		draft.links[2].flow = "backward";
		draft.links[3].dashed = true;
		draft.links[3].flow = "both";
		const out = serializeWardley(doc, draft);
		expect(out).toContain("A -.-> B");
		expect(out).toContain("A +> -.-> B");
		expect(out).toContain("A +< -.-> B");
		expect(out).toContain("A +<> -.-> B");
		expect(() => peleParse(out)).not.toThrow();
		const again = parseWardley(out);
		expect(again.links.map((link) => [link.dashed, link.flow])).toEqual([
			[true, "none"], [true, "forward"], [true, "backward"], [true, "both"],
		]);
	});

	it("rejects duplicate names, missing endpoints, and missing evolve targets", () => {
		expect(() => parseWardley("wardley-beta\ncomponent A [0.5, 0.5]\ncomponent A [0.4, 0.4]\n")).toThrow(/重名/);
		expect(() => parseWardley("wardley-beta\ncomponent A [0.5, 0.5]\nA -> B\n")).toThrow(/终点不存在/);
		expect(() => parseWardley("wardley-beta\ncomponent A [0.5, 0.5]\nevolve B 0.6\n")).toThrow(/组件不存在/);
	});

	it("reports partial and non-increasing stage boundaries", () => {
		expect(() => parseWardley("wardley-beta\nevolution Genesis@0.3 -> Custom -> Product\n")).toThrow(/全部提供/);
		expect(() => parseWardley("wardley-beta\nevolution Genesis@0.3 -> Custom@0.2 -> Product@1.0\n")).toThrow(/严格递增/);
		expect(() => parseWardley("wardley-beta\nevolution Genesis@0.3 -> Custom@0.7 -> Product@0.9\n")).toThrow(/最后一项/);
	});

	it("validates stage edits before serializing", () => {
		const doc = parseWardley("wardley-beta\nevolution Genesis -> Custom -> Product\ncomponent A [0.5, 0.5]\n");
		const draft = wardleyDraft(doc);
		draft.stages[0].boundary = 0.3;
		const issues = validateWardleyDraft(draft);
		expect(issues.some((issue) => issue.message.includes("全部提供"))).toBe(true);
		expect(() => serializeWardley(doc, draft)).toThrow(/全部提供/);
	});

	it("parses corpus coordinates into the 0–100 internal scale", () => {
		const doc = parseWardley(corpus[0]);
		expect(doc.nodes[0]).toMatchObject({ name: "Business", visibility: 95, evolution: 63 });
		expect(doc.nodes[1]).toMatchObject({ name: "Cup of Tea", visibility: 79, evolution: 61 });
	});

	it("edits note text and one coordinate without touching the other token", () => {
		const source2 = "wardley-beta\ncomponent A [0.50, 0.50]\nnote \"标准电源\" [0.30, 0.49]\n";
		const doc = parseWardley(source2);
		const draft = wardleyDraft(doc);
		draft.notes[0].text = "新说明";
		draft.notes[0].visibility = 40;
		const out = serializeWardley(doc, draft);
		expect(out).toContain('note "新说明" [0.4, 0.49]');
		const again = parseWardley(out);
		expect(again.notes[0]).toMatchObject({ text: "新说明", visibility: 40, evolution: 49 });
	});

	it("edits an evolve target in the same fraction style", () => {
		const source2 = "wardley-beta\ncomponent A [0.50, 0.50]\nevolve A 0.62\n";
		const doc = parseWardley(source2);
		const draft = wardleyDraft(doc);
		draft.evolves[0].target = 75;
		const out = serializeWardley(doc, draft);
		expect(out).toContain("evolve A 0.75");
		expect(parseWardley(out).evolves[0].target).toBe(75);
	});

	it("adds title, accessibility text, and stages before the first node", () => {
		const source2 = "wardley-beta\ncomponent A [0.50, 0.50]\n";
		const doc = parseWardley(source2);
		const draft = wardleyDraft(doc);
		draft.title = "新增标题";
		draft.accTitle = "无障碍";
		draft.accDescr = "单行描述";
		draft.stages = [
			{ id: "stage-new-1", name: "Genesis", secondName: "", boundary: 0.3 },
			{ id: "stage-new-2", name: "Product", secondName: "", boundary: 1.0 },
		];
		const out = serializeWardley(doc, draft);
		expect(out).toContain("title 新增标题");
		expect(out).toContain("accTitle: 无障碍");
		expect(out).toContain("accDescr: 单行描述");
		expect(out).toContain("evolution Genesis@0.3 -> Product@1.0");
		expect(out.indexOf("evolution Genesis")).toBeLessThan(out.indexOf("component A"));
	});

	it("appends a new node and link and keeps the final newline", () => {
		const source2 = "wardley-beta\ncomponent A [0.50, 0.50]\n";
		const doc = parseWardley(source2);
		const draft = wardleyDraft(doc);
		draft.nodes.push({
			id: "component-new", kind: "component", name: "B", visibility: 80, evolution: 20,
			visibilityStyle: "fraction", evolutionStyle: "fraction", inertia: false,
		});
		draft.links.push({ id: "link-new", from: "A", to: "B", dashed: false, flow: "none", label: "" });
		const out = serializeWardley(doc, draft);
		expect(out).toContain("component B [0.8, 0.2]");
		expect(out).toContain("A -> B");
		expect(out.endsWith("\n")).toBe(true);
		const again = parseWardley(out);
		expect(again.nodes.map((node) => node.name)).toEqual(["A", "B"]);
		expect(again.links).toHaveLength(1);
	});

	it("deletes a node together with its attached comment", () => {
		const source2 = "wardley-beta\n%% A 的注释\ncomponent A [0.50, 0.50]\ncomponent B [0.20, 0.20]\n";
		const doc = parseWardley(source2);
		const draft = wardleyDraft(doc);
		draft.nodes = draft.nodes.filter((node) => node.name !== "A");
		const out = serializeWardley(doc, draft);
		expect(out).not.toContain("A 的注释");
		expect(out).not.toContain("component A ");
		expect(out).toContain("component B [0.20, 0.20]");
	});

	it("parses a labelled flow arrow and rejects a double label", () => {
		const doc = parseWardley("wardley-beta\ncomponent A [0.50, 0.50]\ncomponent B [0.20, 0.20]\nA +'备份'> B\n");
		expect(doc.links[0]).toMatchObject({ flow: "forward", label: "备份", dashed: false, labelStyle: "arrow" });
		const draft = wardleyDraft(doc);
		draft.links[0].label = "备份 2";
		const out = serializeWardley(doc, draft);
		expect(out).toContain("A +'备份 2'> B");
		expect(out).not.toContain("; 备份 2");
		expect(parseWardley(out).links[0].label).toBe("备份 2");
		expect(() => parseWardley("wardley-beta\ncomponent A [0.50, 0.50]\ncomponent B [0.20, 0.20]\nA +'备份'> B; 行尾\n")).toThrow(/同时使用/);
	});

	it("rejects anchor strategy/inertia and comments in link labels", () => {
		const anchorDoc = parseWardley("wardley-beta\nanchor A [0.50, 0.50]\n");
		const anchorDraft = wardleyDraft(anchorDoc);
		anchorDraft.nodes[0].strategy = "build";
		expect(validateWardleyDraft(anchorDraft).some((issue) => issue.message.includes("anchor 不支持"))).toBe(true);

		const linkDoc = parseWardley("wardley-beta\ncomponent A [0.50, 0.50]\ncomponent B [0.20, 0.20]\nA -> B\n");
		const linkDraft = wardleyDraft(linkDoc);
		linkDraft.links[0].label = "bad %% label";
		expect(validateWardleyDraft(linkDraft).some((issue) => issue.message.includes("%%"))).toBe(true);
	});

	it("reads indented title, accTitle and accDescr into the draft", () => {
		const input = [
			"wardley-beta",
			"    title 支付系统 验收",
			"    accTitle: 无障碍标题",
			"    accDescr: 一行描述",
			"    component A [0.50, 0.50]",
		];
		const doc = parseWardley(input.join("\n"));
		expect(doc.title).toBe("支付系统 验收");
		expect(doc.accTitle).toBe("无障碍标题");
		expect(doc.accDescr).toBe("一行描述");
		expect(serializeWardley(doc, wardleyDraft(doc))).toBe(input.join("\n"));
		const draft = wardleyDraft(doc);
		draft.title = "新标题";
		const out = serializeWardley(doc, draft);
		expect(out).toContain("    title 新标题");
		expect(out).toContain("    accTitle: 无障碍标题");
		expect(out).toContain("    accDescr: 一行描述");
	});

	it("keeps an unchanged draft deeply equal after clone and edit isolation", () => {
		const doc = parseWardley(source);
		const original = wardleyDraft(doc);
		const copy = cloneWardleyDraft(original);
		copy.nodes[0].name = "Changed";
		expect(wardleyDraftEqual(original, wardleyDraft(doc))).toBe(true);
		expect(original.nodes[0].name).not.toBe("Changed");
	});

	it("serializes dual-label evolution stages with boundary before the second name", () => {
		const dual = [
			"wardley-beta",
			"evolution Genesis@0.25 / Concept -> Custom@0.5 / Build -> Product@0.75 / Buy -> Commodity@1.0 / Utility",
			"component A [0.50, 0.50]",
		].join("\n");
		const doc = parseWardley(dual);
		expect(serializeWardley(doc, wardleyDraft(doc))).toBe(dual);

		const plain = [
			"wardley-beta",
			"evolution Genesis / Concept -> Custom / Build -> Product / Buy -> Commodity / Utility",
			"component A [0.50, 0.50]",
		].join("\n");
		const plainDoc = parseWardley(plain);
		const draft = wardleyDraft(plainDoc);
		draft.stages[0].boundary = 0.25;
		draft.stages[1].boundary = 0.5;
		draft.stages[2].boundary = 0.75;
		draft.stages[3].boundary = 1.0;
		const out = serializeWardley(plainDoc, draft);
		expect(out).toContain(
			"evolution Genesis@0.25 / Concept -> Custom@0.5 / Build -> Product@0.75 / Buy -> Commodity@1.0 / Utility",
		);
		expect(() => parseWardley(out)).not.toThrow();
		expect(() => peleParse(out)).not.toThrow();
	});
});
