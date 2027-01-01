// @vitest-environment jsdom
import { parse as peleParse, render as peleRender } from "pele";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Pele } from "../src/pele";
import { WardleyModal } from "../src/wardleyModal";
import { installDomHelpers } from "./domHelpers";

beforeAll(() => installDomHelpers());

const LF = String.fromCharCode(10);
const SOURCE = [
	"wardley-beta",
	"    title 支付系统",
	"    anchor \"用户需求\" [0.95, 0.40]",
	"    component \"自研模块\" [0.60, 0.50]",
	"    \"用户需求\" +'主流程'> \"自研模块\"",
	"    evolve \"自研模块\" 0.70",
].join(LF);

interface Mounted {
	modal: WardleyModal;
	root: HTMLElement;
	content: HTMLElement;
	render: ReturnType<typeof vi.fn>;
	onSave: ReturnType<typeof vi.fn>;
}

function mount(source: string = SOURCE, pele?: Pele): Mounted {
	const root = document.createElement("div");
	const content = document.createElement("div");
	const title = document.createElement("div");
	root.append(title, content);
	document.body.append(root);
	const render = vi.fn(pele?.render ?? (() => ({ svg: '<svg class="pele"></svg>' })));
	const onSave = vi.fn(async () => ({ ok: true as const }));
	const modal = new WardleyModal({
		app: {} as never,
		source,
		pele: { render, parse: pele?.parse ?? vi.fn() },
		onSave,
	});
	const anyModal = modal as unknown as Record<string, unknown>;
	anyModal.modalEl = root;
	anyModal.contentEl = content;
	anyModal.titleEl = title;
	anyModal.scope = { register: vi.fn() };
	modal.onOpen();
	return { modal, root, content, render, onSave };
}

function change(input: HTMLInputElement | HTMLSelectElement, value: string): void {
	input.value = value;
	input.dispatchEvent(new Event("input", { bubbles: true }));
	input.dispatchEvent(new Event("change", { bubbles: true }));
}

beforeEach(() => document.body.replaceChildren());

