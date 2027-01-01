import type { Pele } from "../pele";
import { mountSvg } from "../mountSvg";
import type { EditorRuntime } from "./runtime";

export interface SvgStageOptions {
	container: HTMLElement;
	runtime: EditorRuntime;
	pele: Pele;
	source?: string;
	idPrefix?: string;
	onZoom?: (scale: number) => void;
	onGestureCancel?: () => void;
	onBlankClick?: (event: PointerEvent) => void;
}

export interface SvgStageInteractions {
	/** Return true to claim a hit before background panning begins. */
	pointerDown?(event: PointerEvent, target: Element): boolean;
	click?(target: Element): void;
	doubleClick?(target: Element): void;
	keyDown?(event: KeyboardEvent): void;
}

export interface SvgUserRect {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface SvgGestureHandlers {
	move(event: PointerEvent, point: DOMPoint | null): void;
	finish(event: PointerEvent, point: DOMPoint | null): void;
	cancel(): void;
}

/** Mounts the original Pele SVG and keeps a transparent, transformed overlay aligned to it. */
export class SvgStage {
	interactions: SvgStageInteractions = {};
	renderError: unknown = null;
	private release?: () => void;
	private dragged = false;
	readonly root: HTMLDivElement;
	readonly svgSlot: HTMLDivElement;
	readonly overlay: SVGSVGElement;
	private svg: SVGSVGElement | null = null;
	private scale = 1;
	private translateX = 0;
	private translateY = 0;
	private gestureCleanup: (() => void) | null = null;
	private gestureCancel: (() => void) | null = null;
	private disposed = false;
	private hasFit = false;
	private fitTimer?: number;

	constructor(private readonly options: SvgStageOptions) {
		const { container, runtime } = options;
		const doc = container.ownerDocument;
		this.root = doc.createElement("div");
		this.root.className = "pg-stage";
		this.svgSlot = doc.createElement("div");
		this.svgSlot.className = "pg-svg-slot";
		this.overlay = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
		this.overlay.classList.add("pg-overlay");
		this.overlay.style.pointerEvents = "none";
		this.overlay.setAttribute("aria-hidden", "true");
		this.overlay.setAttribute("preserveAspectRatio", "xMidYMid meet");
		this.root.append(this.svgSlot, this.overlay);
		container.append(this.root);
		if (options.source !== undefined) this.render(options.source);
		this.fitWhenSized();
		const onWheel = (event: WheelEvent): void => {
			if (this.gestureCleanup || this.disposed) return;
			event.preventDefault();
			this.zoomBy(event.deltaY < 0 ? 1.12 : 1 / 1.12, event.clientX, event.clientY);
		};
		const onPointerDown = (event: PointerEvent): void => {
			if (this.disposed || event.button !== 0 || this.gestureCleanup) return;
			this.dragged = false;
			const target = this.eventTarget(event);
			if (target && this.interactions.pointerDown?.(event, target)) return;
			if (this.isInteractiveTarget(event.target)) return;
			const startX = event.clientX;
			const startY = event.clientY;
			const baseX = this.translateX;
			const baseY = this.translateY;
			this.beginGesture(event, {
				move: (move) => {
					this.translateX = baseX + move.clientX - startX;
					this.translateY = baseY + move.clientY - startY;
					this.applyTransform();
				},
				finish: (up) => {
					if (Math.hypot(up.clientX - startX, up.clientY - startY) < 3) options.onBlankClick?.(event);
				},
				cancel: () => {
					this.translateX = baseX;
					this.translateY = baseY;
					this.applyTransform();
				},
			});
		};
		const onClick = (event: MouseEvent): void => {
			const target = this.eventTarget(event);
			if (!target || this.dragged || this.hasActiveGesture) return;
			if (event.type === "dblclick") this.interactions.doubleClick?.(target);
			else this.interactions.click?.(target);
		};
		const onKey = (event: KeyboardEvent): void => {
			if (this.currentSvg && !event.defaultPrevented && !event.isComposing) this.interactions.keyDown?.(event);
		};
		this.root.addEventListener("click", onClick);
		this.root.addEventListener("dblclick", onClick);
		this.root.addEventListener("keydown", onKey);
		this.root.addEventListener("wheel", onWheel, { passive: false });
		this.root.addEventListener("pointerdown", onPointerDown);
		this.release = runtime.onDispose(() => {
			this.root.removeEventListener("click", onClick);
			this.root.removeEventListener("dblclick", onClick);
			this.root.removeEventListener("keydown", onKey);
			this.root.removeEventListener("wheel", onWheel);
			this.root.removeEventListener("pointerdown", onPointerDown);
			this.destroy();
		});
	}

