import { describe, expect, it } from "vitest";
import { nudgeQuadrant, quadrantKeyboardDelta, quantizeQuadrant } from "../src/quadrantModel";

describe("quadrant direct-manipulation math", () => {
	it("quantizes to two decimals and clamps to Pele's 0–1 plane", () => {
		expect(quantizeQuadrant(0.30000000000000004)).toBe(0.3);
		expect(quantizeQuadrant(-0.4)).toBe(0);
		expect(quantizeQuadrant(1.4)).toBe(1);
		expect(quantizeQuadrant(Number.NaN)).toBe(0.5);
	});

	it("nudges one axis without touching the other, with a safe fallback", () => {
		expect(nudgeQuadrant("0.25", 0.01)).toBe("0.26");
		expect(nudgeQuadrant("0.95", 0.1)).toBe("1");
		expect(nudgeQuadrant("0.05", -0.1)).toBe("0");
		expect(nudgeQuadrant("", 0.01)).toBe("0.51");
		expect(nudgeQuadrant("not-a-number", -0.1)).toBe("0.4");
	});

	it("maps arrow keys to 0.01 and Shift+arrow to 0.1", () => {
		expect(quadrantKeyboardDelta("ArrowRight", false)).toEqual({ x: 0.01, y: 0 });
		expect(quadrantKeyboardDelta("ArrowLeft", true)).toEqual({ x: -0.1, y: 0 });
		expect(quadrantKeyboardDelta("ArrowUp", false)).toEqual({ x: 0, y: 0.01 });
		expect(quadrantKeyboardDelta("ArrowDown", true)).toEqual({ x: 0, y: -0.1 });
		expect(quadrantKeyboardDelta("Enter", false)).toBeNull();
	});
});
