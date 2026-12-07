import { describe, expect, it } from "vitest";
import {
	addChild,
	addSibling,
	canMoveNode,
	cloneDoc,
	countNodes,
	findNode,
	findParent,
	indentNode,
	isMindmapSource,
	moveNode,
	MindmapMultiRootError,
	outdentNode,
	parseMindmap,
	removeNode,
	renameNode,
	serializeMindmap,
} from "../src/mindmapModel";

const NL = String.fromCharCode(10);
const SAMPLE = [
	"mindmap",
	"  root((知识体系))",
	"    前端[前端]",
	"      构建",
	"        Vite",
	"    后端(后端)",
	"      ::icon(fa fa-server)",
].join(NL);

const WITH_COMMENTS = [
	"mindmap",
	"  %% 根节点说明",
	"  root((知识体系))",
	"    前端[前端]",
	"    %% 前端的子项",
	"      构建",
	"        Vite",
	"",
	"    后端(后端)",
	"  %% 结尾备注",
].join(NL);

describe("mindmap model", () => {
	it("detects mindmap sources", () => {
		expect(isMindmapSource(SAMPLE)).toBe(true);
		expect(isMindmapSource("%% 注释" + NL + "mindmap" + NL + "  root")).toBe(true);
		expect(isMindmapSource("flowchart TB" + NL + "  A --> B")).toBe(false);
	});

	it("keeps frontmatter and its multiline text intact when editing a node", () => {
		const source = [
			"%% setup",
			"---",
			"title: |",
			"  mindmap",
			"  ---  ",
			"---",
			"",
			"%% diagram",
			"mindmap  ",
			"  root((Root))",
			"    child[Old]",
			"",
		].join("\r\n");
		expect(isMindmapSource(source)).toBe(true);
		const doc = parseMindmap(source);
		expect(doc.root.label).toBe("Root");
		expect(serializeMindmap(doc)).toBe(source);
		expect(renameNode(doc, doc.root.children[0].id, "New")).toBe(true);
		expect(serializeMindmap(doc)).toBe(source.replace("child[Old]", "child[New]"));
	});

	it("parses tree shape and keeps labels", () => {
		const doc = parseMindmap(SAMPLE);
		expect(doc.root.label).toBe("知识体系");
		expect(doc.root.open).toBe("((");
		expect(countNodes(doc)).toBe(5);
		expect(doc.root.children.map((n) => n.label)).toEqual(["前端", "后端"]);
		expect(doc.root.children[0].prefix).toBe("前端");
		expect(doc.root.children[0].children[0].label).toBe("构建");
	});

	it("round-trips unchanged source byte for byte", () => {
		const doc = parseMindmap(SAMPLE);
		expect(serializeMindmap(doc)).toBe(SAMPLE);
	});

	it("round-trips comments and blank lines in place", () => {
		const doc = parseMindmap(WITH_COMMENTS);
		expect(serializeMindmap(doc)).toBe(WITH_COMMENTS);
	});

	it("round-trips comments that sit before the mindmap keyword", () => {
		const source = ["%% 文件说明", "%% 第二行", "", "mindmap", "  root", "    A"].join(NL);
		const doc = parseMindmap(source);
		expect(doc.prologue).toEqual(["%% 文件说明", "%% 第二行", ""]);
		expect(serializeMindmap(doc)).toBe(source);
	});

	it("keeps a comment before ::icon from being reordered", () => {		const source = [
			"mindmap",
			"  root",
			"    A",
			"      %% 这里是 A 的图标说明",
			"      ::icon(fa fa-server)",
			"    B",
		].join(NL);
		const doc = parseMindmap(source);
		expect(serializeMindmap(doc)).toBe(source);

		const a = doc.root.children.find((n) => n.label === "A");
		expect(a).toBeDefined();
		expect(renameNode(doc, a!.id, "A2")).toBe(true);
		const out = serializeMindmap(doc);
		expect(out.indexOf("%% 这里是 A 的图标说明")).toBeLessThan(out.indexOf("::icon(fa fa-server)"));
		expect(out).toContain("  A2");
	});

	it("keeps comments when renaming a node", () => {
		const doc = parseMindmap(WITH_COMMENTS);
		const backend = doc.root.children.find((n) => n.label === "后端");
		expect(backend).toBeDefined();
		expect(renameNode(doc, backend!.id, "服务端")).toBe(true);
		const out = serializeMindmap(doc);
		expect(out).toContain("%% 根节点说明");
		expect(out).toContain("%% 前端的子项");
		expect(out).toContain("%% 结尾备注");
		expect(out).toContain("    后端(服务端)");
	});

	it("round-trips CRLF sources byte for byte and keeps CRLF after edits", () => {
		const source = [
			"%% 文件说明",
			"",
			"mindmap",
			"  root",
			"    A",
			"      %% A 的图标",
			"      ::icon(fa fa-server)",
			"    B",
		].join("\r\n");
		const doc = parseMindmap(source);
		expect(doc.eol).toBe("\r\n");
		expect(serializeMindmap(doc)).toBe(source);

		const b = doc.root.children.find((n) => n.label === "B");
		expect(renameNode(doc, b!.id, "B2")).toBe(true);
		const out = serializeMindmap(doc);
		expect(out).not.toMatch(/[^\r]\n/);
		expect(out).toContain("\r\n    B2");
	});

	it("renames without touching shape, prefix or icon", () => {
		const doc = parseMindmap(SAMPLE);
		const backend = doc.root.children[1];
		expect(renameNode(doc, backend.id, "服务端")).toBe(true);
		const out = serializeMindmap(doc);
		expect(out).toContain("    后端(服务端)");
		expect(out).toContain("      ::icon(fa fa-server)");
		expect(out).toContain("root((知识体系))");
	});

	it("adds child / sibling with unit indent", () => {
		const doc = parseMindmap(SAMPLE);
		const front = doc.root.children[0];
		const child = addChild(doc, front.id, "小程序");
		const sibling = addSibling(doc, front.id, "移动端");
		expect(child).not.toBeNull();
		expect(sibling).not.toBeNull();
		const out = serializeMindmap(doc);
		expect(out).toContain("    前端[前端]");
		expect(out).toContain("      小程序");
		expect(out).toContain("    移动端");
	});

	it("indents under previous sibling and refuses for first child", () => {
		const doc = parseMindmap(SAMPLE);
		const [front, backend] = doc.root.children;
		expect(indentNode(doc, front.id)).toBe(false);
		expect(indentNode(doc, backend.id)).toBe(true);
		expect(front.children.map((n) => n.label)).toContain("后端");
		expect(doc.root.children.map((n) => n.label)).toEqual(["前端"]);
	});

	it("indent moves the whole subtree and survives reparse", () => {
		const source = ["mindmap", "  root", "    A", "    B", "      B1", "        B2"].join(NL);
		const doc = parseMindmap(source);
		const b = doc.root.children.find((n) => n.label === "B")!;
		expect(indentNode(doc, b.id)).toBe(true);
		const out = serializeMindmap(doc);
		expect(out).toBe(["mindmap", "  root", "    A", "      B", "        B1", "          B2"].join(NL));
		const again = parseMindmap(out);
		const a = again.root.children[0];
		const b2 = a.children.find((n) => n.label === "B")!;
		expect(b2.children.map((n) => n.label)).toEqual(["B1"]);
		expect(b2.children[0].children.map((n) => n.label)).toEqual(["B2"]);
	});

	it("outdents a grandchild and keeps its descendants", () => {
		const source = ["mindmap", "  root", "    A", "      B", "        B1"].join(NL);
		const doc = parseMindmap(source);
		const b = doc.root.children[0].children[0];
		expect(outdentNode(doc, b.id)).toBe(true);
		const out = serializeMindmap(doc);
		expect(out).toBe(["mindmap", "  root", "    A", "    B", "      B1"].join(NL));
		const again = parseMindmap(out);
		expect(again.root.children.map((n) => n.label)).toEqual(["A", "B"]);
		expect(again.root.children[1].children.map((n) => n.label)).toEqual(["B1"]);
	});

	it("moves leading comments together with the subtree", () => {
		const source = ["mindmap", "  root", "    A", "    %% B 的备注", "    B", "      B1"].join(NL);
		const doc = parseMindmap(source);
		const b = doc.root.children.find((n) => n.label === "B")!;
		expect(indentNode(doc, b.id)).toBe(true);
		const out = serializeMindmap(doc);
		expect(out).toBe(["mindmap", "  root", "    A", "      %% B 的备注", "      B", "        B1"].join(NL));
	});

	it("outdents at root level is refused", () => {
		const doc = parseMindmap(SAMPLE);
		expect(outdentNode(doc, doc.root.id)).toBe(false);
		const front = doc.root.children[0];
		expect(outdentNode(doc, front.id)).toBe(false);
	});

	it("refuses to remove the root", () => {
		const doc = parseMindmap(SAMPLE);
		expect(removeNode(doc, doc.root.id)).toBe(false);
		const front = doc.root.children[0];
		expect(removeNode(doc, front.id)).toBe(true);
		expect(doc.root.children.map((n) => n.label)).toEqual(["后端"]);
	});

	it("refuses multi-root sources instead of silently regrouping", () => {
		const source = ["mindmap", "  A", "  B", "    B1"].join(NL);
		expect(() => parseMindmap(source)).toThrow(MindmapMultiRootError);
		expect(parseMindmap(SAMPLE).root.label).toBe("知识体系");
	});

	it("keeps parent relationships after a rename + add + indent sequence", () => {
		const doc = parseMindmap(SAMPLE);
		const front = doc.root.children[0];
		renameNode(doc, front.id, "前端改");
		const child = addChild(doc, front.id, "小程序");
		expect(child).not.toBeNull();
		expect(indentNode(doc, child!.id)).toBe(true); // 小程序是第二个子节点 → 降到构建下
		const again = parseMindmap(serializeMindmap(doc));
		const renamed = again.root.children.find((n) => n.label === "前端改")!;
		expect(renamed.children.map((n) => n.label)).toEqual(["构建"]);
		const build = renamed.children[0];
		expect(build.children.map((n) => n.label)).toEqual(["Vite", "小程序"]);
		expect(findParent(again, build.children[1].id)?.label).toBe("构建");
	});

	it("moves a node under a new parent as its last child", () => {
		const source = ["mindmap", "  root", "    A", "      %% A 的子项", "      ::icon(fa fa-a)", "    B", "      B1", "    C"].join(NL);
		const doc = parseMindmap(source);
		const c = doc.root.children.find((n) => n.label === "C")!;
		const b = doc.root.children.find((n) => n.label === "B")!;
		expect(canMoveNode(doc, c.id, b.id)).toBe(true);
		expect(moveNode(doc, c.id, b.id)).toBe(true);

		const out = serializeMindmap(doc);
		const back = parseMindmap(out);
		const bBack = back.root.children.find((n) => n.label === "B")!;
		expect(bBack.children.map((n) => n.label)).toEqual(["B1", "C"]);
		expect(bBack.children[1].indent).toBe(bBack.children[0].indent);
	});

	it("moves a subtree to the root and keeps its own comments and icon", () => {
		const source = ["mindmap", "  root", "    A", "      %% A 的说明", "      ::icon(fa fa-a)", "      A1", "    B"].join(NL);
		const doc = parseMindmap(source);
		const a = doc.root.children.find((n) => n.label === "A")!;
		expect(moveNode(doc, a.id, doc.root.id)).toBe(true);
		const out = serializeMindmap(doc);
		const back = parseMindmap(out);
		const labels = back.root.children.map((n) => n.label);
		expect(labels[labels.length - 1]).toBe("A");
		const aBack = back.root.children.find((n) => n.label === "A")!;
		expect(aBack.indent).toBe(back.root.indent + back.unit);
		expect(out).toContain("%% A 的说明");
		expect(out).toContain("::icon(fa fa-a)");
		expect(aBack.children.map((n) => n.label)).toEqual(["A1"]);
	});

	it("refuses to move a node into itself, its descendant, or to move the root", () => {
		const source = ["mindmap", "  root", "    A", "      A1", "        A11", "    B"].join(NL);
		const doc = parseMindmap(source);
		const a = doc.root.children.find((n) => n.label === "A")!;
		const a1 = a.children[0];
		const a11 = a1.children[0];
		expect(canMoveNode(doc, a.id, a.id)).toBe(false);
		expect(moveNode(doc, a.id, a11.id)).toBe(false);
		expect(moveNode(doc, doc.root.id, a.id)).toBe(false);
		expect(serializeMindmap(doc)).toBe(source);
	});

	it("clone is deep and independent", () => {
		const doc = parseMindmap(SAMPLE);
		const copy = cloneDoc(doc);
		const node = copy.root.children[0];
		expect(renameNode(copy, node.id, "改过")).toBe(true);
		expect(findNode(doc, node.id)?.label).toBe("前端");
	});
});
