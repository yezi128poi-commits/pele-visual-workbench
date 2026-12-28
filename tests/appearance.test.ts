// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
	applyAppearance,
	decorateEditorSkin,
	disposeAppearance,
	isAppearanceScope,
	isSkinId,
	SKIN_IDS,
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
		expect(css).toContain(":where(body.theme-light.pele-skin-mist) :where(svg.pele)");
		expect(css).toContain(":where(body.theme-light) :where(.pele-skin-mist) :where(svg.pele)");
		expect(css).toContain("--pele-surface:");
		expect(css).toContain("--pele-series-8:");
		expect(css).not.toContain("--pele-font");
	});

	it("app scope puts the class on body; editor scope leaves notes alone", () => {
		applyAppearance({ skin: "mist", scope: "app", syncEditor: false });
		expect(document.body.classList.contains("pele-skin-mist")).toBe(true);
		expect(document.getElementById("pele-editor-skin-styles")).not.toBeNull();

		applyAppearance({ skin: "mist", scope: "editor", syncEditor: false });
		expect(document.body.classList.contains("pele-skin-mist")).toBe(false);
		const modal = document.createElement("div");
		modal.className = "pg-modal";
		document.body.appendChild(modal);
		decorateEditorSkin(modal);
		expect(modal.classList.contains("pele-skin-mist")).toBe(true);

		applyAppearance({ skin: "obsidian", scope: "app", syncEditor: false });
		expect(document.body.classList.contains("pele-skin-mist")).toBe(false);
		expect(modal.classList.contains("pele-skin-mist")).toBe(false);
		expect(document.getElementById("pele-editor-skin-styles")).toBeNull();
		modal.remove();
	});

	it("dispose removes body, open editor, and injected style artifacts", () => {
		applyAppearance({ skin: "matcha", scope: "app", syncEditor: false });
		const modal = document.createElement("div");
		modal.className = "pg-modal";
		document.body.appendChild(modal);
		decorateEditorSkin(modal);
		expect(document.body.classList.contains("pele-skin-matcha")).toBe(true);
		expect(modal.classList.contains("pele-skin-matcha")).toBe(true);
		expect(document.getElementById("pele-editor-skin-styles")).not.toBeNull();

		disposeAppearance();
		expect(document.body.classList.contains("pele-skin-matcha")).toBe(false);
		expect(modal.classList.contains("pele-skin-matcha")).toBe(false);
		expect(document.getElementById("pele-editor-skin-styles")).toBeNull();
		modal.remove();
	});


	it("keeps series readable with the ink Pele actually selects for each slice", () => {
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

		// Pele picks --pele-fg-on-light (#1f1f1f) or --pele-fg-on-dark (#fff) per slice luminance.
		for (const skin of ["mist", "wisteria", "matcha", "coral"] as const) {
			for (const theme of ["light", "dark"] as const) {
				for (const color of skinSeries(skin, theme) ?? []) {
					const ink = contrast(color, "#1f1f1f") >= contrast(color, "#ffffff") ? "#1f1f1f" : "#ffffff";
					expect(contrast(color, ink), `${skin} ${theme} ${color}`).toBeGreaterThanOrEqual(4.5);
				}
			}
		}
		expect(skinSeries("obsidian", "light")).toBeNull();
	});

	it("normalizes unknown ids and scopes", () => {
		expect(SKIN_IDS).toEqual(["obsidian", "mist", "wisteria", "matcha", "coral"]);
		expect(skinIdOf("mist")).toBe("mist");
		expect(skinIdOf("slate")).toBe("mist");
		expect(skinIdOf("paper")).toBe("coral");
		expect(skinIdOf("warm")).toBe("matcha");
		expect(skinIdOf("ink")).toBe("obsidian");
		expect(skinIdOf("nope")).toBe("obsidian");
		expect(isSkinId("wisteria")).toBe(true);
		expect(isSkinId("slate")).toBe(false);
		expect(isSkinId("nope")).toBe(false);
		expect(isAppearanceScope("editor")).toBe(true);
		expect(isAppearanceScope("elsewhere")).toBe(false);
		expect(skinClass("coral")).toBe("pele-skin-coral");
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
