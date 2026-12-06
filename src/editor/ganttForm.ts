import { Notice } from "obsidian";
import { t } from "../i18n";
import { GANTT_DATE_FORMAT_OPTIONS, autoAxisFormat } from "../ganttFormats";
import {
	GANTT_TAGS, ganttTagLabel, hasFrontmatter, isGanttDuration, isTimeOnlyFormat, normalizeGanttTags,
	parseGantt, serializeGantt, toggleGanttTag, type GanttDoc, type GanttRow,
} from "../dataModel";
import type { EditorRuntime } from "./runtime";

interface GanttFormActions {
	touch: () => void;
	rebuild: () => void;
}

export class GanttForm {
	private gantt: GanttDoc;
	private runtime!: EditorRuntime;
	private tableEl!: HTMLElement;
	private axisFormatInput: HTMLInputElement | null = null;
	private ganttHintEl: HTMLElement | null = null;
	private closeFormatMenu: (() => void) | null = null;
	private tagEditorButton: HTMLButtonElement | null = null;
	private closeTagEditor: (() => void) | null = null;
	constructor(private original: string, private readonly actions: GanttFormActions) {
		this.gantt = parseGantt(original);
	}

	build(body: HTMLElement, runtime: EditorRuntime): void {
		this.runtime = runtime;
		const head = body.createDiv({ cls: "pg-data-head" });
		this.headField(head, "标题", this.gantt.title, (value) => {
			this.gantt.title = value;
			this.actions.touch();
		});
		this.dateFormatField(head);
		this.axisFormatField(head);
		if (hasFrontmatter(this.original)) {
			body.createDiv({ cls: "pg-data-hint pg-data-frontmatter", text: t("头部 frontmatter / config 原样保留；表单只编辑 gantt 任务行。") });
		}
		this.ganttHint(body);
		this.quickPanel(body);
		this.tableEl = body.createDiv({ cls: "pg-data-table" });
		this.renderTable();
		body.createDiv({ cls: "pg-data-actions" }).createEl("button", { text: t("添加一行") }).addEventListener("click", () => {
			this.gantt.rows.push({ name: "", tags: [], id: "", start: "", duration: "", dep: "", section: this.lastSection() });
			this.renderTable();
			this.actions.touch();
		});
	}

	source(): string {
		return serializeGantt(this.gantt);
	}

	reset(source: string): void {
		this.original = source;
		this.gantt = parseGantt(source);
	}

	unmount(): void {
		this.closeTagEditor?.();
		this.closeFormatMenu?.();
		this.closeFormatMenu = null;
		this.axisFormatInput = null;
		this.ganttHintEl = null;
	}

	consumeEscape(event: KeyboardEvent): boolean {
		if (!this.closeTagEditor) return false;
		event.preventDefault();
		this.closeTagEditor();
		return true;
	}

	private renderTable(): void {
		this.closeTagEditor?.();
		this.tableEl.empty();
		const header = this.tableEl.createDiv({ cls: "pg-data-row is-head is-gantt" });
		for (const col of ["任务", "标签", "id", "开始 / after", "时长 / 结束", "分区"]) {
			header.createEl("span", { cls: "pg-data-col", text: col });
		}
		header.createEl("span", { cls: "pg-data-col is-actions", text: "" });

		const timeMode = isTimeOnlyFormat(this.gantt.dateFormat);
		const dateTimeMode = /Y{2,4}.*H{1,2}:m{1,2}/.test(this.gantt.dateFormat);
		const startHint = timeMode ? "11:00 或 after a1" : dateTimeMode ? "2025-01-06 11:00 或 after a1" : "2025-01-06 或 after a1";
		const lastHint = timeMode ? "30m 或 11:30" : dateTimeMode ? "30m 或 2025-01-06 11:30" : "5d 或 2025-01-10";
		this.gantt.rows.forEach((row, index) => {
			const line = this.tableEl.createDiv({ cls: "pg-data-row is-gantt" });
			line.appendChild(this.text(row.name, (v) => (row.name = v), "需求分析"));
			line.appendChild(this.tagButton(row));
			line.appendChild(this.text(row.id, (v) => (row.id = v), "a1"));
			line.appendChild(
				this.text(row.dep ? `after ${row.dep}` : row.start, (v) => {
					if (/^after\b/i.test(v.trim())) {
						row.dep = v.trim().replace(/^after\s*/i, "");
						row.start = "";
					} else {
						row.dep = "";
						row.start = v.trim();
					}
				}, startHint),
			);
			line.appendChild(this.text(row.duration, (v) => (row.duration = v), lastHint));
			line.appendChild(this.text(row.section, (v) => (row.section = v), "设计"));
			this.deleteButton(line, () => {
				this.gantt.rows.splice(index, 1);
				this.renderTable();
				this.actions.touch();
			});
			const issue = this.rowIssue(row);
			if (issue) {
				line.addClass("is-warn");
				line.title = issue;
			}
		});
	}

