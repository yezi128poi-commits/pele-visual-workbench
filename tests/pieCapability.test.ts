// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { render } from "pele";
import { beforeAll, describe, expect, it } from "vitest";
import { mountSvg } from "../src/mountSvg";

beforeAll(() => {
	Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null, configurable: true });
});

function svg(source: string): HTMLElement {
	const host = document.createElement("div");
	mountSvg(host, render(source).svg);
	return host;
}

const BASE = ['pie title 占比', '    "甲" : 40', '    "乙" : 60'].join(String.fromCharCode(10));

/**
 * Pie 的能力边界：扇区身份是标签文本，不是索引；源码 style/classDef/linkStyle 不被接受。
 * 这些断言只针对 npm pele@1.13.0（测试依赖），不代表 Obsidian 内嵌 Pele 的运行时版本。
 */
describe("Pie 能力探针（jsdom / 测试依赖）", () => {
	it("sets dark ink only on interior percentages in light custom skins", () => {
		const style = document.createElement("style");
		style.textContent = readFileSync("src/styles/editor-skin.css", "utf8");
		const host = svg('pie\n    "Large" : 98\n    "Small" : 2');
		const inner = host.querySelector('g.pele-slice-labels[fill="var(--_bg)"]')!;
		const outer = host.querySelector("g.pele-slice-labels:not([fill])")!;
		const originalClass = document.body.className;
		document.head.appendChild(style);
		document.body.appendChild(host);
		try {
			document.body.className = "theme-light pele-skin-coral";
			expect(getComputedStyle(inner).fill).toBe("#1f1f1f");
			expect(getComputedStyle(outer).fill).not.toBe("#1f1f1f");

			document.body.className = "theme-light";
			expect(getComputedStyle(inner).fill).not.toBe("#1f1f1f");
			host.className = "pele-skin-mist";
			expect(getComputedStyle(inner).fill).toBe("#1f1f1f");

			document.body.className = "theme-dark pele-skin-mist";
			expect(getComputedStyle(inner).fill).not.toBe("#1f1f1f");
		} finally {
			document.body.className = originalClass;
			host.remove();
			style.remove();
		}
	});

	it("扇区 data-id 是标签，填充来自 --pele-series-N", () => {
		const host = svg(BASE);
		const slices = Array.from(host.querySelectorAll("path.pele-slice"));
		expect(slices.map((slice) => slice.getAttribute("data-id"))).toEqual(["甲", "乙"]);
		expect(slices[0]?.getAttribute("fill")).toBe("var(--pele-series-1,#4c78a8)");
		expect(slices[1]?.getAttribute("fill")).toBe("var(--pele-series-2,#f58518)");
	});

	it("showData 只能写在 pie 头部行", () => {
		const header = svg('pie showData title 占比\n    "甲" : 40\n    "乙" : 60');
		expect(Array.from(header.querySelectorAll("text")).map((node) => node.textContent)).toContain("甲 [40]");
		expect(() => render('pie\n    showData\n    "甲" : 40')).toThrow(/showData/);
	});

	it("不接受 style / classDef / linkStyle", () => {
		for (const tail of ["    style 0 fill:#ff0000", "    classDef hot fill:#ff0000", "    linkStyle 0 stroke:#ff0000"]) {
			expect(() => render(BASE + String.fromCharCode(10) + tail), tail).toThrow();
		}
	});

	it("frontmatter themeCSS 不改变扇区 inline fill；重复标签会合并", () => {
		const withCss = svg("---\nconfig:\n  themeCSS: |\n    .pele-slice[data-id=\"甲\"] { fill: #ff0000 !important; }\n---\n" + BASE);
		expect(withCss.querySelector('path.pele-slice[data-id="甲"]')?.getAttribute("fill")).toBe("var(--pele-series-1,#4c78a8)");
		const duplicate = svg('pie title 重复\n    "甲" : 40\n    "甲" : 60');
		expect(duplicate.querySelectorAll("path.pele-slice")).toHaveLength(1);
		expect(duplicate.querySelector("path.pele-slice")?.getAttribute("data-id")).toBe("甲");
	});
});
