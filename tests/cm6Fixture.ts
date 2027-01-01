import * as view from "@codemirror/view";
import * as state from "@codemirror/state";
import { vi } from "vitest";
import type { Cm6Runtime } from "../src/editor/cm6Runtime";

export function testRuntime(): Cm6Runtime {
	// CM6 measures text on the first animation frame. JSDOM has no Range layout.
	Range.prototype.getClientRects ??= () => document.body.getClientRects();
	Range.prototype.getBoundingClientRect ??= () => new DOMRect();
	return {
		view, state,
		commands: { defaultKeymap: [], history: () => [], undo: () => true, redo: () => true },
		autocomplete: { autocompletion: () => [], snippet: () => () => {}, closeCompletion: vi.fn(() => false) },
		language: { StreamLanguage: { define: () => [] } },
	};
}
