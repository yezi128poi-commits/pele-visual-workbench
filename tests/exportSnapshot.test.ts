// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { App } from "obsidian";
import { exportSvg, type ExportContext } from "../src/export";
import type { Pele } from "../src/editor/canvas";

function staleSvg(label: string): SVGSVGElement {
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	svg.setAttribute("class", "pele");
	svg.setAttribute("viewBox", "0 0 100 50");
	const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
	text.textContent = label;
	svg.appendChild(text);
	document.body.appendChild(svg);
	return svg;
}

function context(source: string, svgEl: SVGSVGElement, scopeEl: Element): { ctx: ExportContext; read: () => string } {
	let captured = "";
	const app = {
		vault: {
			getAbstractFileByPath: () => null,
			createFolder: async () => {},
			create: async (_path: string, data: string) => {
				captured = data;
			},
		},
	} as unknown as App;
	const pele = {
		render: () => ({
			svg: '<svg xmlns="http://www.w3.org/2000/svg" class="pele" viewBox="0 0 100 50"><text>' + source + '</text><rect width="100" height="50"/></svg>',
		}),
	} as unknown as Pele;
	return { ctx: { app, pele, source, name: "draft", folder: "", svgEl, scopeEl }, read: () => captured };
}

afterEach(() => {
	document.body.replaceChildren();
	vi.restoreAllMocks();
});

describe("导出快照以当前草稿为准", () => {
	it("预览仍是上一稿时，导出当前 source 而不是挂着的旧 SVG", async () => {
		const stale = staleSvg("旧标题");
		const modal = document.createElement("div");
		modal.className = "pg-modal";
		document.body.appendChild(modal);
		const { ctx, read } = context("flowchart TB\n 新标题", stale, modal);
		await exportSvg(ctx);
		expect(read()).toContain("新标题");
		expect(read()).not.toContain("旧标题");
	});

	it.each(["white", "transparent"] as const)("captures a %s export with one parse and one serialization", async (background) => {
		const parse = vi.spyOn(DOMParser.prototype, "parseFromString");
		const serialize = vi.spyOn(XMLSerializer.prototype, "serializeToString");
		const stale = staleSvg("previous");
		const { ctx, read } = context("latest", stale, stale);
		await exportSvg(ctx, { background });
		expect(parse).toHaveBeenCalledTimes(1);
		expect(serialize).toHaveBeenCalledTimes(1);
		expect(read().includes('data-pele-export-bg="1"')).toBe(background === "white");
	});

	it("仅弹窗皮肤的快照作用域会带进离屏容器", async () => {
		const stale = staleSvg("旧标题");
		const modal = document.createElement("div");
		modal.className = "pg-modal pele-skin-wisteria";
		modal.setAttribute("data-skin-sync", "wisteria");
		document.body.appendChild(modal);
		const original = window.getComputedStyle;
		vi.spyOn(window, "getComputedStyle").mockImplementation(((el: Element) => {
			const skinned = Boolean(el.closest?.(".pele-skin-wisteria"));
			return {
				getPropertyValue: (prop: string) => {
					if (prop === "--pele-bg") return "#000000";
					if (prop === "fill") return skinned ? "#123456" : "#ffffff";
					return "";
				},
			} as CSSStyleDeclaration;
		}) as typeof window.getComputedStyle);
		const { ctx, read } = context("flowchart TB\n 新标题", stale, modal);
		await exportSvg(ctx);
		expect(read()).toContain("#123456");
		// Editor-shell sync is chrome only: never copy the attribute or --pg-* into the export.
		expect(read()).not.toContain("data-skin-sync");
		expect(read()).not.toContain("--pg-surface");
		window.getComputedStyle = original;
	});
});
