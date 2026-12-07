// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { KanbanModal } from "../src/kanbanModal";
import { capabilityFor } from "../src/editCapability";
import { specForKind } from "../src/formSpec";
import { installDomHelpers } from "./domHelpers";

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
}

function mount(source = SOURCE): Mounted {
	const root = document.createElement("div");
	const title = document.createElement("div");
	const content = document.createElement("div");
	root.append(title, content);
	document.body.append(root);
	const render = vi.fn(() => ({ svg: '<svg class="pele"></svg>' }));
	const onSave = vi.fn(async () => ({ ok: true as const }));
	const modal = new KanbanModal({ app: {} as never, source, pele: { render }, onSave });
	const modalInternals = modal as unknown as Record<string, unknown>;
	modalInternals.modalEl = root;
	modalInternals.contentEl = content;
	modalInternals.titleEl = title;
	modalInternals.scope = { register: vi.fn() };
	modal.onOpen();
	return { modal, root, content, render, onSave };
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
	it("opens as a semantic editor and keeps the detail drawer collapsed", () => {
		const { content, render } = mount();
		expect(capabilityFor(SOURCE).editor).toBe("kanban");
		expect(specForKind("kanban")).toBeNull();
		expect(content.querySelectorAll(".pg-kanban-column")).toHaveLength(2);
		expect(content.querySelectorAll(".pg-kanban-card")).toHaveLength(2);
		expect(content.querySelector<HTMLElement>(".pg-kanban-drawer")?.hidden).toBe(true);
		expect(render).toHaveBeenCalledWith(SOURCE, { idPrefix: "pg-kanban" });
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
