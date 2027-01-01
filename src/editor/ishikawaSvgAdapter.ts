import type { IshikawaNode } from "../ishikawaModel";

const head = ".pele-ishikawa-head[data-id]";
const category = ".pele-ishikawa-category";
const cause = ".pele-ishikawa-causes > text";
const narrowNode = ".pele-node[data-id]";

function normalize(text: string): string {
	return text.replace(/\s+/g, " ").trim();
}

function causeText(el: SVGElement): string {
	const spans = Array.from(el.querySelectorAll("tspan"));
	return normalize(spans.length ? spans.map(span => span.textContent ?? "").join(" ") : el.textContent ?? "");
}

function preorder(nodes: readonly IshikawaNode[], reverse: boolean): IshikawaNode[] {
	const list: IshikawaNode[] = [];
	function visit(children: readonly IshikawaNode[]): void {
		for (const child of reverse ? [...children].reverse() : children) {
			list.push(child);
			visit(child.children);
		}
	}
	visit(nodes);
	return list;
}

export function ishikawaSvgAdapter(svg: SVGSVGElement, roots: readonly IshikawaNode[]) {
	const root = roots[0];
	if (!root) return null;
	const ids = new Map<Element, string>();
	const targets = new Map<string, SVGElement>();
	function bind(node: IshikawaNode, group: SVGElement, target: SVGElement | null): void {
		ids.set(group, node.id);
		if (target) targets.set(node.id, target);
	}
	const narrow = !!svg.querySelector(".pele-node.pele-ishikawa-head");
	if (narrow) {
		// The narrow renderer flattens the tree. Category markers delimit each
		// preorder run so a missing cause cannot shift the following branches.
		const top = svg.querySelector<SVGGElement>(head);
		if (top?.dataset.id === root.text) bind(root, top, top.querySelector(":scope > rect") ?? top);
		const branches: SVGGElement[][] = [];
		for (const group of Array.from(svg.querySelectorAll<SVGGElement>(".pele-node"))) {
			if (group.matches(category)) branches.push([group]);
			else if (group.matches(".pele-ishikawa-cause")) branches[branches.length - 1]?.push(group);
		}
		for (const [index, bone] of root.children.entries()) {
			const branch = branches[index];
			if (!branch || branch[0].dataset.id !== bone.text) continue;
			bind(bone, branch[0], branch[0].querySelector<SVGElement>(":scope > rect") ?? branch[0].querySelector(".pele-label"));
			const nodes = preorder(bone.children, false);
			const causes = branch.slice(1);
			if (causes.length !== nodes.length || causes.some((el, i) => el.dataset.id !== nodes[i].text)) continue;
			causes.forEach((el, i) => bind(nodes[i], el, el.querySelector(".pele-label") ?? el));
		}
	} else {
		const group = svg.querySelector<SVGGElement>(head);
		if (group?.dataset.id === root.text) bind(root, group, group.querySelector(":scope > path") ?? group);
		const groups = svg.querySelectorAll<SVGGElement>(category);
		for (const [index, bone] of root.children.entries()) {
			const visual = groups[index];
			if (!visual || visual.dataset.id !== bone.text) continue;
			bind(bone, visual, visual.querySelector<SVGElement>(":scope > rect") ?? visual.querySelector(":scope > .pele-label"));
			// Upper bones reverse siblings at every depth, keeping parents before children.
			const nodes = preorder(bone.children, index % 2 === 0);
			const labels = Array.from(visual.querySelectorAll<SVGTextElement>(cause));
			if (labels.length !== nodes.length || labels.some((label, i) => causeText(label) !== normalize(nodes[i].text))) continue;
			labels.forEach((label, i) => bind(nodes[i], label, label));
		}
	}
	if (!ids.size) return null;
	return {
		hit(target: EventTarget | null): string | null {
			const el = target as Element | null;
			if (!el?.closest || !svg.contains(el)) return null;
			// An unbound cause must never fall through to the enclosing category.
			const group = narrow ? el.closest(narrowNode) : el.closest(cause) ?? el.closest(category) ?? el.closest(head);
			return group ? ids.get(group) ?? null : null;
		},
		elementOf(id: string): SVGElement | null {
			return targets.get(id) ?? null;
		},
	};
}
