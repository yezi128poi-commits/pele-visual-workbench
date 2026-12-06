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
