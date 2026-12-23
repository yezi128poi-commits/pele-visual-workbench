import { Modal, setIcon } from "obsidian";
import { t } from "../i18n";
import type { EditorRuntime } from "./runtime";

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
	viewport?: PreviewViewportController;
}

export interface PreviewViewportController {
	fit(): void;
	reset(): void;
	zoomBy(factor: number): void;
	readonly zoom: number;
}

export function createPreviewPanel(
	host: HTMLElement,
	label = "预览",
	runtime?: EditorRuntime,
): PreviewPanel {
	const panel = host.createDiv({ cls: "pg-preview" });
	const head = panel.createDiv({ cls: "pg-preview-head" });
	head.createSpan({ cls: "pg-preview-label", text: label });
	const zoomValue = runtime
		? head.createSpan({ cls: "pg-preview-zoom-value", text: "100%", attr: { "aria-label": t("缩放比例") } })
		: null;
	const fitButton = runtime
		? head.createEl("button", { cls: "pg-preview-fit", text: t("适配"), attr: { type: "button" } })
		: null;
	const resetButton = runtime
		? head.createEl("button", { cls: "pg-preview-reset", text: t("重置"), attr: { type: "button" } })
		: null;
	const body = panel.createDiv({ cls: "pg-preview-body" });
	if (!runtime || !zoomValue || !fitButton || !resetButton) return { panel, body };
	body.style.transformOrigin = "center center";

	let zoom = 1;
	let panX = 0;
	let panY = 0;
	let drag: { pointerId: number; x: number; y: number; panX: number; panY: number } | null = null;
	let releaseDrag: (() => void) | null = null;
	const update = (): void => {
		body.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
		zoomValue.textContent = `${Math.round(zoom * 100)}%`;
		body.classList.toggle("is-preview-zoomed", zoom !== 1 || panX !== 0 || panY !== 0);
	};
	const reset = (): void => {
		zoom = 1;
		panX = 0;
		panY = 0;
		update();
	};
	const fit = (): void => {
		panX = 0;
		panY = 0;
		update();
	};
	const zoomBy = (factor: number): void => {
		const next = Math.max(0.25, Math.min(4, zoom * factor));
		const ratio = next / zoom;
		panX *= ratio;
		panY *= ratio;
		zoom = next;
		update();
	};
	const onWheel = (event: WheelEvent): void => {
		event.preventDefault();
		zoomBy(Math.exp(-event.deltaY * 0.0015));
	};
	const finishDrag = (): void => releaseDrag?.();
	const onPointerDown = (event: PointerEvent): void => {
		if (event.button !== 0 || (event.target as Element | null)?.closest("button, a, input, textarea")) return;
		event.preventDefault();
		finishDrag();
		const pointerId = event.pointerId;
		const onMove = (next: PointerEvent): void => {
			if (!drag || next.pointerId !== pointerId) return;
			panX = drag.panX + next.clientX - drag.x;
			panY = drag.panY + next.clientY - drag.y;
			update();
		};
		const onUp = (next: PointerEvent): void => {
			if (next.pointerId === pointerId) finishDrag();
		};
		releaseDrag = runtime.onDispose(() => {
			runtime.win.removeEventListener("pointermove", onMove);
			runtime.win.removeEventListener("pointerup", onUp);
			runtime.win.removeEventListener("pointercancel", onUp);
			runtime.win.removeEventListener("blur", finishDrag);
			drag = null;
			releaseDrag = null;
		});
		drag = { pointerId, x: event.clientX, y: event.clientY, panX, panY };
		runtime.win.addEventListener("pointermove", onMove);
		runtime.win.addEventListener("pointerup", onUp);
		runtime.win.addEventListener("pointercancel", onUp);
		runtime.win.addEventListener("blur", finishDrag);
	};
	body.addEventListener("wheel", onWheel, { passive: false });
	body.addEventListener("pointerdown", onPointerDown);
	fitButton.addEventListener("click", fit);
	resetButton.addEventListener("click", reset);
	runtime.onDispose(() => {
		body.removeEventListener("wheel", onWheel);
		body.removeEventListener("pointerdown", onPointerDown);
		fitButton.removeEventListener("click", fit);
		resetButton.removeEventListener("click", reset);
		finishDrag();
	});
	update();
	return { panel, body, viewport: { fit, reset, zoomBy, get zoom() { return zoom; } } };
}
