import { mountSvg } from "./mountSvg";
import { Modal, Notice, Setting, type App } from "obsidian";
import { clearEditorAppearance, decorateEditorSkin } from "./appearance";
import type { Pele } from "./editor/canvas";
import { DirtyCloseGuard } from "./editor/dirtyClose";
import { SnapshotHistory } from "./editor/snapshotHistory";
import { withSaving } from "./editor/shell";
import { t } from "./i18n";
import { showToast } from "./toast";
import { showExportMenu, type ExportBackground } from "./export";
import { saveFailureMessage, type SaveOutcome } from "./editSession";
import { friendlyError } from "./validate";
import { GANTT_DATE_FORMAT_OPTIONS, autoAxisFormat } from "./ganttFormats";
import { PIE_PALETTE_CUSTOM, PIE_PALETTE_PRESETS, PIE_PALETTE_THEME, choosePiePalette, piePaletteId } from "./piePalette";
import {
	GANTT_TAGS,
	detectKind,
	ganttTagLabel,
	hasFrontmatter,
	isGanttDuration,
	isTimeOnlyFormat,
	parseGantt,
	normalizeGanttTags,
	parsePie,
	parsePieValue,
	pieRenderInfo,
	pieSliceIndexForRow,
	serializeGantt,
	serializePie,
	toggleGanttTag,
	type DataKind,
	type GanttDoc,
	type GanttRow,
	type PieDoc,
	type PieRenderInfo,
	type PieRow,
} from "./dataModel";
import {
	createFooter,
	createPreviewPanel,
	createStatusBar,
	updateEditorTitle,
	type FooterAction,
	type StatusBar,
} from "./editor/shell";

export { detectKind, parseGantt, parsePie, serializeGantt, serializePie };
export type { DataKind, GanttDoc, PieDoc };

/* ------------------------------ modal ------------------------------ */

interface PieRowView {
	row: PieRow;
	line: HTMLElement;
	handle: HTMLButtonElement;
	labelInput: HTMLInputElement;
	valueInput: HTMLInputElement;
	slider: HTMLInputElement;
	share: HTMLElement;
	swatch: HTMLElement;
	badge: HTMLElement;
}

interface PieDragState {
	line: HTMLElement;
	originalRows: PieRow[];
	baseline: string;
	finish(commit: boolean): void;
}

export interface DataEditorOptions {
	app: App;
	source: string;
	pele: Pele;
	/** 写回冲突/失败时窗口保持打开，草稿仍在表单里。 */
	onSave(source: string): Promise<SaveOutcome> | SaveOutcome;
	realtime: boolean;
	/** 导出目录与文件名主干；缺省时用默认目录与 diagram。 */
	exportFolder?: string;
	exportName?: string;
	exportScale?: 1 | 2 | 3 | 4;
	exportBackground?: ExportBackground;
}

export class DataEditorModal extends Modal {
	private readonly opts: DataEditorOptions;
	private kind: DataKind;
	private pie: PieDoc;
	private gantt: GanttDoc;
	private original: string;
	private tableEl!: HTMLElement;
	private previewEl!: HTMLElement;
	private status!: StatusBar;
	private saveTimer: number | null = null;
	/** 实时写回是排队执行的：较早的 flush 不能覆盖较新的草稿。 */
	private revision = 0;
	private flushChain: Promise<boolean> = Promise.resolve(true);
	private chip = "";
	private dirty = false;
	private saveBtn: HTMLButtonElement | null = null;
	private axisFormatInput: HTMLInputElement | null = null;
	private ganttHintEl: HTMLElement | null = null;
	private closeFormatMenu: (() => void) | null = null;
	private tagEditorButton: HTMLButtonElement | null = null;
	private closeTagEditor: (() => void) | null = null;
	/** Pie 的行编辑历史；只记录表格行，不把标题/frontmatter 混进撤销栈。 */
	private pieHistory: SnapshotHistory | null = null;
	private pieBaseline: string | null = null;
	private pieRowViews: PieRowView[] = [];
	private pieNoteEl: HTMLElement | null = null;
	private pieUndoBtn: HTMLButtonElement | null = null;
	private pieRedoBtn: HTMLButtonElement | null = null;
	private pieDrag: PieDragState | null = null;
	/**
	 * 历史快照只存标签/数值，但恢复时必须复用原来的行对象，
	 * 否则 pieModel 的 slotsByRow WeakMap 绑定会丢失，撤销后行与
	 * 源码槽位（含 %% 附属注释、原始空白和标题行）就会脱节。
	 */
	private pieRowPool = new Map<string, PieRow>();
	private pieRowIds = new WeakMap<PieRow, string>();
	private pieRowSeq = 0;
	private readonly guard: DirtyCloseGuard;

	constructor(opts: DataEditorOptions) {
		super(opts.app);
		this.opts = opts;
		this.kind = detectKind(opts.source) ?? "pie";
		this.pie = parsePie(opts.source);
		this.gantt = parseGantt(opts.source);
		this.original = opts.source;
		this.guard = new DirtyCloseGuard(
			opts.app,
			() => this.dirty,
			() => this.save(),
			() => this.forceClose(),
		);
	}

