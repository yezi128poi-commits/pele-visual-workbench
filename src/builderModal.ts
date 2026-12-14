import { mountSvg } from "./mountSvg";
import { App, Modal, Notice, setIcon, TextComponent } from "obsidian";
import {
	createFooter,
	createPreviewPanel,
	createStatusBar,
	updateEditorTitle,
	withSaving,
	type StatusBar,
} from "./editor/shell";
import { friendlyError } from "./validate";
import { editableRows, fieldOptions, FormSpec, FormValues, Row, rowsValue, specForKind } from "./formSpec";
import { t } from "./i18n";
import { saveFailureMessage, type SaveOutcome } from "./editSession";
import { consumeEditorEscape } from "./editor/escape";
import { EditorRuntime } from "./editor/runtime";
import type { ExportBackground } from "./exportTypes";
import { showToast } from "./toast";
import type { FormCanvasController, FormCanvasHost } from "./editor/formCanvas";
import { SnapshotHistory } from "./editor/snapshotHistory";

export interface PeleLike {
	render(source: string, options?: Record<string, unknown>): { svg: string };
}

export interface BuilderOptions {
	app: App;
	spec: FormSpec;
	source: string;
	pele: PeleLike;
	/** 写回冲突/失败时窗口保持打开，草稿仍在表单里。 */
	onSave(source: string): Promise<SaveOutcome> | SaveOutcome;
	/** 导出目录与文件名主干；缺省时用当前笔记名与默认目录。 */
	exportFolder?: string;
	exportName?: string;
	exportScale?: 1 | 2 | 3 | 4;
	exportBackground?: ExportBackground;
	/** 上次拖拽记住的比例（相对视口），和流程图窗口共用。 */
	sizeRatio?: { width?: number; height?: number };
	onResize?(width: number, height: number): void;
}

const NEWLINE = String.fromCharCode(10);

/**
 * 通用表单生成器：按 FormSpec 画出字段，右侧实时用 Pele 预览，
 * 保存时只写出 Mermaid 文本（不含围栏），由调用方负责写回。
 */
export class BuilderModal extends Modal {
	private readonly spec: FormSpec;
	private values: FormValues;
	private previewEl!: HTMLElement;
	private status!: StatusBar;
	private dirty = false;
	private saveBtn: HTMLButtonElement | null = null;
	private runtime: EditorRuntime | null = null;
	private readonly fieldWraps = new Map<string, HTMLElement>();
	private readonly rowBodies = new Map<string, { body: HTMLElement; field: Extract<FormSpec["fields"][number], { type: "rows" }> }>();
	private readonly rowsKey: string;
	private history: SnapshotHistory | null = null;
	private baseline = "";
	private canvas: FormCanvasController | null = null;
	private undoBtn: HTMLButtonElement | null = null;
	private redoBtn: HTMLButtonElement | null = null;
	private keysInstalled = false;
	private bodyEl: HTMLElement | null = null;
	private formDrawerEl: HTMLElement | null = null;
	private drawerBtn: HTMLButtonElement | null = null;
	private formCollapsed = true;

	constructor(private readonly opts: BuilderOptions) {
		super(opts.app);
		this.spec = opts.spec;
		this.rowsKey = opts.spec.fields.find((field) => field.type === "rows")?.key ?? "rows";
		this.values = { ...defaultsFor(opts.spec), ...(opts.spec.parse?.(opts.source) ?? {}) };
		this.history = opts.spec.canvas ? new SnapshotHistory(60) : null;
	}

	close(): void {
		if (this.runtime) this.runtime.requestClose();
		else super.close();
	}

	onOpen(): void {
		this.modalEl.addClass("pg-modal", "pg-builder");
		this.modalEl.toggleClass("pg-xychart", this.spec.kind === "xychart");
		const runtime = new EditorRuntime({
			app: this.opts.app,
			modalEl: this.modalEl,
			closeNative: () => super.close(),
			isDirty: () => this.dirty,
			save: () => this.save(),
			skin: { decorateOnOpen: true, clearOnClose: true },
		});
		this.runtime = runtime;
		this.applySize(runtime.win);
		this.installResizer(runtime);
		this.dirty = false;
		// 抽屉状态只属于当前编辑会话：每次打开都先收起字段，优先展示画布和预览。
		this.formCollapsed = true;
		updateEditorTitle(this, this.spec.title, false);
		this.contentEl.empty();
		this.fieldWraps.clear();
		this.rowBodies.clear();
		this.canvas?.destroy();
		this.canvas = null;
		this.buildContents();
		this.baseline = this.snapshot();
		this.history?.reset(this.baseline);
		this.updateHistoryButtons();
		this.installKeys();
	}

