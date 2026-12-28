// @vitest-environment jsdom
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { parse } from "pele";
import { GanttModal } from "../src/ganttModal";
import { serializeGantt, type GanttDoc } from "../src/ganttModel";
import { installDomHelpers } from "./domHelpers";

beforeAll(installDomHelpers);
afterEach(() => {
	document.body.replaceChildren();
	vi.useRealTimers();
});

const source = "gantt\n    dateFormat YYYY-MM-DD\n    section Plan\n    A : a, 2026-01-01, 3d\n    B : b, after a, 2d";

function mount(write = async (_source: string) => ({ ok: true as const }), text = source) {
	const root = document.body.createDiv();
	const modal = new GanttModal({
		app: {} as never, source: text, onSave: write,
		pele: { parse, render: () => ({ svg: '<svg class="pele"></svg>' }) },
	});
	Object.assign(modal, { modalEl: root, titleEl: root.createDiv(), contentEl: root.createDiv() });
	modal.onOpen();
	return { root, modal };
}

function button(root: HTMLElement, name: string): HTMLButtonElement {
	return Array.from(root.querySelectorAll("button")).find((item) => item.getAttribute("aria-label") === name || item.textContent === name)!;
}

function field(root: HTMLElement, label: string): HTMLInputElement | HTMLTextAreaElement {
	const row = Array.from(root.querySelectorAll("label")).find((item) => item.querySelector("span")?.textContent === label);
	return row!.querySelector("input, textarea")!;
}

function pointer(target: EventTarget, type: string, x: number): void {
	const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x });
	Object.defineProperty(event, "pointerId", { value: 1 });
	target.dispatchEvent(event);
}

it("previews motion without writing, cancels on Escape, and commits one undo step on release", () => {
	const write = vi.fn(async () => ({ ok: true as const }));
	const { root, modal } = mount(write);
	const first = () => button(root, "平移 · A");
	const undo = button(root, "撤销");
	pointer(first(), "pointerdown", 10);
	pointer(window, "pointermove", 110);
	expect(root.querySelector(".is-candidate")).not.toBeNull();
	expect(undo.disabled).toBe(true);
	modal.onEscapeKey(new KeyboardEvent("keydown", { key: "Escape" }));
	pointer(window, "pointerup", 110);
	expect(undo.disabled).toBe(true);
	pointer(first(), "pointerdown", 10);
	pointer(window, "pointermove", 110);
	pointer(window, "pointerup", 110);
	expect(undo.disabled).toBe(false);
	expect(button(root, "平移 · B").getAttribute("aria-disabled")).toBe("true");
	undo.click();
	expect(undo.disabled).toBe(true);
	expect(button(root, "重做").disabled).toBe(false);
	expect(write).not.toHaveBeenCalled();
	modal.onClose();
});

it("blocks a cyclic dependency selected in the drawer", () => {
	const { root, modal } = mount();
	button(root, "A").click();
	const choice = root.querySelector<HTMLInputElement>('.pg-gantt-dependency-list input[value="b"]')!;
	expect(choice.parentElement?.textContent).toContain("B · b");
	choice.checked = true;
	button(root, "应用依赖").click();
	expect(root.querySelector('[role="alert"]')?.textContent).toContain("形成环");
	expect(button(root, "撤销").disabled).toBe(true);
	modal.onClose();
});

it("opens a compact task editor from a double-click and writes checked dependencies", () => {
	const { root, modal } = mount();
	const bar = root.querySelector<HTMLElement>('[data-bar="task1"], .pg-gantt-bar')!;
	bar.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
	const editor = root.querySelector<HTMLFormElement>(".pg-anchored-editor")!;
	expect(editor).not.toBeNull();
	const name = editor.querySelector<HTMLInputElement>("input")!;
	name.value = "Kickoff";
	const dependency = editor.querySelector<HTMLInputElement>('input[type="checkbox"][value="b"]');
	expect(dependency).not.toBeNull();
	editor.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
	expect(editor.isConnected).toBe(false);
	modal.onClose();
});

it("opens the compact task editor from the task name and restores focus to either anchor on Escape", () => {
	const { root, modal } = mount();
	const name = button(root, "A");
	name.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
	const editor = root.querySelector<HTMLFormElement>(".pg-anchored-editor")!;
	expect(editor).not.toBeNull();
	const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
	editor.dispatchEvent(escape);
	expect(escape.defaultPrevented).toBe(true);
	expect(document.activeElement).toBe(name);

	const bar = root.querySelector<HTMLElement>(".pg-gantt-bar")!;
	expect(bar.getAttribute("tabindex")).toBe("0");
	bar.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
	root.querySelector<HTMLFormElement>(".pg-anchored-editor")!.dispatchEvent(
		new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
	);
	expect(document.activeElement).toBe(bar);
	modal.onClose();
});

