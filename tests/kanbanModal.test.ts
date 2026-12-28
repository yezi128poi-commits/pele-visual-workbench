// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { parse } from "pele";
import { KanbanModal } from "../src/kanbanModal";
import { capabilityFor } from "../src/editCapability";
import { specForKind } from "../src/formSpec";
import { installDomHelpers } from "./domHelpers";
import { getLang, setLang } from "../src/i18n";
import { readFileSync } from "node:fs";

beforeAll(() => installDomHelpers());

const LF = String.fromCharCode(10);
const SOURCE = [
	"kanban",
	"  Todo",
	"    %% attached to first duplicate",
	"    id3[First task]@{ ticket: T-1, assigned: 'Ada Lovelace', priority: High }",
	"  Done",
	"    id3[Second task]",
].join(LF);

interface Mounted {
	modal: KanbanModal;
	root: HTMLElement;
	content: HTMLElement;
	render: ReturnType<typeof vi.fn>;
	onSave: ReturnType<typeof vi.fn>;
	register: ReturnType<typeof vi.fn>;
}

function mount(source = SOURCE, validate?: (source: string) => void): Mounted {
	const root = document.createElement("div");
	const title = document.createElement("div");
	const content = document.createElement("div");
	root.append(title, content);
	document.body.append(root);
	const render = vi.fn((draft: string) => {
		validate?.(draft);
		return { svg: '<svg class="pele"></svg>' };
	});
	const onSave = vi.fn(async () => ({ ok: true as const }));
	const register = vi.fn();
	const modal = new KanbanModal({ app: {} as never, source, pele: { render }, onSave });
	const modalInternals = modal as unknown as Record<string, unknown>;
	modalInternals.modalEl = root;
	modalInternals.contentEl = content;
	modalInternals.titleEl = title;
	modalInternals.scope = { register };
	modal.onOpen();
	return { modal, root, content, render, onSave, register };
}

function pressEscape(modal: KanbanModal, target: HTMLElement): void {
	const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
	Object.defineProperty(event, "target", { value: target });
	modal.onEscapeKey(event);
}

function pointerEvent(type: string, clientX: number, clientY: number): PointerEvent {
	const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX, clientY });
	Object.defineProperty(event, "pointerId", { value: 1 });
	return event as PointerEvent;
}

beforeEach(() => document.body.replaceChildren());