	/** 重建弹窗内容；历史/画布由本方法重新挂载。 */
	private buildContents(): void {
		this.contentEl.empty();
		this.fieldWraps.clear();
		this.rowBodies.clear();
		if (this.spec.description) this.contentEl.createEl("p", { cls: "pg-hint pg-lead", text: this.spec.description });
		this.status = createStatusBar(this.contentEl);

		const body = this.contentEl.createDiv({ cls: "pg-builder-body" });
		this.bodyEl = body;
		const hasDrawer = Boolean(this.spec.canvas?.formDrawer);
		body.toggleClass("has-canvas", Boolean(this.spec.canvas));
		body.toggleClass("has-form-drawer", hasDrawer);
		if (this.spec.canvas) {
			const canvasWrap = body.createDiv({ cls: "pg-builder-canvas" });
			const head = canvasWrap.createDiv({ cls: "pg-builder-canvas-head" });
			head.createSpan({ cls: "pg-label", text: this.spec.canvas.label });
			const actions = head.createDiv({ cls: "pg-builder-canvas-actions" });
			this.undoBtn = actions.createEl("button", { cls: "clickable-icon pg-icon", attr: { "aria-label": t("撤销"), title: t("撤销") } });
			setIcon(this.undoBtn, "undo-2");
			this.undoBtn.addEventListener("click", () => this.undo());
			this.redoBtn = actions.createEl("button", { cls: "clickable-icon pg-icon", attr: { "aria-label": t("重做"), title: t("重做") } });
			setIcon(this.redoBtn, "redo-2");
			this.redoBtn.addEventListener("click", () => this.redo());
			if (hasDrawer) {
				this.drawerBtn = actions.createEl("button", { cls: "pg-mini pg-builder-drawer-toggle", attr: { "aria-expanded": "false" } });
				this.drawerBtn.addEventListener("click", () => this.toggleFormDrawer());
			}
			this.canvas = this.spec.canvas.mount(canvasWrap, this.canvasHost());
		} else {
			this.undoBtn = null;
			this.redoBtn = null;
			this.drawerBtn = null;
		}
		const formHost = hasDrawer ? body.createDiv({ cls: "pg-builder-form-drawer" }) : body;
		if (hasDrawer) {
			formHost.id = `pg-builder-fields-${this.spec.id}`;
			this.formDrawerEl = formHost;
			const drawerHead = formHost.createDiv({ cls: "pg-builder-drawer-head" });
			drawerHead.createSpan({ cls: "pg-label", text: t("字段与点位") });
			this.drawerBtn?.setAttribute("aria-controls", formHost.id);
		}
		const form = formHost.createDiv({ cls: "pg-builder-form" });
		const aside = body.createDiv({ cls: "pg-builder-preview" });
		this.previewEl = createPreviewPanel(aside).body;

		for (const field of this.spec.fields) {
			if (field.type === "rows") {
				const wrap = this.renderRows(form, field.key);
				if (wrap) {
					this.fieldWraps.set(field.key, wrap);
					wrap.hidden = field.visible ? !field.visible(this.values) : false;
				}
				continue;
			}
			const wrap = form.createDiv({ cls: "pg-field" });
			this.fieldWraps.set(field.key, wrap);
			wrap.createEl("label", { cls: "pg-label", text: field.label });
			const current = this.values[field.key];
			if (field.type === "select") {
				const select = wrap.createEl("select", { cls: "pg-input" });
				let wanted = typeof current === "string" && current ? current : field.default ?? "";
				const paintOptions = (): void => {
					const options = fieldOptions(field, this.values);
					select.empty();
					for (const option of options) select.createEl("option", { value: option.value, text: option.label });
					if (!options.some((option) => option.value === wanted)) wanted = field.default ?? options[0]?.value ?? "";
					select.value = wanted;
					this.values[field.key] = select.value;
				};
				paintOptions();
				select.disabled = field.disabled?.(this.values) ?? false;
				select.addEventListener("change", () => {
					wanted = select.value;
					this.values[field.key] = select.value;
					paintOptions();
					this.syncFieldVisibility();
					this.schedulePreview();
					this.recordHistory();
					this.canvas?.refresh();
				});
			} else {
				const input = wrap.createEl("input", { cls: "pg-input" });
				if (field.type === "number") {
					input.type = "number";
					input.step = String(field.step ?? 1);
					if (field.min !== undefined) input.min = String(field.min);
					if (field.max !== undefined) input.max = String(field.max);
				} else if (field.type === "date") input.type = "date";
				else input.type = "text";
				input.value = typeof current === "string" ? current : "";
				input.placeholder = "placeholder" in field ? (field.placeholder ?? "") : "";
				input.disabled = field.disabled?.(this.values) ?? false;
				input.addEventListener("input", () => {
					this.values[field.key] = input.value;
					this.schedulePreview();
					this.canvas?.refresh();
				});
				input.addEventListener("change", () => this.recordHistory());
			}
			wrap.hidden = field.visible ? !field.visible(this.values) : false;
			if (field.help) wrap.createEl("p", { cls: "pg-hint", text: field.help });
		}
		this.syncFieldVisibility();

		const foot = createFooter(this.contentEl, [
			{ label: t("还原"), onClick: () => this.revertAll() },
			{ label: t("关闭"), onClick: () => this.close() },
			{
				label: t("导出"),
				cls: "pg-export",
				onClick: (event) => this.openExportMenu(event),
			},
			{
				label: t("保存"),
				primary: true,
				onClick: () => {
					const runtime = this.runtime;
					void this.save().then((ok) => {
						if (ok) runtime?.closeAfterSave();
					});
				},
			},
		]);
		foot.querySelector<HTMLButtonElement>("button.pg-export")?.setAttribute("title", t("导出当前预览，包含尚未保存的修改"));
		this.saveBtn = foot.querySelector<HTMLButtonElement>("button.mod-cta");

		this.syncDrawerState();
		this.renderPreviewNow();
	}

