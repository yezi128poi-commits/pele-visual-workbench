// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mountWardleyCanvas, type WardleyCanvasHost } from "../src/editor/wardleyCanvas";
import { parseWardley, wardleyDraft, type WardleyDraft } from "../src/wardleyModel";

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

interface Harness {
	container: HTMLElement;
	draft: () => WardleyDraft;
	markChanged: ReturnType<typeof vi.fn>;
	openNode: ReturnType<typeof vi.fn>;
	notify: ReturnType<typeof vi.fn>;
	createLink: ReturnType<typeof vi.fn>;
	openLink: ReturnType<typeof vi.fn>;
	controller: ReturnType<typeof mountWardleyCanvas>;
}

function fakeRect(left: number, top: number, width: number, height: number): DOMRect {
	return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON() {} } as DOMRect;
}

function setup(): Harness {
	if (!document.elementFromPoint) {
		Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => null });
	}
	const container = document.createElement("div");
	document.body.append(container);
	let draft = wardleyDraft(parseWardley(SOURCE));
	const markChanged = vi.fn();
	const openNode = vi.fn();
	const notify = vi.fn();
	const createLink = vi.fn(() => "link-new");
	const openLink = vi.fn();
	const host: WardleyCanvasHost = {
		draft: () => draft,
		replaceDraft: (next) => {
			draft = next;
		},
		markChanged,
		openNode,
		createLink,
		openLink,
		notify,
	};
	const controller = mountWardleyCanvas(container, host);
	const plot = container.querySelector<HTMLElement>(".pg-wardley-plot")!;
	Object.defineProperty(plot, "getBoundingClientRect", { value: () => fakeRect(0, 0, 1000, 500) });
	return { container, draft: () => draft, markChanged, openNode, notify, createLink, openLink, controller };
}

function node(container: HTMLElement, index = 0): HTMLButtonElement {
	return container.querySelectorAll<HTMLButtonElement>("button.pg-wardley-node")[index]!;
}

function down(el: HTMLElement, x: number, y: number): void {
	el.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: x, clientY: y }));
}

function move(x: number, y: number): void {
	window.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: x, clientY: y }));
}

function up(x: number, y: number): void {
	window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: x, clientY: y }));
}

beforeEach(() => document.body.replaceChildren());