	/** 绕过未保存询问；保存按钮成功后使用。 */
	private forceClose(): void {
		super.close();
	}

	close(): void {
		this.guard.close();
	}

	onOpen(): void {
		this.modalEl.addClass("pg-data-modal");
		decorateEditorSkin(this.modalEl);
		this.chip = this.kind === "pie" ? t("饼图") : t("甘特图");
		this.dirty = false;
		this.initPieHistory();
		updateEditorTitle(this, this.chip, false);
		this.modalEl.style.width = "min(1040px, 92vw)";
		// 饼图在 0.30.0 增加逐行滑块与占比后字段更高；给预览多留一点高度，
		// 否则宽窗下预览仍被压到 140px 左右。甘特表单保持原高度。
		this.modalEl.style.height = this.kind === "pie" ? "min(860px, 86vh)" : "min(720px, 86vh)";
		this.installResizer();
		this.buildBody();
	}

	private buildBody(): void {
		const body = this.contentEl;
		this.closeTagEditor?.();
		this.closeFormatMenu?.();
		this.closeFormatMenu = null;
		this.axisFormatInput = null;
		this.ganttHintEl = null;
		body.empty();
		this.status = createStatusBar(body);

		const head = body.createDiv({ cls: "pg-data-head" });
		this.headField(head, "标题", this.kind === "pie" ? this.pie.title : this.gantt.title, (value) => {
			if (this.kind === "pie") this.pie.title = value;
			else this.gantt.title = value;
			this.touch();
		});
		if (this.kind === "gantt") {
			this.dateFormatField(head);
			this.axisFormatField(head);
		} else {
			const wrap = head.createDiv({ cls: "pg-data-field" });
			const label = wrap.createEl("label", { cls: "pg-data-label", text: "显示数值" });
			const box = wrap.createEl("input", { type: "checkbox" });
			box.checked = this.pie.showData;
			box.addEventListener("change", () => {
				this.pie.showData = box.checked;
				this.touch();
			});
			label.addEventListener("click", () => box.click());
		}

		if (this.kind === "gantt") {
			if (hasFrontmatter(this.original)) {
				body.createDiv({ cls: "pg-data-hint pg-data-frontmatter", text: t("头部 frontmatter / config 原样保留；表单只编辑 gantt 任务行。") });
			}
			this.ganttHint(body);
			this.quickPanel(body);
		}

		if (this.kind === "pie") this.pieToolbar(body);
		this.tableEl = body.createDiv({ cls: "pg-data-table" });
		if (this.kind === "pie") this.pieNoteEl = body.createDiv({ cls: "pg-pie-note", attr: { role: "status" } });
		this.renderTable();
		body.createEl("div", { cls: "pg-data-actions" }).createEl("button", { text: t("添加一行") }).addEventListener("click", () => {
			if (this.kind === "pie") {
				this.beginPieEdit();
				this.pie.rows.push({ label: "", value: "0" });
				this.commitPieEdit();
			} else {
				this.gantt.rows.push({ name: "", tags: [], id: "", start: "", duration: "", dep: "", section: this.lastSection() });
			}
			this.renderTable();
			this.touch();
		});
		if (this.kind === "pie") this.piePaletteField(body);
		this.previewEl = createPreviewPanel(body).body;

		const actions: FooterAction[] = [
			{ label: t("导出"), cls: "pg-export", onClick: (event) => this.openExportMenu(event) },
			{ label: t("还原"), onClick: () => this.revertAll() },
		];
		if (this.opts.realtime) {
			actions.push({ label: t("关闭"), primary: true, onClick: () => this.close() });
		} else {
			actions.push({ label: t("放弃"), onClick: () => this.close() });
			actions.push({
				label: t("保存"),
				primary: true,
				onClick: () => {
					void this.save().then((ok) => {
						if (ok) this.guard.forceClose();
					});
				},
			});
		}
		const foot = createFooter(body, actions);
		this.saveBtn = this.opts.realtime ? null : foot.querySelector<HTMLButtonElement>("button.mod-cta");
		this.renderPreview();
	}

	private revertAll(): void {
		this.pie = parsePie(this.original);
		this.gantt = parseGantt(this.original);
		this.initPieHistory();
		this.revision += 1;
		this.clearSaveTimer();
		this.dirty = false;
		updateEditorTitle(this, this.chip, false);
		// 重建整张表单：只重置模型会让标题 / 日期格式 / showData 控件停在旧值。
		this.buildBody();
		if (this.opts.realtime) void this.enqueueFlush(this.original, this.revision);
	}

