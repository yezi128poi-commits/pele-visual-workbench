// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
	applyAppearance,
	clearEditorAppearance,
	decorateEditorSkin,
	disposeAppearance,
	normalizeAppearance,
	SKIN_SYNC_ATTR,
} from "../src/appearance";

const css = ["editor-shell.css", "flowchart.css", "chart-appearance.css", "editor-skin.css"]
	.map((file) => readFileSync(`src/styles/${file}`, "utf8"))
	.join("\n");

function block(selector: string): Record<string, string> {
	const start = css.indexOf(selector + " {");
	expect(start, selector).toBeGreaterThanOrEqual(0);
	const open = css.indexOf("{", start);
	const close = css.indexOf("}", open);
	const tokens: Record<string, string> = {};
	for (const match of css.slice(open + 1, close).matchAll(/--pg-([\w-]+):\s*([^;]+);/g)) {
		tokens["--pg-" + match[1]] = match[2].trim();
	}
	return tokens;
}

const containers = ".pg-modal, .pg-tpl-modal, .pg-data-modal, .pg-source-modal, .pg-help-modal, .pg-skin-preview";

afterEach(() => {
	disposeAppearance();
	document.body.replaceChildren();
});

describe("editor skin sync settings", () => {
	it("defaults to off and only opens for an explicit boolean true", () => {
		expect(normalizeAppearance(undefined).syncEditor).toBe(false);
		expect(normalizeAppearance({ skin: "mist", scope: "app" }).syncEditor).toBe(false);
		expect(normalizeAppearance({ skin: "mist", scope: "app", syncEditor: true }).syncEditor).toBe(true);
		expect(normalizeAppearance({ skin: "mist", scope: "app", syncEditor: "true" as unknown as boolean }).syncEditor).toBe(false);
		expect(normalizeAppearance({ skin: "slate" as never }).skin).toBe("mist");
		expect(normalizeAppearance({ skin: "paper" as never }).skin).toBe("coral");
		expect(normalizeAppearance({ skin: "warm" as never }).skin).toBe("matcha");
		expect(normalizeAppearance({ skin: "ink" as never }).skin).toBe("obsidian");
	});

	it("adds the sync attribute only when enabled, and updates it live", () => {
		const modal = document.createElement("div");
		modal.className = "pg-modal";
		document.body.appendChild(modal);

		applyAppearance({ skin: "mist", scope: "app", syncEditor: false });
		expect(modal.classList.contains("pele-skin-mist")).toBe(true);
		expect(modal.hasAttribute(SKIN_SYNC_ATTR)).toBe(false);

		applyAppearance({ skin: "mist", scope: "app", syncEditor: true });
		expect(modal.getAttribute(SKIN_SYNC_ATTR)).toBe("mist");

		applyAppearance({ skin: "wisteria", scope: "app", syncEditor: true });
		expect(modal.classList.contains("pele-skin-wisteria")).toBe(true);
		expect(modal.classList.contains("pele-skin-mist")).toBe(false);
		expect(modal.getAttribute(SKIN_SYNC_ATTR)).toBe("wisteria");

		applyAppearance({ skin: "wisteria", scope: "app", syncEditor: false });
		expect(modal.hasAttribute(SKIN_SYNC_ATTR)).toBe(false);
		expect(modal.classList.contains("pele-skin-wisteria")).toBe(true);
	});

	it("never attaches sync to obsidian, and closing clears both class and attribute", () => {
		const modal = document.createElement("div");
		modal.className = "pg-modal";
		document.body.appendChild(modal);
		applyAppearance({ skin: "matcha", scope: "editor", syncEditor: true });
		expect(modal.getAttribute(SKIN_SYNC_ATTR)).toBe("matcha");

		clearEditorAppearance(modal);
		expect(modal.hasAttribute(SKIN_SYNC_ATTR)).toBe(false);
		expect(modal.classList.contains("pele-skin-matcha")).toBe(false);

		decorateEditorSkin(modal);
		expect(modal.getAttribute(SKIN_SYNC_ATTR)).toBe("matcha");
		applyAppearance({ skin: "obsidian", scope: "app", syncEditor: true });
		expect(modal.hasAttribute(SKIN_SYNC_ATTR)).toBe(false);
		expect(modal.classList.contains("pele-skin-matcha")).toBe(false);
	});

	it("keeps chart scope independent from editor sync", () => {
		const modal = document.createElement("div");
		modal.className = "pg-skin-preview";
		document.body.appendChild(modal);

		applyAppearance({ skin: "coral", scope: "editor", syncEditor: true });
		expect(document.body.classList.contains("pele-skin-coral")).toBe(false);
		expect(modal.classList.contains("pele-skin-coral")).toBe(true);
		expect(modal.getAttribute(SKIN_SYNC_ATTR)).toBe("coral");

		applyAppearance({ skin: "coral", scope: "app", syncEditor: true });
		expect(document.body.classList.contains("pele-skin-coral")).toBe(true);
		expect(modal.getAttribute(SKIN_SYNC_ATTR)).toBe("coral");
	});

	it("uses the same selector contract for the settings preview", () => {
		const preview = document.createElement("div");
		preview.className = "pg-skin-preview";
		document.body.appendChild(preview);
		applyAppearance({ skin: "coral", scope: "app", syncEditor: true });
		expect(preview.getAttribute(SKIN_SYNC_ATTR)).toBe("coral");
		const light = block(`body.theme-light :is(${containers})[data-skin-sync="coral"]`);
		const dark = block(`body.theme-dark :is(${containers})[data-skin-sync="coral"]`);
		expect(light["--pg-surface"]).toBe("#FFFFFF");
		expect(light["--pg-radius"]).toBe("8px");
		expect(light["--pg-color-info"]).toBe("#C24A30");
		expect(dark["--pg-color-info"]).toBe("#FF9E94");
	});
});

