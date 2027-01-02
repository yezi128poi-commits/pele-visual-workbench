// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { render as peleRender } from "pele";
import { EditorView } from "@codemirror/view";
import * as bridge from "../src/editor/cm6Runtime";
import { testRuntime } from "./cm6Fixture";
import type { App } from "obsidian";
import { afterEach, expect, it, vi } from "vitest";
import { QuadrantWorkbenchModal } from "../src/quadrantWorkbenchModal";
import type { Pele } from "../src/pele";
import { installDomHelpers } from "./domHelpers";

const source = "quadrantChart\n    A: [0.2, 0.8]";
const markup = '<svg class="pele" viewBox="0 0 100 100"><g class="pele-quadrants"><rect x="0" y="0" width="100" height="100" /></g><circle class="pele-point" data-id="A" cx="20" cy="20" r="5" /></svg>';
const modals: QuadrantWorkbenchModal[] = [];

afterEach(() => {
	for (const modal of modals.splice(0)) modal.onClose();
	document.body.replaceChildren();
	vi.restoreAllMocks();
});

function makeModal(
	render = vi.fn((_source: string) => ({ svg: markup })),
	onSave = vi.fn(async () => ({ ok: true as const })),
	parse = vi.fn(),
	text = source,
) {
	installDomHelpers();
	const onOpenSource = vi.fn();
	const modal = new QuadrantWorkbenchModal({
		app: {} as App,
		pele: { render, parse } as unknown as Pele,
		source: text,
		onSave, onOpenSource,
	});
	const root = document.body.createDiv();
	Object.assign(modal, {
		modalEl: root,
		contentEl: root.createDiv(),
		titleEl: root.createDiv(),
		scope: { register: vi.fn(() => ({})), unregister: vi.fn() },
	});
	modal.onOpen();
	prepareGeometry(root);
	modals.push(modal);
	return { modal, root, render, onSave, onOpenSource, parse };
}

function prepareGeometry(root: HTMLElement) {
	const svg = root.querySelector<SVGSVGElement>("svg.pele")!;
	Object.defineProperty(svg, "getScreenCTM", { configurable: true, value: () => ({ inverse: () => ({}) }) });
	const group = svg.querySelector("g.pele-quadrants")!;
	Object.defineProperty(group, "getBBox", { configurable: true, value: () => ({ x: 0, y: 0, width: 100, height: 100 }) });
	class Point {
		constructor(public x: number, public y: number) {}
		matrixTransform(): Point { return new Point(this.x, this.y); }
	}
	Object.defineProperty(window, "DOMPoint", { configurable: true, value: Point });
}

function pointer(type: string, pointerId: number, x: number, y: number): PointerEvent {
	const event = new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y }) as PointerEvent;
	Object.defineProperties(event, { pointerId: { value: pointerId }, pointerType: { value: "mouse" } });
	return event;
}

function key(target: Element, key: string, options: KeyboardEventInit = {}) {
	const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key, ...options });
	target.dispatchEvent(event);
	return event;
}

function clickPoint(root: HTMLElement) {
	root.querySelector("circle.pele-point")!.dispatchEvent(pointer("pointerdown", 9, 20, 20));
	window.dispatchEvent(pointer("pointerup", 9, 20, 20));
}

it.each([true, false])("keeps point nudges and Delete on the stage with the drawer open (CM6: %s)", cm => {
	vi.spyOn(bridge, "loadCm6Runtime").mockReturnValue(cm ? testRuntime() : null);
	const { root, modal, render } = makeModal();
	key(root, "/", { ctrlKey: true });
	const stage = root.querySelector<HTMLElement>(".pg-stage")!;
	const content = root.querySelector<HTMLElement>(cm ? ".cm-content" : "textarea")!;
	content.focus();
	clickPoint(root);
	expect(root.querySelector(".pg-smart-focus-line")).toBeTruthy();
	expect(document.activeElement).toBe(stage);
	expect(render).toHaveBeenCalledOnce();
	key(stage, "ArrowRight");
	expect(modal["editor"].getValue()).toContain("[0.21, 0.8]");
	expect(document.activeElement).toBe(stage);
	key(stage, "Delete");
	expect(modal["editor"].getValue().trim()).toBe("quadrantChart");
	expect(root.querySelector(".pg-smart-focus-line")).toBeNull();
	expect(render).toHaveBeenCalledTimes(3);
});

