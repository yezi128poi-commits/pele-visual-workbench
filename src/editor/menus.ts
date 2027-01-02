/** Right-click menus for nodes, edges, subgraphs and the blank canvas. */

import { Menu } from "obsidian";
import { t } from "../i18n";
import { isSwimlaneDoc, SHAPES } from "../model";
import * as ops from "../flow/ops";
import type { Hit } from "./canvas";
import { PALETTES, addLaneNode, edit, editSubgraph, newLane, packSelection, targetNodes, type EditorContext } from "./context";

export function openContextMenu(ctx: EditorContext, hit: Hit, x: number, y: number): void {
	const menu = new Menu();
	if (hit.kind === "node") nodeItems(ctx, menu, hit.id);
	else if (hit.kind === "edge") edgeItems(ctx, menu, hit.key);
	else if (hit.kind === "group") groupItems(ctx, menu, hit.id);
	else blankItems(ctx, menu);
	menu.showAtPosition({ x, y });
}

function nodeItems(ctx: EditorContext, menu: Menu, id: string): void {
	const swimlane = isSwimlaneDoc(ctx.store.doc);
	const packLabel = swimlane ? t("打包为泳道") : t("打包为子图");
	const ids = targetNodes(ctx, id);
	const many = ids.length > 1;
	if (!ctx.store.selectedNodes.includes(id)) ctx.store.select({ kind: "nodes", ids: [id] });

	if (!many) {
		menu.addItem((i) => i.setTitle(t("编辑文字")).setIcon("type").onClick(() => ctx.editText({ kind: "node", id })));
		menu.addItem((i) =>
			i.setTitle(t("添加子节点")).setIcon("git-branch-plus").onClick(() => {
				let child = "";
				edit(ctx, (d) => void (child = ops.addChild(d, id, t("子节点"))));
				ctx.store.select({ kind: "nodes", ids: [child] });
				ctx.editText({ kind: "node", id: child });
			}),
		);
		menu.addItem((i) =>
			i.setTitle(t("添加并列节点")).setIcon("git-branch").onClick(() => {
				let sibling = "";
				edit(ctx, (d) => void (sibling = ops.addSibling(d, id, t("并列节点"))));
				ctx.store.select({ kind: "nodes", ids: [sibling] });
				ctx.editText({ kind: "node", id: sibling });
			}),
		);
		menu.addItem((i) =>
			i.setTitle(t("复制一份")).setIcon("copy").onClick(() => {
				let copy: string | null = null;
				edit(ctx, (d) => void (copy = ops.cloneNode(d, id)));
				if (copy) ctx.store.select({ kind: "nodes", ids: [copy] });
			}),
		);
	}
	menu.addSeparator();
	menu.addItem((i) => {
		i.setTitle(t("形状")).setIcon("shapes");
		const sub = (i as unknown as { setSubmenu?: () => Menu }).setSubmenu?.();
		if (!sub) return;
		for (const shape of SHAPES) {
			sub.addItem((s) => s.setTitle(shape.label).onClick(() => edit(ctx, (d) => ops.setShape(d, ids, shape.shape))));
		}
	});
	menu.addItem((i) => {
		i.setTitle(t("配色")).setIcon("palette");
		const sub = (i as unknown as { setSubmenu?: () => Menu }).setSubmenu?.();
		if (!sub) return;
		for (const p of PALETTES) {
			sub.addItem((s) =>
				s.setTitle(p.name).onClick(() =>
					edit(ctx, (d) => ops.setNodeStyle(d, ids, { fill: p.fill, stroke: p.stroke, color: p.color, strokeWidth: 1.5 })),
				),
			);
		}
		sub.addSeparator();
		sub.addItem((s) => s.setTitle(t("清除样式")).onClick(() => edit(ctx, (d) => ops.clearNodeStyle(d, ids))));
	});
	menu.addSeparator();
	menu.addItem((i) =>
		i
			.setTitle(many ? `${packLabel}（${ids.length}）` : packLabel)
			.setIcon("box-select")
			.onClick(() => packSelection(ctx, ids)),
	);
	const groups = ops.groupsOf(ctx.store.doc, id);
	if (groups.length) {
		menu.addItem((i) =>
			i.setTitle(swimlane ? t("移出泳道") : t("移出子图")).setIcon("log-out").onClick(() =>
				edit(ctx, (d) => ops.moveOutOfGroup(d, ids))),
		);
	}
	menu.addSeparator();
	menu.addItem((i) =>
		i
			.setTitle(many ? `${t("删除所选")}（${ids.length}）` : t("删除节点"))
			.setIcon("trash-2")
			.setWarning?.(true)
			.onClick(() => edit(ctx, (d) => ops.removeNodes(d, ids), { kind: "none" })),
	);
}

