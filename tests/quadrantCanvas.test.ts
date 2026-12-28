// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QUADRANT_CANVAS } from "../src/editor/quadrantCanvas";
import { QUADRANT_SPEC, type FormValues, type Row } from "../src/formSpec";
import type { FormCanvasHost } from "../src/editor/formCanvas";
import type { QuadrantRow } from "../src/quadrantModel";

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

function setup(source = SOURCE): {
	container: HTMLElement;
	values: FormValues;
	rows: QuadrantRow[];
	markChanged: ReturnType<typeof vi.fn>;
	notify: ReturnType<typeof vi.fn>;
	addRow: ReturnType<typeof vi.fn>;
	controller: ReturnType<typeof QUADRANT_CANVAS.mount>;
} {
	const container = document.createElement("div");
	document.body.appendChild(container);
	const values = QUADRANT_SPEC.parse?.(source) as FormValues;
	const rows = values.rows as unknown as QuadrantRow[];
	const markChanged = vi.fn();
	const notify = vi.fn();
	const addRow = vi.fn();
	const host: FormCanvasHost = {
		get values() {
			return values;
		},
		rows: () => rows as unknown as Row[],
		addRow,
		markChanged,
		notify,
	};
	const controller = QUADRANT_CANVAS.mount(container, host);
	const plot = container.querySelector<HTMLElement>(".pg-quad-plot");
	Object.defineProperty(plot!, "getBoundingClientRect", {
		value: () => ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON() {} }),
	});
	return { container, values, rows, markChanged, notify, addRow, controller };
}

function dot(container: HTMLElement, index = 0): HTMLButtonElement {
	return container.querySelectorAll<HTMLButtonElement>("button.pg-quad-dot")[index]!;
}

function down(el: HTMLElement, x: number, y: number): void {
	el.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: x, clientY: y }));
}

function move(x: number, y: number): void {
	window.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: x, clientY: y }));
}

beforeEach(() => {
	document.body.replaceChildren();
});

