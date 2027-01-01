// @vitest-environment jsdom
import type { Pele } from "../src/pele";
import { SvgStage } from "../src/editor/svgStage";
import { afterEach, expect, it, vi } from "vitest";

const stages: SvgStage[] = [];

afterEach(() => {
	for (const stage of stages.splice(0)) stage.destroy();
	document.body.replaceChildren();
});

function makeStage(render = vi.fn(() => ({ svg: '<svg class="pele" viewBox="0 0 100 100"><circle class="pele-point" cx="50" cy="50" r="5" /></svg>' }))): {
	stage: SvgStage;
	render: typeof render;
} {
	const container = document.createElement("div");
	document.body.append(container);
	const runtime = { win: window, onDispose: vi.fn(() => () => {}) };
	const stage = new SvgStage({ container, runtime: runtime as never, pele: { render } as unknown as Pele, source: "quadrantChart" });
	stages.push(stage);
	return { stage, render };
}

it("keeps the overlay mounted in a separate slot across SVG rerenders", () => {
	const { stage } = makeStage();
	const overlay = stage.overlay;
	expect(stage.svgSlot.querySelector("svg.pele")).not.toBeNull();
	expect(stage.root.contains(overlay)).toBe(true);
	expect(stage.render("next")).toBe(true);
	expect(stage.root.contains(overlay)).toBe(true);
	expect(stage.overlay.getAttribute("viewBox")).toBe("0 0 100 100");
	expect(stage.overlay.style.pointerEvents).toBe("none");
	stage.zoomBy(2, 40, 60);
	expect(stage.overlay.style.transform).toContain("scale(2)");
	expect(stage.svgSlot.querySelector<SVGSVGElement>("svg.pele")?.style.transform).toBe(stage.overlay.style.transform);
});

it("keeps the last valid SVG and marks it stale when rendering fails", () => {
	const render = vi.fn()
		.mockReturnValueOnce({ svg: '<svg class="pele" viewBox="0 0 10 10"></svg>' })
		.mockImplementationOnce(() => { throw new Error("bad source"); });
	const { stage } = makeStage(render);
	const previous = stage.svgSlot.querySelector("svg.pele");
	expect(stage.render("broken")).toBe(false);
	expect(stage.svgSlot.querySelector("svg.pele")).toBe(previous);
	expect(stage.root.classList.contains("pg-stale")).toBe(true);
});

it("uses the owning window DOMPoint and returns null when the SVG CTM is missing", () => {
	const { stage } = makeStage();
	class Point {
		constructor(public x: number, public y: number) {}
		matrixTransform(): Point { return new Point(this.x - 10, this.y - 20); }
	}
	Object.defineProperty(window, "DOMPoint", { configurable: true, value: Point });
	const svg = stage.svgSlot.querySelector("svg.pele")!;
	Object.defineProperty(svg, "getScreenCTM", { configurable: true, value: () => ({ inverse: () => ({}) }) });
	expect(stage.toUser(25, 40)).toMatchObject({ x: 15, y: 20 });
	Object.defineProperty(svg, "getScreenCTM", { configurable: true, value: () => null });
	expect(stage.toUser(25, 40)).toBeNull();
});

it("cancels a pointer gesture and releases its listeners", () => {
	const { stage } = makeStage();
	const cancel = vi.fn();
	const event = new MouseEvent("pointerdown", { bubbles: true, button: 0 }) as PointerEvent;
	Object.defineProperties(event, { pointerId: { value: 7 }, currentTarget: { value: stage.root } });
	expect(stage.beginGesture(event, { move: vi.fn(), finish: vi.fn(), cancel })).toBe(true);
	expect(stage.cancelGesture()).toBe(true);
	expect(stage.cancelGesture()).toBe(false);
	expect(cancel).toHaveBeenCalledOnce();
});

it("delegates only live SVG hits across remounts and detaches on destruction", () => {
	const { stage, render } = makeStage();
	const pointerDown = vi.fn((_event: PointerEvent, _target: Element) => true);
	const click = vi.fn((_target: Element) => {});
	stage.interactions = { pointerDown, click };
	const first = stage.currentSvg!.querySelector("circle")!;
	const down = new MouseEvent("pointerdown", { bubbles: true });
	first.dispatchEvent(down);
	expect(pointerDown).toHaveBeenCalledOnce();
	expect(pointerDown.mock.calls[0][0]).toBe(down);
	expect(pointerDown.mock.calls[0][1]).toBe(first);
	expect(stage.hasActiveGesture).toBe(false);
	stage.render("next");
	const second = stage.currentSvg!.querySelector("circle")!;
	const hit = (element: Element) => element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
	hit(first);
	hit(second);
	hit(stage.overlay);
	expect(click.mock.calls[0][0]).toBe(second);
	stage.markStale(new Error("invalid"));
	hit(second);
	stage.destroy();
	hit(second);
	expect(click).toHaveBeenCalledOnce();
	expect(render).toHaveBeenCalledTimes(2);
});