describe("Wardley semantic canvas", () => {
	it("renders four stage bands, nodes, links, an evolution trend and a note", () => {
		const { container } = setup();
		expect(container.querySelectorAll(".pg-wardley-band")).toHaveLength(4);
		expect(container.querySelectorAll(".pg-wardley-node")).toHaveLength(3);
		expect(container.querySelectorAll(".pg-wardley-link")).toHaveLength(2);
		expect(container.querySelectorAll(".pg-wardley-evolve")).toHaveLength(1);
		expect(container.querySelectorAll(".pg-wardley-note")).toHaveLength(1);
		expect(container.querySelector(".pg-wardley-link-label")?.textContent).toBe("主流程");
		expect(node(container, 0).style.left).toBe("40%");
		expect(node(container, 0).style.top).toBe("5%");
		expect(node(container, 1).className).toContain("is-component");
	});

	it("drives one undo step per drag and records the final coordinates", () => {
		const { container, draft, markChanged } = setup();
		const first = node(container, 0);
		down(first, 400, 25);
		move(500, 250);
		expect(markChanged.mock.calls.some((call) => call[0]?.history)).toBe(false);
		up(500, 250);
		const moved = draft().nodes[0]!;
		expect(moved.evolution).toBe(50);
		expect(moved.visibility).toBe(50);
		expect(markChanged.mock.calls.filter((call) => call[0]?.history)).toHaveLength(1);
	});

	it("Escape and Mod+Z cancel a live drag and restore the start draft without history", () => {
		const { container, draft, markChanged } = setup();
		const first = node(container, 0);
		down(first, 400, 25);
		move(700, 400);
		window.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Escape", cancelable: true }));
		expect(draft().nodes[0]!.evolution).toBe(40);
		expect(draft().nodes[0]!.visibility).toBe(95);
		expect(markChanged.mock.calls.some((call) => call[0]?.history)).toBe(false);

		down(first, 400, 25);
		move(700, 400);
		window.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "z", ctrlKey: true, cancelable: true }));
		expect(draft().nodes[0]!.evolution).toBe(40);
		expect(markChanged.mock.calls.some((call) => call[0]?.history)).toBe(false);
	});

	it("arrow keys and Shift nudge, Delete removes the node and its links", () => {
		const { container, draft, markChanged } = setup();
		const first = node(container, 0);
		first.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "ArrowRight" }));
		expect(draft().nodes[0]!.evolution).toBe(41);
		first.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "ArrowUp", shiftKey: true }));
		expect(draft().nodes[0]!.visibility).toBe(100);
		expect(markChanged.mock.calls.at(-1)?.[0]).toMatchObject({ history: true });

		first.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Delete" }));
		expect(draft().nodes.map((item) => item.name)).toEqual(["自研模块", "采购组件"]);
		expect(draft().links).toHaveLength(1);
		expect(markChanged.mock.calls.at(-1)?.[0]).toMatchObject({ history: true, rebuild: true });
	});

	it("Enter publishes the focused node to the field drawer", () => {
		const { container, openNode } = setup();
		node(container, 1).dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
		expect(openNode).toHaveBeenCalledWith("component-3");
	});

	it("link mode separates link gestures from coordinate dragging and commits one selected link", () => {
		const { container, draft, markChanged, createLink, openLink } = setup();
		const mode = container.querySelector<HTMLButtonElement>(".pg-wardley-link-mode")!;
		mode.click();
		expect(mode.getAttribute("aria-pressed")).toBe("true");
		const [target, from] = Array.from(container.querySelectorAll<HTMLButtonElement>(".pg-wardley-node"));
		const elementFromPoint = vi.spyOn(document, "elementFromPoint").mockReturnValue(target);
		down(from, 400, 25);
		move(600, 200);
		expect(container.querySelector(".pg-wardley-link-preview")).not.toBeNull();
		expect(target.classList.contains("is-link-target")).toBe(true);
		up(600, 200);
		expect(createLink).toHaveBeenCalledWith(from.dataset.nodeId, target.dataset.nodeId);
		expect(openLink).toHaveBeenCalledWith("link-new");
		expect(container.querySelector(".pg-wardley-link-preview")).toBeNull();
		expect(mode.getAttribute("aria-pressed")).toBe("false");
		expect(draft().nodes[0]!.evolution).toBe(40);
		expect(markChanged.mock.calls.filter((call) => call[0]?.history)).toHaveLength(0);
		elementFromPoint.mockRestore();
	});

	it("rejects self and duplicate directed targets, permits reverse direction", () => {
		const { container, createLink } = setup();
		const [from, to] = Array.from(container.querySelectorAll<HTMLButtonElement>(".pg-wardley-node"));
		const elementFromPoint = vi.spyOn(document, "elementFromPoint");
		const mode = container.querySelector<HTMLButtonElement>(".pg-wardley-link-mode")!;
		elementFromPoint.mockReturnValue(from);
		down(from, 400, 25);
		up(400, 25);
		expect(createLink).not.toHaveBeenCalled();
		elementFromPoint.mockReturnValue(to);
		down(from, 400, 25);
		up(800, 150);
		expect(createLink).not.toHaveBeenCalled();
		mode.click();
		elementFromPoint.mockReturnValue(from);
		down(to, 800, 150);
		up(400, 25);
		expect(createLink).toHaveBeenCalledWith(to.dataset.nodeId, from.dataset.nodeId);
		elementFromPoint.mockRestore();
	});

	it("Esc cancels a live link gesture before it exits link mode", () => {
		const { container, controller, createLink } = setup();
		const mode = container.querySelector<HTMLButtonElement>(".pg-wardley-link-mode")!;
		const [from, to] = Array.from(container.querySelectorAll<HTMLButtonElement>(".pg-wardley-node"));
		vi.spyOn(document, "elementFromPoint").mockReturnValue(to);
		mode.click();
		down(from, 400, 25);
		move(600, 200);
		expect(controller.cancel()).toBe(true);
		expect(mode.getAttribute("aria-pressed")).toBe("true");
		expect(container.querySelector(".pg-wardley-link-preview")).toBeNull();
		expect(controller.cancel()).toBe(true);
		expect(mode.getAttribute("aria-pressed")).toBe("false");
		expect(createLink).not.toHaveBeenCalled();
	});

	it("pointercancel and window blur remove the preview without leaving link mode", () => {
		const { container, controller } = setup();
		const mode = container.querySelector<HTMLButtonElement>(".pg-wardley-link-mode")!;
		const from = node(container, 0);
		mode.click();
		down(from, 400, 25);
		move(600, 200);
		window.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
		expect(container.querySelector(".pg-wardley-link-preview")).toBeNull();
		expect(mode.getAttribute("aria-pressed")).toBe("true");

		down(from, 400, 25);
		move(600, 200);
		window.dispatchEvent(new Event("blur"));
		expect(container.querySelector(".pg-wardley-link-preview")).toBeNull();
		expect(mode.getAttribute("aria-pressed")).toBe("true");
		controller.destroy();
	});
});
