import type { TreeViewDoc, TreeViewNode } from "./types";

export interface NodeLocation {
	node: TreeViewNode;
	siblings: TreeViewNode[];
	index: number;
	parent?: NodeLocation;
}

export function locateNode(roots: TreeViewNode[], id: string, parent?: NodeLocation): NodeLocation | null {
	for (let index = 0; index < roots.length; index++) {
		const node = roots[index];
		const here = { node, siblings: roots, index, parent };
		if (node.id === id) return here;
		const child = locateNode(node.children, id, here);
		if (child) return child;
	}
	return null;
}

export type TreeAction = "child" | "sibling" | "up" | "down" | "indent" | "outdent" | "delete";

/** Return the next selection. Undefined means the requested move has no valid destination. */
export function applyTreeAction(doc: TreeViewDoc, id: string | null, action: TreeAction, name: string): string | null | undefined {
	const here = id ? locateNode(doc.roots, id) : null;
	if (action === "child" || action === "sibling") {
		const created: TreeViewNode = {
			id: String(doc.nextId++), name, isDir: false, icon: "", comment: "", className: "", children: [],
		};
		if (!here) doc.roots.push(created);
		else if (action === "child") {
			here.node.isDir = true;
			here.node.children.push(created);
		} else here.siblings.splice(here.index + 1, 0, created);
		return created.id;
	}
	if (!here) return undefined;
	const { node, siblings, index, parent } = here;
	switch (action) {
		case "delete":
			siblings.splice(index, 1);
			return siblings[index]?.id ?? siblings[index - 1]?.id ?? parent?.node.id ?? null;
		case "indent": {
			const previous = siblings[index - 1];
			if (!previous) return undefined;
			previous.isDir = true;
			previous.children.push(...siblings.splice(index, 1));
			break;
		}
		case "outdent":
			if (!parent) return undefined;
			parent.siblings.splice(parent.index + 1, 0, ...siblings.splice(index, 1));
			break;
		case "up":
		case "down": {
			const to = index + (action === "up" ? -1 : 1);
			if (!siblings[to]) return undefined;
			siblings.splice(index, 1);
			siblings.splice(to, 0, node);
			break;
		}
	}
	return node.id;
}
