/** Pele-native flowchart canvas. */
import type { GraphDoc } from "../model";
import { t } from "../i18n";
import { placeFixed } from "./floating";
import { edgeSample, type EdgeSampleSpec } from "./edgePreview";
import { connectDropState } from "./connectTarget";

import type { Pele } from "../pele";

export type { Pele } from "../pele";

export type EdgeChoice = EdgeSampleSpec;

export type Hit =
	| { kind: "node"; id: string }
	| { kind: "edge"; key: number }
	| { kind: "group"; id: string }
	| { kind: "blank" };

export interface CanvasHost {
	/** Plain click / Shift-click / marquee. */
	onSelect(hit: Hit, additive: boolean): void;
	onSelectMany(ids: string[], additive: boolean): void;
	onConnect(from: string, to: string, choice: EdgeChoice): void;
	onContextMenu(hit: Hit, x: number, y: number): void;
	onDoubleClick(hit: Hit): void;
	onZoom?(zoom: number): void;
}
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const MIN_ZOOM = 0.2;
const MAX_ZOOM = 4;
const DRAG_THRESHOLD = 6;

function edgeChoices(): { label: string; choice: EdgeChoice }[] {
	return [
		{ label: t("箭头"), choice: { style: "solid", arrow: true } },
		{ label: t("实线"), choice: { style: "solid", arrow: false } },
		{ label: t("虚线"), choice: { style: "dashed", arrow: true } },
		{ label: t("粗线"), choice: { style: "thick", arrow: true } },
		{
			label: t("双向"),
			choice: { style: "solid", arrow: true, bidirectional: true },
		},
		{
			label: t("叉端"),
			choice: { style: "solid", arrow: false, head: "cross" },
		},
		{
			label: t("圆端"),
			choice: { style: "solid", arrow: false, head: "circle" },
		},
	];
}
function peleEdgeIds(
	doc: GraphDoc,
	order: readonly number[],
): Map<string, number> {
	const byKey = new Map(doc.edges.map((edge) => [edge.key, edge]));
	const seen = new Map<string, number>();
	const ids = new Map<string, number>();
	for (const key of order) {
		const edge = byKey.get(key);
		if (!edge) continue;
		const pair = `${edge.from}\0${edge.to}`;
		const count = seen.get(pair) ?? 0;
		seen.set(pair, count + 1);
		ids.set(`L_${edge.from}_${edge.to}_${count === 0 ? 0 : count + 1}`, key);
	}
	return ids;
}
type Point = { x: number; y: number };
type UserRect = Point & { width: number; height: number };
type ScreenBounds = Pick<DOMRectReadOnly, "left" | "right" | "top" | "bottom">;
type CanvasWindow = Window & {
	DOMParser: typeof DOMParser;
	DOMRect: typeof DOMRect;
	DOMPoint: typeof DOMPoint;
	CSS?: { escape?: (value: string) => string };
};

type Gesture =
	| ({ kind: "pan"; tx: number; ty: number; moved: boolean } & Point)
	| ({ kind: "marquee"; additive: boolean } & Point)
	| ({
			kind: "link";
			from: string;
			moved: boolean;
			target: string | null;
			forbidden: string | null;
	  } & Point);

class PeleCanvasImpl {
	private readonly container: HTMLElement;
	private readonly doc: Document;
	private readonly win: CanvasWindow;
	private readonly host: CanvasHost;
	private readonly pele: Pele;
	private readonly stage: HTMLDivElement;
	private readonly overlay: SVGSVGElement;
	private readonly rubber: SVGPathElement;
	private readonly marquee: SVGRectElement;
	private svg: SVGSVGElement | null = null;
	private gesture: Gesture | null = null;
	private pendingClick: Hit | null = null;
	private edgeIds = new Map<string, number>();
	private groupIds = new Set<string>();
	private edgeMenu: HTMLDivElement | null = null;
	private edgeMenuClose: ((event: PointerEvent) => void) | null = null;
	private disposed = false;
	private fitted = false;
	private zoom = 1;
	private panX = 0;
	private panY = 0;
	private readonly onWheel: (event: WheelEvent) => void;
	private readonly onPointerDown: (event: PointerEvent) => void;
	private readonly onPointerMove: (event: PointerEvent) => void;
	private readonly onPointerUp: (event: PointerEvent) => void;
	private readonly onPointerCancel: () => void;
	private readonly onContextMenu: (event: MouseEvent) => void;
	private readonly onDoubleClick: (event: MouseEvent) => void;
	private capturedPointerId: number | null = null;
	private edgeMenuTimer: number | null = null;
	private fitTimer: number | null = null;

