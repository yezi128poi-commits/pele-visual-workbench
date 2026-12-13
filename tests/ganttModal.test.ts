// @vitest-environment jsdom
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { parse } from "pele";
import { GanttModal } from "../src/ganttModal";
import { installDomHelpers } from "./domHelpers";

beforeAll(installDomHelpers);
afterEach(() => {
	document.body.replaceChildren();
	vi.useRealTimers();
});

const source = "gantt\n    dateFormat YYYY-MM-DD\n    section Plan\n    A : a, 2026-01-01, 3d\n    B : b, after a, 2d";

function mount(realtime = false, write = async (_source: string) => ({ ok: true as const }), text = source) {
	const root = document.body.createDiv();
	const modal = new GanttModal({
		app: {} as never, source: text, realtime, onSave: write,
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
	const { root, modal } = mount(false, write);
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
	const choice = root.querySelector<HTMLSelectElement>("select[multiple]")!;
	expect(choice.options[0]!.textContent).toBe("B · b");
	choice.options[0]!.selected = true;
	button(root, "应用依赖").click();
	expect(root.querySelector('[role="alert"]')?.textContent).toContain("形成环");
	expect(button(root, "撤销").disabled).toBe(true);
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

it("waits for the active write and writes the latest draft before closing", async () => {
	vi.useFakeTimers();
	let complete!: (value: { ok: true }) => void;
	const first = new Promise<{ ok: true }>((resolve) => { complete = resolve; });
	const write = vi.fn().mockReturnValueOnce(first).mockResolvedValue({ ok: true });
	const { root, modal } = mount(true, write);
	const changeEnd = (value: string): void => {
		button(root, "A").click();
		const end = Array.from(root.querySelectorAll<HTMLInputElement>("aside input")).find((input) => /^\d+d$/.test(input.value))!;
		end.value = value;
		end.dispatchEvent(new Event("change"));
	};
	changeEnd("4d");
	await vi.advanceTimersByTimeAsync(300);
	expect(write.mock.calls).toEqual([[source.replace("3d", "4d")]]);
	changeEnd("5d");
	button(root, "关闭").click();
	changeEnd("6d");
	expect(write).toHaveBeenCalledTimes(1);
	complete({ ok: true });
	await vi.advanceTimersByTimeAsync(0);
	expect(write.mock.calls).toEqual([[source.replace("3d", "4d")], [source.replace("3d", "6d")]]);
	modal.onClose();
});

it("disables timestamp bar drag but still commits an end edit", async () => {
	const stamp = [
		"gantt", "    title Git Issues - days since last update", "    dateFormat X",
		"    axisFormat %s", "    section Issue19062", "    71   : 0, 71",
	].join("\n");
	const write = vi.fn(async (_source: string) => ({ ok: true as const }));
	const { root, modal } = mount(false, write, stamp);
	const shift = button(root, "平移 · 71");
	expect(shift.getAttribute("aria-disabled")).toBe("true");
	pointer(shift, "pointerdown", 10);
	pointer(window, "pointermove", 110);
	pointer(window, "pointerup", 110);
	expect(button(root, "撤销").disabled).toBe(true);

	button(root, "71").click();
	const end = field(root, "时长 / 结束");
	end.value = "72";
	end.dispatchEvent(new Event("change"));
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
	const { root, modal } = mount(false, write, calendar);
	expect(button(root, "平移 · A").getAttribute("aria-disabled")).toBe("true");
	expect(button(root, "调整工期 · A").getAttribute("aria-disabled")).toBe("true");

	button(root, "A").click();
	const title = field(root, "图表标题");
	title.value = "Holiday plan";
	title.dispatchEvent(new Event("change"));
	const name = field(root, "任务");
	name.value = "Kickoff";
	name.dispatchEvent(new Event("change"));
	const end = field(root, "时长 / 结束");
	end.value = "4d";
	end.dispatchEvent(new Event("change"));
	expect(button(root, "撤销").disabled).toBe(false);

	button(root, "保存").click();
	await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(1));
	const written = write.mock.calls[0]![0];
	expect(written).toContain("title Holiday plan");
	expect(written).toContain("Kickoff : a, 2026-01-01, 4d");
	modal.onClose();
});
