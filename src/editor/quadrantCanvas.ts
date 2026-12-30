import { t } from "../i18n";
import { formatQuadrant, nudgeQuadrant, quadrantKeyboardDelta, quantizeQuadrant } from "../quadrantModel";
import type { Row } from "../formValues";
import type { FormCanvasController, FormCanvasHost, FormCanvasSpec } from "./formCanvas";
import { openAnchoredEditor, type AnchoredEditor } from "./floating";

const DRAG_START = 3;

function coordinate(raw: string, fallback: number): number {
	const value = Number((raw ?? "").trim());
	return Number.isFinite(value) ? quantizeQuadrant(value) : fallback;
}

function percent(value: number): string {
	return `${Math.round(value * 10000) / 100}%`;
}

function coordinateText(raw: string): string {
	const value = Number((raw ?? "").trim());
	return Number.isFinite(value) ? String(value) : "—";
}

function hexColor(raw: string): string | null {
	const value = (raw ?? "").trim();
	return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) ? value : null;
}

function strokeWidth(raw: string): number {
	const value = Number((raw ?? "").trim().replace(/px$/i, ""));
	return Number.isFinite(value) && value > 0 ? Math.min(6, value) : 0;
}

function dotSize(raw: string): number {
	const value = Number((raw ?? "").trim());
	if (!Number.isFinite(value) || value <= 0) return 16;
	return Math.min(40, Math.max(10, value * 1.8));
}

interface DragState {
	row: Row;
	index: number;
	button: HTMLButtonElement;
	point: HTMLElement;
	startX: string;
	startY: string;
	clientX: number;
	clientY: number;
	moved: boolean;
}

/**
 * Quadrant direct-manipulation canvas.
 *
 * Coordinates are the same 0–1 pair Pele reads from `A: [x, y]`, with y=1 at
 * the top edge (Pele's quadrant plane). A drag mutates the row on every move so
 * the table and preview stay live, but only the pointerup records history — one
 * drag is one undo step. Escape, pointercancel and window blur restore the
 * starting coordinates without adding a step.
 */
