// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BuilderModal } from "../src/builderModal";
import { QUADRANT_SPEC } from "../src/formSpec";
import { installDomHelpers } from "./domHelpers";

beforeAll(() => installDomHelpers());

const EMPTY = [
	"---",
	"config:",
	"  quadrantChart:",
	"    chartWidth: 400",
	"    chartHeight: 400",
	"  themeVariables:",
	'    quadrant1TextFill: "ff0000"',
	"---",
	"quadrantChart",
	"    x-axis Urgent --> Not Urgent",
	'    y-axis Not Important --> "Important ❤"',
	"    quadrant-1 Do",
	"    quadrant-2 Plan",
	"    quadrant-3 Delegate",
	"    quadrant-4 Delete",
].join(String.fromCharCode(10));

const SOURCE = [
	"quadrantChart",
	"    title 需求优先级",
	"    x-axis 低成本 --> 高成本",
	"    y-axis 低价值 --> 高价值",
	"    quadrant-1 先做",
	"    quadrant-2 计划",
	"    quadrant-3 可选",
	"    quadrant-4 放弃",
	"    离线导出: [0.2, 0.85]",
	"    在线同步: [0.7, 0.6]",
].join(String.fromCharCode(10));

interface Mounted {
	modal: BuilderModal;
	root: HTMLElement;
	content: HTMLElement;
	title: HTMLElement;
	render: ReturnType<typeof vi.fn>;
	onSave: ReturnType<typeof vi.fn>;
}

function mount(source: string = SOURCE): Mounted {
	const root = document.createElement("div");
	const content = document.createElement("div");
	const title = document.createElement("div");
	root.append(title, content);
	document.body.append(root);
	const render = vi.fn(() => ({ svg: '<svg class="pele"></svg>' }));
	const onSave = vi.fn(async () => ({ ok: true as const }));
	const modal = new BuilderModal({
		app: {} as never,
		spec: QUADRANT_SPEC,
		source,
		pele: { render },
		onSave,
	});
	const anyModal = modal as unknown as Record<string, unknown>;
	anyModal.modalEl = root;
	anyModal.contentEl = content;
	anyModal.titleEl = title;
	anyModal.scope = { register: vi.fn() };
	modal.onOpen();
	const plot = content.querySelector<HTMLElement>(".pg-quad-plot")!;
	Object.defineProperty(plot, "getBoundingClientRect", {
		value: () => ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON() {} }),
	});
	return { modal, root, content, title, render, onSave };
}

function rawInput(content: HTMLElement, index: number, col: string): HTMLInputElement {
	return content.querySelectorAll<HTMLElement>(".pg-rows-body .pg-data-row")[index]!.querySelector<HTMLInputElement>(`[data-col="${col}"]`)!;
}

function dot(content: HTMLElement, index = 0): HTMLButtonElement {
	return content.querySelectorAll<HTMLButtonElement>("button.pg-quad-dot")[index]!;
}

function dragTo(content: HTMLElement, x: number, y: number): void {
	const first = dot(content);
	first.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 20, clientY: 50 }));
	window.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: x, clientY: y }));
	window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: x, clientY: y }));
}

beforeEach(() => document.body.replaceChildren());

