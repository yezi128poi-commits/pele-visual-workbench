// @vitest-environment jsdom
import { beforeAll, expect, it, vi } from "vitest";
import { BuilderModal } from "../src/builderModal";
import { QUADRANT_SPEC, XYCHART_SPEC } from "../src/formSpec";
import { MindmapModal } from "../src/mindmapModal";
import { installDomHelpers } from "./domHelpers";

beforeAll(installDomHelpers);

it.each([
	[QUADRANT_SPEC, "quadrantChart\n    title Before\n    A: [0.3, 0.5]"],
	[XYCHART_SPEC, 'xychart\n    title "Before"\n    bar [1, 2]'],
] as const)("uses a single top title control for $id", async (spec, source) => {
	const onSave = vi.fn(async (_source: string) => ({ ok: true as const }));
	const modal = new BuilderModal({ app: {} as never, spec, source, pele: { render: () => ({ svg: "<svg/>" }) }, onSave });
	const root = mount(modal);
	try {
		const inputs = root.querySelectorAll<HTMLInputElement>(".pg-title-slot input");
		expect(inputs).toHaveLength(1);
		expect(inputs[0].value).toBe("Before");
		expect(root.querySelector(".pg-builder-form")?.textContent).not.toContain("图表标题");
		inputs[0].value = "After";
		inputs[0].dispatchEvent(new Event("input", { bubbles: true }));
		root.querySelector<HTMLButtonElement>("button.mod-cta")!.click();
		await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith(source.replace("Before", "After")));
	} finally {
		modal.onClose();
		root.remove();
	}
});

function mount(modal: BuilderModal | MindmapModal): HTMLElement {
	const root = document.createElement("div");
	const titleEl = document.createElement("div");
	const contentEl = document.createElement("div");
	root.append(titleEl, contentEl);
	document.body.append(root);
	Object.assign(modal, { modalEl: root, titleEl, contentEl, scope: { register: vi.fn() } });
	modal.onOpen();
	return root;
}

it("keeps long XYChart series names and numeric lists editable in the chart form", async () => {
	const source = 'xychart\n    x-axis [A, B]\n    bar "Quarterly revenue projection" [123456.789, 234567.891]';
	const render = vi.fn(() => ({ svg: '<svg class="pele"></svg>' }));
	const onSave = vi.fn(async (_source: string) => ({ ok: true as const }));
	const modal = new BuilderModal({ app: {} as never, spec: XYCHART_SPEC, source, pele: { render }, onSave });
	const root = mount(modal);
	try {
		const name = root.querySelector<HTMLInputElement>(".pg-xychart input[data-col=name]")!;
		const values = root.querySelector<HTMLInputElement>(".pg-xychart input[data-col=values]")!;
		expect(name.value).toBe("Quarterly revenue projection");
		expect(values.value).toBe("123456.789, 234567.891");
		expect(values.getAttribute("aria-label")).toBe("数值（逗号分隔）");
		expect(root.querySelector("svg.pele")).not.toBeNull();
		values.value = "123456.789, 345678.912";
		values.dispatchEvent(new Event("input", { bubbles: true }));
		root.querySelector<HTMLButtonElement>("button.mod-cta")!.click();
		await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith(source.replace("234567.891", "345678.912")));
	} finally {
		modal.onClose();
		root.remove();
	}
});

it("keeps Mindmap help collapsed by default and leaves the outline editable", async () => {
	const source = "mindmap\n  root((Roadmap))\n    Draft";
	const onSave = vi.fn(async (_source: string) => ({ ok: true as const }));
	const modal = new MindmapModal({
		app: {} as never,
		source,
		pele: { render: () => ({ svg: '<svg class="pele"></svg>' }) },
		onSave,
	});
	const root = mount(modal);
	try {
		const help = root.querySelector<HTMLDetailsElement>(".pg-mm-help")!;
		const summary = help.querySelector("summary")!;
		expect(help.open).toBe(false);
		expect(root.querySelector("svg.pele")).not.toBeNull();
		summary.click();
		expect(help.open).toBe(true);
		expect(help.textContent).toContain("Alt+↑/↓");
		summary.click();
		expect(help.open).toBe(false);
		const label = Array.from(root.querySelectorAll<HTMLInputElement>(".pg-mm-input")).find((input) => input.value === "Draft")!;
		label.focus();
		label.value = "Revised draft";
		label.dispatchEvent(new Event("input", { bubbles: true }));
		label.blur();
		root.querySelector<HTMLButtonElement>("button.mod-cta")!.click();
		await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith(source.replace("Draft", "Revised draft")));
	} finally {
		modal.onClose();
		root.remove();
	}
});