it.each(["shortcut", "save", "source"])("flushes focused CM6 on %s with exact CRLF and one draft step", async action => {
	vi.spyOn(bridge, "loadCm6Runtime").mockReturnValue(testRuntime());
	const initial = source.replace("\n", "\r\n");
	const { root, modal, onSave, onOpenSource, parse } = makeModal(undefined, undefined, undefined, initial);
	key(root, "/", { ctrlKey: true });
	const content = root.querySelector<HTMLElement>(".cm-content")!;
	const view = EditorView.findFromDOM(content)!;
	view.focus();
	expect(root.querySelector(".pg-code-keyword")).toBeTruthy();
	for (const insert of ["\n    B: ", "[0.3, 0.7]\n"]) {
		view.dispatch({ changes: { from: view.state.doc.length, insert } });
	}
	const draft = initial + "\r\n    B: [0.3, 0.7]\r\n";
	expect(modal["draft"]).toBe(draft);
	expect(modal["history"].canUndo).toBe(false);
	if (action === "shortcut") expect(key(content, "s", { ctrlKey: true }).defaultPrevented).toBe(true);
	else root.querySelector<HTMLButtonElement>(action === "save" ? ".pg-quad-save" : ".pg-source-action")!.click();
	if (action === "source") {
		expect(onOpenSource).toHaveBeenCalledWith(draft);
		expect(onSave).not.toHaveBeenCalled();
	} else {
		await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith(draft));
		expect(parse).toHaveBeenCalledWith(draft);
		expect(onSave).toHaveBeenCalledOnce();
	}
	expect(modal["history"].current).toBe(draft);
	expect(modal["history"].undo()).toBe(initial);
	expect(modal["history"].canUndo).toBe(false);
});

it("isolates the focused CM6 drawer and consumes completion before blur", () => {
	const runtime = testRuntime();
	const undo = vi.spyOn(runtime.commands, "undo");
	vi.spyOn(bridge, "loadCm6Runtime").mockReturnValue(runtime);
	const { root, modal, render } = makeModal();
	clickPoint(root);
	key(root, "/", { metaKey: true });
	const content = root.querySelector<HTMLElement>(".cm-content")!;
	content.focus();
	key(content, "ArrowRight");
	key(content, "Delete");
	key(content, "z", { ctrlKey: true });
	expect(undo).toHaveBeenCalledOnce();
	expect(render).toHaveBeenCalledOnce();
	vi.mocked(runtime.autocomplete.closeCompletion!).mockReturnValueOnce(true);
	modal.onEscapeKey(new KeyboardEvent("keydown", { key: "Escape" }));
	expect(document.activeElement).toBe(content);
	modal.onEscapeKey(new KeyboardEvent("keydown", { key: "Escape" }));
	expect(document.activeElement).not.toBe(content);
});

function nativeModal(text: string) {
	const render = vi.fn((s: string) => ({
		svg: peleRender(s, { measurer: { width: (value, size) => value.length * size * 0.6 } }).svg,
	}));
	return makeModal(render, undefined, undefined, text);
}

function historyButton(root: HTMLElement, title: "撤销" | "重做") {
	return root.querySelector<HTMLButtonElement>('.pg-quad-toolbar-actions [aria-label="' + title + '"]')!;
}

it("retains native workbench and toolbar layout from the production stylesheet", () => {
	const style = document.createElement("style");
	style.textContent = readFileSync("styles.css", "utf8");
	document.head.append(style);
	try {
		const { root } = makeModal();
		expect(root.classList.contains("pg-quad-workbench")).toBe(true);
		const shell = getComputedStyle(root);
		expect([shell.minWidth, shell.minHeight]).toEqual(["0", "0"]);
		const bar = getComputedStyle(root.querySelector(".pg-quad-toolbar")!);
		expect([bar.display, bar.flexWrap, bar.alignItems, bar.justifyContent, bar.gap, bar.padding])
			.toEqual(["flex", "wrap", "center", "space-between", "6px", "8px 16px"]);
	} finally { style.remove(); }
});

it("preserves a zero-point chart byte for byte and adds the first point in one undoable step", async () => {
	const empty = "---\r\nconfig:\r\n  quadrantChart:\r\n    quadrant1TextFill: red\r\n---\r\nquadrantChart\r\n    x-axis A --> B\r\n";
	const { root, modal, onSave, render } = nativeModal(empty);
	expect(render).toHaveBeenCalledWith(empty);
	expect(root.querySelector("svg.pele")).toBeTruthy();
	expect(root.querySelector(".pele-point")).toBeNull();
	expect(root.querySelectorAll(".pg-quad-list li")).toHaveLength(0);
	expect(await modal["save"]()).toBe(true);
	expect(onSave).not.toHaveBeenCalled();
	const add = root.querySelector<HTMLButtonElement>(".pg-quad-toolbar-actions button:nth-child(3)")!;
	expect(add.textContent).toBe("添加点");
	add.click();
	expect(root.querySelectorAll(".pele-point")).toHaveLength(1);
	expect(modal["draft"]).toContain("新点: [0.5, 0.5]");
	historyButton(root, "撤销").click();
	expect(modal["draft"]).toBe(empty);
	expect(root.querySelector(".pele-point")).toBeNull();
	expect(historyButton(root, "撤销").disabled).toBe(true);
});