describe("editor skin token blocks", () => {
	it("defines light and dark tokens for all four non-obsidian skins", () => {
		const expected: Record<string, [string, string, string]> = {
			mist: ["#FFFFFF", "#11161E", "8px"],
			wisteria: ["#FFFFFF", "#14131E", "8px"],
			matcha: ["#FFFFFF", "#111A16", "8px"],
			coral: ["#FFFFFF", "#121620", "8px"],
		};
		for (const [skin, [lightSurface, darkSurface, radius]] of Object.entries(expected)) {
			const light = block(`body.theme-light :is(${containers})[data-skin-sync="${skin}"]`);
			const dark = block(`body.theme-dark :is(${containers})[data-skin-sync="${skin}"]`);
			expect(light["--pg-surface"], skin + " light surface").toBe(lightSurface);
			expect(dark["--pg-surface"], skin + " dark surface").toBe(darkSurface);
			expect(light["--pg-radius"], skin + " light radius").toBe(radius);
			expect(dark["--pg-radius"], skin + " dark radius").toBe(radius);
			for (const token of ["--pg-panel", "--pg-text", "--pg-text-muted", "--pg-border", "--pg-color-info", "--pg-gray-50", "--pg-gray-100", "--pg-gray-200", "--pg-gray-400", "--pg-gray-500", "--pg-gray-600", "--pg-gray-900"]) {
				expect(light[token], skin + " light " + token).toBeTruthy();
				expect(dark[token], skin + " dark " + token).toBeTruthy();
			}
		}
	});

	it("keeps one unsynced focus ring and fixed shapes", () => {
		expect(block(":root")["--pg-focus-ring"]).toBe("#2196f3");
		expect(block("body.theme-dark")["--pg-focus-ring"]).toBe("#64b5f6");
		expect(css).toContain("outline: 2px solid var(--pg-focus-ring)");
		expect(css).toMatch(/\.pg-chip\s*\{[^}]*border-radius:\s*9999px\s*!important;/);
		for (const control of ["pg-color-preset", "pg-color-swatch"]) {
			expect(css, control).toMatch(new RegExp(`\\.${control}\\s*\\{[^}]*border-radius:\\s*50%\\s*!important;`));
		}
		for (const control of ["pg-zoombar", "pg-zoom"]) {
			expect(css, control).toMatch(new RegExp(`\\.${control}\\s*\\{[^}]*border-radius:\\s*6px\\s*!important;`));
		}
		expect(css).not.toMatch(/:is\([^)]*pg-skin-preview[^)]*\)[^{]*\{[^}]*--pg-selection-ring:/);
	});

	it("does not let the sync layer override semantic error, success or shadow tokens", () => {
		for (const skin of ["mist", "wisteria", "matcha", "coral"]) {
			const light = block(`body.theme-light :is(${containers})[data-skin-sync="${skin}"]`);
			for (const token of ["--pg-color-error", "--pg-color-success", "--pg-color-info-text", "--pg-text-faint", "--pg-selection-ring", "--pg-connect-ring", "--pg-shadow-card", "--pg-shadow-overlay", "--pg-shadow-toast"]) {
				expect(light[token], skin + " " + token).toBeUndefined();
			}
		}
	});
});
