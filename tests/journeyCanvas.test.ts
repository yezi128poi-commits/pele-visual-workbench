// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mountJourneyCanvas, type JourneyCanvasHost } from "../src/editor/journeyCanvas";
import { journeyDraft, journeyTasksOf, parseJourney, type JourneyDraft } from "../src/journeyModel";

const SOURCE = [
	"journey",
	"    title 通勤",
	"    section 出门",
	"      起床: 3",
	"      洗漱: 4",
	"    section 路上",
	"      等车: 2",
].join(String.fromCharCode(10));

interface Harness {
	container: HTMLElement;
	draft: () => JourneyDraft;
	replaceDraft: (next: JourneyDraft) => void;
	markChanged: ReturnType<typeof vi.fn>;
	addTask: ReturnType<typeof vi.fn>;
	deleteTask: ReturnType<typeof vi.fn>;
	openTask: ReturnType<typeof vi.fn>;
	controller: ReturnType<typeof mountJourneyCanvas>;
}

function fakeRect(left: number, top: number, width: number, height: number): DOMRect {
	return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON() {} } as DOMRect;
}

function setup(): Harness {
	const container = document.createElement("div");
	document.body.append(container);
	let draft = journeyDraft(parseJourney(SOURCE));
	const markChanged = vi.fn();
	const addTask = vi.fn();
	const deleteTask = vi.fn();
	const openTask = vi.fn();
	const host: JourneyCanvasHost = {
		draft: () => draft,
		replaceDraft: (next) => {
			draft = next;
		},
		markChanged,
		addTask,
		deleteTask,
		openTask,
		notify: vi.fn(),
	};
	const controller = mountJourneyCanvas(container, host);
	const lanes = Array.from(container.querySelectorAll<HTMLElement>(".pg-journey-lane-plot"));
	lanes.forEach((lane, index) => {
		Object.defineProperty(lane, "getBoundingClientRect", {
			value: () => fakeRect(index * 220, 0, 200, 200),
		});
	});
	return { container, draft: () => draft, replaceDraft: (next) => { draft = next; }, markChanged, addTask, deleteTask, openTask, controller };
}

function card(container: HTMLElement, index = 0): HTMLButtonElement {
	return container.querySelectorAll<HTMLButtonElement>("button.pg-journey-card")[index]!;
}

function down(el: HTMLElement, x: number, y: number): void {
	el.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: x, clientY: y }));
}

function move(x: number, y: number): void {
	window.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: x, clientY: y }));
}

beforeEach(() => document.body.replaceChildren());

