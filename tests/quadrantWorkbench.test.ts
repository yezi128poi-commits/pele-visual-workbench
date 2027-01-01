// @vitest-environment jsdom
import type { App } from "obsidian";
import { afterEach, expect, it, vi } from "vitest";
import { QuadrantWorkbenchModal } from "../src/quadrantWorkbenchModal";
import type { Pele } from "../src/pele";
import { installDomHelpers } from "./domHelpers";

const source = "quadrantChart\n    A: [0.2, 0.8]";
const markup = '<svg class="pele" viewBox="0 0 100 100"><g class="pele-quadrants"><rect x="0" y="0" width="100" height="100" /></g><circle class="pele-point" data-id="A" cx="20" cy="20" r="5" /></svg>';
const modals: QuadrantWorkbenchModal[] = [];

afterEach(() => {
	for (const modal of modals.splice(0)) modal.onClose();
	document.body.replaceChildren();
});

function makeModal(
	render = vi.fn(() => ({ svg: markup })),
	onSave = vi.fn(async () => ({ ok: true as const })),
	parse = vi.fn(),
) {
	installDomHelpers();
	const modal = new QuadrantWorkbenchModal({
		app: {} as App,
		pele: { render, parse } as unknown as Pele,
		source,
		onSave,
	});
	const root = document.body.createDiv();
	Object.assign(modal, {
		modalEl: root,
		contentEl: root.createDiv(),
		titleEl: root.createDiv(),
		scope: { register: vi.fn(() => ({})), unregister: vi.fn() },
	});
	modal.onOpen();
	const svg = root.querySelector<SVGSVGElement>("svg.pele")!;
	Object.defineProperty(svg, "getScreenCTM", { configurable: true, value: () => ({ inverse: () => ({}) }) });
	const group = svg.querySelector("g.pele-quadrants")!;
	Object.defineProperty(group, "getBBox", { configurable: true, value: () => ({ x: 0, y: 0, width: 100, height: 100 }) });
	class Point {
		constructor(public x: number, public y: number) {}
		matrixTransform(): Point { return new Point(this.x, this.y); }
	}
	Object.defineProperty(window, "DOMPoint", { configurable: true, value: Point });
	modals.push(modal);
	return { modal, root, render, onSave, parse };
}

function pointer(type: string, pointerId: number, x: number, y: number): PointerEvent {
	const event = new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y }) as PointerEvent;
	Object.defineProperties(event, { pointerId: { value: pointerId }, pointerType: { value: "mouse" } });
	return event;
}

it("moves a point through the overlay and renders only once on pointerup", () => {
	const { root, render } = makeModal();
	const circle = root.querySelector<SVGCircleElement>("circle.pele-point")!;
	circle.dispatchEvent(pointer("pointerdown", 4, 20, 20));
	window.dispatchEvent(pointer("pointermove", 4, 60, 40));
	expect(render).toHaveBeenCalledTimes(1);
	expect(root.querySelector(".pg-quad-point-preview")).not.toBeNull();
	window.dispatchEvent(pointer("pointerup", 4, 60, 40));
	expect(render).toHaveBeenCalledTimes(2);
	expect(root.querySelector(".pg-quad-point-preview")).toBeNull();
	expect(root.querySelector<HTMLInputElement>('.pg-quad-inspector input[aria-label="X"]')?.value).toBe("0.6");
});

it("cancels a point gesture on Esc without changing source or rendering", () => {
	const { modal, root, render } = makeModal();
	root.querySelector("circle.pele-point")!.dispatchEvent(pointer("pointerdown", 5, 20, 20));
	window.dispatchEvent(pointer("pointermove", 5, 65, 35));
	const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
	modal.onEscapeKey(event);
	expect(event.defaultPrevented).toBe(true);
	expect(render).toHaveBeenCalledTimes(1);
	expect(root.querySelector(".pg-quad-point-preview")).toBeNull();
	expect(root.querySelector<HTMLInputElement>('.pg-quad-inspector input[aria-label="点位名称"]')?.value).toBe("A");
});

it("double-clicking a plot background adds a point at the inverse-projected coordinate", () => {
	const { root, render } = makeModal();
	const stage = root.querySelector<HTMLElement>(".pg-stage")!;
	const svg = root.querySelector<SVGSVGElement>("svg.pele")!;
	Object.defineProperty(svg, "getScreenCTM", { value: () => ({ inverse: () => ({}) }) });
	const rect = svg.querySelector("rect")!;
	rect.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, clientX: 65, clientY: 25 }));
	expect(root.querySelector<HTMLInputElement>('.pg-quad-inspector input[aria-label="X"]')?.value).toBe("0.65");
	expect(root.querySelector<HTMLInputElement>('.pg-quad-inspector input[aria-label="Y"]')?.value).toBe("0.75");
	expect(render).toHaveBeenCalledTimes(2);
	expect(stage).toBeTruthy();
});

