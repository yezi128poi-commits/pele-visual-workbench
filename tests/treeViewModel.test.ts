import { readFileSync } from "node:fs";
import { parse, render } from "pele";
import { expect, it } from "vitest";
import { GALLERY2 } from "../src/gallery2";
import { applyTreeAction, parseTreeView, serializeTreeView, type TreeViewDoc } from "../src/treeViewModel";

const fixtures = readFileSync("docs/samples/官方示例.md", "utf8").split("```mermaid")
	.slice(1).map(part => part.split("```")[0].trim()).filter(source => /^treeView-beta\s*$/m.test(source));

function check(doc: TreeViewDoc, expected: string) {
	const text = serializeTreeView(doc);
	expect(text).toBe(expected);
	expect(parse(text).type).toBe("treeView");
	expect(render(text).svg).toContain("pele-tree-");
}

it("round trips the two official examples and the box gallery with CRLF and a trailing newline", () => {
	expect(fixtures).toHaveLength(2);
	const template = GALLERY2.find(item => item.type === "treeView-beta")!.source;
	for (const example of [...fixtures, template]) {
		const source = example.replace(/\r?\n/g, "\r\n") + "\r\n";
		const doc = parseTreeView(source);
		expect(doc.issues).toEqual([]);
		check(doc, source);
	}
	const forest = parseTreeView(fixtures[0]);
	expect(forest.roots.map(node => node.name)).toEqual(["src", "Dockerfile", "notes.txt", "README.md"]);
	expect(forest.roots[0].isDir).toBe(true);
	forest.roots[0].children[0].name = "Other.tsx";
	check(forest, fixtures[0].replace("App.tsx", "Other.tsx"));
	const decorated = parseTreeView(fixtures[1]).roots[0].children[0].children[0];
	expect(decorated).toMatchObject({ name: "App.tsx", className: "highlight", icon: "logos:react", comment: "main component" });
});

it("preserves unknown lines, whitespace, attributes and comment order across local edits", () => {
	const original = "treeView-beta\r\n%% keep\r\nsrc/\r\n  one.ts  icon(pack:test) :::hot  ## note  \r\n\r\nclassDef hot fill:red\r\n@future";
	const doc = parseTreeView(original);
	expect(doc.issues.map(issue => issue.line)).toEqual([6, 7]);
	expect(serializeTreeView(doc)).toBe(original);
	doc.roots[0].children[0].name = "two.ts";
	expect(serializeTreeView(doc)).toBe(original.replace("one.ts", "two.ts"));
	applyTreeAction(doc, doc.roots[0].id, "delete", "");
	expect(serializeTreeView(doc)).toContain("%% keep\r\n\r\nclassDef hot fill:red\r\n@future");
});

it("recomputes three-level connectors when adding, moving and removing the last sibling", () => {
	const original = "treeView-beta\nsrc/\n└── lib/\n    └── index.ts";
	const doc = parseTreeView(original);
	expect(doc.style).toBe("box");
	const lib = doc.roots[0].children[0];
	const id = applyTreeAction(doc, lib.id, "sibling", "test")!;
	check(doc, "treeView-beta\nsrc/\n├── lib/\n│   └── index.ts\n└── test");
	applyTreeAction(doc, id, "child", "spec.ts");
	check(doc, "treeView-beta\nsrc/\n├── lib/\n│   └── index.ts\n└── test/\n    └── spec.ts");
	applyTreeAction(doc, id, "up", "");
	check(doc, "treeView-beta\nsrc/\n├── test/\n│   └── spec.ts\n└── lib/\n    └── index.ts");
	applyTreeAction(doc, id, "down", "");
	applyTreeAction(doc, id, "delete", "");
	check(doc, original);
	const next = applyTreeAction(doc, lib.children[0].id, "sibling", "next.ts")!;
	check(doc, "treeView-beta\nsrc/\n└── lib/\n    ├── index.ts\n    └── next.ts");
	applyTreeAction(doc, next, "delete", "");
	check(doc, original);
});

it("keeps two-space indentation during promotion and demotion", () => {
	const source = "treeView-beta\n  root/\n    a/\n    b.ts";
	const doc = parseTreeView(source);
	const id = doc.roots[0].children[1].id;
	applyTreeAction(doc, id, "indent", "");
	check(doc, source.replace("    b.ts", "      b.ts"));
	applyTreeAction(doc, id, "outdent", "");
	check(doc, source);
});

it("keeps explicit root connectors when a second root is appended", () => {
	const doc = parseTreeView("treeView-beta\n└── src/\n    └── lib/\n        └── a.ts");
	expect(doc.issues).toEqual([]);
	applyTreeAction(doc, doc.roots[0].id, "sibling", "README.md");
	check(doc, "treeView-beta\n├── src/\n│   └── lib/\n│       └── a.ts\n└── README.md");
});