it("synchronizes axis text and point style with native SVG, inspector and drawer", () => {
	const { root, modal } = nativeModal("quadrantChart\n    x-axis Low --> High\n    A: [0.2, 0.8]");
	const change = (label: string, value: string) => {
		const input = root.querySelector<HTMLInputElement>('.pg-quad-inspector input[aria-label="' + label + '"]')!;
		input.focus();
		input.value = value;
		input.dispatchEvent(new Event("change"));
		expect(document.activeElement).toBe(input);
	};
	change("X 轴左端", "成本低");
	expect(root.querySelector(".pele-axis-labels")?.textContent).toContain("成本低");
	root.querySelector<HTMLButtonElement>(".pg-quad-list button")!.click();
	change("点位名称", "发布");
	change("点大小", "9");
	change("点颜色", "#ff0000");
	change("描边颜色", "#00ff00");
	change("描边粗细", "3px");
	const point = root.querySelector('circle.pele-point[data-id="发布"]')!;
	expect(point.getAttribute("r")).toBe("9");
	for (const token of ["fill:#ff0000", "stroke:#00ff00", "stroke-width:3px"]) {
		expect(point.getAttribute("style")).toContain(token);
	}
	expect(modal["editor"].getValue()).toContain("发布: [0.2, 0.8]");
});

it("renames and repositions a point through a single anchored commit", () => {
	const { root, render, modal } = makeModal();
	root.querySelector(".pele-point")!.dispatchEvent(pointer("dblclick", 4, 20, 20));
	const inputs = root.querySelectorAll<HTMLInputElement>(".pg-anchored-editor input");
	inputs[0].value = "新名称";
	inputs[1].value = "0.4";
	inputs[2].value = "0.7";
	key(inputs[0], "Enter");
	expect(root.querySelector(".pg-anchored-editor")).toBeNull();
	expect(render).toHaveBeenCalledTimes(2);
	expect(modal["draft"]).toBe("quadrantChart\n    新名称: [0.4, 0.7]");
	historyButton(root, "撤销").click();
	expect(modal["draft"]).toBe(source);
	expect(historyButton(root, "撤销").disabled).toBe(true);
});

it("records separate fine and coarse nudges and deletes only the selected point", () => {
	const { root, modal } = nativeModal(source + "\n    B: [0.3, 0.6]");
	root.querySelectorAll<HTMLButtonElement>(".pg-quad-list button")[1].click();
	key(root, "ArrowRight");
	key(root, "ArrowUp", { shiftKey: true });
	expect(modal["draft"]).toContain("B: [0.31, 0.7]");
	key(root, "Delete");
	expect(modal["draft"]).toBe(source);
	expect(root.querySelectorAll("circle.pele-point")).toHaveLength(1);
	expect(root.querySelector(".pg-quad-list")?.textContent).toContain("A");
	for (const coords of ["0.31, 0.7", "0.31, 0.6", "0.3, 0.6"]) {
		historyButton(root, "撤销").click();
		expect(modal["draft"]).toContain("B: [" + coords + "]");
	}
	expect(historyButton(root, "撤销").disabled).toBe(true);
});

it.each(["pointercancel", "blur", "close"])("discards the live overlay on %s without recording a drag", reason => {
	const { root, modal, render } = makeModal();
	root.querySelector(".pele-point")!.dispatchEvent(pointer("pointerdown", 5, 20, 20));
	window.dispatchEvent(pointer("pointermove", 5, 60, 40));
	expect(root.querySelector(".pg-quad-point-preview")).toBeTruthy();
	if (reason === "close") {
		modals.pop();
		modal.onClose();
		expect(root.querySelector(".pg-stage")).toBeNull();
	} else window.dispatchEvent(reason === "blur" ? new Event("blur") : pointer("pointercancel", 5, 60, 40));
	window.dispatchEvent(pointer("pointerup", 5, 60, 40));
	expect(root.querySelector(".pg-quad-point-preview")).toBeNull();
	expect(modal["history"].canUndo).toBe(false);
	expect(modal["draft"]).toBe(source);
	expect(render).toHaveBeenCalledOnce();
});