	onClose(): void {
		this.runtime?.dispose();
		this.runtime = null;
		this.canvas?.destroy();
		this.canvas = null;
		this.bodyEl = null;
		this.formDrawerEl = null;
		this.drawerBtn = null;
		this.contentEl.empty();
	}

	/** 字段抽屉只改布局：值、脏状态、焦点和历史都不动。 */
	private toggleFormDrawer(): void {
		if (!this.spec.canvas?.formDrawer) return;
		const willOpen = this.formCollapsed;
		if (!willOpen && this.formDrawerEl?.contains(this.modalEl.ownerDocument.activeElement)) {
			this.drawerBtn?.focus({ preventScroll: true });
		}
		this.formCollapsed = !this.formCollapsed;
		this.syncDrawerState();
	}

	private syncDrawerState(): void {
		if (!this.spec.canvas?.formDrawer) return;
		const open = !this.formCollapsed;
		this.bodyEl?.toggleClass("is-form-open", open);
		if (this.formDrawerEl) this.formDrawerEl.hidden = !open;
		if (!this.drawerBtn) return;
		const label = open ? t("收起字段编辑面板") : t("展开字段编辑面板");
		this.drawerBtn.setAttribute("aria-expanded", String(open));
		this.drawerBtn.setAttribute("aria-label", label);
		this.drawerBtn.title = label;
		this.drawerBtn.setText(open ? t("收起字段") : t("编辑字段"));
	}

	onEscapeKey(event: KeyboardEvent): void {
		const consumed = consumeEditorEscape(event, [(key) => {
			if (!this.canvas?.cancel()) return false;
			key.preventDefault();
			return true;
		}]);
		if (!consumed) this.close();
	}

	/* ------------------------------ rows ------------------------------ */

