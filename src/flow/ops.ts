/**
 * Pure edits on a GraphDoc. Edges are addressed by `key` (duplicate A→B edges
 * are legal Mermaid); nodes by id. Every function mutates `doc` in place and
 * reports whether anything changed, so callers can skip no-op history entries.
 */

import { t } from "../i18n";
import { normalizeDirection } from "./direction";
import type { EdgeStyle, Shape } from "./syntax";
import type { GraphDoc, GraphEdge, GraphGroup, GraphNode, NodeStyle } from "./types";

const node = (doc: GraphDoc, id: string): GraphNode | undefined => doc.nodes.find((n) => n.id === id);
const edge = (doc: GraphDoc, key: number): GraphEdge | undefined => doc.edges.find((e) => e.key === key);

function uniqueId(doc: GraphDoc, prefix: string): string {
	const taken = new Set([...doc.nodes.map((n) => n.id), ...doc.groups.map((g) => g.id)]);
	const base = /^[A-Za-z_][\w-]*$/.test(prefix) ? prefix : "n";
	let index = doc.nodes.length + 1;
	while (taken.has(`${base}${index}`)) index += 1;
	return `${base}${index}`;
}

function groupOfNode(doc: GraphDoc, id: string): GraphGroup | undefined {
	return doc.groups.find((g) => g.members.includes(id));
}

/* ---------------------------------- nodes --------------------------------- */

export function addRoot(doc: GraphDoc, label: string, group?: string): string {
	const id = uniqueId(doc, "n");
	doc.nodes.push({ id, label, shape: "rect" });
	if (group) doc.groups.find((g) => g.id === group)?.members.push(id);
	return id;
}

/** Add a node linked from `parentId`; it joins the parent's subgraph. */
export function addChild(doc: GraphDoc, parentId: string, label: string): string {
	const id = addRoot(doc, label, groupOfNode(doc, parentId)?.id);
	connect(doc, parentId, id);
	return id;
}

/** Add a node next to `siblingId`: same parents, same subgraph. */
export function addSibling(doc: GraphDoc, siblingId: string, label: string): string {
	const id = addRoot(doc, label, groupOfNode(doc, siblingId)?.id);
	for (const parent of doc.edges.filter((e) => e.to === siblingId)) {
		connect(doc, parent.from, id, { style: parent.style, arrow: parent.arrow, bidirectional: parent.bidirectional, head: parent.head });
	}
	return id;
}

export function cloneNode(doc: GraphDoc, id: string): string | null {
	const source = node(doc, id);
	if (!source) return null;
	const copyId = uniqueId(doc, source.id.replace(/\d+$/, "") || "n");
	const copy: GraphNode = { id: copyId, label: `${source.label} ${t("副本")}`, shape: source.shape };
	if (source.style) copy.style = JSON.parse(JSON.stringify(source.style)) as NodeStyle;
	const classes = source.classes?.filter((c) => c !== "internal-link");
	if (classes?.length) copy.classes = classes;
	doc.nodes.push(copy);
	groupOfNode(doc, id)?.members.push(copyId);
	for (const parent of doc.edges.filter((e) => e.to === id)) {
		connect(doc, parent.from, copyId, { style: parent.style, arrow: parent.arrow, bidirectional: parent.bidirectional, head: parent.head });
	}
	return copyId;
}

export function removeNodes(doc: GraphDoc, ids: string[]): boolean {
	const drop = new Set(ids);
	const before = doc.nodes.length;
	doc.nodes = doc.nodes.filter((n) => !drop.has(n.id));
	doc.edges = doc.edges.filter((e) => !drop.has(e.from) && !drop.has(e.to));
	for (const g of doc.groups) g.members = g.members.filter((m) => !drop.has(m));
	return doc.nodes.length !== before;
}

export function renameNode(doc: GraphDoc, id: string, label: string): boolean {
	const n = node(doc, id);
	const next = label.trim();
	if (!n || !next || n.label === next) return false;
	n.label = next;
	return true;
}

export function setShape(doc: GraphDoc, ids: string[], shape: Shape): boolean {
	let changed = false;
	for (const n of doc.nodes) {
		if (ids.includes(n.id) && n.shape !== shape) {
			n.shape = shape;
			changed = true;
		}
	}
	return changed;
}

export function setNodeStyle(doc: GraphDoc, ids: string[], patch: Partial<NodeStyle>): boolean {
	let changed = false;
	for (const id of ids) {
		const n = node(doc, id);
		if (!n) continue;
		const next: NodeStyle = { ...n.style, ...patch };
		for (const key of Object.keys(next) as Array<keyof NodeStyle>) {
			const value = next[key];
			if (value === undefined || value === "" || value === false || (Array.isArray(value) && !value.length)) {
				delete next[key];
			}
		}
		const style = Object.keys(next).length ? next : undefined;
		if (JSON.stringify(style) === JSON.stringify(n.style)) continue;
		if (style) n.style = style;
		else delete n.style;
		changed = true;
	}
	return changed;
}

