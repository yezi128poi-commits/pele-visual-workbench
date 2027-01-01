// @vitest-environment jsdom
import { EditorView } from "@codemirror/view";
import { Modal, type App } from "obsidian";
import { parse, render } from "pele";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import * as bridge from "../src/editor/cm6Runtime";
import { TreeViewWorkbenchModal } from "../src/treeViewWorkbenchModal";
import { testRuntime } from "./cm6Fixture";
import { installDomHelpers } from "./domHelpers";

const source = "treeView-beta\nsrc/\n└── index.ts\ntest/\n└── index.ts";
const opened: TreeViewWorkbenchModal[] = [];
beforeAll(() => {
	installDomHelpers();
	Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null, configurable: true });
});
afterEach(() => {
	for (const modal of opened.splice(0)) modal.onClose();
	vi.restoreAllMocks();
	document.body.replaceChildren();
});

function setup(text = source) {
	const root = document.body.createDiv();
	const onSave = vi.fn(async (_text: string) => ({ ok: true as const }));
	const onOpenSource = vi.fn();
	const pele = { parse: vi.fn((s: string) => parse(s)), render: vi.fn((s: string) => render(s)) };
	const modal = new TreeViewWorkbenchModal({ app: {} as App, source: text, pele, onSave, onOpenSource });
	const titleEl = root.createDiv();
	Object.assign(modal, {
		modalEl: root, titleEl, contentEl: root.createDiv(),
		scope: { register: vi.fn(), unregister: vi.fn() },
	});
	opened.push(modal);
	modal.onOpen();
	const field = (key: string) => root.querySelector<HTMLInputElement>('[data-field="' + key + '"]')!;
	const click = (selector: string) => root.querySelector<HTMLElement>(selector)!.click();
	const files = () => root.querySelectorAll<SVGGElement>(".pele-tree-file");
	const escape = () => modal.onEscapeKey(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
	return { root, modal, onSave, onOpenSource, titleEl, pele, field, click, files, escape };
}

function key(target: Element, key: string, init?: KeyboardEventInit) {
	const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
	target.dispatchEvent(event);
	return event;
}

it("selects both ways across duplicate names and commits a single targeted SVG rename", () => {
	const { root, files, click, pele, field } = setup();
	click('.pg-tree-row[data-id="2"]');
	expect(files()[0].classList.contains("pg-tree-selected")).toBe(true);
	files()[1].dispatchEvent(new MouseEvent("click", { bubbles: true }));
	expect(root.querySelector<HTMLElement>(".pg-tree-row.is-selected")?.dataset.id).toBe("4");
	files()[1].dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
	const input = root.querySelector<HTMLInputElement>(".pg-anchored-editor input")!;
	input.value = "spec.ts";
	key(input, "Enter");
	expect(pele.render).toHaveBeenCalledTimes(2);
	expect(pele.render).toHaveBeenLastCalledWith(source.replace(/index.ts$/, "spec.ts"));
	expect(field("name").value).toBe("spec.ts");
	key(root, "z", { ctrlKey: true });
	expect(pele.render).toHaveBeenLastCalledWith(source);
	key(root, "z", { ctrlKey: true, shiftKey: true });
	expect(files()[1].dataset.id).toBe("spec.ts");
});

it("commits unsaved properties on source handoff, restores CRLF and protects opaque syntax", () => {
	const { root, click, field, onOpenSource, onSave } = setup((source + "\nclassDef hot fill:red").replace(/\n/g, "\r\n"));
	expect(root.querySelector(".pg-safety-banner")).toBeTruthy();
	click('.pg-tree-row[data-id="2"]');
	field("className").value = "hot";
	field("className").dispatchEvent(new Event("change"));
	field("icon").value = "logos:react";
	field("icon").dispatchEvent(new Event("change"));
	field("comment").focus();
	field("comment").value = "test";
	click(".pg-source-action");
	expect(onOpenSource).toHaveBeenCalledWith(
		"treeView-beta\r\nsrc/\r\n└── index.ts :::hot icon(logos:react) ## test\r\ntest/\r\n└── index.ts\r\nclassDef hot fill:red",
	);
	expect(onSave).not.toHaveBeenCalled();
});

it("isolates focused CM6 keys, saves the latest text and consumes completion, blur, close in order", async () => {
	const runtime = testRuntime();
	const undo = vi.spyOn(runtime.commands, "undo");
	vi.spyOn(bridge, "loadCm6Runtime").mockReturnValue(runtime);
	const close = vi.spyOn(Modal.prototype, "close");
	const { root, escape, onSave, titleEl, pele } = setup();
	const drawer = root.querySelector<HTMLElement>(".pg-tree-drawer")!;
	key(root, "/", { ctrlKey: true });
	expect(drawer.hidden).toBe(false);
	const content = drawer.querySelector<HTMLElement>(".cm-content")!;
	const view = EditorView.findFromDOM(content)!;
	expect(document.activeElement).toBe(content);
	const next = source + "\nREADME.md";
	view.dispatch({ changes: { from: source.length, insert: "\nREADME.md" } });
	key(content, "z", { ctrlKey: true });
	expect(undo).toHaveBeenCalledOnce();
	for (const name of ["Delete", "Enter", "Tab", "ArrowUp", "ArrowDown"]) {
		key(content, name, { altKey: name.startsWith("Arrow") });
	}
	expect(pele.render).toHaveBeenCalledTimes(1);
	view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: next } });
	expect(key(content, "s", { ctrlKey: true }).defaultPrevented).toBe(true);
	await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith(next));
	expect(titleEl.textContent).not.toContain("●");
	view.focus();
	key(content, "/", { metaKey: true });
	expect(drawer.hidden).toBe(true);
	key(root, "/", { ctrlKey: true });
	vi.mocked(runtime.autocomplete.closeCompletion!).mockReturnValueOnce(true);
	escape();
	expect(document.activeElement).toBe(content);
	escape();
	expect(document.activeElement).not.toBe(content);
	expect(close).not.toHaveBeenCalled();
	escape();
	expect(close).toHaveBeenCalledOnce();
});