describe("KanbanModal", () => {
	it("localizes Kanban metadata labels and uses a tiled board layout", () => {
		const previous = getLang();
		setLang("en");
		const { modal, content } = mount();
		try {
			content.querySelector<HTMLElement>(".pg-kanban-card")!.click();
			content.querySelector<HTMLButtonElement>(".pg-builder-drawer-toggle")!.click();
			expect(content.querySelector("#pg-kanban-ticket")?.previousElementSibling?.textContent).toBe("Ticket");
			expect(content.querySelector("#pg-kanban-assigned")?.previousElementSibling?.textContent).toBe("Assigned");
			expect(content.querySelector("#pg-kanban-priority")?.previousElementSibling?.textContent).toBe("Priority");
			expect(content.querySelector<HTMLButtonElement>('button[aria-label="New column"]')).not.toBeNull();
			const css = readFileSync("src/styles/kanban.css", "utf8");
			expect(css).toContain("display: grid;");
			expect(css).toContain("grid-template-columns: repeat(auto-fit");
		} finally {
			modal.onClose();
			setLang(previous);
		}
	});

	it("saves a new card after editing Ticket, Assigned and Priority", async () => {
		const source = "kanban\n  Todo\n    [Keep]";
		const { modal, content, onSave } = mount(source, (draft) => { parse(draft); });
		try {
			content.querySelector<HTMLButtonElement>(".pg-kanban-add-card")!.click();
			for (const [key, value] of [["ticket", "QA"], ["assigned", "Jane Doe"], ["priority", "Very High"]]) {
				const input = content.querySelector<HTMLInputElement>("#pg-kanban-" + key)!;
				input.value = value;
				input.dispatchEvent(new Event("change", { bubbles: true }));
			}
			const expected = source + "\n    [新建卡片]@{ ticket: QA, assigned: 'Jane Doe', priority: 'Very High' }";
			const save = content.querySelector<HTMLButtonElement>("button.mod-cta")!;
			expect(save.disabled).toBe(false);
			save.click();
			await vi.waitFor(() => expect(onSave.mock.calls).toEqual([[expected]]));
			expect(() => parse(expected)).not.toThrow();
			expect(content.querySelector(".pg-kanban-card.is-selected")?.textContent).toContain("新建卡片");
		} finally {
			modal.onClose();
		}
	});

	it("keeps the latest accepted draft and preview when a subsequent metadata edit fails", async () => {
		const { modal, content, onSave } = mount(SOURCE, (draft) => {
			if (draft.includes("ticket: Reject")) throw new Error("Rejected metadata");
		});
		try {
			content.querySelector<HTMLElement>(".pg-kanban-card")!.click();
			content.querySelector<HTMLButtonElement>(".pg-builder-drawer-toggle")!.click();
			const ticket = content.querySelector<HTMLInputElement>("#pg-kanban-ticket")!;
			ticket.value = "Accepted";
			ticket.dispatchEvent(new Event("change"));
			const preview = content.querySelector("svg.pele");
			ticket.value = "Reject";
			ticket.dispatchEvent(new Event("change"));
			expect(ticket.value).toBe("Accepted");
			expect(content.querySelector("svg.pele")).toBe(preview);
			const save = content.querySelector<HTMLButtonElement>("button.mod-cta")!;
			expect(save.disabled).toBe(false);
			save.click();
			await vi.waitFor(() => expect(onSave.mock.calls).toEqual([[SOURCE.replace("ticket: T-1", "ticket: Accepted")]]));
		} finally {
			modal.onClose();
		}
	});

	it("opens as a semantic editor and keeps the detail drawer collapsed", () => {
		const { content, render } = mount();
		expect(capabilityFor(SOURCE).editor).toBe("kanban");
		expect(specForKind("kanban")).toBeNull();
		expect(content.querySelectorAll(".pg-kanban-column")).toHaveLength(2);
		expect(content.querySelectorAll(".pg-kanban-card")).toHaveLength(2);
		expect(content.querySelector<HTMLElement>(".pg-kanban-drawer")?.hidden).toBe(true);
		expect(content.querySelector<HTMLButtonElement>(".pg-kanban-board-host")?.parentElement?.classList.contains("pg-kanban-canvas-wrap")).toBe(true);
		expect(content.querySelector(".pg-kanban-board-host > .pg-kanban-board")).not.toBeNull();
		expect(content.querySelector<HTMLButtonElement>(".pg-builder-drawer-toggle")?.textContent).toBe("编辑详情");
		expect(render).toHaveBeenCalledWith(SOURCE, { idPrefix: "pg-kanban" });
	});

	it("clears selection and collapses the drawer on board whitespace", () => {
		const { modal, content } = mount();
		const card = content.querySelector<HTMLElement>(".pg-kanban-card")!;
		card.click();
		content.querySelector<HTMLButtonElement>(".pg-builder-drawer-toggle")!.click();
		const board = content.querySelector<HTMLElement>(".pg-kanban-board-host")!;
		Object.defineProperties(board, { clientWidth: { value: 300 }, clientHeight: { value: 220 } });
		vi.spyOn(board, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, right: 300, bottom: 220, width: 300, height: 220, x: 0, y: 0, toJSON: () => ({}) });
		board.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 280, clientY: 200 }));
		expect(content.querySelector(".pg-kanban-card.is-selected")).toBeNull();
		expect(content.querySelector<HTMLElement>(".pg-kanban-drawer")?.hidden).toBe(true);
		modal.onClose();
	});

	it("releases each Kanban resize listener when build redraws and on close", () => {
		const add = vi.spyOn(window, "addEventListener");
		const remove = vi.spyOn(window, "removeEventListener");
		const { modal, content } = mount();
		content.querySelector<HTMLButtonElement>(".pg-kanban-add-card")!.click();
		content.querySelector<HTMLButtonElement>('button[aria-label="撤销"]')!.click();
		const resizeListeners = add.mock.calls.filter(([type]) => type === "resize").map(([, listener]) => listener);
		const removedListeners = remove.mock.calls.filter(([type]) => type === "resize").map(([, listener]) => listener);
		expect(resizeListeners.length).toBeGreaterThanOrEqual(2);
		expect(removedListeners).toContain(resizeListeners[0]);
		modal.onClose();
		const allRemoved = remove.mock.calls.filter(([type]) => type === "resize").map(([, listener]) => listener);
		expect(allRemoved).toContain(resizeListeners.at(-1));
	});

	it("creates, edits, and deletes cards and columns with one history step each", () => {
		const { modal, content } = mount();
		content.querySelector<HTMLButtonElement>(".pg-kanban-add-card")!.click();
		expect(content.querySelectorAll(".pg-kanban-card")).toHaveLength(3);
		const titleInput = content.querySelector<HTMLInputElement>('[aria-label="卡片标题"]')!;
		titleInput.value = "Reviewed task";
		titleInput.dispatchEvent(new Event("change", { bubbles: true }));
		expect((modal as unknown as { snapshot(): string }).snapshot()).toContain("[Reviewed task]");
		Array.from(content.querySelectorAll<HTMLButtonElement>(".pg-kanban-details button"))
			.find((button) => button.textContent === "删除卡片")!.click();
		expect(content.querySelectorAll(".pg-kanban-card")).toHaveLength(2);
		content.querySelector<HTMLButtonElement>('button[aria-label="向左浏览看板"]')!.click();
		const viewport = content.querySelector<HTMLElement>(".pg-kanban-board-host")!;
		viewport.scrollLeft = 480;
		content.querySelector<HTMLButtonElement>('button[aria-label="撤销"]')!.click();
		expect(content.querySelector<HTMLElement>(".pg-kanban-board-host")?.scrollLeft).toBe(480);
		content.querySelector<HTMLButtonElement>('.pg-builder-canvas-actions button[aria-label="新建列"]')!.click();
		expect(content.querySelectorAll(".pg-kanban-column")).toHaveLength(3);
	});

	it("preserves viewport scrollLeft on canvas refresh and cancels a drag before later Esc layers", () => {
		const { modal, content } = mount();
		const viewport = content.querySelector<HTMLElement>(".pg-kanban-board-host")!;
		viewport.scrollLeft = 360;
		content.querySelector<HTMLElement>(".pg-kanban-card")!.click();
		expect(viewport.scrollLeft).toBe(360);
		const card = content.querySelector<HTMLElement>(".pg-kanban-card")!;
		card.dispatchEvent(pointerEvent("pointerdown", 10, 10));
		document.dispatchEvent(pointerEvent("pointermove", 30, 10));
		expect(document.querySelector(".pg-kanban-drag-ghost")).not.toBeNull();
		const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
		modal.onEscapeKey(event);
		expect(event.defaultPrevented).toBe(true);
		expect(content.querySelector(".pg-kanban-drag-ghost")).toBeNull();
		expect(content.querySelector<HTMLElement>(".pg-kanban-drawer")?.hidden).toBe(true);
	});

	it("renames cards and columns by double-clicking their titles", () => {
		const { modal, content } = mount();
		content.querySelector<HTMLElement>(".pg-kanban-card-title")!.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
		let input = content.querySelector<HTMLInputElement>(".pg-kanban-title-input")!;
		input.value = "Renamed task";
		input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
		expect(content.querySelector(".pg-kanban-card-title")?.textContent).toBe("Renamed task");

		content.querySelector<HTMLElement>(".pg-kanban-column-title")!.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
		input = content.querySelector<HTMLInputElement>(".pg-kanban-title-input")!;
		input.value = "Renamed column";
		input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
		expect(content.querySelector(".pg-kanban-column-title")?.textContent).toBe("Renamed column");
		expect((modal as unknown as { snapshot(): string }).snapshot()).toContain("Renamed column");
	});

	it("deletes the selected card with Delete while leaving the column intact", () => {
		const { modal, content, register } = mount();
		content.querySelector<HTMLElement>(".pg-kanban-card")!.click();
		const deleteBinding = register.mock.calls.find((call) => call[1] === "Delete");
		expect(deleteBinding).toBeDefined();
		const handler = deleteBinding?.[2] as (() => boolean) | undefined;
		expect(handler?.()).toBe(false);
		expect(content.querySelectorAll(".pg-kanban-card")).toHaveLength(1);
		expect(content.querySelectorAll(".pg-kanban-column")).toHaveLength(2);
	});

	it("edits one metadata value, preserves duplicate source IDs, and undoes in one step", async () => {
		const { modal, content, onSave } = mount();
		const cards = content.querySelectorAll<HTMLElement>(".pg-kanban-card");
		cards[0]!.click();
		content.querySelector<HTMLButtonElement>(".pg-builder-drawer-toggle")!.click();
		const priority = content.querySelector<HTMLInputElement>("#pg-kanban-priority")!;
		priority.value = "Very High";
		priority.dispatchEvent(new Event("change", { bubbles: true }));
		expect((modal as unknown as { snapshot(): string }).snapshot()).toBe(SOURCE.replace("priority: High", "priority: 'Very High'"));
		expect(content.querySelector(".pg-kanban-card.is-selected .pg-kanban-badge.is-priority")?.textContent).toBe("Very High");
		expect(content.querySelector<HTMLButtonElement>('.pg-builder-canvas-actions button[aria-label="撤销"]')!.disabled).toBe(false);
		content.querySelector<HTMLButtonElement>('.pg-builder-canvas-actions button[aria-label="撤销"]')!.click();
		content.querySelector<HTMLButtonElement>('.pg-builder-canvas-actions button[aria-label="重做"]')!.click();
		const ok = await (modal as unknown as { save(): Promise<boolean> }).save();
		expect(ok).toBe(true);
		expect(onSave.mock.calls[0]?.[0]).toBe(SOURCE.replace("priority: High", "priority: 'Very High'"));
	});

	it("moves cards by keyboard, preserves attached comments, and supports undo/redo", async () => {
		const { modal, content, onSave } = mount();
		const card = content.querySelector<HTMLElement>(".pg-kanban-card")!;
		card.focus();
		card.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
		expect((modal as unknown as { snapshot(): string }).snapshot()).not.toBe(SOURCE);
		const undo = content.querySelector<HTMLButtonElement>('.pg-builder-canvas-actions button[aria-label="撤销"]')!;
		expect(undo.disabled).toBe(false);
		undo.click();
		content.querySelector<HTMLButtonElement>('.pg-builder-canvas-actions button[aria-label="重做"]')!.click();
		const ok = await (modal as unknown as { save(): Promise<boolean> }).save();
		expect(ok).toBe(true);
		const saved = onSave.mock.calls[0]?.[0] as string;
		expect(saved).toContain("  Todo" + LF + "  Done" + LF + "    id3[Second task]" + LF + "    %% attached to first duplicate" + LF + "    id3[First task]");
		expect(saved.match(/id3\[/g)).toHaveLength(2);
	});

	it("moves cards between columns with pointer gestures and moves whole columns", () => {
		const { content } = mount();
		const card = content.querySelector<HTMLElement>(".pg-kanban-card")!;
		let target = content.querySelectorAll<HTMLElement>(".pg-kanban-cards")[1]!;
		card.dispatchEvent(pointerEvent("pointerdown", 10, 10));
		target.dispatchEvent(pointerEvent("pointermove", 30, 10));
		target.dispatchEvent(pointerEvent("pointerup", 30, 10));
		expect(content.querySelectorAll(".pg-kanban-cards")[0]?.querySelectorAll(".pg-kanban-card")).toHaveLength(0);
		expect(content.querySelectorAll(".pg-kanban-cards")[1]?.querySelectorAll(".pg-kanban-card")).toHaveLength(2);

		const headers = content.querySelectorAll<HTMLElement>(".pg-kanban-column-head");
		const secondColumn = headers[1]!.closest<HTMLElement>(".pg-kanban-column")!;
		headers[0]!.dispatchEvent(pointerEvent("pointerdown", 10, 10));
		secondColumn.dispatchEvent(pointerEvent("pointermove", 30, 10));
		secondColumn.dispatchEvent(pointerEvent("pointerup", 30, 10));
		expect(Array.from(content.querySelectorAll(".pg-kanban-column-title"), (title) => title.textContent)).toEqual(["Done", "Todo"]);
	});

	it("consumes Esc through input blur, drawer close, then selection clear", () => {
		const { modal, content } = mount();
		content.querySelector<HTMLElement>(".pg-kanban-card")!.click();
		content.querySelector<HTMLButtonElement>(".pg-builder-drawer-toggle")!.click();
		const input = content.querySelector<HTMLInputElement>("#pg-kanban-ticket")!;
		input.focus();
		pressEscape(modal, input);
		expect(content.querySelector<HTMLElement>(".pg-kanban-drawer")!.hidden).toBe(false);
		pressEscape(modal, input);
		expect(content.querySelector<HTMLElement>(".pg-kanban-drawer")!.hidden).toBe(true);
		expect(content.querySelector(".pg-kanban-card.is-selected")).not.toBeNull();
		pressEscape(modal, content);
		expect(content.querySelector(".pg-kanban-card.is-selected")).toBeNull();
	});
});
