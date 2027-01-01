import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { createPeleStreamToken, peleTokens } from "../src/editor/peleTokens";

function tokens(text: string) {
	return peleTokens(text).map(({ from, to, color }) => [text.slice(from, to), color]);
}

it("separates node IDs, labels, quotes, delimiters and arrows", () => {
	expect(tokens("flowchart LR")).toEqual([["flowchart", "keyword"], ["LR", "constant"]]);
	expect(tokens('  NodeA["Display Label"] --> NodeB(提交)')).toEqual([
		["NodeA", "id"], ["[", "punctuation"], ['"', "punctuation"], ["Display Label", "string"],
		['"', "punctuation"], ["]", "punctuation"], ["-->", "punctuation"],
		["NodeB", "id"], ["(", "punctuation"], ["提交", "string"], [")", "punctuation"],
	]);
	expect(tokens("api:R --> L:db")).toEqual([
		["api", "id"], [":", "punctuation"], ["R", "constant"], ["-->", "punctuation"],
		["L", "constant"], [":", "punctuation"], ["db", "id"],
	]);
	expect(tokens("risk: high")).toEqual([["risk", "id"], [":", "punctuation"], ["high", "constant"]]);
	expect(tokens("A@{ shape: input }")).toContainEqual(["shape", "id"]);
	expect(tokens("A->>B: 提交申请")).toContainEqual(["提交申请", "string"]);
	expect(tokens("timeframe 01 event Step01 %% note")).toEqual([
		["timeframe", "keyword"], ["01", "number"], ["event", "constant"], ["Step01", "id"], ["%% note", "comment"],
	]);
	expect(tokens("0-15 0.75 100")).toEqual([["0-15", "number"], ["0.75", "number"], ["100", "number"]]);
});

it("advances StreamLanguage over the same token boundaries as the viewport decorations", () => {
	const read = createPeleStreamToken();
	const stream = { string: "  timeframe 01 ui Order [订单] ## hint", pos: 0 };
	const tags = [];
	while (stream.pos < stream.string.length) {
		const start = stream.pos;
		const tag = read(stream);
		expect(stream.pos).toBeGreaterThan(start);
		if (tag) tags.push([stream.string.slice(start, stream.pos), tag]);
	}
	expect(tags).toEqual([
		["timeframe", "keyword"], ["01", "number"], ["ui", "atom"], ["Order", "variableName"],
		["[", "punctuation"], ["订单", "string"], ["]", "punctuation"], ["## hint", "comment"],
	]);
});

it.each([
	["light", ["#66800B", "#AD8301", "#205EA6", "#24837B", "#6F6E69", "#5E409D", "#878580"]],
	["dark", ["#a0af54", "#dfb431", "#66a0c8", "#5abdac", "#9f9d96", "#a699d0", "#6f6e69"]],
] as const)("uses the scoped Flexoki %s palette for all seven token classes", (theme, colors) => {
	const css = readFileSync("src/styles/smart-editor.css", "utf8");
	const rule = css.split(".theme-" + theme + " .pg-smart-editor {")[1].split("}")[0];
	const names = ["keyword", "constant", "id", "string", "punctuation", "number", "comment"];
	names.forEach((name, index) => {
		expect(rule).toContain("--pg-syntax-" + name + ": " + colors[index]);
		expect(css).toContain(".pg-smart-editor .pg-code-" + name + " { color: var(--pg-syntax-" + name + ")");
	});
});
