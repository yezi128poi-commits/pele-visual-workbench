import { t } from "../i18n";
import type { WardleyDraft, WardleyDraftNode } from "../wardleyModel";
import type { SvgStage, SvgUserRect } from "./svgStage";

const NS = "http://www.w3.org/2000/svg";
const NODE = "g.pele-wardley-anchor, g.pele-wardley-component";

export interface WardleyActions {
	draft(): WardleyDraft;
	commit(id: string, evolution: number, visibility: number): void;
	removeNode(id: string): void;
	openNode(id: string): void;
	openLink(id: string): void;
	createLink(from: string, to: string): string | null;
}

interface Position {
	id: string;
	evolution: number;
	visibility: number;
}

function round(value: number): number {
	return Math.max(0, Math.min(100, Math.round(value * 10) / 10));
}

function project(plot: SvgUserRect, position: Position) {
	return {
		x: plot.x + plot.width * position.evolution / 100,
		y: plot.y + plot.height * (1 - position.visibility / 100),
	};
}

/** Reads Pele's marks, writes only to the stage overlay. No draft writes until release. */
export class WardleyCanvas {
	private readonly linkButton: HTMLButtonElement;
	private readonly marker: SVGCircleElement;
	private linking = false;
	private selected: string | null = null;

	constructor(private readonly stage: SvgStage, controls: HTMLElement, private readonly actions: WardleyActions) {
		this.marker = stage.overlay.ownerDocument.createElementNS(NS, "circle");
		this.marker.setAttribute("r", "10");
		this.marker.classList.add("pg-wardley-focus");
		this.linkButton = controls.createEl("button", {
			cls: "pg-mini pg-wardley-link-mode", text: t("连线"),
			attr: { "aria-label": t("创建连线"), "aria-pressed": "false", title: t("连线模式：从起点拖到目标节点；Esc 退出。") },
		});
		this.linkButton.onclick = () => {
			stage.cancelGesture();
			this.setLinkMode(!this.linking);
		};
		stage.root.tabIndex = 0;
		stage.root.setAttribute("aria-label", t("Wardley 画布"));
		stage.interactions = {
			pointerDown: (event, target) => this.pointerDown(event, target),
			click: target => this.click(target),
			doubleClick: target => {
				const node = this.nodeAt(target);
				if (node && !this.linking) this.actions.openNode(node.id);
			},
			keyDown: event => this.keyDown(event),
		};
	}

	cancel(): boolean {
		if (this.stage.cancelGesture()) return true;
		if (!this.linking) return false;
		this.setLinkMode(false);
		return true;
	}

	private setLinkMode(enabled: boolean): void {
		this.linking = enabled;
		this.linkButton.setAttribute("aria-pressed", String(enabled));
		this.stage.root.classList.toggle("is-link-mode", enabled);
	}

	private plot(): SvgUserRect | null {
		const axis = this.stage.currentSvg?.querySelector(".pele-wardley-frame .pele-wardley-axis");
		const rect = axis && this.stage.userRect(axis);
		return rect && rect.width > 0 && rect.height > 0 ? rect : null;
	}

	private nodeAt(target: Element | null): WardleyDraftNode | undefined {
		const svg = this.stage.currentSvg;
		const element = target?.closest(NODE);
		if (!element || !svg?.contains(element)) return;
		const nodes = this.actions.draft().nodes;
		const name = element.getAttribute("data-id") ?? element.querySelector(".pele-label")?.textContent;
		const node = nodes.find(item => item.name === name);
		if (!node || node.readOnly || !element.classList.contains("pele-wardley-" + node.kind)) return;
		return node;
	}

	private positionAt(target: Element): Position | undefined {
		const draft = this.actions.draft();
		const note = target.closest(".pele-wardley-note");
		if (note) {
			const notes = Array.from(this.stage.currentSvg!.querySelectorAll(".pele-wardley-note"));
			return notes.length === draft.notes.length ? draft.notes[notes.indexOf(note)] : undefined;
		}
		const trend = target.closest(".pele-wardley-trend");
		if (trend) {
			const name = trend.getAttribute("data-id");
			const node = draft.nodes.find(item => item.name === name);
			const matches = draft.evolves.filter(item => item.component === name);
			if (node && !node.readOnly && matches.length === 1) {
				return { id: matches[0].id, evolution: matches[0].target, visibility: node.visibility };
			}
			return;
		}
		return this.nodeAt(target);
	}

	private click(target: Element): void {
		if (this.linking) return;
		const edge = target.closest(".pele-edge");
		if (edge) {
			const links = this.actions.draft().links.filter(link => link.from + "-" + link.to === edge.getAttribute("data-id"));
			if (links.length === 1) this.actions.openLink(links[0].id);
			return;
		}
		this.refresh(this.nodeAt(target)?.id ?? null);
	}

