import { describe, expect, it } from "vitest";
import {
	applyXychartConfig,
	readXychartConfig,
	xychartConfigIssue,
	inlineXychartConfigIssue,
	XYCHART_PALETTE_CUSTOM,
	XYCHART_PALETTE_PRESETS,
	XYCHART_PALETTE_THEME,
	type XychartConfigDraft,
} from "../src/xychartConfig";

const NL = String.fromCharCode(10);

const BODY = ["xychart", '    title "月度产出"', "    x-axis [Jan, Feb]", "    bar [1, 2]"];

const CUSTOM = [
	"---",
	"title: 测试",
	"tags: [图表]",
	"config:",
	"  themeVariables:",
	"    xyChart:",
	'      plotColorPalette: "#000000, #0000FF, #00FF00, #FF0000"',
	"  xyChart:",
	"    width: 900",
	"    showTitle: false",
	"---",
];

function draft(patch: Partial<XychartConfigDraft> = {}): XychartConfigDraft {
	return {
		palette: XYCHART_PALETTE_THEME,
		showTitle: "default",
		showLegend: "default",
		showDataLabel: "default",
		...patch,
	};
}

describe("xychart config reading", () => {
	it("returns theme/default when there is no frontmatter config", () => {
		const read = readXychartConfig(BODY);
		expect(read.palette).toBe(XYCHART_PALETTE_THEME);
		expect(read.showTitle).toBe("default");
		expect(read.showLegend).toBe("default");
		expect(read.showDataLabel).toBe("default");
		expect(read.blocked).toBe(false);
	});

	it("reads a partial hand-written palette as custom and keeps title/width", () => {
		const read = readXychartConfig(CUSTOM);
		expect(read.palette).toBe(XYCHART_PALETTE_CUSTOM);
		expect(read.showTitle).toBe("off");
		expect(read.showLegend).toBe("default");
		expect(read.blocked).toBe(false);
	});

	it("reports exactly eight preset colours as that preset", () => {
		const preset = XYCHART_PALETTE_PRESETS[0];
		const lines = [
			"---",
			"config:",
			"  themeVariables:",
			"    xyChart:",
			'      plotColorPalette: "' + preset.colors.join(", ") + '"',
			"---",
		];
		expect(readXychartConfig(lines).palette).toBe(preset.id);
	});

	it("recognises a preset case-insensitively and ignores a trailing comment", () => {
		const preset = XYCHART_PALETTE_PRESETS[0];
		const lines = [
			"---",
			"config:",
			"  themeVariables:",
			"    xyChart:",
			'      plotColorPalette: "' + preset.colors.join(", ").toUpperCase() + '" # 手写说明',
			"---",
		];
		expect(readXychartConfig(lines).palette).toBe(preset.id);
	});

	it("does not guess a preset for partial or longer lists", () => {
		const preset = XYCHART_PALETTE_PRESETS[0];
		const partial = ["---", "config:", "  themeVariables:", "    xyChart:", '      plotColorPalette: "' + preset.colors.slice(0, 4).join(", ") + '"', "---"];
		const longer = ["---", "config:", "  themeVariables:", "    xyChart:", '      plotColorPalette: "' + [...preset.colors, "#000000"].join(", ") + '"', "---"];
		expect(readXychartConfig(partial).palette).toBe(XYCHART_PALETTE_CUSTOM);
		expect(readXychartConfig(longer).palette).toBe(XYCHART_PALETTE_CUSTOM);
	});

	it("blocks inline config instead of risking a rewrite", () => {
		const inline = ["---", 'config: { themeVariables: { xyChart: { plotColorPalette: "#ff0000" } } }', "---"];
		const read = readXychartConfig(inline);
		expect(read.blocked).toBe(true);
		expect(read.palette).toBe(XYCHART_PALETTE_CUSTOM);
		expect(read.issue).toBe(inlineXychartConfigIssue());
		expect(xychartConfigIssue(inline)).toBe(inlineXychartConfigIssue());
	});

	it("ignores a nested themeVariables with the same name", () => {
		const nested = ["---", "config:", "  pie:", "    themeVariables:", "      xyChart:", '        plotColorPalette: "#ff0000"', "---"];
		const read = readXychartConfig(nested);
		expect(read.palette).toBe(XYCHART_PALETTE_THEME);
		expect(read.blocked).toBe(false);
	});
});

