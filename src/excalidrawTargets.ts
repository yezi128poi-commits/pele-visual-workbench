/**
 * Excalidraw 目标画布枚举。
 *
 * 只做纯结构判断，不 import Obsidian 运行时，便于 jsdom 下单测。
 * 真正的 workspace 读取与插入动作在 excalidrawBridge.ts。
 */

export interface ExcalidrawFileLike {
	path: string;
	basename?: string;
}

export interface ExcalidrawViewLike {
	getViewType?(): string;
	file?: ExcalidrawFileLike | null;
	viewModeEnabled?: boolean;
	/** Excalidraw 2.29.4 的发布入口；旧版可能没有。 */
	addElements?(options: {
		newElements: Array<{ type?: string }>;
		repositionToCursor?: boolean;
		save?: boolean;
		images?: Record<string, unknown>;
		newElementsOnTop?: boolean;
		shouldRestoreElements?: boolean;
		validateBeforePublish?: () => void;
	}): Promise<boolean>;
}

export interface ExcalidrawLeafLike {
	view: ExcalidrawViewLike;
}

export interface ExcalidrawTarget {
	leaf: ExcalidrawLeafLike;
	view: ExcalidrawViewLike;
	path: string;
	/** 画布名，用于成功提示；同名文件在列表里用 path 区分。 */
	label: string;
}

function isWritable(view: ExcalidrawViewLike): boolean {
	return view.viewModeEnabled !== true;
}

/**
 * 同一文件在多个分屏打开时只保留一个；当前 active leaf 优先。
 * 顺序稳定，方便多画布弹窗按用户可见顺序列出。
 */
export function collectExcalidrawTargets(
	leaves: readonly ExcalidrawLeafLike[],
	activeLeaf?: ExcalidrawLeafLike | null,
): ExcalidrawTarget[] {
	const ordered = activeLeaf && leaves.includes(activeLeaf)
		? [activeLeaf, ...leaves.filter((leaf) => leaf !== activeLeaf)]
		: [...leaves];
	const seen = new Set<string>();
	const out: ExcalidrawTarget[] = [];
	for (const leaf of ordered) {
		const view = leaf.view;
		if (!view || view.getViewType?.() !== "excalidraw") continue;
		if (!view.file?.path || !isWritable(view)) continue;
		if (seen.has(view.file.path)) continue;
		seen.add(view.file.path);
		const label = view.file.basename ?? view.file.path.split("/").pop() ?? view.file.path;
		out.push({ leaf, view, path: view.file.path, label });
	}
	return out;
}

/** 写入前复核：同一个 leaf 仍存在、仍是同一文件、仍不是只读模式。 */
export function isTargetUsable(target: ExcalidrawTarget, leaves: readonly ExcalidrawLeafLike[]): boolean {
	if (!leaves.includes(target.leaf)) return false;
	if (target.leaf.view !== target.view) return false;
	if (target.view.file?.path !== target.path) return false;
	return isWritable(target.view);
}

export function sameTarget(a: ExcalidrawTarget, b: ExcalidrawTarget): boolean {
	return a.leaf === b.leaf && a.path === b.path;
}
