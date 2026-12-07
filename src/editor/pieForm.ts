import { t } from "../i18n";
import { parsePie, parsePieValue, pieRenderInfo, pieSliceIndexForRow, serializePie, type PieDoc, type PieRow } from "../dataModel";
import { PIE_PALETTE_CUSTOM, PIE_PALETTE_PRESETS, PIE_PALETTE_THEME, canEditPiePalette, choosePiePalette, piePaletteColors, piePaletteId, setPiePaletteColor } from "../piePalette";
import type { EditorRuntime } from "./runtime";
import type { StatusBar } from "./shell";
import { SnapshotHistory } from "./snapshotHistory";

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
	finish(commit: boolean): void;
}

interface PieFormActions {
	touch: (writeBack?: boolean) => void;
	scheduleWrite: () => void;
	renderPreview: () => void;
	setStatus: StatusBar["set"];
}

export class PieForm {
	private pie: PieDoc;
	private runtime!: EditorRuntime;
	private tableEl!: HTMLElement;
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
	constructor(source: string, private readonly actions: PieFormActions) {
		this.pie = parsePie(source);
	}

	build(body: HTMLElement, runtime: EditorRuntime): void {
		this.runtime = runtime;
		const head = body.createDiv({ cls: "pg-data-head" });
		this.headField(head, "标题", this.pie.title, (value) => {
			this.pie.title = value;
			this.actions.touch();
		});
		const wrap = head.createDiv({ cls: "pg-data-field" });
		const label = wrap.createEl("label", { cls: "pg-data-label", text: "显示数值" });
		const box = wrap.createEl("input", { type: "checkbox" });
		box.checked = this.pie.showData;
		box.addEventListener("change", () => {
			this.pie.showData = box.checked;
			this.actions.touch();
		});
		label.addEventListener("click", () => box.click());

		this.pieToolbar(body);
		this.tableEl = body.createDiv({ cls: "pg-data-table" });
		this.pieNoteEl = body.createDiv({ cls: "pg-pie-note", attr: { role: "status" } });
		this.renderTable();
		body.createDiv({ cls: "pg-data-actions" }).createEl("button", { text: t("添加一行") }).addEventListener("click", () => {
			this.beginPieEdit();
			this.pie.rows.push({ label: "", value: "0" });
			this.commitPieEdit();
			this.renderTable();
			this.actions.touch();
		});
		this.piePaletteField(body);
	}

	source(): string {
		return serializePie(this.pie);
	}

	reset(source: string): void {
		this.unmount();
		this.pie = parsePie(source);
		this.resetHistory();
	}

	unmount(): void {
		this.pieDrag?.finish(false);
	}

	consumeEscape(event: KeyboardEvent): boolean {
		if (!this.pieDrag) return false;
		event.preventDefault();
		event.stopPropagation();
		this.pieDrag.finish(false);
		return true;
	}

	private headField(parent: HTMLElement, label: string, value: string, onInput: (value: string) => void, placeholder = ""): void {
		const wrap = parent.createDiv({ cls: "pg-data-field" });
		wrap.createEl("label", { cls: "pg-data-label", text: label });
		const input = wrap.createEl("input", { cls: "pg-data-input", type: "text" });
		input.value = value;
		input.placeholder = placeholder;
		input.addEventListener("input", () => onInput(input.value));
	}

