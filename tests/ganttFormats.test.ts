import { describe, expect, it } from "vitest";
import { GANTT_DATE_FORMAT_OPTIONS, autoAxisFormat } from "../src/ganttFormats";

describe("gantt date formats", () => {
	it("adds %H:%M for time-only formats with an empty axis", () => {
		expect(autoAxisFormat("HH:mm", "")).toBe("%H:%M");
		expect(autoAxisFormat("HH:mm", "   ")).toBe("%H:%M");
	});

	it("keeps an axis format that already has hours", () => {
		expect(autoAxisFormat("HH:mm", "%H:%M")).toBe("%H:%M");
		expect(autoAxisFormat("HH:mm", "%H时")).toBe("%H时");
	});

	it("does not add hours for date formats", () => {
		expect(autoAxisFormat("YYYY-MM-DD", "")).toBe("");
		expect(autoAxisFormat("YYYY-MM-DD HH:mm", "")).toBe("");
		expect(autoAxisFormat("YYYY", "%Y")).toBe("%Y");
	});

	it("lists every offered format with a human description", () => {
		expect(GANTT_DATE_FORMAT_OPTIONS.length).toBe(5);
		for (const option of GANTT_DATE_FORMAT_OPTIONS) {
			expect(option.value.trim()).not.toBe("");
			expect(option.description.trim()).not.toBe("");
		}
		const values = GANTT_DATE_FORMAT_OPTIONS.map((option) => option.value);
		expect(new Set(values).size).toBe(values.length);
		expect(values).toContain("HH:mm");
	});
});
