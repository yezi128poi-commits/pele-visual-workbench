// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { type TimelineDoc, parseTimeline, serializeTimeline } from "../src/timelineModel";
import { mountTimelineCanvas } from "../src/editor/timelineCanvas";
import type { EditorRuntime } from "../src/editor/runtime";
import { TimelineModal } from "../src/timelineModal";
import { installDomHelpers } from "./domHelpers";

beforeAll(installDomHelpers);

const SOURCE = [
	"timeline LR", "    title History", "    section Before", "      1900",
	"      1910 : First, Second", "             : More detail", "    section After", "      1920 : Third",
].join("\n");

function testRuntime(win: Window): EditorRuntime {
	return { win, onDispose: () => () => {} } as unknown as EditorRuntime;
}

type MountSaveResult = { ok: true } | { ok: false; reason: "failed" | "conflict"; message?: string };
type MountSave = (source: string) => MountSaveResult | Promise<MountSaveResult>;

function mount(source = SOURCE, onSave: MountSave = async () => ({ ok: true })) {
	const root = document.body.createDiv();
	const content = root.createDiv();
	const title = root.createDiv();
	const render = vi.fn(() => ({ svg: '<svg class="pele"></svg>' }));
	const save = vi.fn(onSave);
	const modal = new TimelineModal({ app: {} as never, source, pele: { render }, onSave: save });
	Object.assign(modal, { modalEl: root, contentEl: content, titleEl: title });
	modal.onOpen();
	return { modal, root, render, save, title };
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

	it("commits inline edits on blur and restores the old value after invalid blur", () => {
		const { modal, root } = mount();
		const card = root.querySelector<HTMLElement>("[data-period]")!;
		button(card, "时间点").click();
		let input = root.querySelector<HTMLInputElement>('.pg-timeline-canvas input[aria-label="时间点"]')!;
		input.value = "1901";
		input.blur();
		expect(root.querySelector("[data-period]")?.textContent).toContain("1901");
		expect(button(root, "撤销").disabled).toBe(false);

		const nextCard = root.querySelector<HTMLElement>("[data-period]")!;
		button(nextCard, "时间点").click();
		input = root.querySelector<HTMLInputElement>('.pg-timeline-canvas input[aria-label="时间点"]')!;
		input.value = "   ";
		input.blur();
		expect(root.querySelector('[role="alert"]')?.textContent).toContain("不能为空");
		expect(button(root, "时间点").textContent).toBe("1901");
		modal.onClose();
	});

	it("cancels an inline edit with Escape without closing the drawer or modal", () => {
		const { modal, root } = mount();
		const close = vi.spyOn(modal, "close").mockImplementation(() => {});
		const card = root.querySelector<HTMLElement>("[data-period]")!;
		button(card, "编辑事件").click();
		const drawer = root.querySelector<HTMLElement>(".pg-timeline-drawer")!;
		button(card, "时间点").click();
		const input = root.querySelector<HTMLInputElement>('.pg-timeline-canvas input[aria-label="时间点"]')!;
		input.value = "1901";
		const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
		input.dispatchEvent(escape);
		expect(escape.defaultPrevented).toBe(true);
		expect(button(root, "时间点").textContent).toBe("1900");
		expect(drawer.hidden).toBe(false);
		expect(close).not.toHaveBeenCalled();
		modal.onClose();
	});

	it("clears selection and collapses the drawer on timeline whitespace", () => {
		const { modal, root } = mount();
		const card = root.querySelector<HTMLElement>("[data-period]")!;
		card.click();
		button(card, "编辑事件").click();
		const canvas = root.querySelector<HTMLElement>(".pg-timeline-canvas")!;
		Object.defineProperties(canvas, { clientWidth: { value: 300 }, clientHeight: { value: 220 } });
		vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, right: 300, bottom: 220, width: 300, height: 220, x: 0, y: 0, toJSON: () => ({}) });
		canvas.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 280, clientY: 200 }));
		expect(root.querySelector("[data-period].is-selected")).toBeNull();
		expect(root.querySelector<HTMLElement>(".pg-timeline-drawer")?.hidden).toBe(true);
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
		input.dispatchEvent(new Event("blur"));
		expect(root.querySelector('[role="alert"]')?.textContent).toContain("英文逗号");
		expect(input.value).toBe("More detail");
		input.value = "Edited continuation";
		input.dispatchEvent(new Event("blur"));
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
	it("restores the baseline snapshot, dirty marker, and selection", () => {
		const { modal, root, title } = mount();
		const card = () => root.querySelector<HTMLElement>("[data-period]")!;
		card().click();
		button(card(), "编辑事件").click();
		const drawer = root.querySelector<HTMLElement>(".pg-timeline-drawer")!;
		const titleField = root.querySelector<HTMLInputElement>(".pg-title-slot input")!;
		expect(root.querySelectorAll(".pg-title-slot")).toHaveLength(1);
		expect(drawer.textContent).not.toContain("图表标题");
		titleField.focus();
		titleField.value = "Cancelled";
		const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
		modal.onEscapeKey(escape);
		expect(escape.defaultPrevented).toBe(true);
		expect(titleField.value).toBe("History");
		expect(drawer.hidden).toBe(false);
		titleField.value = "Renamed";
		titleField.dispatchEvent(new Event("blur"));
		expect(title.textContent).toContain("●");
		expect(button(root, "撤销").disabled).toBe(false);
		card().click();
		expect(root.querySelector(".is-selected")).not.toBeNull();
		button(root, "还原").click();
		expect(title.textContent).not.toContain("●");
		expect(root.querySelector(".is-selected")).toBeNull();
		expect(button(root, "撤销").disabled).toBe(true);
		expect(button(root, "重做").disabled).toBe(true);
		expect(titleField.value).toBe("History");
		expect(drawer.querySelector("fieldset")).toBeNull();
		modal.onClose();
	});

	it("keeps the modal and draft after failed and conflicting saves", async () => {
		const failed = vi.fn(async () => ({ ok: false as const, reason: "failed" as const, message: "disk full" }));
		const first = mount(SOURCE, failed);
		const firstCard = first.root.querySelector<HTMLElement>("[data-period]")!;
		firstCard.click();
		button(firstCard, "编辑事件").click();
		const firstForm = first.root.querySelector<HTMLFormElement>(".pg-timeline-add-event")!;
		firstForm.querySelector("input")!.value = "Draft event";
		firstForm.dispatchEvent(new Event("submit", { cancelable: true }));
		expect(first.root.querySelector("[data-period]")?.textContent).toContain("Draft event");
		button(first.root, "保存").click();
		await vi.waitFor(() => expect(failed).toHaveBeenCalledTimes(1));
		expect(first.root.querySelector("[data-period]")?.textContent).toContain("Draft event");
		expect(first.title.textContent).toContain("●");
		expect(button(first.root, "保存").disabled).toBe(false);
		first.modal.onClose();

		const conflict = vi.fn(async () => ({ ok: false as const, reason: "conflict" as const }));
		const second = mount(SOURCE, conflict);
		const secondCard = second.root.querySelector<HTMLElement>("[data-period]")!;
		secondCard.click();
		button(secondCard, "编辑事件").click();
		const secondForm = second.root.querySelector<HTMLFormElement>(".pg-timeline-add-event")!;
		secondForm.querySelector("input")!.value = "Conflict draft";
		secondForm.dispatchEvent(new Event("submit", { cancelable: true }));
		button(second.root, "保存").click();
		await vi.waitFor(() => expect(conflict).toHaveBeenCalledTimes(1));
		expect(second.root.querySelector("[data-period]")?.textContent).toContain("Conflict draft");
		expect(second.title.textContent).toContain("●");
		second.modal.onClose();
	});

	it("rejects colons and commas in one event and keeps the add draft", () => {
		const { modal, root } = mount();
		const card = root.querySelectorAll<HTMLElement>("[data-period]")[1]!;
		card.click();
		button(card, "编辑事件").click();
		const drawer = root.querySelector<HTMLElement>(".pg-timeline-drawer")!;
		const eventInput = Array.from(drawer.querySelectorAll<HTMLInputElement>("input")).find((field) => field.value === "First")!;
		eventInput.value = "12:30";
		eventInput.dispatchEvent(new Event("blur"));
		expect(root.querySelector('[role="alert"]')?.textContent).toContain("英文冒号");
		expect(eventInput.value).toBe("First");
		eventInput.value = "A, B";
		eventInput.dispatchEvent(new Event("blur"));
		expect(root.querySelector('[role="alert"]')?.textContent).toContain("英文逗号");
		expect(eventInput.value).toBe("First");
		const form = root.querySelector<HTMLFormElement>(".pg-timeline-add-event")!;
		const addInput = form.querySelector<HTMLInputElement>("input")!;
		addInput.value = "Blocked: event";
		form.dispatchEvent(new Event("submit", { cancelable: true }));
		expect(root.querySelector('[role="alert"]')?.textContent).toContain("英文冒号");
		expect(addInput.value).toBe("Blocked: event");
		expect(root.querySelector("[data-period]")?.textContent).not.toContain("Blocked: event");
		modal.onClose();
	});

	it("rejects blank inline dates and section names, then restores their buttons", () => {
		const { modal, root } = mount();
		const card = root.querySelector<HTMLElement>("[data-period]")!;
		button(card, "时间点").click();
		const dateInput = root.querySelector<HTMLInputElement>('.pg-timeline-canvas input[aria-label="时间点"]')!;
		dateInput.value = "   ";
		dateInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
		expect(root.querySelector('[role="alert"]')?.textContent).toContain("时间点不能为空。");
		expect(dateInput.isConnected).toBe(false);
		expect(button(root, "时间点").textContent).toBe("1900");

		const group = root.querySelectorAll<HTMLElement>("[data-section]")[1]!;
		button(group, "分组名称").click();
		const nameInput = root.querySelector<HTMLInputElement>('.pg-timeline-canvas input[aria-label="分组名称"]')!;
		nameInput.value = "  ";
		nameInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
		expect(root.querySelector('[role="alert"]')?.textContent).toContain("分组名称不能为空。");
		expect(nameInput.isConnected).toBe(false);
		expect(button(group, "分组名称").textContent).toBe("Before");
		modal.onClose();
	});

	it("keeps undo and redo consistent across rapid consecutive edits", () => {
		const { modal, root } = mount();
		const card = root.querySelector<HTMLElement>("[data-period]")!;
		card.click();
		button(card, "编辑事件").click();
		const form = () => root.querySelector<HTMLFormElement>(".pg-timeline-add-event")!;
		for (let index = 0; index < 8; index += 1) {
			const input = form().querySelector<HTMLInputElement>("input")!;
			input.value = "Rapid " + String(index);
			form().dispatchEvent(new Event("submit", { cancelable: true }));
		}
		const final = root.querySelector("[data-period]")!.textContent;
		for (let index = 0; index < 8; index += 1) button(root, "撤销").click();
		expect(root.querySelector("[data-period]")?.textContent).toContain("仅时间点");
		expect(button(root, "撤销").disabled).toBe(true);
		expect(button(root, "重做").disabled).toBe(false);
		for (let index = 0; index < 8; index += 1) button(root, "重做").click();
		expect(root.querySelector("[data-period]")?.textContent).toBe(final);
		expect(button(root, "重做").disabled).toBe(true);
		expect(button(root, "撤销").disabled).toBe(false);
		modal.onClose();
	});

	it("cancels an active drag on the first Esc layer", () => {
		const { modal, root } = mount();
		const close = vi.spyOn(modal, "close").mockImplementation(() => {});
		const win = root.ownerDocument.defaultView!;
		const target = root.querySelectorAll<HTMLElement>("[data-section]")[2]!;
		Object.defineProperty(root.ownerDocument, "elementFromPoint", { configurable: true, value: () => target });
		try {
			const grip = root.querySelector<HTMLButtonElement>("[data-period] .pg-timeline-grip")!;
			const down = new win.MouseEvent("pointerdown", { clientX: 5, clientY: 10, button: 0, bubbles: true });
			Object.defineProperty(down, "pointerId", { value: 1 });
			grip.dispatchEvent(down);
			pointer(win, "pointermove", 30);
			const canvas = root.querySelector<HTMLElement>(".pg-timeline-canvas")!;
			expect(canvas.classList.contains("is-dragging")).toBe(true);
			expect(target.classList.contains("is-drop-target")).toBe(true);
			modal.onEscapeKey(new win.KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
			expect(canvas.classList.contains("is-dragging")).toBe(false);
			expect(target.classList.contains("is-drop-target")).toBe(false);
			pointer(win, "pointerup", 30);
			expect(close).not.toHaveBeenCalled();
			expect(root.querySelectorAll<HTMLElement>("[data-section]")[2]!.textContent).toContain("1920");
			expect(root.querySelectorAll<HTMLElement>("[data-section]")[2]!.textContent).not.toContain("1900");
		} finally {
			Reflect.deleteProperty(root.ownerDocument, "elementFromPoint");
			modal.onClose();
		}
	});

	it("drops a selected period from the drawer", () => {
		const { modal, root } = mount();
		const card = root.querySelectorAll<HTMLElement>("[data-period]")[1]!;
		card.click();
		button(card, "编辑事件").click();
		const drawer = root.querySelector<HTMLElement>(".pg-timeline-drawer")!;
		expect(drawer.querySelector("legend")?.textContent).toBe("1910");
		button(card, "删除时间点").click();
		expect(root.querySelectorAll("[data-period]").length).toBe(2);
		expect(drawer.querySelector("fieldset")).toBeNull();
		expect(root.querySelector(".is-selected")).toBeNull();
		modal.onClose();
	});

	it("closes the drawer and then the modal with Esc", () => {
		const { modal, root } = mount();
		const close = vi.spyOn(modal, "close").mockImplementation(() => {});
		const card = root.querySelectorAll<HTMLElement>("[data-period]")[1]!;
		card.click();
		button(card, "编辑事件").click();
		const drawer = root.querySelector<HTMLElement>(".pg-timeline-drawer")!;
		expect(drawer.hidden).toBe(false);
		expect(root.querySelector<HTMLDetailsElement>(".pg-timeline-advanced")?.open).toBe(false);
		const escape = () => modal.onEscapeKey(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
		escape();
		expect(drawer.hidden).toBe(true);
		expect(close).not.toHaveBeenCalled();
		escape();
		expect(root.querySelector(".is-selected")).toBeNull();
		expect(close).not.toHaveBeenCalled();
		escape();
		expect(close).toHaveBeenCalledOnce();
		expect(() => modal.onClose()).not.toThrow();
		expect(() => modal.modalEl.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true }))).not.toThrow();
		expect(() => modal.onClose()).not.toThrow();
	});
});

