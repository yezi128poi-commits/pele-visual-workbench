import * as view from "@codemirror/view";
import * as state from "@codemirror/state";
import { vi } from "vitest";
import type { Cm6Runtime } from "../src/editor/cm6Runtime";

export function testRuntime(): Cm6Runtime {
	return {
		view, state,
		commands: { defaultKeymap: [], history: () => [], undo: () => true, redo: () => true },
		autocomplete: { autocompletion: () => [], snippet: () => () => {}, closeCompletion: vi.fn(() => false) },
		language: { StreamLanguage: { define: () => [] } },
	};
}