	private renderTable(): void {
		this.tableEl.empty();
		const header = this.tableEl.createDiv({ cls: "pg-data-row is-head is-pie" });
		for (const col of ["", "名称", "数值 / 滑块", "占比", "颜色", ""]) {
			header.createEl("span", { cls: "pg-data-col", text: col });
		}
		header.createEl("span", { cls: "pg-data-col is-actions", text: "" });

		this.pieRowViews = [];
		const sliderMax = this.pieSliderMax();
		this.pie.rows.forEach((row, index) => {
			const line = this.tableEl.createDiv({ cls: "pg-data-row is-pie" });
			const handle = line.createEl("button", {
				cls: "pg-pie-handle",
				attr: { type: "button", "aria-label": t("拖动排序"), title: t("拖动排序；聚焦后按 Alt+↑/↓ 移动") },
				text: "⋮⋮",
			});
			handle.addEventListener("pointerdown", (event) => this.startPieDrag(event, line));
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
				this.actions.touch();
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
				this.actions.touch();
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
				this.actions.touch(false);
			});
			slider.addEventListener("change", () => {
				if (this.commitPieEdit()) this.actions.scheduleWrite();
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
				this.actions.touch();
			});
			this.pieRowViews.push({ row, line, labelInput, valueInput, slider, share, swatch, badge, handle });
			line.dataset.rowIndex = String(index);
		});
	}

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

	resetHistory(): void {
		this.pieRowPool = new Map();
		this.pieRowIds = new WeakMap();
		this.pieRowSeq = 0;
		for (const row of this.pie.rows) this.ensurePieRowId(row);
		this.pieHistory = new SnapshotHistory(60);
		this.pieHistory.reset(this.pieSnapshot());
		this.pieBaseline = null;
		this.updatePieHistoryButtons();
	}

	private beginPieEdit(): void {
		if (this.pieBaseline !== null) return;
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
			this.actions.touch();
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
		this.actions.touch();
		this.pieRowViews[to]?.handle.focus();
	}

	private sortPieByValue(): void {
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
		this.actions.touch();
	}

	private startPieDrag(event: PointerEvent, line: HTMLElement): void {
		const runtime = this.runtime;
		if (event.button !== 0) return;
		const { doc, win } = runtime;
		event.preventDefault();
		event.stopPropagation();
		if (this.pieDrag) this.pieDrag.finish(false);
		// 先把上一笔输入收尾，拖动本身才是独立的一步。
		this.commitPieEdit();
		this.beginPieEdit();
		const originalRows = this.pie.rows.slice();
		line.addClass("is-dragging");
		const previousUserSelect = doc.body.style.userSelect;
		doc.body.style.userSelect = "none";

		const onMove = (move: PointerEvent): void => {
			const target = doc.elementFromPoint(move.clientX, move.clientY)?.closest<HTMLElement>(".pg-data-row.is-pie");
			if (!target || target === line || !this.tableEl.contains(target)) return;
			const rect = target.getBoundingClientRect();
			const before = move.clientY < rect.top + rect.height / 2;
			target.parentElement?.insertBefore(line, before ? target : target.nextSibling);
		};
		const cleanup = runtime.onDispose(() => {
			win.removeEventListener("pointermove", onMove, true);
			win.removeEventListener("pointerup", onUp, true);
			win.removeEventListener("pointercancel", onCancel, true);
			win.removeEventListener("blur", onCancel);
			doc.body.style.userSelect = previousUserSelect;
			line.removeClass("is-dragging");
			this.pieDrag = null;
		});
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
				this.actions.touch();
			} else {
				this.pie.rows = originalRows;
				this.pieBaseline = null;
				this.renderTable();
				this.actions.renderPreview();
				this.actions.setStatus("ok", t("已取消拖动，顺序已恢复。"));
			}
			this.updatePieHistoryButtons();
		};
		const onUp = (): void => finish(true);
		const onCancel = (): void => finish(false);
		win.addEventListener("pointermove", onMove, true);
		win.addEventListener("pointerup", onUp, true);
		win.addEventListener("pointercancel", onCancel, true);
		win.addEventListener("blur", onCancel);
		this.pieDrag = { finish };
	}

	updateStats(preview: HTMLElement): void {
		const info = pieRenderInfo(this.pie.rows);
		const paths = Array.from(preview.querySelectorAll<SVGPathElement>("path.pele-slice"));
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
		for (const option of options) select.createEl("option", { attr: { value: option.id }, text: option.name });
		select.value = current;
		const customize = field.createEl("button", { cls: "pg-pie-palette-customize", attr: { type: "button" }, text: t("自定义颜色") });
		const editable = canEditPiePalette(this.pie.leading ?? []);
		customize.disabled = !editable;
		const paletteControls = parent.createDiv({ cls: "pg-pie-palette-controls" });
		const defaultPreset = PIE_PALETTE_PRESETS[0];
		const initialPreset = PIE_PALETTE_PRESETS.find((preset) => preset.id === current) ?? defaultPreset;
		const renderColorControls = (): void => {
			paletteControls.replaceChildren();
			const colors = piePaletteColors(this.pie.leading ?? []);
			const preset = PIE_PALETTE_PRESETS.find((item) => item.id === select.value) ?? initialPreset;
			for (let index = 0; index < 8; index += 1) {
				const slot = index + 1;
				const value = colors[index] ?? preset.colors[index];
				const control = paletteControls.createDiv({ cls: "pg-pie-color-slot" });
				const label = control.createEl("label", { text: `pie${slot}` });
				const picker = control.createEl("input", { type: "color", attr: { "aria-label": t("色槽") + ` ${slot}` } });
				const text = control.createEl("input", { cls: "pg-pie-color-hex", type: "text", attr: { "aria-label": t("色值") + ` ${slot}`, maxlength: "7", spellcheck: "false" } });
				picker.value = /^#[\da-f]{6}$/i.test(value) ? value : "#000000";
				text.value = value;
				picker.disabled = !editable || select.value === PIE_PALETTE_THEME;
				text.disabled = picker.disabled;
				label.addEventListener("click", () => picker.click());
				picker.addEventListener("input", () => {
					text.value = picker.value;
					this.updatePiePaletteSlot(slot, picker.value, false, syncCustomOption);
				});
				picker.addEventListener("change", () => this.updatePiePaletteSlot(slot, picker.value, true, syncCustomOption));
				text.addEventListener("input", () => {
					if (!/^#[\da-f]{6}$/i.test(text.value)) return;
					picker.value = text.value;
					this.updatePiePaletteSlot(slot, text.value, false, syncCustomOption);
				});
				text.addEventListener("change", () => {
					if (/^#[\da-f]{6}$/i.test(text.value)) this.updatePiePaletteSlot(slot, text.value, true, syncCustomOption);
					else text.value = picker.value;
				});
			}
		};
		// 下拉必须回显草稿实际状态：内联配置写不进去时不能停在未生效的方案上。
		const syncCustomOption = (active: string): void => {
			const custom = Array.from(select.options).find((option) => option.value === PIE_PALETTE_CUSTOM);
			if (active === PIE_PALETTE_CUSTOM && !custom) {
				select.createEl("option", { attr: { value: PIE_PALETTE_CUSTOM }, text: t("自定义（保留现有）") });
			} else if (active !== PIE_PALETTE_CUSTOM && custom) {
				custom.remove();
			}
			select.value = active;
		};
		select.addEventListener("change", () => {
			if (select.value === PIE_PALETTE_CUSTOM) {
				select.value = piePaletteId(this.pie.leading ?? []);
				return;
			}
			const choice = choosePiePalette(this.pie.leading ?? [], select.value);
			this.pie.leading = choice.leading;
			syncCustomOption(choice.active);
			renderColorControls();
			if (choice.changed) this.actions.touch();
		});
		customize.addEventListener("click", () => {
			const colors = piePaletteColors(this.pie.leading ?? []);
			const preset = PIE_PALETTE_PRESETS.find((item) => item.id === select.value) ?? initialPreset;
			let leading = [...(this.pie.leading ?? [])];
			for (let index = 0; index < 8; index += 1) leading = setPiePaletteColor(leading, index + 1, colors[index] ?? preset.colors[index]);
			this.pie.leading = leading;
			syncCustomOption(PIE_PALETTE_CUSTOM);
			renderColorControls();
			this.actions.touch();
		});
		renderColorControls();
		parent.createDiv({
			cls: "pg-data-hint pg-pie-palette-hint",
			text: t("8 个色槽按扇区顺序使用，第 9 个扇区回到第 1 色；只写 config.themeVariables.pie1–pie8，其他 frontmatter 保留。方案颜色固定，不随皮肤变化。"),
		});
	}

	private updatePiePaletteSlot(slot: number, color: string, writeBack: boolean, syncCustomOption: (active: string) => void): void {
		const leading = setPiePaletteColor(this.pie.leading ?? [], slot, color);
		const current = this.pie.leading ?? [];
		if (leading.length === current.length && leading.every((line, index) => line === current[index])) {
			if (writeBack) this.actions.touch();
			return;
		}
		this.pie.leading = leading;
		syncCustomOption(PIE_PALETTE_CUSTOM);
		this.actions.touch(writeBack);
	}

	private deleteButton(line: HTMLElement, onDelete: () => void): void {
		const btn = line.createEl("button", { cls: "pg-data-del", text: "×" });
		btn.addEventListener("click", onDelete);
	}
}

function formatPieNumber(value: number): string {
	if (!Number.isFinite(value)) return "0";
	const rounded = Number(value.toFixed(2));
	return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}
