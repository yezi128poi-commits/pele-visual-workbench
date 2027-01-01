// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { parse, render } from "pele";
import { afterEach, beforeAll, expect, it } from "vitest";
import { GALLERY2 } from "../src/gallery2";
import { guideFor, syntaxGuides, withGuideComments } from "../src/syntaxGuides";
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
	validate("railroad-beta\n" + expandSnippet(railroad.snippets[0].code).text);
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
			validate(item.source + "\n" + text);
		}
	}
	expect(sources.size).toBeGreaterThanOrEqual(87);
}, 30000);
