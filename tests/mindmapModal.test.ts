// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from "vitest";
import { MindmapModal } from "../src/mindmapModal";
import { installDomHelpers } from "./domHelpers";

beforeAll(() => installDomHelpers());

describe("MindmapModal history controls", () => {
	it("commits text on blur, restores both history steps and resets on revert", () => {
		const root = document.createElement("div");
		const titleEl = document.createElement("div");
		const contentEl = document.createElement("div");
		root.append(titleEl, contentEl);
		document.body.append(root);
		const modal = new MindmapModal({
			app: {} as never,
			source: "mindmap\n  root((Roadmap))\n    Draft",
			pele: { render: () => ({ svg: '<svg class="pele"></svg>' }) },
			onSave: vi.fn(),
		});
		Object.assign(modal, { modalEl: root, titleEl, contentEl, scope: { register: vi.fn() } });
		modal.onOpen();
		try {
			const input = Array.from(root.querySelectorAll<HTMLInputElement>(".pg-mm-input")).find((item) => item.value === "Draft")!;
			const undo = root.querySelector<HTMLButtonElement>('button[aria-label="撤销"]')!;
			const redo = root.querySelector<HTMLButtonElement>('button[aria-label="重做"]')!;
			const labels = () => Array.from(root.querySelectorAll<HTMLInputElement>(".pg-mm-input"), (item) => item.value);
			expect(undo.disabled).toBe(true);
			input.focus();
			input.value = "Draft revised";
			input.dispatchEvent(new Event("input", { bubbles: true }));
			input.blur();
			expect(undo.disabled).toBe(false);
			undo.click();
			expect(labels()).toEqual(["Roadmap", "Draft"]);
			expect(undo.disabled).toBe(true);
			expect(redo.disabled).toBe(false);
			redo.click();
			expect(labels()).toEqual(["Roadmap", "Draft revised"]);
			expect(redo.disabled).toBe(true);

			Array.from(root.querySelectorAll<HTMLButtonElement>(".pg-footer button"))
				.find((item) => item.textContent === "还原")!.click();
			expect(labels()).toEqual(["Roadmap", "Draft"]);
			expect(root.querySelector<HTMLButtonElement>('button[aria-label="撤销"]')?.disabled).toBe(true);
			expect(root.querySelector<HTMLButtonElement>('button[aria-label="重做"]')?.disabled).toBe(true);
		} finally {
			modal.onClose();
			root.remove();
		}
	});
});
