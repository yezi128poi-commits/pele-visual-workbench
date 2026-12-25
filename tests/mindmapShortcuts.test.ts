import { describe, expect, it } from "vitest";
import { historyShortcut, siblingMoveDirection, verticalNavigationDirection } from "../src/editor/mindmapShortcuts";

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

	it("navigates out of a single-line field and only at line boundaries in multiline text", () => {
		expect(verticalNavigationDirection("ArrowUp", "Draft", 0)).toBe(-1);
		expect(verticalNavigationDirection("ArrowDown", "Draft", 5)).toBe(1);
		expect(verticalNavigationDirection("ArrowUp", "one\ntwo", 5)).toBeNull();
		expect(verticalNavigationDirection("ArrowUp", "one\ntwo", 4)).toBe(-1);
		expect(verticalNavigationDirection("ArrowDown", "one\ntwo", 3)).toBe(1);
	});

	it("keeps native text undo ahead of the modal history while a label edit is pending", () => {
		expect(historyShortcut("z", { ctrlKey: true }, true)).toBe("native");
		expect(historyShortcut("z", { metaKey: true }, false)).toBe("undo");
		expect(historyShortcut("z", { ctrlKey: true, shiftKey: true }, false)).toBe("redo");
		expect(historyShortcut("y", { ctrlKey: true }, false)).toBe("redo");
	});
});
