// @vitest-environment jsdom
import type { App } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountSvg } from "../src/mountSvg";
import { createPreviewPanel } from "../src/editor/shell";
import { EditorRuntime } from "../src/editor/runtime";
import { installDomHelpers } from "./domHelpers";

installDomHelpers();

afterEach(() => {
	document.body.replaceChildren();
	vi.restoreAllMocks();
});

function setup() {
	const modalEl = document.createElement("div");
	document.body.append(modalEl);
	const runtime = new EditorRuntime({
		app: {} as App,
		modalEl,
		closeNative: vi.fn(),
		isDirty: () => false,
		save: async () => false,
		skin: { decorateOnOpen: false, clearOnClose: false },
	});
	const panel = createPreviewPanel(modalEl, "预览", runtime);
	return { modalEl, runtime, panel };
}

function pointer(target: EventTarget, type: string, x: number, y: number): void {
	const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y });
	Object.defineProperty(event, "pointerId", { value: 1 });
	target.dispatchEvent(event);
}

describe("preview viewport", () => {
	it("keeps its view transform and frame through SVG replacement", () => {
		const { modalEl, panel } = setup();
		const body = panel.body;
		const wheel = new WheelEvent("wheel", { deltaY: -240, cancelable: true });
		const frame = body.parentElement!;
		frame.dispatchEvent(wheel);
		expect(wheel.defaultPrevented).toBe(true);
		expect(panel.viewport?.zoom).toBeGreaterThan(1);

		const transform = body.style.transform;
		mountSvg(body, '<svg class="pele" viewBox="0 0 500 100"><rect width="500" height="100" /></svg>');
		expect(panel.body).toBe(body);
		expect(body.parentElement).toBe(frame);
		expect(body.style.transform).toBe(transform);
		expect(body.querySelector("svg.pele")).not.toBeNull();

		modalEl.querySelector<HTMLButtonElement>(".pg-preview-reset")?.click();
		expect(panel.viewport?.zoom).toBe(1);
		expect(body.style.transform).toBe("translate(0px, 0px) scale(1)");
	});

	it("pans by dragging and releases all runtime-owned listeners on dispose", () => {
		const { modalEl, runtime, panel } = setup();
		pointer(panel.body, "pointerdown", 10, 20);
		pointer(window, "pointermove", 45, 50);
		expect(panel.body.style.transform).toContain("translate(35px, 30px)");
		pointer(window, "pointerup", 45, 50);

		modalEl.querySelector<HTMLButtonElement>(".pg-preview-fit")?.click();
		expect(panel.body.style.transform).toBe("translate(0px, 0px) scale(1)");
		runtime.dispose();
		const wheel = new WheelEvent("wheel", { deltaY: -200, cancelable: true });
		panel.body.parentElement!.dispatchEvent(wheel);
		expect(wheel.defaultPrevented).toBe(false);
		expect(panel.viewport?.zoom).toBe(1);
	});

	it("fits a tall diagram into the available height independently of the current zoom", () => {
		const { panel, runtime } = setup();
		const { body } = panel;
		Object.defineProperties(body, { clientWidth: { value: 400 }, clientHeight: { value: 300 } });
		const svg = mountSvg(body, '<svg viewBox="0 0 200 600"/>');
		vi.spyOn(svg, "getBoundingClientRect").mockReturnValue({
			width: 400, height: 1200, x: 0, y: 0, left: 0, top: 0, right: 400, bottom: 1200, toJSON: () => ({}),
		});
		panel.viewport?.zoomBy(2);
		panel.viewport?.fit();
		expect(panel.viewport?.zoom).toBe(0.5);
		panel.viewport?.reset();
		expect(panel.viewport?.zoom).toBe(1);
		runtime.dispose();
	});
});