	private lastSection(): string {
		const rows = this.gantt.rows;
		return rows.length ? rows[rows.length - 1].section : "";
	}

	private headField(parent: HTMLElement, label: string, value: string, onInput: (value: string) => void, placeholder = ""): void {
		const wrap = parent.createDiv({ cls: "pg-data-field" });
		wrap.createEl("label", { cls: "pg-data-label", text: label });
		const input = wrap.createEl("input", { cls: "pg-data-input", type: "text" });
		input.value = value;
		input.placeholder = placeholder;
		input.addEventListener("input", () => onInput(input.value));
	}

	private axisFormatField(parent: HTMLElement): void {
		const wrap = parent.createDiv({ cls: "pg-data-field" });
		wrap.createEl("label", { cls: "pg-data-label", text: t("坐标轴格式") });
		const input = wrap.createEl("input", { cls: "pg-data-input", type: "text" });
		input.value = this.gantt.axisFormat ?? "";
		input.placeholder = "%H:%M";
		this.axisFormatInput = input;
		input.addEventListener("input", () => {
			this.gantt.axisFormat = input.value.trim();
			this.actions.touch();
		});
	}

	private dateFormatField(parent: HTMLElement): void {
		const runtime = this.runtime;
		const { doc, win } = runtime;
		const wrap = parent.createDiv({ cls: "pg-data-field pg-gantt-format" });
		wrap.createEl("label", { cls: "pg-data-label", text: t("日期格式") });
		const box = wrap.createDiv({ cls: "pg-gantt-format-box" });
		const input = box.createEl("input", { cls: "pg-data-input pg-gantt-format-input", type: "text" });
		input.value = this.gantt.dateFormat;
		input.placeholder = "YYYY-MM-DD";
		input.setAttribute("role", "combobox");
		input.setAttribute("aria-autocomplete", "list");
		const toggle = box.createEl("button", {
			cls: "pg-gantt-format-toggle",
			attr: { type: "button", "aria-label": t("选择日期格式") },
		});
		toggle.setText("▾");
		const menu = wrap.createDiv({ cls: "pg-gantt-format-menu" });
		for (const option of GANTT_DATE_FORMAT_OPTIONS) {
			const item = menu.createEl("button", { cls: "pg-gantt-format-option", attr: { type: "button" } });
			item.createEl("span", { cls: "pg-gantt-format-value", text: option.value });
			item.createEl("span", { cls: "pg-gantt-format-desc", text: t(option.description) });
			if (option.value === this.gantt.dateFormat) item.addClass("is-selected");
			item.addEventListener("pointerdown", (evt) => evt.preventDefault());
			item.addEventListener("click", () => {
				input.value = option.value;
				this.applyGanttDateFormat(option.value);
				closeMenu();
				focusInput();
			});
		}

		let open = false;
		let blurTimer: number | null = null;
		let releaseOutside: (() => void) | undefined;
		let focusGuard = false;
		let disposed = false;
		const clearBlurTimer = (): void => {
			if (blurTimer === null) return;
			win.clearTimeout(blurTimer);
			blurTimer = null;
		};
		const closeMenu = (): void => {
			clearBlurTimer();
			if (!open) return;
			open = false;
			wrap.removeClass("is-open");
			releaseOutside?.();
			releaseOutside = undefined;
		};
		const onOutside = (evt: PointerEvent): void => {
			if (!wrap.contains(evt.target as Node)) closeMenu();
		};
		const openMenu = (): void => {
			if (open || disposed) return;
			open = true;
			wrap.addClass("is-open");
			doc.addEventListener("pointerdown", onOutside, true);
			releaseOutside = runtime.onDispose(() => doc.removeEventListener("pointerdown", onOutside, true));
		};
		const focusInput = (): void => {
			focusGuard = true;
			input.focus();
			focusGuard = false;
		};
		const closeAndFocus = (): void => {
			closeMenu();
			focusInput();
		};

		input.addEventListener("focus", () => {
			if (!focusGuard) openMenu();
		});
		input.addEventListener("click", () => {
			if (!open) openMenu();
		});
		input.addEventListener("input", () => {
			this.applyGanttDateFormat(input.value.trim() || "YYYY-MM-DD");
			openMenu();
		});
		input.addEventListener("blur", () => {
			if (disposed) return;
			clearBlurTimer();
			blurTimer = win.setTimeout(() => {
				blurTimer = null;
				closeMenu();
			}, 120);
		});
		const onKey = (evt: KeyboardEvent): void => {
			if (evt.key === "Escape" && open) {
				evt.preventDefault();
				evt.stopPropagation();
				closeAndFocus();
			} else if (evt.key === "ArrowDown" && !open) {
				evt.preventDefault();
				openMenu();
			}
		};
		input.addEventListener("keydown", onKey);
		toggle.addEventListener("keydown", onKey);
		menu.addEventListener("keydown", onKey);
		toggle.addEventListener("pointerdown", (evt) => evt.preventDefault());
		toggle.addEventListener("click", () => {
			clearBlurTimer();
			if (open) {
				closeMenu();
			} else {
				focusInput();
				openMenu();
			}
		});
		this.closeFormatMenu = runtime.onDispose(() => {
			disposed = true;
			closeMenu();
		});
	}

