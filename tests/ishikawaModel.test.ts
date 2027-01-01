import { readFileSync } from "node:fs";
import { parse, render } from "pele";
import { expect, it } from "vitest";
import { GALLERY2 } from "../src/gallery2";
import {
	applyIshikawaAction, canIshikawaAction, parseIshikawa, serializeIshikawa, type IshikawaNode,
} from "../src/ishikawaModel";

const official = readFileSync("docs/samples/examples/ishikawa.md", "utf8")
	.split("\x60\x60\x60mermaid").slice(1).map(part => part.split("\x60\x60\x60")[0].trim());
const item = GALLERY2.find(entry => entry.type === "ishikawa-beta")!;

function shape(node: IshikawaNode): { text: string; children: ReturnType<typeof shape>[] } {
	return { text: node.text, children: node.children.map(shape) };
}

function check(source: string) {
	const doc = parseIshikawa(source);
	expect(serializeIshikawa(doc)).toBe(source);
	expect(parse(source)).toMatchObject({ type: "ishikawa", root: shape(doc.roots[0]) });
	expect(render(source).svg).toContain("pele-ishikawa");
	return doc;
}

it("round-trips both official samples and every gallery translation", () => {
	expect(official).toHaveLength(2);
	expect(item.variants.length).toBeGreaterThan(0);
	for (const source of official) check(source);
	for (const variant of item.variants) {
		check(variant.source);
		check(variant.sourceEn);
	}
});

it.each([
	"ishikawa-beta\n    Root\n    A\n        X\n    B",
	"ishikawa\n        Root\nA\n  X\nB",
	"ishikawa-beta\nRoot\n  A\n    X\n   Y\n B\n    C",
	"ishikawa-beta\nRoot\n  A\n\tB\n\t\tC\n\t\t\tD",
	"ishikawa-beta\nRoot\n  %% note\n  A\n    X %% keep\nB",
	"ishikawa-beta\nRoot\ntitle Example\nclassDef hot fill:red;\naccTitle: Name",
	"ishikawa-beta\nOnly a root",
])("agrees with the Pele hierarchy for %j", source => {
	check(source);
});

it("measures baseLevel from the second content line in raw characters", () => {
	const doc = parseIshikawa("ishikawa-beta\n   R\n%% note\n\n\tA\n  X\n\tB");
	expect(doc.baseLevel).toBe(1);
	expect(doc.roots[0].children.map(child => child.text)).toEqual(["A", "B"]);
	expect(doc.roots[0].children[0].children[0].text).toBe("X");
});

it("preserves frontmatter, mixed line endings, inline percent signs, trailing whitespace and opaque lines", () => {
	const source = "---\r\ntitle: Intro\n---\r\n%% keep\n\nishikawa-beta\r\n   R\n  A\r\n   Name %% tail \t\r\n%% end\n";
	const doc = parseIshikawa(source);
	expect(serializeIshikawa(doc)).toBe(source);
	const cause = doc.roots[0].children[0].children[0];
	expect(cause.text).toBe("Name %% tail");
	cause.text = "Cause %% tail";
	expect(serializeIshikawa(doc)).toBe(source.replace("Name", "Cause"));
	cause.text = "Name %% tail";
	expect(serializeIshikawa(doc)).toBe(source);
});

it.each(["delete", "down"] as const)("repairs baseLevel drift after %s of the first category", action => {
	const doc = parseIshikawa("ishikawa-beta\nRoot\n    A\n      a\n B\n      b\n    C\n         c\n%% end");
	const first = doc.roots[0].children[0];
	applyIshikawaAction(doc, first.id, action, "");
	const next = serializeIshikawa(doc);
	expect(next.endsWith("\n%% end")).toBe(true);
	expect(next).toContain("\n    C\n         c\n");
	const reparsed = check(next);
	expect(reparsed.roots.map(shape)).toEqual(doc.roots.map(shape));
	expect(reparsed.roots[0].children.map(n => n.text)).toEqual(action === "delete" ? ["B", "C"] : ["B", "A", "C"]);
});

it.each(["ishikawa-beta", "ishikawa-beta\r\n%% note\r\n", "ishikawa\n\n"])("creates the only root in %j", source => {
	const doc = parseIshikawa(source);
	expect(doc.roots).toEqual([]);
	expect(serializeIshikawa(doc)).toBe(source);
	expect(applyIshikawaAction(doc, null, "child", "Root")).toBe("1");
	const text = serializeIshikawa(doc);
	expect(text.endsWith("\n")).toBe(source.endsWith("\n"));
	expect(check(text).roots[0].text).toBe("Root");
	expect(applyIshikawaAction(doc, null, "sibling", "Other")).toBeUndefined();
});

it("rejects structural escapes at the model boundary and accepts legal moves", () => {
	const source = "ishikawa-beta\nR\nA\nB";
	const doc = parseIshikawa(source);
	for (const action of ["delete", "sibling", "up", "down", "indent", "outdent"] as const) {
		expect(canIshikawaAction(doc, "1", action)).toBe(false);
		expect(applyIshikawaAction(doc, "1", action, "Name")).toBeUndefined();
	}
	expect(applyIshikawaAction(doc, "2", "outdent", "")).toBeUndefined();
	expect(applyIshikawaAction(doc, "2", "child", "%% hidden")).toBeUndefined();
	expect(serializeIshikawa(doc)).toBe(source);
	applyIshikawaAction(doc, "3", "indent", "");
	expect(check(serializeIshikawa(doc)).roots[0].children[0].children[0].text).toBe("B");
	applyIshikawaAction(doc, "3", "outdent", "");
	expect(serializeIshikawa(doc)).toBe(source);
});

it("rejects the wrong header, multiple roots and injected lines", () => {
	expect(() => parseIshikawa("ishikawa-beta-extra\nR")).toThrow();
	const doc = parseIshikawa("ishikawa-beta\nR");
	doc.roots.push({ id: "2", text: "B", children: [] });
	expect(() => serializeIshikawa(doc)).toThrow();
	doc.roots.pop();
	doc.roots[0].text = "R\nInjected";
	expect(() => serializeIshikawa(doc)).toThrow();
});
