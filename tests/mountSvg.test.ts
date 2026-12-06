// @vitest-environment jsdom

import { describe, expect, it } from "vitest";
import { mountSvg } from "../src/mountSvg";

describe("mountSvg", () => {
	it("replaces the preview with an SVG in the destination document", () => {
		const doc = document.implementation.createHTMLDocument();
		const host = doc.createElement("div");
		host.textContent = "old preview";

		const svg = mountSvg(host, '<svg viewBox="0 0 10 20"><path d="M0 0L10 20"/></svg>');

		expect(host.firstChild).toBe(svg);
		expect(host.childNodes).toHaveLength(1);
		expect(svg.ownerDocument).toBe(doc);
		expect(svg.namespaceURI).toBe("http://www.w3.org/2000/svg");
		expect(svg.firstElementChild?.namespaceURI).toBe(svg.namespaceURI);
	});

	it("preserves namespaced SVG and leaves the current preview on XML errors", () => {
		const host = document.createElement("div");
		const svg = mountSvg(host, '<svg xmlns="http://www.w3.org/2000/svg"><text>甲 &amp; 乙</text></svg>');

		expect(svg.textContent).toBe("甲 & 乙");
		expect(() => mountSvg(host, "<svg><path></svg>")).toThrow("SVG 渲染失败");
		expect(() => mountSvg(host, "<div/>")).toThrow("SVG 渲染失败");
		expect(host.firstChild).toBe(svg);
	});
});