	private applyGanttDateFormat(value: string): void {
		this.gantt.dateFormat = value.trim() || "YYYY-MM-DD";
		this.gantt.axisFormat = autoAxisFormat(this.gantt.dateFormat, this.gantt.axisFormat ?? "");
		if (this.axisFormatInput) {
			this.axisFormatInput.value = this.gantt.axisFormat;
			this.axisFormatInput.placeholder = "%H:%M";
		}
		if (this.ganttHintEl) this.ganttHintEl.setText(this.ganttHintText());
		this.renderTable();
		this.actions.touch();
	}

	private ganttHintText(): string {
		return isTimeOnlyFormat(this.gantt.dateFormat)
			? t("时间模式：开始写 11:00，结束写 11:30，或者时长写 30m；坐标轴格式会自动用 %H:%M。")
			: t("任务行格式：任务 :标签, id, 开始, 时长或结束；标签可多选（如 done + crit），点标签单元格勾选。");
	}

	private ganttHint(body: HTMLElement): void {
		const hint = body.createDiv({ cls: "pg-data-hint" });
		hint.setText(this.ganttHintText());
		this.ganttHintEl = hint;
	}

	private quickPanel(body: HTMLElement): void {
		const wrap = body.createDiv({ cls: "pg-gantt-quick" });
		wrap.createEl("span", { cls: "pg-gantt-quick-title", text: t("按时间生成") });
		const start = this.quickInput(wrap, t("起始"), "11:00");
		const step = this.quickInput(wrap, t("间隔/分"), "30");
		const count = this.quickInput(wrap, t("条数"), "2");
		const duration = this.quickInput(wrap, t("每条/分"), "5");
		const name = this.quickInput(wrap, t("名称"), t("滴眼药"));
		const section = this.quickInput(wrap, t("分区"), this.lastSection());
		const at = this.quickInput(wrap, t("时刻表"), "", "12:00,14:00");
		const btn = wrap.createEl("button", { text: t("生成") });
		btn.addEventListener("click", () => {
			const each = Math.max(1, Number(duration.value) || 5);
			const prefix = name.value.trim() || t("任务");
			const sectionText = section.value.trim();
			const times = at.value.split(/[,，;；\s]+/).map((v) => v.trim()).filter(Boolean);
			const listMode = times.length > 0;
			if (listMode && !times.every((v) => /^\d{1,2}:\d{2}$/.test(v))) {
				new Notice(t("时刻表请按 12:00, 14:00 写"));
				return;
			}
			const base = start.value.trim();
			const timeOnly = /^\d{1,2}:\d{2}$/.test(base);
			if (!listMode && !timeOnly && !/^\d{4}-\d{2}-\d{2}[ T]\d{1,2}:\d{2}$/.test(base)) {
				new Notice(t("起始时间请写 11:00 或 2025-01-06 11:00"));
				return;
			}
			const stepMin = Math.max(1, Number(step.value) || 30);
			const total = Math.max(1, Math.min(60, Number(count.value) || 1));
			const startMinutes = minutesOf(base);
			if (!listMode && startMinutes === null) {
				new Notice(t("起始时间请写 11:00 或 2025-01-06 11:00"));
				return;
			}
			if (listMode || timeOnly) {
				this.gantt.dateFormat = "HH:mm";
				this.gantt.axisFormat = "%H:%M";
			} else {
				this.gantt.dateFormat = "YYYY-MM-DD HH:mm";
				this.gantt.axisFormat = "%H:%M";
			}
			const starts = listMode
				? times
				: Array.from({ length: total }, (_, i) => timeText(base, (startMinutes ?? 0) + i * stepMin));
			starts.forEach((when, i) => {
				const row: GanttRow = {
					name: starts.length === 1 ? prefix : `${prefix} ${i + 1}`,
					tags: [],
					id: "",
					start: when,
					duration: `${each}m`,
					dep: "",
					section: sectionText,
				};
				this.gantt.rows.push(row);
			});
			// 日期格式 / axisFormat 可能刚被改成时间模式，整块重建比逐控件回写更可靠。
			this.actions.rebuild();
			this.actions.touch();
		});
	}