	private eventTarget(event: MouseEvent): Element | null {
		const target = event.target;
		return target instanceof this.root.ownerDocument.defaultView!.Element && this.currentSvg?.contains(target) ? target : null;
	}

	get currentSvg(): SVGSVGElement | null {
		return this.root.classList.contains("pg-stale") ? null : this.svg;
	}

	get hasActiveGesture(): boolean {
		return this.gestureCleanup !== null;
	}

	render(source: string): boolean {
		if (this.disposed) return false;
		this.cancelGesture();
		try {
			const { pele, idPrefix } = this.options;
			const output = idPrefix ? pele.render(source, { idPrefix }) : pele.render(source);
			const next = mountSvg(this.svgSlot, output.svg);
			// Pele supplies inline height:auto. Both roots must use the same viewport.
			next.style.width = "100%";
			next.style.height = "100%";
			this.svg = next;
			this.renderError = null;
			this.root.classList.remove("pg-stale");
			this.syncOverlay();
			return true;
		} catch (error) {
			this.markStale(error);
			return false;
		}
	}

	markStale(error: unknown): void {
		this.cancelGesture();
		this.renderError = error;
		this.root.classList.add("pg-stale");
		this.overlay.replaceChildren();
	}

	/** Size and offset both roots together while zooming about the stage origin. */
	setLayerBounds(width: string, height: string, left: string, top: string): void {
		if (!this.currentSvg) return;
		for (const layer of [this.currentSvg, this.overlay]) {
			layer.style.maxWidth = "none";
			layer.style.maxHeight = "none";
			layer.style.width = width;
			layer.style.height = height;
			layer.style.translate = "calc(" + left + ") calc(" + top + ")";
			layer.style.transformOrigin = "calc(-1 * (" + left + ")) calc(-1 * (" + top + "))";
		}
	}

	zoomBy(factor: number, clientX?: number, clientY?: number): void {
		if (!Number.isFinite(factor) || factor <= 0) return;
		const next = Math.min(8, Math.max(0.2, this.scale * factor));
		if (clientX !== undefined && clientY !== undefined) {
			const rect = this.root.getBoundingClientRect();
			const x = clientX - rect.left;
			const y = clientY - rect.top;
			const ratio = next / this.scale;
			this.translateX = x - (x - this.translateX) * ratio;
			this.translateY = y - (y - this.translateY) * ratio;
		}
		this.scale = next;
		this.applyTransform();
	}

	zoomFit(): void {
		this.adjustToViewport();
	}

	zoomReset(): void {
		this.scale = 1;
		this.translateX = 0;
		this.translateY = 0;
		this.applyTransform();
	}

	adjustToViewport(): void {
		this.zoomReset();
		this.hasFit = true;
	}

	fitWhenSized(): void {
		const win = this.options.runtime.win;
		let attempts = 0;
		const fit = (): void => {
			if (this.disposed || this.hasFit) return;
			const rect = this.root.getBoundingClientRect();
			if (rect.width > 0 && rect.height > 0) {
				this.adjustToViewport();
				return;
			}
			if (attempts++ < 60) this.fitTimer = win.setTimeout(fit, 16);
		};
		fit();
	}

	toUser(clientX: number, clientY: number): DOMPoint | null {
		if (!this.svg) return null;
		try {
			const matrix = this.svg.getScreenCTM?.();
			const Point = this.root.ownerDocument.defaultView?.DOMPoint;
			if (!matrix || !Point) return null;
			const point = new Point(clientX, clientY).matrixTransform(matrix.inverse());
			return Number.isFinite(point.x) && Number.isFinite(point.y) ? point : null;
		} catch {
			return null;
		}
	}

