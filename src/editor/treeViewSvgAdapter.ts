import type { TreeViewNode } from "../treeViewModel";

const selector = "g.pele-node.pele-tree-dir[data-id], g.pele-node.pele-tree-file[data-id]";

/** Pele uses the basename as data-id. Bind DOM identity only after validating the full preorder. */
export function treeViewSvgAdapter(svg: SVGSVGElement, roots: readonly TreeViewNode[]) {
	const nodes: TreeViewNode[] = [];
	function visit(children: readonly TreeViewNode[]) {
		for (const child of children) {
			nodes.push(child);
			visit(child.children);
		}
	}
	visit(roots);
	const elements = Array.from(svg.querySelectorAll<SVGGElement>(selector));
	if (elements.length !== nodes.length) return null;
	const ids = new Map<Element, string>();
	const targets = new Map<string, SVGGElement>();
	for (const [i, element] of elements.entries()) {
		const node = nodes[i];
		if (node.name !== element.dataset.id || node.isDir !== element.classList.contains("pele-tree-dir")) return null;
		ids.set(element, node.id);
		targets.set(node.id, element);
	}
	return {
		hit(target: EventTarget | null) {
			const group = (target as Element | null)?.closest?.(selector);
			return group ? ids.get(group) ?? null : null;
		},
		elementOf(id: string) { return targets.get(id) ?? null; },
	};
}
