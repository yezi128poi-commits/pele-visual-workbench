import { markdownLabelContent } from "./labels";
import { findNode, findParent, findPath, makeNode, nextId, shiftLine, shiftSubtree } from "./nodes";
import type { MindDoc, MindNode, MovePosition, SiblingDirection } from "./types";

/** 选中节点能否设为根：必须是树里的节点，且不是当前根。 */
export function canPromoteToRoot(doc: MindDoc, id: string): boolean {
	return !!id && doc.root.id !== id && !!findNode(doc, id);
}

/**
 * 把选中节点设为新根，沿根→选中节点的路径反向重挂。
 *
 * 不做“复制一份根”：旧根和路径上的每一级都原样保留，只是父子方向反了。
 * 例如 A→B→C 提升 C，得到 C→B→A（B 的其它子级仍归 B，A 的其它子级仍归 A）。
 * 节点上的注释、`::icon`/`:::class` 与子树顺序跟随节点；最后按旧根缩进和
 * `doc.unit` 重排缩进，避免源码出现非法的同级缩进。
 */
export function promoteToRoot(doc: MindDoc, id: string): boolean {
	const path = findPath(doc.root, id);
	if (!path || path.length < 2) return false;
	const base = doc.root.indent;
	const unit = doc.unit || "  ";
	const indexes: number[] = [];
	for (let index = 0; index < path.length - 1; index += 1) {
		indexes.push(path[index].children.indexOf(path[index + 1]));
	}
	// 先摘掉路径上的边，再从下往上反向接回；indexes 在各自父级内仍然有效。
	for (let index = 0; index < path.length - 1; index += 1) {
		path[index].children.splice(indexes[index], 1);
	}
	for (let index = path.length - 1; index > 0; index -= 1) {
		path[index].children.splice(indexes[index - 1], 0, path[index - 1]);
	}
	doc.root = path[path.length - 1];
	const reindent = (node: MindNode, depth: number, oldIndent: string): void => {
		const next = base + unit.repeat(depth);
		if (next !== oldIndent) {
			node.leading = node.leading.map((line) => shiftLine(line, oldIndent, next));
			node.directives = node.directives.map((line) => shiftLine(line, oldIndent, next));
		}
		node.indent = next;
		for (const child of node.children) reindent(child, depth + 1, child.indent);
	};
	reindent(doc.root, 0, doc.root.indent);
	return true;
}

export function addChild(doc: MindDoc, parentId: string, label = "新节点"): MindNode | null {
	const parent = findNode(doc, parentId);
	if (!parent) return null;
	const node = makeNode(label, parent.indent + (doc.unit || "  "));
	parent.children.push(node);
	return node;
}

export function addSibling(doc: MindDoc, id: string, label = "新节点"): MindNode | null {
	if (doc.root.id === id) return addChild(doc, id, label);
	const parent = findParent(doc, id);
	if (!parent) return null;
	const origin = parent.children.find((child) => child.id === id);
	if (!origin) return null;
	const node = makeNode(label, origin.indent);
	parent.children.splice(parent.children.indexOf(origin) + 1, 0, node);
	return node;
}

export function renameNode(doc: MindDoc, id: string, label: string): boolean {
	const node = findNode(doc, id);
	if (!node) return false;
	node.label = label;
	return true;
}

export function removeNode(doc: MindDoc, id: string): boolean {
	if (doc.root.id === id) return false;
	const parent = findParent(doc, id);
	if (!parent) return false;
	const index = parent.children.findIndex((child) => child.id === id);
	if (index < 0) return false;
	parent.children.splice(index, 1);
	return true;
}

/** 复制分支是否可用；根节点没有“原位置之后”可插入的同级，始终不可用。 */
export function canDuplicateBranch(doc: MindDoc, id: string): boolean {
	return doc.root.id !== id && findNode(doc, id) !== null;
}

function labelWithSuffix(node: MindNode, suffix: string): string {
	const md = markdownLabelContent(node);
	return md === null ? node.label + " " + suffix : '"`' + md + " " + suffix + '`"';
}

function duplicateSubtree(node: MindNode, isRoot: boolean, suffix: string): MindNode {
	const label = isRoot && suffix ? labelWithSuffix(node, suffix) : node.label;
	const copy: MindNode = {
		id: nextId(),
		prefix: node.prefix,
		label,
		indent: node.indent,
		open: node.open,
		close: node.close,
		extra: node.extra,
		// 复制根节点前的注释通常描述原位置（如分区标题）；只保留空行，避免重复注释。
		leading: isRoot ? node.leading.filter((line) => !line.trim()) : node.leading.slice(),
		directives: node.directives.slice(),
		children: node.children.map((child) => duplicateSubtree(child, false, suffix)),
	};
	return copy;
}

/**
 * 复制一个分支（含全部子级），插在原节点之后。
 * 所有节点换新 id；复制根的标签追加 suffix（便于区分，也让预览选中能命中副本）；
 * 复制根前的注释不复制，子树内部附属行与 directives 原样保留。
 */
export function duplicateBranch(doc: MindDoc, id: string, suffix = "副本"): MindNode | null {
	if (!canDuplicateBranch(doc, id)) return null;
	const parent = findParent(doc, id);
	if (!parent) return null;
	const index = parent.children.findIndex((child) => child.id === id);
	if (index < 0) return null;
	const copy = duplicateSubtree(parent.children[index], true, suffix);
	parent.children.splice(index + 1, 0, copy);
	return copy;
}