	userRect(element: Element): SvgUserRect | null {
		const rect = element.getBoundingClientRect();
		const corners = [
			this.toUser(rect.left, rect.top),
			this.toUser(rect.right, rect.top),
			this.toUser(rect.left, rect.bottom),
			this.toUser(rect.right, rect.bottom),
		];
		if (corners.some((point) => point === null)) return null;
		const points = corners as DOMPoint[];
		const xs = points.map((point) => point.x);
		const ys = points.map((point) => point.y);
		const x = Math.min(...xs);
		const y = Math.min(...ys);
		return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
	}

	beginGesture(event: PointerEvent, handlers: SvgGestureHandlers): boolean {
		if (this.disposed || this.gestureCleanup || event.button !== 0) return false;
		// Capture on the original element so a stationary double click keeps its target.
		const target = event.target instanceof this.root.ownerDocument.defaultView!.Element ? event.target : this.root;
		try { target.setPointerCapture?.(event.pointerId); } catch { /* detached or unsupported pointer capture */ }
		const win = this.options.runtime.win;
		const cleanup = (): void => {
			win.removeEventListener("pointermove", onMove);
			win.removeEventListener("pointerup", onUp);
			win.removeEventListener("pointercancel", onCancel);
			win.removeEventListener("blur", onCancel);
			win.removeEventListener("keydown", onCancelKey, true);
			try { target.releasePointerCapture?.(event.pointerId); } catch { /* capture may already be released */ }
			this.gestureCleanup = null;
			this.gestureCancel = null;
		};
		const onMove = (move: PointerEvent): void => {
			if (move.pointerId !== event.pointerId) return;
			if (Math.hypot(move.clientX - event.clientX, move.clientY - event.clientY) >= 3) this.dragged = true;
			handlers.move(move, this.toUser(move.clientX, move.clientY));
		};
		const onUp = (up: PointerEvent): void => {
			if (up.pointerId !== event.pointerId) return;
			const point = this.toUser(up.clientX, up.clientY);
			cleanup();
			handlers.finish(up, point);
		};
		const onCancel = (cancel?: Event): void => {
			if (cancel && "pointerId" in cancel && cancel.pointerId !== event.pointerId) return;
			cleanup();
			handlers.cancel();
			this.options.onGestureCancel?.();
		};
		const onCancelKey = (key: KeyboardEvent): void => {
			if (key.isComposing || key.defaultPrevented) return;
			if (key.key !== "Escape" && !((key.ctrlKey || key.metaKey) && /^[zy]$/i.test(key.key))) return;
			key.preventDefault();
			key.stopPropagation();
			onCancel();
		};
		win.addEventListener("keydown", onCancelKey, true);
		this.gestureCleanup = cleanup;
		this.gestureCancel = onCancel;
		win.addEventListener("pointermove", onMove);
		win.addEventListener("pointerup", onUp);
		win.addEventListener("pointercancel", onCancel);
		win.addEventListener("blur", onCancel);
		return true;
	}

	cancelGesture(): boolean {
		const cancel = this.gestureCancel;
		if (!cancel) return false;
		cancel();
		return true;
	}

	destroy(): void {
		if (this.disposed) return;
		this.cancelGesture();
		this.disposed = true;
		this.release?.();
		this.interactions = {};
		this.options.runtime.win.clearTimeout(this.fitTimer);
		this.svg = null;
		this.root.remove();
	}

	private syncOverlay(): void {
		if (!this.svg) return;
		const viewBox = this.svg.getAttribute("viewBox");
		if (viewBox) this.overlay.setAttribute("viewBox", viewBox);
		else this.overlay.removeAttribute("viewBox");
		this.overlay.setAttribute("preserveAspectRatio", this.svg.getAttribute("preserveAspectRatio") ?? "xMidYMid meet");
		this.applyTransform();
	}

	private applyTransform(): void {
		const transform = `translate(${this.translateX}px, ${this.translateY}px) scale(${this.scale})`;
		if (this.svg) this.svg.style.transform = transform;
		this.overlay.style.transform = transform;
		this.options.onZoom?.(this.scale);
	}

	private isInteractiveTarget(target: EventTarget | null): boolean {
		return target instanceof this.options.container.ownerDocument.defaultView!.Element &&
			Boolean(target.closest("button, input, textarea, select, a, .pg-overlay, text"));
	}
}
