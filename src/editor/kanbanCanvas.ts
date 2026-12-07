import type { KanbanColumn } from "../kanbanModel";

export type KanbanMove =
	| { kind: "card"; uid: string; columnUid: string; index: number }
	| { kind: "column"; uid: string; index: number };

export interface KanbanCanvasHost {
	columns(): readonly KanbanColumn[];
	selectCard(uid: string): void;
	selectColumn(uid: string): void;
	move(move: KanbanMove): void;
	clearSelection(): void;
}

export interface KanbanCanvasController {
	refresh(): void;
	clearSelection(): boolean;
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
}

/** Accessible horizontal Kanban board with pointer and keyboard reordering. */
export function mountKanbanCanvas(host: HTMLElement, options: KanbanCanvasHost): KanbanCanvasController {
	let drag: DragState | null = null;
	let releaseDragListeners: (() => void) | null = null;
	let selectedCard: string | null = null;
	let selectedColumn: string | null = null;
	let destroyed = false;

	const controller: KanbanCanvasController = {
		refresh: render,
		clearSelection(): boolean {
			if (!selectedCard && !selectedColumn) return false;
			selectedCard = null;
			selectedColumn = null;
			options.clearSelection();
			render();
			return true;
		},
		destroy(): void {
			destroyed = true;
			cancelPointerDrag();
			host.empty();
		},
	};

	function cancelPointerDrag(): void {
		drag?.origin.removeClass("is-dragging");
		releaseDragListeners?.();
		releaseDragListeners = null;
		drag = null;
	}

	function targetAt(event: PointerEvent): HTMLElement | null {
		return (host.ownerDocument.elementFromPoint?.(event.clientX, event.clientY) as HTMLElement | null)
			?? event.target as HTMLElement | null;
	}

	function clearDropTargets(): void {
		for (const element of Array.from(host.querySelectorAll<HTMLElement>(".is-drop-target"))) element.removeClass("is-drop-target");
	}

	function updateDropTarget(target: HTMLElement | null): void {
		clearDropTargets();
		if (!target || !drag) return;
		const selector = drag.kind === "column" ? ".pg-kanban-column" : ".pg-kanban-cards";
		target.closest<HTMLElement>(selector)?.addClass("is-drop-target");
	}

	function finishPointerDrag(event: PointerEvent): void {
		const state = drag;
		if (!state || event.pointerId !== state.pointerId) return;
		const target = targetAt(event);
		const active = state.active;
		cancelPointerDrag();
		clearDropTargets();
		state.origin.removeClass("is-dragging");
		if (!active || !target) return;
		if (state.kind === "column") {
			const targetColumn = target.closest<HTMLElement>(".pg-kanban-column");
			const uid = targetColumn?.dataset.columnUid;
			const index = options.columns().findIndex((column) => column.uid === uid);
			if (index >= 0) options.move({ kind: "column", uid: state.uid, index });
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
		drag = {
			kind,
			uid,
			startX: event.clientX,
			startY: event.clientY,
			pointerId: event.pointerId,
			origin,
			sourceColumnUid,
			active: false,
		};
		const onMove = (move: PointerEvent): void => {
			const state = drag;
			if (!state || move.pointerId !== state.pointerId) return;
			if (!state.active && Math.hypot(move.clientX - state.startX, move.clientY - state.startY) < 6) return;
			state.active = true;
			move.preventDefault();
			state.origin.addClass("is-dragging");
			updateDropTarget(targetAt(move));
		};
		const onUp = (up: PointerEvent): void => finishPointerDrag(up);
		const onCancel = (cancel: PointerEvent): void => {
			if (drag?.pointerId === cancel.pointerId) {
				cancelPointerDrag();
				clearDropTargets();
			}
		};
		const onBlur = (): void => {
			cancelPointerDrag();
			clearDropTargets();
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

	function render(): void {
		if (destroyed) return;
		host.empty();
		host.addClass("pg-kanban-board");
		for (const [columnIndex, column] of options.columns().entries()) {
			const columnEl = host.createDiv({ cls: "pg-kanban-column", attr: { "data-column-uid": column.uid } });
			const header = columnEl.createDiv({ cls: "pg-kanban-column-head", attr: { tabindex: "0", role: "button" } });
			header.createSpan({ cls: "pg-kanban-column-title", text: column.title });
			header.createSpan({ cls: "pg-kanban-count", text: String(column.cards.length) });
			if (selectedColumn === column.uid) columnEl.addClass("is-selected");
			header.addEventListener("click", () => {
				selectedColumn = column.uid;
				selectedCard = null;
				options.selectColumn(column.uid);
				render();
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
			if (column.cards.length === 0) list.createDiv({ cls: "pg-kanban-empty", text: "拖放卡片到此列" });
			for (const [cardIndex, card] of column.cards.entries()) {
				const cardEl = list.createDiv({ cls: "pg-kanban-card", attr: { "data-card-uid": card.uid, tabindex: "0", role: "button" } });
				cardEl.createSpan({ cls: "pg-kanban-card-title", text: card.title });
				const badges = cardEl.createDiv({ cls: "pg-kanban-badges" });
				for (const key of ["ticket", "assigned", "priority"] as const) {
					const value = card.metadata[key];
					if (value) badges.createSpan({ cls: `pg-kanban-badge is-${key}`, text: value });
				}
				if (selectedCard === card.uid) cardEl.addClass("is-selected");
				cardEl.addEventListener("click", () => {
					selectedCard = card.uid;
					selectedColumn = null;
					options.selectCard(card.uid);
					render();
				});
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
		}
	}

	render();
	return controller;
}
