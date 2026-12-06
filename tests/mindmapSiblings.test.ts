import { describe, expect, it } from "vitest";
import {
	branchIds,
	canMoveSibling,
	moveSibling,
	parseMindmap,
	selectionAfterCollapse,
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

const labels = (doc: MindDoc, parentLabel: string): string[] => {
	const parent = byLabel(doc, parentLabel);
	return parent.children.map((child) => child.label);
};

describe("同级上移/下移", () => {
	it("根节点与首尾边界不可移动", () => {
		const doc = parseMindmap(SRC);
		const front = byLabel(doc, "前端");
		const back = byLabel(doc, "后端");
		expect(canMoveSibling(doc, doc.root.id, -1)).toBe(false);
		expect(canMoveSibling(doc, doc.root.id, 1)).toBe(false);
		expect(canMoveSibling(doc, front.id, -1)).toBe(false);
		expect(canMoveSibling(doc, front.id, 1)).toBe(true);
		expect(canMoveSibling(doc, back.id, -1)).toBe(true);
		expect(canMoveSibling(doc, back.id, 1)).toBe(false);
	});

	it("上移一位只换同级顺序，子树跟着移动", () => {
		const doc = parseMindmap(SRC);
		const back = byLabel(doc, "后端");
		expect(moveSibling(doc, back.id, -1)).toBe(true);
		expect(doc.root.children.map((child) => child.label)).toEqual(["后端", "前端"]);
		expect(labels(doc, "后端")).toEqual(["构建工具"]);
		expect(labels(doc, "前端")).toEqual(["构建工具", "学习路径"]);
	});

	it("下移一位只换同级顺序，并可按原缩进往返", () => {
		const doc = parseMindmap(SRC);
		const front = byLabel(doc, "前端");
		expect(moveSibling(doc, front.id, 1)).toBe(true);
		expect(doc.root.children.map((child) => child.label)).toEqual(["后端", "前端"]);
		const text = serializeMindmap(doc);
		expect(text).toContain("    后端(后端)");
		expect(text.indexOf("后端(后端)")).toBeLessThan(text.indexOf("前端(前端)"));
		expect(serializeMindmap(parseMindmap(text))).toBe(text);
	});

	it("边界操作不修改树，也不产生无意义改写", () => {
		const doc = parseMindmap(SRC);
		const before = serializeMindmap(doc);
		const front = byLabel(doc, "前端");
		const back = byLabel(doc, "后端");
		expect(moveSibling(doc, front.id, -1)).toBe(false);
		expect(moveSibling(doc, back.id, 1)).toBe(false);
		expect(serializeMindmap(doc)).toBe(before);
	});
});

describe("折叠全部/展开全部的纯辅助", () => {
	it("branchIds 默认排除根节点和叶子节点", () => {
		const doc = parseMindmap(SRC);
		const root = doc.root;
		const front = byLabel(doc, "前端");
		const build = byLabel(doc, "构建工具");
		const back = byLabel(doc, "后端");
		const ids = branchIds(doc);
		expect(ids).not.toContain(root.id);
		expect(ids).toContain(front.id);
		expect(ids).toContain(build.id);
		expect(ids).toContain(back.id);
		expect(ids).not.toContain(byLabel(doc, "Vite").id);
	});

	it("branchIds 可选择包含根节点", () => {
		const doc = parseMindmap(SRC);
		expect(branchIds(doc, true)).toContain(doc.root.id);
	});

	it("选中节点被折叠时，返回从根往下第一个被折叠的祖先", () => {
		const doc = parseMindmap(SRC);
		const front = byLabel(doc, "前端");
		const vite = byLabel(doc, "Vite");
		expect(selectionAfterCollapse(doc, vite.id, new Set([front.id]))).toBe(front.id);
		const collapsed = new Set(branchIds(doc));
		expect(selectionAfterCollapse(doc, vite.id, collapsed)).toBe(front.id);
	});

	it("选中节点可见时保持自身，根节点和未知 id 回到根", () => {
		const doc = parseMindmap(SRC);
		const front = byLabel(doc, "前端");
		const vite = byLabel(doc, "Vite");
		expect(selectionAfterCollapse(doc, front.id, new Set())).toBe(front.id);
		expect(selectionAfterCollapse(doc, vite.id, new Set())).toBe(vite.id);
		expect(selectionAfterCollapse(doc, doc.root.id, new Set(branchIds(doc)))).toBe(doc.root.id);
		expect(selectionAfterCollapse(doc, "missing", new Set())).toBe(doc.root.id);
	});
});
