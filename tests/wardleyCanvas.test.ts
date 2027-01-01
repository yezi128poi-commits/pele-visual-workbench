// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { parse, render } from "pele";
import { WardleyModal } from "../src/wardleyModal";
import { SvgStage } from "../src/editor/svgStage";
import { installDomHelpers } from "./domHelpers";

beforeAll(installDomHelpers);

const LF = String.fromCharCode(10);
const SOURCE = [
	"wardley-beta",
	"    title 支付系统",
	"    evolution Genesis@0.25 -> Custom@0.50 -> Product@0.75 -> Commodity@1.0",
	"    anchor \"用户需求\" [0.95, 0.40]",
	"    component \"自研模块\" [0.60, 0.50]",
	"    component \"采购组件\" [0.30, 0.80]",
	"    \"用户需求\" +'主流程'> \"自研模块\"",
	"    \"自研模块\" +> \"采购组件\"",
	"    evolve \"自研模块\" 0.70",
	"    note \"标准电源\" [0.30, 0.49]",
].join(LF);

let modal: WardleyModal;
afterEach(() => {
	modal.onClose();
	vi.restoreAllMocks();
	document.body.replaceChildren();
});

function setup(source = SOURCE) {
	const root = document.body.createDiv();
	const draw = vi.fn((text: string) => render(text, {
		measurer: { width: (label, size) => label.length * size * 0.6 },
	}));
	const onSave = vi.fn(async (_text: string) => ({ ok: true as const }));
	modal = new WardleyModal({ app: {} as never, source, pele: { render: draw, parse }, onSave });
	Object.assign(modal, { modalEl: root, contentEl: root.createDiv(), titleEl: root.createDiv() });
	modal.onOpen();
	const stage = root.querySelector<HTMLElement>(".pg-stage")!;
	const mode = root.querySelector<HTMLButtonElement>(".pg-wardley-link-mode")!;
	const drawer = root.querySelector<HTMLElement>(".pg-builder-form-drawer")!;
	const undo = root.querySelector<HTMLButtonElement>('button[aria-label="撤销"]')!;
	const native = () => stage.querySelector("svg.pele")!;
	const node = (name: string) => native().querySelector('[data-id="' + name + '"].pele-node')!;
	const sourceNow = () => (modal as unknown as { currentSource(): string }).currentSource();
	vi.spyOn(SvgStage.prototype, "toUser").mockImplementation((x, y) => ({ x: (x - 10) / 2, y: (y - 20) / 2 } as DOMPoint));
	vi.spyOn(SvgStage.prototype, "userRect").mockReturnValue({ x: 10, y: 20, width: 500, height: 250 });
	const key = (value: string, shiftKey = false) => stage.dispatchEvent(new KeyboardEvent("keydown", { key: value, shiftKey, cancelable: true }));
	return { root, stage, mode, drawer, undo, native, node, sourceNow, draw, key };
}

function pointer(target: EventTarget, type: string, x: number, y: number): void {
	target.dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true, cancelable: true, clientX: x, clientY: y }));
}

