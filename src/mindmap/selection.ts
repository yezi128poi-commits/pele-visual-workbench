import { nodeLabelText } from "./labels";
import { findNode } from "./nodes";
import type { MindDoc, MindNode, PreviewTarget } from "./types";

/**
 * 目标节点整棵子树在“全部展开”时的最后一个可见节点。
 * 拖到目标下沿时，落点线要画在这棵子树的末尾，而不是目标自己的下沿；
 * 折叠的子树不再向下展开，所以遇到 collapsed 节点就停在它本身。
 */
export function lastVisibleInSubtree(doc: MindDoc, id: string, collapsed: ReadonlySet<string>): string {
	let last = id;
	const walk = (node: MindNode): void => {
		if (collapsed.has(node.id)) return;
		for (const child of node.children) {
			last = child.id;
			walk(child);
		}
	};
	const start = findNode(doc, id);
	if (start) walk(start);
	return last;
}

/**
 * 复制分支会保留 Mermaid prefix，原节点和副本可能同标签、同 data-id。
 * Pele 仍然按源码前序输出非根节点，因此用“data-id + 同名序号”定位，而不是按标签找第一个。
 */
function previewKey(node: MindNode): string {
	// Pele 的 data-id：有 prefix 用 prefix；没有 prefix 时用标签文本，
	// 多行 Markdown 标签的标签文本是去掉 `["`…`"]` 包装后的内容。
	return node.prefix || nodeLabelText(node);
}

export function previewTarget(doc: MindDoc, id: string): PreviewTarget | null {
	const selected = findNode(doc, id);
	if (!selected) return null;
	const key = previewKey(selected);
	if (selected.id === doc.root.id) return { key, occurrence: 0, isRoot: true };

	let occurrence = 0;
	let found: PreviewTarget | null = null;
	const walk = (node: MindNode, isRoot: boolean): void => {
		if (found) return;
		if (isRoot) {
			for (const child of node.children) walk(child, false);
			return;
		}
		if (node.id === id) {
			found = { key, occurrence, isRoot: false };
			return;
		}
		if (previewKey(node) === key) occurrence += 1;
		for (const child of node.children) walk(child, false);
	};
	walk(doc.root, true);
	return found;
}

/** 有子级的节点 id；默认排除根节点，用于“折叠全部”保留顶层分支可见。 */
export function branchIds(doc: MindDoc, includeRoot = false): string[] {
	const out: string[] = [];
	const walk = (node: MindNode): void => {
		if (node.children.length && (includeRoot || node !== doc.root)) out.push(node.id);
		for (const child of node.children) walk(child);
	};
	walk(doc.root);
	return out;
}

/**
 * 折叠后仍然可见的选中节点：
 * 如果选中节点的祖先被折叠，返回从根往下第一个被折叠的祖先；否则原样返回。
 */
export function selectionAfterCollapse(doc: MindDoc, id: string, collapsed: ReadonlySet<string>): string {
	const path: MindNode[] = [];
	const walk = (node: MindNode): boolean => {
		path.push(node);
		if (node.id === id) return true;
		for (const child of node.children) {
			if (walk(child)) return true;
		}
		path.pop();
		return false;
	};
	if (!walk(doc.root)) return doc.root.id;
	for (let i = 0; i < path.length - 1; i += 1) {
		if (collapsed.has(path[i].id)) return path[i].id;
	}
	return id;
}
