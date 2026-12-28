// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { JourneyModal, type JourneyOptions } from "../src/journeyModal";
import { installDomHelpers } from "./domHelpers";

beforeAll(() => installDomHelpers());

it("moves the Journey title out of the form and saves it through the existing draft", async () => {
	const { modal, content, onSave } = mount();
	const input = content.querySelector<HTMLInputElement>(".pg-title-slot input")!;
	expect(input.value).toBe("清晨通勤");
	expect(Array.from(content.querySelectorAll(".pg-builder-form input")).some((field) => (field as HTMLInputElement).value === input.value)).toBe(false);
	input.value = "晚间通勤";
	input.dispatchEvent(new Event("input", { bubbles: true }));
	input.dispatchEvent(new Event("change", { bubbles: true }));
	content.querySelector<HTMLButtonElement>("button.mod-cta")!.click();
	await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith(SOURCE.replace("清晨通勤", "晚间通勤")));
	modal.onClose();
});

const SOURCE = [
	"journey",
	"    title 清晨通勤",
	"    accTitle: 通勤流程",
	"    section 出门",
	"      起床: 3: 我",
	"      洗漱: 4",
	"    section 路上",
	"      等车: 2: 我, 同伴",
	"      换乘: 1",
].join(String.fromCharCode(10));

interface Mounted {
	modal: JourneyModal;
	root: HTMLElement;
	content: HTMLElement;
	title: HTMLElement;
	render: ReturnType<typeof vi.fn>;
	onSave: ReturnType<typeof vi.fn>;
}

function mount(source: string = SOURCE, extra: Partial<JourneyOptions> = {}): Mounted {
	const root = document.createElement("div");
	const content = document.createElement("div");
	const title = document.createElement("div");
	root.append(title, content);
	document.body.append(root);
	const render = vi.fn(() => ({ svg: '<svg class="pele"></svg>' }));
	const onSave = vi.fn(async () => ({ ok: true as const }));
	const modal = new JourneyModal({
		app: {} as never,
		source,
		pele: { render },
		onSave,
		...extra,
	});
	const anyModal = modal as unknown as Record<string, unknown>;
	anyModal.modalEl = root;
	anyModal.contentEl = content;
	anyModal.titleEl = title;
	anyModal.scope = { register: vi.fn() };
	modal.onOpen();
	return { modal, root, content, title, render, onSave };
}

function tasks(content: HTMLElement): HTMLElement[] {
	return Array.from(content.querySelectorAll<HTMLElement>(".pg-journey-task"));
}

function taskInput(content: HTMLElement, index: number, cls: string): HTMLInputElement | HTMLSelectElement {
	return tasks(content)[index]!.querySelector<HTMLInputElement | HTMLSelectElement>(`.pg-journey-${cls}`)!;
}

function change(input: HTMLInputElement | HTMLSelectElement, value: string): void {
	input.value = value;
	input.dispatchEvent(new Event("input", { bubbles: true }));
	input.dispatchEvent(new Event("change", { bubbles: true }));
}

beforeEach(() => document.body.replaceChildren());