	private renderRows(parent: HTMLElement, key: string): HTMLElement | null {
		const field = this.spec.fields.find((f) => f.key === key);
		if (!field || field.type !== "rows") return null;
		const wrap = parent.createDiv({ cls: "pg-field pg-rows" });
		const head = wrap.createDiv({ cls: "pg-rows-head" });
		head.createEl("span", { cls: "pg-label", text: field.label });
		if (field.help) wrap.createEl("p", { cls: "pg-hint", text: field.help });
		const table = wrap.createDiv({ cls: "pg-rows-table" });
		const headRow = table.createDiv({ cls: "pg-data-row is-head" });
		headRow.toggleClass("has-reorder", Boolean(field.reorder));
		for (const column of field.columns) {
			const cell = headRow.createDiv({ cls: "pg-data-cell" });
			cell.setText(column.label);
			if (column.width) cell.style.maxWidth = column.width;
		}
		headRow.createDiv({ cls: "pg-data-cell pg-data-spacer" });
		if (field.reorder) headRow.createDiv({ cls: "pg-data-cell pg-data-spacer" });
		const body = table.createDiv({ cls: "pg-rows-body" });
		const rows = editableRows(this.values, key);
		// 已有空图必须保持零行；示例数据只能由新建模板显式提供。
		if (rows.length === 0 && field.default && !this.spec.allowEmptyRows) {
			rows.push(...field.default.map((row) => ({ ...row })));
		}
		this.values[key] = rows;
		this.paintRows(body, key, field);
		const add = wrap.createEl("button", { cls: "pg-mini", text: field.addLabel ?? "添加一行" });
		add.addEventListener("click", () => {
			const list = editableRows(this.values, key);
			list.push({ ...(field.emptyRow ?? {}) });
			this.values[key] = list;
			this.paintRows(body, key, field);
			this.schedulePreview();
			this.recordHistory();
			this.canvas?.refresh();
		});
		return wrap;
	}

	private paintRows(body: HTMLElement, key: string, field: Extract<FormSpec["fields"][number], { type: "rows" }>): void {
		body.empty();
		this.rowBodies.set(key, { body, field });
		const rows = editableRows(this.values, key);
		rows.forEach((row, index) => {
			const rowEl = body.createDiv({ cls: "pg-data-row" });
			rowEl.dataset.rowIndex = String(index);
			rowEl.toggleClass("has-reorder", Boolean(field.reorder));
			const paintIssue = (): void => {
				const issue = this.spec.rowIssue?.(row) ?? null;
				rowEl.toggleClass("is-warn", issue !== null);
				rowEl.title = issue ?? "";
			};
			for (const column of field.columns) {
				const cell = rowEl.createDiv({ cls: "pg-data-cell" });
				if (column.type === "select") {
					const select = cell.createEl("select", { cls: "pg-input" });
					select.dataset.col = column.key;
					if (this.spec.kind === "xychart") select.setAttribute("aria-label", column.label);
					for (const option of column.options ?? []) select.createEl("option", { value: option.value, text: option.label });
					select.value = row[column.key] || column.options?.[0]?.value || "";
					select.addEventListener("change", () => {
						const list = editableRows(this.values, key);
						if (list[index]) list[index][column.key] = select.value;
						this.values[key] = list;
						paintIssue();
						this.schedulePreview();
						this.recordHistory();
						this.canvas?.refresh();
					});
				} else {
					const input = cell.createEl("input", { cls: "pg-input" });
					input.dataset.col = column.key;
					if (this.spec.kind === "xychart") input.setAttribute("aria-label", column.label);
					input.type = column.type === "number" ? "number" : column.type === "date" ? "date" : "text";
					input.placeholder = column.placeholder ?? "";
					input.value = row[column.key] ?? "";
					input.addEventListener("input", () => {
						const list = editableRows(this.values, key);
						if (list[index]) list[index][column.key] = input.value;
						this.values[key] = list;
						paintIssue();
						this.schedulePreview();
						this.canvas?.refresh();
					});
					input.addEventListener("change", () => this.recordHistory());
				}
			}
			if (field.reorder) {
				const move = rowEl.createDiv({ cls: "pg-data-cell pg-data-move" });
				const up = move.createEl("button", { cls: "pg-mini", attr: { "aria-label": "上移" } });
				setIcon(up, "chevron-up");
				up.disabled = index === 0;
				up.addEventListener("click", () => {
					const list = editableRows(this.values, key);
					if (index === 0) return;
					const [item] = list.splice(index, 1);
					list.splice(index - 1, 0, item);
					this.values[key] = list;
					this.paintRows(body, key, field);
					this.schedulePreview();
					this.recordHistory();
					this.canvas?.refresh();
				});
				const down = move.createEl("button", { cls: "pg-mini", attr: { "aria-label": "下移" } });
				setIcon(down, "chevron-down");
				down.disabled = index === rows.length - 1;
				down.addEventListener("click", () => {
					const list = editableRows(this.values, key);
					if (index === list.length - 1) return;
					const [item] = list.splice(index, 1);
					list.splice(index + 1, 0, item);
					this.values[key] = list;
					this.paintRows(body, key, field);
					this.schedulePreview();
					this.recordHistory();
					this.canvas?.refresh();
				});
			}
			const del = rowEl.createDiv({ cls: "pg-data-cell pg-data-del" });
			const btn = del.createEl("button", { cls: "pg-mini" });
			setIcon(btn, "x");
			btn.addEventListener("click", () => {
				const list = editableRows(this.values, key);
				list.splice(index, 1);
				this.values[key] = list;
				this.paintRows(body, key, field);
				this.schedulePreview();
				this.recordHistory();
				this.canvas?.refresh();
			});
			paintIssue();
		});
	}