	/** 草稿和实时模式共用的保存入口；成功后才清脏。 */
	private async save(): Promise<boolean> {
		if (!this.dirty) return true;
		if (this.opts.realtime) {
			// 关闭/保存期间可能还有输入：一直追到最新 revision 写完再返回，
			// 否则关窗会丢掉最后一笔修改。
			for (;;) {
				const revision = this.revision;
				this.clearSaveTimer();
				if (!(await this.enqueueFlush(this.currentSource(), revision))) return false;
				if (this.revision === revision) return true;
			}
		}
		const source = this.currentSource();
		try {
			this.opts.pele.render(source, { idPrefix: "pg-data" });
		} catch (err) {
			new Notice(`这一版还渲染不了，先没写回：${friendly(err)}`);
			return false;
		}
		const outcome = await withSaving(this.saveBtn, () => this.opts.onSave(source));
		if (!outcome.ok) {
			new Notice(saveFailureMessage(outcome) ?? t("写回失败，这次修改没有写入。"));
			return false;
		}
		this.dirty = false;
		updateEditorTitle(this, this.chip, false);
		showToast(t("已保存到笔记"));
		return true;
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

	/** 坐标轴格式单独保存引用：日期格式切到 HH:mm 时要把自动值写回这个输入框。 */
	private axisFormatField(parent: HTMLElement): void {
		const wrap = parent.createDiv({ cls: "pg-data-field" });
		wrap.createEl("label", { cls: "pg-data-label", text: t("坐标轴格式") });
		const input = wrap.createEl("input", { cls: "pg-data-input", type: "text" });
		input.value = this.gantt.axisFormat ?? "";
		input.placeholder = "%H:%M";
		this.axisFormatInput = input;
		input.addEventListener("input", () => {
			this.gantt.axisFormat = input.value.trim();
			this.touch();
		});
	}

	/** 日期格式：可手填，也可从带说明的常用值里选；时间制会自动补 %H:%M。 */
	private dateFormatField(parent: HTMLElement): void {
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
		let focusGuard = false;
		const closeMenu = (): void => {
			if (!open) return;
			open = false;
			wrap.removeClass("is-open");
			document.removeEventListener("pointerdown", onOutside, true);
			if (this.closeFormatMenu === closeMenu) this.closeFormatMenu = null;
		};
		const onOutside = (evt: PointerEvent): void => {
			if (!wrap.contains(evt.target as Node)) closeMenu();
		};
		const openMenu = (): void => {
			if (open) return;
			open = true;
			wrap.addClass("is-open");
			document.addEventListener("pointerdown", onOutside, true);
			this.closeFormatMenu = closeMenu;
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
			if (blurTimer !== null) window.clearTimeout(blurTimer);
			blurTimer = window.setTimeout(() => {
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
			if (blurTimer !== null) {
				window.clearTimeout(blurTimer);
				blurTimer = null;
			}
			if (open) {
				closeMenu();
			} else {
				focusInput();
				openMenu();
			}
		});
		this.closeFormatMenu = closeMenu;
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
		this.touch();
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

	/** 按起止时间和间隔批量生成行，给“每天固定几次”的排程用；时刻表可处理不规律时间。 */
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
			this.markDirty();
			// 日期格式 / axisFormat 可能刚被改成时间模式，整块重建比逐控件回写更可靠。
			this.buildBody();
			this.touch();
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
			this.touch();
		});
		return input;
	}