describe("timelineCanvas", () => {
	it("selects a card when the click comes from an element created by another window", () => {
		const host = document.body.createDiv();
		const frame = document.body.createEl("iframe");
		const otherWindow = frame.contentWindow!;
		const model = parseTimeline(SOURCE);
		const select = vi.fn();
		const canvas = mountTimelineCanvas(host, { model: () => model, edit: vi.fn(), select, details: vi.fn(), blank: vi.fn(), runtime: testRuntime(window) });
		try {
			const card = host.querySelector<HTMLElement>("[data-period]")!;
			const target = otherWindow.document.createElement("span");
			card.append(target);
			expect(target).not.toBeInstanceOf(window.Element);
			target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
			expect(select).toHaveBeenCalledWith(model.periods[0]!.uid);
			expect(card.classList.contains("is-selected")).toBe(true);
		} finally {
			canvas.destroy();
			frame.remove();
		}
	});

	it("sorts with keyboard, moves across groups, and cancels and disposes pointer listeners", () => {
		const host = document.body.createDiv();
		const win = host.ownerDocument.defaultView!;
		const model = parseTimeline(SOURCE);
		const edit = vi.fn((change: (doc: TimelineDoc) => void) => {
			change(model);
			canvas.refresh();
			return true;
		});
		const canvas = mountTimelineCanvas(host, { model: () => model, edit, select: vi.fn(), details: vi.fn(), blank: vi.fn(), runtime: testRuntime(window) });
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
