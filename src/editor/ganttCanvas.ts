import { setIcon } from "obsidian";
import {
	moveGanttTask, setGanttTaskEnd, setGanttTaskStart,
	type GanttDoc, type GanttTask,
} from "../ganttModel";
import type { Pele } from "../pele";
import { t } from "../i18n";
import type { EditorRuntime } from "./runtime";
import { bindCanvasBlank, type CanvasBlankHandler } from "./canvasBlank";

const DAY = 86400000;

interface Dates {
	start: number;
	end: number;
}

type TaskEdit = (doc: GanttDoc) => GanttDoc;

interface CanvasOptions {
	win: Window & typeof globalThis;
	model(): GanttDoc;
	edit(change: TaskEdit, uid: string): boolean;
	select(uid: string): void;
	addTask(section: string | null): void;
	quickEdit(uid: string, anchor: HTMLElement): void;
	blank(): void;
	runtime: EditorRuntime;
}

function timestamp(value: unknown): number {
	if (!value || typeof value !== "object" || !("getTime" in value) || typeof value.getTime !== "function") return NaN;
	const time: unknown = value.getTime();
	return typeof time === "number" ? time : NaN;
}

/** Use the same calendar evaluation as the preview, including dependency and exclusion rules. */
export function resolveGanttDates(pele: Pele, source: string, now: number): Map<string, Dates> {
	const parsed = pele.parse?.(source);
	const dates = new Map<string, Dates>();
	if (!parsed || typeof parsed !== "object" || !("getTasks" in parsed) || typeof parsed.getTasks !== "function") return dates;
	const tasks: unknown = parsed.getTasks(now);
	if (!Array.isArray(tasks)) return dates;
	for (const row of tasks as unknown[]) {
		if (!row || typeof row !== "object" || !("id" in row) || typeof row.id !== "string"
			|| !("startTime" in row) || !("endTime" in row)) continue;
		const start = timestamp(row.startTime);
		const end = timestamp(row.endTime);
		if (Number.isFinite(start) && end >= start && Number.isFinite(end)) dates.set(row.id, { start, end });
	}
	return dates;
}

function dayNumber(time: number): number {
	const date = new Date(time);
	const day = new Date(0);
	day.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate());
	return day.getTime() / DAY;
}

function isoDay(day: number): string {
	const date = new Date(day * DAY);
	if (!Number.isFinite(+date) || date.getUTCFullYear() < 0 || date.getUTCFullYear() > 9999) {
		throw new Error(t("日期超出可编辑范围。"));
	}
	return date.toISOString().slice(0, 10);
}

function changeSchedule(doc: GanttDoc, task: GanttTask, dates: Dates, delta: number, resize: boolean): GanttDoc {
	if (!delta) return doc;
	if (resize) {
		const days = dayNumber(dates.end) - dayNumber(dates.start) + delta;
		if (days < (task.tags.includes("milestone") ? 0 : 1)) throw new Error(t("结束时间必须晚于开始时间。"));
		const end = task.end.kind === "date" ? isoDay(dayNumber(dates.end) + delta)
			: task.end.value.endsWith("w") && days % 7 === 0 ? days / 7 + "w" : days + "d";
		return setGanttTaskEnd(doc, task.uid, end);
	}
	const next = setGanttTaskStart(doc, task.uid, isoDay(dayNumber(dates.start) + delta));
	return task.end.kind === "date" ? setGanttTaskEnd(next, task.uid, isoDay(dayNumber(dates.end) + delta)) : next;
}

function control(host: HTMLElement, label: string, icon?: string): HTMLButtonElement {
	const button = host.createEl("button", { text: icon ? "" : label, attr: { type: "button", "aria-label": label, title: label } });
	if (icon) {
		button.addClass("clickable-icon", "pg-icon");
		setIcon(button, icon);
	}
	return button;
}

