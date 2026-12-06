import { describe, expect, it } from "vitest";
import { multilineLabelAction } from "../src/editor/mindmapLabelShortcuts";

describe("multiline mindmap label shortcuts", () => {
	it("turns plain Enter into a newline", () => {
		expect(multilineLabelAction("Enter", {}, false)).toBe("newline");
	});

	it("commits with Ctrl+Enter or Cmd+Enter", () => {
		expect(multilineLabelAction("Enter", { ctrlKey: true }, false)).toBe("commit");
		expect(multilineLabelAction("Enter", { metaKey: true }, false)).toBe("commit");
	});

	it("leaves Tab to focus traversal", () => {
		expect(multilineLabelAction("Tab", {}, false)).toBe("focus");
		expect(multilineLabelAction("Tab", { shiftKey: true }, false)).toBe("focus");
	});

	it("moves among siblings only on plain Alt+Arrow", () => {
		expect(multilineLabelAction("ArrowUp", { altKey: true }, false)).toBe("move");
		expect(multilineLabelAction("ArrowDown", { altKey: true }, false)).toBe("move");
		expect(multilineLabelAction("ArrowDown", { altKey: true, shiftKey: true }, false)).toBe("none");
		expect(multilineLabelAction("ArrowDown", { altKey: true, ctrlKey: true }, false)).toBe("none");
	});

	it("does nothing structural while an IME composition is active", () => {
		expect(multilineLabelAction("Enter", {}, true)).toBe("none");
		expect(multilineLabelAction("Tab", {}, true)).toBe("none");
		expect(multilineLabelAction("ArrowDown", { altKey: true }, true)).toBe("none");
	});
});
