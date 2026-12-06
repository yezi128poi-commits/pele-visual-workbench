// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import { parse, render, supports } from "pele";
import { mountSvg } from "../src/mountSvg";
import {
	EXPECTED_PELE_METHODS,
	MIN_OBSIDIAN,
	PELE_SELECTORS,
	TESTED_PELE_VERSION,
	missingPeleMethods,
} from "../src/contract";

beforeAll(() => {
	// jsdom 没有 canvas；Pele 会退回内置字宽表，SVG 结构不变。这样测试输出不会被
	// "Not implemented: HTMLCanvasElement.prototype.getContext" 刷屏。
	Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null, configurable: true });
});

const FLOW = [
	"flowchart TB",
	'    a["甲"]',
	'    b["乙"]',
	"    a --> b",
	"    class a xref",
	"    class a internal-link",
	"    classDef xref fill:#fff4e6,stroke:#e67700",
].join("\n");

const XY = ["xychart", '    title "月度产出"', "    x-axis [Jan, Feb, Mar]", '    y-axis "Output" 0 --> 100', "    bar [12, 45, 78]"].join("\n");

function svg(source: string): HTMLElement {
	const host = document.createElement("div");
	mountSvg(host, render(source).svg);
	return host;
}

/**
 * 这些断言只证明 npm pele@1.13.0（测试依赖）输出的 SVG 形状，
 * 不代表 Obsidian 内嵌 Pele 的运行时版本或真实命中行为。
 */
describe("Pele 契约（jsdom / 测试依赖）", () => {
	it("契约常量写的是承诺，不是探测到的宿主版本", () => {
		expect(MIN_OBSIDIAN).toBe("1.15.0");
		expect(TESTED_PELE_VERSION).toBe("1.13.0");
		expect(EXPECTED_PELE_METHODS).toEqual(["render", "parse", "supports"]);
	});

	it("缺少方法时能点名；完整 API 没有缺口", () => {
		expect(missingPeleMethods(null)).toEqual(["render", "parse", "supports"]);
		expect(missingPeleMethods({ render() {}, parse() {} })).toEqual(["supports"]);
		expect(missingPeleMethods({ render() {}, parse() {}, supports() {} })).toEqual([]);
	});

	it("flowchart 的根、节点、连线、标签选择器稳定", () => {
		const host = svg(FLOW);
		expect(host.querySelector(PELE_SELECTORS.root)?.getAttribute("class")).toContain("pele-flowchart");
		const nodes = Array.from(host.querySelectorAll(PELE_SELECTORS.node)).map((el) => el.getAttribute("data-id"));
		expect(nodes.sort()).toEqual(["a", "b"]);
		const edges = Array.from(host.querySelectorAll(PELE_SELECTORS.edge)).map((el) => el.getAttribute("data-id"));
		expect(edges).toEqual(["L_a_b_0"]);
		const labels = Array.from(host.querySelectorAll(PELE_SELECTORS.label)).map((el) => el.textContent);
		expect(labels.sort()).toEqual(["乙", "甲"].sort());
	});

	it("内链 class 落在节点上，插件可以据此识别", () => {
		const host = svg(FLOW);
		const linked = host.querySelector('g.pele-node[data-id="a"]');
		expect(linked?.getAttribute("class")).toContain("internal-link");
		expect(host.querySelectorAll(PELE_SELECTORS.internalLink).length).toBeGreaterThan(0);
	});

	it("xychart 输出独立根类，不依赖 flowchart 选择器", () => {
		const host = svg(XY);
		expect(host.querySelector(PELE_SELECTORS.root)?.getAttribute("class")).toContain("pele-xychart");
		expect(host.querySelectorAll(PELE_SELECTORS.node)).toHaveLength(0);
	});

	it("parse / supports 接受源码而不是类型名", () => {
		expect(parse(FLOW)).toMatchObject({ type: "flowchart" });
		expect(supports(FLOW)).toBe(true);
		expect(supports(XY)).toBe(true);
	});
});
