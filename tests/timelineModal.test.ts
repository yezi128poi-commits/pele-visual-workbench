// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { type TimelineDoc, parseTimeline, serializeTimeline } from "../src/timelineModel";
import { mountTimelineCanvas } from "../src/editor/timelineCanvas";
import { TimelineModal } from "../src/timelineModal";
import { installDomHelpers } from "./domHelpers";

beforeAll(installDomHelpers);

const SOURCE = [
	"timeline LR", "    title History", "    section Before", "      1900",
	"      1910 : First, Second", "             : More detail", "    section After", "      1920 : Third",
].join("\n");

function mount() {
	const root = document.body.createDiv();
	const content = root.createDiv();
	const title = root.createDiv();
	const render = vi.fn(() => ({ svg: '<svg class="pele"></svg>' }));
	const save = vi.fn(async (_source: string) => ({ ok: true as const }));
	const modal = new TimelineModal({ app: {} as never, source: SOURCE, pele: { render }, onSave: save });
	Object.assign(modal, { modalEl: root, contentEl: content, titleEl: title });
	modal.onOpen();
	return { modal, root, render, save };
}

function button(host: HTMLElement, label: string): HTMLButtonElement {
	const match = Array.from(host.querySelectorAll("button")).find((el) => (el.getAttribute("aria-label") || el.textContent) === label);
	if (!match) throw new Error("Missing button " + label);
	return match;
}

function pointer(win: Window & typeof globalThis, type: string, x: number): void {
	const event = new win.MouseEvent(type, { clientX: x, clientY: 10, bubbles: true });
	Object.defineProperty(event, "pointerId", { value: 1 });
	win.dispatchEvent(event);
}

afterEach(() => {
	document.body.replaceChildren();
	vi.restoreAllMocks();
});

