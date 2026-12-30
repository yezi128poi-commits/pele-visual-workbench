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

	it("removes scripts, inline events and JavaScript links before mounting", () => {
		const host = document.createElement("div");
		const linkNs = "http://www.w3.org/1999/xlink";
		const svg = mountSvg(host, `
			<svg xmlns="http://www.w3.org/2000/svg" xmlns:link="${linkNs}" onload="void(0)">
				<script>void(0)</script>
				<g ONCLICK="void(0)">
					<image id="image" onerror="void(0)"/>
					<a id="unsafe" href=" JaVaScRiPt:void(0)" link:href="java&#x9;script:void(0)"/>
					<a id="safe" href="https://example.test/" link:href="#marker" class="internal-link"/>
				</g>
				<foreignObject><div xmlns="http://www.w3.org/1999/xhtml" onfocus="void(0)"><script>void(0)</script></div></foreignObject>
			</svg>
		`);
		expect(svg.querySelector("script")).toBeNull();
		expect(svg.hasAttribute("onload")).toBe(false);
		expect(svg.querySelector("g")?.hasAttribute("ONCLICK")).toBe(false);
		expect(svg.querySelector("#image")?.hasAttribute("onerror")).toBe(false);
		expect(svg.querySelector("foreignObject > div")?.hasAttribute("onfocus")).toBe(false);
		expect(svg.querySelector("#unsafe")?.getAttribute("href")).toBeNull();
		expect(svg.querySelector("#unsafe")?.getAttributeNS(linkNs, "href")).toBeNull();
		expect(svg.querySelector("#safe")?.getAttribute("href")).toBe("https://example.test/");
		expect(svg.querySelector("#safe")?.getAttributeNS(linkNs, "href")).toBe("#marker");
		expect(svg.querySelector("#safe")?.classList.contains("internal-link")).toBe(true);
	});
});
