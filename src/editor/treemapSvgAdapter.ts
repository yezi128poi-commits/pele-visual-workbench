import type { TreemapNode } from "../treemapModel";

export function treemapSvgAdapter(svg: SVGSVGElement, roots: readonly TreemapNode[]) {
	const sections: TreemapNode[] = [];
	const leaves: TreemapNode[] = [];
	const totals = new Map<TreemapNode, number>();
	function measure(node: TreemapNode): number {
		const value = node.value ?? node.children.reduce((sum, child) => sum + measure(child), 0);
		totals.set(node, value);
		return value;
	}
	for (const node of roots) measure(node);
	const visible = (nodes: readonly TreemapNode[]) => nodes.filter(node => totals.get(node)! > 0)
		.sort((a, b) => totals.get(b)! - totals.get(a)!);
	// Pele emits each bucket in breadth-first order, with a stable sort per parent.
	const queue = visible(roots);
	for (let i = 0; i < queue.length; i++) {
		const node = queue[i];
		if (node.kind === "leaf") leaves.push(node);
		else {
			sections.push(node);
			queue.push(...visible(node.children));
		}
	}

	const ids = new Map<Element, string>();
	const anchors = new Map<string, SVGElement>();
	function bind(selector: string, nodes: TreemapNode[]): void {
		const groups = svg.querySelectorAll<SVGGElement>(selector);
		if (groups.length !== nodes.length || nodes.some((node, i) => groups[i].dataset.id !== node.name)) return;
		groups.forEach((group, i) => {
			const id = nodes[i].id;
			ids.set(group, id);
			anchors.set(id, group.querySelector<SVGRectElement>(":scope > rect") ?? group);
		});
	}
	bind(".pele-sections > g.pele-node.pele-section[data-id]", sections);
	bind(".pele-leaves > g.pele-node.pele-leaf[data-id]", leaves);
	if (!ids.size) return null;
	return {
		hit(target: Element): string | null {
			const group = target.closest(".pele-node");
			return group ? ids.get(group) ?? null : null;
		},
		elementOf: (id: string) => anchors.get(id) ?? null,
	};
}
