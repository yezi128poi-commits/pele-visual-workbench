// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import { render } from "pele";
import { mountSvg } from "../src/mountSvg";
import {
	countNodes,
	duplicateBranch,
	parseMindmap,
	previewTarget,
	serializeMindmap,
} from "../src/mindmapModel";

beforeAll(() => {
	Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null, configurable: true });
});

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

function hostFor(source: string): HTMLElement {
	const host = document.createElement("div");
	mountSvg(host, render(source).svg);
	document.body.appendChild(host);
	return host;
}

describe("mindmap preview selection lookup", () => {
	it("uses data-id plus occurrence, not label text, for a copied branch", () => {
		const doc = parseMindmap(SRC);
		const front = doc.root.children[0];
		const copy = duplicateBranch(doc, front.id);
		if (!copy) throw new Error("duplicate failed");
		const originalChild = front.children[0];
		const copiedChild = copy.children[0];
		expect(copiedChild.label).toBe(originalChild.label);

		const host = hostFor(serializeMindmap(doc));
		const groups = Array.from(host.querySelectorAll("g.pele-node"));
		expect(groups).toHaveLength(countNodes(doc));

		const original = previewTarget(doc, originalChild.id);
		const duplicated = previewTarget(doc, copiedChild.id);
		const copiedRoot = previewTarget(doc, copy.id);
		expect(copiedRoot).toEqual({ key: "前端", occurrence: 1, isRoot: false });
		expect(original).toEqual({ key: "构建工具", occurrence: 0, isRoot: false });
		expect(duplicated).toEqual({ key: "构建工具", occurrence: 1, isRoot: false });

		const matches = groups.filter((el) => el.getAttribute("data-id") === "构建工具");
		expect(matches).toHaveLength(2);
		expect(matches[0].textContent?.trim()).toBe("构建工具");
		expect(matches[1].textContent?.trim()).toBe("构建工具");

		// 模拟 syncPreviewSelection：同名节点里只高亮副本中的那一个。
		matches[duplicated!.occurrence].classList.add("is-mm-selected");
		const selected = host.querySelectorAll(".is-mm-selected");
		expect(selected).toHaveLength(1);
		expect(selected[0]).toBe(matches[1]);

		host.remove();
	});

	it("locates the root without relying on its label", () => {
		const doc = parseMindmap(SRC);
		const host = hostFor(serializeMindmap(doc));
		const groups = Array.from(host.querySelectorAll("g.pele-node"));
		const target = previewTarget(doc, doc.root.id);
		expect(target).toEqual({ key: "root", occurrence: 0, isRoot: true });
		const root = groups.find((el) => el.classList.contains("pele-root"));
		expect(root?.textContent?.trim()).toBe("知识体系");
		expect(previewTarget(doc, "missing")).toBeNull();
		host.remove();
	});
});
