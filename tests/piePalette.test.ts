import { describe, expect, it } from "vitest";
import { parsePie, serializePie } from "../src/dataModel";
import {
	PIE_PALETTE_CUSTOM,
	PIE_PALETTE_PRESETS,
	PIE_PALETTE_SLOTS,
	PIE_PALETTE_THEME,
	applyPiePalette,
	canEditPiePalette,
	choosePiePalette,
	piePaletteColors,
	piePaletteId,
	setPiePaletteColor,
} from "../src/piePalette";

describe("pie palette presets", () => {
	it("updates one existing slot while preserving indentation and its trailing comment", () => {
		const leading = ["---", "config:", "  themeVariables:", '    pie1: "#111111"  # manual color', '    pieOuterStrokeWidth: "5px"', "---"];
		const out = setPiePaletteColor(leading, 1, "#aabbcc");
		expect(out).toEqual(["---", "config:", "  themeVariables:", '    pie1: "#aabbcc"  # manual color', '    pieOuterStrokeWidth: "5px"', "---"]);
		expect(canEditPiePalette(leading)).toBe(true);
	});

	it("inserts a missing slot using the existing child indentation", () => {
		const leading = ["---", "config:", "  themeVariables:", '    pieOuterStrokeWidth: "5px"', "---"];
		expect(setPiePaletteColor(leading, 2, "#abcdef")).toEqual([
			"---", "config:", "  themeVariables:", '    pieOuterStrokeWidth: "5px"', '    pie2: "#abcdef"', "---",
		]);
	});

	it("rejects invalid colors and inline config without changing source", () => {
		const leading = ["---", 'config: {themeVariables: {pie1: "#111111"}}', "---"];
		expect(setPiePaletteColor(leading, 1, "red")).toEqual(leading);
		expect(setPiePaletteColor(leading, 1, "#abcdef")).toEqual(leading);
		expect(canEditPiePalette(leading)).toBe(false);
	});

	it("protects nested themeVariables from direct-slot edits", () => {
		const leading = ["---", "config:", "  pie:", "    themeVariables:", '      pie1: "#112233"', "---"];
		expect(canEditPiePalette(leading)).toBe(false);
		expect(setPiePaletteColor(leading, 2, "#abcdef")).toEqual(leading);
	});

	it("has eight colors per preset", () => {
		for (const preset of PIE_PALETTE_PRESETS) expect(preset.colors).toHaveLength(PIE_PALETTE_SLOTS);
	});

	it("creates a minimal frontmatter block and keeps the pie body intact", () => {
		const leading = applyPiePalette([], "classic");
		expect(leading[0]).toBe("---");
		expect(leading[1]).toBe("config:");
		expect(leading[2]).toBe("  themeVariables:");
		expect(leading[3]).toBe('    pie1: "#4c78a8"');
		expect(leading[10]).toBe('    pie8: "#9d755d"');
		expect(leading[11]).toBe("---");
		expect(piePaletteId(leading)).toBe("classic");

		const source = serializePie({
			leading,
			title: "占比",
			showData: false,
			rows: [{ label: "A", value: "1" }],
			trailing: [],
		});
		expect(source.startsWith("---\nconfig:\n  themeVariables:\n")).toBe(true);
		expect(parsePie(source).leading).toEqual(leading);
		expect(parsePie(source).rows).toEqual([{ label: "A", value: "1" }]);
	});

	it("keeps other frontmatter and config keys when replacing pie entries", () => {
		const leading = [
			"---",
			"title: 占比",
			"tags:",
			"  - 图表",
			"config:",
			"  theme: base",
			"  themeVariables:",
			'    pieOuterStrokeWidth: "5px"',
			'    pie1: "#111111"',
			"  pie:",
			"    textPosition: 0.5",
			"---",
		];
		const out = applyPiePalette(leading, "cool");
		expect(out).toContain("title: 占比");
		expect(out).toContain("  - 图表");
		expect(out).toContain("  theme: base");
		expect(out).toContain('    pieOuterStrokeWidth: "5px"');
		expect(out).toContain("  pie:");
		expect(out).toContain("    textPosition: 0.5");
		expect(out.filter((line) => /^\s*pie[1-8]\s*:/.test(line))).toHaveLength(8);
		expect(piePaletteColors(out)[0]).toBe("#2f6f8f");
		expect(piePaletteId(out)).toBe("cool");
	});

	it("inserts themeVariables under an existing config block", () => {
		const leading = ["---", "config:", "  theme: dark", "---"];
		const out = applyPiePalette(leading, "warm");
		expect(out).toContain("  themeVariables:");
		expect(out.filter((line) => /^\s*pie[1-8]\s*:/.test(line))).toHaveLength(8);
		expect(piePaletteId(out)).toBe("warm");
	});

	it("removes only pie entries when going back to the theme", () => {
		const leading = [
			"---",
			"title: 占比",
			"config:",
			"  themeVariables:",
			'    pieOuterStrokeWidth: "5px"',
			'    pie1: "#111111"',
			'    pie2: "#222222"',
			"---",
		];
		const out = applyPiePalette(leading, PIE_PALETTE_THEME);
		expect(out).toContain('    pieOuterStrokeWidth: "5px"');
		expect(out.some((line) => /^\s*pie[1-8]\s*:/.test(line))).toBe(false);
		expect(out).toContain("title: 占比");
		expect(piePaletteId(out)).toBe(PIE_PALETTE_THEME);
	});

	it("drops the empty frontmatter it created when back to theme", () => {
		const leading = applyPiePalette([], "classic");
		expect(applyPiePalette(leading, PIE_PALETTE_THEME)).toEqual([]);
	});

	it("treats a partial or unknown palette as custom and keeps it untouched", () => {
		const partial = ["---", "config:", "  themeVariables:", '    pie1: "#111111"', "---"];
		expect(piePaletteId(partial)).toBe(PIE_PALETTE_CUSTOM);
		expect(piePaletteColors(partial)).toEqual(["#111111", undefined, undefined, undefined, undefined, undefined, undefined, undefined]);
		const custom = applyPiePalette(partial, "custom");
		expect(custom).toEqual(partial);
	});

	it("replaces duplicate entries in slot order", () => {
		const leading = [
			"---",
			"config:",
			"  themeVariables:",
			'    pie3: "#111111"',
			'    pie1: "#222222"',
			'    pie3: "#333333"',
			"---",
		];
		const out = applyPiePalette(leading, "classic");
		expect(out.filter((line) => /^\s*pie[1-8]\s*:/.test(line))).toHaveLength(8);
		expect(out.filter((line) => line.trim().startsWith("pie3:"))).toHaveLength(1);
		expect(piePaletteColors(out)[2]).toBe("#54a24b");
	});

	it("keeps an inline themeVariables map intact and reports custom", () => {
		const leading = [
			"---",
			"config:",
			'  themeVariables: {pie1: "#ff0000", pieOuterStrokeWidth: "5px"}',
			"---",
		];
		expect(piePaletteId(leading)).toBe(PIE_PALETTE_CUSTOM);
		expect(applyPiePalette(leading, "classic")).toEqual(leading);
		expect(applyPiePalette(leading, PIE_PALETTE_THEME)).toEqual(leading);
	});

	it("keeps an inline config map intact", () => {
		const leading = ["---", 'config: {themeVariables: {pie1: "#ff0000"}}', "---"];
		expect(piePaletteId(leading)).toBe(PIE_PALETTE_CUSTOM);
		expect(applyPiePalette(leading, "warm")).toEqual(leading);
		expect(applyPiePalette(leading, PIE_PALETTE_THEME)).toEqual(leading);
	});

	it("does not treat a nested themeVariables as the config child", () => {
		const leading = [
			"---",
			"config:",
			"  pie:",
			"    themeVariables:",
			'      pie1: "#111111"',
			"---",
		];
		expect(piePaletteId(leading)).toBe(PIE_PALETTE_THEME);
		expect(piePaletteColors(leading).every((color) => color === undefined)).toBe(true);
		const out = applyPiePalette(leading, "classic");
		expect(out).toContain("    themeVariables:");
		expect(out).toContain('      pie1: "#111111"');
		expect(piePaletteId(out)).toBe("classic");
	});

	it("does not treat a nested pie1 as a direct colour slot", () => {
		const leading = [
			"---",
			"config:",
			"  themeVariables:",
			"    pie:",
			'      pie1: "#111111"',
			'    pieOuterStrokeWidth: "5px"',
			"---",
		];
		expect(piePaletteId(leading)).toBe(PIE_PALETTE_THEME);
		expect(piePaletteColors(leading).every((color) => color === undefined)).toBe(true);
		const out = applyPiePalette(leading, "classic");
		expect(out).toContain('      pie1: "#111111"');
		expect(out).toContain('    pieOuterStrokeWidth: "5px"');
		expect(piePaletteId(out)).toBe("classic");
	});

	it("reports no change when an inline config cannot accept a preset", () => {
		const leading = [
			"---",
			"config:",
			'  themeVariables: {pie1: "#ff0000", pieOuterStrokeWidth: "5px"}',
			"---",
		];
		const choice = choosePiePalette(leading, "classic");
		expect(choice.changed).toBe(false);
		expect(choice.active).toBe(PIE_PALETTE_CUSTOM);
		expect(choice.leading).toEqual(leading);
	});

	it("reports changes only when the palette draft actually changes", () => {
		const theme = ["---", "config:", "  theme: base", "---"];
		const applied = choosePiePalette(theme, "classic");
		expect(applied.changed).toBe(true);
		expect(applied.active).toBe("classic");
		const same = choosePiePalette(applied.leading, "classic");
		expect(same.changed).toBe(false);
		expect(same.active).toBe("classic");
		const reversed = choosePiePalette(applied.leading, PIE_PALETTE_THEME);
		expect(reversed.changed).toBe(true);
		expect(reversed.active).toBe(PIE_PALETTE_THEME);
	});

	it("keeps comments before an existing frontmatter block", () => {
		const leading = ["%% 来源：统计", "---", "title: 占比", "---"];
		const out = applyPiePalette(leading, "soft");
		expect(out[0]).toBe("%% 来源：统计");
		expect(out).toContain("title: 占比");
		expect(piePaletteId(out)).toBe("soft");
	});
});