export const QUADRANT_CANVAS: FormCanvasSpec = {
	get label() { return t("象限画布"); },
	get help() { return t("拖动点位调整坐标；方向键 0.01，Shift 0.1；Delete 删除；Esc 取消本次拖动。"); },
	formDrawer: true,
	mount(container, host): FormCanvasController {
		const doc = container.ownerDocument;
		const win = doc.defaultView;
		const element = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = ""): HTMLElementTagNameMap[K] => {
			const el = doc.createElement(tag);
			if (cls) el.className = cls;
			return el;
		};
		const root = element("div", "pg-quad");
		const help = element("p", "pg-quad-help");
		help.textContent = t("拖动点位调整坐标；方向键 0.01，Shift 0.1；Delete 删除；Esc 取消本次拖动。");
		const editButton = element("button", "pg-mini pg-quad-edit-point");
		editButton.type = "button";
		editButton.textContent = t("编辑点位");
		editButton.disabled = true;
		const toolbar = element("div", "pg-quad-toolbar");
		toolbar.append(help, editButton);
		const plane = element("div", "pg-quad-plane");
		plane.setAttribute("role", "group");
		plane.setAttribute("aria-label", t("四象限点位画布"));
		const plot = element("div", "pg-quad-plot");
		const quadrants: HTMLElement[] = [];
		for (const cls of ["is-q2", "is-q1", "is-q3", "is-q4"]) {
			const label = element("span", "pg-quad-quadrant " + cls);
			plot.append(label);
			quadrants.push(label);
		}
		const points = element("div", "pg-quad-points");
		plot.append(points);
		const empty = element("div", "pg-quad-empty");
		const emptyText = element("p", "pg-quad-empty-text");
		emptyText.textContent = t("还没有点位。点「添加点」开始。");
		const emptyAdd = element("button", "pg-mini pg-quad-empty-add");
		emptyAdd.type = "button";
		emptyAdd.textContent = t("添加点");
		emptyAdd.addEventListener("click", () => {
			host.addRow({ get label() { return t("新点"); }, x: "0.5", y: "0.5" });
			announce(t("已添加一个点。"));
		});
		empty.append(emptyText, emptyAdd);
		plot.append(empty);
		plane.append(plot);
		const axes = {
			xLow: element("span", "pg-quad-axis is-x-low"),
			xHigh: element("span", "pg-quad-axis is-x-high"),
			yLow: element("span", "pg-quad-axis is-y-low"),
			yHigh: element("span", "pg-quad-axis is-y-high"),
		};
		plane.append(...Object.values(axes));
		const live = element("p", "pg-quad-live");
		live.setAttribute("role", "status");
		live.setAttribute("aria-live", "polite");
		root.append(toolbar, plane, live);
		container.append(root);

		let dragging: DragState | null = null;
		let disposed = false;
		let selected: HTMLButtonElement | null = null;
		let editor: AnchoredEditor | null = null;

		const select = (button: HTMLButtonElement | null): void => {
			selected?.classList.remove("is-selected");
			selected = button;
			selected?.classList.add("is-selected");
			editButton.disabled = !selected;
		};

		const editPoint = (button: HTMLButtonElement, row: Row, point: HTMLElement): void => {
			if (dragging) return;
			editor?.dismiss();
			select(button);
			editor = openAnchoredEditor(host.floatingRoot ?? container, button, t("编辑点位"), (form) => {
				const makeLabel = (label: string): HTMLLabelElement => {
					const wrap = form.ownerDocument.createElement("label");
					wrap.textContent = label;
					form.append(wrap);
					return wrap;
				};
				const field = (label: string, value: string): HTMLInputElement => {
					const wrap = makeLabel(label);
					const input = form.ownerDocument.createElement("input");
					input.className = "pg-input";
					input.type = "text";
					wrap.append(input);
					input.value = value;
					return input;
				};
				const name = field(t("点位名称"), row.label);
				const x = field("X", row.x);
				const y = field("Y", row.y);
				x.inputMode = y.inputMode = "decimal";
				const wrap = makeLabel(t("所属象限"));
				const quadrant = form.ownerDocument.createElement("select");
				quadrant.className = "pg-input";
				wrap.append(quadrant);
				const emptyOption = form.ownerDocument.createElement("option");
				emptyOption.value = "";
				emptyOption.textContent = "—";
				quadrant.append(emptyOption);
				for (const n of [1, 2, 3, 4]) {
					const option = form.ownerDocument.createElement("option");
					option.value = String(n);
					option.textContent = String(host.values["q" + n] || n);
					quadrant.append(option);
				}
				const coordinates = new Map([
					["1", ["0.75", "0.75"]],
					["2", ["0.25", "0.75"]],
					["3", ["0.25", "0.25"]],
					["4", ["0.75", "0.25"]],
				]);
				const readAxis = (input: HTMLInputElement): number => {
					const value = input.value.trim();
					return /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value) ? Number(value) : NaN;
				};
				const syncQuadrant = (): void => {
					const a = readAxis(x);
					const b = readAxis(y);
					quadrant.value = a >= 0 && a <= 1 && b >= 0 && b <= 1 && a !== 0.5 && b !== 0.5
						? b > 0.5 ? a > 0.5 ? "1" : "2" : a > 0.5 ? "4" : "3"
						: "";
				};
				syncQuadrant();
				x.addEventListener("input", syncQuadrant);
				y.addEventListener("input", syncQuadrant);
				quadrant.addEventListener("change", () => {
					const target = coordinates.get(quadrant.value);
					if (target) [x.value, y.value] = target;
					else syncQuadrant();
				});
				return () => {
					const label = name.value.trim();
					const a = readAxis(x);
					const b = readAxis(y);
					if (!label || !(a >= 0 && a <= 1 && b >= 0 && b <= 1)) {
						return t("点位名称不能为空，坐标需在 0–1 之间。");
					}
					if (/%%|:::|:\s*\[/.test(label)) return t("点位名称包含无法安全写入的语法。");
					const nextX = a === Number(row.x) ? row.x : x.value.trim().replace(/^\./, "0.");
					const nextY = b === Number(row.y) ? row.y : y.value.trim().replace(/^\./, "0.");
					if (row.label === label && row.x === nextX && row.y === nextY) return null;
					Object.assign(row, { label, x: nextX, y: nextY });
					const text = point.querySelector(".pg-quad-point-label");
					if (text) text.textContent = label;
					refreshPoint(point, row);
					host.markChanged({ history: true });
					return null;
				};
			}, () => { editor = null; });
		};
		editButton.addEventListener("click", () => {
			const point = selected?.parentElement;
			const row = selected && pointsOf()[Number(selected.dataset.rowIndex)];
			if (selected && point && row) editPoint(selected, row, point);
		});

		const paintAxes = (): void => {
			axes.xLow.textContent = host.values.xLow ? String(host.values.xLow) : t("低");
			axes.xHigh.textContent = host.values.xHigh ? String(host.values.xHigh) : t("高");
			axes.yLow.textContent = host.values.yLow ? String(host.values.yLow) : t("低");
			axes.yHigh.textContent = host.values.yHigh ? String(host.values.yHigh) : t("高");
			const names = ["q2", "q1", "q3", "q4"];
			quadrants.forEach((label, index) => {
				label.textContent = String(host.values[names[index]] ?? "");
			});
		};

		const pointsOf = (): Row[] => host.rows("rows");

		const position = (point: HTMLElement, row: Row): void => {
			const x = coordinate(row.x, 0.5);
			const y = coordinate(row.y, 0.5);
			point.style.left = percent(x);
			point.style.top = percent(1 - y);
			point.dataset.x = String(x);
			point.dataset.y = String(y);
		};

		const styleDot = (button: HTMLButtonElement, row: Row): void => {
			const size = dotSize(row.radius);
			button.style.setProperty("--pg-quad-dot-size", `${size}px`);
			button.style.background = hexColor(row.color) ?? "var(--pg-color-info)";
			const width = strokeWidth(row.strokeWidth);
			button.style.borderColor = width ? (hexColor(row.strokeColor) ?? "var(--pg-surface)") : "var(--pg-surface)";
			button.style.borderWidth = width ? `${Math.max(1, width)}px` : "2px";
		};

		const labelOf = (row: Row): string => (row.label ?? "").trim() || t("未命名点");

		const refreshPoint = (point: HTMLElement, row: Row): void => {
			point.style.setProperty("--pg-quad-dot-size", `${dotSize(row.radius)}px`);
			position(point, row);
			const button = point.querySelector<HTMLButtonElement>("button.pg-quad-dot");
			if (!button) return;
			button.setAttribute("aria-label", describe(row));
			button.title = `${labelOf(row)}  (${coordinateText(row.x)}, ${coordinateText(row.y)})`;
			styleDot(button, row);
		};

		const describe = (row: Row): string =>
			`${labelOf(row)}，X ${coordinateText(row.x)}，Y ${coordinateText(row.y)}。${t("方向键移动；Shift 加速；Delete 删除。")}`;

		const focusIndex = (): number | null => {
			const active = doc.activeElement;
			if (!active || !points.contains(active)) return null;
			const index = Number((active as HTMLElement).dataset.rowIndex);
			return Number.isFinite(index) ? index : null;
		};

		const renderPoints = (focus?: number | null): void => {
			const wanted = focus === undefined ? focusIndex() : focus;
			editor?.dismiss();
			select(null);
			points.replaceChildren();
			const rows = pointsOf();
			empty.hidden = rows.length > 0;
			rows.forEach((row, index) => {
				if (!(row.label ?? "").trim() && !(row.x ?? "").trim() && !(row.y ?? "").trim()) return;
				const point = element("div", "pg-quad-point");
				point.dataset.rowIndex = String(index);
				position(point, row);
				const button = element("button", "pg-quad-dot");
				button.type = "button";
				button.dataset.rowIndex = String(index);
				button.addEventListener("pointerdown", (event) => startDrag(event, row, index, button, point));
				button.addEventListener("keydown", (event) => onPointKey(event, row, index));
				button.addEventListener("click", () => select(button));
				point.addEventListener("dblclick", () => editPoint(button, row, point));
				const label = element("span", "pg-quad-point-label");
				label.textContent = labelOf(row);
				point.append(button, label);
				points.append(point);
				refreshPoint(point, row);
			});
			paintAxes();
			if (wanted !== null && wanted !== undefined) {
				const rows = pointsOf();
				const target = points.querySelector<HTMLButtonElement>(
					`button[data-row-index="${Math.min(Math.max(0, wanted), Math.max(0, rows.length - 1))}"]`,
				);
				target?.focus({ preventScroll: true });
			}
		};

		const announce = (message: string): void => {
			live.textContent = message;
		};

		const cleanupDrag = (): void => {
			win?.removeEventListener("pointermove", onMove);
			win?.removeEventListener("pointerup", onUp);
			win?.removeEventListener("pointercancel", onCancel);
			win?.removeEventListener("blur", onBlur);
			plane.classList.remove("is-dragging");
		};

		const finishDrag = (commit: boolean, silent = false): void => {
			const drag = dragging;
			dragging = null;
			cleanupDrag();
			if (!drag) return;
			drag.button.classList.remove("is-moving");
			if (drag.moved) {
				if (!commit) {
					drag.row.x = drag.startX;
					drag.row.y = drag.startY;
					position(drag.point, drag.row);
					if (!silent) {
						host.markChanged({});
						announce(t("已取消本次拖动，坐标已恢复。"));
					}
				} else if (!silent) {
					refreshPoint(drag.point, drag.row);
					host.markChanged({ history: true });
					announce(`${t("已移动到")} X ${coordinateText(drag.row.x)}，Y ${coordinateText(drag.row.y)}。`);
				}
			}
			if (!silent) drag.button.focus({ preventScroll: true });
		};

		// 活动拖动优先于历史快捷键：Mod+Z / Mod+Shift+Z / Mod+Y 只取消本次拖动，
		// 不能落到 BuilderModal 的撤销/重做上，否则会在未结束的拖动中改历史。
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
		win?.addEventListener("keydown", onHistoryKey, true);

		const onMove = (event: PointerEvent): void => {
			const drag = dragging;
			if (!drag) return;
			const dx = event.clientX - drag.clientX;
			const dy = event.clientY - drag.clientY;
			if (!drag.moved && Math.abs(dx) < DRAG_START && Math.abs(dy) < DRAG_START) return;
			if (!drag.moved) {
				drag.moved = true;
				drag.button.classList.add("is-moving");
				plane.classList.add("is-dragging");
			}
			const rect = plot.getBoundingClientRect();
			if (!rect.width || !rect.height) return;
			const x = quantizeQuadrant((event.clientX - rect.left) / rect.width);
			const y = quantizeQuadrant(1 - (event.clientY - rect.top) / rect.height);
			drag.row.x = formatQuadrant(x);
			drag.row.y = formatQuadrant(y);
			position(drag.point, drag.row);
			host.markChanged({});
			event.preventDefault();
		};

		const onUp = (): void => finishDrag(true);
		const onCancel = (): void => finishDrag(false);
		const onBlur = (): void => finishDrag(false);

		const startDrag = (
			event: PointerEvent,
			row: Row,
			index: number,
			button: HTMLButtonElement,
			point: HTMLElement,
		): void => {
			if (event.button !== 0 && event.pointerType !== "touch") return;
			if (dragging) finishDrag(false);
			select(button);
			button.focus({ preventScroll: true });
			event.preventDefault();
			dragging = {
				row,
				index,
				button,
				point,
				startX: row.x,
				startY: row.y,
				clientX: event.clientX,
				clientY: event.clientY,
				moved: false,
			};
			win?.addEventListener("pointermove", onMove);
			win?.addEventListener("pointerup", onUp);
			win?.addEventListener("pointercancel", onCancel);
			win?.addEventListener("blur", onBlur);
		};

		const onPointKey = (event: KeyboardEvent, row: Row, index: number): void => {
			const button = event.currentTarget as HTMLButtonElement;
			if (event.key === "Enter" && !event.isComposing && button.parentElement) {
				event.preventDefault();
				editPoint(button, row, button.parentElement);
				return;
			}
			if (event.key === "Escape" && dragging) {
				event.preventDefault();
				event.stopPropagation();
				finishDrag(false);
				return;
			}
			if (event.key === "Delete" || event.key === "Backspace") {
				const rows = pointsOf();
				const at = rows.indexOf(row);
				if (at < 0) return;
				event.preventDefault();
				event.stopPropagation();
				rows.splice(at, 1);
				const focus = Math.max(0, Math.min(at, rows.length - 1));
				host.markChanged({ history: true, rebuildRows: true, refreshCanvas: true, focusIndex: focus });
				announce(t("已删除这个点。"));
				return;
			}
			const delta = quadrantKeyboardDelta(event.key, event.shiftKey);
			if (!delta) return;
			event.preventDefault();
			event.stopPropagation();
			row.x = nudgeQuadrant(row.x, delta.x);
			row.y = nudgeQuadrant(row.y, delta.y);
			const point = points.querySelector<HTMLElement>(`[data-row-index="${index}"]`);
			if (point) refreshPoint(point, row);
			host.markChanged({ history: true });
			announce(`X ${coordinateText(row.x)}，Y ${coordinateText(row.y)}`);
		};

		renderPoints(null);

		return {
			refresh(focus?: number): void {
				renderPoints(focus);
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
				win?.removeEventListener("keydown", onHistoryKey, true);
				root.remove();
			},
		};
	},
};
