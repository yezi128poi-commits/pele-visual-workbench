import { t } from "../i18n";
import { treemapValue, validTreemapClass, validTreemapName, validTreemapValue } from "./ops";
import { parseTreemap } from "./parse";
import type { TreemapDoc, TreemapNode } from "./types";

interface Row {
	node: TreemapNode;
	depth: number;
}

function flatten(roots: TreemapNode[]): Row[] {
	const rows: Row[] = [];
	function visit(nodes: TreemapNode[], depth: number): void {
		for (const node of nodes) {
			rows.push({ node, depth });
			visit(node.children, depth + 1);
		}
	}
	visit(roots, 0);
	return rows;
}

function failure(): Error {
	return new Error(t("无法保持矩形树图层级，已取消操作。"));
}

function format(node: TreemapNode): string {
	if (!validTreemapName(node.name) || !validTreemapClass(node.className ?? "")) throw failure();
	let quote = node.original?.quote ?? '"';
	if (node.name.includes(quote)) quote = quote === '"' ? "'" : '"';
	let text = quote + node.name + quote;
	if (node.kind === "leaf") {
		if (node.children.length || node.value === undefined || !Number.isFinite(node.value) || node.value < 0) throw failure();
		const token = node.rawValue ?? node.original?.rawValue;
		const number = token && treemapValue(token) === node.value ? token : String(node.value);
		if (!validTreemapValue(number)) throw failure();
		text += (node.original?.separator ?? ": ") + number;
	}
	return node.className ? text + ":::" + node.className : text;
}

// Preserve each untouched prefix unless it would attach to the wrong section.
// The previous open section bounds a sibling from above, its parent from below.
function prefixes(doc: TreemapDoc, rows: Row[], repair: boolean): string[] {
	const sections: string[] = [];
	return rows.map(({ node, depth }) => {
		const old = node.original;
		const parent = depth ? sections[depth - 1] : "";
		let prefix = old?.depth === depth ? old.prefix : depth ? parent + doc.indent : doc.base;
		if (repair) {
			if (depth && prefix.length <= parent.length) prefix = parent + doc.indent;
			if (sections[depth] !== undefined && prefix.length > sections[depth].length) prefix = sections[depth];
		}
		sections.length = depth;
		if (node.kind === "section") sections.push(prefix);
		return prefix;
	});
}

function write(doc: TreemapDoc, rows: Row[], bodies: string[], repair: boolean): string {
	const prefix = prefixes(doc, rows, repair);
	const retained = new Set(rows.map(row => row.node.original?.line));
	const slots = new Set(doc.slots);
	const newline = doc.endings[0] ?? "\n";
	const output: string[] = [];
	let index = 0;
	const append = (ending: string) => {
		output.push(prefix[index] + bodies[index] + ending);
		index++;
	};
	const insertNew = () => {
		while (index < rows.length && !rows[index].node.original) append(newline);
	};
	// Reorder retained nodes within their physical slots. Never move an opaque
	// line with a branch, or split an accessibility block when inserting rows.
	const end = doc.lines.length - Number(doc.source.endsWith("\n"));
	for (let line = 0; line < end; line++) {
		const ending = doc.endings[line] ?? newline;
		if (!slots.has(line)) output.push(doc.lines[line] + ending);
		else if (retained.has(line)) {
			insertNew();
			append(ending);
			insertNew();
		}
	}
	insertNew();
	const text = output.join("");
	return doc.source.endsWith("\n") ? text : text.replace(/\r?\n$/, "");
}

export function serializeTreemap(doc: TreemapDoc): string {
	const rows = flatten(doc.roots);
	const bodies = rows.map(({ node }) => format(node));
	const inPlace = rows.length === doc.slots.length && rows.every(({ node, depth }, i) =>
		node.original?.line === doc.slots[i] && node.original.depth === depth &&
		(node.kind === "leaf") === (node.original.rawValue !== undefined));
	if (inPlace) {
		const lines = doc.lines.slice();
		for (const [i, { node }] of rows.entries()) {
			const old = node.original!;
			lines[old.line] = old.prefix + bodies[i];
		}
		return lines.map((line, i) => line + (doc.endings[i] ?? "")).join("");
	}

	for (const repair of [false, true]) {
		const text = write(doc, rows, bodies, repair);
		const actual = flatten(parseTreemap(text).roots);
		if (actual.length === rows.length && actual.every(({ node, depth }, i) => {
			const expected = rows[i].node;
			return depth === rows[i].depth && node.kind === expected.kind && node.name === expected.name &&
				node.value === expected.value && node.className === (expected.className || undefined);
		})) return text;
	}
	throw failure();
}
