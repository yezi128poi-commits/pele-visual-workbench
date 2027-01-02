// @vitest-environment jsdom
import { EditorView } from "@codemirror/view";
import type { App } from "obsidian";
import { parse, render } from "pele";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import * as bridge from "../src/editor/cm6Runtime";
import { SvgStage } from "../src/editor/svgStage";
import * as model from "../src/treemapModel";
import { TreemapWorkbenchModal } from "../src/treemapWorkbenchModal";
import { testRuntime } from "./cm6Fixture";
import { installDomHelpers } from "./domHelpers";

const notice = vi.hoisted(() => vi.fn());
vi.mock("obsidian", async importOriginal => ({
	...await importOriginal<typeof import("obsidian")>(),
	Notice: notice,
}));

const source = 'treemap-beta\n"Budget"\n  "Staff": 35\n  "Tools": 65';
let modal: TreemapWorkbenchModal;
beforeAll(installDomHelpers);
afterEach(() => {
	modal.onClose();
	modal.modalEl.remove();
	notice.mockClear();
	vi.restoreAllMocks();
});

function key(el: Element, key: string, options?: KeyboardEventInit) {
	el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options }));
}

function setup(text = source) {
	const root = globalThis.document.body.createDiv();
	const onSave = vi.fn(async (_text: string) => ({ ok: true as const }));
	const onOpenSource = vi.fn();
	const pele = {
		parse: vi.fn((text: string) => parse(text)),
		render: vi.fn((text: string) => render(text, { measurer: { width: (s, size) => s.length * size * 0.6 } })),
	};
	modal = new TreemapWorkbenchModal({ source: text, app: {} as App, pele, onSave, onOpenSource });
	Object.assign(modal, {
		modalEl: root, contentEl: root.createDiv(), titleEl: root.createDiv(),
		scope: { register: vi.fn(), unregister: vi.fn() },
	});
	modal.onOpen();
	const row = (id: number) => root.querySelector<HTMLElement>('.pg-tree-row[data-id="' + id + '"]')!;
	const badge = (id: number) => row(id).querySelector(".pg-tree-badge")!.textContent;
	const button = (action: string) => root.querySelector<HTMLButtonElement>('[data-action="' + action + '"]')!;
	const convert = () => root.querySelector<HTMLButtonElement>(".pg-tree-inspector button")!;
	const field = (name: string) => root.querySelector<HTMLInputElement>('[data-field="' + name + '"]')!;
	const change = (name: string, value: string) => {
		const input = field(name);
		input.focus();
		input.value = value;
		input.dispatchEvent(new Event("change"));
		input.blur();
	};
	const value = () => root.querySelector("textarea")!.value;
	const list = root.querySelector(".pg-tree-list")!;
	const undo = () => key(list, "z", { ctrlKey: true });
	const save = () => root.querySelector<HTMLButtonElement>(".pg-tree-save")!.click();
	return { root, onSave, onOpenSource, pele, row, badge, button, convert, field, change, value, list, undo, save };
}

it("links native rectangles and the outline without rendering or touching the SVG", () => {
	const rect = vi.spyOn(SvgStage.prototype, "userRect").mockReturnValue({ x: 8, y: 6, width: 21, height: 10 });
	const { root, row, field, pele } = setup();
	const svg = root.querySelector("svg.pele")!;
	const before = svg.outerHTML;
	for (const [name, id] of [["Tools", 3], ["Budget", 1]] as const) {
		const target = svg.querySelector('[data-id="' + name + '"] rect')!;
		target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
		expect(row(id).classList.contains("is-selected")).toBe(true);
		expect(field("name").value).toBe(name);
		expect(rect.mock.calls.at(-1)?.[0]).toBe(target);
		expect(root.querySelector(".pg-overlay rect")?.getAttribute("width")).toBe("21");
	}
	expect(field("total").readOnly).toBe(true);
	expect(field("total").value).toBe("100");
	expect(svg.outerHTML).toBe(before);
	expect(pele.render).toHaveBeenCalledOnce();
});

it("applies a grouped decimal once and undoes both badges in one step", () => {
	const { row, change, value, badge, undo, pele } = setup();
	row(2).click();
	change("value", "1,000.25");
	expect(value()).toBe(source.replace("35", "1,000.25"));
	expect([badge(1), badge(2)]).toEqual(["1065.25", "1000.25"]);
	expect(pele.render).toHaveBeenCalledTimes(2);
	undo();
	expect(value()).toBe(source);
	expect(badge(1)).toBe("100");
});

