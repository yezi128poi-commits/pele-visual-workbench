import { leadingEnd } from "../dataModel";
import { t } from "../i18n";
import { validIshikawaText } from "./ops";
import { parseIshikawa } from "./parse";
import type { IshikawaDoc, IshikawaNode } from "./types";

interface Row {
	node: IshikawaNode;
	depth: number;
}

function flatten(roots: IshikawaNode[]): Row[] {
	const rows: Row[] = [];
	function visit(nodes: IshikawaNode[], depth: number): void {
		for (const node of nodes) {
			rows.push({ node, depth });
			visit(node.children, depth + 1);
		}
	}
	visit(roots, 0);
	return rows;
}

function write(doc: IshikawaDoc, rows: Row[], repair: Set<string>): string {
	const newline = doc.endings[0] ?? "\n";
	const lines: string[] = [];
	const retained = new Set(rows.map(row => row.node.original?.line));
	const nodeLines = new Set(doc.slots);
	let cursor = 0;
	const copyUntil = (stop: number) => {
		while (cursor < stop) {
			if (!nodeLines.has(cursor)) {
				lines.push(doc.lines[cursor] + (doc.endings[cursor] ?? newline));
			}
			cursor++;
		}
	};
	const end = doc.lines.length - Number(doc.source.endsWith("\n"));
	// Keep comments and other opaque lines in their physical slots, even on deletion.
	const slots = doc.slots.filter(line => retained.has(line));
	let slot = 0;
	let category = "";
	for (const { node, depth } of rows) {
		const old = node.original;
		if (depth === 1) category = node.id;
		if (old) copyUntil(slots[slot++] + 1);
		// Pele requires the first node before blank lines following the header.
		else if (!lines.length) copyUntil(leadingEnd(doc.lines) + 1);
		const prefix = old?.depth === depth && !repair.has(category)
			? old.prefix : doc.base + doc.indent.repeat(Math.max(0, depth - 1));
		const ending = old ? doc.endings[old.line] : undefined;
		lines.push(prefix + node.text + (old?.suffix ?? "") + (ending ?? newline));
	}
	copyUntil(end);
	const text = lines.join("");
	return doc.source.endsWith("\n") ? text : text.replace(/\r?\n$/, "");
}

export function serializeIshikawa(doc: IshikawaDoc): string {
	const rows = flatten(doc.roots);
	const error = () => new Error(t("无法保持鱼骨图层级，已取消操作。"));
	if (doc.roots.length > 1 || (doc.slots.length && !rows.length) ||
		rows.some(({ node }) => !validIshikawaText(node.text))) throw error();
	const same = rows.length === doc.slots.length && rows.every(({ node, depth }, index) =>
		node.original?.line === doc.slots[index] && node.original.depth === depth);
	if (same) {
		if (rows.every(({ node }) => node.text === node.original?.text)) return doc.source;
		const lines = doc.lines.slice();
		for (const { node } of rows) {
			const old = node.original!;
			if (node.text !== old.text) lines[old.line] = old.prefix + node.text + old.suffix;
		}
		return lines.map((line, i) => line + (doc.endings[i] ?? "")).join("");
	}

	// Preorder plus depth uniquely identifies the topology, even with repeated labels.
	const repair = new Set<string>();
	for (let attempt = 0; attempt < 3; attempt++) {
		const text = write(doc, rows, repair);
		const actual = flatten(parseIshikawa(text).roots);
		if (actual.length !== rows.length) throw error();
		let category = "";
		const mismatches = new Set<string>();
		for (const [i, row] of rows.entries()) {
			if (row.depth === 1) category = row.node.id;
			if (actual[i].node.text !== row.node.text) throw error();
			if (actual[i].depth !== row.depth) mismatches.add(category);
		}
		if (!mismatches.size) return text;
		// A new first category may have changed baseLevel for every following branch.
		const first = rows[1]?.node;
		if (attempt === 0 && first?.original && first.original.prefix.length !== doc.baseLevel) repair.add(first.id);
		else for (const id of mismatches) repair.add(id);
	}
	throw error();
}
