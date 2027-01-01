// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { parse as parsePele, render as renderPele } from "pele";
import { parsePie } from "../src/dataModel";
import { DataEditorModal } from "../src/dataEditors";
import type { Pele } from "../src/pele";
import { installDomHelpers } from "./domHelpers";

beforeAll(() => installDomHelpers());

it("keeps the Pie status slot and preview sizing stable as the total crosses 100", () => {
	const styles = document.createElement("style");
	styles.textContent = readFileSync("src/styles/data-forms.css", "utf8");
	document.head.append(styles);
	const source = 'pie\n  "A" : 60\n  "B" : 40';
	const { modal, content } = mount(source, (draft) => renderPele(draft, {
		measurer: { width: (text, size) => text.length * size * 0.6 },
	}));
	try {
		const note = content.querySelector<HTMLElement>(".pg-pie-note")!;
		const frame = content.querySelector<HTMLElement>(".pg-preview-viewport")!;
		const slider = content.querySelector<HTMLInputElement>(".pg-pie-slider")!;
		const referenceHeight = frame.style.getPropertyValue("--pg-preview-reference-height");
		const svgLayout = () => {
			const svg = frame.querySelector("svg")!;
			return [svg.style.width, svg.style.height, svg.style.translate];
		};
		const initialLayout = svgLayout();
		const actions = content.querySelector(".pg-pie-actions")!;
		expect(note.parentElement).toBe(actions);
		expect(actions.querySelector("button")?.textContent).toBe("添加一行");
		expect(referenceHeight).not.toBe("");
		for (const [value, expectedText] of [["60", ""], ["65", "合计 105，占比按相对量计算。"], ["60", ""]]) {
			slider.value = value;
			slider.dispatchEvent(new Event("input", { bubbles: true }));
			expect(note.textContent).toBe(expectedText);
			expect(note.hidden).toBe(false);
			expect(getComputedStyle(note).blockSize).toBe("30px");
			expect(getComputedStyle(note).visibility).toBe(expectedText ? "visible" : "hidden");
			expect(content.querySelector(".pg-preview-viewport")).toBe(frame);
			expect(frame.style.getPropertyValue("--pg-preview-reference-height")).toBe(referenceHeight);
			expect(svgLayout()).toEqual(initialLayout);
		}
	} finally {
		modal.onClose();
		styles.remove();
	}
});

it("keeps the Pie scale and center anchored when slider input changes the Pele viewBox", () => {
	const source = 'pie showData\n  "A long label in one slice" : 30\n  "Another label" : 70';
	const { modal, content } = mount(source, (draft) => renderPele(draft, {
		measurer: { width: (text, size) => text.length * size * 0.6 },
	}));
	const frame = content.querySelector<HTMLElement>(".pg-preview-viewport")!;
	const body = frame.querySelector<HTMLElement>(".pg-preview-body")!;
	const first = body.querySelector("svg")!;
	const reference = frame.style.getPropertyValue("--pg-preview-reference-height");
	expect(reference).not.toBe("");
	const viewBox = first.getAttribute("viewBox");
	const center = first.querySelector(".pele-slices")?.getAttribute("transform");
	frame.dispatchEvent(new WheelEvent("wheel", { deltaY: -200, cancelable: true }));
	const transform = body.style.transform;
	const input = content.querySelector<HTMLInputElement>(".pg-pie-slider")!;
	input.value = "1";
	input.dispatchEvent(new Event("input", { bubbles: true }));
	const next = body.querySelector("svg")!;
	expect(next.getAttribute("viewBox")).not.toBe(viewBox);
	expect(next.querySelector(".pele-slices")?.getAttribute("transform")).not.toBe(center);
	expect(next.style.translate).not.toBe(first.style.translate);
	expect(body.parentElement).toBe(frame);
	expect(body.style.transform).toBe(transform);
	expect(frame.style.getPropertyValue("--pg-preview-reference-height")).toBe(reference);
	content.querySelector<HTMLButtonElement>(".pg-preview-fit")!.click();
	expect(frame.style.getPropertyValue("--pg-preview-reference-height")).not.toBe(reference);
	modal.onClose();
});

