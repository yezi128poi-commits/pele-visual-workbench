// @vitest-environment jsdom
import type { App } from "obsidian";
import { parse, render } from "pele";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { SvgStage } from "../src/editor/svgStage";
import * as model from "../src/ishikawaModel";
import { IshikawaWorkbenchModal } from "../src/ishikawaWorkbenchModal";
import { installDomHelpers } from "./domHelpers";

const notice = vi.hoisted(() => vi.fn());
vi.mock("obsidian", async importOriginal => ({
	...await importOriginal<typeof import("obsidian")>(),
	Notice: notice,
}));

const source = "ishikawa-beta\nRoot\nA\n  X\nB\n  X";
let modal: IshikawaWorkbenchModal;
beforeAll(installDomHelpers);
afterEach(() => {
	modal.onClose();
	notice.mockClear();
	vi.restoreAllMocks();
	document.body.replaceChildren();
});

function setup(text = source) {
	const root = document.body.createDiv();
	const onSave = vi.fn(async (_source: string) => ({ ok: true as const }));
	const onOpenSource = vi.fn();
	const pele = {
		parse: vi.fn(parse),
		render: vi.fn((s: string) => render(s, { measurer: { width: (label, size) => label.length * size * 0.6 } })),
	};
	modal = new IshikawaWorkbenchModal({ source: text, app: {} as App, pele, onSave, onOpenSource });
	Object.assign(modal, {
		modalEl: root, contentEl: root.createDiv(), titleEl: root.createDiv(),
		scope: { register: vi.fn(), unregister: vi.fn() },
	});
	modal.onOpen();
	const button = (action: string) => root.querySelector<HTMLButtonElement>('[data-action="' + action + '"]')!;
	const click = (selector: string) => root.querySelector<HTMLElement>(selector)!.click();
	const select = (id: number) => click('.pg-tree-row[data-id="' + id + '"]');
	const field = () => root.querySelector<HTMLInputElement>(".pg-tree-inspector input")!;
	const role = () => root.querySelector(".pg-outline-role")!.textContent;
	const textValue = () => root.querySelector("textarea")!.value;
	const key = (key: string, options?: KeyboardEventInit) =>
		root.querySelector(".pg-tree-list")!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options }));
	return { root, onSave, onOpenSource, pele, click, button, select, field, role, textValue, key };
}

it("selects, folds and reveals without rendering or touching a Pele node", () => {
	const rect = vi.spyOn(SvgStage.prototype, "userRect").mockReturnValue({ x: 3, y: 10, width: 56, height: 17 });
	const { root, select, role, field, click, pele } = setup();
	const svg = root.querySelector("svg.pele")!;
	const original = svg.outerHTML;
	expect(role()).toBe("鱼头");
	select(2);
	expect(role()).toBe("大骨");
	expect(rect.mock.calls.at(-1)?.[0]).toBe(svg.querySelector('[data-id="A"] rect'));
	expect(root.querySelector(".pg-overlay rect")?.getAttribute("width")).toBe("56");
	click('[data-id="4"] .pg-tree-toggle');
	expect(root.querySelector('.pg-tree-row[data-id="5"]')).toBeNull();
	const cause = svg.querySelector('[data-id="B"] .pele-ishikawa-causes > text')!;
	cause.dispatchEvent(new MouseEvent("click", { bubbles: true }));
	expect(root.querySelector(".pg-tree-row.is-selected")?.getAttribute("data-id")).toBe("5");
	expect(rect.mock.calls.at(-1)?.[0]).toBe(cause);
	expect(role()).toBe("原因");
	field().focus();
	field().blur();
	expect(pele.render).toHaveBeenCalledOnce();
	expect(svg.outerHTML).toBe(original);
});

it("pans from a category shape and suppresses the trailing click after a drag", () => {
	const { root, role, pele } = setup();
	const target = root.querySelector(".pele-ishikawa-category rect")!;
	target.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: 4 }));
	window.dispatchEvent(new MouseEvent("pointermove", { clientX: 23 }));
	window.dispatchEvent(new MouseEvent("pointerup", { clientX: 23 }));
	target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
	expect(root.querySelector<SVGSVGElement>(".pg-overlay")!.style.transform).toContain("19px");
	expect(role()).toBe("鱼头");
	expect(pele.render).toHaveBeenCalledOnce();
});

it("renames only the second matching cause through the anchored editor, in one step", () => {
	const { root, key, textValue, pele } = setup();
	const target = root.querySelector('[data-id="B"] .pele-ishikawa-causes > text')!;
	target.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
	const input = root.querySelector<HTMLInputElement>(".pg-anchored-editor input")!;
	input.value = "Y";
	input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
	expect(textValue()).toBe(source.replace(/X$/, "Y"));
	expect(root.querySelector(".pg-anchored-editor")).toBeNull();
	expect(pele.render).toHaveBeenCalledTimes(2);
	key("z", { ctrlKey: true });
	expect(textValue()).toBe(source);
});

function submitRename(input: HTMLInputElement, text: string) {
	input.value = text;
	input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
}

it("retries an invalid anchored rename on the same non-contiguous ID in one undo step", () => {
	const parseModel = vi.spyOn(model, "parseIshikawa");
	const { root, select, button, textValue, key, pele } = setup();
	select(3);
	button("delete").click();
	select(2);
	button("child").click();
	root.querySelector<HTMLInputElement>(".pg-tree-row input")!.blur();
	const before = textValue();
	expect(before).toBe(source.replace("  X", "  新建节点"));
	const target = root.querySelector('[data-id="A"] .pele-ishikawa-causes > text')!;
	target.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
	const input = root.querySelector<HTMLInputElement>(".pg-anchored-editor input")!;
	submitRename(input, "%% bad");
	expect(root.querySelector(".pg-anchored-error")?.textContent).toBe("请检查节点文本。");
	expect(notice).not.toHaveBeenCalled();
	expect(root.querySelector(".pg-tree-row.is-selected")?.getAttribute("data-id")).toBe("6");
	expect(textValue()).toBe(before);
	expect(parseModel).toHaveBeenCalledOnce();
	expect(pele.render).toHaveBeenCalledTimes(3);
	submitRename(input, "Updated");
	expect(textValue()).toBe(before.replace("新建节点", "Updated"));
	expect(root.querySelector(".pg-anchored-editor")).toBeNull();
	key("z", { ctrlKey: true });
	expect(textValue()).toBe(before);
});

