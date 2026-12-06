import { describe, expect, it } from "vitest";
import {
	BUILTIN_SERIES_PRESETS,
	COLOR_ROUTE_PRESETS,
	cleanSeriesPreset,
	reverseSeriesPreset,
	reverseSeriesStops,
	seriesColors,
	seriesColorsFromStops,
	seriesPresetStops,
} from "../src/colorSeries";
import { CHART_PALETTE_PRESETS } from "../src/palettePresets";
import { setSeries } from "../src/flow/appearance";
import { applyXychartConfig, readXychartConfig } from "../src/xychartConfig";

const EXPECTED: Record<string, string[]> = {
	"violet-sunset": ["#9383CA", "#A785C9", "#B988C6", "#C88BC2", "#D58FBE", "#E095B9", "#E99BB5", "#EFA2B1", "#F4AAAD", "#F8B2AB", "#F9BBAA", "#FAC4AB", "#FACEAE", "#F9D7B2", "#F8E0B8", "#F6E9BF"],
	"blue-orange": ["#3FB8F5", "#59B3FE", "#73AEFF", "#8AA8FF", "#9EA1FF", "#B19AFF", "#C292FC", "#D28CF1", "#E086E2", "#ED80D0", "#F77BBC", "#FE77A5", "#FF788F", "#FF7977", "#FF7A5A", "#FF7A2F"],
	"pink-glow": ["#F7B5CD", "#F3B0CD", "#EEABCE", "#E9A6CE", "#E4A2CF", "#DE9DD0", "#D799D1", "#D195D2", "#CA91D4", "#C38DD5", "#BB8AD6", "#B386D7", "#AA83D7", "#A180D8", "#987DD8", "#8E7AD8"],
	"lime-morning": ["#42BDB2", "#4FC1AF", "#5CC5AC", "#68C9AA", "#74CDA7", "#80D0A5", "#8CD4A4", "#98D7A2", "#A4DAA2", "#B0DDA2", "#BCE0A2", "#C7E3A3", "#D3E5A5", "#DEE8A8", "#E9EBAB", "#F4EDAF"],
};

