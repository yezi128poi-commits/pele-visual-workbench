// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from "vitest";
import { MindmapModal } from "../src/mindmapModal";
import { installDomHelpers } from "./domHelpers";

beforeAll(() => installDomHelpers());

describe("MindmapModal history controls", () => {
	it("enables undo immediately after a text edit is committed by blur", () => {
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
			expect(undo.disabled).toBe(true);
			input.focus();
			input.value = "Draft revised";
			input.dispatchEvent(new Event("input", { bubbles: true }));
			input.blur();
			expect(undo.disabled).toBe(false);
		} finally {
			modal.onClose();
			root.remove();
		}
	});
});