describe("TimelineModal", () => {
	it("adds and removes an event on a bare period, keeping undo snapshots local", async () => {
		const { modal, root, save } = mount();
		const card = root.querySelector<HTMLElement>("[data-period]")!;
		button(card, "编辑事件").click();
		const form = root.querySelector<HTMLFormElement>(".pg-timeline-add-event")!;
		form.querySelector("input")!.value = "New event";
		form.dispatchEvent(new Event("submit", { cancelable: true }));
		expect(root.querySelector("[data-period]")?.textContent).toContain("New event");
		button(root, "删除事件").click();
		expect(root.querySelector("[data-period]")?.textContent).toContain("仅时间点");
		button(root, "撤销").click();
		button(root, "保存").click();
		await vi.waitFor(() => expect(save).toHaveBeenCalledWith(SOURCE.replace("1900\n", "1900 : New event\n")));
		modal.onClose();
	});

	it("commits a date inline and keeps the original indentation", async () => {
		const { modal, root, save } = mount();
		button(root.querySelector<HTMLElement>("[data-period]")!, "时间点").click();
		const input = root.querySelector<HTMLInputElement>('.pg-timeline-canvas input[aria-label="时间点"]')!;
		input.value = "1901";
		input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
		button(root, "保存").click();
		await vi.waitFor(() => expect(save).toHaveBeenCalledWith(SOURCE.replace("      1900\n", "      1901\n")));
		modal.onClose();
	});

	it("edits a continuation, rejects commas, and saves only the edited line", async () => {
		const { modal, root, save, render } = mount();
		expect(root.querySelector<HTMLElement>(".pg-timeline-drawer")?.hidden).toBe(true);
		expect(root.querySelector(".is-continuation")?.textContent).toContain("More detail");
		expect(render).toHaveBeenCalledWith(SOURCE, expect.objectContaining({ idPrefix: "pg-timeline" }));
		const card = root.querySelectorAll<HTMLElement>("[data-period]")[1]!;
		button(card, "编辑事件").click();
		const input = Array.from(root.querySelectorAll<HTMLInputElement>(".pg-timeline-drawer input")).find((field) => field.value === "More detail")!;
		input.value = "Invalid, event";
		input.dispatchEvent(new Event("change"));
		expect(root.querySelector('[role="alert"]')?.textContent).toContain("英文逗号");
		expect(input.value).toBe("More detail");
		input.value = "Edited continuation";
		input.dispatchEvent(new Event("change"));
		button(root, "保存").click();
		await vi.waitFor(() => expect(save).toHaveBeenCalledWith(SOURCE.replace("More detail", "Edited continuation")));
		modal.onClose();
	});

	it("applies direction, supports undo and redo, and consumes Esc one layer at a time", () => {
		const { modal, root } = mount();
		const close = vi.spyOn(modal, "close").mockImplementation(() => {});
		const escape = () => modal.onEscapeKey(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
		const card = root.querySelector<HTMLElement>("[data-period]")!;
		button(card, "编辑事件").click();
		const drawer = root.querySelector<HTMLElement>(".pg-timeline-drawer")!;
		const direction = drawer.querySelector("select")!;
		direction.value = "TD";
		direction.dispatchEvent(new Event("change"));
		expect(root.querySelector(".pg-timeline-canvas")?.classList.contains("is-td")).toBe(true);
		button(root, "撤销").click();
		expect(root.querySelector(".pg-timeline-canvas")?.classList.contains("is-td")).toBe(false);
		button(root, "重做").click();
		button(root.querySelector<HTMLElement>("[data-period]")!, "编辑事件").click();
		const field = drawer.querySelector("input")!;
		field.focus();
		escape();
		expect(document.activeElement).not.toBe(field);
		expect(drawer.hidden).toBe(false);
		escape();
		expect(drawer.hidden).toBe(true);
		escape();
		expect(root.querySelector(".is-selected")).toBeNull();
		expect(close).not.toHaveBeenCalled();
		escape();
		expect(close).toHaveBeenCalledOnce();
		modal.onClose();
	});
});

describe("timelineCanvas", () => {
	it("sorts with keyboard, moves across groups, and cancels and disposes pointer listeners", () => {
		const host = document.body.createDiv();
		const win = host.ownerDocument.defaultView!;
		const model = parseTimeline(SOURCE);
		const edit = vi.fn((change: (doc: TimelineDoc) => void) => {
			change(model);
			canvas.refresh();
			return true;
		});
		const canvas = mountTimelineCanvas(host, { model: () => model, edit, select: vi.fn(), details: vi.fn() });
		const grip = () => host.querySelector<HTMLButtonElement>("[data-period] .pg-timeline-grip")!;
		grip().dispatchEvent(new win.KeyboardEvent("keydown", { key: "ArrowRight" }));
		expect(model.sections[0]!.periods.map((period) => period.date)).toEqual(["1910", "1900"]);
		grip().dispatchEvent(new win.KeyboardEvent("keydown", { key: "ArrowDown", shiftKey: true }));
		expect(model.sections[1]!.periods.map((period) => period.date)).toEqual(["1920", "1910"]);
		expect(serializeTimeline(model)).toContain("      1910 : First, Second\n             : More detail");

		const target = host.querySelectorAll<HTMLElement>("[data-section]")[2]!;
		Object.defineProperty(host.ownerDocument, "elementFromPoint", { configurable: true, value: () => target });
		const start = () => {
			const down = new win.MouseEvent("pointerdown", { clientX: 5, clientY: 10, button: 0 });
			Object.defineProperty(down, "pointerId", { value: 1 });
			grip().dispatchEvent(down);
			pointer(win, "pointermove", 20);
		};
		try {
			start();
			expect(target.classList.contains("is-drop-target")).toBe(true);
			expect(canvas.cancelDrag()).toBe(true);
			pointer(win, "pointerup", 20);
			expect(edit).toHaveBeenCalledTimes(2);
			start();
			pointer(win, "pointerup", 20);
			expect(model.sections[1]!.periods.map((period) => period.date)).toEqual(["1920", "1910", "1900"]);
			start();
			canvas.destroy();
			pointer(win, "pointerup", 20);
			expect(edit).toHaveBeenCalledTimes(3);
		} finally {
			Reflect.deleteProperty(host.ownerDocument, "elementFromPoint");
			canvas.destroy();
		}
	});
});
