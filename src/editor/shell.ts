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
	title?: string;
	primary?: boolean;
	cls?: string;
	/** 传入 MouseEvent 便于「导出」等操作把菜单锚在按钮旁。 */
	onClick: (event: MouseEvent) => void;
}

/** 标题统一为「Pele 可视化工作台」，右挂一个类型标签；dirty 时标题加一个圆点。 */
export function updateEditorTitle(modal: Modal, chip: string, dirty = false): void {
	modal.titleEl.empty();
	modal.titleEl.setText(t("Pele 可视化工作台") + (dirty ? " ●" : ""));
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
		if (action.title) btn.title = action.title;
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
	preserveScale(svg: SVGSVGElement, anchor?: { x: number; y: number }): void;
	readonly zoom: number;
}

function svgFrame(svg: SVGSVGElement, anchor?: { x: number; y: number }) {
	const [x, y, width, height] = (svg.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
	if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return null;
	return {
		width, height,
		offsetX: anchor ? anchor.x - x - width / 2 : 0,
		offsetY: anchor ? anchor.y - y - height / 2 : 0,
	};
}

export function createPreviewPanel(
	host: HTMLElement,
	label = t("预览"),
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
	const frame = runtime ? panel.createDiv({ cls: "pg-preview-viewport" }) : panel;
	const body = frame.createDiv({ cls: "pg-preview-body" });
	if (!runtime || !zoomValue || !fitButton || !resetButton) return { panel, body };
	body.style.transformOrigin = "center center";

	let zoom = 1;
	let panX = 0;
	let panY = 0;
	let reference: NonNullable<ReturnType<typeof svgFrame>> | null = null;
	let current: { svg: SVGSVGElement; geometry: NonNullable<ReturnType<typeof svgFrame>> } | null = null;
	let drag: { pointerId: number; x: number; y: number; panX: number; panY: number } | null = null;
	let releaseDrag: (() => void) | null = null;
	const update = (): void => {
		body.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
		zoomValue.textContent = `${Math.round(zoom * 100)}%`;
		frame.classList.toggle("is-preview-panning", drag !== null);
	};
	const reset = (): void => {
		zoom = 1;
		panX = 0;
		panY = 0;
		update();
	};
	const clampZoom = (value: number): number => Math.max(0.25, Math.min(4, value));
	const zoomBy = (factor: number): void => {
		const next = clampZoom(zoom * factor);
		const ratio = next / zoom;
		panX *= ratio;
		panY *= ratio;
		zoom = next;
		update();
	};
	const positionStableSvg = (): void => {
		if (!current || !reference) return;
		const { svg, geometry } = current;
		const unit = "var(--pg-preview-unit)";
		svg.style.width = `calc(${geometry.width} * ${unit})`;
		svg.style.height = `calc(${geometry.height} * ${unit})`;
		svg.style.maxWidth = "none";
		svg.style.maxHeight = "none";
		svg.style.translate = `calc(${reference.offsetX - geometry.offsetX} * ${unit}) calc(${reference.offsetY - geometry.offsetY} * ${unit})`;
	};
	const setReference = (geometry: NonNullable<ReturnType<typeof svgFrame>>): void => {
		reference = geometry;
		frame.style.setProperty("--pg-preview-reference-width", String(geometry.width));
		frame.style.setProperty("--pg-preview-reference-height", String(geometry.height));
	};
	const preserveScale: PreviewViewportController["preserveScale"] = (svg, anchor) => {
		const geometry = svgFrame(svg, anchor);
		if (!geometry) return;
		current = { svg, geometry };
		frame.classList.add("is-scale-stable");
		if (!reference) setReference(geometry);
		positionStableSvg();
	};
	const fit = (): void => {
		if (current?.svg.parentElement === body) {
			setReference(current.geometry);
			positionStableSvg();
			reset();
			return;
		}
		const svg = body.querySelector("svg");
		const bounds = svg?.getBoundingClientRect();
		const size = runtime.win.getComputedStyle(body);
		const innerWidth = body.clientWidth - (parseFloat(size.paddingLeft) || 0) - (parseFloat(size.paddingRight) || 0);
		const innerHeight = body.clientHeight - (parseFloat(size.paddingTop) || 0) - (parseFloat(size.paddingBottom) || 0);
		zoom = bounds?.width && bounds.height && innerWidth > 0 && innerHeight > 0
			? clampZoom(zoom * Math.min(innerWidth / bounds.width, innerHeight / bounds.height))
			: 1;
		panX = panY = 0;
		update();
	};
	const onWheel = (event: WheelEvent): void => {
		event.preventDefault();
		zoomBy(Math.exp(-event.deltaY * 0.0015));
	};
	const finishDrag = (): void => releaseDrag?.();
	const onPointerDown = (event: PointerEvent): void => {
		const target = event.target as Element | null;
		if (event.button !== 0 || target?.closest?.("button, a, input, textarea")) return;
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
			update();
		});
		drag = { pointerId, x: event.clientX, y: event.clientY, panX, panY };
		update();
		runtime.win.addEventListener("pointermove", onMove);
		runtime.win.addEventListener("pointerup", onUp);
		runtime.win.addEventListener("pointercancel", onUp);
		runtime.win.addEventListener("blur", finishDrag);
	};
	frame.addEventListener("wheel", onWheel, { passive: false });
	frame.addEventListener("pointerdown", onPointerDown);
	fitButton.addEventListener("click", fit);
	resetButton.addEventListener("click", reset);
	runtime.onDispose(() => {
		frame.removeEventListener("wheel", onWheel);
		frame.removeEventListener("pointerdown", onPointerDown);
		fitButton.removeEventListener("click", fit);
		resetButton.removeEventListener("click", reset);
		finishDrag();
		current = null;
	});
	update();
	return { panel, body, viewport: { fit, reset, zoomBy, preserveScale, get zoom() { return zoom; } } };
}