it.each([
	["value", "-1", "42", "42"],
	["className", "bad-name", "hot", "35:::hot"],
])("commits %s once when clearing the inspector synchronously blurs the focused input", (name, bad, good, expected) => {
	const serialize = vi.spyOn(model, "serializeTreemap");
	const { root, row, field, value, undo, pele } = setup();
	row(2).click();
	const input = field(name);
	input.focus();
	const original = input.value;
	input.value = bad;
	input.dispatchEvent(new Event("change"));
	expect(input.value).toBe(original);
	expect(field(name)).toBe(input);
	expect(notice).toHaveBeenCalledOnce();
	expect(serialize).not.toHaveBeenCalled();

	const inspector = root.querySelector<HTMLElement>(".pg-tree-inspector")!;
	const empty = vi.spyOn(inspector, "empty").mockImplementationOnce(() => {
		// Chromium blurs the field while the parent is still removing its children.
		const label = input.parentElement!;
		expect(input.isConnected).toBe(true);
		expect(input.ownerDocument.activeElement).toBe(input);
		input.dispatchEvent(new FocusEvent("blur"));
		inspector.removeChild(label);
		inspector.replaceChildren();
	});
	input.value = good;
	expect(() => input.dispatchEvent(new Event("change"))).not.toThrow();
	expect(empty).toHaveBeenCalledOnce();
	expect(serialize).toHaveBeenCalledOnce();
	expect(pele.render).toHaveBeenCalledTimes(2);
	expect(value()).toBe(source.replace("35", expected));
	undo();
	expect(value()).toBe(source);
});

it("keeps a leaf sibling out of Tab and promotes a leaf with its area in one undo step", () => {
	const { root, row, button, list, value, undo, badge } = setup();
	row(3).click();
	expect(button("indent").disabled).toBe(true);
	key(list, "Tab");
	expect(value()).toBe(source);
	button("child").click();
	root.querySelector<HTMLInputElement>(".pg-tree-row input")!.blur();
	expect(value()).toBe(source.replace(": 65", '\n    "新建节点": 65'));
	expect([badge(1), badge(3), badge(4)]).toEqual(["100", "65", "65"]);
	undo();
	expect(value()).toBe(source);
});

it("allows only childless groups to become leaves, including groups hidden in the SVG", () => {
	const { row, convert, field, value, badge } = setup();
	expect(convert().disabled).toBe(true);
	row(3).click();
	convert().click();
	expect(field("total").value).toBe("0");
	expect(badge(3)).toBe("0");
	expect(convert().disabled).toBe(false);
	convert().click();
	expect(value()).toBe(source.replace("65", "10"));
});

it("suggests declared classes, adds, changes and clears them and passes the draft to source", () => {
	const original = source + "\nclassDef hot fill:red;";
	const { root, field, change, value, onOpenSource } = setup(original);
	expect(field("className").list?.options[0].value).toBe("hot");
	change("className", "hot");
	expect(value()).toBe(original.replace('"Budget"', '"Budget":::hot'));
	change("className", "_other");
	expect(value()).toContain('"Budget":::_other');
	change("className", "");
	expect(value()).toBe(original);
	change("name", "Updated");
	root.querySelector<HTMLButtonElement>(".pg-safety-banner button")!.click();
	expect(onOpenSource).toHaveBeenCalledWith(original.replace("Budget", "Updated"));
});

it.each([
	["name", "a'\"b", "请检查节点文本。"],
	["value", "-1", "请检查节点数值。"],
	["className", "bad-name", "请检查样式类名。"],
])("rejects invalid %s once, retaining a non-contiguous ID and the original value", (name, bad, message) => {
	const parseModel = vi.spyOn(model, "parseTreemap");
	const { root, row, field, change, button, value, pele } = setup();
	row(2).click();
	button("delete").click();
	button("sibling").click();
	root.querySelector<HTMLInputElement>(".pg-tree-row input")!.blur();
	const original = field(name).value;
	const before = value();
	change(name, bad);
	expect(notice.mock.calls).toEqual([[message]]);
	expect(row(4).classList.contains("is-selected")).toBe(true);
	expect(field(name).value).toBe(original);
	expect(value()).toBe(before);
	expect(parseModel).toHaveBeenCalledOnce();
	expect(pele.render).toHaveBeenCalledTimes(3);
});

it("retries anchored rename, then edits the same leaf with F2 and Inspector Enter", () => {
	const { root, list, field, value } = setup();
	root.querySelector('[data-id="Tools"] rect')!.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
	const input = root.querySelector<HTMLInputElement>(".pg-anchored-editor input")!;
	input.value = " ";
	key(input, "Enter");
	expect(notice).not.toHaveBeenCalled();
	expect(input.isConnected).toBe(true);
	input.value = "New";
	key(input, "Enter");
	expect(value()).toBe(source.replace("Tools", "New"));
	key(list, "F2");
	const inline = root.querySelector<HTMLInputElement>(".pg-tree-row input")!;
	inline.value = "Other";
	key(inline, "Enter");
	expect(value()).toBe(source.replace("Tools", "Other"));
	field("name").focus();
	field("name").value = "Final";
	key(field("name"), "Enter");
	expect(value()).toBe(source.replace("Tools", "Final"));
});

