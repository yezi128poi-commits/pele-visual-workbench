// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { bindCanvasBlank } from "../src/editor/canvasBlank";
import { bindDrawerSplitter, bindVerticalDrawerSplitter } from "../src/editor/drawerSplitter";
import type { EditorRuntime } from "../src/editor/runtime";
import { installDomHelpers } from "./domHelpers";

installDomHelpers();

function runtime(win: Window): { runtime: EditorRuntime; dispose(): void } {
	const cleanups = new Set<() => void>();
	return {
		runtime: {
			win,
			onDispose(cleanup: () => void) {
				cleanups.add(cleanup);
				return () => cleanups.delete(cleanup);
			},
		} as unknown as EditorRuntime,
		dispose() {
			for (const cleanup of cleanups) cleanup();
			cleanups.clear();
		},
	};
}

function pointer(win: Window & typeof globalThis, type: string, x: number, y: number, pointerId = 1): PointerEvent {
	const event = new win.MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 });
	Object.defineProperty(event, "pointerId", { value: pointerId });
	return event as PointerEvent;
}

afterEach(() => {
	document.body.replaceChildren();
	vi.restoreAllMocks();
});

describe("8A canvas blank handling", () => {
	it("collapses on whitespace, ignores diagram controls and scrollbar gutters", () => {
		const host = document.body.createDiv();
		const card = host.createDiv({ attr: { class: "diagram-card" } });
		const button = host.createEl("button", { text: "control" });
		const win = host.ownerDocument.defaultView!;
		const onBlank = vi.fn();
		const owned = runtime(win);
		vi.spyOn(host, "getBoundingClientRect").mockReturnValue({ left: 10, top: 20, right: 210, bottom: 120, width: 200, height: 100, x: 10, y: 20, toJSON: () => ({}) });
		Object.defineProperties(host, { clientLeft: { value: 2 }, clientTop: { value: 2 }, clientWidth: { value: 180 }, clientHeight: { value: 80 } });
		const handler = bindCanvasBlank(host, owned.runtime, ".diagram-card, button", onBlank);
		host.dispatchEvent(new win.MouseEvent("click", { bubbles: true, clientX: 50, clientY: 60 }));
		card.dispatchEvent(new win.MouseEvent("click", { bubbles: true, clientX: 50, clientY: 60 }));
		button.dispatchEvent(new win.MouseEvent("click", { bubbles: true, clientX: 50, clientY: 60 }));
		host.dispatchEvent(new win.MouseEvent("click", { bubbles: true, clientX: 195, clientY: 60 }));
		expect(onBlank).toHaveBeenCalledOnce();
		handler.destroy();
		host.dispatchEvent(new win.MouseEvent("click", { bubbles: true, clientX: 50, clientY: 60 }));
		expect(onBlank).toHaveBeenCalledOnce();
		owned.dispose();
	});

	it("suppresses the synthetic click after a drag", () => {
		vi.useFakeTimers();
		const host = document.body.createDiv();
		const win = host.ownerDocument.defaultView!;
		const onBlank = vi.fn();
		const owned = runtime(win);
		vi.spyOn(host, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100, x: 0, y: 0, toJSON: () => ({}) });
		Object.defineProperties(host, { clientWidth: { value: 100 }, clientHeight: { value: 100 } });
		const handler = bindCanvasBlank(host, owned.runtime, "button", onBlank);
		handler.suppressNextClick();
		host.dispatchEvent(new win.MouseEvent("click", { bubbles: true }));
		expect(onBlank).not.toHaveBeenCalled();
		vi.advanceTimersByTime(251);
		host.dispatchEvent(new win.MouseEvent("click", { bubbles: true }));
		expect(onBlank).toHaveBeenCalledOnce();
		owned.dispose();
	});
});

describe("8A drawer splitter", () => {
	it("uses the owning viewport to clamp drawer rows and stops sizing on dispose", () => {
		const frame = document.body.createEl("iframe");
		const win = frame.contentDocument!.defaultView!;
		const layout = win.document.createElement("div");
		const handle = win.document.createElement("div");
		const drawer = win.document.createElement("aside");
		layout.append(handle, drawer);
		win.document.body.append(layout);
		Object.defineProperty(layout, "clientHeight", { value: 520 });
		Object.defineProperties(win, { innerWidth: { value: 1920, writable: true }, innerHeight: { value: 800 } });
		const owned = runtime(win);
		const apply = bindVerticalDrawerSplitter(layout, drawer, handle, owned.runtime);
		apply();
		expect(layout.style.gridTemplateRows).toBe("minmax(180px, 1fr) 192px");
		handle.dispatchEvent(pointer(win, "pointerdown", 10, 200));
		win.dispatchEvent(pointer(win, "pointermove", 10, 20));
		win.dispatchEvent(pointer(win, "pointerup", 10, 20));
		expect(layout.style.gridTemplateRows).toBe("minmax(180px, 1fr) 328px");
		Object.defineProperty(win, "innerWidth", { value: 780 });
		win.dispatchEvent(new win.Event("resize"));
		expect(layout.style.gridTemplateRows).toBe("minmax(180px, 1.4fr) 176px minmax(140px, 1fr)");
		drawer.hidden = true;
		apply();
		expect(handle.hidden).toBe(true);
		expect(layout.style.gridTemplateRows).toBe("");
		owned.dispose();
		drawer.hidden = false;
		win.dispatchEvent(new win.Event("resize"));
		expect(handle.hidden).toBe(true);
	});

	it("resizes from the owning window and releases pointer listeners on pointerup and dispose", () => {
		const host = document.body.createDiv();
		const win = host.ownerDocument.defaultView!;
		const handle = host.createDiv();
		const resize = vi.fn();
		const owned = runtime(win);
		bindDrawerSplitter(handle, owned.runtime, resize);
		handle.dispatchEvent(pointer(win, "pointerdown", 10, 10));
		win.dispatchEvent(pointer(win, "pointermove", 35, 42));
		expect(resize).toHaveBeenNthCalledWith(1, 0, 0, "start");
		expect(resize).toHaveBeenNthCalledWith(2, 25, 32, "move");
		win.dispatchEvent(pointer(win, "pointerup", 35, 42));
		win.dispatchEvent(pointer(win, "pointermove", 55, 62));
		expect(resize).toHaveBeenCalledTimes(2);
		handle.dispatchEvent(pointer(win, "pointerdown", 10, 10, 2));
		owned.dispose();
		win.dispatchEvent(pointer(win, "pointermove", 100, 100, 2));
		expect(resize).toHaveBeenCalledTimes(3);
		handle.dispatchEvent(pointer(win, "pointerdown", 10, 10, 3));
		expect(resize).toHaveBeenCalledTimes(3);
	});
});
