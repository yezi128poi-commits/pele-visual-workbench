import { Modal, setIcon } from "obsidian";

/**
 * 三个编辑器（流程图 / 表单 / 通用表单）共用的外壳部件。
 *
 * 目的只有一个：标题、预览头、状态条、底部操作区在各处长得一样、行为一样，
 * 但各类型自己的布局（画布、表格、表单）保持原样。
 */

export type StatusState = "ok" | "warn" | "error";

export interface StatusBar {
	el: HTMLElement;
	set(state: StatusState, text: string): void;
	hide(): void;
}

export interface FooterAction {
	label: string;
	primary?: boolean;
	cls?: string;
	/** 传入 MouseEvent 便于「导出」等操作把菜单锚在按钮旁。 */
	onClick: (event: MouseEvent) => void;
}

/** 标题统一为「Pele 可视化工作台」，右挂一个类型标签；dirty 时标题加一个圆点。 */
export function updateEditorTitle(modal: Modal, chip: string, dirty = false): void {
	modal.titleEl.empty();
	modal.titleEl.setText(dirty ? "Pele 可视化工作台 ●" : "Pele 可视化工作台");
	const tag = modal.titleEl.createSpan({ cls: "pg-chip", text: chip });
	tag.setAttribute("aria-label", chip);
}

export function setEditorTitle(modal: Modal, chip: string): void {
	updateEditorTitle(modal, chip, false);
}

export function createStatusBar(host: HTMLElement): StatusBar {
	const el = host.createDiv({ cls: "pg-status" });
	el.hide();
	return {
		el,
		set(state, text) {
			el.empty();
			el.show();
			el.className = "pg-status";
			el.addClass(`is-${state}`);
			const icon = el.createSpan({ cls: "pg-status-icon" });
			setIcon(icon, state === "ok" ? "check-circle" : state === "warn" ? "info" : "alert-triangle");
			el.createSpan({ cls: "pg-status-text", text });
		},
		hide() {
			el.hide();
			el.empty();
		},
	};
}

export async function withSaving<T>(button: HTMLButtonElement | null | undefined, task: () => T | Promise<T>): Promise<T> {
	if (!button) return task();
	button.classList.add("is-saving");
	button.setAttribute("aria-busy", "true");
	try {
		return await task();
	} finally {
		button.classList.remove("is-saving");
		button.removeAttribute("aria-busy");
	}
}

export function createFooter(host: HTMLElement, actions: FooterAction[]): HTMLElement {
	const foot = host.createDiv({ cls: "pg-footer" });
	for (const action of actions) {
		const btn = foot.createEl("button", { text: action.label });
		if (action.primary) btn.addClass("mod-cta");
		if (action.cls) btn.addClass(action.cls);
		btn.addEventListener("click", action.onClick);
	}
	return foot;
}

export interface PreviewPanel {
	panel: HTMLElement;
	body: HTMLElement;
}

export function createPreviewPanel(host: HTMLElement, label = "预览"): PreviewPanel {
	const panel = host.createDiv({ cls: "pg-preview" });
	const head = panel.createDiv({ cls: "pg-preview-head" });
	head.createSpan({ cls: "pg-preview-label", text: label });
	const body = panel.createDiv({ cls: "pg-preview-body" });
	return { panel, body };
}
