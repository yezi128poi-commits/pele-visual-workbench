import type { MindDoc, MindNode } from "./types";

function lineOf(node: MindNode): string {
	return node.indent + node.prefix + node.open + node.label + node.close + node.extra;
}

export function serializeMindmap(doc: MindDoc): string {
	const lines: string[] = [...doc.prologue, doc.keyword ?? "mindmap", ...doc.header];
	const walk = (node: MindNode): void => {
		lines.push(...node.leading);
		lines.push(lineOf(node));
		lines.push(...node.directives);
		for (const child of node.children) walk(child);
	};
	walk(doc.root);
	lines.push(...doc.trailing);
	return lines.join(doc.eol);
}
