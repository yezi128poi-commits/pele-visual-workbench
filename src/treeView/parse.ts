import { leadingEnd } from "../dataModel";
import type { TreeFields, TreeViewDoc, TreeViewNode } from "./types";

function fieldsOf(body: string): TreeFields | null {
	const commentAt = body.indexOf("##");
	const comment = commentAt < 0 ? "" : body.slice(commentAt + 2).trim();
	let name = (commentAt < 0 ? body : body.slice(0, commentAt)).trim();
	let icon = "";
	let className = "";
	// Decorations can appear in either order. Keep the whole suffix for local renames.
	for (let index = 0; index < 2; index++) {
		const part = /\s+(?::::([\w-]+)|icon\(([^()]+)\))$/.exec(name);
		if (!part) break;
		if (part[1] && !className) className = part[1];
		else if (part[2] && !icon) icon = part[2];
		else return null;
		name = name.slice(0, part.index);
	}
	const isDir = name.endsWith("/");
	if (isDir) name = name.slice(0, -1);
	if (!name || /:::|(?:^|\s)icon\(|^[@{}]|^classDef\b|^style\s|^click\s|^[├└│]/i.test(name)) return null;
	return { name, isDir, comment, icon, className };
}

export function parseTreeView(source: string): TreeViewDoc {
	const lines = source.split(/\r?\n/);
	const header = leadingEnd(lines);
	if (!/^treeview(?:-beta)?$/i.test(lines[header]?.trim() ?? "")) throw new Error("treeView-beta");
	const box = lines.slice(header + 1).some(line => /^[ \t│]*[├└]──/.test(line));
	const doc: TreeViewDoc = {
		roots: [], style: box ? "box" : "indent", boxRoots: false, issues: [], lines, slots: [],
		endings: source.match(/\r?\n/g) ?? [], base: "", indent: "    ", nextId: 1,
	};
	const stack: Array<{ node: TreeViewNode; width: number }> = [];
	let indentKnown = false;
	for (let i = header + 1; i < lines.length; i++) {
		const raw = lines[i];
		if (!raw.trim() || raw.trimStart().startsWith("%%")) continue;
		const branch = /^((?:│   |    )*)[├└]──[ \t]+/.exec(raw);
		const prefix = branch?.[0] ?? raw.match(/^[ \t]*/)?.[0] ?? "";
		const body = raw.slice(prefix.length);
		const fields = fieldsOf(body);
		const width = branch ? branch[1].length + 4 : prefix.replace(/\t/g, "    ").length;
		const rootWidth = doc.boxRoots || (!doc.slots.length && branch) ? 4 : 0;
		if (!fields || (box && !branch && width > 0) || (branch && width > stack.length * 4 + rootWidth)) {
			doc.issues.push({ text: raw, line: i + 1 });
			continue;
		}
		while (stack.length && stack[stack.length - 1].width >= width) stack.pop();
		if (!doc.slots.length) {
			doc.boxRoots = !!branch;
			doc.base = box ? "" : prefix;
		}
		if (!box && !indentKnown && stack.length === 1) {
			doc.indent = prefix.slice(doc.base.length) || "    ";
			indentKnown = true;
		}
		const node: TreeViewNode = {
			...fields, id: String(doc.nextId++), children: [],
			original: { ...fields, prefix, body, depth: stack.length },
		};
		const siblings = stack.length ? stack[stack.length - 1].node.children : doc.roots;
		siblings.push(node);
		stack.push({ node, width });
		doc.slots.push(i);
	}
	return doc;
}
