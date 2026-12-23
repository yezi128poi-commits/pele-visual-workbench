// @vitest-environment jsdom
import {
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vitest";
import { setLang } from "../src/i18n";
import { PeleCanvas, type CanvasHost } from "../src/editor/canvas";
import { FlowEditorModal } from "../src/editor/modal";
import type { GraphDoc } from "../src/model";
import { installDomHelpers } from "./domHelpers";

beforeAll(() => {
	installDomHelpers();
	const svgProto = Element.prototype as unknown as Record<string, unknown>;
	if (typeof svgProto.addClass !== "function") {
		svgProto.addClass = function addClass(
			this: SVGElement,
			...names: string[]
		): void {
			for (const name of names.flatMap((value) => value.split(/\s+/)))
				if (name) this.classList.add(name);
		};
		svgProto.removeClass = function removeClass(
			this: SVGElement,
			...names: string[]
		): void {
			for (const name of names.flatMap((value) => value.split(/\s+/)))
				if (name) this.classList.remove(name);
		};
		svgProto.setCssStyles = function setCssStyles(
			this: SVGElement,
			styles: Record<string, string>,
		): void {
			for (const [name, value] of Object.entries(styles))
				this.setAttribute(`data-style-${name}`, value);
		};
	}
	if (!("DOMPoint" in window)) {
		class TestPoint {
			constructor(
				public x: number,
				public y: number,
			) {}

			matrixTransform(): TestPoint {
				return this;
			}
		}
		Object.defineProperty(window, "DOMPoint", {
			configurable: true,
			value: TestPoint,
		});
	}
});

const graph: GraphDoc = {
	direction: "TB",
	nodes: [
		{ id: "A", label: "A", shape: "rect" },
		{ id: "B", label: "B", shape: "rect" },
	],
	groups: [],
	edges: [{ key: 1, from: "A", to: "B", style: "solid", arrow: true }],
	raw: [],
	unknown: [],
	nextKey: 2,
};

const svgMarkup = [
	'<svg class="pele" viewBox="0 0 300 200">',
	'<g class="pele-node" data-id="A"><rect width="40" height="30" /></g>',
	'<g class="pele-node" data-id="B"><rect width="40" height="30" /></g>',
	'<g class="pele-edge" data-id="L_A_B_0"><path d="M 40 15 L 200 15" /></g>',
	"</svg>",
].join("");

function pointer(
	target: EventTarget,
	type: string,
	x: number,
	y: number,
): void {
	const event = new MouseEvent(type, {
		bubbles: true,
		cancelable: true,
		button: 0,
		clientX: x,
		clientY: y,
	});
	Object.defineProperty(event, "pointerId", { value: 1 });
	target.dispatchEvent(event);
}

function setup(): {
	container: HTMLElement;
	stage: HTMLElement;
	host: CanvasHost;
	canvas: PeleCanvas;
} {
	const container = document.createElement("div");
	document.body.append(container);
	Object.defineProperty(container, "getBoundingClientRect", {
		value: () => ({
			left: 0,
			top: 0,
			right: 300,
			bottom: 200,
			width: 300,
			height: 200,
			x: 0,
			y: 0,
			toJSON() {},
		}),
	});
	const host: CanvasHost = {
		onSelect: vi.fn(),
		onSelectMany: vi.fn(),
		onConnect: vi.fn(),
		onContextMenu: vi.fn(),
		onDoubleClick: vi.fn(),
	};
	const canvas = new PeleCanvas(container, host, {
		render: () => ({ svg: svgMarkup }),
	});
	canvas.render("flowchart TB\n    A --> B", graph, [1]);
	const stage = container.querySelector<HTMLElement>(".pg-stage")!;
	const svg = container.querySelector<SVGSVGElement>("svg.pele")!;
	Object.defineProperty(svg, "getScreenCTM", {
		value: () => ({ inverse: () => ({}) }),
	});
	const nodes = container.querySelectorAll<SVGGElement>("g.pele-node");
	Object.defineProperty(nodes[0], "getBoundingClientRect", {
		value: () => ({
			left: 0,
			top: 0,
			right: 40,
			bottom: 30,
			width: 40,
			height: 30,
			x: 0,
			y: 0,
			toJSON() {},
		}),
	});
	Object.defineProperty(nodes[1], "getBoundingClientRect", {
		value: () => ({
			left: 200,
			top: 0,
			right: 240,
			bottom: 30,
			width: 40,
			height: 30,
			x: 200,
			y: 0,
			toJSON() {},
		}),
	});
	Object.defineProperty(document, "elementFromPoint", {
		configurable: true,
		value: () => nodes[1],
	});
	return { container, stage, host, canvas };
}

beforeEach(() => {
	document.body.replaceChildren();
	setLang("zh");
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
	setLang("zh");
});

describe("Pele flowchart canvas", () => {
	it("cancels a live link gesture without leaving target styling or opening the menu", () => {
		const { container, stage, canvas } = setup();
		const first = container.querySelector<SVGGElement>('[data-id="A"]')!;
		pointer(first, "pointerdown", 20, 15);
		pointer(stage, "pointermove", 210, 15);
		expect(
			container
				.querySelector('[data-id="B"]')
				?.classList.contains("pg-connect-target"),
		).toBe(true);
		pointer(stage, "pointercancel", 210, 15);
		expect(
			container
				.querySelector('[data-id="B"]')
				?.classList.contains("pg-connect-target"),
		).toBe(false);
		expect(canvas.edgeMenuOpen).toBe(false);
		canvas.dispose();
	});

	it("Escape cancels an active gesture before pointerup and does not close the editor", () => {
		const { container, stage, host, canvas } = setup();
		const modal = Object.create(FlowEditorModal.prototype) as {
			canvas: PeleCanvas;
			onEscapeKey(event: KeyboardEvent): void;
		};
		modal.canvas = canvas;
		const first = container.querySelector<SVGGElement>('[data-id="A"]')!;
		const second = container.querySelector<SVGGElement>('[data-id="B"]')!;
		pointer(first, "pointerdown", 20, 15);
		pointer(stage, "pointermove", 210, 15);
		expect(second.classList.contains("pg-connect-target")).toBe(true);

		const escape = new KeyboardEvent("keydown", {
			key: "Escape",
			cancelable: true,
		});
		modal.onEscapeKey(escape);
		expect(escape.defaultPrevented).toBe(true);
		expect(second.classList.contains("pg-connect-target")).toBe(false);
		pointer(stage, "pointerup", 210, 15);
		pointer(stage, "pointermove", 20, 15);

		expect(canvas.edgeMenuOpen).toBe(false);
		expect(host.onConnect).not.toHaveBeenCalled();
		expect(host.onSelectMany).not.toHaveBeenCalled();
		expect(canvas.cancelGesture()).toBe(false);
		canvas.dispose();
	});

	it("hits an edge and opens a language-aware link menu after a valid drag", () => {
		const { container, stage, host, canvas } = setup();
		const edge = container.querySelector<SVGGElement>('[data-id="L_A_B_0"]')!;
		pointer(edge, "pointerdown", 100, 15);
		expect(host.onSelect).toHaveBeenCalledWith({ kind: "edge", key: 1 }, false);

		const first = container.querySelector<SVGGElement>('[data-id="A"]')!;
		pointer(first, "pointerdown", 20, 15);
		pointer(stage, "pointermove", 210, 15);
		pointer(stage, "pointerup", 210, 15);
		vi.runAllTimers();
		expect(canvas.edgeMenuOpen).toBe(true);
		expect(
			Array.from(document.querySelectorAll(".pg-edge-choice-label")).map(
				(el) => el.textContent,
			),
		).toContain("箭头");
		canvas.closeEdgeMenu();

		setLang("en");
		pointer(first, "pointerdown", 20, 15);
		pointer(stage, "pointermove", 210, 15);
		pointer(stage, "pointerup", 210, 15);
		vi.runAllTimers();
		expect(document.querySelector(".pg-edge-menu-head")?.textContent).toBe(
			"Quick presets",
		);
		expect(
			Array.from(document.querySelectorAll(".pg-edge-choice-label")).map(
				(el) => el.textContent,
			),
		).toContain("Arrow");
		canvas.dispose();
	});
});