it("shows the absolute start date immediately when all dependencies are unchecked", () => {
	const { root, modal } = mount();
	button(root, "B").click();
	const start = field(root, "开始时间");
	const dependency = root.querySelector<HTMLInputElement>('.pg-gantt-dependency-list input[value="a"]')!;
	dependency.checked = false;
	dependency.dispatchEvent(new Event("change", { bubbles: true }));
	expect(start.getAttribute("placeholder")).toBe("2026-01-01");
	expect(root.querySelector("[role=alert]")?.textContent).toContain("2026-01-01");
	modal.onClose();
});

it("shows the fallback date immediately when quick-edit dependencies are all unchecked", () => {
	const { root, modal } = mount();
	const bar = button(root, "平移 · B").closest<HTMLElement>(".pg-gantt-row")?.querySelector<HTMLElement>(".pg-gantt-bar")!;
	bar.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
	const editor = root.querySelector<HTMLFormElement>(".pg-anchored-editor")!;
	const start = editor.querySelectorAll<HTMLInputElement>("input")[1]!;
	const dependency = editor.querySelector<HTMLInputElement>('input[type="checkbox"][value="a"]')!;
	expect(dependency.checked).toBe(true);
	dependency.checked = false;
	dependency.dispatchEvent(new Event("change", { bubbles: true }));
	expect(start.value).toBe("");
	expect(start.placeholder).toBe("2026-01-01");
	modal.onClose();
});

it("commits a valid quick editor draft before Ctrl+S writes", async () => {
	vi.useFakeTimers();
	const write = vi.fn().mockResolvedValue({ ok: true as const });
	const { root, modal } = mount(write);
	const bar = root.querySelector<HTMLElement>(".pg-gantt-bar")!;
	bar.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
	const editor = root.querySelector<HTMLFormElement>(".pg-anchored-editor")!;
	const name = editor.querySelector<HTMLInputElement>("input")!;
	name.value = "Kickoff saved";
	name.dispatchEvent(new KeyboardEvent("keydown", {
		key: "s", ctrlKey: true, bubbles: true, cancelable: true,
	}));
	vi.runAllTimers();
	await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(1));
	expect(write.mock.calls[0]![0]).toContain("Kickoff saved : a,");
	expect(root.querySelector(".pg-anchored-editor")).toBeNull();
	modal.onClose();
});

it("keeps an invalid quick editor open and blocks Ctrl+S", async () => {
	vi.useFakeTimers();
	const write = vi.fn().mockResolvedValue({ ok: true as const });
	const { root, modal } = mount(write);
	button(root, "A").dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
	const editor = root.querySelector<HTMLFormElement>(".pg-anchored-editor")!;
	editor.querySelector<HTMLInputElement>("input")!.value = "  ";
	editor.dispatchEvent(new KeyboardEvent("keydown", {
		key: "s", ctrlKey: true, bubbles: true, cancelable: true,
	}));
	vi.runAllTimers();
	await vi.waitFor(() => expect(editor.querySelector("[role=alert]")?.textContent).toContain("任务名不能为空"));
	expect(editor.isConnected).toBe(true);
	expect(write).not.toHaveBeenCalled();
	modal.onClose();
});

it("adds a task from the compact toolbar and cancels without leaving a drawer form", () => {
	const { root, modal } = mount();
	button(root, "新建任务").click();
	const editor = root.querySelector<HTMLFormElement>(".pg-anchored-editor")!;
	expect(editor).not.toBeNull();
	const inputs = editor.querySelectorAll<HTMLInputElement>("input");
	inputs[0]!.value = "Review";
	inputs[1]!.value = "2026-01-03";
	inputs[2]!.value = "2d";
	inputs[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
	expect(root.textContent).toContain("Review");
	expect(root.querySelector(".pg-gantt-new-task")).toBeNull();
	modal.onClose();
});

it("clears selection and collapses the drawer on Gantt whitespace", () => {
	const { root, modal } = mount();
	button(root, "A").click();
	const canvas = root.querySelector<HTMLElement>(".pg-gantt-canvas")!;
	Object.defineProperties(canvas, { clientWidth: { value: 300 }, clientHeight: { value: 220 } });
	vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, right: 300, bottom: 220, width: 300, height: 220, x: 0, y: 0, toJSON: () => ({}) });
	canvas.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 280, clientY: 200 }));
	expect(root.querySelector("[data-gantt-task].is-selected")).toBeNull();
	expect(root.querySelector<HTMLElement>(".pg-gantt-drawer")?.hidden).toBe(true);
	modal.onClose();
});

it("keeps edits local until an explicit save and writes the latest draft", async () => {
	const write = vi.fn().mockResolvedValue({ ok: true as const });
	const { root, modal } = mount(write);
	const changeEnd = (value: string): void => {
		button(root, "A").click();
		const end = Array.from(root.querySelectorAll<HTMLInputElement>("aside input")).find((input) => /^\d+d$/.test(input.value))!;
		end.value = value;
		end.dispatchEvent(new Event("blur"));
	};
	changeEnd("4d");
	expect(write).not.toHaveBeenCalled();
	changeEnd("6d");
	button(root, "保存").click();
	await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(1));
	expect(write.mock.calls).toEqual([[source.replace("3d", "6d")]]);
	modal.onClose();
});

