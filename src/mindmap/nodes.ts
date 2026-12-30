import type { MindDoc, MindNode } from "./types";

let counter = 0;

export function nextId(): string {
	counter += 1;
	return `m${counter}`;
}

export function shiftLine(line: string, from: string, to: string): string {
	if (from.length === 0) return line;
	return line.startsWith(from) ? to + line.slice(from.length) : line;
}

export function shiftSubtree(node: MindNode, from: string, to: string): void {
	if (node.indent.startsWith(from)) node.indent = to + node.indent.slice(from.length);
	node.leading = node.leading.map((line) => shiftLine(line, from, to));
	node.directives = node.directives.map((line) => shiftLine(line, from, to));
	for (const child of node.children) shiftSubtree(child, from, to);
}

export function findParent(doc: MindDoc, id: string): MindNode | null {
	const walk = (node: MindNode): MindNode | null => {
		for (const child of node.children) {
			if (child.id === id) return node;
			const hit = walk(child);
			if (hit) return hit;
		}
		return null;
	};
	return walk(doc.root);
}

export function findNode(doc: MindDoc, id: string): MindNode | null {
	if (doc.root.id === id) return doc.root;
	const walk = (node: MindNode): MindNode | null => {
		for (const child of node.children) {
			if (child.id === id) return child;
			const hit = walk(child);
			if (hit) return hit;
		}
		return null;
	};
	return walk(doc.root);
}

/** 从根到目标节点的路径；找不到时返回 null。 */
export function findPath(node: MindNode, id: string): MindNode[] | null {
	if (node.id === id) return [node];
	for (const child of node.children) {
		const path = findPath(child, id);
		if (path) return [node, ...path];
	}
	return null;
}

export function walkNodes(doc: MindDoc): MindNode[] {
	const out: MindNode[] = [];
	const walk = (node: MindNode): void => {
		out.push(node);
		for (const child of node.children) walk(child);
	};
	walk(doc.root);
	return out;
}

export function freshId(used: Set<string>, cursor: { value: number }): string {
	while (used.has("id" + cursor.value)) cursor.value += 1;
	const id = "id" + cursor.value;
	used.add(id);
	cursor.value += 1;
	return id;
}

export function makeNode(label: string, indent: string): MindNode {
	return { id: nextId(), prefix: "", label, indent, open: "", close: "", extra: "", leading: [], directives: [], children: [] };
}

export function countNodes(doc: MindDoc): number {
	let total = 0;
	const walk = (node: MindNode): void => {
		total += 1;
		for (const child of node.children) walk(child);
	};
	walk(doc.root);
	return total;
}

export function cloneDoc(doc: MindDoc): MindDoc {
	return JSON.parse(JSON.stringify(doc)) as MindDoc;
}