	constructor(container: HTMLElement, host: CanvasHost, pele: Pele) {
		this.container = container;
		this.doc = container.ownerDocument;
		this.win = (this.doc.defaultView ?? window) as CanvasWindow;
		this.host = host;
		this.pele = pele;
		this.onWheel = (event) => {
			if (!this.svg) return;
			event.preventDefault();
			if (event.ctrlKey || event.metaKey || !event.shiftKey) {
				this.zoomBy(
					Math.exp(-event.deltaY * 16e-4),
					event.clientX,
					event.clientY,
				);
			} else {
				this.panX -= event.deltaY || event.deltaX;
				this.applyTransform();
			}
		};
		/* ------------------------------ gesture state ---------------------------
       pan: blank drag, marquee: Shift drag, link: node-to-node drag. */
		this.onPointerDown = (event) => {
			if (event.button !== 0) return;
			this.closeEdgeMenu();
			const hit = this.hitAt(event.clientX, event.clientY, event.target);
			if (hit.kind === "node") {
				this.host.onSelect(hit, event.shiftKey);
				if (!event.shiftKey) {
					this.gesture = {
						kind: "link",
						from: hit.id,
						x: event.clientX,
						y: event.clientY,
						moved: false,
						target: null,
						forbidden: null,
					};
				}
			} else if (hit.kind === "edge") {
				this.host.onSelect(hit, false);
			} else if (event.shiftKey) {
				this.gesture = {
					kind: "marquee",
					x: event.clientX,
					y: event.clientY,
					additive: true,
				};
			} else {
				this.gesture = {
					kind: "pan",
					x: event.clientX,
					y: event.clientY,
					tx: this.panX,
					ty: this.panY,
					moved: false,
				};
				this.pendingClick = hit;
			}
			if (this.gesture && this.stage.setPointerCapture) {
				this.stage.setPointerCapture(event.pointerId);
				this.capturedPointerId = event.pointerId;
			}
			event.preventDefault();
		};
		this.onPointerMove = (event) => {
			const g = this.gesture;
			if (!g) return;
			if (g.kind === "pan") {
				const dx = event.clientX - g.x;
				const dy = event.clientY - g.y;
				if (!g.moved && Math.hypot(dx, dy) > 3) g.moved = true;
				if (g.moved) {
					this.panX = g.tx + dx;
					this.panY = g.ty + dy;
					this.applyTransform();
				}
				return;
			}
			if (g.kind === "marquee") {
				const a = this.toUser(g.x, g.y);
				const b = this.toUser(event.clientX, event.clientY);
				this.marquee.removeClass("is-hidden");
				this.marquee.setAttribute("x", String(Math.min(a.x, b.x)));
				this.marquee.setAttribute("y", String(Math.min(a.y, b.y)));
				this.marquee.setAttribute("width", String(Math.abs(b.x - a.x)));
				this.marquee.setAttribute("height", String(Math.abs(b.y - a.y)));
				return;
			}
			if (
				!g.moved &&
				Math.hypot(event.clientX - g.x, event.clientY - g.y) < DRAG_THRESHOLD
			)
				return;
			g.moved = true;
			const from = this.nodeEl(g.from);
			const box = from ? this.userRect(from) : null;
			if (!box) return;
			const end = this.toUser(event.clientX, event.clientY);
			const start = edgePoint(box, end);
			this.rubber.removeClass("is-hidden");
			this.rubber.setAttribute(
				"d",
				`M ${start.x} ${start.y} L ${end.x} ${end.y}`,
			);
			const under = this.hitAt(event.clientX, event.clientY, null);
			const state = connectDropState(
				g.from,
				under.kind === "node" ? under.id : null,
			);
			const target =
				state === "valid" && under.kind === "node" ? under.id : null;
			const forbidden = state === "forbidden" ? g.from : null;
			if (target !== g.target || forbidden !== g.forbidden) {
				this.nodeEl(g.target)?.removeClass("pg-connect-target");
				this.nodeEl(g.forbidden)?.removeClass("pg-drop-forbidden");
				g.target = target;
				g.forbidden = forbidden;
				this.nodeEl(target)?.addClass("pg-connect-target");
				this.nodeEl(forbidden)?.addClass("pg-drop-forbidden");
				if (forbidden) this.stage.addClass("is-drop-forbidden");
				else this.stage.removeClass("is-drop-forbidden");
			}
		};
		this.onPointerUp = (event) => {
			const g = this.gesture;
			this.gesture = null;
			this.releaseCapture();
			const click = this.pendingClick;
			this.pendingClick = null;
			if (!g) return;
			if (g.kind === "pan") {
				if (!g.moved && click) this.host.onSelect(click, false);
				return;
			}
			if (g.kind === "marquee") {
				this.marquee.addClass("is-hidden");
				const a = this.toUser(g.x, g.y);
				const b = this.toUser(event.clientX, event.clientY);
				const x1 = Math.min(a.x, b.x);
				const x2 = Math.max(a.x, b.x);
				const y1 = Math.min(a.y, b.y);
				const y2 = Math.max(a.y, b.y);
				if (!this.svg || x2 - x1 < 4 || y2 - y1 < 4) return;
				const hits: string[] = [];
				for (const node2 of Array.from(
					this.svg.querySelectorAll("g.pele-node[data-id]"),
				)) {
					const box = this.userRect(node2);
					if (!box) continue;
					const cx = box.x + box.width / 2;
					const cy = box.y + box.height / 2;
					if (cx >= x1 && cx <= x2 && cy >= y1 && cy <= y2)
						hits.push(node2.getAttribute("data-id") ?? "");
				}
				this.host.onSelectMany(hits.filter(Boolean), g.additive);
				return;
			}
			this.rubber.addClass("is-hidden");
			this.nodeEl(g.target)?.removeClass("pg-connect-target");
			this.nodeEl(g.forbidden)?.removeClass("pg-drop-forbidden");
			this.stage.removeClass("is-drop-forbidden");
			if (g.moved && g.target)
				this.openEdgeMenu(g.from, g.target, event.clientX, event.clientY);
		};
		this.onPointerCancel = () => {
			this.gesture = null;
			this.releaseCapture();
			this.pendingClick = null;
			this.rubber.addClass("is-hidden");
			this.marquee.addClass("is-hidden");
			this.svg
				?.querySelectorAll(".pg-connect-target")
				.forEach((el) => el.removeClass("pg-connect-target"));
			this.svg
				?.querySelectorAll(".pg-drop-forbidden")
				.forEach((el) => el.removeClass("pg-drop-forbidden"));
			this.stage.removeClass("is-drop-forbidden");
		};
		this.onContextMenu = (event) => {
			event.preventDefault();
			this.host.onContextMenu(
				this.hitAt(event.clientX, event.clientY, event.target),
				event.clientX,
				event.clientY,
			);
		};
		this.onDoubleClick = (event) => {
			event.preventDefault();
			this.host.onDoubleClick(
				this.hitAt(event.clientX, event.clientY, event.target),
			);
		};
		this.container.addClass("pg-canvas");
		this.stage = this.container.createDiv({ cls: "pg-stage" });
		this.overlay = this.doc.createElementNS(SVG_NAMESPACE, "svg");
		this.overlay.addClass("pg-overlay", "is-hidden");
		this.rubber = this.doc.createElementNS(SVG_NAMESPACE, "path");
		this.rubber.addClass("pg-rubber", "is-hidden");
		this.marquee = this.doc.createElementNS(SVG_NAMESPACE, "rect");
		this.marquee.addClass("pg-marquee", "is-hidden");
		this.overlay.append(this.marquee, this.rubber);
		this.stage.appendChild(this.overlay);
		this.stage.addEventListener("pointerdown", this.onPointerDown);
		this.stage.addEventListener("pointermove", this.onPointerMove);
		this.stage.addEventListener("pointerup", this.onPointerUp);
		this.stage.addEventListener("pointercancel", this.onPointerCancel);
		this.stage.addEventListener("contextmenu", this.onContextMenu);
		this.stage.addEventListener("dblclick", this.onDoubleClick);
		this.container.addEventListener("wheel", this.onWheel, { passive: false });
	}
	/** Current Pele SVG (for export). */
	get svgElement() {
		return this.svg;
	}
	/** Cancel the current pointer gesture without changing the current selection. */
	cancelGesture(): boolean {
		if (!this.gesture) return false;
		this.onPointerCancel();
		return true;
	}
	dispose() {
		if (this.disposed) return;
		this.disposed = true;
		this.stage.removeEventListener("pointerdown", this.onPointerDown);
		this.stage.removeEventListener("pointermove", this.onPointerMove);
		this.stage.removeEventListener("pointerup", this.onPointerUp);
		this.stage.removeEventListener("pointercancel", this.onPointerCancel);
		this.stage.removeEventListener("contextmenu", this.onContextMenu);
		this.stage.removeEventListener("dblclick", this.onDoubleClick);
		this.onPointerCancel();
		this.closeEdgeMenu();
		if (this.fitTimer !== null) this.win.clearTimeout(this.fitTimer);
		this.fitTimer = null;
		this.container.removeEventListener("wheel", this.onWheel);
		this.container.empty();
	}
	private releaseCapture(): void {
		const id = this.capturedPointerId;
		this.capturedPointerId = null;
		if (id !== null && this.stage.hasPointerCapture?.(id))
			this.stage.releasePointerCapture(id);
	}
	/**
	 * Render `source`. Returns false when Pele rejects it; the previous picture
	 * stays (dimmed) so the user keeps their bearings while typing.
	 */
	render(source: string, doc: GraphDoc, edgeOrder: readonly number[]): boolean {
		if (this.disposed) return false;
		this.groupIds = new Set(doc.groups.map((group) => group.id));
		let markup = "";
		try {
			markup = this.pele.render(source, {
				idPrefix: "pg",
				autoDirection: false,
			}).svg;
		} catch {
			markup = "";
		}
		const parsed = markup
			? new this.win.DOMParser().parseFromString(markup, "image/svg+xml")
			: null;
		const next = parsed?.querySelector("svg");
		if (!next || parsed?.querySelector("parsererror")) {
			this.stage.addClass("pg-stale");
			return false;
		}
		this.stage.removeClass("pg-stale");
		this.stage.querySelector("svg.pele")?.remove();
		this.stage.insertAdjacentElement(
			"afterbegin",
			this.doc.importNode(next, true),
		);
		this.svg = this.stage.querySelector("svg.pele");
		if (!this.svg) return false;
		this.svg.addClass("pg-svg");
		const box = this.viewBox();
		if (!box) return false;
		this.svg.setCssStyles({
			maxWidth: "none",
			width: `${box.width || 1}px`,
			height: `${box.height || 1}px`,
		});
		this.edgeIds = peleEdgeIds(doc, edgeOrder);
		this.addEdgeHitAreas();
		this.overlay.setAttribute(
			"viewBox",
			`${box.x} ${box.y} ${box.width || 1} ${box.height || 1}`,
		);
		this.overlay.setAttribute("width", `${box.width || 1}`);
		this.overlay.setAttribute("height", `${box.height || 1}`);
		this.overlay.removeClass("is-hidden");
		if (!this.fitted && this.fitTimer === null) this.fitWhenSized();
		this.applyTransform();
		return true;
	}
	/** First paint: fit large diagrams, never blow small ones up. Waits for the modal to have a size. */
	private fitWhenSized(tries = 0) {
		if (this.disposed) return;
		const rect = this.container.getBoundingClientRect();
		if ((rect.width < 50 || rect.height < 50) && tries < 30) {
			this.fitTimer = this.win.setTimeout(() => {
				this.fitTimer = null;
				this.fitWhenSized(tries + 1);
			}, 50);
			return;
		}
		this.fitted = true;
		this.zoomFit(1);
	}
	/** Paint selection rings. Cheap; called on every selection change. */
	showSelection(
		nodes: readonly string[],
		edge2: number | null,
		group: string | null,
	) {
		if (!this.svg) return;
		this.svg
			.querySelectorAll(".pg-selected")
			.forEach((el) => el.removeClass("pg-selected"));
		this.svg
			.querySelectorAll(".pg-edge-selected")
			.forEach((el) => el.removeClass("pg-edge-selected"));
		for (const id of nodes) this.nodeEl(id)?.addClass("pg-selected");
		if (edge2 !== null) this.edgeEl(edge2)?.addClass("pg-edge-selected");
		if (group) this.clusterEl(group)?.addClass("pg-selected");
	}
	/** Bring a node into view (after creating it off-screen, for instance). */
	reveal(id: string) {
		const el = this.nodeEl(id);
		if (!el) return;
		const rect = el.getBoundingClientRect();
		const view = this.container.getBoundingClientRect();
		if (
			rect.left >= view.left &&
			rect.right <= view.right &&
			rect.top >= view.top &&
			rect.bottom <= view.bottom
		)
			return;
		this.panX += view.left + view.width / 2 - (rect.left + rect.width / 2);
		this.panY += view.top + view.height / 2 - (rect.top + rect.height / 2);
		this.applyTransform();
	}
	/** Screen position of a node's centre (for inline label editing). */
	nodeRect(id: string): DOMRect | null {
		return this.nodeEl(id)?.getBoundingClientRect() ?? null;
	}
	edgeRect(key: number): DOMRect | null {
		return this.edgeEl(key)?.getBoundingClientRect() ?? null;
	}
	/* ------------------------------ zoom / pan ------------------------------ */
	zoomBy(factor: number, cx?: number, cy?: number) {
		const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, this.zoom * factor));
		if (next === this.zoom) return;
		const rect = this.container.getBoundingClientRect();
		const ox = cx === undefined ? rect.width / 2 : cx - rect.left;
		const oy = cy === undefined ? rect.height / 2 : cy - rect.top;
		this.panX = ox - ((ox - this.panX) * next) / this.zoom;
		this.panY = oy - ((oy - this.panY) * next) / this.zoom;
		this.zoom = next;
		this.applyTransform();
	}
	zoomReset() {
		this.zoom = 1;
		this.panX = 0;
		this.panY = 0;
		this.applyTransform();
	}
	/** Fit the diagram; `maxZoom` keeps small diagrams at natural size. */
	zoomFit(maxZoom = MAX_ZOOM, minZoom = MIN_ZOOM) {
		if (!this.svg) return;
		const rect = this.container.getBoundingClientRect();
		const box = this.viewBox();
		if (!box?.width || !rect.width || !rect.height) return;
		const scale =
			Math.min(rect.width / box.width, rect.height / box.height) * 0.92;
		this.zoom = Math.min(maxZoom, MAX_ZOOM, Math.max(minZoom, MIN_ZOOM, scale));
		this.panX = (rect.width - box.width * this.zoom) / 2;
		this.panY = Math.max(12, (rect.height - box.height * this.zoom) / 2);
		this.applyTransform();
	}
	/** 当前平移（屏幕像素），供上层在属性面板开合时记录/还原视图。 */
	get panOffset() {
		return { x: this.panX, y: this.panY };
	}
	setPanOffset(x: number, y: number) {
		this.panX = x;
		this.panY = y;
		this.applyTransform();
	}
	/** 当前选中元素的屏幕矩形（节点/连线/子图），没有选中时返回 null。 */
	private selectionScreenRect(): DOMRect | null {
		if (!this.svg) return null;
		const els = Array.from(
			this.svg.querySelectorAll(".pg-selected, .pg-edge-selected"),
		);
		if (!els.length) return null;
		let left = Infinity;
		let top = Infinity;
		let right = -Infinity;
		let bottom = -Infinity;
		for (const el of els) {
			const r = el.getBoundingClientRect();
			if (!r.width || !r.height) continue;
			left = Math.min(left, r.left);
			top = Math.min(top, r.top);
			right = Math.max(right, r.right);
			bottom = Math.max(bottom, r.bottom);
		}
		if (!Number.isFinite(left) || right <= left) return null;
		return new this.win.DOMRect(left, top, right - left, bottom - top);
	}
	/**
	 * 把选中元素挪进“可见区域”（排除属性覆盖层遮住的部分），只在被遮住时平移，不缩不改视图内容。
	 * 返回是否发生了平移。
	 */
	bringSelectionInto(bounds: ScreenBounds, margin = 14): boolean {
		const sel = this.selectionScreenRect();
		if (!sel) return false;
		const b = bounds;
		if (b.right - b.left < 40 || b.bottom - b.top < 40) return false;
		let dx = 0;
		let dy = 0;
		if (sel.right > b.right - margin) dx = sel.right - (b.right - margin);
		if (sel.left + dx < b.left + margin) dx = sel.left - (b.left + margin);
		if (sel.bottom > b.bottom - margin) dy = sel.bottom - (b.bottom - margin);
		if (sel.top + dy < b.top + margin) dy = sel.top - (b.top + margin);
		if (dx === 0 && dy === 0) return false;
		const limit = 2e3;
		dx = Math.max(-limit, Math.min(limit, dx));
		dy = Math.max(-limit, Math.min(limit, dy));
		this.panX -= dx;
		this.panY -= dy;
		this.applyTransform();
		return true;
	}
	/** 恢复到指定缩放（用于抽屉关闭后还原打开前的比例），并保持内容居中/可见。 */
	setZoomLevel(next: number) {
		if (!this.svg) return;
		const rect = this.container.getBoundingClientRect();
		const box = this.viewBox();
		if (!box?.width) return;
		this.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
		const w = box.width * this.zoom;
		const h = box.height * this.zoom;
		this.panX =
			w <= rect.width
				? (rect.width - w) / 2
				: Math.min(0, Math.max(rect.width - w, this.panX));
		this.panY =
			h <= rect.height
				? (rect.height - h) / 2
				: Math.min(0, Math.max(rect.height - h, this.panY));
		this.applyTransform();
	}
	/** 当前缩放比例（只读，供上层在视口变化时判断是否需要缩小）。 */
	get zoomLevel() {
		return this.zoom;
	}
	/**
	 * 视口尺寸变化（例如打开/关闭代码抽屉）后，把图重新放回可视区：
	 * 只在装不下时缩小，绝不放大；用户手动调过的缩放尽量保留，必要时只修正平移。
	 */
	adjustToViewport(minZoom = MIN_ZOOM) {
		if (!this.svg) return;
		const rect = this.container.getBoundingClientRect();
		const box = this.viewBox();
		if (!box?.width || !rect.width || !rect.height) return;
		const fitScale =
			Math.min(rect.width / box.width, rect.height / box.height) * 0.92;
		if (this.zoom > fitScale)
			this.zoom = Math.max(minZoom, MIN_ZOOM, Math.min(fitScale, MAX_ZOOM));
		const w = box.width * this.zoom;
		const h = box.height * this.zoom;
		if (w <= rect.width) this.panX = (rect.width - w) / 2;
		else this.panX = Math.min(0, Math.max(rect.width - w, this.panX));
		if (h <= rect.height) this.panY = (rect.height - h) / 2;
		else this.panY = Math.min(0, Math.max(rect.height - h, this.panY));
		this.applyTransform();
	}
	private applyTransform() {
		if (!this.svg) return;
		const css = `translate(${this.panX}px, ${this.panY}px) scale(${this.zoom})`;
		this.svg.setCssStyles({ transform: css });
		this.overlay.setCssStyles({ transform: css });
		this.host.onZoom?.(this.zoom);
	}

	private viewBox(): {
		x: number;
		y: number;
		width: number;
		height: number;
	} | null {
		const native = this.svg?.viewBox?.baseVal;
		if (native) return native;
		const values = this.svg
			?.getAttribute("viewBox")
			?.trim()
			.split(/\s+/)
			.map(Number);
		if (
			!values ||
			values.length !== 4 ||
			values.some((value) => !Number.isFinite(value))
		)
			return null;
		return {
			x: values[0]!,
			y: values[1]!,
			width: values[2]!,
			height: values[3]!,
		};
	}
	/* ------------------------------- hit test ------------------------------- */
	/** The single hit test: edge → node → edge geometry fallback → subgraph → blank. */
	private hitAt(
		clientX: number,
		clientY: number,
		target: EventTarget | null,
	): Hit {
		const el = asElement(target) ?? this.doc.elementFromPoint(clientX, clientY);
		const edgeGroup = el?.closest("g.pele-edge[data-id]");
		if (edgeGroup) {
			const key = this.edgeIds.get(edgeGroup.getAttribute("data-id") ?? "");
			if (key !== undefined) return { kind: "edge", key };
		}
		const node = el?.closest("g.pele-node[data-id]");
		if (node) return { kind: "node", id: node.getAttribute("data-id") ?? "" };
		const geometric = this.edgeAtPoint(clientX, clientY);
		if (geometric !== null) return { kind: "edge", key: geometric };
		const cluster = el?.closest(
			"g.pele-cluster[data-id], g.pele-cluster-title[data-id]",
		);
		if (cluster) {
			const id = cluster.getAttribute("data-id") ?? "";
			if (id === "__swimlane_default__" || !this.groupIds.has(id)) return { kind: "blank" };
			return { kind: "group", id };
		}
		return { kind: "blank" };
	}
	private edgeAtPoint(clientX: number, clientY: number): number | null {
		const ctm = this.svg?.getScreenCTM();
		if (!this.svg || !ctm) return null;
		const point = new this.win.DOMPoint(clientX, clientY).matrixTransform(
			ctm.inverse(),
		);
		for (const path of Array.from(
			this.svg.querySelectorAll<SVGPathElement>("g.pele-edge path.pg-edge-hit"),
		)) {
			if (!path.isPointInStroke?.(point)) continue;
			const key = this.edgeIds.get(
				path.closest("g.pele-edge")?.getAttribute("data-id") ?? "",
			);
			if (key !== undefined) return key;
		}
		return null;
	}
	private nodeEl(id: string | null): SVGGElement | null {
		if (!id) return null;
		return (
			this.svg?.querySelector<SVGGElement>(
				`g.pele-node[data-id="${cssEscape(id, this.win)}"]`,
			) ?? null
		);
	}
	private edgeEl(key: number): SVGGElement | null {
		for (const [id, k] of this.edgeIds) {
			if (k === key)
				return (
					this.svg?.querySelector<SVGGElement>(
						`g.pele-edge[data-id="${cssEscape(id, this.win)}"]`,
					) ?? null
				);
		}
		return null;
	}
	private clusterEl(id: string): SVGGElement | null {
		return (
			this.svg?.querySelector<SVGGElement>(
				`g.pele-cluster[data-id="${cssEscape(id, this.win)}"]`,
			) ?? null
		);
	}
	/** Pele strokes are hair-thin; add an invisible fat path to every edge. */
	private addEdgeHitAreas() {
		if (!this.svg) return;
		for (const group of Array.from(this.svg.querySelectorAll("g.pele-edge"))) {
			const d = group.querySelector("path")?.getAttribute("d");
			if (!d) continue;
			const hit = this.doc.createElementNS(SVG_NAMESPACE, "path");
			hit.setAttribute("d", d);
			hit.setAttribute("class", "pg-edge-hit");
			group.appendChild(hit);
		}
	}
	/* ------------------------------- geometry ------------------------------- */
	/** Element box in SVG user units, derived from its screen rect. */
	private userRect(el: Element): UserRect | null {
		const ctm = this.svg?.getScreenCTM();
		if (!ctm) return null;
		const rect = el.getBoundingClientRect();
		if (!rect.width && !rect.height) return null;
		const inv = ctm.inverse();
		const a = new this.win.DOMPoint(rect.left, rect.top).matrixTransform(inv);
		const b = new this.win.DOMPoint(rect.right, rect.bottom).matrixTransform(
			inv,
		);
		return {
			x: Math.min(a.x, b.x),
			y: Math.min(a.y, b.y),
			width: Math.abs(b.x - a.x),
			height: Math.abs(b.y - a.y),
		};
	}
	private toUser(clientX: number, clientY: number): Point {
		const ctm = this.svg?.getScreenCTM();
		if (!ctm) return { x: 0, y: 0 };
		const p = new this.win.DOMPoint(clientX, clientY).matrixTransform(
			ctm.inverse(),
		);
		return { x: p.x, y: p.y };
	}
	/* ------------------------------ edge picker ------------------------------ */
	private openEdgeMenu(from: string, to: string, x: number, y: number) {
		this.closeEdgeMenu();
		const host = this.container.closest(".modal") ?? this.doc.body;
		const menu = host.createDiv({ cls: "pg-edge-menu" });
		menu.createDiv({ cls: "pg-edge-menu-head", text: t("快速预设") });
		for (const item of edgeChoices()) {
			const button = menu.createEl("button", { cls: "pg-edge-choice" });
			button.appendChild(edgeSample(item.choice));
			button.createSpan({ cls: "pg-edge-choice-label", text: item.label });
			button.addEventListener("click", (event) => {
				event.stopPropagation();
				this.closeEdgeMenu();
				this.host.onConnect(from, to, item.choice);
			});
		}
		menu.createDiv({
			cls: "pg-edge-menu-hint",
			text: t("更多组合可在右侧属性面板调整"),
		});
		placeFixed(menu, x, y);
		this.edgeMenu = menu;
		const close = (event: PointerEvent) => {
			if (!menu.contains(event.target as Node | null)) this.closeEdgeMenu();
		};
		this.edgeMenuTimer = this.win.setTimeout(() => {
			this.edgeMenuTimer = null;
			if (!this.disposed && this.edgeMenu === menu)
				this.doc.addEventListener("pointerdown", close, true);
		}, 0);
		this.edgeMenuClose = close;
	}
	/** True while the quick-preset menu is mounted (Esc decides the layer before closing it). */
	get edgeMenuOpen() {
		return this.edgeMenu !== null;
	}
	/** Close the quick-preset menu; true when one was open (Esc uses this first). */
	closeEdgeMenu() {
		const open = this.edgeMenu !== null;
		if (this.edgeMenuTimer !== null) this.win.clearTimeout(this.edgeMenuTimer);
		this.edgeMenuTimer = null;
		if (this.edgeMenuClose)
			this.doc.removeEventListener("pointerdown", this.edgeMenuClose, true);
		this.edgeMenuClose = null;
		this.edgeMenu?.remove();
		this.edgeMenu = null;
		return open;
	}
}
function edgePoint(box: UserRect, to: Point): Point {
	const cx = box.x + box.width / 2;
	const cy = box.y + box.height / 2;
	const dx = to.x - cx;
	const dy = to.y - cy;
	if (!dx && !dy) return { x: cx, y: cy };
	const scale = Math.min(
		Math.abs(box.width / 2 / dx || Infinity),
		Math.abs(box.height / 2 / dy || Infinity),
	);
	return { x: cx + dx * scale, y: cy + dy * scale };
}
function asElement(value: EventTarget | null): Element | null {
	if (
		!value ||
		typeof value !== "object" ||
		!("nodeType" in value) ||
		value.nodeType !== 1
	)
		return null;
	const element = value as Element;
	return typeof element.closest === "function" ? element : null;
}

function cssEscape(value: string, win: CanvasWindow): string {
	return typeof win.CSS?.escape === "function"
		? win.CSS.escape(value)
		: value.replace(/["\\]/g, "\\$&");
}

export { PeleCanvasImpl as PeleCanvas };
