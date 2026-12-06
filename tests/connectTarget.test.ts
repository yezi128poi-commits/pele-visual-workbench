import { describe, expect, it } from "vitest";
import { connectDropState } from "../src/editor/connectTarget";

describe("connectDropState", () => {
	it("treats blank space as no target", () => {
		expect(connectDropState("A", null)).toBe("none");
		expect(connectDropState("A", "")).toBe("none");
	});

	it("marks the source node itself as forbidden", () => {
		expect(connectDropState("A", "A")).toBe("forbidden");
	});

	it("marks any other node as a valid target, including duplicates", () => {
		expect(connectDropState("A", "B")).toBe("valid");
		expect(connectDropState("A", "b")).toBe("valid");
	});
});