describe("xychart config writing", () => {
	it("creates a minimal frontmatter for a preset and three display switches", () => {
		const result = applyXychartConfig([], draft({ palette: "classic", showTitle: "on", showLegend: "off", showDataLabel: "on" }));
		expect(result.changed).toBe(true);
		expect(result.leading).toEqual([
			"---",
			"config:",
			"  themeVariables:",
			"    xyChart:",
			'      plotColorPalette: "' + XYCHART_PALETTE_PRESETS[0].colors.join(", ") + '"',
			"  xyChart:",
			"    showTitle: true",
			"    showLegend: false",
			"    showDataLabel: true",
			"---",
		]);
		expect(readXychartConfig(result.leading).palette).toBe("classic");
	});

	it("keeps title, tags, width and other keys while changing palette and data label", () => {
		const result = applyXychartConfig(CUSTOM, draft({ palette: "classic", showTitle: "off", showDataLabel: "on" }));
		const out = result.leading.join(NL);
		expect(out).toContain("title: 测试");
		expect(out).toContain("tags: [图表]");
		expect(out).toContain("width: 900");
		expect(out).toContain("showTitle: false");
		expect(out).toContain("showDataLabel: true");
		expect(out).toContain('plotColorPalette: "' + XYCHART_PALETTE_PRESETS[0].colors.join(", ") + '"');
		expect(readXychartConfig(result.leading).palette).toBe("classic");
	});

	it("keeps trailing comments when changing a palette or a display switch", () => {
		const lines = [
			"---",
			"config:",
			"  themeVariables:",
			"    xyChart:",
			'      plotColorPalette: "#111111, #222222" # 手写两色',
			"  xyChart:",
			"    showTitle: false # 演示时隐藏",
			"---",
		];
		const result = applyXychartConfig(lines, draft({ palette: "classic", showTitle: "on" }));
		const out = result.leading.join(NL);
		expect(out).toContain("# 手写两色");
		expect(out).toContain("# 演示时隐藏");
		expect(out).toContain("showTitle: true # 演示时隐藏");
		expect(readXychartConfig(result.leading).palette).toBe("classic");
		expect(readXychartConfig(result.leading).showTitle).toBe("on");
	});

	it("treats custom as a no-op and does not mark unchanged values dirty", () => {
		const result = applyXychartConfig(CUSTOM, draft({ palette: XYCHART_PALETTE_CUSTOM, showTitle: "off" }));
		expect(result.changed).toBe(false);
		expect(result.leading).toEqual(CUSTOM);
	});

	it("removes only the palette and prunes the empty themeVariables, keeping config.xyChart", () => {
		const result = applyXychartConfig(CUSTOM, draft({ showTitle: "off" }));
		const out = result.leading.join(NL);
		expect(out).not.toContain("themeVariables");
		expect(out).not.toContain("plotColorPalette");
		expect(out).toContain("config:");
		expect(out).toContain("xyChart:");
		expect(out).toContain("width: 900");
		expect(out).toContain("showTitle: false");
	});

	it("removes a display key and cleans an otherwise empty frontmatter", () => {
		const lines = ["---", "config:", "  xyChart:", "    showTitle: false", "---"];
		const result = applyXychartConfig(lines, draft({ showTitle: "default" }));
		expect(result.changed).toBe(true);
		expect(result.leading).toEqual([]);
	});

	it("turns an empty xyChart flow map into a block before writing", () => {
		const lines = ["---", "config:", "  xyChart: {}", "---"];
		const result = applyXychartConfig(lines, draft({ showLegend: "off" }));
		expect(result.leading).toEqual(["---", "config:", "  xyChart:", "    showLegend: false", "---"]);
	});

	it("keeps nested same-name keys when adding the outer palette", () => {
		const nested = ["---", "config:", "  pie:", "    themeVariables:", "      xyChart:", '        plotColorPalette: "#ff0000"', "---"];
		const result = applyXychartConfig(nested, draft({ palette: "classic" }));
		const out = result.leading.join(NL);
		expect(out).toContain('plotColorPalette: "#ff0000"');
		expect(readXychartConfig(result.leading).palette).toBe("classic");
	});

	it("leaves inline config untouched", () => {
		const inline = ["---", 'config: { themeVariables: { xyChart: { plotColorPalette: "#ff0000" } } }', "---"];
		const result = applyXychartConfig(inline, draft({ palette: "classic", showTitle: "on" }));
		expect(result.changed).toBe(false);
		expect(result.blocked).toBe(true);
		expect(result.leading).toEqual(inline);
	});
});
