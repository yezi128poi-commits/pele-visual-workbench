/**
 * 思维导图（mindmap）的结构模型。
 *
 * 只做一件事：把 `mindmap` 源码解析成一棵树，改完再按原缩进写回去。
 * 节点行上的形状符号（`(( ))`、`( )`、`[ ]`、`{{ }}`、`) (`、`)) ((`）、
 * 可选 id 前缀、`::icon(...)`、`:::class` 都原样保存；改名只替换括号里的标签。
 *
 * 保留策略：注释与空行按“出现在哪个节点之前”记录（`leading`），结尾的挂 `trailing`，
 * 因此未修改时序列化与原文逐字节一致；移动子树时附属行跟着一起缩进。
 * 多个顶层节点不再静默重组，而是抛 `MindmapMultiRootError`，由入口退回源码编辑。
 */

export type {
	MindShape,
	MindShapeKey,
	MindShapeDef,
	MindNode,
	MindDoc,
	MindmapNotation,
	NotationResult,
	MovePosition,
	PasteOutlineResult,
	PreviewTarget,
	SiblingDirection,
} from "./mindmap/types";

export {
	MIND_SHAPES,
	isMarkdownLabel,
	markdownLabelContent,
	nodeLabelText,
	setNodeLabelText,
	nodeShape,
	canSetNodeShape,
	setNodeShape,
} from "./mindmap/labels";

export {
	MINDMAP_NEWLINE,
	detectEol,
	MindmapMultiRootError,
	MindmapUnsupportedError,
	unclosedMultilineLabel,
	isMindmapSource,
	parseMindmap,
} from "./mindmap/parse";

export { serializeMindmap } from "./mindmap/serialize";

export { findParent, findNode, countNodes, cloneDoc } from "./mindmap/nodes";

export { mindmapNotation, canConvertToRoot, toRootNotation, toIdNotation } from "./mindmap/notation";

export {
	canPromoteToRoot,
	promoteToRoot,
	addChild,
	addSibling,
	renameNode,
	removeNode,
	canDuplicateBranch,
	duplicateBranch,
	canMoveNode,
	canMoveNodeRelative,
	moveNodeRelative,
	moveNode,
	indentNode,
	outdentNode,
	canMoveSibling,
	moveSibling,
} from "./mindmap/ops";

export { pasteOutline } from "./mindmap/paste";

export { lastVisibleInSubtree, previewTarget, branchIds, selectionAfterCollapse } from "./mindmap/selection";