it("edits the Pie title from a single top slot and keeps other source lines intact", async () => {
	const source = SOURCE.replace("pie", "pie title Before");
	const { modal, content, render, onSave } = mount(source);
	const titles = content.querySelectorAll<HTMLInputElement>(".pg-title-slot input");
	expect(titles).toHaveLength(1);
	expect(content.querySelector(".pg-data-head input[type=text]")).toBeNull();
	const input = titles[0];
	expect(input.value).toBe("Before");
	input.value = "After";
	input.dispatchEvent(new Event("input", { bubbles: true }));
	const expected = source.replace("Before", "After");
	expect(render).toHaveBeenLastCalledWith(expected, expect.anything());
	content.querySelector<HTMLButtonElement>("button.mod-cta")!.click();
	await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith(expected));
	modal.onClose();
});

const SOURCE = ["pie", '    "A" : 60', '    "B" : 40'].join(String.fromCharCode(10));

function mount(source = SOURCE, renderDiagram: Pele["render"] = () => ({ svg: '<svg class="pele"><path class="pele-slice" data-id="A" fill="#3366ff"></path></svg>' })): {
	modal: DataEditorModal;
	content: HTMLElement;
	title: HTMLElement;
	render: ReturnType<typeof vi.fn>;
	parse: ReturnType<typeof vi.fn>;
	onSave: ReturnType<typeof vi.fn>;
} {
	const root = document.createElement("div");
	const content = document.createElement("div");
	const title = document.createElement("div");
	root.append(title, content);
	document.body.append(root);
	const render = vi.fn(renderDiagram);
	const parse = vi.fn();
	const onSave = vi.fn(async () => ({ ok: true as const }));
	const modal = new DataEditorModal({
		app: {} as never,
		source,
		pele: { render, parse },
		onSave,
	});
	const anyModal = modal as unknown as Record<string, unknown>;
	anyModal.modalEl = root;
	anyModal.contentEl = content;
	anyModal.titleEl = title;
	anyModal.scope = { register: vi.fn() };
	modal.onOpen();
	return { modal, content, title, render, parse, onSave };
}

function rows(content: HTMLElement): HTMLElement[] {
	return Array.from(content.querySelectorAll<HTMLElement>(".pg-data-row.is-pie:not(.is-head)"));
}

function values(content: HTMLElement): string[] {
	return Array.from(content.querySelectorAll<HTMLInputElement>(".pg-pie-label")).map((input) => input.value);
}

function numbers(content: HTMLElement): string[] {
	return Array.from(content.querySelectorAll<HTMLInputElement>(".pg-pie-number")).map((input) => input.value);
}

function undo(content: HTMLElement): HTMLButtonElement {
	return Array.from(content.querySelectorAll<HTMLButtonElement>(".pg-pie-history")).find((b) => b.textContent === "撤销")!;
}

function redo(content: HTMLElement): HTMLButtonElement {
	return Array.from(content.querySelectorAll<HTMLButtonElement>(".pg-pie-history")).find((b) => b.textContent === "重做")!;
}

beforeEach(() => document.body.replaceChildren());