/** Reset the properties we edit; unknown ones (`font-size` …) stay. */
export function clearNodeStyle(doc: GraphDoc, ids: string[]): boolean {
	return setNodeStyle(doc, ids, { fill: undefined, stroke: undefined, color: undefined, strokeWidth: undefined, dashed: undefined });
}

/** Native Obsidian internal link: node text equals the note name, plus `internal-link`. */
export function setNodeLink(doc: GraphDoc, id: string, noteName: string): boolean {
	const n = node(doc, id);
	const name = noteName.trim();
	if (!n || !name) return false;
	n.label = name;
	n.classes = [...new Set([...(n.classes ?? []), "internal-link"])];
	return true;
}

export function clearNodeLink(doc: GraphDoc, id: string): boolean {
	const n = node(doc, id);
	if (!n?.classes?.includes("internal-link")) return false;
	n.classes = n.classes.filter((c) => c !== "internal-link");
	if (!n.classes.length) delete n.classes;
	return true;
}

/* ---------------------------------- edges --------------------------------- */

export interface EdgeOptions {
	style?: EdgeStyle;
	arrow?: boolean;
	bidirectional?: boolean;
	/** Non-arrow target head (`--x`, `--o`). */
	head?: GraphEdge["head"];
	label?: string;
}

/** Add an edge and return its key; refuses self loops and (by default) duplicates. */
export function connect(doc: GraphDoc, from: string, to: string, options: EdgeOptions = {}, allowDuplicate = false): number | null {
	if (from === to) return null;
	if (!allowDuplicate && doc.edges.some((e) => e.from === from && e.to === to)) return null;
	const created: GraphEdge = {
		key: doc.nextKey++,
		from,
		to,
		style: options.style ?? "solid",
		arrow: options.arrow ?? true,
	};
	if (options.bidirectional) created.bidirectional = true;
	if (options.head) created.head = options.head;
	if (options.label?.trim()) created.label = options.label.trim();
	doc.edges.push(created);
	return created.key;
}

export function removeEdges(doc: GraphDoc, keys: number[]): boolean {
	const before = doc.edges.length;
	doc.edges = doc.edges.filter((e) => !keys.includes(e.key));
	return doc.edges.length !== before;
}

export function reverseEdge(doc: GraphDoc, key: number): boolean {
	const e = edge(doc, key);
	if (!e) return false;
	[e.from, e.to] = [e.to, e.from];
	return true;
}

export function setEdgeStyle(doc: GraphDoc, key: number, style: EdgeStyle): boolean {
	const e = edge(doc, key);
	if (!e || (e.style === style && !e.invisible)) return false;
	e.style = style;
	delete e.invisible;
	return true;
}

export type EdgeHead = "arrow" | "cross" | "circle" | "none";

/** Set the head only; direction (§ bidirectionality) is a separate control. */
export function setEdgeHead(doc: GraphDoc, key: number, head: EdgeHead): boolean {
	const e = edge(doc, key);
	if (!e) return false;
	const current: EdgeHead = e.arrow ? "arrow" : e.head ?? "none";
	if (current === head) return false;
	e.arrow = head === "arrow";
	if (head === "cross" || head === "circle") e.head = head;
	else delete e.head;
	// A headless line has no direction; `<---` would not round-trip as bidirectional.
	if (head === "none") delete e.bidirectional;
	return true;
}

/** Toggle the arrow at both ends without touching the head type. */
export function setEdgeBidirectional(doc: GraphDoc, key: number, both: boolean): boolean {
	const e = edge(doc, key);
	if (!e) return false;
	if (both && !e.arrow && !e.head) return false;
	if (Boolean(e.bidirectional) === both) return false;
	if (both) e.bidirectional = true;
	else delete e.bidirectional;
	return true;
}


export function setEdgeColor(doc: GraphDoc, key: number, color: string | undefined): boolean {
	const e = edge(doc, key);
	if (!e) return false;
	const next = color?.trim() || undefined;
	if (e.color === next) return false;
	if (next) e.color = next;
	else delete e.color;
	return true;
}

export function setEdgeLabel(doc: GraphDoc, key: number, label: string): boolean {
	const e = edge(doc, key);
	if (!e) return false;
	const next = label.trim() || undefined;
	if (e.label === next) return false;
	if (next) e.label = next;
	else delete e.label;
	return true;
}

/* --------------------------------- groups --------------------------------- */

function uniqueGroupId(doc: GraphDoc): string {
	const taken = new Set([...doc.nodes.map((n) => n.id), ...doc.groups.map((g) => g.id)]);
	let i = doc.groups.length + 1;
	while (taken.has(`sg${i}`)) i += 1;
	return `sg${i}`;
}

