import type { OutlineAction } from "../editor/treeOutline";
import type { TreemapDoc, TreemapNode } from "./types";

export function treemapTotal(node: TreemapNode): number {
	if (node.kind === "leaf") return node.value ?? 0;
	return node.children.reduce((sum, child) => sum + treemapTotal(child), 0);
}

export function validTreemapName(name: string): boolean {
	return !!name.trim() && !/[\r\n]/.test(name) && !(name.includes("'") && name.includes('"'));
}

export function treemapValue(raw: string): number {
	return Number(raw.replace(/,/g, ""));
}

export function validTreemapValue(raw: string): boolean {
	return /^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?|\.\d+)$/.test(raw) && Number.isFinite(treemapValue(raw));
}

export function validTreemapClass(name: string): boolean {
	return !name || /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name);
}

interface Location {
	node: TreemapNode;
	siblings: TreemapNode[];
	index: number;
	parent?: Location;
}

export function locateTreemap(roots: TreemapNode[], id: string, parent?: Location): Location | null {
	for (const [index, node] of roots.entries()) {
		const here = { node, siblings: roots, index, parent };
		if (node.id === id) return here;
		const child = locateTreemap(node.children, id, here);
		if (child) return child;
	}
	return null;
}

function allowed(here: Location | null, empty: boolean, action: OutlineAction): boolean {
	if (!here) return empty && (action === "child" || action === "sibling");
	switch (action) {
		case "up": return here.index > 0;
		case "down": return here.index + 1 < here.siblings.length;
		case "indent": return here.siblings[here.index - 1]?.kind === "section";
		case "outdent": return !!here.parent;
		default: return true;
	}
}

export function canTreemapAction(doc: TreemapDoc, id: string | null, action: OutlineAction): boolean {
	return allowed(id ? locateTreemap(doc.roots, id) : null, !doc.roots.length, action);
}

function changeKind(node: TreemapNode, kind: TreemapNode["kind"]): void {
	node.kind = kind;
	delete node.rawValue;
	if (kind === "leaf") node.value = 10;
	else delete node.value;
}

export function convertTreemapNode(doc: TreemapDoc, id: string, targetKind: TreemapNode["kind"]): string | undefined {
	const node = locateTreemap(doc.roots, id)?.node;
	if (!node || node.kind === targetKind || node.children.length) return undefined;
	changeKind(node, targetKind);
	return id;
}

export function applyTreemapAction(
	doc: TreemapDoc, id: string | null, action: OutlineAction, defaultName: string,
): string | null | undefined {
	const here = id ? locateTreemap(doc.roots, id) : null;
	if (!allowed(here, !doc.roots.length, action)) return undefined;
	if (action === "child" || action === "sibling") {
		if (!validTreemapName(defaultName)) return undefined;
		const child: TreemapNode = {
			id: String(doc.nextId++), kind: "leaf", name: defaultName, value: 10, children: [],
		};
		if (!here) doc.roots.push(child);
		else if (action === "sibling") here.siblings.splice(here.index + 1, 0, child);
		else {
			const { node } = here;
			if (node.kind === "leaf") {
				if (node.value && node.value > 0) {
					child.value = node.value;
					child.rawValue = node.rawValue;
				}
				changeKind(node, "section");
			}
			node.children.push(child);
		}
		return child.id;
	}
	if (!here) return undefined;
	const { node, siblings, index, parent } = here;
	siblings.splice(index, 1);
	if (action === "delete") return siblings[index]?.id ?? siblings[index - 1]?.id ?? parent?.node.id ?? null;
	if (action === "indent") siblings[index - 1].children.push(node);
	else if (action === "outdent" && parent) parent.siblings.splice(parent.index + 1, 0, node);
	else siblings.splice(index + (action === "up" ? -1 : 1), 0, node);
	return node.id;
}
