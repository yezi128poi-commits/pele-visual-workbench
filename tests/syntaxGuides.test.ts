// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { parse, render } from "pele";
import { afterEach, beforeAll, expect, it } from "vitest";
import { GALLERY2, resolveTemplateSource } from "../src/gallery2";
import { guideFor, syntaxGuides, withGuideComments } from "../src/syntaxGuides";
import { syntaxWizards } from "../src/syntaxWizards";
import { expandSnippet } from "../src/editor/smartCodeEditor";
import { setLang } from "../src/i18n";

beforeAll(() => {
	Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null, configurable: true });
});
afterEach(() => setLang("zh"));

function validate(source: string) {
	expect(parse(source).type, source).toBeTruthy();
	expect(render(source).svg, source).toContain("<svg");
}

it("resolves all official headers and aliases after comments and frontmatter", () => {
	const examples = readFileSync("docs/samples/官方示例.md", "utf8").split("```mermaid").slice(1);
	expect(examples.length).toBeGreaterThan(32);
	for (const example of examples) expect(guideFor(example.split("```")[0]), example).not.toBeNull();
	expect(guideFor("%% start\n---\ntitle: Demo\n---\n%% title\ngraph LR")?.kind).toBe("flowchart");
	expect(guideFor("graphical")).toBeNull();
	expect(syntaxGuides()).toHaveLength(32);
	const indentTree = "treeView-beta\nsrc/\n    a.ts";
	for (const snippet of guideFor(indentTree)!.snippets) validate(indentTree + "\n" + expandSnippet(snippet.code).text);
	const railroad = guideFor("railroad-beta")!;
	for (const snippet of railroad.snippets) validate("railroad-beta\n" + expandSnippet(snippet.code).text);
});

it.each(["zh", "en"] as const)("renders every %s guided variant and snippet in its diagram context", lang => {
	setLang(lang);
	const sources = new Set<string>();
	for (const item of GALLERY2) {
		const guide = guideFor(item.source)!;
		expect(guide.kind).toBe(item.type);
		expect(guide.snippets.length).toBeGreaterThan(0);
		expect(guide.lineHints.length).toBeGreaterThan(0);
		if (lang === "en") expect(guide.summary).not.toMatch(/[\u4e00-\u9fff]/);
		for (const variant of item.variants) {
			for (const source of [variant.source, variant.sourceEn]) {
				sources.add(source);
				const annotated = withGuideComments(source);
				expect(annotated).toContain("%% " + guide.summary);
				expect(guideFor(annotated)?.kind).toBe(item.type);
				validate(annotated);
			}
		}
		for (const snippet of guide.snippets) {
			const { text } = expandSnippet(snippet.code);
			expect(text).not.toContain("${");
			validate(resolveTemplateSource(item) + "\n" + text);
		}
	}
	expect(sources.size).toBeGreaterThanOrEqual(87);
}, 30000);

it("generates unique EventModeling IDs and appends Packet bits", () => {
	setLang("zh");
	const event = syntaxWizards().eventmodeling[0];
	const source = "eventmodeling\ntimeframe 01 ui CartUI\nresetframe 04 event Reset";
	const id = event.fields!.find(field => field.key === "id")!;
	expect(id.defaultValue?.(source)).toBe("05");
	const result = event.build!({ id: "05", type: "event", name: "库存变更", view: "Inventory" }, source);
	expect(result.ok && result.code).toBe('    timeframe 05 event Step05 [[Inventory]] "库存变更"');
	if (result.ok) validate(source + "\n" + result.code);
	expect(event.build!({ id: "01", type: "event", name: "Saved", view: "" }, source).ok).toBe(false);

	const packet = syntaxWizards().packet[0];
	const packetSource = 'packet\n0-15: "Source"\n16-31: "Destination"\n32-63: "Sequence"';
	expect(packet.fields!.find(field => field.key === "start")!.defaultValue?.(packetSource)).toBe("64");
	const field = packet.build!({ start: "64", width: "32", name: "Flags" }, packetSource);
	expect(field.ok && field.code).toBe('64-95: "Flags"');
	if (field.ok) validate(packetSource + "\n" + field.code);
});

it("localizes Sankey examples, placeholders and templates without changing node IDs", () => {
	const item = GALLERY2.find(entry => entry.type === "sankey")!;
	for (const lang of ["zh", "en"] as const) {
		setLang(lang);
		const source = resolveTemplateSource(item);
		const example = lang === "zh" ? "广告,访问,100" : "Ads,Visits,100";
		const flow = guideFor(source)!.snippets[0];
		expect(source).toContain(lang === "zh" ? "预算,人力,40" : "Budget,Staff,40");
		expect(flow.fields!.map(field => field.placeholder)).toEqual(example.split(","));
		expect(flow.code.trim()).toBe(example);
		expect(withGuideComments(source)).toContain(example);
		validate("sankey\n" + example);
	}
});

it("round-trips Unicode and CSV quotes through the Sankey wizard and Pele", () => {
	const flow = syntaxWizards().sankey[0];
	const from = '广告,"推荐"';
	const to = "访问,🔔日本語";
	const valid = flow.build!({ from, to, value: "12.5" }, "sankey");
	expect(valid.ok && valid.code).toBe('    "广告,""推荐""","访问,🔔日本語",12.5');
	if (valid.ok) {
		const text = "sankey\n" + valid.code;
		expect(parse(text)).toMatchObject({ nodes: [{ id: from }, { id: to }] });
		validate(text);
	}
	for (const value of ["", "0", "-1", "NaN", "1e999", "0xff", "1人"]) {
		expect(flow.build!({ from, to, value }, "sankey").ok).toBe(false);
	}
	for (const missing of ["from", "to"]) {
		expect(flow.build!({ from, to, value: "1", [missing]: "  " }, "sankey").ok).toBe(false);
	}
});
