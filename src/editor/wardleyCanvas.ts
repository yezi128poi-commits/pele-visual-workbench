import { t } from "../i18n";
import {
	cloneWardleyDraft,
	type WardleyDraft,
	type WardleyDraftNode,
} from "../wardleyModel";

const SVG_NS = "http://www.w3.org/2000/svg";
const DRAG_START = 3;

export interface WardleyCanvasChange {
	history?: boolean;
	rebuild?: boolean;
	focusNode?: string | null;
}

export interface WardleyCanvasHost {
	draft(): WardleyDraft;
	replaceDraft(draft: WardleyDraft): void;
	markChanged(options?: WardleyCanvasChange): void;
	openNode(nodeId: string): void;
	createLink(fromNodeId: string, toNodeId: string): string | null;
	openLink(linkId: string): void;
	notify(message: string): void;
}

export interface WardleyCanvasController {
	refresh(focusNodeId?: string | null): void;
	cancel(): boolean;
	destroy(): void;
}

function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, value));
}

function roundCoord(value: number): number {
	return Math.round(clamp(value, 0, 100) * 10) / 10;
}

function nodeLabel(node: WardleyDraftNode): string {
	const kind = node.kind === "anchor" ? t("锚点") : t("组件");
	return node.name + "，" + kind + "，" + t("可见性") + " " + String(node.visibility) + "，" + t("演化") + " " + String(node.evolution) + "。" + t("方向键微调，Shift 5；Delete 删除；Enter 打开字段。");
}

interface StageBand {
	name: string;
	start: number;
	end: number;
}

function stageBands(draft: WardleyDraft): StageBand[] {
	const fallback = [t("Genesis"), t("Custom"), t("Product"), t("Commodity")];
	const stages = draft.stages.length > 0
		? draft.stages
		: fallback.map((name) => ({ id: "", name, secondName: "", boundary: undefined as number | undefined }));
	const allBoundary = stages.every((stage) => stage.boundary !== undefined);
	let previous = 0;
	return stages.map((stage, index) => {
		const end = allBoundary
			? clamp((stage.boundary ?? 0) * 100, 0, 100)
			: ((index + 1) / stages.length) * 100;
		const band = { name: stage.secondName ? stage.name + " / " + stage.secondName : stage.name, start: previous, end };
		previous = end;
		return band;
	});
}

interface DragState {
	nodeId: string;
	element: HTMLButtonElement;
	startDraft: WardleyDraft;
	startX: number;
	startY: number;
	moved: boolean;
}

interface LinkDragState {
	fromNodeId: string;
	startX: number;
	startY: number;
	targetNodeId: string | null;
}

/**
 * Wardley semantic canvas.
 *
 * The plot is a 0-100 semantic surface: x is evolution, y is visibility (5 high).
 * Pele never supplies this surface; it only supplies the preview. Dragging only
 * mutates the draft, and pointerup records one undo step. Escape, blur,
 * pointercancel and Mod+Z during a drag restore the pre-drag draft.
 */