it("does not render on a point click and preserves precise coordinates", () => {
	const { root, render } = makeModal();
	root.querySelector("circle.pele-point")!.dispatchEvent(pointer("pointerdown", 9, 20, 20));
	window.dispatchEvent(pointer("pointerup", 9, 20, 20));
	expect(render).toHaveBeenCalledTimes(1);
	expect(root.querySelector<HTMLInputElement>('.pg-quad-inspector input[aria-label="X"]')?.value).toBe("0.2");
});

it("double-clicks a point label through the Pele label layer and Esc dismisses its anchored editor", () => {
	const { modal, root, render } = makeModal();
	const pointLabel = document.createElementNS("http://www.w3.org/2000/svg", "text");
	pointLabel.classList.add("pele-label");
	pointLabel.textContent = "A";
	const labels = document.createElementNS("http://www.w3.org/2000/svg", "g");
	labels.classList.add("pele-point-labels");
	labels.append(pointLabel);
	root.querySelector("svg.pele")!.append(labels);
	pointLabel.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, clientX: 20, clientY: 20 }));
	expect(root.querySelector(".pg-anchored-editor")).not.toBeNull();
	const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
	modal.onEscapeKey(event);
	expect(event.defaultPrevented).toBe(true);
	expect(root.querySelector(".pg-anchored-editor")).toBeNull();
	expect(render).toHaveBeenCalledTimes(1);
});

it("commits one model step and passes parse, render, and writeback gates", async () => {
	const { modal, root, parse, onSave } = makeModal();
	(root.querySelector(".pg-quad-toolbar-actions button:nth-child(3)") as HTMLButtonElement).click();
	const x = root.querySelector<HTMLInputElement>('.pg-quad-inspector input[aria-label="X"]')!;
	x.value = "0.3";
	x.dispatchEvent(new Event("change", { bubbles: true }));
	expect(root.querySelector<HTMLButtonElement>(".pg-quad-save")?.disabled).toBe(false);
	expect(await (modal as unknown as { save(): Promise<boolean> }).save()).toBe(true);
	expect(parse).toHaveBeenCalledOnce();
	expect(onSave).toHaveBeenCalledWith(["quadrantChart", "    A: [0.2, 0.8]", "    新点: [0.3, 0.5]"].join("\n"));
});

it("keeps invalid source editable while pausing save, and passes parse/render gates before writeback", async () => {
	const render = vi.fn(() => ({ svg: markup }));
	const onSave = vi.fn(async () => ({ ok: true as const }));
	const { modal, root } = makeModal(render, onSave);
	(root.querySelector(".pg-quad-toolbar-actions button:nth-child(3)") as HTMLButtonElement).click();
	const x = root.querySelector<HTMLInputElement>('.pg-quad-inspector input[aria-label="X"]')!;
	x.value = "2";
	x.dispatchEvent(new Event("change", { bubbles: true }));
	expect(root.querySelector<HTMLButtonElement>(".pg-quad-save")?.disabled).toBe(true);
	expect(await (modal as unknown as { save(): Promise<boolean> }).save()).toBe(false);
	expect(onSave).not.toHaveBeenCalled();
});

it("blocks writeback when Pele.parse rejects the source", async () => {
	const parse = vi.fn(() => { throw new Error("invalid syntax"); });
	const onSave = vi.fn(async () => ({ ok: true as const }));
	const modal = new QuadrantWorkbenchModal({
		app: {} as App,
		pele: { render: () => ({ svg: markup }), parse } as unknown as Pele,
		source: ["quadrantChart", "    A: [0.2, 0.8]"].join("\n"),
		onSave,
	});
	const root = document.body.createDiv();
	Object.assign(modal, {
		modalEl: root, contentEl: root.createDiv(), titleEl: root.createDiv(),
		scope: { register: vi.fn(() => ({})), unregister: vi.fn() },
	});
	modal.onOpen();
	modals.push(modal);
	(root.querySelector(".pg-quad-toolbar-actions button:nth-child(3)") as HTMLButtonElement).click();
	root.querySelector<HTMLInputElement>('.pg-quad-inspector input[aria-label="X"]')!.value = "0.3";
	root.querySelector<HTMLInputElement>('.pg-quad-inspector input[aria-label="X"]')!.dispatchEvent(new Event("change", { bubbles: true }));
	expect(await (modal as unknown as { save(): Promise<boolean> }).save()).toBe(false);
	expect(parse).toHaveBeenCalledOnce();
	expect(onSave).not.toHaveBeenCalled();
});