it.each([{ ctrlKey: true }, { metaKey: true }, { ctrlKey: true, shiftKey: true }])(
	"cancels the active drag without consuming earlier history on %j", modifiers => {
		const { root, modal, render } = makeModal();
		const area = root.querySelector("textarea")!;
		area.value = source + "\n    %% keep";
		area.dispatchEvent(new Event("input"));
		area.dispatchEvent(new Event("focusout", { bubbles: true }));
		prepareGeometry(root);
		root.querySelector(".pele-point")!.dispatchEvent(pointer("pointerdown", 7, 20, 20));
		window.dispatchEvent(pointer("pointermove", 7, 70, 40));
		expect(root.querySelector(".pg-quad-point-preview")).toBeTruthy();
		expect(key(root, "z", modifiers).defaultPrevented).toBe(true);
		window.dispatchEvent(pointer("pointerup", 7, 70, 40));
		expect(root.querySelector(".pg-quad-point-preview")).toBeNull();
		expect(render).toHaveBeenCalledTimes(2);
		expect(modal["draft"]).toBe(source + "\n    %% keep");
		historyButton(root, "撤销").click();
		expect(modal["draft"]).toBe(source);
	},
);

it("moves a point through the overlay and renders only once on pointerup", () => {
	const { root, render, modal } = makeModal();
	const drawer = root.querySelector<HTMLElement>(".pg-quad-source-drawer")!;
	const toggle = root.querySelector<HTMLButtonElement>(".pg-quad-toolbar-actions [aria-expanded]")!;
	expect(drawer.hidden).toBe(true);
	expect(toggle.getAttribute("aria-expanded")).toBe("false");
	toggle.click();
	expect(drawer.hidden).toBe(false);
	expect(toggle.getAttribute("aria-expanded")).toBe("true");
	expect(historyButton(root, "撤销").disabled).toBe(true);
	expect(modal.titleEl.textContent).not.toContain("●");
	const circle = root.querySelector<SVGCircleElement>("circle.pele-point")!;
	circle.dispatchEvent(pointer("pointerdown", 4, 20, 20));
	window.dispatchEvent(pointer("pointermove", 4, 60, 40));
	expect(render).toHaveBeenCalledTimes(1);
	expect(root.querySelector(".pg-quad-point-preview")).not.toBeNull();
	window.dispatchEvent(pointer("pointerup", 4, 60, 40));
	expect(render).toHaveBeenCalledTimes(2);
	expect(root.querySelector(".pg-quad-point-preview")).toBeNull();
	expect(root.querySelector<HTMLInputElement>('.pg-quad-inspector input[aria-label="X"]')?.value).toBe("0.6");
	toggle.click();
	toggle.click();
	expect(render).toHaveBeenCalledTimes(2);
	expect(modal.titleEl.textContent).toContain("●");
	expect(modal["editor"].getValue()).toContain("[0.6, 0.6]");
	historyButton(root, "撤销").click();
	expect(modal["editor"].getValue()).toBe(source);
	expect(historyButton(root, "撤销").disabled).toBe(true);
	expect(modal.titleEl.textContent).not.toContain("●");
	historyButton(root, "重做").click();
	expect(modal["editor"].getValue()).toContain("[0.6, 0.6]");
	expect(historyButton(root, "重做").disabled).toBe(true);
});

it("cancels a point gesture on Esc without changing source or rendering", () => {
	const { modal, root, render } = makeModal();
	root.querySelector("circle.pele-point")!.dispatchEvent(pointer("pointerdown", 5, 20, 20));
	window.dispatchEvent(pointer("pointermove", 5, 65, 35));
	const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
	modal.onEscapeKey(event);
	expect(event.defaultPrevented).toBe(true);
	expect(render).toHaveBeenCalledTimes(1);
	expect(root.querySelector(".pg-quad-point-preview")).toBeNull();
	expect(root.querySelector<HTMLInputElement>('.pg-quad-inspector input[aria-label="点位名称"]')?.value).toBe("A");
});

it("double-clicking a plot background adds a point at the inverse-projected coordinate", () => {
	const { root, render } = makeModal();
	const stage = root.querySelector<HTMLElement>(".pg-stage")!;
	const svg = root.querySelector<SVGSVGElement>("svg.pele")!;
	Object.defineProperty(svg, "getScreenCTM", { value: () => ({ inverse: () => ({}) }) });
	const rect = svg.querySelector("rect")!;
	rect.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, clientX: 65, clientY: 25 }));
	expect(root.querySelector<HTMLInputElement>('.pg-quad-inspector input[aria-label="X"]')?.value).toBe("0.65");
	expect(root.querySelector<HTMLInputElement>('.pg-quad-inspector input[aria-label="Y"]')?.value).toBe("0.75");
	expect(render).toHaveBeenCalledTimes(2);
	expect(stage).toBeTruthy();
});

