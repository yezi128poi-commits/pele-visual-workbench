export type MultilineLabelAction = "newline" | "commit" | "focus" | "move" | "none";

export interface LabelKeyModifiers {
	ctrlKey?: boolean;
	metaKey?: boolean;
	altKey?: boolean;
	shiftKey?: boolean;
}

/**
 * 多行 Markdown 标签编辑框的按键语义。
 *
 * Enter 只换行；Ctrl/Cmd+Enter 提交；Tab 交给浏览器移动到下一个控件；
 * 单独 Alt+↑/↓ 仍可移动同级；输入法组词期间全部交给输入法。
 */
export function multilineLabelAction(key: string, modifiers: LabelKeyModifiers, composing: boolean): MultilineLabelAction {
	if (composing) return "none";
	if (key === "Enter") return modifiers.ctrlKey || modifiers.metaKey ? "commit" : "newline";
	if (key === "Tab") return "focus";
	if (key === "ArrowUp" || key === "ArrowDown") {
		return modifiers.altKey && !modifiers.ctrlKey && !modifiers.metaKey && !modifiers.shiftKey ? "move" : "none";
	}
	return "none";
}