function edgeItems(ctx: EditorContext, menu: Menu, key: number): void {
	ctx.store.select({ kind: "edge", key });
	menu.addItem((i) => i.setTitle(t("编辑文字")).setIcon("type").onClick(() => ctx.editText({ kind: "edge", key })));
	menu.addItem((i) => i.setTitle(t("反转方向")).setIcon("arrow-left-right").onClick(() => edit(ctx, (d) => ops.reverseEdge(d, key))));
	menu.addSeparator();
	for (const [style, title] of [
		["solid", t("实线")],
		["dashed", t("虚线")],
		["thick", t("粗线")],
	] as const) {
		menu.addItem((i) => i.setTitle(title).onClick(() => edit(ctx, (d) => ops.setEdgeStyle(d, key, style))));
	}
	menu.addSeparator();
	for (const [head, title] of [
		["arrow", t("箭头端点")],
		["cross", t("叉端")],
		["circle", t("圆端")],
		["none", t("无端点")],
	] as const) {
		menu.addItem((i) => i.setTitle(title).onClick(() => edit(ctx, (d) => ops.setEdgeHead(d, key, head))));
	}
	menu.addSeparator();
	for (const [both, title] of [
		[false, t("单向")],
		[true, t("双向")],
	] as const) {
		menu.addItem((i) => i.setTitle(title).onClick(() => edit(ctx, (d) => ops.setEdgeBidirectional(d, key, both))));
	}
	menu.addSeparator();
	menu.addItem((i) =>
		i.setTitle(t("删除连线")).setIcon("trash-2").setWarning?.(true).onClick(() => edit(ctx, (d) => ops.removeEdges(d, [key]), { kind: "none" })),
	);
}

function groupItems(ctx: EditorContext, menu: Menu, id: string): void {
	const swimlane = isSwimlaneDoc(ctx.store.doc);
	ctx.store.select({ kind: "group", id });
	if (swimlane) {
		menu.addItem((i) => i.setTitle(t("在此泳道新建节点")).setIcon("plus").onClick(() => addLaneNode(ctx, id)));
	}
	menu.addItem((i) => i.setTitle(swimlane ? t("重命名泳道") : t("重命名子图")).setIcon("type").onClick(() => ctx.editText({ kind: "group", id })));
	menu.addItem((i) => i.setTitle(swimlane ? t("取消泳道") : t("取消子图")).setIcon("box").onClick(() =>
		editSubgraph(ctx, (d) => ops.unpackSubgraph(d, id) && { kind: "none" })));
}

function blankItems(ctx: EditorContext, menu: Menu): void {
	menu.addItem((i) =>
		i.setTitle(t("新建节点")).setIcon("plus").onClick(() => {
			let id = "";
			edit(ctx, (d) => void (id = ops.addRoot(d, t("新节点"))));
			ctx.store.select({ kind: "nodes", ids: [id] });
			ctx.editText({ kind: "node", id });
		}),
	);
	if (isSwimlaneDoc(ctx.store.doc)) {
		menu.addItem((i) => i.setTitle(t("新建泳道")).setIcon("rows-3").onClick(() => newLane(ctx)));
	}
	menu.addItem((i) => i.setTitle(t("适配窗口")).setIcon("maximize").onClick(() => ctx.canvas.zoomFit()));
}
