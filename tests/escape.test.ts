import { describe, expect, it } from "vitest";
import { decideEscapeStep } from "../src/editor/escape";

describe("Esc layer order", () => {
	it("blurs a focused field instead of closing the editor", () => {
		expect(decideEscapeStep({ typing: true, overlayOpen: false, hasSelection: false })).toBe("blur-input");
	});

	it("focus wins even when an overlay is open and something is selected", () => {
		expect(decideEscapeStep({ typing: true, overlayOpen: true, hasSelection: true })).toBe("blur-input");
	});

	it("closes the overlay before touching selection", () => {
		expect(decideEscapeStep({ typing: false, overlayOpen: true, hasSelection: true })).toBe("close-overlay");
	});

	it("clears selection before closing the editor", () => {
		expect(decideEscapeStep({ typing: false, overlayOpen: false, hasSelection: true })).toBe("clear-selection");
	});

	it("closes the editor only when no earlier layer applies", () => {
		expect(decideEscapeStep({ typing: false, overlayOpen: false, hasSelection: false })).toBe("close-editor");
	});
});
