import type { KanbanColumn } from "../kanbanModel";
import type { EditorRuntime } from "./runtime";
import { bindCanvasBlank, type CanvasBlankHandler } from "./canvasBlank";
import { t } from "../i18n";

export type KanbanMove =
	| { kind: "card"; uid: string; columnUid: string; index: number }
	| { kind: "column"; uid: string; index: number };

export interface KanbanCanvasHost {
	columns(): readonly KanbanColumn[];
	selectCard(uid: string): void;
	selectColumn(uid: string): void;
	move(move: KanbanMove): void;
	addColumn(): void;
	addCard(columnUid: string): void;
	renameColumn(uid: string, title: string): void;
	renameCard(uid: string, title: string): void;
	deleteColumn(uid: string): void;
	deleteCard(uid: string): void;
	clearSelection(): void;
	blank(): void;
	runtime: EditorRuntime;
}

export interface KanbanCanvasController {
	refresh(): void;
	selectCard(uid: string): void;
	clearSelection(): boolean;
	cancelDrag(): boolean;
	scrollBy(delta: number): void;
	destroy(): void;
}

interface DragState {
	kind: "card" | "column";
	uid: string;
	startX: number;
	startY: number;
	pointerId: number;
	origin: HTMLElement;
	sourceColumnUid: string | null;
	active: boolean;
	ghost: HTMLElement | null;
}

