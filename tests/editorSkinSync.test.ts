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

const css = readFileSync("styles.css", "utf8");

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
		expect(normalizeAppearance({ skin: "paper", scope: "app" }).syncEditor).toBe(false);
		expect(normalizeAppearance({ skin: "paper", scope: "app", syncEditor: true }).syncEditor).toBe(true);
		expect(normalizeAppearance({ skin: "paper", scope: "app", syncEditor: "true" as unknown as boolean }).syncEditor).toBe(false);
	});

	it("adds the sync attribute only when enabled, and updates it live", () => {
		const modal = document.createElement("div");
		modal.className = "pg-modal";
		document.body.appendChild(modal);

		applyAppearance({ skin: "paper", scope: "app", syncEditor: false });
		expect(modal.classList.contains("pele-skin-paper")).toBe(true);
		expect(modal.hasAttribute(SKIN_SYNC_ATTR)).toBe(false);

		applyAppearance({ skin: "paper", scope: "app", syncEditor: true });
		expect(modal.getAttribute(SKIN_SYNC_ATTR)).toBe("paper");

		applyAppearance({ skin: "ink", scope: "app", syncEditor: true });
		expect(modal.classList.contains("pele-skin-ink")).toBe(true);
		expect(modal.classList.contains("pele-skin-paper")).toBe(false);
		expect(modal.getAttribute(SKIN_SYNC_ATTR)).toBe("ink");

		applyAppearance({ skin: "ink", scope: "app", syncEditor: false });
		expect(modal.hasAttribute(SKIN_SYNC_ATTR)).toBe(false);
		expect(modal.classList.contains("pele-skin-ink")).toBe(true);
	});

	it("never attaches sync to obsidian, and closing clears both class and attribute", () => {
		const modal = document.createElement("div");
		modal.className = "pg-modal";
		document.body.appendChild(modal);
		applyAppearance({ skin: "warm", scope: "editor", syncEditor: true });
		expect(modal.getAttribute(SKIN_SYNC_ATTR)).toBe("warm");

		clearEditorAppearance(modal);
		expect(modal.hasAttribute(SKIN_SYNC_ATTR)).toBe(false);
		expect(modal.classList.contains("pele-skin-warm")).toBe(false);

		decorateEditorSkin(modal);
		expect(modal.getAttribute(SKIN_SYNC_ATTR)).toBe("warm");
		applyAppearance({ skin: "obsidian", scope: "app", syncEditor: true });
		expect(modal.hasAttribute(SKIN_SYNC_ATTR)).toBe(false);
		expect(modal.classList.contains("pele-skin-warm")).toBe(false);
	});

	it("keeps chart scope independent from editor sync", () => {
		const modal = document.createElement("div");
		modal.className = "pg-skin-preview";
		document.body.appendChild(modal);

		applyAppearance({ skin: "slate", scope: "editor", syncEditor: true });
		expect(document.body.classList.contains("pele-skin-slate")).toBe(false);
		expect(modal.classList.contains("pele-skin-slate")).toBe(true);
		expect(modal.getAttribute(SKIN_SYNC_ATTR)).toBe("slate");

		applyAppearance({ skin: "slate", scope: "app", syncEditor: true });
		expect(document.body.classList.contains("pele-skin-slate")).toBe(true);
		expect(modal.getAttribute(SKIN_SYNC_ATTR)).toBe("slate");
	});

	it("uses the same selector contract for the settings preview", () => {
		const preview = document.createElement("div");
		preview.className = "pg-skin-preview";
		document.body.appendChild(preview);
		applyAppearance({ skin: "paper", scope: "app", syncEditor: true });
		expect(preview.getAttribute(SKIN_SYNC_ATTR)).toBe("paper");
		const light = block(`body.theme-light :is(${containers})[data-skin-sync="paper"]`);
		expect(light["--pg-surface"]).toBe("#fdfbf7");
		expect(light["--pg-radius"]).toBe("4px");
	});
});

describe("editor skin token blocks", () => {
	it("defines light and dark tokens for all four non-obsidian skins", () => {
		const expected: Record<string, [string, string, string]> = {
			paper: ["#fdfbf7", "#2d2b29", "4px"],
			ink: ["#ffffff", "#161616", "0px"],
			slate: ["#3a4048", "#202328", "6px"],
			warm: ["#f4ebd9", "#36332e", "8px"],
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
		expect(css).toContain(".pg-chip {\n\tborder-radius: 9999px !important;");
		expect(css).toContain(".pg-color-preset,\n.pg-color-swatch {\n\tborder-radius: 50% !important;");
		expect(css).toContain(".pg-zoombar,\n.pg-zoom {\n\tborder-radius: 6px !important;");
		expect(css).not.toMatch(/:is\([^)]*pg-skin-preview[^)]*\)[^{]*\{[^}]*--pg-selection-ring:/);
	});

	it("does not let the sync layer override semantic error, success or shadow tokens", () => {
		for (const skin of ["paper", "ink", "slate", "warm"]) {
			const light = block(`body.theme-light :is(${containers})[data-skin-sync="${skin}"]`);
			for (const token of ["--pg-color-error", "--pg-color-success", "--pg-color-info-text", "--pg-text-faint", "--pg-selection-ring", "--pg-connect-ring", "--pg-shadow-card", "--pg-shadow-overlay", "--pg-shadow-toast"]) {
				expect(light[token], skin + " " + token).toBeUndefined();
			}
		}
	});
});
