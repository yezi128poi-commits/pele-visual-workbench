import { describe, expect, it } from "vitest";
import {
	canMoveNodeRelative,
	findNode,
	findParent,
	lastVisibleInSubtree,
	moveNodeRelative,
	parseMindmap,
	serializeMindmap,
	type MindDoc,
	type MindNode,
} from "../src/mindmapModel";

const SRC = [
	"mindmap",
	"  root((知识体系))",
	"    前端(前端)",
	"      构建工具(构建工具)",
	"        Vite(Vite)",
	"      学习路径(学习路径)",
	"    后端(后端)",
	"      构建工具B(构建工具)",
].join("\n");

function byLabel(doc: MindDoc, label: string): MindNode {
	const hit = (node: MindNode): MindNode | null => {
		if (node.label === label) return node;
		for (const child of node.children) {
			const found = hit(child);
			if (found) return found;
		}
		return null;
	};
	const node = hit(doc.root);
	if (!node) throw new Error(`missing ${label}`);
	return node;
}

const outline = (doc: MindDoc): string[] => {
	const out: string[] = [];
	const walk = (node: MindNode) => {
		for (const child of node.children) {
			out.push(`${"·".repeat(child.indent.length)}${child.label}`);
			walk(child);
		}
	};
	walk(doc.root);
	return out;
};

describe("moveNodeRelative（同级拖拽排序）", () => {
	it("放到目标前面时成为目标的同级，并带走整棵子树", () => {
		const doc = parseMindmap(SRC);
		const moving = byLabel(doc, "学习路径");
		const target = byLabel(doc, "构建工具");
		expect(canMoveNodeRelative(doc, moving.id, target.id)).toBe(true);
		expect(moveNodeRelative(doc, moving.id, target.id, "before")).toBe(true);
		expect(findParent(doc, moving.id)?.label).toBe("前端");
		expect(moving.indent).toBe(target.indent);
		const kids = findParent(doc, moving.id)?.children.map((c) => c.label);
		expect(kids).toEqual(["学习路径", "构建工具"]);
	});

	it("放到目标后面时插在目标之后（可以跨父级）", () => {
		const doc = parseMindmap(SRC);
		const vite = byLabel(doc, "Vite");
		const back = byLabel(doc, "后端");
		expect(moveNodeRelative(doc, vite.id, back.id, "after")).toBe(true);
		const rootKids = doc.root.children.map((c) => c.label);
		expect(rootKids).toEqual(["前端", "后端", "Vite"]);
		expect(vite.indent).toBe(back.indent);
	});

	it("同一父级内上移只改顺序，不丢节点", () => {
		const doc = parseMindmap(SRC);
		const front = byLabel(doc, "前端");
		const study = byLabel(doc, "学习路径");
		const build = byLabel(doc, "构建工具");
		expect(moveNodeRelative(doc, study.id, build.id, "before")).toBe(true);
		expect(front.children.map((c) => c.label)).toEqual(["学习路径", "构建工具"]);
	});

	it("拒绝拖到根、自身或自己的后代上", () => {
		const doc = parseMindmap(SRC);
		const front = byLabel(doc, "前端");
		const build = byLabel(doc, "构建工具");
		expect(canMoveNodeRelative(doc, front.id, doc.root.id)).toBe(false);
		expect(canMoveNodeRelative(doc, front.id, front.id)).toBe(false);
		expect(canMoveNodeRelative(doc, front.id, build.id)).toBe(false);
		expect(moveNodeRelative(doc, front.id, build.id, "before")).toBe(false);
	});

	it("原本就挨着时视为成功但内容不变", () => {
		const doc = parseMindmap(SRC);
		const before = serializeMindmap(doc);
		const study = byLabel(doc, "学习路径");
		const build = byLabel(doc, "构建工具");
		expect(moveNodeRelative(doc, study.id, build.id, "after")).toBe(true);
		expect(serializeMindmap(doc)).toBe(before);
		expect(outline(parseMindmap(serializeMindmap(doc)))).toEqual(outline(doc));
	});
	it("after 的落点线应落在目标整棵子树的最后一个可见节点上", () => {
		const doc = parseMindmap(SRC);
		const front = byLabel(doc, "前端");
		const build = byLabel(doc, "构建工具");
		expect(lastVisibleInSubtree(doc, front.id, new Set())).toBe(byLabel(doc, "学习路径").id);
		expect(lastVisibleInSubtree(doc, build.id, new Set())).toBe(byLabel(doc, "Vite").id);
	});

	it("after 的落点线跳过已折叠的子树", () => {
		const doc = parseMindmap(SRC);
		const build = byLabel(doc, "构建工具");
		const vite = byLabel(doc, "Vite");
		// 折叠的节点本身仍然可见，只是它的后代不再展开。
		expect(lastVisibleInSubtree(doc, build.id, new Set([vite.id]))).toBe(vite.id);
		expect(lastVisibleInSubtree(doc, build.id, new Set([build.id]))).toBe(build.id);
	});
});