describe("Journey semantic canvas", () => {
	it("renders unfiled plus every section and places cards by score", () => {
		const { container, draft } = setup();
		expect(container.querySelectorAll(".pg-journey-lane")).toHaveLength(3);
		expect(container.querySelectorAll(".pg-journey-card")).toHaveLength(3);
		const cards = container.querySelectorAll<HTMLElement>(".pg-journey-card");
		expect(cards[0]!.style.top).toBe("50%");
		expect(cards[1]!.style.top).toBe("25%");
		expect(cards[2]!.style.top).toBe("75%");
		expect(journeyTasksOf(draft(), null)).toHaveLength(0);
		expect(container.querySelector(".pg-journey-empty")?.textContent).toContain("还没有任务");
	});

	it("arrow up and down change the score and ask for one undo step", () => {
		const { container, draft, markChanged } = setup();
		const first = card(container);
		first.focus();
		first.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "ArrowUp" }));
		expect(draft().tasks[0]!.score).toBe(4);
		expect(markChanged.mock.calls.at(-1)?.[0]).toMatchObject({ history: true, rebuild: true, focusTask: "t1" });
		first.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "ArrowDown" }));
		expect(draft().tasks[0]!.score).toBe(3);
	});

	it("Enter opens fields, Delete delegates, and empty lanes add into their own section", () => {
		const { container, openTask, deleteTask, addTask } = setup();
		const first = card(container);
		first.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
		expect(document.querySelector(".pg-anchored-editor")).not.toBeNull();
		expect(openTask).not.toHaveBeenCalled();
		document.querySelector<HTMLButtonElement>('.pg-anchored-editor button[type="button"]')?.click();
		first.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Delete" }));
		expect(deleteTask).toHaveBeenCalledWith("t1");
		const empty = container.querySelector<HTMLButtonElement>(".pg-journey-empty")!;
		empty.click();
		expect(addTask).toHaveBeenCalledWith(null);
	});

	it("double-click edits task fields as one undo step and Escape discards the local draft", () => {
		const { container, draft, markChanged } = setup();
		const first = card(container);
		first.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
		let editor = document.querySelector<HTMLFormElement>(".pg-anchored-editor")!;
		expect(editor).not.toBeNull();
		const inputs = editor.querySelectorAll<HTMLInputElement>("input");
		inputs[0]!.value = "早起";
		inputs[1]!.value = "我, 同伴";
		editor.querySelector<HTMLSelectElement>("select")!.value = "5";
		inputs[0]!.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Enter" }));
		expect(draft().tasks.find((task) => task.id === first.dataset.taskId)).toMatchObject({
			name: "早起",
			score: 5,
			actors: ["我", "同伴"],
		});
		expect(markChanged).toHaveBeenCalledWith({ history: true, rebuild: true, focusTask: "t1" });

		const second = card(container, 1);
		second.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
		editor = document.querySelector<HTMLFormElement>(".pg-anchored-editor")!;
		editor.querySelector<HTMLInputElement>("input")!.value = "未提交";
		const escape = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Escape" });
		editor.dispatchEvent(escape);
		expect(escape.defaultPrevented).toBe(true);
		expect(document.querySelector(".pg-anchored-editor")).toBeNull();
		expect(draft().tasks.find((task) => task.id === "t2")?.name).toBe("洗漱");
	});

	it("keeps an invalid Journey quick edit open with an error and no history step", () => {
		const { container, markChanged } = setup();
		card(container).dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
		const editor = document.querySelector<HTMLFormElement>(".pg-anchored-editor")!;
		editor.querySelector<HTMLInputElement>("input")!.value = "   ";
		editor.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
		expect(editor.isConnected).toBe(true);
		expect(editor.querySelector("[role=alert]")?.textContent).toContain("任务名不能为空");
		expect(markChanged).not.toHaveBeenCalled();
	});

	it("Alt+Right moves a task across sections and records one step", () => {
		const { container, draft, markChanged } = setup();
		const lastOfFirst = card(container, 1);
		lastOfFirst.focus();
		lastOfFirst.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "ArrowRight", altKey: true }));
		expect(draft().tasks.find((task) => task.id === "t2")?.sectionId).toBe("s2");
		expect(markChanged.mock.calls.filter((call) => call[0]?.history)).toHaveLength(1);
	});

	it("drag across an empty lane changes section and score, live edits are not history", () => {
		const { container, draft, markChanged } = setup();
		const first = card(container);
		down(first, 10, 10);
		move(500, 0);
		expect(container.querySelector(".pg-journey-guide")).not.toBeNull();
		expect(markChanged.mock.calls.some((call) => call[0]?.history)).toBe(false);
		window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: 500, clientY: 0 }));
		expect(container.querySelector(".pg-journey-guide")).toBeNull();
		const moved = draft().tasks.find((task) => task.id === "t1")!;
		expect(moved.sectionId).toBe("s2");
		expect(moved.score).toBe(5);
		expect(markChanged.mock.calls.filter((call) => call[0]?.history)).toHaveLength(1);
	});

	it("keeps the horizontal scroll offset and updates the edge pan controls", () => {
		const { container, controller } = setup();
		const scroll = container.querySelector<HTMLElement>(".pg-journey-scroll")!;
		let left = 180;
		Object.defineProperty(scroll, "scrollLeft", {
			configurable: true,
			get: () => left,
			set: (value: number) => {
				left = value;
			},
		});
		Object.defineProperty(scroll, "scrollWidth", { configurable: true, value: 900 });
		Object.defineProperty(scroll, "clientWidth", { configurable: true, value: 300 });
		controller.refresh();
		expect(left).toBe(180);
		const panLeft = container.querySelector<HTMLButtonElement>('button[aria-label="向左滚动"]')!;
		const panRight = container.querySelector<HTMLButtonElement>('button[aria-label="向右滚动"]')!;
		scroll.dispatchEvent(new Event("scroll"));
		expect(panLeft.hidden).toBe(false);
		expect(panRight.hidden).toBe(false);
		left = 0;
		scroll.dispatchEvent(new Event("scroll"));
		expect(panLeft.hidden).toBe(true);
		expect(panRight.hidden).toBe(false);
		left = 600;
		scroll.dispatchEvent(new Event("scroll"));
		expect(panLeft.hidden).toBe(false);
		expect(panRight.hidden).toBe(true);
	});

	it("Escape and Mod+Z cancel an active drag and restore the starting draft", () => {
		const { container, draft, markChanged } = setup();
		const first = card(container);
		down(first, 10, 10);
		move(500, 0);
		first.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Escape" }));
		expect(draft().tasks.find((task) => task.id === "t1")?.sectionId).toBe("s1");
		expect(markChanged.mock.calls.some((call) => call[0]?.history)).toBe(false);

		down(first, 10, 10);
		move(500, 0);
		const prevented = !window.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ctrlKey: true, key: "z" }));
		expect(prevented).toBe(true);
		expect(draft().tasks.find((task) => task.id === "t1")?.sectionId).toBe("s1");
	});
});
