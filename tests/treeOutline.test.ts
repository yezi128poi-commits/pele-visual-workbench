// @vitest-environment jsdom
import { beforeAll, expect, it, vi } from "vitest";
import { TreeOutline } from "../src/editor/treeOutline";
import { installDomHelpers } from "./domHelpers";

beforeAll(installDomHelpers);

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
