import type { SiblingDirection } from "../mindmapModel";

/**
 * Alt+↑/↓ 是同级移动快捷键。
 *
 * 只接受单独的 Alt+方向键：带 Ctrl/Meta/Shift 的组合留给系统或其它命令；
 * 按住不放产生的 repeat 事件也忽略，避免一次长按连续移动多个位置、把撤销历史切碎。
 */
export interface SiblingMoveModifiers {
	altKey?: boolean;
	ctrlKey?: boolean;
	metaKey?: boolean;
	shiftKey?: boolean;
	repeat?: boolean;
}

export function siblingMoveDirection(key: string, modifiers: SiblingMoveModifiers): SiblingDirection | null {
	if (!modifiers.altKey || modifiers.ctrlKey || modifiers.metaKey || modifiers.shiftKey || modifiers.repeat) {
		return null;
	}
	if (key === "ArrowUp") return -1;
	if (key === "ArrowDown") return 1;
	return null;
}

export function verticalNavigationDirection(
	key: string,
	value: string,
	selectionStart: number,
	selectionEnd = selectionStart,
): -1 | 1 | null {
	if (selectionStart !== selectionEnd) return null;
	const start = value.lastIndexOf("\n", selectionStart - 1) + 1;
	const end = value.indexOf("\n", selectionStart);
	const lineEnd = end < 0 ? value.length : end;
	if (key === "ArrowUp" && selectionStart <= start) return -1;
	if (key === "ArrowDown" && selectionStart >= lineEnd) return 1;
	return null;
}

export function historyShortcut(
	key: string,
	modifiers: { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean },
	localTextEditPending: boolean,
): "undo" | "redo" | "native" | null {
	if (!(modifiers.ctrlKey || modifiers.metaKey)) return null;
	if (key.toLowerCase() === "z") {
		if (localTextEditPending) return "native";
		return modifiers.shiftKey ? "redo" : "undo";
	}
	if (key.toLowerCase() === "y" && !modifiers.shiftKey) return "redo";
	return null;
}
