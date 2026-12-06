import { describe, expect, it } from "vitest";
import { focusLineScrollTop } from "../src/editor/focusLineScroll";

const base = {
	scrollTop: 0,
	clientHeight: 100,
	paddingTop: 10,
	paddingBottom: 10,
	contentTop: 20,
	height: 20,
	maxScroll: 200,
};

describe("focusLineScrollTop", () => {
	it("does nothing when the range is already inside the padded viewport", () => {
		expect(focusLineScrollTop(base)).toBeNull();
	});

	it("scrolls up by the minimum amount when the range bottom is below the viewport", () => {
		expect(focusLineScrollTop({ ...base, contentTop: 90, height: 30 })).toBe(40);
	});

	it("scrolls up when the range starts above the viewport", () => {
		expect(focusLineScrollTop({ ...base, scrollTop: 30, contentTop: 5 })).toBe(5);
	});

	it("anchors at the range start when the range is taller than the viewport", () => {
		expect(
			focusLineScrollTop({ ...base, scrollTop: 0, contentTop: 120, height: 90 }),
		).toBe(120);
	});

	it("clamps the target to maxScroll near the end of the textarea", () => {
		expect(
			focusLineScrollTop({ ...base, contentTop: 70, height: 30, maxScroll: 15 }),
		).toBe(15);
	});

	it("anchors tall ranges at maxScroll when their start is past the scrollable end", () => {
		expect(
			focusLineScrollTop({ ...base, contentTop: 190, height: 100, maxScroll: 160 }),
		).toBe(160);
	});

	it("returns null when the textarea has no scrollable overflow", () => {
		expect(focusLineScrollTop({ ...base, maxScroll: 0 })).toBeNull();
	});
});
