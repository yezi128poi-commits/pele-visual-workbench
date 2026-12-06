// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
	applyAppearance,
	decorateEditorSkin,
	disposeAppearance,
	isAppearanceScope,
	isSkinId,
	skinClass,
	skinCss,
	skinSeries,
	skinIdOf,
} from "../src/appearance";
import { withSnapshotBackground, withoutSnapshotBackground, type Snapshot } from "../src/snapshot";

afterEach(() => disposeAppearance());

describe("appearance skins", () => {
	it("generates zero-specificity rules and only verified Pele tokens", () => {
		const css = skinCss();
		expect(css).toContain(":where(body.theme-light.pele-skin-paper) :where(svg.pele)");
		expect(css).toContain(":where(body.theme-light) :where(.pele-skin-paper) :where(svg.pele)");
		expect(css).toContain("--pele-surface:");
		expect(css).toContain("--pele-series-8:");
		expect(css).not.toContain("--pele-font");
	});

	it("app scope puts the class on body; editor scope leaves notes alone", () => {
		applyAppearance({ skin: "paper", scope: "app", syncEditor: false });
		expect(document.body.classList.contains("pele-skin-paper")).toBe(true);
		expect(document.getElementById("pele-editor-skin-styles")).not.toBeNull();

		applyAppearance({ skin: "paper", scope: "editor", syncEditor: false });
		expect(document.body.classList.contains("pele-skin-paper")).toBe(false);
		const modal = document.createElement("div");
		modal.className = "pg-modal";
		document.body.appendChild(modal);
		decorateEditorSkin(modal);
		expect(modal.classList.contains("pele-skin-paper")).toBe(true);

		applyAppearance({ skin: "obsidian", scope: "app", syncEditor: false });
		expect(document.body.classList.contains("pele-skin-paper")).toBe(false);
		expect(modal.classList.contains("pele-skin-paper")).toBe(false);
		expect(document.getElementById("pele-editor-skin-styles")).toBeNull();
		modal.remove();
	});

	it("dispose removes body, open editor, and injected style artifacts", () => {
		applyAppearance({ skin: "warm", scope: "app", syncEditor: false });
		const modal = document.createElement("div");
		modal.className = "pg-modal";
		document.body.appendChild(modal);
		decorateEditorSkin(modal);
		expect(document.body.classList.contains("pele-skin-warm")).toBe(true);
		expect(modal.classList.contains("pele-skin-warm")).toBe(true);
		expect(document.getElementById("pele-editor-skin-styles")).not.toBeNull();

		disposeAppearance();
		expect(document.body.classList.contains("pele-skin-warm")).toBe(false);
		expect(modal.classList.contains("pele-skin-warm")).toBe(false);
		expect(document.getElementById("pele-editor-skin-styles")).toBeNull();
		modal.remove();
	});


	it("keeps ink series readable with Pele's fixed slice label color", () => {
		const contrast = (a: string, b: string): number => {
			const lum = (hex: string): number => {
				const h = hex.replace("#", "");
				const channel = (offset: number): number => {
					const value = parseInt(h.slice(offset, offset + 2), 16) / 255;
					return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
				};
				return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
			};
			const l1 = lum(a);
			const l2 = lum(b);
			return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
		};

		// Pele 在浅色主题给扇区标签固定白字，在深色主题固定 #111；系列色必须让这层文字可读。
		const light = skinSeries("ink", "light");
		const dark = skinSeries("ink", "dark");
		expect(light).not.toBeNull();
		expect(dark).not.toBeNull();
		for (const color of light ?? []) expect(contrast(color, "#ffffff")).toBeGreaterThanOrEqual(3.4);
		for (const color of dark ?? []) expect(contrast(color, "#111111")).toBeGreaterThanOrEqual(4.5);
		expect(skinSeries("obsidian", "light")).toBeNull();
	});

	it("normalizes unknown ids and scopes", () => {
		expect(skinIdOf("ink")).toBe("ink");
		expect(skinIdOf("nope")).toBe("obsidian");
		expect(isSkinId("slate")).toBe(true);
		expect(isSkinId("nope")).toBe(false);
		expect(isAppearanceScope("editor")).toBe(true);
		expect(isAppearanceScope("elsewhere")).toBe(false);
		expect(skinClass("warm")).toBe("pele-skin-warm");
	});
});

describe("export background", () => {
	it("removes only the captured background rect", () => {
		const svg = [
			'<?xml version="1.0" encoding="UTF-8"?>',
			'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10">',
			'<rect data-pele-export-bg="1" fill="#f3efe7" width="10" height="10"/>',
			'<rect id="keep" fill="#ff0000" width="2" height="2"/>',
			"</svg>",
		].join("");
		const snapshot: Snapshot = { svg, width: 10, height: 10, background: "#f3efe7" };
		const out = withoutSnapshotBackground(snapshot);
		expect(out.svg).not.toContain("data-pele-export-bg");
		expect(out.svg).toContain('id="keep"');
		expect(out.background).toBe("transparent");
		expect(out.svg.startsWith("<?xml")).toBe(true);

		const white = withSnapshotBackground(out, "#ffffff");
		expect(white.svg).toContain('data-pele-export-bg="1"');
		expect(white.svg).toContain('fill="#ffffff"');
		expect(white.svg.startsWith("<?xml")).toBe(true);
	});
});
