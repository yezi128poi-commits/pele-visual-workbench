// @vitest-environment jsdom
import { beforeAll, expect, it, vi } from "vitest";
import { TreeOutline } from "../src/editor/treeOutline";
import { installDomHelpers } from "./domHelpers";

beforeAll(installDomHelpers);

it("keeps the legacy trailing slash rule when no extensions are provided", () => {
	const parent = document.body.createDiv();
	const outline = new TreeOutline(parent, {
		roots: () => [{ id: "1", children: [] }], selected: () => "1",
		label: () => "src/", action: vi.fn(), select: vi.fn(), rename: vi.fn(),
	});
	outline.startRename("1");
	expect(parent.querySelector("input")?.value).toBe("src");
	expect(parent.querySelector(".pg-tree-badge")).toBeNull();
	expect(parent.querySelector("button:disabled")).toBeNull();
	parent.remove();
});

it("isolates badge text and edit values, blocking disabled actions through keys and toolbar", () => {
	const parent = document.body.createDiv();
	const roots = [{ id: "a", children: [] }, { id: "b", children: [] }];
	let selected = "a";
	const action = vi.fn();
	const outline = new TreeOutline(parent, {
		roots: () => roots, selected: () => selected,
		label: node => node.id + "/", editValue: () => "literal/",
		badge: node => node.id === "a" ? "<b>10</b>" : null,
		canAction: (key, node) => key !== "delete" || node?.id === "b",
		select: id => { selected = id; outline.highlight(); }, action, rename: vi.fn(),
	});
	const button = parent.querySelector<HTMLButtonElement>('[data-action="delete"]')!;
	expect(button.disabled).toBe(true);
	expect(button.getAttribute("aria-disabled")).toBe("true");
	button.dispatchEvent(new MouseEvent("click"));
	parent.querySelector(".pg-tree-list")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete" }));
	expect(action).not.toHaveBeenCalled();
	expect(parent.querySelectorAll(".pg-tree-badge")).toHaveLength(1);
	expect(parent.querySelector(".pg-tree-badge")!.textContent).toBe("<b>10</b>");
	expect(parent.querySelector("b")).toBeNull();
	outline.startRename("a");
	expect(parent.querySelector("input")?.value).toBe("literal/");
	parent.querySelector("input")!.blur();
	parent.querySelector<HTMLElement>('[data-id="b"]')!.click();
	expect(button.disabled).toBe(false);
	expect(button.getAttribute("aria-disabled")).toBe("false");
	button.click();
	expect(action).toHaveBeenCalledWith("delete");
	parent.remove();
});

it("navigates a forest, folds, reveals, and respects the inline editing boundary", () => {
	const parent = document.body.createDiv();
	const roots = [{ id: "a", children: [{ id: "b", children: [] }] }, { id: "c", children: [] }];
	const rename = vi.fn();
	const action = vi.fn();
	let selected = "a";
	const outline = new TreeOutline(parent, {
		roots: () => roots, label: node => node.id, selected: () => selected,
		select: id => { selected = id; outline.highlight(); }, rename, action,
	});
	const list = parent.querySelector<HTMLElement>(".pg-tree-list")!;
	const key = (target: HTMLElement, key: string, options?: KeyboardEventInit) =>
		target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options }));
	key(list, "ArrowDown");
	expect(selected).toBe("b");
	list.querySelector<HTMLElement>(".pg-tree-toggle")!.click();
	expect(list.querySelectorAll(".pg-tree-row")).toHaveLength(2);
	selected = "b";
	outline.highlight();
	expect(list.querySelectorAll(".pg-tree-row")).toHaveLength(3);
	key(list, "F2");
	const input = list.querySelector("input")!;
	key(input, "Delete");
	key(input, "ArrowUp", { altKey: true });
	key(input, "Tab");
	key(input, "Enter", { isComposing: true });
	expect(action).not.toHaveBeenCalled();
	input.value = "x";
	key(input, "Enter");
	expect(rename).toHaveBeenCalledWith("b", "x");
	key(list, "Enter");
	key(list, "Tab");
	key(list, "Tab", { shiftKey: true });
	key(list, "ArrowUp", { altKey: true });
	key(list, "ArrowDown", { altKey: true });
	key(list, "Delete");
	expect(action.mock.calls.flat()).toEqual(["sibling", "indent", "outdent", "up", "down", "delete"]);
	parent.remove();
});