export function mountWardleyCanvas(container: HTMLElement, host: WardleyCanvasHost): WardleyCanvasController {
	const doc = container.ownerDocument;
	const win = doc.defaultView ?? window;
	function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = ""): HTMLElementTagNameMap[K] {
		const node = doc.createElement(tag);
		if (cls) node.className = cls;
		return node;
	}
	function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, cls = ""): SVGElementTagNameMap[K] {
		const node = doc.createElementNS(SVG_NS, tag);
		if (cls) node.setAttribute("class", cls);
		return node;
	}
	const root = el("div", "pg-wardley-canvas");
	const help = el("p", "pg-wardley-help");
	help.textContent = t("拖动节点调整可见性与演化；方向键微调，Shift 5；Delete 删除，Enter 打开字段。");
	const actions = el("div", "pg-wardley-canvas-actions");
	const linkModeButton = el("button", "pg-mini pg-wardley-link-mode") as HTMLButtonElement;
	linkModeButton.type = "button";
	linkModeButton.textContent = t("连线");
	linkModeButton.setAttribute("aria-pressed", "false");
	linkModeButton.setAttribute("aria-label", t("创建连线"));
	actions.append(linkModeButton);
	const live = el("p", "pg-wardley-live");
	live.setAttribute("role", "status");
	live.setAttribute("aria-live", "polite");
	const viewport = el("div", "pg-wardley-viewport");
	const plot = el("div", "pg-wardley-plot");
	plot.setAttribute("role", "application");
	plot.setAttribute("aria-label", t("Wardley 语义画布，横轴演化，纵轴可见性。"));
	const bandsLayer = el("div", "pg-wardley-bands");
	const links = svgEl("svg", "pg-wardley-links");
	links.setAttribute("aria-hidden", "true");
	links.setAttribute("preserveAspectRatio", "none");
	const labelsLayer = el("div", "pg-wardley-link-labels");
	const notesLayer = el("div", "pg-wardley-notes");
	const nodesLayer = el("div", "pg-wardley-nodes");
	const yLabel = el("span", "pg-wardley-axis pg-wardley-axis-y");
	yLabel.textContent = t("可见性");
	const xLabel = el("span", "pg-wardley-axis pg-wardley-axis-x");
	xLabel.textContent = t("演化");
	plot.append(bandsLayer, links, labelsLayer, notesLayer, nodesLayer, yLabel, xLabel);
	viewport.append(plot);
	root.append(help, actions, live, viewport);
	container.append(root);

	let disposed = false;
	let dragging: DragState | null = null;
	let linkDragging: LinkDragState | null = null;
	let linkMode = false;
	let selected: string | null = null;

	const announce = (message: string): void => {
		live.textContent = message;
		host.notify(message);
	};

	const nodeMap = (): Map<string, WardleyDraftNode> => {
		return new Map(host.draft().nodes.map((node) => [node.name, node]));
	};

	const setLinkMode = (enabled: boolean): void => {
		linkMode = enabled;
		linkModeButton.setAttribute("aria-pressed", String(enabled));
		linkModeButton.classList.toggle("is-active", enabled);
		plot.classList.toggle("is-link-mode", enabled);
		if (enabled) announce(t("连线模式：从起点拖到目标节点；Esc 退出。"));
	};

	const targetAt = (x: number, y: number, fromNodeId: string): string | null => {
		const target = doc.elementFromPoint(x, y)?.closest<HTMLButtonElement>("button.pg-wardley-node");
		const nodeId = target?.dataset.nodeId;
		if (!nodeId || nodeId === fromNodeId) return null;
		const draft = host.draft();
		const from = draft.nodes.find((node) => node.id === fromNodeId);
		const to = draft.nodes.find((node) => node.id === nodeId);
		if (!from || !to || draft.links.some((link) => link.from === from.name && link.to === to.name)) return null;
		return nodeId;
	};

	const clearLinkPreview = (): void => {
		links.querySelector(".pg-wardley-link-preview")?.remove();
		allNodes().forEach((node) => node.classList.remove("is-link-target", "is-link-invalid"));
	};

	const setLinkPreview = (x: number, y: number): void => {
		const state = linkDragging;
		if (!state) return;
		clearLinkPreview();
		const rect = plot.getBoundingClientRect();
		if (!rect.width || !rect.height) return;
		const from = host.draft().nodes.find((node) => node.id === state.fromNodeId);
		if (!from) return;
		const line = svgEl("line", "pg-wardley-link-preview");
		line.setAttribute("x1", String(from.evolution));
		line.setAttribute("y1", String(100 - from.visibility));
		line.setAttribute("x2", String(clamp(((x - rect.left) / rect.width) * 100, 0, 100)));
		line.setAttribute("y2", String(clamp(((y - rect.top) / rect.height) * 100, 0, 100)));
		line.setAttribute("vector-effect", "non-scaling-stroke");
		links.append(line);
		state.targetNodeId = targetAt(x, y, state.fromNodeId);
		allNodes().forEach((node) => {
			if (node.dataset.nodeId === state.targetNodeId) node.classList.add("is-link-target");
			else if (node.dataset.nodeId === state.fromNodeId) node.classList.add("is-link-invalid");
		});
	};

	const setNodePosition = (node: WardleyDraftNode, element: HTMLElement): void => {
		element.style.left = node.evolution + "%";
		element.style.top = (100 - node.visibility) + "%";
		element.setAttribute("data-evolution", String(node.evolution));
		element.setAttribute("data-visibility", String(node.visibility));
		element.setAttribute("aria-label", nodeLabel(node));
		element.title = nodeLabel(node);
	};

	const paintLinks = (): void => {
		links.replaceChildren();
		labelsLayer.replaceChildren();
		const draft = host.draft();
		const nodes = nodeMap();
		links.setAttribute("viewBox", "0 0 100 100");
		const defs = svgEl("defs");
		const makeMarker = (id: string): void => {
			const marker = svgEl("marker");
			marker.setAttribute("id", id);
			marker.setAttribute("viewBox", "0 0 10 10");
			marker.setAttribute("refX", "9");
			marker.setAttribute("refY", "5");
			marker.setAttribute("markerWidth", "5");
			marker.setAttribute("markerHeight", "5");
			marker.setAttribute("orient", "auto-start-reverse");
			const path = svgEl("path");
			path.setAttribute("d", "M 0 0 L 10 5 L 0 10 z");
			marker.append(path);
			defs.append(marker);
		};
		makeMarker("pg-wardley-arrow");
		links.append(defs);

		for (const link of draft.links) {
			const from = nodes.get(link.from);
			const to = nodes.get(link.to);
			if (!from || !to) continue;
			const line = svgEl("line", "pg-wardley-link");
			line.setAttribute("x1", String(from.evolution));
			line.setAttribute("y1", String(100 - from.visibility));
			line.setAttribute("x2", String(to.evolution));
			line.setAttribute("y2", String(100 - to.visibility));
			line.setAttribute("vector-effect", "non-scaling-stroke");
			if (link.dashed) line.setAttribute("stroke-dasharray", "2 2");
			if (link.flow === "forward" || link.flow === "both") line.setAttribute("marker-end", "url(#pg-wardley-arrow)");
			if (link.flow === "backward" || link.flow === "both") line.setAttribute("marker-start", "url(#pg-wardley-arrow)");
			const title = svgEl("title");
			title.textContent = link.from + " -> " + link.to + (link.label ? " : " + link.label : "");
			line.append(title);
			links.append(line);
			if (link.label) {
				const label = el("span", "pg-wardley-link-label");
				label.textContent = link.label;
				label.title = link.label;
				label.style.left = ((from.evolution + to.evolution) / 2) + "%";
				label.style.top = (((100 - from.visibility) + (100 - to.visibility)) / 2) + "%";
				labelsLayer.append(label);
			}
		}
		for (const evolve of draft.evolves) {
			const from = nodes.get(evolve.component);
			if (!from) continue;
			const line = svgEl("line", "pg-wardley-evolve");
			line.setAttribute("x1", String(from.evolution));
			line.setAttribute("y1", String(100 - from.visibility));
			line.setAttribute("x2", String(evolve.target));
			line.setAttribute("y2", String(100 - from.visibility));
			line.setAttribute("vector-effect", "non-scaling-stroke");
			line.setAttribute("stroke-dasharray", "3 2");
			line.setAttribute("marker-end", "url(#pg-wardley-arrow)");
			const title = svgEl("title");
			title.textContent = "evolve " + evolve.component + " -> " + String(evolve.target);
			line.append(title);
			links.append(line);
		}
	};

	const renderBands = (): void => {
		bandsLayer.replaceChildren();
		const bands = stageBands(host.draft());
		for (const band of bands) {
			const item = el("div", "pg-wardley-band");
			item.style.left = band.start + "%";
			item.style.width = Math.max(0, band.end - band.start) + "%";
			const label = el("span", "pg-wardley-band-name");
			label.textContent = band.name;
			item.append(label);
			bandsLayer.append(item);
		}
	};

	const renderNotes = (): void => {
		notesLayer.replaceChildren();
		for (const note of host.draft().notes) {
			const item = el("span", "pg-wardley-note");
			item.textContent = t("注");
			item.title = note.text;
			item.setAttribute("aria-label", t("注释：") + note.text);
			item.style.left = note.evolution + "%";
			item.style.top = (100 - note.visibility) + "%";
			notesLayer.append(item);
		}
	};

	const allNodes = (): HTMLButtonElement[] => {
		return Array.from(nodesLayer.querySelectorAll<HTMLButtonElement>("button.pg-wardley-node"));
	};

	const focusNode = (nodeId: string | null | undefined): void => {
		if (!nodeId) return;
		allNodes().find((item) => item.dataset.nodeId === nodeId)?.focus({ preventScroll: true });
	};

	const renderNodes = (): void => {
		nodesLayer.replaceChildren();
		for (const node of host.draft().nodes) {
			const item = el("button", "pg-wardley-node " + (node.kind === "anchor" ? "is-anchor" : "is-component"));
			item.type = "button";
			item.dataset.nodeId = node.id;
			item.dataset.kind = node.kind;
			if (node.id === selected) item.classList.add("is-selected");
			const dot = el("span", "pg-wardley-node-dot");
			const name = el("span", "pg-wardley-node-name");
			name.textContent = node.name;
			if (node.kind === "component") item.append(dot);
			item.append(name);
			setNodePosition(node, item);
			item.addEventListener("pointerdown", (event) => linkMode ? startLinkDrag(event, node.id) : startDrag(event, node.id, item));
			item.addEventListener("keydown", (event) => onNodeKey(event, node.id));
			nodesLayer.append(item);
		}
	};

	const render = (focusId?: string | null): void => {
		if (disposed) return;
		renderBands();
		paintLinks();
		renderNotes();
		renderNodes();
		focusNode(focusId ?? selected);
	};

	const selectedNode = (): WardleyDraftNode | null => {
		if (!selected) return null;
		return host.draft().nodes.find((node) => node.id === selected) ?? null;
	};

	const onNodeKey = (event: KeyboardEvent, nodeId: string): void => {
		if (event.defaultPrevented || event.isComposing) return;
		const node = host.draft().nodes.find((item) => item.id === nodeId);
		if (!node) return;
		if (event.key === "Enter") {
			event.preventDefault();
			host.openNode(nodeId);
			return;
		}
		if (event.key === "Delete" || event.key === "Backspace") {
			event.preventDefault();
			deleteNode(nodeId);
			return;
		}
		const step = event.shiftKey ? 5 : 1;
		let dx = 0;
		let dy = 0;
		if (event.key === "ArrowLeft") dx = -step;
		else if (event.key === "ArrowRight") dx = step;
		else if (event.key === "ArrowUp") dy = step;
		else if (event.key === "ArrowDown") dy = -step;
		if (!dx && !dy) return;
		event.preventDefault();
		node.evolution = roundCoord(node.evolution + dx);
		node.visibility = roundCoord(node.visibility + dy);
		const element = allNodes().find((item) => item.dataset.nodeId === nodeId);
		if (element) setNodePosition(node, element);
		paintLinks();
		host.markChanged({ history: true, focusNode: nodeId });
		announce(nodeLabel(node));
	};

	const deleteNode = (nodeId: string): void => {
		const draft = host.draft();
		const index = draft.nodes.findIndex((node) => node.id === nodeId);
		if (index < 0) return;
		const name = draft.nodes[index].name;
		const next = cloneWardleyDraft(draft);
		next.nodes = next.nodes.filter((node) => node.id !== nodeId);
		next.links = next.links.filter((link) => link.from !== name && link.to !== name);
		next.evolves = next.evolves.filter((evolve) => evolve.component !== name);
		host.replaceDraft(next);
		selected = next.nodes[Math.min(index, next.nodes.length - 1)]?.id ?? null;
		host.markChanged({ history: true, rebuild: true, focusNode: selected });
		announce(t("已删除节点。"));
	};

	const cleanupDrag = (): void => {
		if (!dragging) return;
		const state = dragging;
		dragging = null;
		win.removeEventListener("pointermove", onPointerMove);
		win.removeEventListener("pointerup", onPointerUp);
		win.removeEventListener("pointercancel", onPointerCancel);
		win.removeEventListener("blur", onBlur);
		win.removeEventListener("keydown", onDragKey, true);
		state.element.classList.remove("is-dragging");
	};

	const cleanupLinkDrag = (): void => {
		if (!linkDragging) return;
		linkDragging = null;
		win.removeEventListener("pointermove", onLinkPointerMove);
		win.removeEventListener("pointerup", onLinkPointerUp);
		win.removeEventListener("pointercancel", onLinkPointerCancel);
		win.removeEventListener("blur", onLinkBlur);
		win.removeEventListener("keydown", onLinkKey, true);
		clearLinkPreview();
	};

	const cancelLinkDrag = (): boolean => {
		if (!linkDragging) return false;
		cleanupLinkDrag();
		announce(t("已取消创建连线。"));
		return true;
	};

	const onLinkPointerMove = (event: PointerEvent): void => setLinkPreview(event.clientX, event.clientY);

	const onLinkPointerUp = (event: PointerEvent): void => {
		const state = linkDragging;
		if (!state) return;
		const targetId = targetAt(event.clientX, event.clientY, state.fromNodeId);
		cleanupLinkDrag();
		if (!targetId) {
			announce(t("目标无效，未创建连线。"));
			return;
		}
		const linkId = host.createLink(state.fromNodeId, targetId);
		if (!linkId) {
			announce(t("该连线已存在，未重复创建。"));
			return;
		}
		setLinkMode(false);
		host.openLink(linkId);
		render();
		announce(t("连线已创建；记为一个撤销步。"));
	};

	const onLinkPointerCancel = (): void => { cancelLinkDrag(); };
	const onLinkBlur = (): void => { cancelLinkDrag(); };
	const onLinkKey = (event: KeyboardEvent): void => {
		if (event.key !== "Escape") return;
		event.preventDefault();
		event.stopPropagation();
		event.stopImmediatePropagation();
		cancelLinkDrag();
	};

	const startLinkDrag = (event: PointerEvent, fromNodeId: string): void => {
		if (event.button !== 0 || linkDragging) return;
		event.preventDefault();
		linkDragging = { fromNodeId, startX: event.clientX, startY: event.clientY, targetNodeId: null };
		setLinkPreview(event.clientX, event.clientY);
		win.addEventListener("pointermove", onLinkPointerMove);
		win.addEventListener("pointerup", onLinkPointerUp);
		win.addEventListener("pointercancel", onLinkPointerCancel);
		win.addEventListener("blur", onLinkBlur);
		win.addEventListener("keydown", onLinkKey, true);
	};

	const cancelDrag = (): boolean => {
		const state = dragging;
		if (!state) return false;
		cleanupDrag();
		host.replaceDraft(state.startDraft);
		selected = state.nodeId;
		host.markChanged({ rebuild: true, focusNode: state.nodeId });
		announce(t("已取消本次拖动。"));
		return true;
	};

	const onPointerMove = (event: PointerEvent): void => {
		const state = dragging;
		if (!state) return;
		const dx = event.clientX - state.startX;
		const dy = event.clientY - state.startY;
		if (!state.moved && Math.abs(dx) < DRAG_START && Math.abs(dy) < DRAG_START) return;
		state.moved = true;
		state.element.classList.add("is-dragging");
		const rect = plot.getBoundingClientRect();
		if (!rect.width || !rect.height) return;
		const node = host.draft().nodes.find((item) => item.id === state.nodeId);
		if (!node) return;
		node.evolution = roundCoord(((event.clientX - rect.left) / rect.width) * 100);
		node.visibility = roundCoord((1 - (event.clientY - rect.top) / rect.height) * 100);
		setNodePosition(node, state.element);
		paintLinks();
		host.markChanged({ focusNode: node.id });
	};

	const onPointerUp = (): void => {
		const state = dragging;
		if (!state) return;
		const moved = state.moved;
		cleanupDrag();
		if (moved) {
			host.markChanged({ history: true, focusNode: state.nodeId });
			announce(t("坐标已更新；松手记为一个撤销步。"));
		} else {
			state.element.focus({ preventScroll: true });
		}
	};

	const onPointerCancel = (): void => {
		cancelDrag();
	};

	const onBlur = (): void => {
		cancelDrag();
	};

	const onDragKey = (event: KeyboardEvent): void => {
		if (event.key === "Escape" || ((event.ctrlKey || event.metaKey) && (event.key === "z" || event.key === "Z" || event.key === "y" || event.key === "Y"))) {
			event.preventDefault();
			event.stopPropagation();
			event.stopImmediatePropagation();
			cancelDrag();
		}
	};

	const startDrag = (event: PointerEvent, nodeId: string, element: HTMLButtonElement): void => {
		if (event.button !== 0 || dragging) return;
		event.preventDefault();
		selected = nodeId;
		nodesLayer.querySelectorAll(".pg-wardley-node").forEach((item) => item.classList.remove("is-selected"));
		element.classList.add("is-selected");
		element.focus({ preventScroll: true });
		dragging = {
			nodeId,
			element,
			startDraft: cloneWardleyDraft(host.draft()),
			startX: event.clientX,
			startY: event.clientY,
			moved: false,
		};
		win.addEventListener("pointermove", onPointerMove);
		win.addEventListener("pointerup", onPointerUp);
		win.addEventListener("pointercancel", onPointerCancel);
		win.addEventListener("blur", onBlur);
		win.addEventListener("keydown", onDragKey, true);
	};

	linkModeButton.addEventListener("click", () => setLinkMode(!linkMode));

	const onResize = (): void => {
		if (!disposed) paintLinks();
	};

	let observer: ResizeObserver | null = null;
	if (typeof ResizeObserver === "function") {
		observer = new ResizeObserver(onResize);
		observer.observe(plot);
	}

	render();

	return {
		refresh(focusId?: string | null): void {
			render(focusId);
		},
		cancel(): boolean {
			if (cancelDrag()) return true;
			if (cancelLinkDrag()) return true;
			if (!linkMode) return false;
			setLinkMode(false);
			return true;
		},
		destroy(): void {
			disposed = true;
			cleanupDrag();
			cleanupLinkDrag();
			observer?.disconnect();
			observer = null;
			root.remove();
		},
	};
}
