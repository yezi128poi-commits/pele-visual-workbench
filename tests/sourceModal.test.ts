// @vitest-environment jsdom
import { Modal, type App } from "obsidian";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { SaveOutcome } from "../src/editSession";
import { SourceModal } from "../src/sourceModal";
import { AssistModal } from "../src/assistModal";
import * as exporter from "../src/export";
import { captureFromSource } from "../src/snapshot";
import * as bridge from "../src/editor/cm6Runtime";
import { testRuntime } from "./cm6Fixture";
import * as cmView from "@codemirror/view";
import { clearToasts } from "../src/toast";
import { installDomHelpers } from "./domHelpers";

beforeAll(installDomHelpers);
afterEach(() => {
	clearToasts();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	vi.useRealTimers();
	document.body.replaceChildren();
});

const source = "flowchart LR\n A --> B\n";
const latest = "flowchart LR\n A --> C\n";

function setup({ onSave = vi.fn(async (_text: string): Promise<SaveOutcome> => ({ ok: true })), brokenRender = false, initial = source } = {}) {
	const close = vi.spyOn(Modal.prototype, "close");
	const parse = vi.fn((text: string) => {
		if (text.endsWith("[[[")) throw new Error("Parse error on line 2: invalid node");
		return { type: "flowchart" };
	});
	const render = vi.fn((text: string) => {
		if (brokenRender || text.includes("RENDER_FAILURE")) throw new Error("Cannot render diagram");
		return { svg: '<svg xmlns="http://www.w3.org/2000/svg" class="pele"/>' };
	});
	const pele = { parse, render };
	vi.stubGlobal("pele", pele);
	const modal = new SourceModal({ app: {} as App, source: initial, pele, onSave });
	const host = document.body.createDiv();
	const title = host.createDiv();
	const content = host.createDiv();
	Object.assign(modal, { modalEl: host, titleEl: title, contentEl: content });
	modal.onOpen();
	const area = content.querySelector<HTMLTextAreaElement>(".pg-source-input")!;
	const save = content.querySelector<HTMLButtonElement>(".pg-save")!;
	const type = (value: string) => {
		area.value = value;
		area.dispatchEvent(new Event("input", { bubbles: true }));
	};
	const shortcut = async () => {
		area.focus();
		const event = new KeyboardEvent("keydown", { key: "s", ctrlKey: true, bubbles: true, cancelable: true });
		area.dispatchEvent(event);
		expect(event.defaultPrevented).toBe(true);
		await vi.advanceTimersByTimeAsync(0);
	};
	return { modal, content, title, area, save, close, render, onSave, type, shortcut };
}