it("commits the focused duration before Ctrl+S saves", async () => {
	vi.useFakeTimers();
	const write = vi.fn().mockResolvedValue({ ok: true as const });
	const { root, modal } = mount(write);
	button(root, "A").click();
	const duration = field(root, "时长");
	duration.focus();
	duration.value = "8d";
	duration.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true, bubbles: true, cancelable: true }));
	vi.runAllTimers();
	await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(1));
	expect(write.mock.calls[0]![0]).toContain("A : a, 2026-01-01, 8d");
	modal.onClose();
});

it("disables timestamp bar drag but still commits an end edit", async () => {
	const stamp = [
		"gantt", "    title Git Issues - days since last update", "    dateFormat X",
		"    axisFormat %s", "    section Issue19062", "    71   : 0, 71",
	].join("\n");
	const write = vi.fn(async (_source: string) => ({ ok: true as const }));
	const { root, modal } = mount(write, stamp);
	const shift = button(root, "平移 · 71");
	expect(shift.getAttribute("aria-disabled")).toBe("true");
	pointer(shift, "pointerdown", 10);
	pointer(window, "pointermove", 110);
	pointer(window, "pointerup", 110);
	expect(button(root, "撤销").disabled).toBe(true);

	button(root, "71").click();
	const end = field(root, "结束时间");
	end.value = "72";
	end.dispatchEvent(new Event("blur"));
	expect(button(root, "撤销").disabled).toBe(false);
	button(root, "保存").click();
	await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(1));
	expect(write.mock.calls[0]![0]).toContain("71   : 0, 72");
	modal.onClose();
});

it("disables calendar bar drag but allows title, name, and duration edits", async () => {
	const calendar = [
		"gantt", "    title Calendar", "    dateFormat YYYY-MM-DD", "    excludes weekends",
		"    section Plan", "        A : a, 2026-01-01, 3d",
	].join("\n");
	const write = vi.fn(async (_source: string) => ({ ok: true as const }));
	const { root, modal } = mount(write, calendar);
	expect(button(root, "平移 · A").getAttribute("aria-disabled")).toBe("true");
	expect(button(root, "调整工期 · A").getAttribute("aria-disabled")).toBe("true");

	button(root, "A").click();
	const title = field(root, "图表标题");
	expect(title.closest(".pg-title-slot")).not.toBeNull();
	expect(root.querySelector(".pg-gantt-drawer")?.textContent).not.toContain("图表标题");
	title.value = "Holiday plan";
	title.dispatchEvent(new Event("blur"));
	const name = field(root, "任务");
	name.value = "Kickoff";
	name.dispatchEvent(new Event("blur"));
	const end = field(root, "时长");
	end.value = "4d";
	end.dispatchEvent(new Event("blur"));
	expect(button(root, "撤销").disabled).toBe(false);

	button(root, "保存").click();
	await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(1));
	const written = write.mock.calls[0]![0];
	expect(written).toContain("title Holiday plan");
	expect(written).toContain("Kickoff : a, 2026-01-01, 4d");
	modal.onClose();
});

it("clears selected dependencies to an absolute date and keeps accessibility fields folded", () => {
	const { root, modal } = mount();
	button(root, "B").click();
	const advanced = root.querySelector<HTMLDetailsElement>(".pg-gantt-drawer > details details")!;
	expect(advanced.open).toBe(false);
	expect(advanced.querySelector("summary")?.textContent).toBe("高级 / 无障碍");
	const dependency = root.querySelector<HTMLInputElement>('.pg-gantt-dependency-list input[value="a"]')!;
	expect(dependency.checked).toBe(true);
	dependency.checked = false;
	button(root, "应用依赖").click();
	expect(serializeGantt((modal as unknown as { model: GanttDoc }).model)).toContain("B : b, 2026-01-01, 2d");
	expect(root.querySelector("[data-gantt-task].is-selected")).not.toBeNull();
	modal.onClose();
});

it("cancels a Gantt field edit with Escape and commits invalid input feedback on blur", () => {
	const { root, modal } = mount();
	const close = vi.spyOn(modal, "close").mockImplementation(() => {});
	button(root, "A").click();
	const name = field(root, "任务");
	name.value = "Uncommitted";
	name.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
	expect(name.value).toBe("A");
	expect(serializeGantt((modal as unknown as { model: GanttDoc }).model)).toContain("A : a,");
	expect(root.querySelector<HTMLElement>(".pg-gantt-drawer")?.hidden).toBe(false);
	expect(close).not.toHaveBeenCalled();

	const end = field(root, "时长");
	end.value = "invalid";
	end.dispatchEvent(new Event("blur"));
	expect(end.value).toBe("3d");
	expect(root.querySelector('[role="alert"]')?.textContent).not.toBe("");
	modal.onClose();
});