it("does not render on a point click and preserves precise coordinates", () => {
	const { root, render } = makeModal();
	root.querySelector("circle.pele-point")!.dispatchEvent(pointer("pointerdown", 9, 20, 20));
	window.dispatchEvent(pointer("pointerup", 9, 20, 20));
	expect(render).toHaveBeenCalledTimes(1);
	expect(root.querySelector<HTMLInputElement>('.pg-quad-inspector input[aria-label="X"]')?.value).toBe("0.2");
});

it("double-clicks a point label through the Pele label layer and Esc dismisses its anchored editor", () => {
	const { modal, root, render } = makeModal();
	const pointLabel = document.createElementNS("http://www.w3.org/2000/svg", "text");
	pointLabel.classList.add("pele-label");
	pointLabel.textContent = "A";
	const labels = document.createElementNS("http://www.w3.org/2000/svg", "g");
	labels.classList.add("pele-point-labels");
	labels.append(pointLabel);
	root.querySelector("svg.pele")!.append(labels);
	pointLabel.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, clientX: 20, clientY: 20 }));
	expect(root.querySelector(".pg-anchored-editor")).not.toBeNull();
	const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
	modal.onEscapeKey(event);
	expect(event.defaultPrevented).toBe(true);
	expect(root.querySelector(".pg-anchored-editor")).toBeNull();
	expect(render).toHaveBeenCalledTimes(1);
});

it("commits one model step and passes parse, render, and writeback gates", async () => {
	const { modal, root, parse, onSave } = makeModal();
	(root.querySelector(".pg-quad-toolbar-actions button:nth-child(3)") as HTMLButtonElement).click();
	const x = root.querySelector<HTMLInputElement>('.pg-quad-inspector input[aria-label="X"]')!;
	x.value = "0.3";
	x.dispatchEvent(new Event("change", { bubbles: true }));
	expect(root.querySelector<HTMLButtonElement>(".pg-quad-save")?.disabled).toBe(false);
	expect(await (modal as unknown as { save(): Promise<boolean> }).save()).toBe(true);
	expect(parse).toHaveBeenCalledOnce();
	expect(onSave).toHaveBeenCalledWith(["quadrantChart", "    A: [0.2, 0.8]", "    新点: [0.3, 0.5]"].join("\n"));
});

it("keeps invalid source editable while pausing save, and passes parse/render gates before writeback", async () => {
	const render = vi.fn(() => ({ svg: markup }));
	const onSave = vi.fn(async () => ({ ok: true as const }));
	const { modal, root } = makeModal(render, onSave);
	(root.querySelector(".pg-quad-toolbar-actions button:nth-child(3)") as HTMLButtonElement).click();
	const x = root.querySelector<HTMLInputElement>('.pg-quad-inspector input[aria-label="X"]')!;
	x.value = "2";
	x.dispatchEvent(new Event("change", { bubbles: true }));
	expect(root.querySelector<HTMLButtonElement>(".pg-quad-save")?.disabled).toBe(true);
	expect(await (modal as unknown as { save(): Promise<boolean> }).save()).toBe(false);
	expect(onSave).not.toHaveBeenCalled();
});

it("blocks writeback when Pele.parse rejects the source", async () => {
	const parse = vi.fn(() => { throw new Error("invalid syntax"); });
	const onSave = vi.fn(async () => ({ ok: true as const }));
	const modal = new QuadrantWorkbenchModal({
		app: {} as App,
		pele: { render: () => ({ svg: markup }), parse } as unknown as Pele,
		source: ["quadrantChart", "    A: [0.2, 0.8]"].join("\n"),
		onSave,
	});
	const root = document.body.createDiv();
	Object.assign(modal, {
		modalEl: root, contentEl: root.createDiv(), titleEl: root.createDiv(),
		scope: { register: vi.fn(() => ({})), unregister: vi.fn() },
	});
	modal.onOpen();
	modals.push(modal);
	(root.querySelector(".pg-quad-toolbar-actions button:nth-child(3)") as HTMLButtonElement).click();
	root.querySelector<HTMLInputElement>('.pg-quad-inspector input[aria-label="X"]')!.value = "0.3";
	root.querySelector<HTMLInputElement>('.pg-quad-inspector input[aria-label="X"]')!.dispatchEvent(new Event("change", { bubbles: true }));
	expect(await (modal as unknown as { save(): Promise<boolean> }).save()).toBe(false);
	expect(parse).toHaveBeenCalledOnce();
	expect(onSave).not.toHaveBeenCalled();
});