describe("quadrant canvas direct manipulation", () => {
	it("positions dots from 0–1 coordinates with y up", () => {
		const { container } = setup();
		const points = container.querySelectorAll<HTMLElement>(".pg-quad-point");
		expect(points).toHaveLength(2);
		expect(points[0]!.style.left).toBe("20%");
		expect(points[0]!.style.top).toBe("15%");
		expect(container.querySelector(".pg-quad-quadrant.is-q1")?.textContent).toBe("先做");
		expect(container.querySelector(".pg-quad-axis.is-x-low")?.textContent).toBe("低成本");
	});

	it("shows an empty state with an explicit add-point action for a zero-point chart", () => {
		const source = ["quadrantChart", "    x-axis A --> B"].join(String.fromCharCode(10));
		const { container, addRow } = setup(source);
		const empty = container.querySelector<HTMLElement>(".pg-quad-empty")!;
		expect(empty.hidden).toBe(false);
		const add = empty.querySelector<HTMLButtonElement>("button.pg-quad-empty-add")!;
		expect(add.textContent).toBe("添加点");
		add.click();
		expect(addRow).toHaveBeenCalledWith({ label: "新点", x: "0.5", y: "0.5" });
	});

	it("opens an anchored point editor on double-click and commits one local edit", () => {
		const { container, rows, markChanged } = setup();
		const first = dot(container);
		first.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
		const editor = document.querySelector<HTMLFormElement>(".pg-anchored-editor")!;
		expect(editor).not.toBeNull();
		const inputs = editor.querySelectorAll<HTMLInputElement>("input");
		inputs[0]!.value = "离线导出新";
		inputs[1]!.value = "0.4";
		inputs[2]!.value = "0.8";
		inputs[0]!.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Enter" }));
		expect(rows[0]).toMatchObject({ label: "离线导出新", x: "0.4", y: "0.8" });
		expect(markChanged).toHaveBeenCalledWith({ history: true });
	});

	it("drags live but records exactly one history step on pointerup", () => {
		const { container, rows, markChanged } = setup();
		const first = dot(container);
		down(first, 20, 50);
		move(120, 25);
		expect(rows[0]!.x).toBe("0.6");
		expect(rows[0]!.y).toBe("0.75");
		expect(markChanged.mock.calls.some((call) => call[0]?.history)).toBe(false);
		window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: 120, clientY: 25 }));
		const historyCalls = markChanged.mock.calls.filter((call) => call[0]?.history);
		expect(historyCalls).toHaveLength(1);
	});

	it("Escape, pointercancel and window blur restore the starting coordinates without a step", () => {
		const { container, rows, markChanged, controller } = setup();
		const first = dot(container);
		down(first, 20, 50);
		move(120, 25);
		first.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Escape" }));
		expect(rows[0]!.x).toBe("0.2");
		expect(rows[0]!.y).toBe("0.85");
		expect(markChanged.mock.calls.some((call) => call[0]?.history)).toBe(false);

		down(first, 20, 50);
		move(120, 25);
		window.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
		expect(rows[0]!.x).toBe("0.2");

		down(first, 20, 50);
		move(120, 25);
		expect(controller.cancel()).toBe(true);
		expect(rows[0]!.x).toBe("0.2");
		expect(controller.cancel()).toBe(false);

		down(first, 20, 50);
		move(120, 25);
		window.dispatchEvent(new Event("blur"));
		expect(rows[0]!.x).toBe("0.2");
	});

	it("arrow keys move 0.01, Shift+arrow 0.1, and each key press is one step", () => {
		const { container, rows, markChanged } = setup();
		const first = dot(container);
		first.focus();
		first.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "ArrowRight" }));
		expect(rows[0]!.x).toBe("0.21");
		expect(rows[0]!.y).toBe("0.85");
		first.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "ArrowUp", shiftKey: true }));
		expect(rows[0]!.y).toBe("0.95");
		expect(markChanged.mock.calls.filter((call) => call[0]?.history)).toHaveLength(2);
	});

	it("Delete removes the focused point and asks the host to rebuild rows", () => {
		const { container, rows, markChanged } = setup();
		const second = dot(container, 1);
		second.focus();
		second.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Delete" }));
		expect(rows).toHaveLength(1);
		expect(rows[0]!.label).toBe("离线导出");
		const last = markChanged.mock.calls.at(-1)?.[0];
		expect(last).toMatchObject({ history: true, rebuildRows: true, refreshCanvas: true, focusIndex: 0 });
	});

	it("refresh keeps focus on the same row and updates labels/styles", () => {
		const { container, rows, controller } = setup();
		rows[0]!.radius = "10";
		rows[0]!.color = "#ff0000";
		rows[0]!.strokeColor = "#00ff00";
		rows[0]!.strokeWidth = "3px";
		controller.refresh(0);
		const first = dot(container);
		expect(document.activeElement).toBe(first);
		expect(first.style.getPropertyValue("--pg-quad-dot-size")).toBe("18px");
		expect(first.style.borderWidth).toBe("3px");
		expect(container.querySelector(".pg-quad-point-label")?.textContent).toBe("离线导出");
	});

	it("destroy cancels an active drag and removes the canvas root", () => {
		const { container, rows, controller } = setup();
		const first = dot(container);
		down(first, 20, 50);
		move(120, 25);
		controller.destroy();
		expect(rows[0]!.x).toBe("0.2");
		expect(container.querySelector(".pg-quad")).toBeNull();
	});

	it("active drag consumes Ctrl/Meta+Z and Shift variants without recording history", () => {
		const { container, rows, markChanged } = setup();
		for (const init of [{ ctrlKey: true }, { metaKey: true }, { ctrlKey: true, shiftKey: true }]) {
			const first = dot(container);
			down(first, 20, 50);
			move(120, 25);
			expect(rows[0]!.x).toBe("0.6");
			const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "z", ...init });
			window.dispatchEvent(event);
			expect(event.defaultPrevented).toBe(true);
			expect(rows[0]!.x).toBe("0.2");
			expect(markChanged.mock.calls.some((call) => call[0]?.history)).toBe(false);
		}
	});
});