it.each(["change + blur", "Enter"])("restores an invalid inspector rename on %s with one notice", mode => {
	const { root, select, field, role, textValue, pele } = setup();
	select(5);
	const input = field();
	input.focus();
	if (mode === "Enter") submitRename(input, "  ");
	else {
		input.value = "%% bad";
		input.dispatchEvent(new Event("change"));
		input.blur();
	}
	expect(root.querySelector(".pg-tree-row.is-selected")?.getAttribute("data-id")).toBe("5");
	expect(role()).toBe("原因");
	expect(field()).toBe(input);
	expect(input.value).toBe("X");
	expect(textValue()).toBe(source);
	expect(pele.render).toHaveBeenCalledOnce();
	expect(notice.mock.calls).toEqual([["请检查节点文本。"]]);
});

it.each(["%% bad", "  "])("rejects outline rename %j and restores the selected label", text => {
	const { root, select, key, textValue } = setup();
	select(5);
	key("F2");
	submitRename(root.querySelector<HTMLInputElement>(".pg-tree-row input")!, text);
	const row = root.querySelector('.pg-tree-row.is-selected[data-id="5"]');
	expect(row?.querySelector(".pg-tree-name:not([hidden])")?.textContent).toBe("X");
	expect(textValue()).toBe(source);
	expect(notice.mock.calls).toEqual([["请检查节点文本。"]]);
});

it("dismisses the anchored editor before reparsing after a serialization failure", () => {
	const serialize = vi.spyOn(model, "serializeIshikawa");
	const { root, textValue } = setup();
	serialize.mockImplementationOnce(() => { throw new Error("rollback"); });
	root.querySelector(".pele-ishikawa-head")!.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
	submitRename(root.querySelector<HTMLInputElement>(".pg-anchored-editor input")!, "Updated");
	expect(root.querySelector(".pg-anchored-editor")).toBeNull();
	expect(textValue()).toBe(source);
	expect(notice.mock.calls).toEqual([["rollback"]]);
});

it("prevents a second root through the toolbar and keyboard, including category outdent", () => {
	const { button, select, key, textValue, pele } = setup();
	for (const action of ["delete", "up", "down", "indent", "outdent", "sibling"]) {
		expect(button(action).disabled).toBe(true);
		expect(button(action).getAttribute("aria-disabled")).toBe("true");
		button(action).click();
	}
	key("Enter");
	key("Delete");
	key("Tab");
	key("ArrowDown", { altKey: true });
	select(2);
	expect(button("outdent").disabled).toBe(true);
	key("Tab", { shiftKey: true });
	expect(textValue()).toBe(source);
	expect(pele.render).toHaveBeenCalledOnce();
});

it("adds, moves and deletes one branch per history step", () => {
	const { root, select, button, textValue, key } = setup();
	select(2);
	button("child").click();
	root.querySelector<HTMLInputElement>(".pg-tree-row input")!.blur();
	const added = textValue();
	expect(added).toContain("  X\n  新建节点");
	key("ArrowUp", { altKey: true });
	const moved = textValue();
	expect(moved).toContain("  新建节点\n  X");
	key("Delete");
	expect(textValue()).toBe(source);
	for (const previous of [moved, added, source]) {
		key("z", { ctrlKey: true });
		expect(textValue()).toBe(previous);
	}
});

it("commits change + blur once and preserves mixed line endings when switching to source", () => {
	const mixed = "ishikawa-beta\r\nRoot\nA\r\n  X \t\nB";
	const { select, field, key, pele, onOpenSource, click } = setup(mixed);
	select(3);
	const input = field();
	input.focus();
	input.value = "Updated";
	input.dispatchEvent(new Event("change"));
	input.dispatchEvent(new Event("blur"));
	expect(pele.render).toHaveBeenLastCalledWith(mixed.replace("X", "Updated"));
	expect(pele.render).toHaveBeenCalledTimes(2);
	key("z", { ctrlKey: true });
	expect(pele.render).toHaveBeenLastCalledWith(mixed);
	field().focus();
	field().value = "Other";
	click(".pg-source-action");
	expect(onOpenSource).toHaveBeenCalledWith(mixed.replace("Root", "Other"));
});

it("supports the first root from an empty diagram", () => {
	const { button, root, textValue, role } = setup("ishikawa-beta");
	expect(button("child").disabled).toBe(false);
	button("child").click();
	expect(root.querySelector(".pele-ishikawa-head")).toBeTruthy();
	expect(role()).toBe("鱼头");
	expect(textValue()).toBe("ishikawa-beta\n新建节点");
	expect(button("sibling").disabled).toBe(true);
});

it("skips both writing and extra rendering for unchanged input", () => {
	const { click, onSave, pele } = setup(source.replace(/\n/g, "\r\n"));
	click(".pg-tree-save");
	expect(pele.render).toHaveBeenCalledWith(source.replace(/\n/g, "\r\n"));
	expect(pele.render).toHaveBeenCalledOnce();
	expect(pele.parse).not.toHaveBeenCalled();
	expect(onSave).not.toHaveBeenCalled();
});