	refresh(selected = this.selected): void {
		this.selected = selected;
		this.stage.overlay.replaceChildren();
		const node = this.actions.draft().nodes.find(item => item.id === selected && !item.readOnly);
		this.stage.root.setAttribute("aria-label", node ? node.name + " · " + t("方向键微调，Shift 5；Delete 删除；Enter 打开字段。") : t("Wardley 画布"));
		const plot = node && this.plot();
		if (plot && node) this.drawPoint(project(plot, node));
	}

	private drawPoint(point: { x: number; y: number }): void {
		this.marker.setAttribute("cx", String(point.x));
		this.marker.setAttribute("cy", String(point.y));
		if (!this.marker.parentNode) this.stage.overlay.append(this.marker);
	}

	private pointerDown(event: PointerEvent, target: Element): boolean {
		const position = this.positionAt(target);
		if (!position) return Boolean(target.closest(".pele-wardley-pipeline, .pele-wardley-pipeline-parent, .pele-wardley-pipeline-component"));
		event.preventDefault();
		this.stage.root.focus({ preventScroll: true });
		// A blur handler may have just committed a field and replaced the SVG.
		if (!this.stage.currentSvg?.contains(target)) return true;
		const node = this.nodeAt(target);
		if (node) this.refresh(node.id);
		const plot = this.plot();
		const start = this.stage.toUser(event.clientX, event.clientY);
		if (!plot || !start) return true;
		if (this.linking) {
			if (node) this.beginLink(event, node, plot);
			return true;
		}
		const horizontal = Boolean(target.closest(".pele-wardley-trend"));
		const next = (move: PointerEvent, point: DOMPoint | null): Position | null => {
			if (!point || Math.hypot(move.clientX - event.clientX, move.clientY - event.clientY) < 3) return null;
			return {
				id: position.id,
				evolution: point.x === start.x ? position.evolution : round(position.evolution + (point.x - start.x) * 100 / plot.width),
				visibility: horizontal || point.y === start.y ? position.visibility : round(position.visibility - (point.y - start.y) * 100 / plot.height),
			};
		};
		this.stage.beginGesture(event, {
			move: (move, point) => {
				this.drawPoint(project(plot, next(move, point) ?? position));
			},
			finish: (up, point) => {
				const result = next(up, point);
				this.refresh();
				if (result && (position.evolution !== result.evolution || position.visibility !== result.visibility)) {
					this.actions.commit(position.id, result.evolution, result.visibility);
				}
			},
			cancel: () => this.refresh(),
		});
		return true;
	}

	private beginLink(event: PointerEvent, from: WardleyDraftNode, plot: SvgUserRect): void {
		const { overlay } = this.stage;
		const start = project(plot, from);
		const line = overlay.ownerDocument.createElementNS(NS, "line");
		line.classList.add("pg-wardley-link-preview");
		line.setAttribute("x1", String(start.x));
		line.setAttribute("y1", String(start.y));
		const targetAt = (move: PointerEvent) => {
			const hit = overlay.ownerDocument.elementFromPoint?.(move.clientX, move.clientY);
			const to = this.nodeAt(hit);
			if (!to || to.id === from.id || this.actions.draft().links.some(link => link.from === from.name && link.to === to.name)) return;
			return to;
		};
		this.stage.beginGesture(event, {
			move: (move, point) => {
				if (!point) return;
				const to = targetAt(move);
				const end = to ? project(plot, to) : point;
				line.setAttribute("x2", String(end.x));
				line.setAttribute("y2", String(end.y));
				if (!line.parentNode) overlay.replaceChildren(line);
				if (to) this.drawPoint(end);
				else this.marker.remove();
			},
			finish: up => {
				const to = targetAt(up);
				this.refresh();
				this.setLinkMode(false);
				if (to) this.actions.createLink(from.id, to.id);
			},
			cancel: () => this.refresh(),
		});
	}

	private keyDown(event: KeyboardEvent): void {
		if (this.stage.hasActiveGesture || event.altKey || event.ctrlKey || event.metaKey) return;
		const nodes = this.actions.draft().nodes.filter(item => !item.readOnly);
		const node = nodes.find(item => item.id === this.selected);
		if (event.key === "Home" || event.key === "End") {
			event.preventDefault();
			this.refresh(nodes.at(event.key === "Home" ? 0 : -1)?.id ?? null);
			return;
		}
		if (!node) return;
		if (event.key === "Enter") {
			event.preventDefault();
			this.actions.openNode(node.id);
		} else if (event.key === "Delete" || event.key === "Backspace") {
			event.preventDefault();
			this.actions.removeNode(node.id);
		} else if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
			event.preventDefault();
			const step = event.shiftKey ? 5 : 1;
			const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
			const dy = event.key === "ArrowDown" ? -step : event.key === "ArrowUp" ? step : 0;
			this.actions.commit(node.id, dx ? round(node.evolution + dx) : node.evolution, dy ? round(node.visibility + dy) : node.visibility);
		}
	}
}