	private syncFieldVisibility(): void {
		for (const field of this.spec.fields) {
			const wrap = this.fieldWraps.get(field.key);
			if (!wrap) continue;
			wrap.hidden = field.visible ? !field.visible(this.values) : false;
		}
	}

	/* ---------------------------- preview ---------------------------- */

	private schedulePreview(): void {
		this.markDirty();
		this.runtime?.schedulePreview(200, () => this.renderPreviewNow());
	}

	private renderPreviewNow(): void {
		const source = this.spec.generate(this.values);
		this.previewEl.empty();
		try {
			const result = this.opts.pele.render(source, { idPrefix: "pg-builder" });
			mountSvg(this.previewEl, result.svg);
			const warning = this.spec.validate?.(this.values) ?? null;
			if (warning) this.status.set("warn", warning);
			else this.status.set("ok", `语法有效 · ${source.split(String.fromCharCode(10)).length} 行`);
			this.setSaveEnabled(true);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			const first = friendlyError(message).split(NEWLINE)[0];
			this.previewEl.createEl("p", { cls: "pg-preview-error", text: first });
			this.status.set("error", first);
			this.setSaveEnabled(false);
		}
	}

	/** 预览失败时禁用保存：不能只依赖提交时的渲染拦截。 */
	private setSaveEnabled(enabled: boolean): void {
		if (!this.saveBtn) return;
		this.saveBtn.disabled = !enabled;
		this.saveBtn.toggleClass("is-disabled", !enabled);
	}

	private revertAll(): void {
		this.values = { ...defaultsFor(this.spec), ...(this.spec.parse?.(this.opts.source) ?? {}) };
		this.rebuild();
		this.baseline = this.snapshot();
		this.history?.reset(this.baseline);
		this.dirty = false;
		updateEditorTitle(this, this.spec.title, false);
		this.updateHistoryButtons();
	}

	private async save(): Promise<boolean> {
		if (!this.dirty) return true;
		const source = this.spec.generate(this.values);
		try {
			this.opts.pele.render(source, { idPrefix: "pg-builder" });
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			new Notice(`这一版还渲染不了，先没写回：${friendlyError(message).split(NEWLINE)[0]}`);
			return false;
		}
		const outcome = await withSaving(this.saveBtn, () => this.opts.onSave(source));
		// 写回被拒绝时不要关窗：用户的修改还在表单里，可以改完再试。
		if (!outcome.ok) {
			new Notice(saveFailureMessage(outcome) ?? t("写回失败，这次修改没有写入。"));
			return false;
		}
		this.dirty = false;
		this.baseline = this.snapshot();
		updateEditorTitle(this, this.spec.title, false);
		showToast(t("已保存到笔记"));
		return true;
	}

	/** 导出当前草稿的实时 SVG；未保存的修改也会体现在文件里。 */
	private openExportMenu(event: MouseEvent): void {
		this.runtime?.openExportMenu(
			event,
			() => ({
				pele: this.opts.pele,
				source: this.spec.generate(this.values),
				name: this.opts.exportName ?? "diagram",
				folder: this.opts.exportFolder ?? t("Pele 导出"),
				svgEl: this.previewEl.querySelector<SVGSVGElement>("svg.pele"),
			}),
			{ scale: this.opts.exportScale ?? 3, background: this.opts.exportBackground ?? "skin" },
		);
	}

	private snapshot(): string {
		return JSON.stringify(this.values);
	}

