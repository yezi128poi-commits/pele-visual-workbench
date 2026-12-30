/** 可视化形状；`none` 表示源码里没有开闭符号。 */
export type MindShape = "none" | "rect" | "rounded" | "circle" | "cloud" | "bang" | "hex";

/** 当前源码形状；`custom` 表示 Pele 能解析、但不是六种规范写法之一。 */
export type MindShapeKey = MindShape | "custom";

export interface MindShapeDef {
	shape: MindShape;
	open: string;
	close: string;
}

export interface MindNode {
	id: string;
	/** 可选的 id 前缀（`前端[前端]` 里的 `前端`）；为空表示没有前缀。 */
	prefix: string;
	label: string;
	indent: string;
	open: string;
	close: string;
	extra: string;
	/** 出现在该节点之前的注释与空行（原样，含缩进）。 */
	leading: string[];
	/**
	 * 节点行之后、子节点之前的附属行：`::icon(...)` / `:::class`，
	 * 以及缩进比本节点更深、贴着本节点的注释与空行。保持原文顺序。
	 */
	directives: string[];
	children: MindNode[];
}

export interface MindDoc {
	/** 原文使用的换行符（`\n` 或 `\r\n`），序列化时原样复用。 */
	eol: string;
	/** `mindmap` 关键字之前的 frontmatter、注释与空行。 */
	prologue: string[];
	/** 原始 `mindmap` 声明行。 */
	keyword?: string;
	/** `mindmap` 关键字之后、第一个节点之前的注释与空行。 */
	header: string[];
	root: MindNode;
	unit: string;
	/** 最后一个节点之后剩下的注释与空行。 */
	trailing: string[];
}

/** 整张图符合哪种官方写法；形状不符合约定时算混合。 */
export type MindmapNotation = "root" | "id" | "mixed";

export type NotationResult = { ok: true; changed: number } | { ok: false; reason: string };

export type MovePosition = "before" | "after";

export interface PasteOutlineResult {
	first: MindNode;
	count: number;
}

/** 预览中定位一个节点所需的信息：Pele 的 data-id 与同名节点的第几次出现。 */
export interface PreviewTarget {
	key: string;
	occurrence: number;
	isRoot: boolean;
}

export type SiblingDirection = -1 | 1;