	private renderTable(): void {
		this.closeTagEditor?.();
		this.tableEl.empty();
		const header = this.tableEl.createDiv({ cls: "pg-data-row is-head" });
		if (this.kind === "gantt") header.addClass("is-gantt");
		if (this.kind === "pie") header.addClass("is-pie");
		const cols =
			this.kind === "pie"
				? ["", "名称", "数值 / 滑块", "占比", "颜色", ""]
				: ["任务", "标签", "id", "开始 / after", "时长 / 结束", "分区"];
		for (const col of cols) header.createEl("span", { cls: "pg-data-col", text: col });
		header.createEl("span", { cls: "pg-data-col is-actions", text: "" });

		if (this.kind === "pie") {
			this.pieRowViews = [];
			const sliderMax = this.pieSliderMax();
			this.pie.rows.forEach((row, index) => {
				const line = this.tableEl.createDiv({ cls: "pg-data-row is-pie" });
				const handle = line.createEl("button", {
					cls: "pg-pie-handle",
					attr: { type: "button", "aria-label": t("拖动排序"), title: t("拖动排序；聚焦后按 Alt+↑/↓ 移动") },
					text: "⋮⋮",
				});
				handle.addEventListener("pointerdown", (event) => this.startPieDrag(event, row, line));
				handle.addEventListener("keydown", (event) => {
					if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
					const delta = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
					if (!delta) return;
					event.preventDefault();
					this.movePieRow(row, delta);
				});

				const nameWrap = line.createDiv({ cls: "pg-pie-name" });
				const labelInput = nameWrap.createEl("input", { cls: "pg-data-cell pg-pie-label", type: "text" });
				labelInput.value = row.label;
				labelInput.placeholder = "工作";
				const badge = nameWrap.createEl("span", { cls: "pg-pie-merge", text: "" });
				badge.hidden = true;
				labelInput.addEventListener("focus", () => this.beginPieEdit());
				labelInput.addEventListener("input", () => {
					row.label = labelInput.value;
					this.touch();
				});
				labelInput.addEventListener("change", () => this.commitPieEdit());
				labelInput.addEventListener("blur", () => this.commitPieEdit());

				const valueCell = line.createDiv({ cls: "pg-pie-value-cell" });
				const valueInput = valueCell.createEl("input", {
					cls: "pg-data-cell pg-pie-number",
					type: "number",
					attr: { min: "0", step: "any", "aria-label": t("精确数值") },
				});
				valueInput.value = row.value;
				const sliderWrap = valueCell.createDiv({ cls: "pg-pie-slider-wrap" });
				// 轨道、进度和 thumb 都是普通 DOM。原生 range 只负责键盘与指针语义，
				// 用 opacity:0 隐藏它的原生外观；不能依赖 ::-webkit-slider-thumb，
				// 宿主里那条伪元素样式不会被稳定应用。
				sliderWrap.createDiv({ cls: "pg-pie-slider-thumb", attr: { "aria-hidden": "true" } });
				const slider = sliderWrap.createEl("input", {
					cls: "pg-pie-slider",
					type: "range",
					attr: { min: "0", max: String(sliderMax), step: "0.1", "aria-label": t("拖动调整数值") },
				});
				const numeric = parsePieValue(row.value);
				slider.value = String(Math.max(0, Number.isFinite(numeric) ? numeric ?? 0 : 0));
				this.updatePieSliderFill(slider);
				valueInput.addEventListener("focus", () => this.beginPieEdit());
				valueInput.addEventListener("input", () => {
					row.value = valueInput.value;
					const next = parsePieValue(row.value);
					if (next !== null) {
						slider.value = String(Math.max(0, next));
						const requiredMax = Math.max(100, Math.ceil((next * 1.2) / 10) * 10);
						if (Number(slider.max) < requiredMax) slider.max = String(requiredMax);
					}
					this.updatePieSliderFill(slider);
					this.touch();
				});
				valueInput.addEventListener("change", () => this.commitPieEdit());
				valueInput.addEventListener("blur", () => this.commitPieEdit());
				slider.addEventListener("pointerdown", () => this.beginPieEdit());
				slider.addEventListener("input", () => {
					row.value = formatPieNumber(Number(slider.value));
					valueInput.value = row.value;
					this.updatePieSliderFill(slider);
					// 拖动过程中只更新草稿与预览；实时写回等松手后的 change，
					// 否则按住滑块超过 260ms 会把中间值写进笔记。
					this.touch(false);
				});
				slider.addEventListener("change", () => {
					if (this.commitPieEdit()) this.scheduleRealtimeFlush();
				});

				const share = line.createEl("span", { cls: "pg-pie-share", text: "—" });
				const swatch = line.createEl("span", { cls: "pg-pie-swatch", attr: { "aria-hidden": "true" } });
				swatch.hidden = true;
				this.deleteButton(line, () => {
					const at = this.pie.rows.indexOf(row);
					if (at < 0) return;
					this.beginPieEdit();
					this.pie.rows.splice(at, 1);
					this.commitPieEdit();
					this.renderTable();
					this.touch();
				});
				this.pieRowViews.push({ row, line, labelInput, valueInput, slider, share, swatch, badge, handle });
				line.dataset.rowIndex = String(index);
			});
			return;
		}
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
				this.touch();
			});
			const issue = this.rowIssue(row);
			if (issue) {
				line.addClass("is-warn");
				line.title = issue;
			}
		});
	}

	/** Pie 工具条：撤销/重做和按数值排序都只作用于表格行。 */
	private pieToolbar(parent: HTMLElement): void {
		const bar = parent.createDiv({ cls: "pg-pie-toolbar" });
		const undo = bar.createEl("button", { cls: "pg-pie-history", text: t("撤销"), attr: { type: "button" } });
		const redo = bar.createEl("button", { cls: "pg-pie-history", text: t("重做"), attr: { type: "button" } });
		const sort = bar.createEl("button", { cls: "pg-pie-sort", text: t("按数值排序"), attr: { type: "button" } });
		this.pieUndoBtn = undo;
		this.pieRedoBtn = redo;
		undo.addEventListener("click", () => this.undoPie());
		redo.addEventListener("click", () => this.redoPie());
		sort.addEventListener("click", () => this.sortPieByValue());
		bar.createEl("span", {
			cls: "pg-pie-toolbar-hint",
			text: t("拖动 ⋮⋮ 或聚焦把手按 Alt+↑/↓ 排序；一次滑动、一次排序各算一步撤销。"),
		});
		this.updatePieHistoryButtons();
	}

	private updatePieSliderFill(slider: HTMLInputElement): void {
		const min = Number(slider.min) || 0;
		const max = Number(slider.max) || 100;
		const value = Number(slider.value);
		const ratio = max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0;
		slider.parentElement?.style.setProperty("--pg-pie-ratio", String(ratio));
	}

	private pieSliderMax(): number {
		let max = 100;
		for (const row of this.pie.rows) {
			const value = parsePieValue(row.value);
			if (value !== null && value > max) max = value;
		}
		return Math.max(100, Math.ceil((max * 1.2) / 10) * 10);
	}

	private ensurePieRowId(row: PieRow): string {
		let id = this.pieRowIds.get(row);
		if (!id) {
			id = String(++this.pieRowSeq);
			this.pieRowIds.set(row, id);
		}
		this.pieRowPool.set(id, row);
		return id;
	}

	private pieSnapshot(): string {
		return JSON.stringify(
			this.pie.rows.map((row) => ({
				id: this.ensurePieRowId(row),
				label: row.label,
				value: row.value,
			})),
		);
	}

	private initPieHistory(): void {
		this.pieRowPool = new Map();
		this.pieRowIds = new WeakMap();
		this.pieRowSeq = 0;
		for (const row of this.pie.rows) this.ensurePieRowId(row);
		this.pieHistory = new SnapshotHistory(60);
		this.pieHistory.reset(this.pieSnapshot());
		this.pieBaseline = null;
		this.pieDrag?.finish(false);
		this.updatePieHistoryButtons();
	}

	private beginPieEdit(): void {
		if (this.kind !== "pie" || this.pieBaseline !== null) return;
		if (!this.pieHistory) this.initPieHistory();
		this.pieBaseline = this.pieSnapshot();
	}

	private commitPieEdit(): boolean {
		if (this.pieBaseline === null) return false;
		const before = this.pieBaseline;
		const now = this.pieSnapshot();
		this.pieBaseline = null;
		if (now === before) return false;
		this.pieHistory?.push(now);
		this.updatePieHistoryButtons();
		return true;
	}

	private updatePieHistoryButtons(): void {
		const canUndo = Boolean(this.pieHistory?.canUndo);
		const canRedo = Boolean(this.pieHistory?.canRedo);
		if (this.pieUndoBtn) {
			this.pieUndoBtn.disabled = !canUndo;
			this.pieUndoBtn.toggleClass("is-disabled", !canUndo);
		}
		if (this.pieRedoBtn) {
			this.pieRedoBtn.disabled = !canRedo;
			this.pieRedoBtn.toggleClass("is-disabled", !canRedo);
		}
	}

	private applyPieHistorySnapshot(snapshot: string): void {
		try {
			const rows = JSON.parse(snapshot) as { id?: string; label?: string; value?: string }[];
			if (!Array.isArray(rows)) return;
			this.pie.rows = rows.map((row) => {
				const id = typeof row?.id === "string" ? row.id : "";
				let target = id ? this.pieRowPool.get(id) : undefined;
				if (!target) {
					target = { label: String(row?.label ?? ""), value: String(row?.value ?? "") };
					if (id) {
						this.pieRowIds.set(target, id);
						this.pieRowPool.set(id, target);
					}
				} else {
					target.label = String(row?.label ?? "");
					target.value = String(row?.value ?? "");
				}
				return target;
			});
			for (const row of this.pie.rows) this.ensurePieRowId(row);
			this.renderTable();
			this.touch();
			this.updatePieHistoryButtons();
		} catch {
			/* 历史快照损坏时保持当前草稿，不吞掉用户输入 */
		}
	}

	private undoPie(): void {
		if (this.pieDrag) {
			this.pieDrag.finish(false);
			return;
		}
		this.commitPieEdit();
		const snapshot = this.pieHistory?.undo();
		if (!snapshot) {
			this.updatePieHistoryButtons();
			return;
		}
		this.applyPieHistorySnapshot(snapshot);
	}

	private redoPie(): void {
		if (this.pieDrag) {
			this.pieDrag.finish(false);
			return;
		}
		this.commitPieEdit();
		const snapshot = this.pieHistory?.redo();
		if (!snapshot) {
			this.updatePieHistoryButtons();
			return;
		}
		this.applyPieHistorySnapshot(snapshot);
	}

	private movePieRow(row: PieRow, delta: -1 | 1): void {
		const from = this.pie.rows.indexOf(row);
		const to = from + delta;
		if (from < 0 || to < 0 || to >= this.pie.rows.length) return;
		this.beginPieEdit();
		this.pie.rows.splice(from, 1);
		this.pie.rows.splice(to, 0, row);
		this.commitPieEdit();
		this.renderTable();
		this.touch();
		this.pieRowViews[to]?.handle.focus();
	}

	private sortPieByValue(): void {
		if (this.kind !== "pie") return;
		// 按“合并后扇区”的值排序：同名行必须作为一个组一起移动，
		// 否则排序会把后面的重复行推到前面，Pele 采用的第一个值就变了。
		const info = pieRenderInfo(this.pie.rows);
		const groups = info.slices
			.slice()
			.sort((a, b) => b.value - a.value || a.index - b.index)
			.map((slice) => slice.rows.map((index) => this.pie.rows[index]).filter((row): row is PieRow => Boolean(row)));
		const ordered: PieRow[] = groups.flat();
		const used = new Set(ordered);
		for (const row of this.pie.rows) if (!used.has(row)) ordered.push(row);
		const unchanged = ordered.every((row, index) => row === this.pie.rows[index]);
		if (unchanged) return;
		this.beginPieEdit();
		this.pie.rows = ordered;
		this.commitPieEdit();
		this.renderTable();
		this.touch();
	}

	/** 指针拖动只移动 DOM 行；松手时一次提交，Esc/pointercancel 恢复原顺序。 */
	private startPieDrag(event: PointerEvent, row: PieRow, line: HTMLElement): void {
		if (event.button !== 0) return;
		event.preventDefault();
		event.stopPropagation();
		if (this.pieDrag) this.pieDrag.finish(false);
		// 先把上一笔输入收尾，拖动本身才是独立的一步。
		this.commitPieEdit();
		this.beginPieEdit();
		const baseline = this.pieBaseline ?? this.pieSnapshot();
		const originalRows = this.pie.rows.slice();
		line.addClass("is-dragging");
		const previousUserSelect = document.body.style.userSelect;
		document.body.style.userSelect = "none";

		const onMove = (move: PointerEvent): void => {
			const target = document.elementFromPoint(move.clientX, move.clientY)?.closest<HTMLElement>(".pg-data-row.is-pie");
			if (!target || target === line || !this.tableEl.contains(target)) return;
			const rect = target.getBoundingClientRect();
			const before = move.clientY < rect.top + rect.height / 2;
			target.parentElement?.insertBefore(line, before ? target : target.nextSibling);
		};
		const cleanup = (): void => {
			window.removeEventListener("pointermove", onMove, true);
			window.removeEventListener("pointerup", onUp, true);
			window.removeEventListener("pointercancel", onCancel, true);
			window.removeEventListener("blur", onCancel);
			document.body.style.userSelect = previousUserSelect;
			line.removeClass("is-dragging");
			this.pieDrag = null;
		};
		const finish = (commit: boolean): void => {
			cleanup();
			if (commit) {
				const byLine = new Map(this.pieRowViews.map((view) => [view.line, view.row] as const));
				const order = Array.from(this.tableEl.querySelectorAll<HTMLElement>(".pg-data-row.is-pie"))
					.map((el) => byLine.get(el))
					.filter((item): item is PieRow => Boolean(item));
				if (order.length === this.pie.rows.length) this.pie.rows = order;
				this.commitPieEdit();
				this.renderTable();
				this.touch();
			} else {
				this.pie.rows = originalRows;
				this.pieBaseline = null;
				this.renderTable();
				this.renderPreview();
				this.status.set("ok", t("已取消拖动，顺序已恢复。"));
			}
			this.updatePieHistoryButtons();
		};
		const onUp = (): void => finish(true);
		const onCancel = (): void => finish(false);
		window.addEventListener("pointermove", onMove, true);
		window.addEventListener("pointerup", onUp, true);
		window.addEventListener("pointercancel", onCancel, true);
		window.addEventListener("blur", onCancel);
		this.pieDrag = { line, originalRows, baseline, finish };
	}

	/** 占比、色块与合并提示都以 Pele 合并后的扇区为准，而不是逐行相除。 */
	private updatePieStats(): void {
		if (this.kind !== "pie") return;
		const info = pieRenderInfo(this.pie.rows);
		const paths = Array.from(this.previewEl.querySelectorAll<SVGPathElement>("path.pele-slice"));
		this.pieRowViews.forEach((view, index) => {
			const sliceIndex = pieSliceIndexForRow(info, index);
			const slice = sliceIndex === null ? null : info.slices[sliceIndex];
			if (!slice) {
				view.share.setText("—");
				view.share.removeAttribute("title");
				view.swatch.hidden = true;
				view.badge.hidden = true;
				return;
			}
			const percent = slice.share * 100;
			// 与 Pele 一致：小于 1% 或四舍五入为 0% 的扇区不画，界面也不报一个预览里没有的占比。
			view.share.setText(info.invalid.length || !slice.drawn ? "—" : `${percent.toFixed(0)}%`);
			const merged = slice.rows.length > 1;
			view.badge.hidden = !merged;
			view.badge.setText(merged ? t("合并") : "");
			const mergeHint = merged
				? t("与第 1 行同名；Pele 只使用第一次出现的值，并合并为一个扇区。")
				: "";
			view.share.title = mergeHint;
			view.badge.title = mergeHint;
			const path = paths.find((item) => item.getAttribute("data-id") === slice.label);
			const fill = path?.getAttribute("fill") ?? "";
			view.swatch.hidden = !fill;
			view.swatch.style.background = fill;
		});

		const notes: string[] = [];
		if (info.invalid.length) notes.push(t("有数值不是非负数，Pele 会拒绝渲染。"));
		else if (!info.drawable) notes.push(t("暂无可绘制占比：Pele 不会画扇区，源码会保留你填写的零值。"));
		if (info.slices.some((slice) => slice.rows.length > 1)) {
			notes.push(t("同名标签会合并为一个扇区：使用第一次出现的值，色块和占比按合并后的顺序。"));
		}
		if (info.sum > 100) notes.push(`${t("合计")} ${formatPieNumber(info.sum)}，${t("占比按相对量计算。")}`);
		if (this.pieNoteEl) {
			this.pieNoteEl.setText(notes.join(" "));
			this.pieNoteEl.hidden = notes.length === 0;
			this.pieNoteEl.toggleClass("is-warn", info.invalid.length > 0 || !info.drawable);
		}
	}

	private piePaletteField(parent: HTMLElement): void {
		const field = parent.createDiv({ cls: "pg-data-field pg-pie-palette" });
		field.createEl("label", { cls: "pg-data-label", text: t("配色方案") });
		const select = field.createEl("select", { cls: "pg-data-cell pg-pie-palette-select" });
		const current = piePaletteId(this.pie.leading ?? []);
		const options = [
			{ id: PIE_PALETTE_THEME, name: t("跟随主题（默认）") },
			...PIE_PALETTE_PRESETS.map((preset) => ({ id: preset.id, name: t(preset.name) })),
		];
		if (current === PIE_PALETTE_CUSTOM) options.push({ id: PIE_PALETTE_CUSTOM, name: t("自定义（保留现有）") });
		for (const option of options) select.createEl("option", { value: option.id, text: option.name });
		select.value = current;
		// 下拉必须回显草稿实际状态：内联配置写不进去时不能停在未生效的方案上。
		const syncCustomOption = (active: string): void => {
			const custom = Array.from(select.options).find((option) => option.value === PIE_PALETTE_CUSTOM);
			if (active === PIE_PALETTE_CUSTOM && !custom) {
				select.createEl("option", { value: PIE_PALETTE_CUSTOM, text: t("自定义（保留现有）") });
			} else if (active !== PIE_PALETTE_CUSTOM && custom) {
				custom.remove();
			}
			select.value = active;
		};
		select.addEventListener("change", () => {
			const choice = choosePiePalette(this.pie.leading ?? [], select.value);
			this.pie.leading = choice.leading;
			syncCustomOption(choice.active);
			if (choice.changed) this.touch();
		});
		parent.createDiv({
			cls: "pg-data-hint pg-pie-palette-hint",
			text: t("8 个色槽按扇区顺序使用，第 9 个扇区回到第 1 色；只写 config.themeVariables.pie1–pie8，其他 frontmatter 保留。方案颜色固定，不随皮肤变化。"),
		});
	}

	/**
	 * 标签是集合而不是单值：Pele 会在任务行开头连续读取多个标签。
	 * 这里用一个按钮打开行内复选面板，避免下拉把第二个标签挡住或覆盖掉。
	 */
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
				this.touch();
			});
		}
		const done = panel.createEl("button", { cls: "pg-tag-editor-done", text: t("完成"), attr: { type: "button" } });
		done.addEventListener("click", () => this.closeTagEditor?.());
		anchor.closest(".pg-data-row")?.after(panel);
		anchor.setAttribute("aria-expanded", "true");
		this.tagEditorButton = anchor;
		const onPointerDown = (event: PointerEvent): void => {
			const target = event.target;
			if (!(target instanceof Node)) return;
			if (panel.contains(target) || anchor.contains(target)) return;
			this.closeTagEditor?.();
		};
		document.addEventListener("pointerdown", onPointerDown, true);
		this.closeTagEditor = () => {
			document.removeEventListener("pointerdown", onPointerDown, true);
			panel.remove();
			anchor.setAttribute("aria-expanded", "false");
			this.tagEditorButton = null;
			this.closeTagEditor = null;
		};
	}

	/** 只做“明显会被 Pele 当成错误”的轻量提示；最终仍以预览为准。 */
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

	private currentSource(): string {
		return this.kind === "pie" ? serializePie(this.pie) : serializeGantt(this.gantt);
	}

	/** 导出当前表单草稿；未保存的修改也会体现在文件里。 */
	private openExportMenu(event: MouseEvent): void {
		const svg = this.previewEl.querySelector<SVGSVGElement>("svg.pele");
		showExportMenu(
			event,
			{
				app: this.opts.app,
				pele: this.opts.pele,
				source: this.currentSource(),
				name: this.opts.exportName ?? "diagram",
				folder: this.opts.exportFolder ?? t("Pele 导出"),
				svgEl: svg,
				scopeEl: this.modalEl,
			},
			{ scale: this.opts.exportScale ?? 3, background: this.opts.exportBackground ?? "skin" },
		);
	}

	private touch(writeBack = true): void {
		this.markDirty();
		this.renderPreview();
		if (writeBack) this.scheduleRealtimeFlush();
	}

	private scheduleRealtimeFlush(): void {
		// 草稿模式不写回：只在点「保存」时提交一次，保证笔记上的撤销是干净的一步。
		if (!this.opts.realtime) return;
		const revision = ++this.revision;
		this.clearSaveTimer();
		this.saveTimer = window.setTimeout(() => {
			this.saveTimer = null;
			void this.enqueueFlush(this.currentSource(), revision);
		}, 260);
	}

	private clearSaveTimer(): void {
		if (this.saveTimer === null) return;
		window.clearTimeout(this.saveTimer);
		this.saveTimer = null;
	}

	private markDirty(): void {
		if (this.dirty) return;
		this.dirty = true;
		updateEditorTitle(this, this.chip, true);
	}

	/** 预览失败时禁用保存：不能只靠提交时的渲染拦截。 */
	private setSaveEnabled(enabled: boolean): void {
		if (!this.saveBtn) return;
		this.saveBtn.disabled = !enabled;
		this.saveBtn.toggleClass("is-disabled", !enabled);
	}

	/** 串行写回：同一时间只有一个 onSave，先后顺序与编辑顺序一致。 */
	private enqueueFlush(source: string, revision: number): Promise<boolean> {
		const run = this.flushChain.then(() => this.flush(source, revision));
		this.flushChain = run.catch(() => false);
		return run;
	}

	private async flush(source: string, revision: number): Promise<boolean> {
		try {
			this.opts.pele.render(source, { idPrefix: "pg-data" });
		} catch (err) {
			new Notice(`这一版还渲染不了，先没写回：${friendly(err)}`);
			return false;
		}
		try {
			const outcome = await this.opts.onSave(source);
			if (!outcome.ok) {
				new Notice(saveFailureMessage(outcome) ?? t("写回失败，这次修改没有写入。"));
				return false;
			}
			// 写回期间又改了：保留脏标记，排队的下一次 flush 负责最新内容。
			if (this.revision === revision) {
				this.dirty = false;
				updateEditorTitle(this, this.chip, false);
			}
			return true;
		} catch (err) {
			new Notice(saveFailureMessage({ ok: false, reason: "failed", message: friendly(err) }) ?? friendly(err));
			return false;
		}
	}
	private renderPreview(): void {
		const source = this.currentSource();
		this.previewEl.empty();
		try {
			mountSvg(this.previewEl, this.opts.pele.render(source, { idPrefix: "pg-data" }).svg);
			this.status.set("ok", `语法有效 · ${source.split(String.fromCharCode(10)).length} 行`);
			this.setSaveEnabled(true);
		} catch (err) {
			const message = friendly(err);
			this.previewEl.createEl("p", { cls: "pg-preview-error", text: message });
			this.status.set("error", message);
			this.setSaveEnabled(false);
		}
		this.updatePieStats();
	}

	/** Esc 先关标签复选面板，再走表单原有的关闭确认。 */
	onEscapeKey(event: KeyboardEvent): void {
		if (event.defaultPrevented) return;
		if (this.pieDrag) {
			event.preventDefault();
			event.stopPropagation();
			this.pieDrag.finish(false);
			return;
		}
		if (this.closeTagEditor) {
			event.preventDefault();
			this.closeTagEditor();
			return;
		}
		this.close();
	}

	onClose(): void {
		clearEditorAppearance(this.modalEl);
		this.pieDrag?.finish(false);
		this.closeTagEditor?.();
		this.contentEl.empty();
		this.clearSaveTimer();
	}

	/** 右下角把手：饼图/甘特表单窗也允许拖拽改大小。 */
	private installResizer(): void {
		const handle = this.modalEl.createDiv({ cls: "pg-resizer", attr: { "aria-label": "拖动调整大小" } });
		handle.addEventListener("pointerdown", (evt) => {
			evt.preventDefault();
			evt.stopPropagation();
			const rect = this.modalEl.getBoundingClientRect();
			const onMove = (e: PointerEvent): void => {
				const w = Math.min(Math.max(620, rect.width + e.clientX - evt.clientX), window.innerWidth - 48);
				const h = Math.min(Math.max(420, rect.height + e.clientY - evt.clientY), window.innerHeight - 48);
				this.modalEl.setCssStyles({ width: `${Math.round(w)}px`, height: `${Math.round(h)}px` });
			};
			const onUp = (): void => {
				window.removeEventListener("pointermove", onMove);
				window.removeEventListener("pointerup", onUp);
				document.body.removeClass("pg-resizing");
			};
			document.body.addClass("pg-resizing");
			window.addEventListener("pointermove", onMove);
			window.addEventListener("pointerup", onUp);
		});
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

function formatPieNumber(value: number): string {
	if (!Number.isFinite(value)) return "0";
	const rounded = Number(value.toFixed(2));
	return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function friendly(err: unknown): string {
	const message = String((err as Error)?.message ?? err);
	return friendlyError(message).split(/\r?\n/)[0] ?? message;
}

/* 让 Setting 的 import 不被 tree-shaking 报未使用（Obsidian API 里常用） */
void Setting;