	private markDirty(): void {
		const dirty = this.snapshot() !== this.baseline;
		if (dirty === this.dirty) return;
		this.dirty = dirty;
		updateEditorTitle(this, this.spec.title, dirty);
	}

	private recordHistory(): void {
		if (!this.history) return;
		this.history.push(this.snapshot());
		this.updateHistoryButtons();
	}

	private updateHistoryButtons(): void {
		if (this.undoBtn) this.undoBtn.disabled = !this.history?.canUndo;
		if (this.redoBtn) this.redoBtn.disabled = !this.history?.canRedo;
	}

	private undo(): void {
		// 活动拖动优先：点击撤销只取消拖动，不把更早的一步撤掉。
		if (this.canvas?.cancel()) return;
		const snapshot = this.history?.undo() ?? null;
		if (snapshot === null) return;
		this.applySnapshot(snapshot);
	}

	private redo(): void {
		if (this.canvas?.cancel()) return;
		const snapshot = this.history?.redo() ?? null;
		if (snapshot === null) return;
		this.applySnapshot(snapshot);
	}

	private applySnapshot(snapshot: string): void {
		this.values = JSON.parse(snapshot) as FormValues;
		this.rebuild();
		// Undo/redo rebuilds the DOM; put focus back on the canvas so arrow-key
		// nudging keeps working after a button click.
		this.canvas?.refresh(0);
		this.markDirty();
	}

	/** 重建整块内容但保留滚动位置；历史栈本身不动。 */
	private rebuild(): void {
		const scrollTop = this.contentEl.querySelector<HTMLElement>(".pg-builder-form")?.scrollTop ?? 0;
		this.canvas?.destroy();
		this.canvas = null;
		this.contentEl.empty();
		this.fieldWraps.clear();
		this.rowBodies.clear();
		this.buildContents();
		const form = this.contentEl.querySelector<HTMLElement>(".pg-builder-form");
		if (form) form.scrollTop = scrollTop;
		this.updateHistoryButtons();
	}

	private repaintRows(): void {
		const entry = this.rowBodies.get(this.rowsKey);
		if (entry) this.paintRows(entry.body, this.rowsKey, entry.field);
	}

	/** 画布改动后把值回填到表格输入框，不重建 DOM、不抢焦点。 */
	private syncRowInputs(key: string): void {
		const entry = this.rowBodies.get(key);
		if (!entry) return;
		const rows = editableRows(this.values, key);
		const rowEls = Array.from(entry.body.querySelectorAll<HTMLElement>(".pg-data-row"));
		rows.forEach((row, index) => {
			const rowEl = rowEls[index];
			if (!rowEl) return;
			for (const column of entry.field.columns) {
				const fieldEl = rowEl.querySelector<HTMLElement>(`[data-col="${column.key}"]`);
				if (fieldEl instanceof HTMLInputElement) {
					if (document.activeElement !== fieldEl) fieldEl.value = row[column.key] ?? "";
				} else if (fieldEl instanceof HTMLSelectElement) {
					if (document.activeElement !== fieldEl) fieldEl.value = row[column.key] || column.options?.[0]?.value || "";
				}
			}
			const issue = this.spec.rowIssue?.(row) ?? null;
			rowEl.toggleClass("is-warn", issue !== null);
			rowEl.title = issue ?? "";
		});
	}

	private canvasHost(): FormCanvasHost {
		const self = this;
		return {
			get values() {
				return self.values;
			},
			rows: (key) => editableRows(self.values, key),
			addRow: (initial = {}) => {
				const field = self.spec.fields.find((f) => f.key === self.rowsKey && f.type === "rows");
				const list = editableRows(self.values, self.rowsKey);
				const row = { ...((field?.type === "rows" ? field.emptyRow ?? {} : {}) as Row) };
				for (const [key, value] of Object.entries(initial)) if (value !== undefined) row[key] = value;
				list.push(row);
				self.values[self.rowsKey] = list;
				self.repaintRows();
				self.schedulePreview();
				self.recordHistory();
				self.canvas?.refresh(list.length - 1);
				return list.length - 1;
			},
			markChanged: (options: { history?: boolean; rebuildRows?: boolean; refreshCanvas?: boolean; focusIndex?: number } = {}) => {
				self.schedulePreview();
				if (options.rebuildRows) self.repaintRows();
				else self.syncRowInputs(self.rowsKey);
				if (options.refreshCanvas) self.canvas?.refresh(options.focusIndex);
				if (options.history) self.recordHistory();
			},
			notify: (message) => new Notice(message),
		};
	}

