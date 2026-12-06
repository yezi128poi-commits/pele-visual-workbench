import { describe, expect, it } from "vitest";
import { hexToOklch, normalizeHex, oklchToHex, reverseSeries, seriesColors } from "../src/colorSeries";

describe("colorSeries", () => {
	it("keeps exact endpoints and returns count colours", () => {
		const out = seriesColors("#1d90d7", "#c421bf", 5);
		expect(out).toHaveLength(5);
		expect(out[0]).toBe("#1d90d7");
		expect(out[4]).toBe("#c421bf");
		expect(new Set(out).size).toBe(5);
	});

	it("handles one colour and equal endpoints", () => {
		expect(seriesColors("#1d90d7", "#c421bf", 1)).toEqual(["#1d90d7"]);
		expect(seriesColors("#ff0000", "#ff0000", 4)).toEqual(["#ff0000", "#ff0000", "#ff0000", "#ff0000"]);
	});

	it("reverses endpoints without mutating inputs", () => {
		expect(reverseSeries("#111111", "#eeeeee")).toEqual({ first: "#eeeeee", last: "#111111" });
		expect(reverseSeries("not-a-colour", "#eeeeee")).toEqual({ first: "not-a-colour", last: "#eeeeee" });
	});

	it("normalizes short hex and rejects other values", () => {
		expect(normalizeHex("#ABC")).toBe("#aabbcc");
		expect(normalizeHex("rgb(1,2,3)")).toBeNull();
	});

	it("stays in gamut for extreme OKLCH values", () => {
		for (const color of seriesColors("#ff0000", "#00ff00", 16)) {
			expect(color).toMatch(/^#[0-9a-f]{6}$/);
		}
		const oklch = hexToOklch("#00ff00")!;
		expect(oklchToHex({ l: oklch.l, c: 0.9, h: 140 })).toMatch(/^#[0-9a-f]{6}$/);
	});
});