describe("WardleyModal", () => {
	it("edits the Wardley title in the top slot with one undo step", () => {
		const { modal, content } = mount();
		const input = content.querySelector<HTMLInputElement>(".pg-title-slot input")!;
		expect(input.value).toBe("支付系统");
		expect(content.querySelectorAll(".pg-title-slot")).toHaveLength(1);
		change(input, "供应系统");
		content.querySelector<HTMLButtonElement>('button[aria-label="撤销"]')!.click();
		expect(input.value).toBe("支付系统");
		content.querySelector<HTMLButtonElement>('button[aria-label="重做"]')!.click();
		expect(input.value).toBe("供应系统");
		modal.onClose();
	});
	it("回显节点、连线、演进并渲染当前源码", () => {
		const { content, render } = mount();
		const advanced = content.querySelector<HTMLDetailsElement>(".pg-accessibility-options")!;
		expect(advanced.open).toBe(false);
		expect(advanced.querySelectorAll("input, textarea")).toHaveLength(2);
		expect(content.querySelectorAll(".pg-wardley-node-name-input")).toHaveLength(2);
		expect(content.querySelectorAll(".pg-wardley-link-row")).toHaveLength(1);
		expect(content.querySelectorAll(".pg-wardley-evolve-row")).toHaveLength(1);
		expect((content.querySelector(".pg-wardley-node-name-input") as HTMLInputElement).value).toBe("用户需求");
		expect((content.querySelector(".pg-wardley-link-label-input") as HTMLInputElement).value).toBe("主流程");
		expect(render).toHaveBeenCalledWith(SOURCE, { idPrefix: "pg-wardley" });
	});

	it("改名同步连线端点并一次撤销恢复", async () => {
		const { modal, content, onSave } = mount();
		change(content.querySelectorAll<HTMLInputElement>(".pg-wardley-node-name-input")[0]!, "用户需求2");
		const nextInput = content.querySelectorAll<HTMLInputElement>(".pg-wardley-node-name-input")[0]!;
		expect(nextInput.value).toBe("用户需求2");

		const undo = (): HTMLButtonElement =>
			content.querySelector<HTMLButtonElement>('.pg-builder-canvas-actions button[aria-label="撤销"]')!;
		expect(undo().disabled).toBe(false);
		undo().click();
		expect((content.querySelectorAll<HTMLInputElement>(".pg-wardley-node-name-input")[0]!).value).toBe("用户需求");

		change(content.querySelectorAll<HTMLInputElement>(".pg-wardley-node-name-input")[0]!, "用户需求2");
		const ok = await (modal as unknown as { save(): Promise<boolean> }).save();
		expect(ok).toBe(true);
		const next = onSave.mock.calls[0][0] as string;
		expect(next).toContain('anchor "用户需求2" [0.95, 0.40]');
		expect(next).toContain('"用户需求2" +\'主流程\'> "自研模块"');
		expect(next).toContain('evolve "自研模块" 0.70');
	});

	it("keeps decimal coordinate and evolution edits available in the field drawer", async () => {
		const { modal, content, onSave } = mount();
		content.querySelector<HTMLButtonElement>(".pg-builder-drawer-toggle")!.click();
		const coordinate = content.querySelector<HTMLInputElement>(".pg-wardley-coords input")!;
		const evolution = content.querySelector<HTMLInputElement>(".pg-wardley-evolve-target")!;
		expect(coordinate.value).toBe("95");
		expect(evolution.value).toBe("70");
		change(coordinate, "95.1234");
		change(evolution, "70.1234");
		content.querySelector<HTMLButtonElement>("button.mod-cta")!.click();
		await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith(
			SOURCE.replace("[0.95, 0.40]", "[0.9512, 0.40]").replace("0.70", "0.7012"),
		));
		modal.onClose();
	});

	it("拒绝重名并把输入恢复为原名", async () => {
		const { modal, content, onSave } = mount();
		const inputs = content.querySelectorAll<HTMLInputElement>(".pg-wardley-node-name-input");
		change(inputs[1]!, "用户需求");
		expect(inputs[1]!.value).toBe("自研模块");
		const ok = await (modal as unknown as { save(): Promise<boolean> }).save();
		expect(ok).toBe(true);
		expect(onSave).not.toHaveBeenCalled();
	});

	it("默认收起字段与图抽屉，开合不改源码、不标脏、不进历史", async () => {
		const { modal, content, onSave } = mount();
		const drawer = content.querySelector<HTMLElement>(".pg-builder-form-drawer")!;
		const toggle = content.querySelector<HTMLButtonElement>(".pg-builder-drawer-toggle")!;
		const undo = content.querySelector<HTMLButtonElement>('.pg-builder-canvas-actions button[aria-label="撤销"]')!;
		expect(drawer.hidden).toBe(true);
		expect(toggle.getAttribute("aria-expanded")).toBe("false");
		expect(toggle.textContent).toBe("编辑字段");

		toggle.click();
		expect(drawer.hidden).toBe(false);
		expect(toggle.getAttribute("aria-expanded")).toBe("true");
		expect(toggle.textContent).toBe("收起字段");
		expect(undo.disabled).toBe(true);

		toggle.click();
		expect(drawer.hidden).toBe(true);
		expect(toggle.getAttribute("aria-expanded")).toBe("false");
		expect(undo.disabled).toBe(true);

		const ok = await (modal as unknown as { save(): Promise<boolean> }).save();
		expect(ok).toBe(true);
		expect(onSave).not.toHaveBeenCalled();
	});

	it("只改标题时只写回标题行，其余行逐字节保留", async () => {
		const { modal, content, onSave } = mount();
		change(content.querySelector<HTMLInputElement>(".pg-title-slot input")!, "支付系统 2");
		const ok = await (modal as unknown as { save(): Promise<boolean> }).save();
		expect(ok).toBe(true);
		const next = (onSave.mock.calls[0][0] as string).split(LF);
		const before = SOURCE.split(LF);
		expect(next[1]).toBe("    title 支付系统 2");
		expect(next.slice(2)).toEqual(before.slice(2));
	});

	it("画布拖拽建线后选中字段行，并以单步撤销且只追加目标连线", async () => {
		const { modal, content, onSave } = mount();
		const draft = (modal as unknown as { draft: { nodes: Array<{ id: string }> } }).draft;
		const canvas = (modal as unknown as { canvasHost(): { createLink(from: string, to: string): string | null } }).canvasHost();
		const linkId = canvas.createLink(draft.nodes[1]!.id, draft.nodes[0]!.id);
		expect(linkId).toBe("new-link-1");
		const row = content.querySelector<HTMLElement>(`.pg-wardley-link-row[data-link-id="${linkId}"]`)!;
		expect(row.classList.contains("is-selected")).toBe(true);
		const drawer = content.querySelector<HTMLElement>(".pg-builder-form-drawer")!;
		expect(drawer.hidden).toBe(true);
		content.querySelector<HTMLButtonElement>(".pg-builder-drawer-toggle")!.click();
		expect(drawer.hidden).toBe(false);
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(document.activeElement?.closest(".pg-wardley-link-row")).toBe(row);
		const undo = content.querySelector<HTMLButtonElement>('.pg-builder-canvas-actions button[aria-label="撤销"]')!;
		expect(undo.disabled).toBe(false);
		undo.click();
		expect(content.querySelectorAll(".pg-wardley-link-row")).toHaveLength(1);
		canvas.createLink(draft.nodes[1]!.id, draft.nodes[0]!.id);
		const ok = await (modal as unknown as { save(): Promise<boolean> }).save();
		expect(ok).toBe(true);
		const saved = onSave.mock.calls[0][0] as string;
		expect(saved).toBe(SOURCE + LF + '    "自研模块" -> "用户需求"');
	});

	it("连线标签含 %% 时预览报错并禁用保存", async () => {
		const { modal, content, onSave } = mount();
		change(content.querySelector<HTMLInputElement>(".pg-wardley-link-label-input")!, "a %% b");
		(modal as unknown as { renderPreviewNow(): void }).renderPreviewNow();
		const save = content.querySelector<HTMLButtonElement>("button.mod-cta")!;
		expect(save.disabled).toBe(true);
		const ok = await (modal as unknown as { save(): Promise<boolean> }).save();
		expect(ok).toBe(false);
		expect(onSave).not.toHaveBeenCalled();
	});

	it("supports 0.01 stage boundaries on dual-label stages and writes valid Pele syntax", async () => {
		const dualSource = [
			"wardley-beta",
			"evolution Genesis / Concept -> Custom / Build -> Product / Buy -> Commodity / Utility",
			"component A [0.50, 0.50]",
		].join(LF);
		const { modal, content, onSave } = mount(dualSource, {
			parse: peleParse,
			render: (source, options) => peleRender(source, {
				...options,
				measurer: { width: (text, size) => text.length * size * 0.6 },
			}),
		});
		const boundaries = content.querySelectorAll<HTMLInputElement>(".pg-wardley-stage-boundary");
		expect(boundaries).toHaveLength(4);
		change(boundaries[0]!, "0.25");
		change(boundaries[1]!, "0.5");
		change(boundaries[2]!, "0.75");
		change(boundaries[3]!, "1");
		const ok = await (modal as unknown as { save(): Promise<boolean> }).save();
		expect(ok).toBe(true);
		const saved = onSave.mock.calls[0]?.[0] as string;
		expect(saved).toContain(
			"evolution Genesis@0.25 / Concept -> Custom@0.5 / Build -> Product@0.75 / Buy -> Commodity@1.0 / Utility",
		);
		expect(() => peleParse(saved)).not.toThrow();
		modal.onClose();
	});

	it("clamps and writes back out-of-range numeric inputs on change", () => {
		const withStageAndNote = [
			"wardley-beta",
			"evolution Genesis@0.3 -> Custom@0.7 -> Product@1.0",
			"component A [0.50, 0.50]",
			"evolve A 0.70",
			'note "memo" [0.20, 0.40]',
		].join(LF);
		const { modal, content } = mount(withStageAndNote);
		const boundary = content.querySelector<HTMLInputElement>(".pg-wardley-stage-boundary")!;
		change(boundary, "1.5");
		expect(boundary.value).toBe("1");
		const coord = content.querySelector<HTMLInputElement>(".pg-wardley-coords input")!;
		change(coord, "150");
		expect(coord.value).toBe("100");
		const evolve = content.querySelector<HTMLInputElement>(".pg-wardley-evolve-target")!;
		change(evolve, "-5");
		expect(evolve.value).toBe("0");
		const noteVis = content.querySelector<HTMLInputElement>(".pg-wardley-note-visibility")!;
		change(noteVis, "120");
		expect(noteVis.value).toBe("100");
		const noteEvo = content.querySelector<HTMLInputElement>(".pg-wardley-note-evolution")!;
		change(noteEvo, "-2");
		expect(noteEvo.value).toBe("0");
		modal.onClose();
	});
});
