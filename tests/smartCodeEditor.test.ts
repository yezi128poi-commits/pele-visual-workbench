// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { EditorView } from "@codemirror/view";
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
	expect(editor.getValue()).toBe('pie\r\n  "其他" : 10\r\n  "A": 40');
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

it("inserts line snippets below a nonempty caret line using that line's indent and preserves CRLF", () => {
	const source = "pie\r\n  \"A\": 40\r\n  \"B\": 60";
	const editor = createSmartCodeEditor(document.body, { value: source, runtime: null, onChange: vi.fn() });
	const area = document.querySelector<HTMLTextAreaElement>("textarea")!;
	area.setSelectionRange(source.indexOf("B") + 1, source.indexOf("B") + 1);
	editor.insertSnippet('    "${1:Other}" : ${2:10}', { asLine: true });
	expect(editor.getValue()).toBe(`${source}\r\n  "Other" : 10`);
	expect(area.selectionStart).toBe(area.selectionEnd);
	editor.dispose();
});

it("replaces a blank whitespace line and keeps multiline snippet indentation consistent", () => {
	const editor = createSmartCodeEditor(document.body, { value: "flowchart TB\n    ", runtime: null, onChange: vi.fn() });
	const area = document.querySelector<HTMLTextAreaElement>("textarea")!;
	area.setSelectionRange(area.value.length, area.value.length);
	editor.insertSnippet("    subgraph Group\n        A --> B\n    end", { asLine: true });
	expect(editor.getValue()).toBe("flowchart TB\n    subgraph Group\n        A --> B\n    end");
	editor.dispose();
});

it.each([true, false])("scrolls without moving focus or the selection (CM6: %s)", cm => {
	const runtime = cm ? testRuntime() : null;
	const changed = vi.fn();
	const editor = createSmartCodeEditor(document.body, {
		value: "a\nb\nc", runtime, onChange: changed,
	});
	const button = document.createElement("button");
	document.body.append(button);
	try {
		editor.scrollToLine(2);
		button.focus();
		const scroll = cm ? vi.spyOn(EditorView, "scrollIntoView") : null;
		editor.scrollToLine(3, { focus: false });
		expect(document.activeElement).toBe(button);
		expect(editor.getCursorLine()).toBe(2);
		expect(changed).not.toHaveBeenCalled();
		if (scroll) expect(scroll).toHaveBeenCalledWith(4, { y: "center" });
		else {
			const area = document.querySelector("textarea")!;
			expect([area.selectionStart, area.selectionEnd, area.scrollTop]).toEqual([2, 3, 36]);
		}
	} finally {
		vi.restoreAllMocks();
		editor.dispose();
		button.remove();
	}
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
		expect(document.querySelector(".pg-code-error .pg-code-ghost")?.textContent).toContain("格式：");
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

it("keeps ghost hints off nonempty lines", () => {
	const editor = createSmartCodeEditor(document.body, { value: "pie\n  \"A\": 40", runtime: testRuntime(), onChange: vi.fn() });
	try {
		editor.setGuide(guideFor("pie"));
		editor.scrollToLine(2);
		expect(document.querySelector(".pg-code-ghost")).toBeNull();
	} finally { editor.dispose(); }
});

it.each([true, false])("coalesces physical line changes, preserves errors, and disposes subscriptions (CM6 %s)", async cm => {
	const original = "eventmodeling\r\ndata Save {\r\n    \r\n}";
	const onChange = vi.fn();
	const editor = createSmartCodeEditor(document.body, {
		value: original, guide: guideFor(original), runtime: cm ? testRuntime() : null, onChange,
	});
	const listener = vi.fn();
	const off = editor.onCursorLineChange(listener);
	const tick = () => new Promise(resolve => window.requestAnimationFrame(resolve));
	try {
		expect(editor.isCm6Active()).toBe(cm);
		editor.scrollToLine(2);
		editor.scrollToLine(3, { caretOnly: true });
		editor.setFocusLine(3);
		editor.setErrorLine(3);
		await tick();
		expect(listener.mock.calls).toEqual([[3]]);
		expect(document.querySelector(".pg-smart-focus-line")).toBeTruthy();
		if (cm) {
			expect(document.querySelector(".pg-smart-focus-line.pg-code-error .pg-code-ghost")?.textContent).toContain("price: number");
		} else expect(document.querySelector("textarea")?.getAttribute("aria-invalid")).toBe("true");
		editor.setFocusLine(null);
		expect(document.querySelector(".pg-smart-focus-line")).toBeNull();
		if (cm) {
			expect(document.querySelector(".pg-code-error")).toBeTruthy();
			const view = EditorView.findFromDOM(document.querySelector(".cm-content")!)!;
			view.dispatch({ selection: { anchor: view.state.doc.line(2).from } });
		} else {
			const area = document.querySelector("textarea")!;
			area.setSelectionRange(15, 15);
			area.dispatchEvent(new Event("selectionchange"));
		}
		await tick();
		expect(listener.mock.calls).toEqual([[3], [2]]);
		editor.setFocusLine(2);
		if (cm) {
			const view = EditorView.findFromDOM(document.querySelector(".cm-content")!)!;
			view.dispatch({ selection: { anchor: view.state.doc.line(2).from + 1 } });
		} else {
			const area = document.querySelector("textarea")!;
			area.setSelectionRange(16, 16);
			area.dispatchEvent(new Event("selectionchange"));
		}
		expect(document.querySelector(".pg-smart-focus-line")).toBeNull();
		editor.scrollToLine(2);
		await tick();
		expect(listener).toHaveBeenCalledTimes(2);
		expect(onChange).not.toHaveBeenCalled();
		expect(editor.getValue()).toBe(original);
		off();
		editor.scrollToLine(1);
		await tick();
		expect(listener).toHaveBeenCalledTimes(2);
		editor.onCursorLineChange(listener);
		editor.scrollToLine(4);
	} finally { editor.dispose(); }
	await tick();
	expect(listener).toHaveBeenCalledTimes(2);
});