export function addGroup(doc: GraphDoc, title = t("新泳道")): string {
	const id = uniqueGroupId(doc);
	doc.groups.push({ id, title, members: [] });
	return id;
}

/**
 * Wrap nodes in a new subgraph. Nodes leave their old group; the new group is
 * nested in the old one when every node came from the same group.
 */
export function packSubgraph(doc: GraphDoc, ids: string[], title = t("子图")): string | null {
	const members = ids.filter((id) => node(doc, id));
	if (!members.length) return null;
	const parents = new Set(members.map((id) => groupOfNode(doc, id)?.id ?? ""));
	const id = uniqueGroupId(doc);
	for (const g of doc.groups) g.members = g.members.filter((m) => !members.includes(m));
	const group: GraphGroup = { id, title, members };
	const parent = parents.size === 1 ? [...parents][0] : "";
	if (parent) {
		group.parent = parent;
		doc.groups.find((g) => g.id === parent)?.members.push(id);
	}
	doc.groups.push(group);
	return id;
}

/** Remove a subgraph; its members move to the enclosing subgraph (or top level). */
export function unpackSubgraph(doc: GraphDoc, groupId: string): boolean {
	const group = doc.groups.find((g) => g.id === groupId);
	if (!group) return false;
	const parent = group.parent ? doc.groups.find((g) => g.id === group.parent) : undefined;
	if (parent) {
		parent.members = parent.members.filter((m) => m !== groupId);
		parent.members.push(...group.members);
	}
	for (const child of doc.groups.filter((g) => g.parent === groupId)) {
		if (parent) child.parent = parent.id;
		else delete child.parent;
	}
	doc.groups = doc.groups.filter((g) => g !== group);
	// Edges to the subgraph id would now create a stray node; drop them.
	doc.edges = doc.edges.filter((e) => e.from !== groupId && e.to !== groupId);
	return true;
}

export function renameGroup(doc: GraphDoc, groupId: string, title: string): boolean {
	const group = doc.groups.find((g) => g.id === groupId);
	const next = title.trim();
	if (!group || !next || group.title === next) return false;
	group.title = next;
	return true;
}

export function groupsOf(doc: GraphDoc, id: string): GraphGroup[] {
	return doc.groups.filter((g) => g.members.includes(id));
}

export function setDirection(doc: GraphDoc, direction: string): boolean {
	const next = normalizeDirection(direction);
	if (doc.direction === next) return false;
	doc.direction = next;
	return true;
}

export function setGroupDirection(doc: GraphDoc, id: string, direction: string): boolean {
	const group = doc.groups.find((item) => item.id === id);
	const next = direction ? normalizeDirection(direction) : undefined;
	if (!group || group.direction === next) return false;
	if (next) group.direction = next;
	else delete group.direction;
	return true;
}

export function moveNodesToGroup(doc: GraphDoc, ids: readonly string[], target?: string): boolean {
	const group = doc.groups.find((item) => item.id === target);
	if (target && !group) return false;
	const moving = [...new Set(ids)].filter((id) => node(doc, id) && groupOfNode(doc, id)?.id !== target);
	if (!moving.length) return false;
	for (const item of doc.groups) item.members = item.members.filter((id) => !moving.includes(id));
	group?.members.push(...moving);
	return true;
}

export function canMoveSubgraph(doc: GraphDoc, id: string, target?: string): boolean {
	const group = doc.groups.find((item) => item.id === id);
	if (!group || group.parent === target) return false;
	const visited = new Set([id]);
	let current = target;
	while (current) {
		if (visited.has(current)) return false;
		visited.add(current);
		const parent = doc.groups.find((item) => item.id === current);
		if (!parent) return false;
		current = parent.parent;
	}
	return true;
}

export function moveSubgraph(doc: GraphDoc, id: string, target?: string): boolean {
	if (!canMoveSubgraph(doc, id, target)) return false;
	const group = doc.groups.find((item) => item.id === id)!;
	for (const parent of doc.groups) parent.members = parent.members.filter((member) => member !== id);
	if (target) group.parent = target;
	else delete group.parent;
	doc.groups.find((parent) => parent.id === target)?.members.push(id);
	return true;
}

/** Move nodes one level up: out of their subgraph into the enclosing one (or top level). */
export function moveOutOfGroup(doc: GraphDoc, ids: string[]): boolean {
	let changed = false;
	for (const id of ids) {
		const group = groupOfNode(doc, id);
		if (!group) continue;
		group.members = group.members.filter((m) => m !== id);
		if (group.parent) doc.groups.find((g) => g.id === group.parent)?.members.push(id);
		changed = true;
	}
	return changed;
}
