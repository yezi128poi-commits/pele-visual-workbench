import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Inspect authored declarations. check:styles verifies that the installed
// stylesheet is generated from these files by the production pipeline.
const stylesDir = new URL("../src/styles/", import.meta.url);
const css = readdirSync(stylesDir)
	.filter((file) => file.endsWith(".css"))
	.map((file) => readFileSync(new URL(file, stylesDir), "utf8"))
	.join("\n");

function tokenBlock(selector: string): Record<string, string> {
	const start = css.indexOf(selector + " {");
	expect(start, selector + " exists").toBeGreaterThanOrEqual(0);
	const open = css.indexOf("{", start);
	const close = css.indexOf("}", open);
	const body = css.slice(open + 1, close);
	const tokens: Record<string, string> = {};
	for (const match of body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) tokens[match[1]] = match[2].trim();
	return tokens;
}

const light = tokenBlock(":root");
const dark = tokenBlock("body.theme-dark");

function rgb(hex: string): [number, number, number] {
	const value = hex.replace("#", "");
	expect(value, hex + " is a 6-digit hex").toMatch(/^[0-9a-f]{6}$/i);
	return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16) / 255) as [number, number, number];
}

function luminance(hex: string): number {
	const [r, g, b] = rgb(hex).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
	const l1 = luminance(a);
	const l2 = luminance(b);
	return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function expectContrast(tokens: Record<string, string>, fg: string, bg: string, min: number): void {
	const foreground = tokens[fg];
	const background = tokens[bg];
	expect(foreground, fg).toBeTruthy();
	expect(background, bg).toBeTruthy();
	expect(contrast(foreground, background), fg + " on " + bg + " (need " + min + ":1)").toBeGreaterThanOrEqual(min);
}

describe("UI design tokens", () => {
	it("keeps light-theme text readable on both panel and card surfaces", () => {
		for (const fg of ["--pg-text", "--pg-text-muted", "--pg-text-faint"]) {
			for (const bg of ["--pg-surface", "--pg-panel", "--pg-gray-50"]) expectContrast(light, fg, bg, 4.5);
		}
		for (const fg of ["--pg-color-info-text", "--pg-color-success-text", "--pg-color-warning-text", "--pg-color-error-text"]) {
			expectContrast(light, fg, "--pg-surface", 4.5);
		}
	});

	it("keeps dark-theme text at AAA contrast and avoids a pure-black background", () => {
		for (const fg of ["--pg-text", "--pg-text-muted", "--pg-text-faint"]) {
			for (const bg of ["--pg-surface", "--pg-panel", "--pg-gray-50"]) expectContrast(dark, fg, bg, 7);
		}
		for (const fg of ["--pg-color-info-text", "--pg-color-success-text", "--pg-color-warning-text", "--pg-color-error-text"]) {
			expectContrast(dark, fg, "--pg-surface", 7);
		}
		expect(dark["--pg-panel"].toLowerCase()).not.toBe("#000000");
	});

	it("uses a 6px radius and a semantic selection/connect ring in both themes", () => {
		expect(light["--pg-radius"]).toBe("6px");
		expect(light["--pg-selection-ring"]).toBe(light["--pg-color-info"]);
		expect(light["--pg-connect-ring"]).toBe(light["--pg-color-info"]);
		expect(dark["--pg-selection-ring"]).toBe(dark["--pg-color-info"]);
		expect(dark["--pg-connect-ring"]).toBe(dark["--pg-color-info"]);
	});

	it("keeps primary button text at AA contrast across the synced editor skins", () => {
		const shell = ":is(.pg-modal, .pg-tpl-modal, .pg-data-modal, .pg-source-modal, .pg-help-modal, .pg-skin-preview)";
		const button = `${shell}[data-skin-sync] button.mod-cta`;
		const lightButton = tokenBlock(button);
		const darkButton = tokenBlock(`body.theme-dark ${button}`);
		expect(lightButton["--interactive-accent"]).toBe("var(--pg-cta-fill, var(--pg-color-info))");
		expect(lightButton["--interactive-accent-hover"]).toBe("var(--interactive-accent)");
		expect(darkButton["--text-on-accent"]).toBe("#121620");
		for (const theme of ["light", "dark"]) {
			const ink = (theme === "dark" ? darkButton : lightButton)["--text-on-accent"];
			for (const skin of ["mist", "wisteria", "matcha", "coral"]) {
				const tokens = tokenBlock(`body.theme-${theme} ${shell}[data-skin-sync="${skin}"]`);
				const fill = tokens["--pg-cta-fill"] ?? tokens["--pg-color-info"];
				expect(contrast(ink, fill), `${skin} ${theme} CTA`).toBeGreaterThanOrEqual(4.5);
			}
		}
	});

	it("uses one 6px radius for modal controls while keeping cells and circles special", () => {
		expect(css).toContain(":is(.pg-modal, .pg-tpl-modal, .pg-data-modal, .pg-source-modal, .pg-help-modal, .pg-skin-preview) :is(");
		expect(css).toMatch(/button:not\(\.pg-seg\),[\s\S]*?textarea:not\(\.pg-code\)/);
		expect(css).toContain("button.pg-seg:not(:disabled):hover");
		// Skins may set 4/8px radii and the zoom bar stays 6px; no ad-hoc values.
		const rawPx = [...css.matchAll(/border-radius:\s*([1-9]\d*px);/g)]
			.map((m) => m[1])
			.filter((value) => !["4px", "6px", "8px", "999px"].includes(value));
		expect(rawPx).toEqual([]);
		// Wardley anchors are now native SVG marks. Only these five badges remain.
		const pills = [...css.matchAll(/(\.pg-[\w-]+)\s*\{[^{}]*border-radius: 999px;/g)].map(match => match[1]);
		expect(pills.sort()).toEqual([".pg-journey-lane-count", ".pg-kanban-count", ".pg-status-action", ".pg-tpl-mode", ".pg-tpl-tag"]);
		expect(css.match(/border-radius: 999px;/g)).toHaveLength(pills.length);
		expect(css).toMatch(/\.pg-chip\s*\{[^}]*border-radius:\s*9999px\s*!important;/);
	});

	it("keeps the 96vh modal height caps in the generated stylesheet", () => {
		const generated = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
		for (const modal of ["pg-modal", "pg-data-modal", "pg-tpl-modal", "pg-gantt-modal"]) {
			expect(generated, modal).toMatch(new RegExp(`\\.${modal}(?=\\s*[{,])[^{}]*\\{[^}]*max-height:\\s*96vh\\b`));
		}
	});

	it("defines hover, active and disabled states for buttons without tinting colour chips", () => {
		expect(css).toContain("button:not(.pg-seg):not(.mod-cta):not(.is-accent)");
		expect(css).toContain(":not(:disabled):hover");
		expect(css).toContain(":not(:disabled):active");
		expect(css).toContain("button.mod-cta:not(:disabled):hover");
		expect(css).toContain("button:disabled");
		expect(css).toContain("not(.is-disabled):hover");
		expect(css).toContain("not(.pg-appearance-swatch)");
		expect(css).toContain("not(.pg-color-preset)");
		expect(css).toContain("not(.pg-preset-apply)");
		expect(css).toContain("not(.pg-swatch)");
		expect(css).toContain("opacity: 0.45");
		expect(css).toContain("button.is-disabled:hover");
	});

	it("styles the save toast with theme tokens and a reduced-motion fallback", () => {
		expect(light["--pg-shadow-toast"]).toBeTruthy();
		expect(dark["--pg-shadow-toast"]).toBeTruthy();
		expect(css).toContain(".pg-toast-host");
		expect(css).toContain("box-shadow: var(--pg-shadow-toast)");
		expect(css).toContain(".pg-toast.is-in");
		expect(css).toContain(".pg-toast.is-out");
		expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.pg-toast \{ transition: none; \}/);
	});

	it("keeps the SVG selection ring and reduced-motion guard in CSS", () => {
		expect(css).toContain("g.pele-node.pg-selected > :is(rect, path, polygon, circle, ellipse)");
		expect(css).toContain("g.pele-node.pg-connect-target > :is(rect, path, polygon, circle, ellipse)");
		expect(css).toContain("@media (prefers-reduced-motion: reduce)");
		expect(css).toContain("drop-shadow(2px 0 0 var(--pg-selection-ring))");
	});

	it("lifts colour chips on hover without overriding reduced-motion", () => {
		expect(css).toContain(".pg-appearance-swatch:hover");
		expect(css).toContain(".pg-color-preset:hover");
		expect(css).toContain(".pg-swatch:hover");
		expect(css).toMatch(/transform:\s*scale\(1\.12\)/);
		expect(css).toMatch(/transform:\s*scale\(1\.06\)/);
		expect(css).toContain("cubic-bezier(0.34, 1.56, 0.64, 1)");
		expect(css).toMatch(/box-shadow:\s*\n?\s*0 3px 10px rgb\(0 0 0 \/ 18%\)/);
		expect(css).toContain("z-index: 10");
		// The reduced-motion branch must explicitly cancel the scale.
		expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.pg-appearance-swatch:hover,[\s\S]*?transform: none;/);
	});

	it("tightens the save toast on narrow viewports", () => {
		expect(css).toMatch(/@media \(max-width: 560px\) \{[\s\S]*?\.pg-toast-host \{ bottom: 20px; \}/);
		expect(css).toMatch(/@media \(max-width: 560px\) \{[\s\S]*?max-width: calc\(100vw - 24px\)/);
		expect(css).toMatch(/@media \(max-width: 560px\) \{[\s\S]*?padding: 8px 12px/);
		expect(css).toMatch(/@media \(max-width: 360px\) \{[\s\S]*?max-width: calc\(100vw - 16px\)/);
		expect(css).toMatch(/@media \(max-width: 360px\) \{[\s\S]*?padding: 7px 10px/);
	});

	it("animates only the custom menus and refines selection rings on 2dppx", () => {
		expect(css).toContain("@keyframes pg-menu-in");
		expect(css).toContain(".pg-gantt-drawer");
		expect(css).toContain(".pg-edge-menu");
		expect(css).toContain("cubic-bezier(0.16, 1, 0.3, 1)");
		expect(css).toContain("@media (min-resolution: 2dppx)");
		expect(css).toMatch(/drop-shadow\(1\.5px 0 0 var\(--pg-selection-ring\)\)/);
		expect(css).toMatch(/drop-shadow\(1px 0 0 var\(--pg-selection-ring\)\)/);
	});

	it("shows a red forbidden ring when dragging an edge back onto its source", () => {
		expect(css).toContain(".pg-stage g.pele-node.pg-drop-forbidden > :is(rect, path, polygon, circle, ellipse)");
		expect(css).toContain("cursor: not-allowed");
		expect(css).toMatch(/drop-shadow\(2px 0 0 var\(--pg-color-error\)\)/);
		expect(css).toMatch(/@media \(min-resolution: 2dppx\) \{[\s\S]*?pg-drop-forbidden[\s\S]*?drop-shadow\(1\.5px 0 0 var\(--pg-color-error\)\)/);
	});

	it("locks the primary button and shows a spinner while saving", () => {
		expect(css).toContain("button.mod-cta.is-saving");
		expect(css).toContain("pointer-events: none");
		expect(css).toContain("animation: pg-spin 0.65s linear infinite");
		expect(css).toContain("animation: pg-spin-slow 2s steps(8) infinite !important");
	});

	it("fades the source band in and layers the child-drop target", () => {
		expect(css).toContain("@keyframes pg-focus-line-in");
		expect(css).toMatch(/\.pg-code-focus-line\.is-visible \{[\s\S]*?animation: pg-focus-line-in 140ms ease-out/);
		expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.pg-code-focus-line\.is-visible \{ animation: none; \}/);
		expect(css).toMatch(/\.pg-mm-row\.is-drop-target \{[\s\S]*?background: color-mix\(in srgb, var\(--interactive-accent\) 7%/);
		expect(css).toMatch(/\.pg-mm-row\.is-drop-target \{[\s\S]*?inset 0 0 0 1px color-mix/);
	});

	it("adds quiet input hover and contained inspector scrolling", () => {
		expect(css).toMatch(/:not\(:disabled\):hover:not\(:focus\)/);
		expect(css).toContain("border-color: var(--pg-gray-400)");
		expect(css).toContain("scroll-behavior: smooth");
		expect(css).toContain("overscroll-behavior: contain");
	});
});
