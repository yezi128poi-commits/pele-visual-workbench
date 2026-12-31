import { expect, it } from "vitest";
import { probeCm6Exports } from "../src/cm6Probe";

it("reports a missing CM6 subpackage without throwing or hiding other exports", () => {
	const result = probeCm6Exports((name) => {
		if (name === "@codemirror/autocomplete") throw new Error("module unavailable");
		return { EditorView: function EditorView() {}, EditorState: function EditorState() {} };
	});

	expect(result["@codemirror/view"]?.requireAvailable).toBe(true);
	expect(result["@codemirror/view"]?.symbols.EditorView).toBe(true);
	expect(result["@codemirror/view"]?.symbols.Decoration).toBe(false);
	expect(result["@codemirror/autocomplete"]).toEqual({
		requireAvailable: false,
		symbols: { autocompletion: false, CompletionContext: false, snippet: false },
		error: "module unavailable",
	});
	expect(result["@codemirror/commands"]?.requireAvailable).toBe(true);
});
