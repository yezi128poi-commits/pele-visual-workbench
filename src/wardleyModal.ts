import { mountSvg } from "./mountSvg";
import { App, Modal, Notice, setIcon } from "obsidian";
import {
	createFooter,
	createPreviewPanel,
	createStatusBar,
	updateEditorTitle,
	withSaving,
	type StatusBar,
} from "./editor/shell";
import { consumeEditorEscape } from "./editor/escape";
import { bindModalResizer } from "./editor/modalResize";
import { EditorRuntime } from "./editor/runtime";
import { SnapshotHistory } from "./editor/snapshotHistory";
import { saveFailureMessage, type SaveOutcome } from "./editSession";
import type { ExportBackground } from "./export";
import { friendlyError } from "./validate";
import { showToast } from "./toast";
import { t } from "./i18n";
import {
	cloneWardleyDraft,
	parseWardley,
	serializeWardley,
	validateWardleyDraft,
	wardleyDraft,
	type WardleyDoc,
	type WardleyDraft,
	type WardleyDraftLink,
	type WardleyDraftNode,
} from "./wardleyModel";
import {
	mountWardleyCanvas,
	type WardleyCanvasChange,
	type WardleyCanvasController,
} from "./editor/wardleyCanvas";

interface PeleLike {
	render(source: string, options?: Record<string, unknown>): { svg: string };
}

export interface WardleyOptions {
	app: App;
	source: string;
	pele: PeleLike;
	onSave(source: string): Promise<SaveOutcome> | SaveOutcome;
	exportFolder?: string;
	exportName?: string;
	exportScale?: 1 | 2 | 3 | 4;
	exportBackground?: ExportBackground;
	sizeRatio?: { width?: number; height?: number };
	onResize?(width: number, height: number): void;
}

const NEWLINE = String.fromCharCode(10);

/**
 * Wardley 核心版专用编辑器。
 *
 * 左侧是语义画布，右侧是 Pele 预览；精确字段放在默认收起的抽屉里。
 * 模型负责行保真，画布只改草稿中的坐标，保存时仍由 wardleyModel 逐行写回。
 */
export class WardleyModal extends Modal {
	private readonly wardley: WardleyDoc;
	private draft: WardleyDraft;
	private runtime: EditorRuntime | null = null;
	private readonly history = new SnapshotHistory(60);
	private dirty = false;
	private baseline = "";
	private previewEl!: HTMLElement;
	private status!: StatusBar;
	private saveBtn: HTMLButtonElement | null = null;
	private undoBtn: HTMLButtonElement | null = null;
	private redoBtn: HTMLButtonElement | null = null;
	private seq = 0;
	private canvas: WardleyCanvasController | null = null;
	private bodyEl: HTMLElement | null = null;
	private formDrawerEl: HTMLElement | null = null;
	private formEl: HTMLElement | null = null;
	private drawerBtn: HTMLButtonElement | null = null;
	private formCollapsed = true;
	private pendingFocus: string | null = null;
	private pendingLinkFocus: string | null = null;
	private selectedLink: string | null = null;

	constructor(private readonly opts: WardleyOptions) {
		super(opts.app);
		this.wardley = parseWardley(opts.source);
		this.draft = wardleyDraft(this.wardley);
	}

	close(): void {
		if (this.runtime) this.runtime.requestClose();
		else super.close();
	}

	onOpen(): void {
		this.modalEl.addClass("pg-modal", "pg-wardley");
		const runtime = new EditorRuntime({
			app: this.app,
			modalEl: this.modalEl,
			closeNative: () => super.close(),
			isDirty: () => this.dirty,
			save: () => this.save(),
			skin: { decorateOnOpen: true, clearOnClose: true },
		});
		this.runtime = runtime;
		this.applySize(runtime.win);
		this.installResizer(runtime);
		runtime.onDispose(() => this.canvas?.destroy());
		this.dirty = false;
		this.formCollapsed = true;
		this.contentEl.empty();
		updateEditorTitle(this, t("Wardley 图"), false);
		this.build();
		this.baseline = this.snapshot();
		this.history.reset(this.baseline);
		this.updateHistoryButtons();
	}

	onClose(): void {
		const runtime = this.runtime;
		this.runtime = null;
		runtime?.dispose();
		this.canvas = null;
		this.bodyEl = null;
		this.formDrawerEl = null;
		this.formEl = null;
		this.drawerBtn = null;
		this.contentEl.empty();
	}

	onEscapeKey(event: KeyboardEvent): void {
		const consumed = consumeEditorEscape(event, [() => {
			if (!this.canvas?.cancel()) return false;
			event.preventDefault();
			return true;
		}]);
		if (!consumed) this.close();
	}