/** Kanban board with keyboard movement and pointer reordering. */
export function mountKanbanCanvas(host: HTMLElement, options: KanbanCanvasHost): KanbanCanvasController {
	const viewport = host;
	const board = host.createDiv({ cls: "pg-kanban-board" });
	let drag: DragState | null = null;
	let releaseDragListeners: (() => void) | null = null;
	let selectedCard: string | null = null;
	let selectedColumn: string | null = null;
	let destroyed = false;
	let blankHandler: CanvasBlankHandler | null = null;

	const controller: KanbanCanvasController = {
		refresh: render,
		selectCard(uid: string): void {
			selectedCard = uid;
			selectedColumn = null;
			render();
		},
		clearSelection(): boolean {
			if (!selectedCard && !selectedColumn) return false;
			selectedCard = null;
			selectedColumn = null;
			options.clearSelection();
			render();
			return true;
		},
		cancelDrag(): boolean {
			if (!drag) return false;
			cancelPointerDrag();
			clearDropIndicators();
			return true;
		},
		scrollBy(delta: number): void {
			viewport.scrollLeft += delta;
		},
		destroy(): void {
			destroyed = true;
			cancelPointerDrag();
			blankHandler?.destroy();
			board.remove();
		},
	};

	function cancelPointerDrag(): void {
		drag?.origin.removeClass("is-dragging");
		drag?.ghost?.remove();
		releaseDragListeners?.();
		releaseDragListeners = null;
		drag = null;
	}

	function targetAt(event: PointerEvent): HTMLElement | null {
		const hit = host.ownerDocument.elementFromPoint?.(event.clientX, event.clientY);
		if (hit) return hit as HTMLElement;
		const target = event.target;
		return target && "closest" in target ? target as HTMLElement : null;
	}

	function clearDropIndicators(): void {
		for (const element of Array.from(board.querySelectorAll<HTMLElement>(".is-drop-target, .is-drop-before, .is-drop-after"))) {
			element.removeClass("is-drop-target", "is-drop-before", "is-drop-after", "is-drop-vertical");
		}
	}

	function updateGhost(event: PointerEvent): void {
		if (!drag) return;
		if (!drag.ghost) {
			drag.ghost = host.ownerDocument.createElement("div");
			drag.ghost.className = `pg-kanban-drag-ghost is-${drag.kind}`;
			drag.ghost.textContent = drag.origin.textContent?.trim() ?? "";
			host.ownerDocument.body.append(drag.ghost);
		}
		drag.ghost.style.transform = `translate(${event.clientX + 12}px, ${event.clientY + 12}px)`;
	}

	function updateDropTarget(target: HTMLElement | null, event: PointerEvent): void {
		clearDropIndicators();
		if (!target || !drag) return;
		const item = target.closest<HTMLElement>(drag.kind === "column" ? ".pg-kanban-column" : ".pg-kanban-card");
		if (!item) return;
		item.addClass("is-drop-target");
		const verticalColumn = drag.kind === "column" && isSingleColumnGrid(item);
		item.toggleClass("is-drop-vertical", verticalColumn);
		const after = isAfter(item, event, drag.kind === "card" || verticalColumn);
		item.addClass(after ? "is-drop-after" : "is-drop-before");
	}

	function isSingleColumnGrid(column: HTMLElement): boolean {
		return board.clientWidth > 0 && column.offsetWidth * 2 > board.clientWidth;
	}

	function isAfter(item: HTMLElement, event: PointerEvent, vertical: boolean): boolean {
		const bounds = item.getBoundingClientRect();
		return vertical ? event.clientY > bounds.top + bounds.height / 2 : event.clientX > bounds.left + bounds.width / 2;
	}

	function autoScroll(event: PointerEvent): void {
		const bounds = viewport.getBoundingClientRect();
		if (event.clientY < bounds.top + 36) viewport.scrollTop -= 14;
		else if (event.clientY > bounds.bottom - 36) viewport.scrollTop += 14;
	}

	function finishPointerDrag(event: PointerEvent): void {
		const state = drag;
		if (!state || event.pointerId !== state.pointerId) return;
		const target = targetAt(event);
		const active = state.active;
		if (active) blankHandler?.suppressNextClick();
		cancelPointerDrag();
		clearDropIndicators();
		if (!active || !target) return;
		if (state.kind === "column") {
			const targetColumn = target.closest<HTMLElement>(".pg-kanban-column");
			const uid = targetColumn?.dataset.columnUid;
			let index = options.columns().findIndex((column) => column.uid === uid);
			if (index >= 0 && targetColumn) {
				const sourceIndex = options.columns().findIndex((column) => column.uid === state.uid);
				if (isAfter(targetColumn, event, isSingleColumnGrid(targetColumn))) index += 1;
				if (sourceIndex < index) index -= 1;
				options.move({ kind: "column", uid: state.uid, index });
			}
			return;
		}
		const list = target.closest<HTMLElement>("[data-card-list]");
		const targetColumnUid = list?.dataset.cardList;
		if (!list || !targetColumnUid) return;
		const targetCards = options.columns().find((column) => column.uid === targetColumnUid)?.cards ?? [];
		const targetCard = target.closest<HTMLElement>("[data-card-uid]");
		let index = targetCard ? targetCards.findIndex((card) => card.uid === targetCard.dataset.cardUid) : targetCards.length;
		if (index < 0) index = targetCards.length;
		if (targetCard) {
			const bounds = targetCard.getBoundingClientRect();
			if (event.clientY > bounds.top + bounds.height / 2) index += 1;
		}
		if (state.sourceColumnUid === targetColumnUid) {
			const sourceCards = options.columns().find((column) => column.uid === state.sourceColumnUid)?.cards ?? [];
			const sourceIndex = sourceCards.findIndex((card) => card.uid === state.uid);
			if (sourceIndex >= 0 && sourceIndex < index) index -= 1;
		}
		options.move({ kind: "card", uid: state.uid, columnUid: targetColumnUid, index });
	}

	function beginPointerDrag(event: PointerEvent, kind: DragState["kind"], uid: string, sourceColumnUid: string | null, origin: HTMLElement): void {
		if (event.button !== 0 || destroyed) return;
		cancelPointerDrag();
		drag = { kind, uid, startX: event.clientX, startY: event.clientY, pointerId: event.pointerId, origin, sourceColumnUid, active: false, ghost: null };
		const onMove = (move: PointerEvent): void => {
			const state = drag;
			if (!state || move.pointerId !== state.pointerId) return;
			if (!state.active && Math.hypot(move.clientX - state.startX, move.clientY - state.startY) < 6) return;
			state.active = true;
			move.preventDefault();
			state.origin.addClass("is-dragging");
			updateGhost(move);
			autoScroll(move);
			updateDropTarget(targetAt(move), move);
		};
		const onUp = (up: PointerEvent): void => finishPointerDrag(up);
		const onCancel = (cancel: PointerEvent): void => {
			if (drag?.pointerId === cancel.pointerId) {
				cancelPointerDrag();
				clearDropIndicators();
			}
		};
		const onBlur = (): void => {
			cancelPointerDrag();
			clearDropIndicators();
		};
		const doc = host.ownerDocument;
		const win = doc.defaultView;
		if (!win) return;
		doc.addEventListener("pointermove", onMove);
		doc.addEventListener("pointerup", onUp);
		doc.addEventListener("pointercancel", onCancel);
		win.addEventListener("blur", onBlur);
		releaseDragListeners = () => {
			doc.removeEventListener("pointermove", onMove);
			doc.removeEventListener("pointerup", onUp);
			doc.removeEventListener("pointercancel", onCancel);
			win.removeEventListener("blur", onBlur);
		};
	}

	blankHandler = bindCanvasBlank(viewport, options.runtime,
		".pg-kanban-card, .pg-kanban-column-head, button, input, textarea, select, a, [contenteditable=true]",
		() => { controller.clearSelection(); options.blank(); });

	function beginRename(element: HTMLElement, current: string, commit: (title: string) => void): void {
		const input = host.ownerDocument.createElement("input");
		input.className = "pg-kanban-title-input";
		input.value = current;
		element.replaceWith(input);
		input.focus();
		input.select();
		const finish = (save: boolean): void => {
			if (!input.isConnected) return;
			if (save && input.value.trim()) commit(input.value.trim());
			else render();
		};
		input.addEventListener("keydown", (event) => {
			if (event.key === "Enter") { event.preventDefault(); finish(true); }
			if (event.key === "Escape") { event.preventDefault(); finish(false); }
		});
		input.addEventListener("blur", () => finish(true), { once: true });
	}

	function render(): void {
		if (destroyed) return;
		board.empty();
		for (const [columnIndex, column] of options.columns().entries()) {
			const columnEl = board.createDiv({ cls: "pg-kanban-column", attr: { "data-column-uid": column.uid } });
			const header = columnEl.createDiv({ cls: "pg-kanban-column-head", attr: { tabindex: "0", role: "button" } });
			const title = header.createSpan({ cls: "pg-kanban-column-title", text: column.title });
			header.createSpan({ cls: "pg-kanban-count", text: String(column.cards.length) });
			const removeColumn = header.createEl("button", { cls: "pg-kanban-delete", text: "×", attr: { type: "button", "aria-label": t("删除列") } });
			removeColumn.addEventListener("click", (event) => { event.stopPropagation(); options.deleteColumn(column.uid); });
			title.addEventListener("dblclick", () => beginRename(title, column.title, (value) => options.renameColumn(column.uid, value)));
			if (selectedColumn === column.uid) columnEl.addClass("is-selected");
			header.addEventListener("click", () => {
				selectedColumn = column.uid;
				selectedCard = null;
				for (const item of Array.from(board.querySelectorAll<HTMLElement>(".pg-kanban-column"))) item.toggleClass("is-selected", item === columnEl);
				for (const item of Array.from(board.querySelectorAll<HTMLElement>(".pg-kanban-card"))) item.removeClass("is-selected");
				options.selectColumn(column.uid);
			});
			header.addEventListener("pointerdown", (event) => beginPointerDrag(event, "column", column.uid, null, header));
			header.addEventListener("keydown", (event) => {
				if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
				event.preventDefault();
				const step = event.key === "ArrowLeft" ? -1 : 1;
				const target = Math.max(0, Math.min(options.columns().length - 1, columnIndex + step));
				if (target !== columnIndex) options.move({ kind: "column", uid: column.uid, index: target });
			});
			const list = columnEl.createDiv({ cls: "pg-kanban-cards", attr: { "data-card-list": column.uid } });
			if (column.cards.length === 0) list.createDiv({ cls: "pg-kanban-empty", text: t("拖放卡片到此列") });
			for (const [cardIndex, card] of column.cards.entries()) {
				const cardEl = list.createDiv({ cls: "pg-kanban-card", attr: { "data-card-uid": card.uid, tabindex: "0", role: "button" } });
				const cardTitle = cardEl.createSpan({ cls: "pg-kanban-card-title", text: card.title });
				cardTitle.addEventListener("dblclick", (event) => { event.stopPropagation(); beginRename(cardTitle, card.title, (value) => options.renameCard(card.uid, value)); });
				const badges = cardEl.createDiv({ cls: "pg-kanban-badges" });
				for (const key of ["ticket", "assigned", "priority"] as const) {
					const value = card.metadata[key];
					if (value) badges.createSpan({ cls: `pg-kanban-badge is-${key}`, text: value });
				}
				if (selectedCard === card.uid) cardEl.addClass("is-selected");
				cardEl.addEventListener("click", () => {
					selectedCard = card.uid;
					selectedColumn = null;
					for (const item of Array.from(board.querySelectorAll<HTMLElement>(".pg-kanban-column"))) item.removeClass("is-selected");
					for (const item of Array.from(board.querySelectorAll<HTMLElement>(".pg-kanban-card"))) item.toggleClass("is-selected", item === cardEl);
					options.selectCard(card.uid);
				});
				cardEl.addEventListener("contextmenu", (event) => { event.preventDefault(); options.deleteCard(card.uid); });
				cardEl.addEventListener("pointerdown", (event) => beginPointerDrag(event, "card", card.uid, column.uid, cardEl));
				cardEl.addEventListener("keydown", (event) => {
					if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
					event.preventDefault();
					const columns = options.columns();
					const currentColumnIndex = columns.findIndex((item) => item.uid === column.uid);
					const delta = event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 1;
					if (event.key === "ArrowUp" || event.key === "ArrowDown") {
						options.move({ kind: "card", uid: card.uid, columnUid: column.uid, index: cardIndex + delta });
						return;
					}
					const targetColumn = columns[currentColumnIndex + delta];
					if (targetColumn) options.move({ kind: "card", uid: card.uid, columnUid: targetColumn.uid, index: targetColumn.cards.length });
				});
			}
			const addCard = columnEl.createEl("button", { cls: "pg-kanban-add-card", text: `+ ${t("添加卡片")}`, attr: { type: "button" } });
			addCard.addEventListener("click", () => options.addCard(column.uid));
		}
	}

	render();
	return controller;
}
