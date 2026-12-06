import { describe, expect, it } from "vitest";
import {
	findNode,
	parseMindmap,
	pasteOutline,
	serializeMindmap,
	type MindDoc,
	type MindNode,
} from "../src/mindmapModel";

const NL = String.fromCharCode(10);

const BASE = [
	"mindmap",
	"  root((知识体系))",
	"    前端[前端]",
	"      构建",
	"    后端(后端)",
].join(NL);

function node(doc: MindDoc, label: string): MindNode {
	const walk = (current: MindNode): MindNode | null => {
		if (current.label === label) return current;
		for (const child of current.children) {
			const hit = walk(child);
			if (hit) return hit;
		}
		return null;
	};
	const found = walk(doc.root);
	if (!found) throw new Error("missing " + label);
	return found;
}

const labels = (n: MindNode): string[] => n.children.map((child) => child.label);

describe("mindmap multi-line paste", () => {
	it("pastes indented text as children of the selected node", () => {
		const doc = parseMindmap(BASE);
		const front = node(doc, "前端");
		const result = pasteOutline(doc, front.id, [
			"- 小程序",
			"  - 微信",
			"  - 支付宝",
			"- 移动端",
		].join(NL));
		expect(result?.count).toBe(4);
		expect(result?.first.label).toBe("小程序");
		expect(labels(front)).toEqual(["构建", "小程序", "移动端"]);
		expect(labels(node(doc, "小程序"))).toEqual(["微信", "支付宝"]);

		const text = serializeMindmap(doc);
		expect(text).toContain("      小程序");
		expect(text).toContain("        微信");
		expect(text).toContain("      移动端");
		expect(serializeMindmap(parseMindmap(text))).toBe(text);
	});

	it("uses tabs as four columns and ignores blank lines", () => {
		const doc = parseMindmap(BASE);
		const front = node(doc, "前端");
		const result = pasteOutline(doc, front.id, [
			"\t- [ ] 小程序",
			"\t\t1. 微信",
			"",
			"\t\t- 支付宝",
			"\t- 移动端",
		].join(NL));
		expect(result?.count).toBe(4);
		expect(labels(node(doc, "小程序"))).toEqual(["微信", "支付宝"]);
		expect(labels(front)).toEqual(["构建", "小程序", "移动端"]);
	});

	it("keeps Mermaid prefix and shape when the pasted row has one", () => {
		const doc = parseMindmap(BASE);
		const front = node(doc, "前端");
		pasteOutline(doc, front.id, [
			"B[业务]",
			"  C((组件))",
			"  D{{菱形}}",
		].join(NL));
		const b = node(doc, "业务");
		expect(b.prefix).toBe("B");
		expect(b.open).toBe("[");
		expect(b.close).toBe("]");
		const c = node(doc, "组件");
		expect(c.prefix).toBe("C");
		expect(c.open).toBe("((");
		expect(c.close).toBe("))");
		expect(serializeMindmap(doc)).toContain("      B[业务]");
		expect(serializeMindmap(doc)).toContain("        C((组件))");
	});

	it("does not mistake bracketed prose for a Mermaid prefix", () => {
		const doc = parseMindmap(BASE);
		pasteOutline(doc, doc.root.id, ["研究 [A]", "普通 (B)"].join(NL));
		expect(doc.root.children.map((child) => child.label)).toContain("研究 [A]");
		expect(doc.root.children.map((child) => child.label)).toContain("普通 (B)");
		expect(doc.root.children.find((child) => child.label === "研究 [A]")?.prefix).toBe("");
	});

	it("attaches comments to the next node and trailing comments to the last node", () => {
		const doc = parseMindmap(BASE);
		const front = node(doc, "前端");
		pasteOutline(doc, front.id, [
			"%% 分支说明",
			"B",
			"  %% 子项说明",
			"  B1",
			"  ::icon(fa fa-server)",
			"%% 结尾备注",
		].join(NL));
		const b = node(doc, "B");
		const b1 = node(doc, "B1");
		expect(b.leading[0]).toContain("%% 分支说明");
		expect(b1.leading[0]).toContain("%% 子项说明");
		expect(b1.directives.some((line) => line.includes("::icon(fa fa-server)"))).toBe(true);
		expect(b1.directives.some((line) => line.includes("%% 结尾备注"))).toBe(true);

		const text = serializeMindmap(doc);
		expect(text.indexOf("%% 分支说明")).toBeLessThan(text.indexOf("B" + NL));
		expect(text.indexOf("%% 子项说明")).toBeLessThan(text.indexOf("B1"));
		expect(text.indexOf("::icon(fa fa-server)")).toBeLessThan(text.indexOf("%% 结尾备注"));
	});

	it("skips a pasted mindmap keyword and keeps existing siblings", () => {
		const doc = parseMindmap(BASE);
		const front = node(doc, "前端");
		const result = pasteOutline(doc, front.id, ["mindmap", "B", "  B1"].join(NL));
		expect(result?.first.label).toBe("B");
		expect(labels(front)).toEqual(["构建", "B"]);
		expect(labels(node(doc, "B"))).toEqual(["B1"]);
	});

	it("pastes under the root and returns null for unknown or empty input", () => {
		const doc = parseMindmap(BASE);
		const result = pasteOutline(doc, doc.root.id, ["A", "  A1"].join(NL));
		expect(result?.count).toBe(2);
		expect(labels(doc.root)).toEqual(["前端", "后端", "A"]);
		expect(pasteOutline(doc, "missing", "A")).toBeNull();
		expect(pasteOutline(doc, doc.root.id, "")).toBeNull();
		expect(pasteOutline(doc, doc.root.id, "%% 只有注释")).toBeNull();
	});

	it("does not modify the source when only comments are pasted", () => {
		const doc = parseMindmap(BASE);
		const before = serializeMindmap(doc);
		expect(pasteOutline(doc, doc.root.id, "%% 注释" + NL + "%% 第二条")).toBeNull();
		expect(serializeMindmap(doc)).toBe(before);
		expect(findNode(doc, doc.root.id)).not.toBeNull();
	});
});
