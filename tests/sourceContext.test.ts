// @vitest-environment jsdom
import { parse, render } from "pele";
import { EditorView } from "@codemirror/view";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { setLang } from "../src/i18n";
import { guideFor } from "../src/syntaxGuides";
import { resolveContextGhostHint, sourceRows } from "../src/editor/sourceContext";
import { createSmartCodeEditor } from "../src/editor/smartCodeEditor";
import { testRuntime } from "./cm6Fixture";

beforeAll(() => {
	Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null, configurable: true });
});
afterEach(() => setLang("zh"));

function hint(source: string) {
	const lines = source.split(/\r?\n/);
	return resolveContextGhostHint(guideFor(source)!, lines, lines.length - 1);
}

it.each([
	["eventmodeling\ndata AddItem01 {\n  description: '}'\n  ", "price: number"],
	["classDiagram\nclass Invoice {\n  %% }\n", "+save()"],
	["erDiagram\nORDER ||--o{ PRODUCT : has\nORDER {\n", "PK|FK"],
	['stateDiagram-v2\nstate "Processing" as Outer {\nstate Inner {\n}\n', "<触发条件>"],
	["requirementDiagram\nfunctionalRequirement R1 {\n", "verifymethod"],
	["requirementDiagram\nelement Editor {\n", "docRef"],
	['C4Container\nSystem_Boundary(b, "System") {\n', "Component("],
	['flowchart TB\nsubgraph outer\nsubgraph nested\nA["end"]\nend\n', "用 end"],
	["eventmodeling\r\ndata Order {\r\n}\r\n%% comment\r\n\r\n", "data <数据卡名>"],
	["eventmodeling\ndata One {\n}\ntimeframe 02 event Paid\n", "timeframe"],
	["classDiagram\nclass Order {\n}\n", "class <类名>"],
	["erDiagram\nORDER {\n string id\n}\n", "<实体名>"],
	["requirementDiagram\nelement Editor {\n type: service\n}\n", "satisfies"],
	['C4Context\nBoundary(b, "App") {\n}\n', "Rel("],
])("resolves the nearest active or completed context for %s", (source, fragment) => {
	expect(hint(source)).toContain(fragment);
	setLang("en");
	expect(hint(source)).toMatch(/^Format:/);
	expect(hint(source)).not.toMatch(/\p{Script=Han}/u);
});

it("ignores comments, frontmatter, label punctuation, and ER cardinalities", () => {
	expect(hint("classDiagram\nclass Order {\n  +id: string")).toBeNull();
	expect(hint("erDiagram\nORDER ||--o{ ITEM : has\n")).not.toContain("PK|FK");
	expect(hint('flowchart LR\nA["subgraph X {"] --> B\n')).not.toContain("用 end");
	const lines = ["---", "data Header {", "---", "eventmodeling", "%% data Ignore {", ""];
	expect(sourceRows("eventmodeling", lines)[5].block).toBeUndefined();
});

it("prefills the first unresolved card above the caret, skipping definitions below it and duplicate references", () => {
	const source = [
		"eventmodeling", "%% timeframe 00 ui Home [[Hidden]]",
		"timeframe 01 command Save [[Used]]", "resetframe 02 event Saved [[Next]]",
		"timeframe 03 command Save [[Next]]", "timeframe 04 event Sent [[Later]]",
		"data Used {", "    price: number", "}",
	].join("\r\n");
	const card = guideFor(source)!.snippets[2];
	expect(card.keyword).toBe("data");
	const defaultName = card.fields![0].defaultValue!;
	expect(defaultName(source, 3)).toBe("");
	expect(defaultName(source, 4)).toBe("Next");
	expect(defaultName(source)).toBe("Next");
	const values = { name: "Used", field: "price", value: "number" };
	expect(card.build!(values, source).ok).toBe(false);
	expect(card.build!({ ...values, name: "Next", field: "bad:" }, source).ok).toBe(false);
});

it("completes an indented data keyword with field indentation and a column-one closing brace", () => {
	const source = "eventmodeling\ntimeframe 02 command AddItem [[CartItem]]\n    dat";
	const runtime = testRuntime();
	const completion = vi.spyOn(runtime.autocomplete, "autocompletion");
	const editor = createSmartCodeEditor(document.body, {
		value: source, runtime, guide: guideFor(source), onChange: vi.fn(),
	});
	try {
		const view = EditorView.findFromDOM(document.querySelector(".cm-content")!)!;
		const from = source.length - 3;
		const options = completion.mock.calls[0][0].override[0]({
			explicit: false, pos: source.length, matchBefore: () => ({ from, text: "dat" }),
		})!.options;
		const card = options.find(entry => entry.label === "data")!;
		card.apply(view, card, from, source.length);
		expect(editor.getValue()).toContain("\ndata CartItem {\n    description: ");
		expect(editor.getValue()).toMatch(/\n}$/);
		expect(render(editor.getValue()).svg).toContain("pele-em-data");
	} finally { editor.dispose(); }
});

it.each([true, false])("inserts a renderable data block at column one below an indented timeframe (CM6 %s)", cm => {
	const source = "eventmodeling\r\n    timeframe 02 command AddItem [[AddItem01]]";
	const guide = guideFor(source)!;
	const card = guide.snippets[2];
	const result = card.build!({ field: "description", value: "'说明'" }, source);
	if (!result.ok) throw new Error(result.error);
	const editor = createSmartCodeEditor(document.body, {
		value: source, guide, runtime: cm ? testRuntime() : null, onChange: vi.fn(),
	});
	try {
		editor.setValue(source, { cursorAtEnd: true });
		editor.insertSnippet(result.code, { asLine: true, literal: true });
		const text = editor.getValue();
		expect(text).toBe(source + "\r\ndata AddItem01 {\r\n    description: '说明'\r\n}");
		expect(parse(text)).toMatchObject({ boxes: [{ data: "description: '说明'" }] });
		expect(render(text).svg).toContain("pele-em-data");
	} finally { editor.dispose(); }
});
