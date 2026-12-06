import { describe, expect, it } from "vitest";
import { siblingMoveDirection } from "../src/editor/mindmapShortcuts";

describe("mindmap sibling move shortcut", () => {
	it("maps Alt+ArrowUp/Down to -1/1", () => {
		expect(siblingMoveDirection("ArrowUp", { altKey: true })).toBe(-1);
		expect(siblingMoveDirection("ArrowDown", { altKey: true })).toBe(1);
	});

	it("leaves plain arrows for text navigation", () => {
		expect(siblingMoveDirection("ArrowUp", {})).toBeNull();
		expect(siblingMoveDirection("ArrowDown", { altKey: false })).toBeNull();
	});

	it("does not steal modified or shifted combinations", () => {
		expect(siblingMoveDirection("ArrowUp", { altKey: true, ctrlKey: true })).toBeNull();
		expect(siblingMoveDirection("ArrowUp", { altKey: true, metaKey: true })).toBeNull();
		expect(siblingMoveDirection("ArrowDown", { altKey: true, shiftKey: true })).toBeNull();
	});

	it("ignores key repeat so one press moves one slot", () => {
		expect(siblingMoveDirection("ArrowUp", { altKey: true, repeat: true })).toBeNull();
	});

	it("ignores non-arrow keys", () => {
		expect(siblingMoveDirection("Enter", { altKey: true })).toBeNull();
		expect(siblingMoveDirection("a", { altKey: true })).toBeNull();
	});
});