	private build(): void {
		this.contentEl.empty();
		this.canvas?.destroy();
		this.canvas = null;
		this.contentEl.createEl("p", {
			cls: "pg-hint pg-lead",
			text: t("按可见性（纵轴）与演化（横轴）定位锚点和组件。高级语法会带行号回退源码。"),
		});
		this.status = createStatusBar(this.contentEl);
		const body = this.contentEl.createDiv({ cls: "pg-builder-body pg-wardley-body" });
		this.bodyEl = body;
		body.addClass("has-canvas");
		body.addClass("has-form-drawer");
		const canvasWrap = body.createDiv({ cls: "pg-builder-canvas pg-wardley-canvas-host" });
		const head = canvasWrap.createDiv({ cls: "pg-builder-canvas-head" });
		head.createSpan({ cls: "pg-label", text: t("Wardley 画布") });
		const actions = head.createDiv({ cls: "pg-builder-canvas-actions" });
		this.undoBtn = actions.createEl("button", {
			cls: "clickable-icon pg-icon",
			attr: { "aria-label": t("撤销"), title: t("撤销") },
		});
		setIcon(this.undoBtn, "undo-2");
		this.undoBtn.addEventListener("click", () => this.undo());
		this.redoBtn = actions.createEl("button", {
			cls: "clickable-icon pg-icon",
			attr: { "aria-label": t("重做"), title: t("重做") },
		});
		setIcon(this.redoBtn, "redo-2");
		this.redoBtn.addEventListener("click", () => this.redo());
		this.drawerBtn = actions.createEl("button", {
			cls: "pg-mini pg-builder-drawer-toggle",
			attr: { "aria-expanded": "false" },
		});
		this.drawerBtn.addEventListener("click", () => this.toggleFormDrawer());
		this.canvas = mountWardleyCanvas(canvasWrap, this.canvasHost());

		const formHost = body.createDiv({ cls: "pg-builder-form-drawer" });
		formHost.id = "pg-wardley-fields";
		this.formDrawerEl = formHost;
		const drawerHead = formHost.createDiv({ cls: "pg-builder-drawer-head" });
		drawerHead.createSpan({ cls: "pg-label", text: t("字段与图") });
		this.drawerBtn.setAttribute("aria-controls", formHost.id);
		const form = formHost.createDiv({ cls: "pg-builder-form pg-wardley-form" });
		this.formEl = form;
		const aside = body.createDiv({ cls: "pg-builder-preview" });
		this.previewEl = createPreviewPanel(aside).body;

		this.renderFields(form);

		const foot = createFooter(this.contentEl, [
			{ label: t("还原"), onClick: () => this.revertAll() },
			{ label: t("关闭"), onClick: () => this.close() },
			{ label: t("导出"), cls: "pg-export", onClick: (event) => this.openExportMenu(event) },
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

	private canvasHost() {
		return {
			draft: () => this.draft,
			replaceDraft: (draft: WardleyDraft): void => {
				this.draft = draft;
			},
			markChanged: (options?: WardleyCanvasChange): void => {
				if (options?.history) this.recordHistory();
				if (options?.rebuild) {
					this.rebuild(options.focusNode ?? null);
					return;
				}
				this.schedulePreview();
			},
			openNode: (nodeId: string): void => {
				this.openNode(nodeId);
			},
			createLink: (fromNodeId: string, toNodeId: string): string | null => this.createCanvasLink(fromNodeId, toNodeId),
			openLink: (linkId: string): void => this.openLink(linkId),
			notify: (): void => {},
		};
	}

	private toggleFormDrawer(): void {
		const willOpen = this.formCollapsed;
		if (!willOpen && this.formDrawerEl?.contains(this.modalEl.ownerDocument.activeElement)) {
			this.drawerBtn?.focus({ preventScroll: true });
		}
		this.formCollapsed = !this.formCollapsed;
		this.syncDrawerState();
		if (willOpen) this.runtime?.defer(() => this.focusPending());
	}

	private syncDrawerState(): void {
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

	private openNode(nodeId: string): void {
		this.formCollapsed = false;
		this.syncDrawerState();
		this.pendingFocus = nodeId;
		this.focusPending();
	}

	private createCanvasLink(fromNodeId: string, toNodeId: string): string | null {
		const from = this.draft.nodes.find((node) => node.id === fromNodeId);
		const to = this.draft.nodes.find((node) => node.id === toNodeId);
		if (!from || !to || from.id === to.id) return null;
		if (this.draft.links.some((link) => link.from === from.name && link.to === to.name)) return null;
		this.seq += 1;
		const linkId = "new-link-" + this.seq;
		this.draft.links.push({ id: linkId, from: from.name, to: to.name, dashed: false, flow: "none", label: "" });
		this.selectedLink = linkId;
		this.pendingLinkFocus = linkId;
		this.recordHistory();
		this.rebuild();
		return linkId;
	}

	private openLink(linkId: string): void {
		this.selectedLink = linkId;
		this.pendingLinkFocus = linkId;
		this.focusPending();
	}

	private focusPending(): void {
		if (!this.formEl || this.formCollapsed) return;
		if (this.pendingLinkFocus) {
			const row = Array.from(this.formEl.querySelectorAll<HTMLElement>(".pg-wardley-link-row"))
				.find((item) => item.dataset.linkId === this.pendingLinkFocus);
			if (row) {
				this.pendingLinkFocus = null;
				row.scrollIntoView?.({ block: "nearest" });
				row.querySelector<HTMLElement>("input, select, button")?.focus({ preventScroll: true });
			}
		}
		if (!this.pendingFocus) return;
		const id = this.pendingFocus;
		const input = this.formEl.querySelector<HTMLInputElement>(".pg-wardley-node-name-input[data-node-id=\"" + id + "\"]");
		if (input) {
			this.pendingFocus = null;
			input.focus();
		}
	}

	private field(host: HTMLElement, label: string, value: string, onChange: (value: string) => void, multiline = false): void {
		const wrap = host.createDiv({ cls: "pg-field" });
		wrap.createEl("label", { cls: "pg-label", text: label });
		const input = multiline
			? wrap.createEl("textarea", { cls: "pg-input pg-wardley-accdescr" })
			: wrap.createEl("input", { cls: "pg-input" });
		if ("rows" in input) input.rows = 3;
		else input.type = "text";
		input.value = value;
		input.addEventListener("input", () => {
			onChange(input.value);
			this.schedulePreview();
		});
		input.addEventListener("change", () => this.recordHistory());
	}

	private numberField(
		host: HTMLElement,
		label: string,
		value: number,
		onChange: (value: number) => void,
		min = 0,
		max = 100,
		step = 0.1,
	): HTMLInputElement {
		const wrap = host.createDiv({ cls: "pg-field pg-field-compact" });
		wrap.createEl("label", { cls: "pg-label", text: label });
		const input = wrap.createEl("input", { cls: "pg-input" });
		input.type = "number";
		input.min = String(min);
		input.max = String(max);
		input.step = String(step);
		input.value = String(value);
		input.addEventListener("input", () => {
			const next = Number(input.value);
			if (!Number.isFinite(next)) return;
			onChange(Math.max(min, Math.min(max, next)));
			this.schedulePreview();
			this.canvas?.refresh();
		});
		input.addEventListener("change", () => this.recordHistory());
		return input;
	}

	private renderFields(host: HTMLElement): void {
		host.createEl("h3", { cls: "pg-wardley-section-title", text: t("标题与无障碍") });
		this.field(host, t("标题"), this.draft.title, (value) => {
			this.draft.title = value;
		});
		this.field(host, t("无障碍标题"), this.draft.accTitle, (value) => {
			this.draft.accTitle = value;
		});
		this.field(host, t("无障碍描述"), this.draft.accDescr, (value) => {
			this.draft.accDescr = value;
		}, true);

		this.renderStages(host);
		this.renderNodes(host);
		this.renderLinks(host);
		this.renderEvolves(host);
		this.renderNotes(host);
	}

	private renderStages(host: HTMLElement): void {
		host.createEl("h3", { cls: "pg-wardley-section-title", text: t("演化阶段") });
		const hint = host.createEl("p", { cls: "pg-hint", text: t("阶段边界要么全部填写（0–1，严格递增，最后一项 1.0），要么全部留空。") });
		if (this.draft.stages.length === 0) {
			host.createEl("p", { cls: "pg-hint", text: t("源码没有 evolution，画布按默认四阶段显示。") });
		}
		for (const stage of this.draft.stages) {
			const card = host.createDiv({ cls: "pg-wardley-stage" });
			const name = card.createEl("input", { cls: "pg-input pg-wardley-stage-name" });
			name.value = stage.name;
			name.placeholder = t("阶段名");
			name.addEventListener("input", () => {
				stage.name = name.value;
				this.schedulePreview();
				this.canvas?.refresh();
			});
			name.addEventListener("change", () => this.recordHistory());
			const second = card.createEl("input", { cls: "pg-input pg-wardley-stage-second" });
			second.value = stage.secondName;
			second.placeholder = t("第二名称（可选）");
			second.addEventListener("input", () => {
				stage.secondName = second.value;
				this.schedulePreview();
				this.canvas?.refresh();
			});
			second.addEventListener("change", () => this.recordHistory());
			const boundary = card.createEl("input", { cls: "pg-input pg-wardley-stage-boundary" });
			boundary.type = "number";
			boundary.min = "0";
			boundary.max = "1";
			boundary.step = "0.01";
			boundary.placeholder = t("边界 0–1");
			boundary.value = stage.boundary === undefined ? "" : String(stage.boundary);
			boundary.addEventListener("input", () => {
				if (boundary.value.trim() === "") stage.boundary = undefined;
				else {
					const next = Number(boundary.value);
					if (Number.isFinite(next)) stage.boundary = Math.max(0, Math.min(1, next));
				}
				this.schedulePreview();
				this.canvas?.refresh();
			});
			boundary.addEventListener("change", () => this.recordHistory());
			const remove = card.createEl("button", {
				cls: "clickable-icon pg-icon",
				attr: { "aria-label": t("删除阶段"), title: t("删除阶段") },
			});
			setIcon(remove, "trash-2");
			remove.addEventListener("click", () => this.removeStage(stage.id));
		}
		const add = host.createEl("button", { cls: "pg-mini pg-wardley-add-stage", text: t("添加阶段") });
		add.addEventListener("click", () => this.addStage());
	}

	private renderNodes(host: HTMLElement): void {
		host.createEl("h3", { cls: "pg-wardley-section-title", text: t("锚点与组件") });
		for (const node of this.draft.nodes) {
			const card = host.createDiv({ cls: "pg-wardley-card" });
			card.dataset.nodeId = node.id;
			const top = card.createDiv({ cls: "pg-wardley-card-head" });
			const name = top.createEl("input", { cls: "pg-input pg-wardley-node-name-input" });
			name.dataset.nodeId = node.id;
			name.value = node.name;
			name.setAttribute("aria-label", t("节点名"));
			name.addEventListener("change", () => {
				if (!this.renameNode(node.id, name.value.trim())) name.value = node.name;
			});
			const kind = top.createEl("select", { cls: "pg-input pg-wardley-node-kind" });
			kind.setAttribute("aria-label", t("节点类型"));
			kind.createEl("option", { value: "anchor", text: t("锚点") });
			kind.createEl("option", { value: "component", text: t("组件") });
			kind.value = node.kind;
			kind.addEventListener("change", () => {
				node.kind = kind.value === "anchor" ? "anchor" : "component";
				if (node.kind === "anchor") {
					node.strategy = undefined;
					node.inertia = false;
				}
				this.recordHistory();
				this.rebuild(node.id);
			});
			const remove = top.createEl("button", {
				cls: "clickable-icon pg-icon",
				attr: { "aria-label": t("删除节点"), title: t("删除节点") },
			});
			setIcon(remove, "trash-2");
			remove.addEventListener("click", () => this.removeNode(node.id));

			const coords = card.createDiv({ cls: "pg-wardley-coords" });
			this.numberField(coords, t("可见性"), node.visibility, (value) => {
				node.visibility = value;
			});
			this.numberField(coords, t("演化"), node.evolution, (value) => {
				node.evolution = value;
			});
			const options = card.createDiv({ cls: "pg-wardley-options" });
			const strategy = options.createEl("select", { cls: "pg-input pg-wardley-node-strategy" });
			strategy.setAttribute("aria-label", t("策略"));
			strategy.createEl("option", { value: "", text: t("未标策略") });
			for (const value of ["build", "buy", "outsource", "market"]) {
				strategy.createEl("option", { value, text: value });
			}
			strategy.value = node.strategy ?? "";
			strategy.disabled = node.kind === "anchor";
			strategy.addEventListener("change", () => {
				node.strategy = strategy.value ? strategy.value as WardleyDraftNode["strategy"] : undefined;
				this.recordHistory();
				this.schedulePreview();
				this.canvas?.refresh();
			});
			const inertia = options.createEl("label", { cls: "pg-wardley-check" });
			const checkbox = inertia.createEl("input");
			checkbox.type = "checkbox";
			checkbox.checked = node.inertia;
			checkbox.disabled = node.kind === "anchor";
			inertia.createSpan({ text: t("惯性") });
			checkbox.addEventListener("change", () => {
				node.inertia = checkbox.checked;
				this.recordHistory();
				this.schedulePreview();
				this.canvas?.refresh();
			});
		}
		const add = host.createEl("button", { cls: "pg-mini pg-wardley-add-node", text: t("添加组件") });
		add.addEventListener("click", () => this.addNode());
	}

	private renderLinks(host: HTMLElement): void {
		host.createEl("h3", { cls: "pg-wardley-section-title", text: t("连线") });
		for (const link of this.draft.links) {
			const row = host.createDiv({ cls: "pg-wardley-link-row" + (link.id === this.selectedLink ? " is-selected" : "") });
			row.dataset.linkId = link.id;
			const from = row.createEl("select", { cls: "pg-input pg-wardley-link-from" });
			from.setAttribute("aria-label", t("连线起点"));
			const to = row.createEl("select", { cls: "pg-input pg-wardley-link-to" });
			to.setAttribute("aria-label", t("连线终点"));
			for (const node of this.draft.nodes) {
				from.createEl("option", { value: node.name, text: node.name });
				to.createEl("option", { value: node.name, text: node.name });
			}
			from.value = link.from;
			to.value = link.to;
			from.addEventListener("change", () => {
				link.from = from.value;
				this.recordHistory();
				this.schedulePreview();
				this.canvas?.refresh();
			});
			to.addEventListener("change", () => {
				link.to = to.value;
				this.recordHistory();
				this.schedulePreview();
				this.canvas?.refresh();
			});
			const style = row.createEl("select", { cls: "pg-input pg-wardley-link-style" });
			style.setAttribute("aria-label", t("线型"));
			style.createEl("option", { value: "solid", text: t("实线") });
			style.createEl("option", { value: "dashed", text: t("虚线") });
			style.value = link.dashed ? "dashed" : "solid";
			style.addEventListener("change", () => {
				link.dashed = style.value === "dashed";
				this.recordHistory();
				this.schedulePreview();
				this.canvas?.refresh();
			});
			const flow = row.createEl("select", { cls: "pg-input pg-wardley-link-flow" });
			flow.setAttribute("aria-label", t("流向"));
			flow.createEl("option", { value: "none", text: t("无方向") });
			flow.createEl("option", { value: "forward", text: t("正向") });
			flow.createEl("option", { value: "backward", text: t("反向") });
			flow.createEl("option", { value: "both", text: t("双向") });
			flow.value = link.flow;
			flow.addEventListener("change", () => {
				link.flow = flow.value as WardleyDraftLink["flow"];
				this.recordHistory();
				this.schedulePreview();
				this.canvas?.refresh();
			});
			const label = row.createEl("input", { cls: "pg-input pg-wardley-link-label-input" });
			label.value = link.label;
			label.placeholder = t("连线标签（可选）");
			label.setAttribute("aria-label", t("连线标签"));
			label.addEventListener("input", () => {
				link.label = label.value;
				this.schedulePreview();
			});
			label.addEventListener("change", () => this.recordHistory());
			const remove = row.createEl("button", {
				cls: "clickable-icon pg-icon",
				attr: { "aria-label": t("删除连线"), title: t("删除连线") },
			});
			setIcon(remove, "trash-2");
			remove.addEventListener("click", () => this.removeLink(link.id));
		}
		const add = host.createEl("button", { cls: "pg-mini pg-wardley-add-link", text: t("添加连线") });
		add.addEventListener("click", () => this.addLink());
	}

	private renderEvolves(host: HTMLElement): void {
		host.createEl("h3", { cls: "pg-wardley-section-title", text: t("演进趋势") });
		for (const evolve of this.draft.evolves) {
			const row = host.createDiv({ cls: "pg-wardley-evolve-row" });
			const component = row.createEl("select", { cls: "pg-input pg-wardley-evolve-component" });
			component.setAttribute("aria-label", t("演进组件"));
			for (const node of this.draft.nodes) component.createEl("option", { value: node.name, text: node.name });
			component.value = evolve.component;
			component.addEventListener("change", () => {
				evolve.component = component.value;
				this.recordHistory();
				this.schedulePreview();
				this.canvas?.refresh();
			});
			const target = row.createEl("input", { cls: "pg-input pg-wardley-evolve-target" });
			target.type = "number";
			target.min = "0";
			target.max = "100";
			target.step = "0.1";
			target.value = String(evolve.target);
			target.setAttribute("aria-label", t("演化目标"));
			target.addEventListener("input", () => {
				const next = Number(target.value);
				if (Number.isFinite(next)) evolve.target = Math.max(0, Math.min(100, next));
				this.schedulePreview();
				this.canvas?.refresh();
			});
			target.addEventListener("change", () => this.recordHistory());
			const remove = row.createEl("button", {
				cls: "clickable-icon pg-icon",
				attr: { "aria-label": t("删除演进"), title: t("删除演进") },
			});
			setIcon(remove, "trash-2");
			remove.addEventListener("click", () => this.removeEvolve(evolve.id));
		}
		const add = host.createEl("button", { cls: "pg-mini pg-wardley-add-evolve", text: t("添加演进") });
		add.addEventListener("click", () => this.addEvolve());
	}

	private renderNotes(host: HTMLElement): void {
		host.createEl("h3", { cls: "pg-wardley-section-title", text: t("注释") });
		for (const note of this.draft.notes) {
			const row = host.createDiv({ cls: "pg-wardley-note-row" });
			const text = row.createEl("input", { cls: "pg-input pg-wardley-note-text" });
			text.value = note.text;
			text.placeholder = t("注释文字");
			text.setAttribute("aria-label", t("注释文字"));
			text.addEventListener("input", () => {
				note.text = text.value;
				this.schedulePreview();
			});
			text.addEventListener("change", () => this.recordHistory());
			const visibility = row.createEl("input", { cls: "pg-input pg-wardley-note-visibility" });
			visibility.type = "number";
			visibility.min = "0";
			visibility.max = "100";
			visibility.step = "0.1";
			visibility.value = String(note.visibility);
			visibility.setAttribute("aria-label", t("注释可见性"));
			visibility.addEventListener("input", () => {
				const next = Number(visibility.value);
				if (Number.isFinite(next)) note.visibility = Math.max(0, Math.min(100, next));
				this.schedulePreview();
				this.canvas?.refresh();
			});
			visibility.addEventListener("change", () => this.recordHistory());
			const evolution = row.createEl("input", { cls: "pg-input pg-wardley-note-evolution" });
			evolution.type = "number";
			evolution.min = "0";
			evolution.max = "100";
			evolution.step = "0.1";
			evolution.value = String(note.evolution);
			evolution.setAttribute("aria-label", t("注释演化"));
			evolution.addEventListener("input", () => {
				const next = Number(evolution.value);
				if (Number.isFinite(next)) note.evolution = Math.max(0, Math.min(100, next));
				this.schedulePreview();
				this.canvas?.refresh();
			});
			evolution.addEventListener("change", () => this.recordHistory());
			const remove = row.createEl("button", {
				cls: "clickable-icon pg-icon",
				attr: { "aria-label": t("删除注释"), title: t("删除注释") },
			});
			setIcon(remove, "trash-2");
			remove.addEventListener("click", () => this.removeNote(note.id));
		}
		const add = host.createEl("button", { cls: "pg-mini pg-wardley-add-note", text: t("添加注释") });
		add.addEventListener("click", () => this.addNote());
	}

	private renameNode(nodeId: string, name: string): boolean {
		const node = this.draft.nodes.find((item) => item.id === nodeId);
		if (!node) return false;
		if (!name) {
			new Notice(t("节点名不能为空。"));
			return false;
		}
		if (this.draft.nodes.some((item) => item.id !== nodeId && item.name === name)) {
			new Notice(t("节点名不能重复。"));
			return false;
		}
		const old = node.name;
		if (old === name) return true;
		const next = cloneWardleyDraft(this.draft);
		const target = next.nodes.find((item) => item.id === nodeId);
		if (!target) return false;
		target.name = name;
		for (const link of next.links) {
			if (link.from === old) link.from = name;
			if (link.to === old) link.to = name;
		}
		for (const evolve of next.evolves) if (evolve.component === old) evolve.component = name;
		try {
			const source = serializeWardley(this.wardley, next);
			parseWardley(source);
		} catch (error) {
			new Notice(error instanceof Error ? error.message : String(error));
			return false;
		}
		this.draft = next;
		this.recordHistory();
		this.rebuild(nodeId);
		this.pendingFocus = nodeId;
		this.runtime?.defer(() => this.focusPending());
		return true;
	}

	private addStage(): void {
		if (this.draft.stages.some((stage) => stage.boundary !== undefined)) {
			new Notice(t("已有阶段边界时不能自动添加阶段；请先清空边界，或直接编辑源码。"));
			return;
		}
		this.seq += 1;
		this.draft.stages.push({ id: "new-stage-" + this.seq, name: t("新阶段"), secondName: "", boundary: undefined });
		this.recordHistory();
		this.rebuild();
	}

	private removeStage(stageId: string): void {
		if (this.draft.stages.some((stage) => stage.boundary !== undefined)) {
			new Notice(t("已有阶段边界时不能直接删除阶段；请先清空边界，或直接编辑源码。"));
			return;
		}
		this.draft.stages = this.draft.stages.filter((stage) => stage.id !== stageId);
		this.recordHistory();
		this.rebuild();
	}

	private addNode(): void {
		this.seq += 1;
		const base = t("新组件");
		let name = base + " " + this.seq;
		while (this.draft.nodes.some((node) => node.name === name)) {
			this.seq += 1;
			name = base + " " + this.seq;
		}
		this.draft.nodes.push({
			id: "new-node-" + this.seq,
			kind: "component",
			name,
			visibility: 50,
			evolution: 50,
			visibilityStyle: "fraction",
			evolutionStyle: "fraction",
			inertia: false,
		});
		this.recordHistory();
		this.rebuild("new-node-" + this.seq);
	}

	private removeNode(nodeId: string): void {
		const node = this.draft.nodes.find((item) => item.id === nodeId);
		if (!node) return;
		const index = this.draft.nodes.findIndex((item) => item.id === nodeId);
		this.draft.nodes = this.draft.nodes.filter((item) => item.id !== nodeId);
		this.draft.links = this.draft.links.filter((link) => link.from !== node.name && link.to !== node.name);
		this.draft.evolves = this.draft.evolves.filter((evolve) => evolve.component !== node.name);
		const focus = this.draft.nodes[Math.min(index, this.draft.nodes.length - 1)]?.id ?? null;
		this.recordHistory();
		this.rebuild(focus);
	}

	private addLink(): void {
		if (this.draft.nodes.length < 2) {
			new Notice(t("至少需要两个节点才能添加连线。"));
			return;
		}
		this.seq += 1;
		this.draft.links.push({
			id: "new-link-" + this.seq,
			from: this.draft.nodes[0].name,
			to: this.draft.nodes[1].name,
			dashed: false,
			flow: "none",
			label: "",
		});
		this.recordHistory();
		this.rebuild();
	}

	private removeLink(linkId: string): void {
		this.draft.links = this.draft.links.filter((link) => link.id !== linkId);
		this.recordHistory();
		this.rebuild();
	}

	private addEvolve(): void {
		if (this.draft.nodes.length === 0) {
			new Notice(t("至少需要一个节点才能添加演进。"));
			return;
		}
		this.seq += 1;
		this.draft.evolves.push({
			id: "new-evolve-" + this.seq,
			component: this.draft.nodes[0].name,
			target: 80,
			targetStyle: "fraction",
		});
		this.recordHistory();
		this.rebuild();
	}

	private removeEvolve(evolveId: string): void {
		this.draft.evolves = this.draft.evolves.filter((evolve) => evolve.id !== evolveId);
		this.recordHistory();
		this.rebuild();
	}

	private addNote(): void {
		this.seq += 1;
		this.draft.notes.push({
			id: "new-note-" + this.seq,
			text: t("新注释"),
			visibility: 50,
			evolution: 50,
			visibilityStyle: "fraction",
			evolutionStyle: "fraction",
		});
		this.recordHistory();
		this.rebuild();
	}

	private removeNote(noteId: string): void {
		this.draft.notes = this.draft.notes.filter((note) => note.id !== noteId);
		this.recordHistory();
		this.rebuild();
	}

	private rebuild(focusNode: string | null = null): void {
		if (!this.formEl) {
			this.build();
			this.updateHistoryButtons();
			this.markDirty();
			this.canvas?.refresh(focusNode);
			return;
		}
		this.formEl.empty();
		this.renderFields(this.formEl);
		this.updateHistoryButtons();
		this.markDirty();
		this.canvas?.refresh(focusNode);
		this.renderPreviewNow();
	}

	private applySize(win: Window): void {
		const vw = win.innerWidth;
		const vh = win.innerHeight;
		const ratio = this.opts.sizeRatio;
		const ratioW = ratio?.width && ratio.width > 0.25 && ratio.width <= 1 ? ratio.width : null;
		const ratioH = ratio?.height && ratio.height > 0.25 && ratio.height <= 1 ? ratio.height : null;
		const narrow = vw < 900;
		const width = !narrow && ratioW ? Math.round(vw * ratioW) + "px" : "min(1200px, 94vw)";
		const height = narrow
			? "min(900px, calc(100vh - 32px))"
			: Math.min(vh - 40, Math.max(760, Math.round(vh * (ratioH ?? 0.9)))) + "px";
		this.modalEl.setCssStyles({ width, height });
	}

	private installResizer(runtime: EditorRuntime): void {
		const handle = this.modalEl.createDiv({
			cls: "pg-resizer",
			attr: { "aria-label": t("拖动调整大小"), title: t("拖动调整大小") },
		});
		bindModalResizer(this.modalEl, handle, runtime, this.opts.onResize);
	}

	private schedulePreview(): void {
		this.markDirty();
		this.runtime?.schedulePreview(200, () => this.renderPreviewNow());
	}

	private renderPreviewNow(): void {
		if (!this.contentEl.isConnected) return;
		const issues = validateWardleyDraft(this.draft);
		if (issues.length > 0) {
			this.previewEl.empty();
			this.previewEl.createEl("p", { cls: "pg-preview-error", text: issues[0].message });
			this.status.set("error", issues[0].message);
			this.setSaveEnabled(false);
			return;
		}
		let source = "";
		try {
			source = serializeWardley(this.wardley, this.draft);
			const result = this.opts.pele.render(source, { idPrefix: "pg-wardley" });
			mountSvg(this.previewEl, result.svg);
			this.status.set("ok", t("语法有效 · {n} 行").replace("{n}", String(source.split(NEWLINE).length)));
			this.setSaveEnabled(true);
		} catch (error) {
			this.previewEl.empty();
			const message = error instanceof Error ? error.message : String(error);
			const first = friendlyError(message).split(NEWLINE)[0];
			this.previewEl.createEl("p", { cls: "pg-preview-error", text: first });
			this.status.set("error", first);
			this.setSaveEnabled(false);
		}
	}

	private setSaveEnabled(enabled: boolean): void {
		if (!this.saveBtn) return;
		this.saveBtn.disabled = !enabled;
		this.saveBtn.toggleClass("is-disabled", !enabled);
	}

	private revertAll(): void {
		this.draft = wardleyDraft(this.wardley);
		this.dirty = false;
		this.baseline = this.snapshot();
		this.history.reset(this.baseline);
		updateEditorTitle(this, t("Wardley 图"), false);
		this.build();
		this.updateHistoryButtons();
		this.renderPreviewNow();
	}

	private async save(): Promise<boolean> {
		if (!this.dirty) return true;
		const issues = validateWardleyDraft(this.draft);
		if (issues.length > 0) {
			new Notice(issues[0].message);
			return false;
		}
		const source = serializeWardley(this.wardley, this.draft);
		try {
			this.opts.pele.render(source, { idPrefix: "pg-wardley" });
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			new Notice(t("这一版还渲染不了，先没写回：") + friendlyError(message).split(NEWLINE)[0]);
			return false;
		}
		const runtime = this.runtime;
		const outcome = await withSaving(this.saveBtn, () => this.opts.onSave(source));
		if (this.runtime !== runtime) return outcome.ok;
		if (!outcome.ok) {
			new Notice(saveFailureMessage(outcome) ?? t("写回失败，这次修改没有写入。"));
			return false;
		}
		this.dirty = false;
		this.baseline = this.snapshot();
		updateEditorTitle(this, t("Wardley 图"), false);
		showToast(t("已保存到笔记"));
		return true;
	}

	private openExportMenu(event: MouseEvent): void {
		this.runtime?.openExportMenu(
			event,
			() => ({
				pele: this.opts.pele,
				source: serializeWardley(this.wardley, this.draft),
				name: this.opts.exportName ?? "diagram",
				folder: this.opts.exportFolder ?? t("Pele 导出"),
				svgEl: this.previewEl.querySelector<SVGSVGElement>("svg.pele"),
			}),
			{ scale: this.opts.exportScale ?? 3, background: this.opts.exportBackground ?? "skin" },
		);
	}

	private snapshot(): string {
		return JSON.stringify(this.draft);
	}

	private markDirty(): void {
		const dirty = this.snapshot() !== this.baseline;
		if (dirty === this.dirty) return;
		this.dirty = dirty;
		updateEditorTitle(this, t("Wardley 图"), dirty);
	}

	private recordHistory(): void {
		this.history.push(this.snapshot());
		this.updateHistoryButtons();
	}

	private updateHistoryButtons(): void {
		if (this.undoBtn) this.undoBtn.disabled = !this.history.canUndo;
		if (this.redoBtn) this.redoBtn.disabled = !this.history.canRedo;
	}

	private undo(): void {
		if (this.canvas?.cancel()) return;
		const snapshot = this.history.undo();
		if (snapshot === null) return;
		this.applySnapshot(snapshot);
	}

	private redo(): void {
		if (this.canvas?.cancel()) return;
		const snapshot = this.history.redo();
		if (snapshot === null) return;
		this.applySnapshot(snapshot);
	}

	private applySnapshot(snapshot: string): void {
		this.draft = cloneWardleyDraft(JSON.parse(snapshot) as WardleyDraft);
		this.rebuild();
		this.schedulePreview();
	}
}