	private quickInput(parent: HTMLElement, label: string, value: string, placeholder = ""): HTMLInputElement {
		const field = parent.createDiv({ cls: "pg-gantt-quick-field" });
		field.createEl("label", { cls: "pg-gantt-quick-label", text: label });
		const input = field.createEl("input", { cls: "pg-gantt-quick-input", type: "text" });
		input.value = value;
		if (placeholder) input.placeholder = placeholder;
		return input;
	}

	private text(value: string, onInput: (value: string) => void, placeholder = ""): HTMLInputElement {
		const input = createEl("input", { cls: "pg-data-cell", type: "text" });
		input.value = value;
		input.placeholder = placeholder;
		input.addEventListener("input", () => {
			onInput(input.value);
			this.actions.touch();
		});
		return input;
	}

	private tagButton(row: GanttRow): HTMLButtonElement {
		const button = createEl("button", {
			cls: "pg-data-cell pg-data-tag",
			attr: { type: "button", "aria-haspopup": "dialog", "aria-expanded": "false" },
		});
		this.syncTagButton(button, row);
		button.addEventListener("click", () => {
			if (this.tagEditorButton === button) {
				this.closeTagEditor?.();
				return;
			}
			this.openTagEditor(button, row);
		});
		return button;
	}

	private syncTagButton(button: HTMLButtonElement, row: GanttRow): void {
		const tags = normalizeGanttTags(row.tags);
		button.setText(ganttTagLabel(tags));
		button.title = tags.length ? tags.join(", ") : t("无标签");
		button.setAttribute("aria-label", tags.length ? `${t("选择标签")}: ${tags.join(", ")}` : t("选择标签"));
	}

