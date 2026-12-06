import { describe, expect, it } from "vitest";
import { cssColorToHex } from "../src/editor/color";

describe("cssColorToHex", () => {
	it("expands hex and rejects alpha values that have no exact hex", () => {
		expect(cssColorToHex("#abc")).toBe("#aabbcc");
		expect(cssColorToHex("#AABBCC")).toBe("#aabbcc");
		expect(cssColorToHex("#aabbccff")).toBe("#aabbcc");
		expect(cssColorToHex("#abcd")).toBeNull();
		expect(cssColorToHex("#aabbcc80")).toBeNull();
	});

	it("parses rgb() with commas, spaces and percentages", () => {
		expect(cssColorToHex("rgb(255, 0, 0)")).toBe("#ff0000");
		expect(cssColorToHex("rgb(255 0 0)")).toBe("#ff0000");
		expect(cssColorToHex("rgb(100% 0% 0%)")).toBe("#ff0000");
		expect(cssColorToHex("rgba(0, 0, 255, 1)")).toBe("#0000ff");
		expect(cssColorToHex("rgba(0, 0, 255, 0.5)")).toBeNull();
		expect(cssColorToHex("rgb(0 0 255 / 50%)")).toBeNull();
	});

	it("parses hsl() and named colours", () => {
		expect(cssColorToHex("hsl(0, 100%, 50%)")).toBe("#ff0000");
		expect(cssColorToHex("hsl(120 100% 25%)")).toBe("#008000");
		expect(cssColorToHex("red")).toBe("#ff0000");
		expect(cssColorToHex("RebeccaPurple")).toBe("#663399");
	});

	it("returns null for transparent, theme variables and unknown text", () => {
		expect(cssColorToHex("transparent")).toBeNull();
		expect(cssColorToHex("var(--pele-edge)")).toBeNull();
		expect(cssColorToHex("not-a-colour")).toBeNull();
		expect(cssColorToHex("")).toBeNull();
		expect(cssColorToHex(undefined)).toBeNull();
	});
});
