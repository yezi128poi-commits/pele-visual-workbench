import { leadingEnd } from "../dataModel";
import type { IshikawaDoc, IshikawaNode } from "./types";

export function parseIshikawa(source: string): IshikawaDoc {
	const lines = source.split(/\r?\n/);
	const header = leadingEnd(lines);
	if (!/^ishikawa(?:-beta)?$/i.test(lines[header]?.trim() ?? "")) throw new Error("ishikawa-beta");
	const doc: IshikawaDoc = {
		source, lines, endings: source.match(/\r?\n/g) ?? [], roots: [], slots: [],
		base: "", indent: "    ", nextId: 1, issues: [],
	};
	const stack: Array<{ node: IshikawaNode; level: number }> = [];
	let measured = false;
	for (let line = header + 1; line < lines.length; line++) {
		const raw = lines[line];
		const text = raw.trim();
		if (!text || text.startsWith("%%")) continue;
		const prefix = raw.slice(0, raw.length - raw.trimStart().length);
		const suffix = raw.slice(raw.trimEnd().length);
		let level = 0;
		if (!stack.length) {
			doc.base = prefix;
		} else {
			// Pele counts characters, including a single character for each tab.
			if (doc.baseLevel === undefined) {
				doc.baseLevel = prefix.length;
				doc.base = prefix;
			}
			level = Math.max(prefix.length - doc.baseLevel + 1, 1);
			while (stack.length > 1 && stack[stack.length - 1].level >= level) stack.pop();
			if (!measured && level > 1) {
				doc.indent = prefix.slice(doc.baseLevel);
				measured = true;
			}
		}
		const node: IshikawaNode = {
			id: String(doc.nextId++), text, children: [],
			original: { line, depth: stack.length, prefix, suffix, text },
		};
		const siblings = stack.length ? stack[stack.length - 1].node.children : doc.roots;
		siblings.push(node);
		stack.push({ node, level });
		doc.slots.push(line);
	}
	return doc;
}
