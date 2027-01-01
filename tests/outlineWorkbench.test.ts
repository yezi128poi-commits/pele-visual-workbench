// @vitest-environment jsdom
import { EditorView } from "@codemirror/view";
import { type App, Modal } from "obsidian";
import { parse, render } from "pele";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import * as bridge from "../src/editor/cm6Runtime";
import { SvgStage } from "../src/editor/svgStage";
import * as exporter from "../src/export";
import { parseIshikawa } from "../src/ishikawaModel";
import { IshikawaWorkbenchModal } from "../src/ishikawaWorkbenchModal";
import { testRuntime } from "./cm6Fixture";
import { installDomHelpers } from "./domHelpers";

const source = "ishikawa-beta\nRoot\nA\n  X\nB";
const edited = source + "\n  Y";
const opened = new Set<IshikawaWorkbenchModal>();
beforeAll(installDomHelpers);
afterEach(() => {
	for (const modal of opened) modal.onClose();
	opened.clear();
	vi.useRealTimers();
	vi.restoreAllMocks();
	document.body.replaceChildren();
});

function setup(partial = false) {
	const root = document.body.createDiv();
	const onSave = vi.fn(async (_text: string) => ({ ok: true as const }));
	const onOpenSource = vi.fn();
	const pele = {
		parse: vi.fn((text: string) => parse(text)),
		render: vi.fn((text: string) => render(text, { measurer: { width: (s, size) => s.length * size * 0.6 } })),
	};
	const initial = parseIshikawa(source);
	if (partial) initial.issues.push({ line: 2, text: "opaque" });
	const modal = new IshikawaWorkbenchModal({ source, initial, app: {} as App, pele, onSave, onOpenSource });
	const scope = { register: vi.fn(() => ({})), unregister: vi.fn() };
	Object.assign(modal, { modalEl: root, contentEl: root.createDiv(), titleEl: root.createDiv(), scope });
	opened.add(modal);
	modal.onOpen();
	const click = (selector: string) => root.querySelector<HTMLElement>(selector)!.click();
	const area = root.querySelector("textarea");
	const body = root.querySelector<HTMLElement>(".pg-tree-body")!;
	const type = (text: string) => {
		area!.value = text;
		area!.dispatchEvent(new Event("input"));
	};
	const escape = () => modal.onEscapeKey(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
	return { root, scope, modal, onSave, onOpenSource, pele, click, area, body, type, escape };
}

function key(el: Element, key: string, init?: KeyboardEventInit) {
	const event = new KeyboardEvent("keydown", { key, cancelable: true, bubbles: true, ...init });
	el.dispatchEvent(event);
	return event;
}

it("mounts three columns with two live splitters and hands partial drafts to the source editor", () => {
	const { body, root, click, onOpenSource } = setup(true);
	expect(root.matches(".pg-tree-workbench.pg-outline-workbench")).toBe(true);
	expect(Array.from(body.children).map(el => el.className)).toEqual([
		"pg-tree-outline", "pg-tree-splitter", "pg-tree-stage", "pg-tree-splitter", "pg-tree-inspector",
	]);
	for (const [index, side] of ["left", "right"].entries()) {
		body.querySelectorAll(".pg-tree-splitter")[index].dispatchEvent(new MouseEvent("pointerdown", { button: 0 }));
		root.ownerDocument.defaultView!.dispatchEvent(new MouseEvent("pointermove", { clientX: 200 }));
		root.ownerDocument.defaultView!.dispatchEvent(new MouseEvent("pointerup"));
		expect(body.style.getPropertyValue("--tree-" + side)).toBeTruthy();
	}
	expect(root.querySelector(".pg-safety-banner")?.textContent).toContain("opaque");
	click(".pg-safety-banner button");
	expect(onOpenSource).toHaveBeenCalledWith(source);
});

it("isolates CM6 shortcuts and consumes completion, editor focus and modal Escape separately", async () => {
	const runtime = testRuntime();
	const undo = vi.spyOn(runtime.commands, "undo");
	vi.spyOn(bridge, "loadCm6Runtime").mockReturnValue(runtime);
	const close = vi.spyOn(Modal.prototype, "close");
	const { root, escape, onSave, pele } = setup();
	key(root, "/", { ctrlKey: true });
	const content = root.querySelector<HTMLElement>(".cm-content")!;
	const view = EditorView.findFromDOM(content)!;
	expect(document.activeElement).toBe(content);
	key(content, "z", { ctrlKey: true });
	expect(undo).toHaveBeenCalledOnce();
	for (const name of ["Delete", "Enter", "Tab", "ArrowUp", "ArrowDown"]) {
		key(content, name, { altKey: name.startsWith("Arrow") });
	}
	expect(pele.render).toHaveBeenCalledOnce();
	view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: edited } });
	expect(key(content, "s", { metaKey: true }).defaultPrevented).toBe(true);
	await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith(edited));
	view.focus();
	key(content, "/", { metaKey: true });
	expect(root.querySelector<HTMLElement>(".pg-tree-drawer")!.hidden).toBe(true);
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