describe("JourneyModal", () => {
	it("回显标题、分段和任务，并渲染当前源码", () => {
		const { content, render } = mount();
		const advanced = content.querySelector<HTMLDetailsElement>(".pg-accessibility-options")!;
		expect(advanced.open).toBe(false);
		expect(advanced.querySelector("input")?.value).toBe("通勤流程");
		expect(advanced.querySelector("textarea")).not.toBeNull();
		expect((content.querySelector(".pg-journey-accdescr") as HTMLTextAreaElement).value).toBe("");
		expect(content.querySelectorAll(".pg-journey-section")).toHaveLength(3);
		expect(tasks(content)).toHaveLength(4);
		expect(taskInput(content, 0, "task-name").value).toBe("起床");
		expect(taskInput(content, 0, "score").value).toBe("3");
		expect(taskInput(content, 0, "actors").value).toBe("我");
		expect(render).toHaveBeenCalledWith(SOURCE, { idPrefix: "pg-journey" });
	});

	it("saves accessibility fields from the collapsed section without rewriting task lines", async () => {
		const { modal, content, onSave } = mount();
		const advanced = content.querySelector<HTMLDetailsElement>(".pg-accessibility-options")!;
		advanced.open = true;
		change(advanced.querySelector("input")!, "早间通勤说明");
		content.querySelector<HTMLButtonElement>("button.mod-cta")!.click();
		await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith(SOURCE.replace("通勤流程", "早间通勤说明")));
		modal.onClose();
	});

	it("改名、评分和参与者后保存，只把任务行写回", async () => {
		const { modal, content, onSave } = mount();
		change(taskInput(content, 0, "task-name"), "起床洗漱");
		change(taskInput(content, 0, "score"), "5");
		change(taskInput(content, 0, "actors"), "我, 同伴");
		const ok = await (modal as unknown as { save(): Promise<boolean> }).save();
		expect(ok).toBe(true);
		expect(onSave).toHaveBeenCalledTimes(1);
		const next = onSave.mock.calls[0][0] as string;
		expect(next).toContain("      起床洗漱: 5: 我, 同伴");
		expect(next).toContain("      洗漱: 4");
		expect(next).toContain("      等车: 2: 我, 同伴");
	});

	it("添加分段和未分段任务后保存，未分段任务留在首个分段之前", async () => {
		const { modal, content, onSave } = mount();
		const addSection = Array.from(content.querySelectorAll<HTMLButtonElement>("button")).find((button) => button.textContent === "添加分段")!;
		addSection.click();
		const addUnfiled = content.querySelector<HTMLButtonElement>("button.pg-journey-add-unfiled")!;
		addUnfiled.click();
		expect(content.querySelectorAll(".pg-journey-section")).toHaveLength(4);
		expect(tasks(content)).toHaveLength(5);
		await (modal as unknown as { save(): Promise<boolean> }).save();
		const next = onSave.mock.calls[0][0] as string;
		expect(next).toContain("    section 新分段");
		expect(next).toContain("    新任务: 3");
		expect(next.indexOf("    新任务: 3")).toBeLessThan(next.indexOf("    section 出门"));
	});

	it("不支持的名称让保存禁用，点击也不写回", async () => {
		const { modal, content, onSave } = mount();
		change(taskInput(content, 0, "task-name"), "起床;洗漱");
		(modal as unknown as { renderPreviewNow(): void }).renderPreviewNow();
		const save = content.querySelector<HTMLButtonElement>("button.mod-cta")!;
		expect(save.disabled).toBe(true);
		const ok = await (modal as unknown as { save(): Promise<boolean> }).save();
		expect(ok).toBe(false);
		expect(onSave).not.toHaveBeenCalled();
	});

	it("撤销恢复原任务，重做回到修改后的任务", () => {
		const { content } = mount();
		change(taskInput(content, 0, "task-name"), "新的起床");
		const undo = (): HTMLButtonElement =>
			content.querySelector<HTMLButtonElement>('.pg-builder-canvas-actions button[aria-label="撤销"]')!;
		const redo = (): HTMLButtonElement =>
			content.querySelector<HTMLButtonElement>('.pg-builder-canvas-actions button[aria-label="重做"]')!;
		expect(undo().disabled).toBe(false);
		undo().click();
		expect(taskInput(content, 0, "task-name").value).toBe("起床");
		expect(redo().disabled).toBe(false);
		redo().click();
		expect(taskInput(content, 0, "task-name").value).toBe("新的起床");
	});

	it("没有修改时保存不调用写回，也不改源码", async () => {
		const { modal, onSave } = mount();
		const ok = await (modal as unknown as { save(): Promise<boolean> }).save();
		expect(ok).toBe(true);
		expect(onSave).not.toHaveBeenCalled();
	});

	it("默认收起字段与任务抽屉，开合不写源码、不标脏、不进历史", () => {
		const { content } = mount();
		const drawer = content.querySelector<HTMLElement>(".pg-builder-form-drawer")!;
		const toggle = content.querySelector<HTMLButtonElement>(".pg-builder-drawer-toggle")!;
		const body = content.querySelector<HTMLElement>(".pg-journey-body")!;
		expect(drawer.hidden).toBe(true);
		expect(body.classList.contains("is-form-open")).toBe(false);
		expect(toggle.getAttribute("aria-expanded")).toBe("false");
		expect(toggle.textContent).toBe("编辑字段");
		toggle.click();
		expect(drawer.hidden).toBe(false);
		expect(body.classList.contains("is-form-open")).toBe(true);
		expect(toggle.getAttribute("aria-expanded")).toBe("true");
		expect(toggle.textContent).toBe("收起字段");
		const undo = content.querySelector<HTMLButtonElement>('.pg-builder-canvas-actions button[aria-label="撤销"]')!;
		expect(undo.disabled).toBe(true);
		toggle.click();
		expect(drawer.hidden).toBe(true);
		expect(toggle.getAttribute("aria-expanded")).toBe("false");
	});

	it("Enter on a canvas card opens the drawer and focuses that task name", () => {
		const { content } = mount();
		const first = content.querySelector<HTMLButtonElement>("button.pg-journey-card")!;
		first.focus();
		first.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
		const drawer = content.querySelector<HTMLElement>(".pg-builder-form-drawer")!;
		expect(drawer.hidden).toBe(false);
		expect(document.activeElement?.classList.contains("pg-journey-task-name")).toBe(true);
	});

	it("deleting the first section moves its tasks to unfiled and keeps them before the next section", async () => {
		const { modal, content, onSave } = mount();
		const remove = content.querySelector<HTMLButtonElement>('button[aria-label="删除分段"]')!;
		remove.click();
		expect(content.querySelectorAll(".pg-journey-section")).toHaveLength(2);
		expect(tasks(content)).toHaveLength(4);
		await (modal as unknown as { save(): Promise<boolean> }).save();
		const next = onSave.mock.calls[0][0] as string;
		expect(next).toContain("    起床: 3");
		expect(next).toContain("    洗漱: 4");
		expect(next.indexOf("    起床: 3")).toBeLessThan(next.indexOf("    section 路上"));
	});

	it("dragging a card into another section rebuilds the drawer and saves the new order", async () => {
		const { modal, content, onSave } = mount();
		const canvas = content.querySelector(".pg-journey-canvas");
		const card = content.querySelector<HTMLButtonElement>("button.pg-journey-card")!;
		const plots = Array.from(content.querySelectorAll<HTMLElement>(".pg-journey-lane-plot"));
		plots.forEach((plot, index) => {
			Object.defineProperty(plot, "getBoundingClientRect", {
				value: () => ({ left: index * 220, top: 0, width: 200, height: 200, right: index * 220 + 200, bottom: 200, x: index * 220, y: 0, toJSON() {} }),
			});
		});
		card.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 10, clientY: 10 }));
		window.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 500, clientY: 100 }));
		window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: 500, clientY: 100 }));
		await (modal as unknown as { save(): Promise<boolean> }).save();
		const next = onSave.mock.calls[0][0] as string;
		expect(next).toContain("    起床: 3");
		expect(next.indexOf("    起床: 3")).toBeGreaterThan(next.indexOf("    section 路上"));
		expect(content.querySelector(".pg-journey-canvas")).toBe(canvas);
	});

	it("installs the shared bottom-right resizer and reports the new ratio", () => {
		const onResize = vi.fn();
		const { root } = mount(SOURCE, { onResize });
		const handle = root.querySelector<HTMLElement>(".pg-resizer");
		expect(handle).not.toBeNull();
		Object.defineProperty(root, "getBoundingClientRect", {
			configurable: true,
			value: () => ({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600, x: 0, y: 0, toJSON() {} }),
		});
		handle!.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 600, clientY: 500 }));
		window.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 700, clientY: 600 }));
		window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
		expect(onResize).toHaveBeenCalledTimes(1);
		expect(onResize.mock.calls[0]![0]).toBeCloseTo(800 / window.innerWidth, 4);
		expect(onResize.mock.calls[0]![1]).toBeCloseTo(600 / window.innerHeight, 4);
	});
});