function isDescendantOf(node: MindNode, targetId: string): boolean {
	for (const child of node.children) {
		if (child.id === targetId) return true;
		if (isDescendantOf(child, targetId)) return true;
	}
	return false;
}

/**
 * 拖拽换父级：把 `id` 变成 `targetId` 的**最后一个子级**，整棵子树跟着缩进。
 * 拒绝：移动根、目标不存在、目标是自己或自己的后代。
 */
export function canMoveNode(doc: MindDoc, id: string, targetId: string): boolean {
	if (doc.root.id === id || id === targetId) return false;
	const node = findNode(doc, id);
	const target = findNode(doc, targetId);
	if (!node || !target) return false;
	return !isDescendantOf(node, targetId);
}

/**
 * 拖到同级位置：把 `id` 放到 `targetId` 的前面或后面，成为它的同级。
 * 拒绝：移动根、目标是根（根没有同级）、目标是自己或自己的后代。
 */
export function canMoveNodeRelative(doc: MindDoc, id: string, targetId: string): boolean {
	if (doc.root.id === id || id === targetId) return false;
	if (doc.root.id === targetId) return false;
	const node = findNode(doc, id);
	const target = findNode(doc, targetId);
	if (!node || !target) return false;
	return !isDescendantOf(node, targetId);
}

export function moveNodeRelative(doc: MindDoc, id: string, targetId: string, position: MovePosition): boolean {
	if (!canMoveNodeRelative(doc, id, targetId)) return false;
	const node = findNode(doc, id) as MindNode;
	const target = findNode(doc, targetId) as MindNode;
	const targetParent = findParent(doc, targetId);
	const parent = findParent(doc, id);
	if (!targetParent || !parent) return false;

	// 已经挨着目标时视为成功但不动，避免无意义的 dirty。
	const at0 = targetParent.children.indexOf(target);
	const neighbor = targetParent.children[at0 + (position === "after" ? 1 : -1)];
	if (neighbor && neighbor.id === id && parent === targetParent) return true;

	parent.children.splice(parent.children.indexOf(node), 1);
	const at = targetParent.children.indexOf(target);
	const insertAt = position === "before" ? at : at + 1;
	if (node.indent !== target.indent) shiftSubtree(node, node.indent, target.indent);
	targetParent.children.splice(insertAt, 0, node);
	return true;
}

export function moveNode(doc: MindDoc, id: string, targetId: string): boolean {
	if (!canMoveNode(doc, id, targetId)) return false;
	const node = findNode(doc, id) as MindNode;
	const target = findNode(doc, targetId) as MindNode;

	const parent = findParent(doc, id);
	if (!parent) return false;
	const index = parent.children.findIndex((child) => child.id === id);
	if (index < 0) return false;
	parent.children.splice(index, 1);

	const from = node.indent;
	const to = target.indent + (doc.unit || "  ");
	if (from !== to) shiftSubtree(node, from, to);
	target.children.push(node);
	return true;
}

/** 降级：成为前一个同级节点的子节点；整棵子树跟着缩进。 */
export function indentNode(doc: MindDoc, id: string): boolean {
	const parent = findParent(doc, id);
	if (!parent) return false;
	const index = parent.children.findIndex((child) => child.id === id);
	if (index <= 0) return false;
	const previous = parent.children[index - 1];
	const node = parent.children.splice(index, 1)[0];
	const from = node.indent;
	const to = previous.indent + (doc.unit || "  ");
	shiftSubtree(node, from, to);
	previous.children.push(node);
	return true;
}

/** 升级：成为父节点的下一个同级；根的子节点无法再升（单根约束）。 */
export function outdentNode(doc: MindDoc, id: string): boolean {
	const parent = findParent(doc, id);
	if (!parent || parent.id === doc.root.id) return false;
	const grand = findParent(doc, parent.id);
	if (!grand) return false;
	const index = parent.children.findIndex((child) => child.id === id);
	if (index < 0) return false;
	const node = parent.children.splice(index, 1)[0];
	shiftSubtree(node, node.indent, parent.indent);
	const at = grand.children.indexOf(parent);
	grand.children.splice(at + 1, 0, node);
	return true;
}

/** 同级上移/下移是否可用；根节点没有同级，始终不可用。 */
export function canMoveSibling(doc: MindDoc, id: string, direction: SiblingDirection): boolean {
	if (doc.root.id === id) return false;
	const parent = findParent(doc, id);
	if (!parent) return false;
	const index = parent.children.findIndex((child) => child.id === id);
	if (index < 0) return false;
	const target = index + direction;
	return target >= 0 && target < parent.children.length;
}

/** 在同一个父级内上移或下移一位，整棵子树跟着移动。 */
export function moveSibling(doc: MindDoc, id: string, direction: SiblingDirection): boolean {
	if (!canMoveSibling(doc, id, direction)) return false;
	const parent = findParent(doc, id);
	if (!parent) return false;
	const index = parent.children.findIndex((child) => child.id === id);
	const target = parent.children[index + direction];
	if (!target) return false;
	return moveNodeRelative(doc, id, target.id, direction < 0 ? "before" : "after");
}