	private installKeys(): void {
		if (this.keysInstalled || !this.history) return;
		this.keysInstalled = true;
		// 返回 true 让事件继续，输入框内保留原生文本撤销。
		const historyOnly = (fn: () => void) => (): boolean => {
			if (this.isTyping()) return true;
			fn();
			return false;
		};
		this.scope.register(["Mod"], "z", historyOnly(() => this.undo()));
		this.scope.register(["Mod", "Shift"], "z", historyOnly(() => this.redo()));
		this.scope.register(["Mod"], "y", historyOnly(() => this.redo()));
	}

	private isTyping(): boolean {
		const el = this.modalEl.ownerDocument.activeElement;
		return el?.localName === "input" || el?.localName === "textarea" || (el as HTMLElement | null)?.isContentEditable === true;
	}

	/** 按上次记住的比例还原尺寸，没有就用默认值。 */
	private applySize(win: Window): void {
		const ratio = this.opts.sizeRatio;
		const width = ratio?.width && ratio.width > 0.25 && ratio.width <= 1 ? `${Math.round(win.innerWidth * ratio.width)}px` : "min(1120px, 94vw)";
		const height = ratio?.height && ratio.height > 0.25 && ratio.height <= 1 ? `${Math.round(win.innerHeight * ratio.height)}px` : "min(760px, 88vh)";
		this.modalEl.setCssStyles({ width, height });
	}

	/** 右下角把手：拖动改大小，松手把比例交回 settings 保存。 */
	private installResizer(runtime: EditorRuntime): void {
		const { doc, win } = runtime;
		const handle = this.modalEl.createDiv({ cls: "pg-resizer", attr: { "aria-label": t("拖动调整大小") } });
		runtime.onDispose(() => handle.remove());
		let releaseResize: (() => void) | undefined;
		handle.addEventListener("pointerdown", (evt) => {
			evt.preventDefault();
			evt.stopPropagation();
			releaseResize?.();
			const rect = this.modalEl.getBoundingClientRect();
			const onMove = (e: PointerEvent): void => {
				const w = Math.min(Math.max(620, rect.width + e.clientX - evt.clientX), win.innerWidth - 48);
				const h = Math.min(Math.max(420, rect.height + e.clientY - evt.clientY), win.innerHeight - 48);
				this.modalEl.setCssStyles({ width: `${Math.round(w)}px`, height: `${Math.round(h)}px` });
			};
			const onUp = (): void => {
				releaseResize?.();
				const next = this.modalEl.getBoundingClientRect();
				this.opts.onResize?.(next.width / win.innerWidth, next.height / win.innerHeight);
			};
			const onCancel = (): void => releaseResize?.();
			releaseResize = runtime.onDispose(() => {
				win.removeEventListener("pointermove", onMove);
				win.removeEventListener("pointerup", onUp);
				win.removeEventListener("pointercancel", onCancel);
				doc.body.removeClass("pg-resizing");
				releaseResize = undefined;
			});
			doc.body.addClass("pg-resizing");
			win.addEventListener("pointermove", onMove);
			win.addEventListener("pointerup", onUp);
			win.addEventListener("pointercancel", onCancel);
		});
	}
}

function defaultsFor(spec: FormSpec): FormValues {
	const values: FormValues = {};
	for (const field of spec.fields) {
		if (field.type === "rows") values[field.key] = field.default ? field.default.map((row) => ({ ...row })) : [];
		else if (field.type === "number") values[field.key] = String(field.default ?? "");
		else values[field.key] = field.default ?? "";
	}
	return values;
}

/** 给 main.ts 用：能不能用表单编辑器打开这个代码块。 */
export function builderForKind(kind: string): FormSpec | null {
	return specForKind(kind);
}

/** 行数据便捷构造（测试用）。 */
export function makeRow(values: Partial<Row>): Row {
	return { ...values } as Row;
}

/** 文本框辅助（避免 Modal 里重复创建）。 */
export function textComponent(parent: HTMLElement, value: string, onChange: (value: string) => void): TextComponent {
	const input = new TextComponent(parent).setValue(value).onChange(onChange);
	input.inputEl.addClass("pg-input");
	return input;
}