describe("Pie editor interactions", () => {
	it.each(["parse", "render"] as const)("rejects a failed %s gate before writing the stage draft", async gate => {
		const mounted = mount();
		const { modal, content, parse, render, onSave } = mounted;
		const input = content.querySelector<HTMLInputElement>(".pg-pie-number")!;
		input.value = "42";
		input.dispatchEvent(new Event("input"));
		render.mockClear();
		mounted[gate].mockImplementationOnce(() => { throw new Error("invalid"); });
		const save = () => (modal as unknown as { save(): Promise<boolean> }).save();
		expect(await save()).toBe(false);
		expect(parse).toHaveBeenCalledWith(SOURCE.replace("60", "42"));
		expect(render).toHaveBeenCalledTimes(gate === "parse" ? 0 : 1);
		expect(onSave).not.toHaveBeenCalled();
		expect(content.querySelector(".pg-stage.pg-stale")).toBeTruthy();
		expect(await save()).toBe(true);
		expect(onSave).toHaveBeenCalledWith(SOURCE.replace("60", "42"));
		modal.onClose();
	});

	it("delegates slice and legend clicks to the first matching row and paints only the overlay", () => {
		const source = SOURCE + '\n    "B" : 20';
		const { modal, content, render, onSave } = mount(source, draft => renderPele(draft, {
			measurer: { width: (label, size) => label.length * size * 0.6 },
		}));
		const svg = content.querySelector(".pg-stage .pg-svg-slot svg.pele")!;
		const original = svg.outerHTML;
		const overlay = content.querySelector<SVGSVGElement>(".pg-overlay")!;
		const inputs = content.querySelectorAll(".pg-pie-number");
		svg.querySelector('.pele-slice[data-id="A"]')!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
		expect(document.activeElement).toBe(inputs[0]);
		svg.querySelector('.pele-legend-item[data-id="B"] text')!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
		expect(document.activeElement).toBe(inputs[1]);
		expect(overlay.querySelector("path")!.getAttribute("d")).toBe(svg.querySelector('.pele-slice[data-id="B"]')!.getAttribute("d"));
		expect(svg.outerHTML).toBe(original);
		expect(render).toHaveBeenCalledOnce();
		expect(onSave).not.toHaveBeenCalled();
		expect(undo(content).disabled).toBe(true);
		modal.onClose();
	});

	it("commits a pointer slider gesture once and restores cancelled values without rendering", () => {
		const { content, modal, render } = mount();
		const slider = content.querySelector<HTMLInputElement>(".pg-pie-slider")!;
		const source = () => (modal as unknown as { currentSource(): string }).currentSource();
		for (const end of ["pointercancel", "pointerup"]) {
			slider.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
			for (const value of ["52", "40", "30"]) {
				slider.value = value;
				slider.dispatchEvent(new Event("input", { bubbles: true }));
			}
			expect(numbers(content)[0]).toBe("30");
			expect(source()).toBe(SOURCE);
			expect(render).toHaveBeenCalledOnce();
			window.dispatchEvent(new MouseEvent(end));
			if (end === "pointercancel") expect(numbers(content)[0]).toBe("60");
		}
		expect(source()).toBe(SOURCE.replace("60", "30"));
		expect(render).toHaveBeenCalledTimes(2);
		undo(content).click();
		expect(source()).toBe(SOURCE);
		expect(undo(content).disabled).toBe(true);
		modal.onClose();
	});

	it("blocks stale hits, keeps the last good SVG and recovers on the same stage", () => {
		const { modal, content, render } = mount();
		const stage = content.querySelector(".pg-stage")!;
		const previous = stage.querySelector("svg.pele")!;
		const input = content.querySelector<HTMLInputElement>(".pg-pie-label")!;
		render.mockImplementationOnce(() => { throw new Error("bad source"); });
		input.value = "Updated";
		input.dispatchEvent(new Event("input"));
		expect(stage.classList.contains("pg-stale")).toBe(true);
		expect(stage.querySelector("svg.pele")).toBe(previous);
		previous.querySelector("path")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
		expect(document.activeElement).not.toBe(content.querySelector(".pg-pie-number"));
		expect(content.querySelector<HTMLButtonElement>(".mod-cta")!.disabled).toBe(true);
		input.value = "A";
		input.dispatchEvent(new Event("input"));
		expect(stage.classList.contains("pg-stale")).toBe(false);
		expect(stage.querySelector("svg.pele")).not.toBe(previous);
		modal.onClose();
	});

	it("renders sliders, exact number fields, percentages and a disabled history", () => {
		const { content } = mount();
		expect(rows(content)).toHaveLength(2);
		expect(content.querySelectorAll(".pg-pie-slider")).toHaveLength(2);
		expect(numbers(content)).toEqual(["60", "40"]);
		expect(Array.from(content.querySelectorAll(".pg-pie-share")).map((el) => el.textContent)).toEqual(["60%", "40%"]);
		expect(undo(content).disabled).toBe(true);
		expect(redo(content).disabled).toBe(true);
	});

	it("opens the selected preset's colors for editing without changing its source", () => {
		const { modal, content, onSave } = mount();
		const currentSource = () => (modal as unknown as { currentSource(): string }).currentSource();
		const details = content.querySelector<HTMLDetailsElement>(".pg-pie-palette-details")!;
		expect(details.open).toBe(false);
		const summary = details.querySelector("summary")!;
		expect(summary.textContent).toBe("配色方案");
		summary.click();
		expect(details.open).toBe(true);
		expect(currentSource()).toBe(SOURCE);
		expect(onSave).not.toHaveBeenCalled();
		const select = details.querySelector<HTMLSelectElement>(".pg-pie-palette-select")!;
		select.value = "cool";
		select.dispatchEvent(new Event("change", { bubbles: true }));
		const beforeCustomize = currentSource();
		content.querySelector<HTMLButtonElement>(".pg-pie-palette-customize")!.click();
		expect(select.value).toBe("cool");
		expect(currentSource()).toBe(beforeCustomize);
		expect(content.querySelectorAll(".pg-pie-color-slot")).toHaveLength(8);
		expect((content.querySelector<HTMLInputElement>('.pg-pie-color-hex[aria-label="色值 1"]'))?.value).toBe("#2f6f8f");
		expect(Array.from(content.querySelectorAll<HTMLInputElement>(".pg-pie-color-hex")).every((input) => !input.disabled)).toBe(true);
		summary.click();
		expect(details.open).toBe(false);
		summary.click();
		const hex = details.querySelector<HTMLInputElement>('.pg-pie-color-hex[aria-label="色值 1"]')!;
		expect(hex.disabled).toBe(false);
		hex.value = "#abcdef";
		hex.dispatchEvent(new Event("change", { bubbles: true }));
		expect(currentSource()).toContain('pie1: "#abcdef"');
		modal.onClose();
	});

	it("does not change source, dirty state, or save when custom mode is opened without editing a slot", () => {
		const { modal, content, title, onSave } = mount(SOURCE);
		const currentSource = () => (modal as unknown as { currentSource(): string }).currentSource();
		const before = currentSource();
		content.querySelector<HTMLButtonElement>(".pg-pie-palette-customize")!.click();
		expect(currentSource()).toBe(before);
		expect(title.textContent).not.toContain("●");
		expect(onSave).not.toHaveBeenCalled();
		expect(Array.from(content.querySelectorAll<HTMLInputElement>(".pg-pie-color-hex"))).toHaveLength(8);
		expect(Array.from(content.querySelectorAll<HTMLInputElement>(".pg-pie-color-hex")).every((input) => !input.disabled)).toBe(true);
	});

	it("explains when inline or nested palette configuration must stay read-only", () => {
		const source = ["---", "config:", "  pie:", "    themeVariables:", '      pie1: "#112233"', "---", "pie", '    "A" : 1'].join(String.fromCharCode(10));
		const { content } = mount(source);
		expect(content.querySelector<HTMLButtonElement>(".pg-pie-palette-customize")!.disabled).toBe(true);
		expect(content.querySelector(".pg-pie-palette-protected")?.textContent).toContain("内联或嵌套配置");
	});

	it("updates one custom slot and restores theme-following mode", () => {
		const { modal, content } = mount();
		const currentSource = () => (modal as unknown as { currentSource(): string }).currentSource();
		content.querySelector<HTMLButtonElement>(".pg-pie-palette-customize")!.click();
		const color = content.querySelector<HTMLInputElement>('.pg-pie-color-hex[aria-label="色值 2"]')!;
		color.value = "#abcdef";
		color.dispatchEvent(new Event("input", { bubbles: true }));
		color.dispatchEvent(new Event("change", { bubbles: true }));
		expect(currentSource()).toContain('pie2: "#abcdef"');
		const select = content.querySelector<HTMLSelectElement>(".pg-pie-palette-select")!;
		select.value = "theme";
		select.dispatchEvent(new Event("change", { bubbles: true }));
		expect(select.value).toBe("theme");
		expect(currentSource()).not.toContain("pie1:");
		expect(currentSource()).not.toContain("pie2:");
	});

	it("renders a DOM thumb and keeps its ratio in sync with the slider", () => {
		const { content } = mount();
		const wraps = content.querySelectorAll<HTMLElement>(".pg-pie-slider-wrap");
		expect(wraps).toHaveLength(2);
		expect(content.querySelectorAll(".pg-pie-slider-thumb")).toHaveLength(2);
		expect(wraps[0]!.style.getPropertyValue("--pg-pie-ratio")).toBe("0.5");
		const slider = content.querySelectorAll<HTMLInputElement>(".pg-pie-slider")[0]!;
		slider.value = "30";
		slider.dispatchEvent(new Event("input", { bubbles: true }));
		expect(wraps[0]!.style.getPropertyValue("--pg-pie-ratio")).toBe("0.25");
	});

	it("links slider and number input and makes one slider gesture one undo step", () => {
		const { content } = mount();
		const slider = content.querySelectorAll<HTMLInputElement>(".pg-pie-slider")[0]!;
		const number = content.querySelectorAll<HTMLInputElement>(".pg-pie-number")[0]!;
		slider.dispatchEvent(new Event("pointerdown", { bubbles: true }));
		slider.value = "30";
		slider.dispatchEvent(new Event("input", { bubbles: true }));
		expect(number.value).toBe("30");
		expect(content.querySelectorAll(".pg-pie-share")[0]!.textContent).toBe("43%");
		slider.dispatchEvent(new Event("change", { bubbles: true }));
		expect(undo(content).disabled).toBe(false);
		undo(content).click();
		expect(numbers(content)).toEqual(["60", "40"]);
		expect(redo(content).disabled).toBe(false);
		redo(content).click();
		expect(numbers(content)).toEqual(["30", "40"]);
	});

	it("keeps slider edits local until manual save", async () => {
		const { content, onSave } = mount();
		const slider = content.querySelectorAll<HTMLInputElement>(".pg-pie-slider")[0]!;
		slider.dispatchEvent(new Event("pointerdown", { bubbles: true }));
		slider.value = "25";
		slider.dispatchEvent(new Event("input", { bubbles: true }));
		slider.dispatchEvent(new Event("change", { bubbles: true }));
		expect(onSave).not.toHaveBeenCalled();
		content.querySelector<HTMLButtonElement>(".pg-footer .mod-cta")!.click();
		await vi.waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
		expect(String(onSave.mock.calls[0]?.[0])).toContain('"A" : 25');
	});

	it("sorts rows by value and keeps undo/redo as single steps", () => {
		const { content } = mount(["pie", '    "A" : 10', '    "B" : 80', '    "C" : 30'].join(String.fromCharCode(10)));
		content.querySelector<HTMLButtonElement>(".pg-pie-sort")!.click();
		expect(values(content)).toEqual(["B", "C", "A"]);
		expect(undo(content).disabled).toBe(false);
		undo(content).click();
		expect(values(content)).toEqual(["A", "B", "C"]);
	});

	it("sorts merged duplicate groups together instead of promoting the later duplicate", () => {
		const { content } = mount(["pie", '    "A" : 10', '    "B" : 30', '    "A" : 999'].join(String.fromCharCode(10)));
		content.querySelector<HTMLButtonElement>(".pg-pie-sort")!.click();
		expect(values(content)).toEqual(["B", "A", "A"]);
		expect(Array.from(content.querySelectorAll(".pg-pie-share")).map((el) => el.textContent)).toEqual(["75%", "25%", "25%"]);
		undo(content).click();
		expect(values(content)).toEqual(["A", "B", "A"]);
	});

	it("moves a row with Alt+ArrowDown as one history step", () => {
		const { content } = mount();
		const handle = rows(content)[0]!.querySelector<HTMLButtonElement>(".pg-pie-handle")!;
		handle.focus();
		handle.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", altKey: true, bubbles: true, cancelable: true }));
		expect(values(content)).toEqual(["B", "A"]);
		expect(undo(content).disabled).toBe(false);
		undo(content).click();
		expect(values(content)).toEqual(["A", "B"]);
	});

	it("reorders by pointer drag as one undo step and keeps the rendered order", () => {
		const { content } = mount();
		const first = rows(content)[0]!;
		const second = rows(content)[1]!;
		Object.defineProperty(first, "getBoundingClientRect", { value: () => ({ top: 0, height: 20, left: 0, width: 100, right: 100, bottom: 20, x: 0, y: 0, toJSON() {} }) });
		Object.defineProperty(second, "getBoundingClientRect", { value: () => ({ top: 20, height: 20, left: 0, width: 100, right: 100, bottom: 40, x: 0, y: 20, toJSON() {} }) });
		document.elementFromPoint = () => second;
		first.querySelector<HTMLButtonElement>(".pg-pie-handle")!.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 10, clientY: 10 }));
		window.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 10, clientY: 35 }));
		window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: 10, clientY: 35 }));
		expect(values(content)).toEqual(["B", "A"]);
		expect(numbers(content)).toEqual(["40", "60"]);
		expect(undo(content).disabled).toBe(false);
		undo(content).click();
		expect(values(content)).toEqual(["A", "B"]);
	});

	it("treats a precise number edit as one history step", () => {
		const { content } = mount();
		const number = content.querySelectorAll<HTMLInputElement>(".pg-pie-number")[0]!;
		number.dispatchEvent(new FocusEvent("focus", { bubbles: false }));
		number.value = "12.5";
		number.dispatchEvent(new Event("input", { bubbles: true }));
		number.dispatchEvent(new Event("change", { bubbles: true }));
		expect(numbers(content)).toEqual(["12.5", "40"]);
		expect(content.querySelectorAll(".pg-pie-share")[0]!.textContent).toBe("24%");
		undo(content).click();
		expect(numbers(content)).toEqual(["60", "40"]);
	});

	it("restores the original order when Escape cancels a drag without adding history", () => {
		const { modal, content } = mount();
		const first = rows(content)[0]!;
		const second = rows(content)[1]!;
		Object.defineProperty(first, "getBoundingClientRect", { value: () => ({ top: 0, height: 20, left: 0, width: 100, right: 100, bottom: 20, x: 0, y: 0, toJSON() {} }) });
		Object.defineProperty(second, "getBoundingClientRect", { value: () => ({ top: 20, height: 20, left: 0, width: 100, right: 100, bottom: 40, x: 0, y: 20, toJSON() {} }) });
		document.elementFromPoint = () => second;
		const handle = first.querySelector<HTMLButtonElement>(".pg-pie-handle")!;
		handle.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 10, clientY: 10 }));
		window.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 10, clientY: 35 }));
		expect(rows(content)[0]!.querySelector<HTMLInputElement>(".pg-pie-label")!.value).toBe("B");
		modal.onEscapeKey(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
		expect(values(content)).toEqual(["A", "B"]);
		expect(undo(content).disabled).toBe(true);
	});

	it("uses Escape to blur a focused input before closing the modal", () => {
		const { modal, content } = mount();
		const input = content.querySelector<HTMLInputElement>(".pg-pie-number")!;
		const close = vi.spyOn(modal, "close").mockImplementation(() => {});
		input.focus();
		const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
		modal.onEscapeKey(event);
		expect(document.activeElement).not.toBe(input);
		expect(event.defaultPrevented).toBe(true);
		expect(close).not.toHaveBeenCalled();
	});

	it("keeps inline titles, comments and unknown lines byte-identical until a value changes", () => {
		const complex = ["---", "config: {}", "---", "%% 头部注释", 'pie showData title 时间分配', '    "A" : 10', "    %% 紧邻 B", '    "B" : 20', "accTitle: 保留", ""].join(String.fromCharCode(10));
		const { modal, content } = mount(complex);
		const currentSource = () => (modal as unknown as { currentSource(): string }).currentSource();
		expect(currentSource()).toBe(complex);
		const number = content.querySelectorAll<HTMLInputElement>(".pg-pie-number")[0]!;
		number.dispatchEvent(new FocusEvent("focus"));
		number.value = "12";
		number.dispatchEvent(new Event("input", { bubbles: true }));
		number.dispatchEvent(new Event("change", { bubbles: true }));
		expect(currentSource()).toBe(complex.replace('"A" : 10', '"A" : 12'));
	});

	it("restores the original row objects so undo keeps attached comments and raw formatting", () => {
		const source = ["pie", "    %% attached to A", '    "A" : 10', '    "B" : 20'].join(String.fromCharCode(10));
		const { modal, content } = mount(source);
		const currentSource = () => (modal as unknown as { currentSource(): string }).currentSource();
		const number = content.querySelectorAll<HTMLInputElement>(".pg-pie-number")[0]!;
		number.dispatchEvent(new FocusEvent("focus"));
		number.value = "15";
		number.dispatchEvent(new Event("input", { bubbles: true }));
		number.dispatchEvent(new Event("change", { bubbles: true }));
		expect(currentSource()).toBe(source.replace('"A" : 10', '"A" : 15'));
		undo(content).click();
		expect(currentSource()).toBe(source);
		redo(content).click();
		expect(currentSource()).toBe(source.replace('"A" : 10', '"A" : 15'));
	});

	it("restores the exact original source after sorting and undoing", () => {
		const source = ["pie", "    %% B note", '    "B" : 30', "    %% A note", '    "A:B" : 10'].join(String.fromCharCode(10));
		const { modal, content } = mount(source);
		const currentSource = () => (modal as unknown as { currentSource(): string }).currentSource();
		content.querySelector<HTMLButtonElement>(".pg-pie-sort")!.click();
		expect(values(content)).toEqual(["B", "A:B"]);
		undo(content).click();
		expect(currentSource()).toBe(source);
		redo(content).click();
		expect(currentSource()).toContain(["    %% B note", '    "B" : 30', "    %% A note", '    "A:B" : 10'].join(String.fromCharCode(10)));
	});

	it("shows the all-zero and duplicate-label behavior from the merged render", () => {
		const zero = mount(["pie", '    "A" : 0', '    "B" : 0'].join(String.fromCharCode(10)));
		expect(zero.content.querySelector(".pg-pie-note")!.textContent).toContain("暂无可绘制占比");
		const duplicate = mount(["pie", '    "A" : 10', '    "B" : 30', '    "A" : 999'].join(String.fromCharCode(10)));
		expect(duplicate.content.querySelectorAll(".pg-pie-merge:not([hidden])")).toHaveLength(2);
		expect(duplicate.content.querySelector(".pg-pie-note")!.textContent).toContain("同名标签会合并");
		expect(Array.from(duplicate.content.querySelectorAll(".pg-pie-share")).map((el) => el.textContent)).toEqual(["25%", "75%", "25%"]);
	});

	it("does not reorder a row above the table header when dragging over .is-head", () => {
		const { modal, content } = mount();
		const table = content.querySelector<HTMLElement>(".pg-data-table")!;
		const header = table.querySelector<HTMLElement>(".pg-data-row.is-head.is-pie")!;
		const first = rows(content)[0]!;
		const originalHit = document.elementFromPoint;
		Object.defineProperty(header, "getBoundingClientRect", { value: () => ({ top: 0, height: 20, left: 0, width: 100, right: 100, bottom: 20, x: 0, y: 0, toJSON() {} }) });
		document.elementFromPoint = () => header;
		try {
			first.querySelector<HTMLButtonElement>(".pg-pie-handle")!.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 10, clientY: 25 }));
			window.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 10, clientY: 2 }));
			expect(table.firstElementChild).toBe(header);
			window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: 10, clientY: 2 }));
			expect(table.firstElementChild).toBe(header);
			expect(values(content)).toEqual(["A", "B"]);
			expect(undo(content).disabled).toBe(true);
		} finally {
			document.elementFromPoint = originalHit;
			modal.onClose();
		}
	});

	it("saves an empty pie cleanly after deleting all rows", async () => {
		const { modal, content, onSave } = mount(SOURCE, (draft) => renderPele(draft, {
			measurer: { width: (text, size) => text.length * size * 0.6 },
		}));
		content.querySelector<HTMLButtonElement>(".pg-data-del")!.click();
		content.querySelector<HTMLButtonElement>(".pg-data-del")!.click();
		expect(rows(content)).toHaveLength(0);
		const saveBtn = content.querySelector<HTMLButtonElement>("button.mod-cta")!;
		expect(saveBtn.disabled).toBe(false);
		const ok = await (modal as unknown as { save(): Promise<boolean> }).save();
		expect(ok).toBe(true);
		expect(onSave).toHaveBeenCalledWith("pie");
		expect(parsePie("pie").rows).toHaveLength(0);
		expect(() => parsePele("pie")).not.toThrow();
		expect(renderPele("pie", { measurer: { width: (text, size) => text.length * size * 0.6 } }).svg).toContain("pele-pie");
		modal.onClose();
	});

	it("promotes the remaining duplicate row when deleting the first occurrence and undoes cleanly", () => {
		const { modal, content } = mount(["pie", '    "A" : 10', '    "B" : 30', '    "A" : 999'].join(String.fromCharCode(10)));
		expect(content.querySelectorAll(".pg-pie-merge:not([hidden])")).toHaveLength(2);
		content.querySelector<HTMLButtonElement>(".pg-data-del")!.click();
		expect(values(content)).toEqual(["B", "A"]);
		expect(Array.from(content.querySelectorAll(".pg-pie-share")).map((el) => el.textContent)).toEqual(["3%", "97%"]);
		expect(content.querySelectorAll(".pg-pie-merge:not([hidden])")).toHaveLength(0);
		undo(content).click();
		expect(values(content)).toEqual(["A", "B", "A"]);
		expect(content.querySelectorAll(".pg-pie-merge:not([hidden])")).toHaveLength(2);
		modal.onClose();
	});

	it("keeps overflow hidden on .pg-data-modal.pg-workbench .modal-content with both stylesheets loaded", () => {
		const styles = document.createElement("style");
		styles.textContent = readFileSync("src/styles/data-forms.css", "utf8") + "\n" + readFileSync("src/styles/workbench.css", "utf8");
		document.head.append(styles);
		const { modal, content } = mount();
		content.classList.add("modal-content");
		try {
			expect(getComputedStyle(content).overflow).toBe("hidden");
		} finally {
			modal.onClose();
			styles.remove();
		}
	});
});
