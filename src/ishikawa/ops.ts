import type { OutlineAction } from "../editor/treeOutline";
import type { IshikawaDoc, IshikawaNode } from "./types";

interface Location {
	node: IshikawaNode;
	index: number;
	siblings: IshikawaNode[];
	parent?: Location;
}

export function locateIshikawa(roots: IshikawaNode[], id: string, parent?: Location): Location | null {
	for (const [index, node] of roots.entries()) {
		const here = { node, index, siblings: roots, parent };
		if (node.id === id) return here;
		const nested = locateIshikawa(node.children, id, here);
		if (nested) return nested;
	}
	return null;
}

function allowed(action: OutlineAction, here: Location | null, empty: boolean): boolean {
	if (!here) return empty && (action === "child" || action === "sibling");
	if (action === "child") return true;
	if (!here.parent) return false;
	switch (action) {
		case "indent":
		case "up": return here.index > 0;
		case "down": return here.index + 1 < here.siblings.length;
		case "outdent": return !!here.parent.parent;
		default: return true;
	}
}

export function canIshikawaAction(doc: IshikawaDoc, id: string | null, action: OutlineAction): boolean {
	return allowed(action, id ? locateIshikawa(doc.roots, id) : null, !doc.roots.length);
}

export function validIshikawaText(text: string): boolean {
	return !!text.trim() && !/[\r\n]/.test(text) && !text.trimStart().startsWith("%%");
}

/** Undefined means rejected. A successful operation returns the next selected ID. */
export function applyIshikawaAction(doc: IshikawaDoc, id: string | null, action: OutlineAction, name: string): string | undefined {
	const here = id ? locateIshikawa(doc.roots, id) : null;
	if (!allowed(action, here, !doc.roots.length)) return undefined;
	if (action === "child" || action === "sibling") {
		if (!validIshikawaText(name)) return undefined;
		const created = { id: String(doc.nextId++), text: name.trim(), children: [] };
		if (!here) doc.roots.push(created);
		else if (action === "child") here.node.children.push(created);
		else here.siblings.splice(here.index + 1, 0, created);
		return created.id;
	}
	if (!here?.parent) return undefined;
	const { node, index, parent, siblings } = here;
	siblings.splice(index, 1);
	switch (action) {
		case "delete": return siblings[index]?.id ?? siblings[index - 1]?.id ?? parent.node.id;
		case "outdent": parent.siblings.splice(parent.index + 1, 0, node); break;
		case "indent": siblings[index - 1].children.push(node); break;
		case "up": siblings.splice(index - 1, 0, node); break;
		case "down": siblings.splice(index + 1, 0, node); break;
	}
	return node.id;
}
