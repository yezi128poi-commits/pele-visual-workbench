import type { TreeViewDoc, TreeViewNode } from "./types";

function bodyOf(node: TreeViewNode): string {
	const old = node.original;
	const name = node.name + (node.isDir ? "/" : "");
	if (old && node.className === old.className && node.icon === old.icon && node.comment === old.comment) {
		return name + old.body.slice(old.name.length + Number(old.isDir));
	}
	return name + (node.className ? " :::" + node.className : "") +
		(node.icon ? " icon(" + node.icon + ")" : "") + (node.comment ? " ## " + node.comment : "");
}

export function serializeTreeView(doc: TreeViewDoc): string {
	const entries: Array<{ node: TreeViewNode; depth: number; prefix: string }> = [];
	const visit = (nodes: TreeViewNode[], depth: number, ancestors: string) => {
		nodes.forEach((node, index) => {
			const last = index === nodes.length - 1;
			const old = node.original;
			let prefix = old?.depth === depth ? old.prefix : doc.base + doc.indent.repeat(depth);
			const branch = doc.style === "box" && (depth > 0 || doc.boxRoots);
			if (branch) prefix = ancestors + (last ? "└── " : "├── ");
			entries.push({ node, depth, prefix });
			visit(node.children, depth + 1, branch ? ancestors + (last ? "    " : "│   ") : "");
		});
	};
	visit(doc.roots, 0, "");
	const sameStructure = entries.length === doc.slots.length &&
		entries.every(({ node, depth }, index) => node.id === String(index + 1) && node.original?.depth === depth);
	const rows = entries.map(({ node, prefix }) =>
		(sameStructure && node.original ? node.original.prefix : prefix) + bodyOf(node));
	// Preserve even unrecognized lines when the node that surrounded them was deleted.
	const newline = doc.endings[0] ?? "\n";
	const output: string[] = [];
	let slot = 0;
	const lastSlot = doc.slots[doc.slots.length - 1];
	for (let i = 0; i < doc.lines.length; i++) {
		if (doc.slots[slot] === i) {
			if (slot < rows.length) output.push(rows[slot] + (doc.endings[i] ?? ""));
			slot++;
		} else {
			output.push(doc.lines[i] + (doc.endings[i] ?? ""));
		}
		if (i === lastSlot && rows.length > slot) {
			const extra = rows.slice(slot).join(newline);
			output.push(doc.endings[i] ? extra + newline : newline + extra);
		}
	}
	if (!doc.slots.length && rows.length) {
		if (output[output.length - 1]) output.push(newline);
		output.push(rows.join(newline) + (doc.lines[doc.lines.length - 1] === "" ? newline : ""));
	}
	const text = output.join("");
	return doc.lines[doc.lines.length - 1] === "" ? text : text.replace(/\r?\n$/, "");
}
