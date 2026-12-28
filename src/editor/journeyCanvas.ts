import { t } from "../i18n";
import {
	cloneJourneyDraft,
	journeyTasksOf,
	moveJourneyTask,
	type JourneyDraft,
	type JourneyDraftTask,
	type JourneyScore,
} from "../journeyModel";
import { openAnchoredEditor, type AnchoredEditor } from "./floating";

const DRAG_START = 3;
const CARD_STEP = 124;
const LANE_MIN = 220;

export interface JourneyCanvasChange {
	/** Record exactly one undo step (drag end, keyboard move/delete). */
	history?: boolean;
	/** Rebuild the drawer/table after add/delete/move. */
	rebuild?: boolean;
	focusTask?: string | null;
}

export interface JourneyCanvasHost {
	/** Live draft; the canvas mutates task score during a drag, then commits. */
	draft(): JourneyDraft;
	replaceDraft(draft: JourneyDraft): void;
	markChanged(options?: JourneyCanvasChange): void;
	addTask(sectionId: string | null): void;
	deleteTask(taskId: string): void;
	openTask(taskId: string): void;
	notify(message: string): void;
	floatingRoot?: HTMLElement;
}

export interface JourneyCanvasController {
	refresh(focusTaskId?: string | null): void;
	cancel(): boolean;
	commitEditor?(): boolean;
	destroy(): void;
}


function scoreLabel(score: number): string {
	return t("评分 {n}").replace("{n}", String(score));
}

function taskLabel(task: JourneyDraftTask, section: string): string {
	const actors = task.actors.length > 0 ? t("参与者：") + task.actors.join(", ") : t("未填参与者");
	return `${task.name}，${scoreLabel(task.score)}，${section}，${actors}。${t("方向键改评分；Alt+方向键移动；Delete 删除；Enter 打开字段。")}`;
}

interface DragState {
	taskId: string;
	card: HTMLButtonElement;
	startDraft: JourneyDraft;
	startX: number;
	startY: number;
	moved: boolean;
	targetSection: string | null;
	targetIndex: number;
	targetScore: JourneyScore;
	ghost: HTMLElement | null;
	insert: HTMLElement | null;
	guide: HTMLElement | null;
	pointerX: number;
	pointerY: number;
}

/**
 * Journey semantic canvas.
 *
 * Sections are lanes, each task is a card whose vertical position is its 1–5
 * score. A drag only mutates the draft; pointerup performs one move + one undo
 * step. Escape/pointercancel/blur restore the pre-drag draft. The Pele SVG is
 * never used as the editing surface.
 */