	private openTagEditor(anchor: HTMLButtonElement, row: GanttRow): void {
		const runtime = this.runtime;
		this.closeTagEditor?.();
		const panel = createDiv({ cls: "pg-tag-editor", attr: { role: "dialog", "aria-label": t("选择标签") } });
		for (const tag of GANTT_TAGS) {
			const option = panel.createEl("label", { cls: "pg-tag-option" });
			const box = option.createEl("input", { type: "checkbox" });
			box.checked = normalizeGanttTags(row.tags).includes(tag);
			option.createEl("span", { text: tag });
			box.addEventListener("change", () => {
				row.tags = toggleGanttTag(row.tags, tag);
				this.syncTagButton(anchor, row);
				this.actions.touch();
			});
		}
		const done = panel.createEl("button", { cls: "pg-tag-editor-done", text: t("完成"), attr: { type: "button" } });
		done.addEventListener("click", () => this.closeTagEditor?.());
		anchor.closest(".pg-data-row")?.after(panel);
		anchor.setAttribute("aria-expanded", "true");
		this.tagEditorButton = anchor;
		const onPointerDown = (event: PointerEvent): void => {
			const target = event.target as Node | null;
			if (!target) return;
			if (panel.contains(target) || anchor.contains(target)) return;
			this.closeTagEditor?.();
		};
		runtime.doc.addEventListener("pointerdown", onPointerDown, true);
		this.closeTagEditor = runtime.onDispose(() => {
			runtime.doc.removeEventListener("pointerdown", onPointerDown, true);
			panel.remove();
			anchor.setAttribute("aria-expanded", "false");
			this.tagEditorButton = null;
			this.closeTagEditor = null;
		});
	}

	private rowIssue(row: GanttRow): string | null {
		if (row.id.includes(",") || /\s/.test(row.id.trim())) return "id 里不能有逗号或空格";
		const fmt = this.gantt.dateFormat.trim();
		const timeOnly = isTimeOnlyFormat(fmt);
		const dateTime = /Y{2,4}.*H{1,2}:m{1,2}/.test(fmt);
		const start = row.dep ? "" : row.start.trim();
		if (start) {
			if (timeOnly && !/^\d{1,2}:\d{2}$/.test(start)) return "日期格式是 HH:mm 时，开始要写 11:00 这种时间";
			if (dateTime && !/^\d{4}-\d{2}-\d{2}[ T]\d{1,2}:\d{2}$/.test(start)) return "开始要写 2025-01-06 11:00 这种日期+时间";
			if (!timeOnly && !dateTime && /^\d{1,2}:\d{2}$/.test(start)) return "当前日期格式不是时间制；把日期格式改成 HH:mm";
		}
		const last = row.duration.trim();
		if (last && timeOnly && !isGanttDuration(last) && !/^\d{1,2}:\d{2}$/.test(last)) {
			return "时间模式下，最后一段写时长（30m）或结束时间（11:30）";
		}
		return null;
	}

	private deleteButton(line: HTMLElement, onDelete: () => void): void {
		const btn = line.createEl("button", { cls: "pg-data-del", text: "×" });
		btn.addEventListener("click", onDelete);
	}
}

function minutesOf(value: string): number | null {
	const match = value.match(/(\d{1,2}):(\d{2})\s*$/);
	if (!match) return null;
	const h = Number(match[1]);
	const m = Number(match[2]);
	if (h > 23 || m > 59) return null;
	return h * 60 + m;
}

function timeText(base: string, totalMinutes: number): string {
	const minutes = ((totalMinutes % 1440) + 1440) % 1440;
	const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
	const mm = String(minutes % 60).padStart(2, "0");
	const date = base.match(/^(\d{4}-\d{2}-\d{2})[ T]/);
	return date ? `${date[1]} ${hh}:${mm}` : `${hh}:${mm}`;
}
