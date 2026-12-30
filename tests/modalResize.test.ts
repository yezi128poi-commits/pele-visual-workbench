// @vitest-environment jsdom
import type { App } from "obsidian";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { applyModalSize, bindModalResizer } from "../src/editor/modalResize";
import { EditorRuntime } from "../src/editor/runtime";
import { installDomHelpers } from "./domHelpers";

beforeAll(installDomHelpers);
afterEach(() => {
	vi.restoreAllMocks();
	document.body.replaceChildren();
});

function setup() {
	const iframe = document.body.createEl("iframe");
	const win = iframe.contentWindow!;
	const body = win.document.body;
	body.addClass = document.body.addClass;
	body.removeClass = document.body.removeClass;
	Object.defineProperties(win, { innerWidth: { value: 1000 }, innerHeight: { value: 800 } });
	const modal = document.createElement("div");
	body.append(modal);
	modal.setCssStyles({ width: "700px", height: "500px" });
	const handle = modal.createDiv();
	vi.spyOn(modal, "getBoundingClientRect").mockImplementation(() => new DOMRect(
		0, 0, Number.parseFloat(modal.style.width), Number.parseFloat(modal.style.height),
	));
	const runtime = new EditorRuntime({
		app: {} as App, modalEl: modal, closeNative: vi.fn(), isDirty: () => false,
		save: async () => true, skin: { decorateOnOpen: false, clearOnClose: false },
	});
	const persist = vi.fn();
	bindModalResizer(modal, handle, runtime, persist);
	return { win, body, modal, handle, runtime, persist };
}

function pointer(target: EventTarget, type: string, x = 0, y = 0): MouseEvent {
	const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
	target.dispatchEvent(event);
	return event;
}

describe("modal sizing", () => {
	it("restores ratios only within bounds and above the viewport thresholds", () => {
		const { modal, win, runtime } = setup();
		const policy = { width: "90vw", height: "88vh", minWidthForRatio: 900 };
		applyModalSize(modal, win, { width: 0.67, height: 1 }, policy);
		expect([modal.style.width, modal.style.height]).toEqual(["670px", "800px"]);
		applyModalSize(modal, win, { width: 0.25, height: 1.01 }, policy);
		expect([modal.style.width, modal.style.height]).toEqual(["90vw", "88vh"]);
		applyModalSize(modal, win, { width: 0.67, height: Number.NaN }, { ...policy, minWidthForRatio: 1100 });
		expect([modal.style.width, modal.style.height]).toEqual(["90vw", "88vh"]);
		runtime.dispose();
	});

	it("clamps in the modal's window and persists ratios once on release", () => {
		const { handle, modal, win, body, persist, runtime } = setup();
		expect(pointer(handle, "pointerdown", 100, 100).defaultPrevented).toBe(true);
		expect(body.classList.contains("pg-resizing")).toBe(true);
		expect(document.body.classList.contains("pg-resizing")).toBe(false);
		pointer(window, "pointermove", 600, 600);
		expect(modal.style.width).toBe("700px");
		pointer(win, "pointermove", -600, -600);
		expect([modal.style.width, modal.style.height]).toEqual(["620px", "420px"]);
		pointer(win, "pointermove", 600, 600);
		expect([modal.style.width, modal.style.height]).toEqual(["952px", "752px"]);
		expect(persist).not.toHaveBeenCalled();
		pointer(win, "pointerup");
		pointer(win, "pointerup");
		expect(persist).toHaveBeenCalledTimes(1);
		expect(persist).toHaveBeenCalledWith(0.952, 0.94);
		expect(body.classList.contains("pg-resizing")).toBe(false);
		runtime.dispose();
	});

	it.each(["pointercancel", "dispose"])("cleans up an in-progress drag on %s", (end) => {
		const { handle, modal, win, body, persist, runtime } = setup();
		pointer(handle, "pointerdown");
		if (end === "dispose") runtime.dispose();
		else pointer(win, "pointercancel");
		pointer(win, "pointermove", 100, 100);
		pointer(win, "pointerup");
		expect(modal.style.width).toBe("700px");
		expect(persist).not.toHaveBeenCalled();
		expect(body.classList.contains("pg-resizing")).toBe(false);
		runtime.dispose();
		expect(handle.isConnected).toBe(false);
	});
});