export function mountJourneyCanvas(container: HTMLElement, host: JourneyCanvasHost): JourneyCanvasController {
	const doc = container.ownerDocument;
	const win = doc.defaultView ?? window;
	function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = ""): HTMLElementTagNameMap[K] {
		const node = doc.createElement(tag);
		if (cls) node.className = cls;
		return node;
	}
	const root = el("div", "pg-journey-canvas");
	const help = el("p", "pg-journey-help");
	help.textContent = t("拖动卡片改评分或移动分段；方向键改评分，Alt+方向键移动，Delete 删除，Enter 打开字段。");
	const live = el("p", "pg-journey-live");
	live.setAttribute("role", "status");
	live.setAttribute("aria-live", "polite");
	const scroll = el("div", "pg-journey-scroll");
	const board = el("div", "pg-journey-board");
	const pan = el("div", "pg-journey-pan");
	const panLeft = el("button", "pg-journey-pan-btn pg-journey-pan-left");
	panLeft.type = "button";
	panLeft.textContent = "‹";
	panLeft.setAttribute("aria-label", t("向左滚动"));
	panLeft.title = t("向左滚动");
	const panRight = el("button", "pg-journey-pan-btn pg-journey-pan-right");
	panRight.type = "button";
	panRight.textContent = "›";
	panRight.setAttribute("aria-label", t("向右滚动"));
	panRight.title = t("向右滚动");
	pan.append(panLeft, panRight);
	const trend = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
	trend.classList.add("pg-journey-trend");
	trend.setAttribute("aria-hidden", "true");
	board.append(trend);
	scroll.append(board);
	root.append(help, live, scroll, pan);
	container.append(root);

	let disposed = false;
	let dragging: DragState | null = null;
	let editor: AnchoredEditor | null = null;
	let resizeObserver: ResizeObserver | null = null;
	let resizeFrame = 0;

	const schedule = (run: () => void): void => {
		if (typeof win.requestAnimationFrame === "function") win.requestAnimationFrame(run);
		else win.setTimeout(run, 0);
	};

	const announce = (message: string): void => {
		live.textContent = message;
		host.notify(message);
	};

	const updatePan = (): void => {
		const max = scroll.scrollWidth - scroll.clientWidth;
		const scrollable = max > 1;
		panLeft.hidden = !scrollable || scroll.scrollLeft <= 1;
		panRight.hidden = !scrollable || scroll.scrollLeft >= max - 1;
	};

	const scrollPage = (direction: -1 | 1): void => {
		const step = Math.max(160, Math.round(scroll.clientWidth * 0.8));
		if (typeof scroll.scrollBy === "function") {
			scroll.scrollBy({ left: direction * step, behavior: "smooth" });
		} else {
			scroll.scrollLeft += direction * step;
		}
	};
	panLeft.addEventListener("click", () => scrollPage(-1));
	panRight.addEventListener("click", () => scrollPage(1));

	let edgeFrame: number | null = null;
	const stopEdgeScroll = (): void => {
		if (edgeFrame !== null) win.cancelAnimationFrame(edgeFrame);
		edgeFrame = null;
	};
	const edgeStep = (): void => {
		edgeFrame = null;
		const state = dragging;
		if (!state) return;
		const rect = scroll.getBoundingClientRect();
		let delta = 0;
		if (state.pointerX < rect.left + 36) delta = -Math.min(18, (rect.left + 36 - state.pointerX) / 2);
		else if (state.pointerX > rect.right - 36) delta = Math.min(18, (state.pointerX - (rect.right - 36)) / 2);
		if (!delta) return;
		const before = scroll.scrollLeft;
		scroll.scrollLeft += delta;
		updatePan();
		if (scroll.scrollLeft !== before) edgeFrame = win.requestAnimationFrame(edgeStep);
	};
	const ensureEdgeScroll = (): void => {
		if (edgeFrame === null) edgeFrame = win.requestAnimationFrame(edgeStep);
	};

	const focusCard = (taskId: string | null | undefined): void => {
		if (!taskId) return;
		const card = allCards().find((item) => item.dataset.taskId === taskId);
		card?.focus({ preventScroll: true });
		card?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
	};

	const laneTitle = (sectionId: string | null): string => {
		if (sectionId === null) return t("未分段任务");
		return host.draft().sections.find((section) => section.id === sectionId)?.name ?? t("分段");
	};

	const paintTrend = (): void => {
		const cards = Array.from(board.querySelectorAll<HTMLButtonElement>("button.pg-journey-card"));
		const boardRect = board.getBoundingClientRect();
		if (cards.length < 2 || !boardRect.width || !boardRect.height) {
			trend.replaceChildren();
			trend.setAttribute("viewBox", "0 0 1 1");
			return;
		}
		const points = cards.map((card) => {
			const rect = card.getBoundingClientRect();
			return `${rect.left - boardRect.left + rect.width / 2},${rect.top - boardRect.top + rect.height / 2}`;
		});
		trend.setAttribute("viewBox", `0 0 ${boardRect.width} ${boardRect.height}`);
		trend.setAttribute("width", String(boardRect.width));
		trend.setAttribute("height", String(boardRect.height));
		const line = doc.createElementNS("http://www.w3.org/2000/svg", "polyline");
		line.setAttribute("points", points.join(" "));
		line.setAttribute("fill", "none");
		line.setAttribute("stroke", "var(--pg-color-info)");
		line.setAttribute("stroke-width", "1.5");
		line.setAttribute("stroke-linejoin", "round");
		line.setAttribute("stroke-linecap", "round");
		line.setAttribute("opacity", "0.55");
		trend.replaceChildren(line);
	};

	const renderLane = (sectionId: string | null): void => {
		const draft = host.draft();
		const tasks = journeyTasksOf(draft, sectionId);
		const lane = el("section", "pg-journey-lane");
		lane.dataset.sectionId = sectionId ?? "";
		lane.dataset.unfiled = sectionId === null ? "true" : "false";
		lane.style.width = `${Math.max(LANE_MIN, 16 + tasks.length * CARD_STEP)}px`;
		const head = el("div", "pg-journey-lane-head");
		const name = el("span", "pg-journey-lane-name");
		name.textContent = laneTitle(sectionId);
		const count = el("span", "pg-journey-lane-count");
		count.textContent = String(tasks.length);
		const add = el("button", "pg-mini pg-journey-lane-add");
		add.type = "button";
		add.textContent = t("添加任务");
		add.addEventListener("click", () => host.addTask(sectionId));
		head.append(name, count, add);
		const plot = el("div", "pg-journey-lane-plot");
		plot.dataset.sectionId = sectionId ?? "";
		plot.setAttribute("role", "group");
		plot.setAttribute("aria-label", laneTitle(sectionId) + t("，评分 5 在上、1 在下。"));
		for (let score = 5; score >= 1; score -= 1) {
			const tick = el("span", "pg-journey-tick");
			tick.style.top = `${((5 - score) / 4) * 100}%`;
			tick.textContent = String(score);
			plot.append(tick);
		}
		if (tasks.length === 0) {
			const empty = el("button", "pg-journey-empty");
			empty.type = "button";
			empty.textContent = sectionId === null ? t("还没有任务。点这里添加。") : t("空分段，可拖入任务或点这里添加。");
			empty.addEventListener("click", () => host.addTask(sectionId));
			plot.append(empty);
		}
		tasks.forEach((task, index) => {
			const card = el("button", "pg-journey-card");
			card.type = "button";
			card.dataset.taskId = task.id;
			card.dataset.sectionId = sectionId ?? "";
			card.dataset.index = String(index);
			card.style.left = `${8 + index * CARD_STEP}px`;
			card.style.top = `${((5 - task.score) / 4) * 100}%`;
			card.setAttribute("aria-label", taskLabel(task, laneTitle(sectionId)));
			card.title = taskLabel(task, laneTitle(sectionId));
			const badge = el("span", "pg-journey-card-score");
			badge.textContent = String(task.score);
			const label = el("span", "pg-journey-card-name");
			label.textContent = task.name;
			const actors = el("span", "pg-journey-card-actors");
			actors.textContent = task.actors.length > 0 ? task.actors.join(", ") : t("未填参与者");
			card.append(badge, label, actors);
			card.addEventListener("pointerdown", (event) => startDrag(event, task.id, card));
			card.addEventListener("keydown", (event) => onCardKey(event, task.id, card));
			card.addEventListener("dblclick", (event) => {
				event.preventDefault();
				event.stopPropagation();
				openInlineTask(task.id, card);
			});
			plot.append(card);
		});
		lane.append(head, plot);
		board.append(lane);
	};

	const render = (focusId?: string | null): void => {
		const wanted = focusId === undefined ? activeTaskId() : focusId;
		// 移除 lane 会让 board 暂时塌缩，浏览器会把 scrollLeft 归零；先记住再恢复。
		const keepLeft = scroll.scrollLeft;
		const keepTop = scroll.scrollTop;
		board.querySelectorAll(".pg-journey-lane").forEach((lane) => lane.remove());
		// Keep the SVG first so the cards paint above it.
		board.append(trend);
		renderLane(null);
		for (const section of host.draft().sections) renderLane(section.id);
		scroll.scrollLeft = keepLeft;
		scroll.scrollTop = keepTop;
		schedule(() => {
			if (disposed) return;
			scroll.scrollLeft = keepLeft;
			scroll.scrollTop = keepTop;
			paintTrend();
			updatePan();
			focusCard(wanted);
		});
	};

	const activeTaskId = (): string | null => {
		const active = doc.activeElement;
		if (active instanceof HTMLElement && board.contains(active)) return active.dataset.taskId ?? null;
		return null;
	};

	const cardFor = (taskId: string): HTMLButtonElement | null =>
		allCards().find((item) => item.dataset.taskId === taskId) ?? null;

	const allCards = (): HTMLButtonElement[] => Array.from(board.querySelectorAll<HTMLButtonElement>("button.pg-journey-card"));

	const globalTasks = (): Array<{ task: JourneyDraftTask; sectionId: string | null; index: number }> => {
		const out: Array<{ task: JourneyDraftTask; sectionId: string | null; index: number }> = [];
		for (const sectionId of [null, ...host.draft().sections.map((section) => section.id)]) {
			journeyTasksOf(host.draft(), sectionId).forEach((task, index) => out.push({ task, sectionId, index }));
		}
		return out;
	};

	const focusRelative = (taskId: string, delta: number): void => {
		const cards = allCards();
		const at = cards.findIndex((card) => card.dataset.taskId === taskId);
		if (at < 0) return;
		const next = cards[Math.max(0, Math.min(cards.length - 1, at + delta))];
		next?.focus({ preventScroll: true });
	};

	const applyMove = (taskId: string, sectionId: string | null, index: number, score?: JourneyScore): void => {
		const draft = host.draft();
		const next = moveJourneyTask(draft, taskId, sectionId, index);
		const task = next.tasks.find((item) => item.id === taskId);
		if (task && score !== undefined) task.score = score;
		host.replaceDraft(next);
		host.markChanged({ history: true, rebuild: true, focusTask: taskId });
	};

	const sectionAt = (clientX: number, clientY: number): { sectionId: string | null; plane: HTMLElement } | null => {
		const lanes = Array.from(board.querySelectorAll<HTMLElement>(".pg-journey-lane"));
		let best: { sectionId: string | null; plane: HTMLElement; distance: number } | null = null;
		for (const lane of lanes) {
			const plane = lane.querySelector<HTMLElement>(".pg-journey-lane-plot");
			if (!plane) continue;
			const rect = plane.getBoundingClientRect();
			const dx = clientX < rect.left ? rect.left - clientX : clientX > rect.right ? clientX - rect.right : 0;
			if (!best || dx < best.distance) {
				best = { sectionId: lane.dataset.unfiled === "true" ? null : lane.dataset.sectionId ?? null, plane, distance: dx };
			}
		}
		return best ? { sectionId: best.sectionId, plane: best.plane } : null;
	};

	const scoreAt = (plane: HTMLElement, clientY: number): JourneyScore => {
		const rect = plane.getBoundingClientRect();
		const ratio = rect.height > 0 ? (clientY - rect.top) / rect.height : 0.5;
		const raw = Math.round(1 + (1 - ratio) * 4);
		return Math.max(1, Math.min(5, raw)) as JourneyScore;
	};

	const insertionAt = (plane: HTMLElement, clientX: number, dragged: string): { index: number; left: number } => {
		const cards = Array.from(plane.querySelectorAll<HTMLButtonElement>("button.pg-journey-card")).filter((card) => card.dataset.taskId !== dragged);
		let index = cards.length;
		for (let at = 0; at < cards.length; at += 1) {
			const rect = cards[at].getBoundingClientRect();
			if (clientX < rect.left + rect.width / 2) {
				index = at;
				break;
			}
		}
		const planeRect = plane.getBoundingClientRect();
		const left = index < cards.length
			? cards[index].getBoundingClientRect().left - planeRect.left - 6
			: cards.length > 0
				? cards[cards.length - 1].getBoundingClientRect().right - planeRect.left + 2
				: 8;
		return { index, left };
	};

	const positionInsert = (state: DragState, plane: HTMLElement, index: number, left: number): void => {
		if (!state.insert) {
			state.insert = el("div", "pg-journey-insert");
			board.append(state.insert);
		}
		const boardRect = board.getBoundingClientRect();
		const planeRect = plane.getBoundingClientRect();
		state.insert.style.left = `${planeRect.left - boardRect.left + left}px`;
		state.insert.style.top = `${planeRect.top - boardRect.top + 8}px`;
		state.insert.style.height = `${Math.max(40, planeRect.height - 16)}px`;
		state.insert.dataset.index = String(index);
	};

	const positionGuide = (state: DragState, plane: HTMLElement, score: JourneyScore): void => {
		if (!state.guide) {
			state.guide = el("div", "pg-journey-guide");
			board.append(state.guide);
		}
		const boardRect = board.getBoundingClientRect();
		const planeRect = plane.getBoundingClientRect();
		state.guide.style.left = `${planeRect.left - boardRect.left}px`;
		state.guide.style.top = `${planeRect.top - boardRect.top + ((5 - score) / 4) * planeRect.height}px`;
		state.guide.style.width = `${planeRect.width}px`;
		state.guide.dataset.score = String(score);
	};

	const cleanupDrag = (): void => {
		win.removeEventListener("pointermove", onMove);
		win.removeEventListener("pointerup", onUp);
		win.removeEventListener("pointercancel", onCancel);
		win.removeEventListener("blur", onBlur);
		board.classList.remove("is-dragging");
		stopEdgeScroll();
	};

	const finishDrag = (commit: boolean, silent = false): void => {
		const state = dragging;
		dragging = null;
		cleanupDrag();
		if (!state) return;
		state.card.classList.remove("is-dragging");
		state.ghost?.remove();
		state.insert?.remove();
		state.guide?.remove();
		if (!state.moved) {
			if (!silent) state.card.focus({ preventScroll: true });
			return;
		}
		if (commit) {
			host.replaceDraft(state.startDraft);
			applyMove(state.taskId, state.targetSection, state.targetIndex, state.targetScore);
			announce(`${t("已移动")} ${laneTitle(state.targetSection)}，${scoreLabel(state.targetScore)}。`);
		} else {
			host.replaceDraft(state.startDraft);
			host.markChanged({ rebuild: true, focusTask: state.taskId });
			if (!silent) announce(t("已取消本次拖动，顺序和评分已恢复。"));
		}
	};

	const onHistoryKey = (event: KeyboardEvent): void => {
		if (!dragging) return;
		if (!(event.ctrlKey || event.metaKey)) return;
		const key = event.key.toLowerCase();
		if (key !== "z" && key !== "y") return;
		event.preventDefault();
		event.stopPropagation();
		event.stopImmediatePropagation();
		finishDrag(false);
		announce(t("已取消本次拖动；历史未改变。"));
	};
	win.addEventListener("keydown", onHistoryKey, true);

	const onMove = (event: PointerEvent): void => {
		const state = dragging;
		if (!state) return;
		const dx = event.clientX - state.startX;
		const dy = event.clientY - state.startY;
		if (!state.moved && Math.abs(dx) < DRAG_START && Math.abs(dy) < DRAG_START) return;
		if (!state.moved) {
			state.moved = true;
			state.card.classList.add("is-dragging");
			board.classList.add("is-dragging");
			const ghost = state.card.cloneNode(true) as HTMLElement;
			ghost.classList.add("pg-journey-ghost");
			ghost.removeAttribute("data-task-id");
			state.ghost = ghost;
			doc.body.append(ghost);
		}
		state.pointerX = event.clientX;
		state.pointerY = event.clientY;
		const target = sectionAt(event.clientX, event.clientY);
		if (!target) return;
		const score = scoreAt(target.plane, event.clientY);
		const insertion = insertionAt(target.plane, event.clientX, state.taskId);
		state.targetSection = target.sectionId;
		state.targetIndex = insertion.index;
		state.targetScore = score;
		const task = host.draft().tasks.find((item) => item.id === state.taskId);
		if (task && task.score !== score) {
			task.score = score;
			host.markChanged({});
		}
		if (state.ghost) {
			// Ghost 的垂直中心吸附到目标评分线，避免拖动时与等级刻度错位。
			const planeRect = target.plane.getBoundingClientRect();
			const ghostHeight = state.card.getBoundingClientRect().height || 52;
			state.ghost.style.left = `${event.clientX + 12}px`;
			state.ghost.style.top = `${planeRect.top + ((5 - score) / 4) * planeRect.height - ghostHeight / 2}px`;
			const badge = state.ghost.querySelector(".pg-journey-card-score");
			if (badge) badge.textContent = String(score);
		}
		positionInsert(state, target.plane, insertion.index, insertion.left);
		positionGuide(state, target.plane, score);
		announce(`${laneTitle(target.sectionId)}，${scoreLabel(score)}，${t("松手提交。")}`);
		ensureEdgeScroll();
		event.preventDefault();
	};

	const onUp = (): void => finishDrag(true);
	const onCancel = (): void => finishDrag(false);
	const onBlur = (): void => finishDrag(false);

	const startDrag = (event: PointerEvent, taskId: string, card: HTMLButtonElement): void => {
		editor?.dismiss();
		if (event.button !== 0 && event.pointerType !== "touch") return;
		if (dragging) finishDrag(false);
		card.focus({ preventScroll: true });
		event.preventDefault();
		dragging = {
			taskId,
			card,
			startDraft: cloneJourneyDraft(host.draft()),
			startX: event.clientX,
			startY: event.clientY,
			moved: false,
			targetSection: card.dataset.sectionId || null,
			targetIndex: Number(card.dataset.index ?? 0),
			targetScore: host.draft().tasks.find((task) => task.id === taskId)?.score ?? 3,
			ghost: null,
			insert: null,
			guide: null,
			pointerX: event.clientX,
			pointerY: event.clientY,
		};
		win.addEventListener("pointermove", onMove);
		win.addEventListener("pointerup", onUp);
		win.addEventListener("pointercancel", onCancel);
		win.addEventListener("blur", onBlur);
	};

	const openInlineTask = (taskId: string, card: HTMLButtonElement): void => {
		const task = host.draft().tasks.find((item) => item.id === taskId);
		if (!task) return;
		editor?.dismiss();
		editor = openAnchoredEditor(host.floatingRoot ?? container, card, t("编辑任务"), (form) => {
			const makeLabel = (label: string): HTMLLabelElement => {
				const wrap = form.ownerDocument.createElement("label");
				wrap.textContent = label;
				form.append(wrap);
				return wrap;
			};
			const text = (label: string, value: string): HTMLInputElement => {
				const wrap = makeLabel(label);
				const input = form.ownerDocument.createElement("input");
				input.className = "pg-input";
				input.type = "text";
				wrap.append(input);
				input.value = value;
				return input;
			};
			const name = text(t("任务名"), task.name);
			const scoreWrap = makeLabel(t("评分"));
			const score = form.ownerDocument.createElement("select");
			score.className = "pg-input";
			scoreWrap.append(score);
			for (const value of [1, 2, 3, 4, 5]) {
				const option = form.ownerDocument.createElement("option");
				option.value = String(value);
				option.textContent = String(value);
				score.append(option);
			}
			score.value = String(task.score);
			const actors = text(t("参与者"), task.actors.join(", "));
			const sectionWrap = makeLabel(t("所属分段"));
			const section = form.ownerDocument.createElement("select");
			section.className = "pg-input";
			sectionWrap.append(section);
			const unfiled = form.ownerDocument.createElement("option");
			unfiled.value = "";
			unfiled.textContent = t("未分段任务");
			section.append(unfiled);
			for (const item of host.draft().sections) {
				const option = form.ownerDocument.createElement("option");
				option.value = item.id;
				option.textContent = item.name;
				section.append(option);
			}
			section.value = task.sectionId ?? "";
			return () => {
				const nextName = name.value.trim();
				const nextScore = Number(score.value);
				if (!nextName || !Number.isInteger(nextScore) || nextScore < 1 || nextScore > 5) {
					return t("任务名不能为空，评分需为 1–5 的整数。");
				}
				const nextActors = actors.value.split(",").map((value) => value.trim()).filter(Boolean);
				const nextSection = section.value || null;
				const next = cloneJourneyDraft(host.draft());
				const updated = next.tasks.find((item) => item.id === taskId);
				if (!updated) return null;
				updated.name = nextName;
				updated.score = nextScore as JourneyScore;
				updated.actors = nextActors;
				host.replaceDraft(moveJourneyTask(next, taskId, nextSection, journeyTasksOf(next, nextSection).length));
				host.markChanged({ history: true, rebuild: true, focusTask: taskId });
				return null;
			};
		}, () => { editor = null; }, () => card);
	};

	const onCardKey = (event: KeyboardEvent, taskId: string, card: HTMLButtonElement): void => {
		if (event.key === "Escape" && dragging) {
			event.preventDefault();
			event.stopPropagation();
			finishDrag(false);
			return;
		}
		if (event.key === "Enter") {
			event.preventDefault();
			event.stopPropagation();
			openInlineTask(taskId, card);
			return;
		}
		if (event.key === "Delete" || event.key === "Backspace") {
			event.preventDefault();
			event.stopPropagation();
			host.deleteTask(taskId);
			return;
		}
		if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
			event.preventDefault();
			event.stopPropagation();
			if (event.altKey) {
				moveByArrow(taskId, event.key === "ArrowLeft" ? -1 : 1);
			} else {
				focusRelative(taskId, event.key === "ArrowLeft" ? -1 : 1);
			}
			return;
		}
		if (event.key === "ArrowUp" || event.key === "ArrowDown") {
			event.preventDefault();
			event.stopPropagation();
			if (event.altKey) {
				moveToAdjacentSection(taskId, event.key === "ArrowUp" ? -1 : 1);
				return;
			}
			const task = host.draft().tasks.find((item) => item.id === taskId);
			if (!task) return;
			const next = Math.max(1, Math.min(5, task.score + (event.key === "ArrowUp" ? 1 : -1))) as JourneyScore;
			if (next === task.score) return;
			task.score = next;
			host.markChanged({ history: true, rebuild: true, focusTask: taskId });
			announce(`${task.name}，${scoreLabel(next)}`);
			return;
		}
		if (event.key === "Home" || event.key === "End") {
			event.preventDefault();
			event.stopPropagation();
			const task = host.draft().tasks.find((item) => item.id === taskId);
			if (!task) return;
			const siblings = journeyTasksOf(host.draft(), task.sectionId);
			const target = event.key === "Home" ? siblings[0] : siblings[siblings.length - 1];
			if (target) focusCard(target.id);
		}
	};

	const moveByArrow = (taskId: string, delta: -1 | 1): void => {
		const tasks = globalTasks();
		const at = tasks.findIndex((entry) => entry.task.id === taskId);
		if (at < 0) return;
		const neighbor = tasks[at + delta];
		if (!neighbor) return;
		const siblings = journeyTasksOf(host.draft(), neighbor.sectionId).filter((task) => task.id !== taskId);
		const index = siblings.findIndex((task) => task.id === neighbor.task.id);
		const targetIndex = delta < 0 ? Math.max(0, index) : Math.min(siblings.length, index + 1);
		applyMove(taskId, neighbor.sectionId, targetIndex);
		announce(t("已移动任务。"));
	};

	const moveToAdjacentSection = (taskId: string, delta: -1 | 1): void => {
		const draft = host.draft();
		const task = draft.tasks.find((item) => item.id === taskId);
		if (!task) return;
		const current = task.sectionId;
		const order: Array<string | null> = [null, ...draft.sections.map((section) => section.id)];
		const at = order.indexOf(current);
		const target = order[at + delta];
		if (target === undefined) return;
		if (current === null && delta > 0 && target === null) return;
		const index = journeyTasksOf(draft, current).findIndex((item) => item.id === taskId);
		applyMove(taskId, target, Math.max(0, index));
		announce(t("已移动到") + laneTitle(target) + "。");
	};

	const onScroll = (): void => {
		paintTrend();
		updatePan();
	};
	scroll.addEventListener("scroll", onScroll, { passive: true });

	render(null);
	if (typeof ResizeObserver !== "undefined") {
		resizeObserver = new ResizeObserver(() => {
			if (resizeFrame) return;
			resizeFrame = win.requestAnimationFrame(() => {
				resizeFrame = 0;
				paintTrend();
				updatePan();
			});
		});
		resizeObserver.observe(scroll);
	}

	return {
		refresh(focusTaskId?: string | null): void {
			render(focusTaskId ?? activeTaskId());
		},
		cancel(): boolean {
			if (!dragging) return editor?.dismiss(true) ?? false;
			finishDrag(false);
			return true;
		},
		commitEditor(): boolean {
			return editor?.commit() ?? true;
		},
		destroy(): void {
			if (disposed) return;
			disposed = true;
			editor?.dismiss();
			if (dragging) finishDrag(false, true);
			cleanupDrag();
			stopEdgeScroll();
			win.removeEventListener("keydown", onHistoryKey, true);
			resizeObserver?.disconnect();
			resizeObserver = null;
			if (resizeFrame) win.cancelAnimationFrame(resizeFrame);
			resizeFrame = 0;
			scroll.removeEventListener("scroll", onScroll);
			root.remove();
		},
	};
}
