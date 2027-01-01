// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { testRuntime } from "./cm6Fixture";
import { createSmartCodeEditor } from "../src/editor/smartCodeEditor";
import { guideFor } from "../src/syntaxGuides";

afterEach(() => document.body.replaceChildren());

it("keeps a toolbar insertion below the header and restores exact line endings in fallback mode", () => {
	const original = "pie\r\n  \"A\": 40";
	const editor = createSmartCodeEditor(document.body, { value: original, runtime: null, onChange: vi.fn() });
	const area = document.querySelector("textarea")!;
	area.setSelectionRange(0, 0);
	editor.insertSnippet(guideFor(original)!.snippets[0].code, { asLine: true });
	expect(editor.getValue()).toBe(original + '\r\n    "Other" : 10');
	editor.dispose();
});

it("falls back on initialization failure and expands placeholders in the selected range", () => {
	const runtime = testRuntime();
	runtime.commands.history = () => { throw new Error("missing history"); };
	const editor = createSmartCodeEditor(document.body, { value: "pie\r\nold", onChange: vi.fn(), runtime });
	expect(editor.isCm6Active()).toBe(false);
	expect(editor.getValue()).toBe("pie\r\nold");
	editor.scrollToLine(2);
	editor.insertSnippet('"${1:Label}" : ${2:10}');
	expect(editor.getValue()).toBe('pie\r\n"Label" : 10');
	const area = document.querySelector("textarea")!;
	expect(area.value.slice(area.selectionStart, area.selectionEnd)).toBe("Label");
	editor.setErrorLine(2);
	expect(area.getAttribute("aria-invalid")).toBe("true");
	expect(editor.consumeEscape()).toBe(true);
	expect(editor.hasFocus()).toBe(false);
	editor.dispose();
});

it("uses a real CM6 view, decorates without editing, and closes completion before blur", () => {
	const runtime = testRuntime();
	const onChange = vi.fn();
	const editor = createSmartCodeEditor(document.body, { value: "pie\r\n", onChange, runtime });
	try {
		expect(editor.isCm6Active()).toBe(true);
		editor.setGuide(guideFor("pie"));
		editor.scrollToLine(2);
		editor.setErrorLine(2);
		expect(document.querySelector(".cm-content[contenteditable=true]")).toBe(document.activeElement);
		expect(document.querySelector(".pg-code-error .pg-code-ghost")?.textContent).toContain("Other");
		expect(editor.getValue()).toBe("pie\r\n");
		expect(onChange).not.toHaveBeenCalled();
		editor.setErrorLine(null);
		expect(document.querySelector(".pg-code-error")).toBeNull();
		editor.insertSnippet('"${1:Pie}" : ${2:40}');
		expect(editor.getValue()).toBe('pie\r\n"Pie" : 40');
		expect(onChange).toHaveBeenCalledOnce();
		vi.mocked(runtime.autocomplete.closeCompletion!).mockReturnValueOnce(true);
		expect(editor.consumeEscape()).toBe(true);
		expect(editor.hasFocus()).toBe(true);
		expect(editor.consumeEscape()).toBe(true);
		expect(editor.consumeEscape()).toBe(false);
		editor.setValue("graph LR");
		expect(editor.getValue()).toBe("graph LR");
	} finally { editor.dispose(); }
	expect(document.querySelector(".cm-editor")).toBeNull();
});