it("locks pending and invalid code, preserves the last SVG and recovers by undo and redo", () => {
	vi.useFakeTimers();
	const { root, body, area, type, click, onSave, onOpenSource } = setup();
	const original = root.querySelector("svg.pele");
	key(root, "/", { ctrlKey: true });
	type("broken");
	expect(body.inert).toBe(true);
	click('[data-action="child"]');
	expect(area!.value).toBe("broken");
	vi.advanceTimersByTime(300);
	expect(body.inert).toBe(true);
	expect(root.querySelector(".pg-stale svg.pele")).toBe(original);
	click(".pg-tree-save");
	expect(onSave).not.toHaveBeenCalled();
	area!.blur();
	key(root, "z", { ctrlKey: true });
	expect(area!.value).toBe(source);
	expect(body.inert).toBe(false);
	key(root, "z", { ctrlKey: true, shiftKey: true });
	expect(area!.value).toBe("broken");
	expect(body.inert).toBe(true);
	click(".pg-source-action");
	expect(onOpenSource).toHaveBeenCalledWith("broken");
});

it.each(["parse", "render"] as const)("requires the %s gate and permits a clean retry", async gate => {
	const { body, pele, type, click, onSave, area } = setup();
	type(edited);
	pele.render.mockClear();
	pele[gate].mockImplementationOnce(() => { throw new Error("invalid"); });
	click(".pg-tree-save");
	expect(pele.parse).toHaveBeenCalledWith(edited);
	expect(pele.render).toHaveBeenCalledTimes(gate === "parse" ? 0 : 1);
	expect(body.inert).toBe(true);
	expect(onSave).not.toHaveBeenCalled();
	expect(area!.value).toBe(edited);
	click(".pg-tree-save");
	await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith(edited));
	expect(body.inert).toBe(false);
});

it("exports the native SVG without the overlay and refuses stale export bindings", () => {
	vi.spyOn(SvgStage.prototype, "userRect").mockReturnValue({ x: 4, y: 5, width: 12, height: 13 });
	const menu = vi.spyOn(exporter, "showExportMenu").mockImplementation(() => {});
	const { root, click, type } = setup();
	expect(root.querySelector(".pg-overlay rect")).toBeTruthy();
	click(".pg-export");
	const ctx = menu.mock.calls[0][1];
	expect(ctx.svgEl).toBe(root.querySelector("svg.pele"));
	expect(ctx.svgEl?.outerHTML).not.toContain("pg-outline-selection");
	type(edited);
	click(".pg-export");
	expect(menu.mock.calls[1][1]).toMatchObject({ source: edited, svgEl: null });
});

it("keeps creation available after reverting a pending edit to an empty diagram", () => {
	vi.useFakeTimers();
	const { body, type, click, root } = setup();
	type("ishikawa-beta");
	vi.advanceTimersByTime(250);
	click(".pg-tree-save");
	type("ishikawa-beta\nA");
	type("ishikawa-beta");
	vi.advanceTimersByTime(250);
	expect(body.inert).toBe(false);
	click('[data-action="child"]');
	expect(root.querySelector(".pg-stage:not(.pg-stale) .pele-ishikawa-head")).toBeTruthy();
});

it("releases delayed preview, shortcuts, anchored editor and stage on disposal", () => {
	vi.useFakeTimers();
	const { modal, root, pele, type, scope } = setup();
	root.querySelector(".pele-ishikawa-head")!.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
	expect(root.querySelector(".pg-anchored-editor")).toBeTruthy();
	type(edited);
	modal.onClose();
	opened.delete(modal);
	vi.advanceTimersByTime(500);
	expect(pele.render).toHaveBeenCalledOnce();
	expect(scope.unregister).toHaveBeenCalledOnce();
	expect(root.querySelector(".pg-stage, .pg-resizer, .pg-anchored-editor, .pg-smart-editor")).toBeNull();
	expect(key(root, "/", { ctrlKey: true }).defaultPrevented).toBe(false);
});