describe("BuilderModal quadrant canvas integration", () => {
	it("ships the canvas above the table and keeps the table in sync while dragging", () => {
		const { content, render } = mount();
		expect(content.querySelector(".pg-builder-canvas")).toBeTruthy();
		expect(content.querySelector(".pg-quad")).toBeTruthy();
		expect(content.querySelectorAll(".pg-rows-body .pg-data-row")).toHaveLength(2);
		dragTo(content, 120, 25);
		expect(rawInput(content, 0, "x").value).toBe("0.6");
		expect(rawInput(content, 0, "y").value).toBe("0.75");
		expect(render).toHaveBeenCalled();
	});

	it("one drag is one undo step; undo/redo update the table and dirty title", () => {
		const { content, title } = mount();
		const undo = () => content.querySelector<HTMLButtonElement>('.pg-builder-canvas-actions button[aria-label="撤销"]')!;
		const redo = () => content.querySelector<HTMLButtonElement>('.pg-builder-canvas-actions button[aria-label="重做"]')!;
		expect(undo().disabled).toBe(true);
		dragTo(content, 120, 25);
		expect(title.textContent).toContain("●");
		expect(undo().disabled).toBe(false);
		undo().click();
		expect(rawInput(content, 0, "x").value).toBe("0.2");
		expect(rawInput(content, 0, "y").value).toBe("0.85");
		expect(title.textContent).not.toContain("●");
		expect(document.activeElement).toBe(dot(content));
		expect(redo().disabled).toBe(false);
		redo().click();
		expect(rawInput(content, 0, "x").value).toBe("0.6");
		expect(redo().disabled).toBe(true);
	});

	it("Esc during a drag restores both canvas and table without leaving a dirty edit", () => {
		const { content, title } = mount();
		const first = dot(content);
		first.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 20, clientY: 50 }));
		window.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 120, clientY: 25 }));
		expect(rawInput(content, 0, "x").value).toBe("0.6");
		first.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Escape" }));
		expect(rawInput(content, 0, "x").value).toBe("0.2");
		expect(title.textContent).not.toContain("●");
	});

	it("Delete from the canvas removes the row and keeps the table at one row", () => {
		const { content } = mount();
		const second = dot(content, 1);
		second.focus();
		second.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Delete" }));
		expect(content.querySelectorAll(".pg-rows-body .pg-data-row")).toHaveLength(1);
		expect(rawInput(content, 0, "label").value).toBe("离线导出");
	});

	it("starts with the form drawer collapsed and exposes an accessible toggle", () => {
		const { content } = mount();
		const drawer = content.querySelector<HTMLElement>(".pg-builder-form-drawer")!;
		const toggle = content.querySelector<HTMLButtonElement>(".pg-builder-drawer-toggle")!;
		expect(drawer).toBeTruthy();
		expect(drawer.hidden).toBe(true);
		expect(toggle.getAttribute("aria-expanded")).toBe("false");
		expect(toggle.getAttribute("aria-controls")).toBe(drawer.id);
		expect(toggle.getAttribute("aria-label")).toBe("展开字段编辑面板");
		expect(content.querySelector(".pg-builder-body")?.classList.contains("is-form-open")).toBe(false);
	});

	it("toggles the drawer without changing values, dirty state or history", () => {
		const { content, title, render } = mount();
		const drawer = content.querySelector<HTMLElement>(".pg-builder-form-drawer")!;
		const toggle = content.querySelector<HTMLButtonElement>(".pg-builder-drawer-toggle")!;
		const undo = () => content.querySelector<HTMLButtonElement>('.pg-builder-canvas-actions button[aria-label="撤销"]')!;
		const before = rawInput(content, 0, "x").value;
		const renders = render.mock.calls.length;
		toggle.click();
		expect(drawer.hidden).toBe(false);
		expect(toggle.getAttribute("aria-expanded")).toBe("true");
		expect(toggle.textContent).toBe("收起字段");
		expect(content.querySelector(".pg-builder-body")?.classList.contains("is-form-open")).toBe(true);
		expect(title.textContent).not.toContain("●");
		expect(undo().disabled).toBe(true);
		expect(render).toHaveBeenCalledTimes(renders);
		expect(rawInput(content, 0, "x").value).toBe(before);
		toggle.click();
		expect(drawer.hidden).toBe(true);
		expect(toggle.getAttribute("aria-expanded")).toBe("false");
		expect(rawInput(content, 0, "x").value).toBe(before);
	});

	it("opens the full fields and keeps edits in sync with the canvas", () => {
		const { content, title } = mount();
		const toggle = content.querySelector<HTMLButtonElement>(".pg-builder-drawer-toggle")!;
		toggle.click();
		const xLow = content.querySelector<HTMLInputElement>('input[placeholder="低成本"]')!;
		xLow.value = "成本低";
		xLow.dispatchEvent(new Event("input", { bubbles: true }));
		expect(content.querySelector(".pg-quad-axis.is-x-low")?.textContent).toBe("成本低");
		expect(title.textContent).toContain("●");
		toggle.click();
		toggle.click();
		expect(content.querySelector<HTMLInputElement>('input[placeholder="低成本"]')!.value).toBe("成本低");
		expect(rawInput(content, 0, "x").value).toBe("0.2");
	});

	it("keeps history and data when the drawer is opened and closed after a drag", () => {
		const { content, title } = mount();
		const toggle = content.querySelector<HTMLButtonElement>(".pg-builder-drawer-toggle")!;
		const undo = () => content.querySelector<HTMLButtonElement>('.pg-builder-canvas-actions button[aria-label="撤销"]')!;
		dragTo(content, 120, 25);
		expect(undo().disabled).toBe(false);
		expect(title.textContent).toContain("●");
		toggle.click();
		toggle.click();
		expect(undo().disabled).toBe(false);
		expect(rawInput(content, 0, "x").value).toBe("0.6");
		undo().click();
		expect(rawInput(content, 0, "x").value).toBe("0.2");
	});

	it("keeps a source with no points at zero points without writing sample data", async () => {
		const { content, title, render, onSave, modal } = mount(EMPTY);
		expect(content.querySelectorAll(".pg-rows-body .pg-data-row")).toHaveLength(0);
		expect(content.querySelectorAll("button.pg-quad-dot")).toHaveLength(0);
		expect(content.querySelector<HTMLElement>(".pg-quad-empty")!.hidden).toBe(false);
		expect(title.textContent).not.toContain("●");
		const source = render.mock.calls[0]![0] as string;
		expect(source).not.toContain("离线导出");
		expect(source).not.toContain("云端同步");
		expect(source).toContain("quadrant1TextFill");
		await (modal as unknown as { save(): Promise<boolean> }).save();
		expect(onSave).not.toHaveBeenCalled();
		expect(content.querySelector<HTMLElement>(".pg-quad-empty")!.hidden).toBe(false);
	});

	it("adds the first point from the empty state and records one undoable edit", async () => {
		const { content, title, render } = mount(EMPTY);
		const add = content.querySelector<HTMLButtonElement>(".pg-quad-empty-add")!;
		add.click();
		expect(content.querySelectorAll(".pg-rows-body .pg-data-row")).toHaveLength(1);
		expect(content.querySelectorAll("button.pg-quad-dot")).toHaveLength(1);
		expect(content.querySelector<HTMLElement>(".pg-quad-empty")!.hidden).toBe(true);
		expect(rawInput(content, 0, "label").value).toBe("新点");
		expect(rawInput(content, 0, "x").value).toBe("0.5");
		expect(rawInput(content, 0, "y").value).toBe("0.5");
		expect(title.textContent).toContain("●");
		const undo = content.querySelector<HTMLButtonElement>('.pg-builder-canvas-actions button[aria-label="撤销"]')!;
		expect(undo.disabled).toBe(false);
		await new Promise((resolve) => window.setTimeout(resolve, 250));
		const source = render.mock.calls.at(-1)![0] as string;
		expect(source).toContain("新点: [0.5, 0.5]");
	});

	it("active drag cancels on Ctrl+Z instead of undoing an earlier step", () => {
		const { content } = mount();
		const undo = () => content.querySelector<HTMLButtonElement>('.pg-builder-canvas-actions button[aria-label="撤销"]')!;
		dragTo(content, 120, 25);
		expect(rawInput(content, 0, "x").value).toBe("0.6");
		const first = dot(content);
		first.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 120, clientY: 25 }));
		window.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 80, clientY: 50 }));
		expect(rawInput(content, 0, "x").value).toBe("0.4");
		window.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "z", ctrlKey: true }));
		expect(rawInput(content, 0, "x").value).toBe("0.6");
		expect(undo().disabled).toBe(false);
		undo().click();
		expect(rawInput(content, 0, "x").value).toBe("0.2");
	});
});