it("restores and selects the original name before retrying an anchored rename on a non-contiguous ID", () => {
	const { root, row, button, value, undo, pele } = setup();
	row(2).click();
	button("delete").click();
	button("sibling").click();
	root.querySelector<HTMLInputElement>(".pg-tree-row input")!.blur();
	const before = value();
	const target = root.querySelector('svg.pele [data-id="新建节点"] rect')!;
	target.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
	const input = root.querySelector<HTMLInputElement>(".pg-anchored-editor input")!;
	pele.render.mockClear();
	input.value = "";
	key(input, "Enter");
	expect(root.querySelectorAll(".pg-anchored-error")).toHaveLength(1);
	expect(root.querySelector(".pg-anchored-error")?.textContent).toBe("请检查节点文本。");
	expect(notice).not.toHaveBeenCalled();
	expect(row(4).classList.contains("is-selected")).toBe(true);
	expect(value()).toBe(before);
	expect(pele.render).not.toHaveBeenCalled();
	expect(input.isConnected).toBe(true);
	expect(input.value).toBe("新建节点");
	expect([input.selectionStart, input.selectionEnd]).toEqual([0, input.value.length]);
	input.value = "Updated";
	key(input, "Enter");
	expect(root.querySelector(".pg-anchored-editor")).toBeNull();
	expect(value()).toBe(before.replace("新建节点", "Updated"));
	expect(pele.render).toHaveBeenCalledOnce();
	undo();
	expect(value()).toBe(before);
});

it("skips writes on unchanged save", () => {
	const { save, onSave } = setup();
	save();
	expect(onSave).not.toHaveBeenCalled();
});

it.each(["treemap-beta", "treemap"])("renders a clean empty %s, undoes deletion and saves the empty graph", header => {
	const initial = source.replace("treemap-beta", header);
	const { root, button, value, undo, save, onSave, pele } = setup(initial);
	const removeRoot = () => {
		button("delete").click();
		expect(value()).toBe(header);
		expect(root.querySelector(".pg-stage.pg-stale")).toBeNull();
		const svg = root.querySelector("svg.pele")!;
		expect(svg.querySelectorAll(".pele-node")).toHaveLength(0);
		expect(svg.querySelectorAll("rect")).toHaveLength(0);
	};
	removeRoot();
	undo();
	expect(value()).toBe(initial);
	expect(root.querySelectorAll("svg.pele .pele-node")).toHaveLength(3);
	expect(root.querySelector('svg.pele [data-id="Staff"] rect')).not.toBeNull();
	removeRoot();
	save();
	expect(pele.parse).toHaveBeenCalledWith(header);
	expect(pele.render).toHaveBeenLastCalledWith(header);
	expect(onSave.mock.calls).toEqual([[header]]);
});

it("renders a new first leaf after deleting the last root", () => {
	const { root, button, value } = setup();
	button("delete").click();
	expect(value()).toBe("treemap-beta");
	expect(button("sibling").disabled).toBe(false);
	button("sibling").click();
	expect(value()).toBe('treemap-beta\n"新建节点": 10');
	expect(root.querySelector('svg.pele [data-id="新建节点"] rect')).not.toBeNull();
});

it.each(["parse", "render"])("locks the last good SVG on %s failure in a non-empty draft", failure => {
	const { root, pele } = setup();
	const before = root.querySelector("svg.pele")!;
	const area = root.querySelector("textarea")!;
	if (failure === "render") pele.render.mockImplementationOnce(() => { throw new Error("bad render"); });
	area.value = failure === "parse" ? "treemap-beta\ninvalid" : source.replace("35", "42");
	area.dispatchEvent(new Event("input"));
	area.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
	expect(root.querySelector(".pg-stage.pg-stale svg.pele")).toBe(before);
	expect(root.querySelector<HTMLElement>(".pg-tree-body")!.inert).toBe(true);
});

it.each(["parse", "render"] as const)("keeps CM6 drafts on failed %s and saves on retry", async gate => {
	vi.spyOn(bridge, "loadCm6Runtime").mockReturnValue(testRuntime());
	const { root, pele, onSave, save } = setup();
	key(root, "/", { ctrlKey: true });
	const content = root.querySelector<HTMLElement>(".cm-content")!;
	const view = EditorView.findFromDOM(content)!;
	const draft = source.replace("35", "25");
	view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: draft } });
	pele[gate].mockImplementationOnce(() => { throw new Error("bad"); });
	key(content, "s", { ctrlKey: true });
	expect(onSave).not.toHaveBeenCalled();
	expect(view.state.doc.toString()).toBe(draft);
	save();
	await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith(draft));
	expect(pele.parse).toHaveBeenCalledTimes(2);
	expect(pele.render).toHaveBeenLastCalledWith(draft);
});
