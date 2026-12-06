import { parse as peleParse } from "pele";
import { describe, expect, it } from "vitest";
import {
	canDuplicateBranch,
	countNodes,
	duplicateBranch,
	findNode,
	parseMindmap,
	serializeMindmap,
	type MindDoc,
	type MindNode,
} from "../src/mindmapModel";

const SRC = [
	"mindmap",
	"  root((知识体系))",
	"    前端(前端)",
	"      ::icon(fa fa-code)",
	"      构建工具(构建工具)",
	"        Vite(Vite)",
	"      学习路径(学习路径)",
	"    %% 后端分区",
	"    后端(后端)",
	"      构建工具B(构建工具)",
].join("\n");

function byLabel(doc: MindDoc, label: string): MindNode {
	const walk = (node: MindNode): MindNode | null => {
		if (node.label === label) return node;
		for (const child of node.children) {
			const hit = walk(child);
			if (hit) return hit;
		}
		return null;
	};
	const node = walk(doc.root);
	if (!node) throw new Error(`missing ${label}`);
	return node;
}

function idsOf(node: MindNode): string[] {
	return [node.id, ...node.children.flatMap(idsOf)];
}

describe("复制分支", () => {
	it("根节点和未知 id 不可复制", () => {
		const doc = parseMindmap(SRC);
		const front = byLabel(doc, "前端");
		expect(canDuplicateBranch(doc, doc.root.id)).toBe(false);
		expect(canDuplicateBranch(doc, "missing")).toBe(false);
		expect(canDuplicateBranch(doc, front.id)).toBe(true);
		expect(duplicateBranch(doc, doc.root.id)).toBeNull();
		expect(duplicateBranch(doc, "missing")).toBeNull();
	});

	it("整棵子树插在原节点之后，原分支不变", () => {
		const doc = parseMindmap(SRC);
		const front = byLabel(doc, "前端");
		const before = serializeMindmap(doc);
		const copy = duplicateBranch(doc, front.id);
		expect(copy).not.toBeNull();
		expect(doc.root.children.map((child) => child.label)).toEqual(["前端", "前端 副本", "后端"]);

		const origin = byLabel(doc, "前端");
		expect(origin.children.map((child) => child.label)).toEqual(["构建工具", "学习路径"]);
		expect(origin.label).toBe("前端");
		expect(copy?.children.map((child) => child.label)).toEqual(["构建工具", "学习路径"]);
		expect(copy?.prefix).toBe(origin.prefix);
		expect(copy?.open).toBe(origin.open);
		expect(copy?.close).toBe(origin.close);
		expect(copy?.indent).toBe(origin.indent);
		expect(serializeMindmap(doc)).not.toBe(before);
		expect(serializeMindmap(doc)).toContain("前端(前端 副本)");
	});

	it("所有复制节点换新 id，子树不共享引用", () => {
		const doc = parseMindmap(SRC);
		const front = byLabel(doc, "前端");
		const originalIds = new Set(idsOf(front));
		const copy = duplicateBranch(doc, front.id) as MindNode;
		const copyIds = idsOf(copy);
		expect(copyIds).toHaveLength(4);
		expect(copyIds.filter((id) => originalIds.has(id))).toEqual([]);
		expect(countNodes(doc)).toBe(11);
		copy.children[0].label = "构建工具改";
		expect(front.children[0].label).toBe("构建工具");
	});

	it("复制根前的注释不复制，附属指令保留", () => {
		const doc = parseMindmap(SRC);
		const back = byLabel(doc, "后端");
		expect(back.leading).toContain("    %% 后端分区");
		const copy = duplicateBranch(doc, back.id) as MindNode;
		expect(copy.leading.some((line) => line.includes("后端分区"))).toBe(false);
		expect(serializeMindmap(doc).match(/%% 后端分区/g)).toHaveLength(1);

		const front = byLabel(doc, "前端");
		const frontCopy = duplicateBranch(doc, front.id) as MindNode;
		expect(frontCopy.directives).toContain("      ::icon(fa fa-code)");
	});

	it("后缀可定制，序列化可再次解析并保持稳定", () => {
		const doc = parseMindmap(SRC);
		const front = byLabel(doc, "前端");
		const copy = duplicateBranch(doc, front.id, "copy") as MindNode;
		expect(copy.label).toBe("前端 copy");
		const text = serializeMindmap(doc);
		expect(serializeMindmap(parseMindmap(text))).toBe(text);
		expect(() => peleParse(text)).not.toThrow();
		expect(text).toContain("前端(前端 copy)");
		expect(text).toContain("Vite(Vite)");
	});

	it("复制后的新节点可通过 findNode 定位，原节点 id 仍可定位", () => {
		const doc = parseMindmap(SRC);
		const front = byLabel(doc, "前端");
		const copy = duplicateBranch(doc, front.id) as MindNode;
		expect(findNode(doc, copy.id)?.label).toBe("前端 副本");
		expect(findNode(doc, front.id)?.label).toBe("前端");
	});
});
