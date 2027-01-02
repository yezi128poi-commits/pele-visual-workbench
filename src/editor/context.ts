import { Notice, type App } from "obsidian";
import type { EditorStore, Selection } from "./store";
import type { PeleCanvas } from "./canvas";
import { isSwimlaneDoc, SubgraphSourceError, type GraphDoc } from "../model";
import { addGroup, addRoot, packSubgraph } from "../flow/ops";
import { t } from "../i18n";
import { friendlyRendererError } from "../validate";

/** What the panels and menus need from the editor window. */
export interface EditorContext {
	app: App;
	store: EditorStore;
	canvas: PeleCanvas;
	/** Inline text editor over a node / edge / subgraph title. */
	editText(target: { kind: "node"; id: string } | { kind: "edge"; key: number } | { kind: "group"; id: string }): void;
	/** Hand the current draft to the source panel (used for hand-edit conflicts). */
	openSource?(): void;
	validateSubgraph?(source: string): void;
}

export function editSubgraph(ctx: EditorContext, fn: (doc: GraphDoc) => boolean | Selection): boolean {
	if (ctx.store.appearanceIssue) {
		new Notice(ctx.store.appearanceIssue);
		return false;
	}
	try {
		return ctx.store.applySubgraph(fn, ctx.validateSubgraph);
	} catch (error) {
		new Notice(error instanceof SubgraphSourceError
			? t("第 {line} 行附近无法安全改写子图，请改用源码编辑。").replace("{line}", String(error.line))
			: friendlyRendererError(error));
		return false;
	}
}

export function newLane(ctx: EditorContext): void {
	const changed = editSubgraph(ctx, (doc) => ({ kind: "group", id: addGroup(doc) }));
	const selection = ctx.store.selection;
	if (changed && selection.kind === "group") ctx.editText(selection);
}

export function addLaneNode(ctx: EditorContext, id: string): void {
	editSubgraph(ctx, (doc) => {
		if (!doc.groups.some((group) => group.id === id)) return false;
		return { kind: "nodes", ids: [addRoot(doc, t("新节点"), id)] };
	});
}

export function packSelection(ctx: EditorContext, ids: string[]): void {
	let groupId: string | null = null;
	const changed = editSubgraph(ctx, (doc) => {
		groupId = packSubgraph(doc, ids, isSwimlaneDoc(doc) ? t("新泳道") : t("子图"));
		return groupId ? { kind: "group", id: groupId } : false;
	});
	if (changed && groupId) ctx.editText({ kind: "group", id: groupId });
}

/** Shorthand for an edit that also says why nothing happened. */
export function edit(ctx: EditorContext, fn: (doc: GraphDoc) => boolean | void, select?: Selection, noop?: string): boolean {
	const changed = ctx.store.apply(fn, select);
	if (!changed && noop) new Notice(noop);
	return changed;
}

/** The nodes an action should act on: the selection, or the node that was right-clicked. */
export function targetNodes(ctx: EditorContext, fallback?: string): string[] {
	const selected = ctx.store.selectedNodes;
	if (fallback && !selected.includes(fallback)) return [fallback];
	return selected.length ? selected : fallback ? [fallback] : [];
}

export const PALETTES = [
	{ get name() { return t("蓝"); }, fill: "#e7f5ff", stroke: "#1971c2", color: "#0b3d66" },
	{ get name() { return t("绿"); }, fill: "#ebfbee", stroke: "#2f9e44", color: "#1b5e20" },
	{ get name() { return t("橙"); }, fill: "#fff4e6", stroke: "#e67700", color: "#7a3d00" },
	{ get name() { return t("红"); }, fill: "#ffe3e3", stroke: "#e03131", color: "#5c0011" },
	{ get name() { return t("紫"); }, fill: "#f3f0ff", stroke: "#7048e8", color: "#3b1e8f" },
	{ get name() { return t("青"); }, fill: "#e3fafc", stroke: "#0c8599", color: "#0b4f5c" },
	{ get name() { return t("黄"); }, fill: "#fff9db", stroke: "#f08c00", color: "#664d00" },
	{ get name() { return t("灰"); }, fill: "#f8f9fa", stroke: "#868e96", color: "#495057" },
];