describe("Wardley native stage", () => {
	it("mounts a single Pele map and no HTML replica", () => {
		const { root, native, draw } = setup();
		expect(draw).toHaveBeenCalledOnce();
		expect(root.querySelectorAll("svg.pele")).toHaveLength(1);
		expect(root.querySelector(".pg-wardley-plot")).toBeNull();
		expect(native().querySelectorAll(".pele-node")).toHaveLength(3);
		expect(native().querySelectorAll(".pele-edge")).toHaveLength(2);
		expect(native().querySelectorAll(".pele-wardley-stage")).toHaveLength(3);
		expect(native().querySelector(".pele-wardley-trend")).toBeTruthy();
		expect(native().querySelector(".pele-wardley-note")).toBeTruthy();
	});

	it("projects a drag through the transformed viewport with one render and undo step", () => {
		const { stage, native, node, draw, sourceNow, undo } = setup();
		const before = native().outerHTML;
		pointer(node("用户需求").querySelector("tspan")!, "pointerdown", 430, 85);
		for (let i = 0; i < 60; i++) pointer(window, "pointermove", 530, 250 + i);
		expect(draw).toHaveBeenCalledOnce();
		expect(undo.disabled).toBe(true);
		expect(sourceNow()).toBe(SOURCE);
		expect(native().outerHTML).toBe(before);
		expect(stage.querySelector(".pg-overlay circle")?.getAttribute("cx")).toBe("260");
		pointer(window, "pointerup", 530, 310);
		expect(sourceNow()).toBe(SOURCE.replace("[0.95, 0.40]", "[0.5, 0.5]"));
		expect(draw).toHaveBeenCalledTimes(2);
		undo.click();
		expect(sourceNow()).toBe(SOURCE);
		expect(undo.disabled).toBe(true);
	});

	it.each(["Escape", "z", "blur", "pointercancel"])("cancels %s without model or render changes", reason => {
		const { node, sourceNow, undo, draw } = setup();
		pointer(node("自研模块"), "pointerdown", 10, 10);
		pointer(window, "pointermove", 120, 125);
		if (reason === "blur" || reason === "pointercancel") window.dispatchEvent(new Event(reason));
		else window.dispatchEvent(new KeyboardEvent("keydown", { key: reason, ctrlKey: reason === "z", cancelable: true }));
		pointer(window, "pointerup", 120, 125);
		expect(draw).toHaveBeenCalledOnce();
		expect(sourceNow()).toBe(SOURCE);
		expect(undo.disabled).toBe(true);
	});

	it("supports keyboard nudge, field focus and deletion with related edges", () => {
		const { node, key, sourceNow, drawer } = setup();
		pointer(node("用户需求"), "click", 10, 10);
		key("ArrowRight");
		key("ArrowUp", true);
		expect(sourceNow()).toContain("[1.0, 0.41]");
		key("Enter");
		expect(drawer.hidden).toBe(false);
		expect(document.activeElement?.classList.contains("pg-wardley-node-name-input")).toBe(true);
		key("Delete");
		expect(sourceNow()).not.toContain("用户需求");
		expect(sourceNow()).toContain("采购组件");
	});

	it("double click on a component opens the correct field", () => {
		const { node, drawer } = setup();
		pointer(node("自研模块").querySelector("circle")!, "dblclick", 10, 10);
		expect(drawer.hidden).toBe(false);
		expect((document.activeElement as HTMLInputElement).value).toBe("自研模块");
	});

	it("creates a reverse link using overlay feedback and keeps both node positions", () => {
		const { mode, stage, node, native, draw, sourceNow, undo } = setup();
		const before = native().outerHTML;
		document.elementFromPoint = () => node("用户需求");
		mode.click();
		pointer(node("自研模块"), "pointerdown", 530, 260);
		pointer(window, "pointermove", 430, 85);
		expect(stage.querySelector(".pg-overlay .pg-wardley-link-preview")).toBeTruthy();
		expect(native().outerHTML).toBe(before);
		pointer(window, "pointerup", 430, 85);
		expect(sourceNow()).toBe(SOURCE + '\n    "自研模块" -> "用户需求"');
		expect(draw).toHaveBeenCalledTimes(2);
		expect(mode.getAttribute("aria-pressed")).toBe("false");
		undo.click();
		expect(sourceNow()).toBe(SOURCE);
	});

	it.each(["用户需求", "自研模块"])("rejects a self or duplicate link to %s", name => {
		const { mode, node, draw, undo } = setup();
		document.elementFromPoint = () => node(name);
		mode.click();
		pointer(node("用户需求"), "pointerdown", 100, 100);
		pointer(window, "pointerup", 110, 120);
		expect(draw).toHaveBeenCalledOnce();
		expect(undo.disabled).toBe(true);
	});

	it.each(["Escape", "blur", "pointercancel"])("clears the live link on %s before exiting link mode", reason => {
		const { mode, stage, node, draw } = setup();
		document.elementFromPoint = () => node("采购组件");
		mode.click();
		pointer(node("用户需求"), "pointerdown", 10, 10);
		pointer(window, "pointermove", 120, 125);
		const escape = () => modal.onEscapeKey(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
		if (reason === "Escape") escape();
		else window.dispatchEvent(new Event(reason));
		expect(stage.querySelector(".pg-wardley-link-preview")).toBeNull();
		expect(mode.getAttribute("aria-pressed")).toBe("true");
		escape();
		expect(mode.getAttribute("aria-pressed")).toBe("false");
		expect(draw).toHaveBeenCalledOnce();
	});

	it("drags notes and evolution targets independently", () => {
		const { native, sourceNow, draw } = setup();
		for (const selector of [".pele-wardley-note", ".pele-wardley-trend circle"]) {
			pointer(native().querySelector(selector)!, "pointerdown", 100, 100);
			pointer(window, "pointermove", 200, 150);
			pointer(window, "pointerup", 200, 150);
		}
		expect(sourceNow()).toBe(SOURCE.replace("[0.30, 0.49]", "[0.2, 0.59]").replace("0.70", "0.8"));
		expect(draw).toHaveBeenCalledTimes(3);
	});

	it("locks pipeline contents and parent, retaining the original bytes on sibling edits", () => {
		const source = 'wardley-beta\r\ncomponent DB [0.40, 0.60]\r\npipeline DB {\r\n component SQL [0.55]\r\n}\r\ncomponent API [0.50, 0.50]\r\n';
		const { root, node, key, sourceNow, draw } = setup(source);
		expect(root.querySelector(".pg-wardley-readonly")?.textContent).toContain("pipeline DB");
		expect(root.querySelectorAll(".pg-wardley-node-name-input")).toHaveLength(1);
		for (const name of ["DB", "DB_SQL"]) {
			pointer(node(name), "pointerdown", 100, 100);
			pointer(window, "pointerup", 200, 200);
			pointer(node(name), "click", 100, 100);
			key("Delete");
		}
		expect(draw).toHaveBeenCalledOnce();
		expect(sourceNow()).toBe(source);
		pointer(node("API"), "click", 100, 100);
		key("ArrowRight");
		expect(sourceNow()).toBe(source.replace("0.50]", "0.51]"));
	});
});