it("keeps an invalid source draft recoverable and blocks both parse and render failures", async () => {
	const { root, click, onOpenSource, onSave, pele } = setup();
	click(".pg-tree-save");
	expect(onSave).not.toHaveBeenCalled();
	key(root, "/", { ctrlKey: true });
	const area = root.querySelector("textarea")!;
	area.value = source + "\nfoo.ts";
	area.dispatchEvent(new Event("input"));
	pele.parse.mockImplementationOnce(() => { throw new Error("parse"); });
	click(".pg-tree-save");
	expect(pele.parse).toHaveBeenCalledWith(area.value);
	expect(onSave).not.toHaveBeenCalled();
	pele.render.mockImplementationOnce(() => { throw new Error("render"); });
	click(".pg-tree-save");
	expect(onSave).not.toHaveBeenCalled();
	area.value = "broken";
	area.dispatchEvent(new Event("input"));
	click(".pg-tree-save");
	expect(onSave).not.toHaveBeenCalled();
	click(".pg-source-action");
	expect(onOpenSource).toHaveBeenCalledWith("broken");
});

it("hands off the live CM draft after blurring contenteditable, including before debounce", () => {
	vi.spyOn(bridge, "loadCm6Runtime").mockReturnValue(testRuntime());
	const { root, click, onOpenSource, onSave } = setup();
	key(root, "/", { ctrlKey: true });
	const content = root.querySelector<HTMLElement>(".cm-content")!;
	const view = EditorView.findFromDOM(content)!;
	const blurred = vi.fn();
	content.addEventListener("blur", blurred);
	view.dispatch({ changes: { from: source.length, insert: "\nextra.txt" } });
	click(".pg-source-action");
	expect(blurred).toHaveBeenCalledOnce();
	expect(onOpenSource).toHaveBeenCalledWith(source + "\nextra.txt");
	expect(onSave).not.toHaveBeenCalled();
});