describe("SourceModal save gate", () => {
	it("inserts Unicode wizard values below the caret through CM6 and refreshes the preview once", () => {
		vi.spyOn(bridge, "loadCm6Runtime").mockReturnValue(testRuntime());
		const initial = "sankey\r\n  广告,访问,100\r\n  访问,购买,20";
		const { modal, content, render } = setup({ initial });
		const host = document.body.createDiv();
		vi.spyOn(AssistModal.prototype, "open").mockImplementation(function (this: AssistModal) {
			Object.assign(this, { modalEl: host, titleEl: host.createDiv(), contentEl: host.createDiv() });
			this.onOpen();
		});
		try {
			const view = cmView.EditorView.findFromDOM(content.querySelector(".cm-content")!)!;
			view.dispatch({ selection: { anchor: view.state.doc.line(2).from + 4 } });
			content.querySelector<HTMLButtonElement>(".pg-assist-btn")!.click();
			const body = host.querySelector(".pg-assist-body")!;
			expect(body.querySelector(".pg-assist-hint")).toBeTruthy();
			expect(body.querySelector(".pg-assist-form")).toBeTruthy();
			expect(body.querySelector(".pg-assist-error")).toBeTruthy();
			expect(body.nextElementSibling?.classList.contains("pg-footer")).toBe(true);
			const fields = host.querySelectorAll<HTMLInputElement>(".pg-assist-input");
			const set = (index: number, value: string) => {
				fields[index].value = value;
				fields[index].dispatchEvent(new Event("input"));
			};
			set(0, "访问");
			set(1, "活动,🔔");
			set(2, "0");
			expect(host.querySelector(".pg-assist-error")?.textContent).toContain("大于 0");
			host.querySelector<HTMLButtonElement>(".pg-save")!.click();
			expect(render).toHaveBeenCalledTimes(1);
			set(2, "12.5");
			host.querySelector<HTMLButtonElement>(".pg-save")!.click();
			expect(render).toHaveBeenCalledTimes(2);
			expect(render).toHaveBeenLastCalledWith(initial.replace("100", '100\r\n  访问,"活动,🔔",12.5'));
			expect(view.state.selection.main.head).toBe(view.state.doc.line(3).to);
			expect(view.state.selection.main.empty).toBe(true);
		} finally { modal.onClose(); }
	});

	it("keeps the packet draft intact if a new range would split existing fields", () => {
		const initial = 'packet\n0-15: "源端口"\n16-31: "目的端口"';
		const { modal, content, area } = setup({ initial });
		const open = vi.spyOn(AssistModal.prototype, "open");
		try {
			const button = content.querySelector<HTMLButtonElement>(".pg-assist-btn")!;
			expect(area.selectionStart).toBe(initial.length);
			area.setSelectionRange(9, 9);
			button.click();
			expect(open).not.toHaveBeenCalled();
			expect(area.value).toBe(initial);
			area.setSelectionRange(initial.length, initial.length);
			button.click();
			expect(open).toHaveBeenCalledOnce();
		} finally { modal.onClose(); }
	});

	it("saves directly from focused CM content and consumes one Escape layer at a time", async () => {
		const runtime = testRuntime();
		vi.spyOn(bridge, "loadCm6Runtime").mockReturnValue(runtime);
		const { modal, content, close, onSave } = setup();
		try {
			const node = content.querySelector<HTMLElement>(".cm-content")!;
			const view = cmView.EditorView.findFromDOM(node)!;
			view.focus();
			view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: latest } });
			node.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true, bubbles: true, cancelable: true }));
			await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith(latest));
			view.focus();
			const escape = () => modal.onEscapeKey(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
			vi.mocked(runtime.autocomplete.closeCompletion!).mockReturnValueOnce(true);
			escape();
			expect(document.activeElement).toBe(node);
			escape();
			expect(document.activeElement).not.toBe(node);
			expect(close).not.toHaveBeenCalled();
			escape();
			expect(close).toHaveBeenCalledOnce();
		} finally { modal.onClose(); }
	});
	it("updates the guide on header edits, retains sequence actions and inserts clean snippets", async () => {
		vi.useFakeTimers();
		const { modal, area, content, type } = setup();
		try {
			type("%% diagram\nsequenceDiagram\n");
			await vi.advanceTimersByTimeAsync(250);
			expect(content.querySelectorAll(".pg-source-assist:first-child .pg-assist-btn")).toHaveLength(3);
			const row = content.querySelectorAll(".pg-source-assist")[1];
			area.setSelectionRange(area.value.length, area.value.length);
			row.querySelector<HTMLButtonElement>("button")!.click();
			expect(area.value).toContain("用户->>服务: 提交申请");
			expect(area.value).not.toContain("${");
			modal.onEscapeKey(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
			expect(document.activeElement).not.toBe(area);
		} finally { modal.onClose(); }
	});
	it("keeps the last successful SVG faded while the current draft is invalid", async () => {
		vi.useFakeTimers();
		const { modal, content, type, render, save } = setup();
		try {
			const preview = content.querySelector<HTMLElement>(".pg-preview-body")!;
			expect(content.querySelector(".pg-source-tools")?.parentElement?.classList.contains("pg-source-pane")).toBe(true);
			expect(content.querySelector(".pg-source-preview-col")?.previousElementSibling?.classList.contains("pg-source-pane")).toBe(true);
			const originalSvg = preview.querySelector("svg.pele");
			expect(originalSvg).not.toBeNull();
			type("flowchart LR\n A [[[");
			await vi.advanceTimersByTimeAsync(250);
			expect(render).toHaveBeenCalledTimes(1);
			expect(preview.querySelector("svg.pele")).toBe(originalSvg);
			expect(preview.classList.contains("pg-stale")).toBe(true);
			expect(preview.querySelector(".pg-preview-error")).toBeNull();
			expect(save.disabled).toBe(true);
			type(latest);
			await vi.advanceTimersByTimeAsync(250);
			expect(preview.classList.contains("pg-stale")).toBe(false);
			expect(preview.querySelector("svg.pele")).not.toBe(originalSvg);
			expect(save.disabled).toBe(false);
		} finally { modal.onClose(); }
	});

	it.each([true, false])("cycles references without focus echo or rerender and exports a clean snapshot (CM6 %s)", async cm => {
		vi.spyOn(bridge, "loadCm6Runtime").mockReturnValue(cm ? testRuntime() : null);
		const menu = vi.spyOn(exporter, "showExportMenu").mockImplementation(() => {});
		const sample = "eventmodeling\n\ntimeframe 01 ui CartUI\ntimeframe 02 command AddItem [[AddItem01]]\ntimeframe 03 event ItemAdded [[ItemAdded]]\n\ndata AddItem01 {\n    description: 'item'\n    price: number\n}\n\ndata ItemAdded {\n    description: 'done'\n}";
		const pele = {
			parse: vi.fn(() => ({ type: "eventmodeling" })),
			render: vi.fn(() => ({
				svg: '<svg xmlns="http://www.w3.org/2000/svg" class="pele"><g class="pele-node" data-id="01"><text class="pele-label">CartUI</text></g><g class="pele-node" data-id="02"><text class="pele-label">AddItem</text></g><g class="pele-node" data-id="03"><text class="pele-label">ItemAdded</text></g></svg>',
			})),
		};
		const modal = new SourceModal({
			app: {} as App, source: sample, pele,
			onSave: vi.fn(async (): Promise<SaveOutcome> => ({ ok: true })),
		});
		const host = document.body.createDiv();
		Object.assign(modal, { modalEl: host, titleEl: host.createDiv(), contentEl: host.createDiv() });
		const ticks = () => new Promise<void>(resolve => window.requestAnimationFrame(() => resolve()));
		modal.onOpen();
		try {
			const editor = (modal as unknown as { editor: import("../src/editor/smartCodeEditor").SmartCodeEditor }).editor;
			expect(editor.isCm6Active()).toBe(cm);
			const svg = host.querySelector("svg.pele")!;
			const nodes = Array.from(svg.querySelectorAll("g.pele-node"));
			editor.scrollToLine(8);
			await ticks();
			expect(nodes[1].classList.contains("pg-svg-focus")).toBe(true);
			expect(pele.render).toHaveBeenCalledTimes(1);
			const click = () => nodes[1].dispatchEvent(new MouseEvent("click", { bubbles: true }));
			click();
			await ticks();
			expect(editor.getCursorLine()).toBe(4);
			expect(host.querySelector(".pg-smart-focus-line")).toBeTruthy();
			expect(nodes[1].classList.contains("pg-svg-focus")).toBe(true);
			expect(editor.getValue()).toBe(sample);
			expect(pele.render).toHaveBeenCalledTimes(1);
			click();
			await ticks();
			expect(editor.getCursorLine()).toBe(7);
			expect(nodes[1].classList.contains("pg-svg-focus")).toBe(true);
			click();
			await ticks();
			expect(editor.getCursorLine()).toBe(4);
			expect(nodes[1].classList.contains("pg-svg-focus")).toBe(true);
			expect(pele.render).toHaveBeenCalledTimes(1);
			expect(host.querySelector(".pg-title")?.textContent).not.toContain("●");
			host.querySelector<HTMLButtonElement>(".pg-footer .pg-export")!.click();
			const ctx = menu.mock.calls[0][1];
			expect(ctx.svgEl).toBeNull();
			expect(ctx.scopeEl).toBe(host);
			expect(ctx.source).toBe(sample);
			// SVG output and the PNG rasterizer share this snapshot.
			const snapshot = captureFromSource(ctx.pele, ctx.source, ctx.scopeEl);
			expect(snapshot.svg).toContain("AddItem");
			expect(snapshot.svg).not.toMatch(/pg-svg-focus|drop-shadow/);
			expect(nodes[1].classList.contains("pg-svg-focus")).toBe(true);
			editor.scrollToLine(1);
			await ticks();
			expect(host.querySelector(".pg-smart-focus-line, .pg-svg-focus")).toBeNull();
			click();
			await ticks();
			expect(editor.getCursorLine()).toBe(4);
		} finally { modal.onClose(); }
	});
	it("keeps the last successful SVG when Pele rendering fails", async () => {
		vi.useFakeTimers();
		const { modal, content, type, render, save } = setup();
		try {
			const preview = content.querySelector<HTMLElement>(".pg-preview-body")!;
			const originalSvg = preview.querySelector("svg.pele");
			type("flowchart LR\n RENDER_FAILURE");
			await vi.advanceTimersByTimeAsync(250);
			expect(render).toHaveBeenCalledTimes(2);
			expect(preview.querySelector("svg.pele")).toBe(originalSvg);
			expect(preview.classList.contains("pg-stale")).toBe(true);
			expect(save.disabled).toBe(true);
		} finally { modal.onClose(); }
	});
	it("saves the current input before the preview debounce and clears the dirty baseline", async () => {
		vi.useFakeTimers();
		const { modal, render, onSave, close, title, type, shortcut } = setup();
		try {
			type(latest);
			expect(render).toHaveBeenCalledTimes(1);
			await shortcut();
			expect(onSave).toHaveBeenCalledTimes(1);
			expect(onSave).toHaveBeenCalledWith(latest);
			expect(title.textContent).not.toContain("●");
			expect(close).not.toHaveBeenCalled();
			await shortcut();
			expect(onSave).toHaveBeenCalledTimes(1);
			modal.close();
			expect(close).toHaveBeenCalledTimes(1);
		} finally {
			modal.onClose();
		}
	});

	it("blocks invalid syntax even when save is clicked before the debounce", async () => {
		const { modal, content, render, onSave, close, save, type } = setup();
		try {
			type("flowchart LR\n A[[[");
			save.click();
			await Promise.resolve();
			expect(save.disabled).toBe(true);
			expect(content.querySelector(".pg-status-action")?.textContent).toBe("定位第 2 行");
			expect(render).toHaveBeenCalledTimes(1);
			expect(onSave).not.toHaveBeenCalled();
			expect(close).not.toHaveBeenCalled();
		} finally {
			modal.onClose();
		}
	});

	it("blocks a changed draft when parsing succeeds but rendering fails", async () => {
		vi.useFakeTimers();
		const { modal, content, onSave, close, save, type, shortcut } = setup({ brokenRender: true });
		try {
			type(latest);
			await shortcut();
			expect(save.disabled).toBe(true);
			expect(content.querySelector(".pg-preview-error")?.textContent).toContain("Cannot render diagram");
			expect(onSave).not.toHaveBeenCalled();
			expect(close).not.toHaveBeenCalled();
		} finally {
			modal.onClose();
		}
	});

	it("keeps the draft dirty on write conflict and closes the footer save after a successful retry", async () => {
		const onSave = vi.fn(async (_text: string): Promise<SaveOutcome> => ({ ok: true }))
			.mockResolvedValueOnce({ ok: false, reason: "conflict" });
		const { modal, area, title, close, save, type } = setup({ onSave });
		try {
			type(latest);
			save.click();
			await vi.waitFor(() => expect(save.getAttribute("aria-busy")).toBeNull());
			expect(onSave).toHaveBeenCalledTimes(1);
			expect(title.textContent).toContain("●");
			expect(area.value).toBe(latest);
			expect(close).not.toHaveBeenCalled();
			save.click();
			await vi.waitFor(() => expect(close).toHaveBeenCalledTimes(1));
			expect(onSave.mock.calls).toEqual([[latest], [latest]]);
			expect(title.textContent).not.toContain("●");
		} finally {
			modal.onClose();
		}
	});
});