describe("16-stop colour routes", () => {
	it("keeps all four authored palettes byte-for-byte", () => {
		expect(COLOR_ROUTE_PRESETS.map((p) => p.id)).toEqual(["violet-sunset", "blue-orange", "pink-glow", "lime-morning"]);
		for (const preset of COLOR_ROUTE_PRESETS) {
			const expected = EXPECTED[preset.id].map((color) => color.toLowerCase());
			expect(preset.stops).toEqual(expected);
			expect(preset.first).toBe(expected[0]);
			expect(preset.last).toBe(expected[expected.length - 1]);
			expect(seriesColorsFromStops(expected, 16)).toEqual(expected);
		}
	});

	it("samples any count from the whole band without flooring to a stop", () => {
		const stops = EXPECTED["violet-sunset"].map((color) => color.toLowerCase());
		const eight = seriesColorsFromStops(stops, 8);
		expect(eight).toHaveLength(8);
		expect(eight[0]).toBe(stops[0]);
		expect(eight[7]).toBe(stops[15]);
		expect(new Set(eight).size).toBe(8);
		expect(eight[1]).not.toBe(stops[2]);
		const five = seriesColorsFromStops(stops, 5);
		expect(five).toHaveLength(5);
		expect(five[0]).toBe(stops[0]);
		expect(five[4]).toBe(stops[15]);
	});

	it("returns the original stop at exact positions and the first colour for N=1", () => {
		const stops = EXPECTED["blue-orange"].map((color) => color.toLowerCase());
		const thirtyOne = seriesColorsFromStops(stops, 31);
		for (let index = 0; index < 16; index += 1) {
			expect(thirtyOne[index * 2]).toBe(stops[index]);
		}
		expect(seriesColorsFromStops(stops, 1)).toEqual([stops[0]]);
		expect(seriesColorsFromStops(stops, 0)).toEqual([]);
	});

	it("reverses the complete stop array, not just the endpoints", () => {
		const stops = EXPECTED["pink-glow"].map((color) => color.toLowerCase());
		const reversed = reverseSeriesStops(stops);
		expect(reversed).toEqual([...stops].reverse());
		expect(seriesColorsFromStops(reversed, 16)).toEqual([...stops].reverse());
		const preset = reverseSeriesPreset({ id: "p", name: "p", first: stops[0], last: stops[15], stops });
		expect(preset.stops).toEqual([...stops].reverse());
		expect(preset.first).toBe(stops[15]);
		expect(preset.last).toBe(stops[0]);
	});

	it("samples the same 8 colours for Pie and XY palettes", () => {
		for (const route of COLOR_ROUTE_PRESETS) {
			const palette = CHART_PALETTE_PRESETS.find((p) => p.id === route.id);
			expect(palette).toBeTruthy();
			expect(palette!.colors).toEqual(seriesColorsFromStops(route.stops!, 8));
			expect(palette!.colors).toHaveLength(8);
			expect(palette!.colors[0]).toBe(route.first);
			expect(palette!.colors[7]).toBe(route.last);
		}
	});

	it("drops the four legacy built-ins but still reads old two-colour user data", () => {
		expect(BUILTIN_SERIES_PRESETS.map((p) => p.id)).toEqual(COLOR_ROUTE_PRESETS.map((p) => p.id));
		expect(BUILTIN_SERIES_PRESETS.some((p) => ["outrun", "sunset", "flame", "iceberg"].includes(p.id))).toBe(false);
		const legacy = { id: "old", name: "Old", first: "#1D90D7", last: "#C421BF" };
		expect(seriesPresetStops(legacy)).toEqual(["#1d90d7", "#c421bf"]);
		expect(seriesColors(legacy.first, legacy.last, 5)).toHaveLength(5);
		expect(cleanSeriesPreset(legacy)).toEqual({
			id: "old",
			name: "Old",
			first: "#1d90d7",
			last: "#c421bf",
		});
	});

	it("round-trips a saved 16-stop preset without silently dropping stops", () => {
		const stops = EXPECTED["lime-morning"].map((color) => color.toLowerCase());
		const saved = cleanSeriesPreset({ id: "mine", name: "Mine", first: stops[0], last: stops[15], stops });
		expect(saved).toEqual({ id: "mine", name: "Mine", first: stops[0], last: stops[15], stops });
		expect(saved?.stops).toHaveLength(16);
		expect(cleanSeriesPreset({ id: "bad", name: "Bad", stops: ["#fff"] })).toBeNull();
	});

	it("writes all 16 node fills exactly and stores the full managed series", () => {
		const stops = EXPECTED["violet-sunset"].map((color) => color.toLowerCase());
		const ids = Array.from({ length: 16 }, (_, index) => "n" + index);
		const state = setSeries(null, ids, stops[0], stops[15], stops);
		expect(state).toBeTruthy();
		expect(state!.series).toEqual({ first: stops[0], last: stops[15], stops, ids });
		expect(ids.map((id) => state!.entries[id].fill)).toEqual(stops);
	});

	it("keeps the legacy two-colour metadata shape when no stops are passed", () => {
		const state = setSeries(null, ["a", "b"], "#1d90d7", "#c421bf");
		expect(state!.series).toEqual({ first: "#1d90d7", last: "#c421bf", ids: ["a", "b"] });
		expect(state!.series!.stops).toBeUndefined();
	});

	it("applies a Pie/XY palette while preserving unrelated YAML keys and comments", () => {
		const lines = [
			"---",
			"config:",
			"  themeVariables:",
			"    xyChart:",
			'      plotColorPalette: "#111111, #222222" # keep me',
			"  xyChart:",
			"    showTitle: false",
			"    width: 800",
			"---",
			"xychart-beta",
			"    bar [1, 2]",
		];
		const result = applyXychartConfig(lines, {
			palette: "violet-sunset",
			showTitle: "default",
			showLegend: "default",
			showDataLabel: "default",
		});
		expect(result.blocked).toBe(false);
		const text = result.leading.join("\n");
		expect(text).toContain("width: 800");
		expect(text).toContain("# keep me");
		expect(text).not.toContain("showTitle: false");
		expect(readXychartConfig(result.leading).palette).toBe("violet-sunset");
	});
});