export function mountGanttCanvas(host: HTMLElement, options: CanvasOptions) {
	const doc = host.ownerDocument;
	const win = options.win;
	let cancel: (() => void) | null = null;
	let active = false;
	let selected: string | null = null;
	let suppressClick = false;
	let blankHandler: CanvasBlankHandler | null = null;

	function cancelDrag(): boolean {
		const consumed = active;
		cancel?.();
		return consumed;
	}

	function gesture(
		event: PointerEvent,
		update: (event: PointerEvent) => void,
		finish: (event: PointerEvent) => void,
		cleanup: () => void,
	): void {
		if (event.button !== 0) return;
		cancelDrag();
		const abort = new win.AbortController();
		const { signal } = abort;
		cancel = () => {
			abort.abort();
			cleanup();
			cancel = null;
			active = false;
		};
		win.addEventListener("pointermove", (next) => {
			if (next.pointerId !== event.pointerId) return;
			if (!active && Math.hypot(next.clientX - event.clientX, next.clientY - event.clientY) < 5) return;
			active = true;
			next.preventDefault();
			update(next);
		}, { signal });
		win.addEventListener("pointerup", (next) => {
			if (next.pointerId !== event.pointerId) return;
			const wasActive = cancelDrag();
			if (!wasActive) return;
			blankHandler?.suppressNextClick();
			suppressClick = true;
			finish(next);
		}, { signal });
		win.addEventListener("pointercancel", (next) => {
			if (next.pointerId === event.pointerId) cancelDrag();
		}, { signal });
		win.addEventListener("blur", cancelDrag, { signal });
	}

	function select(uid: string | null): void {
		selected = uid;
		host.querySelectorAll<HTMLElement>("[data-gantt-task]").forEach((row) => {
			row.toggleClass("is-selected", row.dataset.ganttTask === selected);
		});
	}

	function refresh(dates: ReadonlyMap<string, Dates>): void {
		cancelDrag();
		const { scrollLeft, scrollTop } = host;
		host.empty();
		const model = options.model();
		const byDay = model.dateFormat === "YYYY-MM-DD";
		const position = (time: number) => byDay ? dayNumber(time) : time;
		let min = Infinity;
		let max = -Infinity;
		for (const date of dates.values()) {
			min = Math.min(min, position(date.start));
			max = Math.max(max, position(date.end));
		}
		if (!Number.isFinite(min)) {
			min = 0;
			max = 0;
		}
		const span = Math.max(byDay ? 1 : 1000, max - min);
		const axisWidth = byDay ? Math.min(6000, Math.max(480, (span + 2) * 36)) : 720;
		const scale = axisWidth / (byDay ? span + 2 : span * 1.1);
		const displayDate = (value: number) => byDay ? isoDay(value)
			: model.dateFormat === "X" || model.dateFormat === "x" ? String(Math.round(value / (model.dateFormat === "X" ? 1000 : 1)))
			: new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(value);
		const grid = host.createDiv({ cls: "pg-gantt-grid" });
		grid.style.setProperty("--pg-gantt-axis-width", axisWidth + "px");
		const header = grid.createDiv({ cls: "pg-gantt-row pg-gantt-axis" });
		header.createDiv({ cls: "pg-gantt-name", text: t("任务") });
		const axis = header.createDiv({ cls: "pg-gantt-track" });
		const spacing = byDay ? Math.max(1, Math.ceil(95 / scale)) : span / 5;
		const ticks = Math.min(64, Math.floor(span / spacing) + 1);
		for (let index = 0; index < ticks; index += 1) {
			const tick = axis.createSpan({ text: dates.size ? displayDate(min + index * spacing) : "" });
			tick.style.left = index * spacing * scale + "px";
		}
		const groups = [
			{ uid: null, name: t("未分组") },
			...model.sections,
		];
		const rows = new Map<HTMLElement, { group: string | null; slot: number; task: GanttTask | null }>();
		for (const [groupIndex, group] of groups.entries()) {
			const tasks = model.tasks.filter((task) => task.sectionUid === group.uid);
			const heading = grid.createDiv({ cls: "pg-gantt-row pg-gantt-group" });
			const label = heading.createDiv({ cls: "pg-gantt-name" });
			label.createSpan({ text: group.name });
			control(label, t("添加任务"), "plus").addEventListener("click", () => options.addTask(group.uid));
			heading.createDiv({ cls: "pg-gantt-track" });
			rows.set(heading, { group: group.uid, slot: 0, task: null });
			for (const [slot, task] of tasks.entries()) {
				const row = grid.createDiv({ cls: "pg-gantt-row", attr: { "data-gantt-task": task.uid } });
				rows.set(row, { group: group.uid, slot, task });
				const name = row.createDiv({ cls: "pg-gantt-name" });
				const grip = control(name, t("排序（方向键移动，Shift + 方向键跨组）"), "grip-vertical");
				grip.addClass("pg-gantt-grip");
				const taskNameButton = control(name, task.name);
				taskNameButton.addEventListener("click", () => options.select(task.uid));
				taskNameButton.addEventListener("dblclick", (event) => {
					event.preventDefault();
					event.stopPropagation();
					options.quickEdit(task.uid, taskNameButton);
				});
				const reorder = (sectionUid: string | null, at: number): void => {
					if (options.edit((next) => moveGanttTask(next, task.uid, sectionUid, at), task.uid)) {
						Array.from(host.querySelectorAll<HTMLElement>("[data-gantt-task]"))
							.find((item) => item.dataset.ganttTask === task.uid)?.querySelector<HTMLButtonElement>(".pg-gantt-grip")?.focus({ preventScroll: true });
					}
				};
				grip.addEventListener("keydown", (event) => {
					if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
					event.preventDefault();
					const step = event.key === "ArrowUp" ? -1 : 1;
					if (!event.shiftKey) reorder(group.uid, slot + step);
					else {
						const target = groups[groupIndex + step];
						if (target) reorder(target.uid, model.tasks.filter((item) => item.sectionUid === target.uid).length);
					}
				});
				grip.addEventListener("pointerdown", (event) => {
					let marker: HTMLElement | null = null;
					const targetAt = (next: PointerEvent) => {
						const target = doc.elementFromPoint?.(next.clientX, next.clientY)?.closest<HTMLElement>(".pg-gantt-row");
						return target && rows.has(target) ? target : null;
					};
					gesture(event, (next) => {
						marker?.removeClass("is-drop-target");
						marker = targetAt(next);
						marker?.addClass("is-drop-target");
					}, (next) => {
						const target = targetAt(next);
						const hit = target ? rows.get(target) : undefined;
						if (!target || !hit || hit.task?.uid === task.uid) return;
						const rect = target.getBoundingClientRect();
						const at = hit.slot + Number(!!hit.task && next.clientY >= rect.top + rect.height / 2);
						reorder(hit.group, at - Number(group.uid === hit.group && slot < at));
					}, () => marker?.removeClass("is-drop-target"));
				});
				const track = row.createDiv({ cls: "pg-gantt-track" });
				const date = dates.get(task.id);
				if (!date) {
					track.createSpan({ cls: "pg-gantt-unavailable", text: t("无可用排期坐标") });
					continue;
				}
				const left = (position(date.start) - min) * scale;
				const width = Math.max(14, (position(date.end) - position(date.start)) * scale);
				const bar = track.createDiv({ cls: "pg-gantt-bar", attr: { "data-bar": task.uid, tabindex: "0" } });
				for (const tag of task.tags) bar.addClass("is-" + tag);
				bar.style.left = left + "px";
				bar.style.width = width + "px";
				bar.addEventListener("dblclick", (event) => {
					event.preventDefault();
					event.stopPropagation();
					options.quickEdit(task.uid, bar);
				});
				const shift = control(bar, t("平移") + " · " + task.name);
				shift.textContent = task.name;
				const resize = control(bar, t("调整工期") + " · " + task.name, "grip-vertical");
				resize.addClass("pg-gantt-resize");
				const bind = (button: HTMLButtonElement, isResize: boolean, enabled: boolean) => {
					if (!enabled) {
						button.setAttribute("aria-disabled", "true");
						button.title = task.drag.reason ?? t("此排期需要在详情中编辑。");
					}
					button.addEventListener("click", () => {
						if (!suppressClick) options.select(task.uid);
						suppressClick = false;
					});
					button.addEventListener("pointerdown", (down) => {
						suppressClick = false;
						if (!enabled || !byDay) return;
						const origin = host.scrollLeft;
						const delta = (next: PointerEvent) => Math.round((next.clientX - down.clientX + host.scrollLeft - origin) / scale);
						gesture(down, (next) => {
							const px = delta(next) * scale;
							bar.addClass("is-candidate");
							if (isResize) bar.style.width = Math.max(14, width + px) + "px";
							else bar.style.left = left + px + "px";
						}, (next) => {
							const days = delta(next);
							if (days) options.edit((current) => changeSchedule(current, task, date, days, isResize), task.uid);
						}, () => {
							bar.removeClass("is-candidate");
							bar.style.left = left + "px";
							bar.style.width = width + "px";
						});
					});
				};
				bind(shift, false, task.drag.shift);
				bind(resize, true, task.drag.resizeEnd);
			}
		}
		select(selected);
		host.scrollLeft = scrollLeft;
		host.scrollTop = scrollTop;
	}

	blankHandler = bindCanvasBlank(host, options.runtime,
		".pg-gantt-bar, .pg-gantt-name, .pg-gantt-axis, button, input, textarea, select, a, [contenteditable=true]",
		() => {
			selected = null;
			select(null);
			options.blank();
		});

	return { refresh, select, cancelDrag, destroy: () => { cancelDrag(); blankHandler?.destroy(); host.empty(); } };
}
