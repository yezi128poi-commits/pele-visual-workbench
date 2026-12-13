import { setIcon } from "obsidian";
import { t } from "../i18n";
import type { EditorRuntime } from "./runtime";
import { bindCanvasBlank, type CanvasBlankHandler } from "./canvasBlank";
import {
	addTimelinePeriod, addTimelineSection, deleteTimelinePeriod, deleteTimelineSection,
	moveTimelinePeriod, moveTimelineSection, renameTimelineSection, updateTimelinePeriodDate,
	updateTimelineTitle, type TimelineDoc,
} from "../timelineModel";

export interface TimelineCanvasHost {
	model(): TimelineDoc;
	edit(change: (doc: TimelineDoc) => void): boolean;
	select(uid: string | null): void;
	details(uid: string): void;
	blank(): void;
	runtime: EditorRuntime;
}

type Move =
	| { kind: "section"; uid: string; index: number }
	| { kind: "period"; uid: string; sectionUid: string | null; index: number };

export function mountTimelineCanvas(host: HTMLElement, options: TimelineCanvasHost) {
	const doc = host.ownerDocument;
	const win = doc.defaultView!;
	const listeners = new win.AbortController();
	let selected: string | null = null;
	let drag: { move: Move; pointer: number; x: number; y: number; active: boolean } | null = null;
	let gesture: AbortController | null = null;
	let marker: HTMLElement | null = null;
	let blankHandler: CanvasBlankHandler | null = null;

	function cancelDrag(): boolean {
		const wasActive = drag?.active ?? false;
		gesture?.abort();
		gesture = null;
		drag = null;
		marker?.removeClass("is-drop-target", "is-drop-after");
		marker = null;
		host.removeClass("is-dragging");
		return wasActive;
	}

	function paintSelection(): void {
		for (const card of Array.from(host.querySelectorAll<HTMLElement>("[data-period]"))) {
			card.toggleClass("is-selected", card.dataset.period === selected);
		}
	}

	function select(uid: string | null): void {
		if (selected === uid) return;
		selected = uid;
		paintSelection();
		options.select(uid);
	}

	function groups() {
		const model = options.model();
		return [
			{ uid: null, name: model.sections.length ? t("未分组") : "", periods: model.periods.filter((item) => item.sectionUid === null) },
			...model.sections,
		];
	}

	function move(item: Move): void {
		if (!options.edit((model) => {
			if (item.kind === "section") moveTimelineSection(model, item.uid, item.index);
			else moveTimelinePeriod(model, item.uid, item.sectionUid, item.index);
		})) return;
		const group = Array.from(host.querySelectorAll<HTMLElement>("[data-section]")).find((el) => el.dataset.section === item.uid);
		const card = Array.from(host.querySelectorAll<HTMLElement>("[data-period]")).find((el) => el.dataset.period === item.uid);
		(card ?? group)?.querySelector<HTMLButtonElement>(".pg-timeline-grip")?.focus({ preventScroll: true });
	}

	function dropAt(item: Move, x: number, y: number): Move | null {
		const target = doc.elementFromPoint?.(x, y);
		const group = target?.closest<HTMLElement>("[data-section]");
		if (!group || !host.contains(group)) return null;
		const sectionUid = group.dataset.section || null;
		const card = target?.closest<HTMLElement>("[data-period]");
		const nextMarker = item.kind === "section" ? group : card ?? group;
		if (item.kind === "section" && !sectionUid) return null;
		const rect = nextMarker.getBoundingClientRect();
		const horizontal = item.kind === "period" && win.getComputedStyle(group.querySelector(".pg-timeline-track")!).flexDirection === "row";
		const after = horizontal ? x >= rect.left + rect.width / 2 : y >= rect.top + rect.height / 2;
		marker = nextMarker;
		marker.addClass("is-drop-target");
		marker.toggleClass("is-drop-after", after);
		const model = options.model();
		if (item.kind === "section") {
			const source = model.sections.findIndex((entry) => entry.uid === item.uid);
			const slot = model.sections.findIndex((entry) => entry.uid === sectionUid) + Number(after);
			return { ...item, index: slot - Number(source < slot) };
		}
		const peers = model.periods.filter((entry) => entry.sectionUid === sectionUid);
		const source = peers.findIndex((entry) => entry.uid === item.uid);
		const slot = card ? peers.findIndex((entry) => entry.uid === card.dataset.period) + Number(after) : peers.length;
		return { ...item, sectionUid, index: slot - Number(source >= 0 && source < slot) };
	}

	function grip(parent: HTMLElement, label: string, item: Move): void {
		const button = iconButton(parent, "grip-vertical", label);
		button.addClass("pg-timeline-grip");
		button.addEventListener("keydown", (event) => {
			const key = event.key;
			if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(key)) return;
			const step = key === "ArrowLeft" || key === "ArrowUp" ? -1 : 1;
			event.preventDefault();
			if (item.kind === "section") {
				move({ ...item, index: item.index + step });
				return;
			}
			if (event.shiftKey) {
				const lanes = groups();
				const current = lanes.findIndex((lane) => lane.uid === item.sectionUid);
				const target = lanes[current + step];
				if (target) move({ ...item, sectionUid: target.uid, index: target.periods.length });
			} else move({ ...item, index: item.index + step });
		});
		button.addEventListener("pointerdown", (event) => {
			if (event.button !== 0) return;
			cancelDrag();
			drag = { move: item, pointer: event.pointerId, x: event.clientX, y: event.clientY, active: false };
			gesture = new win.AbortController();
			const signal = gesture.signal;
			win.addEventListener("pointermove", (next) => {
				if (!drag || next.pointerId !== drag.pointer) return;
				if (!drag.active && Math.hypot(next.clientX - drag.x, next.clientY - drag.y) < 5) return;
				drag.active = true;
				next.preventDefault();
				host.addClass("is-dragging");
				marker?.removeClass("is-drop-target", "is-drop-after");
				marker = null;
				dropAt(drag.move, next.clientX, next.clientY);
			}, { signal });
			win.addEventListener("pointerup", (next) => {
				if (!drag || next.pointerId !== drag.pointer) return;
				if (drag.active) blankHandler?.suppressNextClick();
				marker?.removeClass("is-drop-target", "is-drop-after");
				const destination = drag.active ? dropAt(drag.move, next.clientX, next.clientY) : null;
				cancelDrag();
				if (destination) move(destination);
			}, { signal });
			win.addEventListener("pointercancel", (next) => {
				if (next.pointerId === drag?.pointer) cancelDrag();
			}, { signal });
			win.addEventListener("blur", cancelDrag, { signal });
		});
	}

	blankHandler = bindCanvasBlank(host, options.runtime,
		"[data-period], button, input, textarea, select, a, [contenteditable=true]",
		() => {
			select(null);
			options.blank();
		});

	function inline(parent: HTMLElement, label: string, value: string, commit: (value: string) => boolean): void {
		const button = parent.createEl("button", { cls: "pg-timeline-inline", text: value || label, attr: { type: "button", "aria-label": label } });
		button.addEventListener("click", () => {
			const input = doc.createElement("input");
			input.value = value;
			input.setAttribute("aria-label", label);
			let cancelled = false;
			button.replaceWith(input);
			input.focus();
			input.select();
			input.addEventListener("blur", () => {
				if (!cancelled && input.dataset.pgCancelEdit !== "true" && input.value !== value) commit(input.value);
				input.replaceWith(button);
			}, { once: true });
			input.addEventListener("keydown", (event) => {
				if (event.key === "Escape") {
					cancelled = true;
					input.dataset.pgCancelEdit = "true";
					input.value = value;
					event.preventDefault();
					event.stopPropagation();
					input.blur();
				} else if (event.key === "Enter" && !event.isComposing) {
					event.preventDefault();
					input.blur();
				}
			});
		});
	}

	function refresh(): void {
		cancelDrag();
		const model = options.model();
		const { scrollLeft, scrollTop } = host;
		if (selected && !model.periods.some((period) => period.uid === selected)) select(null);
		host.empty();
		host.toggleClass("is-td", model.direction === "TD");
		const toolbar = host.createDiv({ cls: "pg-timeline-toolbar" });
		inline(toolbar, t("图表标题"), model.title, (value) => options.edit((next) => updateTimelineTitle(next, value)));
		toolbar.createEl("button", { text: t("+ 新建分组"), attr: { type: "button" } }).addEventListener("click", () => {
			options.edit((next) => addTimelineSection(next, t("新分组")));
		});
		for (const lane of groups()) {
			const group = host.createEl("section", { cls: "pg-timeline-group", attr: { "data-section": lane.uid ?? "" } });
			const head = group.createDiv({ cls: "pg-timeline-toolbar" });
			const sectionUid = lane.uid;
			if (sectionUid !== null) {
				grip(head, t("移动分组"), { kind: "section", uid: sectionUid, index: model.sections.findIndex((entry) => entry.uid === sectionUid) });
				inline(head, t("分组名称"), lane.name, (value) => options.edit((next) => renameTimelineSection(next, sectionUid, value)));
				const remove = iconButton(head, "trash-2", t("删除分组"));
				remove.addEventListener("click", () => {
					if (lane.periods.length && !win.confirm(t("删除此分组及其中的全部时间点？"))) return;
					options.edit((next) => deleteTimelineSection(next, sectionUid));
				});
			} else if (lane.name) head.createSpan({ text: lane.name });
			head.createEl("button", { text: t("+ 时间点"), attr: { type: "button" } }).addEventListener("click", () => {
				let uid = "";
				if (options.edit((next) => { uid = addTimelinePeriod(next, sectionUid, t("新时间点")); })) select(uid);
			});
			const track = group.createDiv({ cls: "pg-timeline-track" });
			for (const [index, period] of lane.periods.entries()) {
				const card = track.createEl("article", { cls: "pg-timeline-card", attr: { "data-period": period.uid, tabindex: "0" } });
				const controls = card.createDiv({ cls: "pg-timeline-toolbar" });
				grip(controls, t("移动时间点（方向键排序，Shift + 方向键跨组）"), { kind: "period", uid: period.uid, sectionUid, index });
				inline(controls, t("时间点"), period.date, (value) => options.edit((next) => updateTimelinePeriodDate(next, period.uid, value)));
				iconButton(controls, "list", t("编辑事件")).addEventListener("click", () => {
					select(period.uid);
					options.details(period.uid);
				});
				iconButton(controls, "trash-2", t("删除时间点")).addEventListener("click", () => {
					options.edit((next) => deleteTimelinePeriod(next, period.uid));
				});
				const events = card.createEl("ul");
				for (const event of period.events) {
					const entry = events.createEl("li", { cls: event.continuation ? "is-continuation" : "" });
					if (event.continuation) entry.createSpan({ cls: "pg-timeline-event-label", text: t("续写") });
					entry.createSpan({ text: event.text });
				}
				if (!period.events.length) card.createSpan({ cls: "pg-timeline-event-label", text: t("仅时间点") });
			}
		}
		paintSelection();
		host.scrollLeft = scrollLeft;
		host.scrollTop = scrollTop;
	}

	const selectCard = (event: Event): void => {
		const target = event.target as Element | null;
		if (typeof target?.closest !== "function") return;
		const card = target.closest<HTMLElement>("[data-period]");
		if (card && host.contains(card)) select(card.dataset.period ?? null);
	};
	host.addEventListener("click", selectCard, { signal: listeners.signal });
	host.addEventListener("focusin", selectCard, { signal: listeners.signal });
	refresh();
	return {
		refresh,
		cancelDrag,
		clearSelection(): boolean {
			if (!selected) return false;
			select(null);
			return true;
		},
		destroy(): void {
			cancelDrag();
			listeners.abort();
			blankHandler?.destroy();
			host.empty();
		},
	};
}

function iconButton(parent: HTMLElement, icon: string, label: string): HTMLButtonElement {
	const button = parent.createEl("button", { cls: "clickable-icon pg-icon", attr: { type: "button", title: label, "aria-label": label } });
	setIcon(button, icon);
	return button;
}
