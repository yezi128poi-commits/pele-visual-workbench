import { Notice, setIcon } from "obsidian";
import { consumeEditorEscape } from "./editor/escape";
import { SnapshotHistory } from "./editor/snapshotHistory";
import { SvgStageModal, type StageEditorOptions } from "./editor/svgStageModal";
import { WardleyCanvas, type WardleyActions } from "./editor/wardleyCanvas";
import { t } from "./i18n";
import {
	cloneWardleyDraft,
	parseWardley,
	serializeWardley,
	wardleyDraft,
	type WardleyDoc,
	type WardleyDraft,
	type WardleyDraftLink,
	type WardleyDraftNode,
} from "./wardleyModel";

export interface WardleyOptions extends StageEditorOptions {
	initial?: WardleyDoc;
}

export class WardleyModal extends SvgStageModal {
	private titleInput!: HTMLInputElement;
	private readonly wardley: WardleyDoc;
	private draft: WardleyDraft;
	private readonly history = new SnapshotHistory(60);
	private undoBtn: HTMLButtonElement | null = null;
	private redoBtn: HTMLButtonElement | null = null;
	private seq = 0;
	private canvas!: WardleyCanvas;
	private bodyEl: HTMLElement | null = null;
	private formDrawerEl: HTMLElement | null = null;
	private formEl: HTMLElement | null = null;
	private drawerBtn: HTMLButtonElement | null = null;
	private formCollapsed = true;
	private pendingFocus: string | null = null;
	private pendingLinkFocus: string | null = null;
	private selectedLink: string | null = null;

	constructor(opts: WardleyOptions) {
		super(opts, "pg-wardley");
		this.wardley = opts.initial ?? parseWardley(opts.source);
		this.draft = wardleyDraft(this.wardley);
	}

	onOpen(): void {
		this.modalEl.addClass("pg-modal", "pg-wardley");
		this.openWorkbench(t("Wardley 图"), {
			width: "min(1200px, 94vw)",
			height: (win, ratio) => win.innerWidth < 900 ? "min(900px, calc(100vh - 32px))"
				: Math.min(win.innerHeight - 40, Math.max(760, Math.round(win.innerHeight * (ratio ?? 0.9)))) + "px",
			minWidthForRatio: 900,
		});
		this.formCollapsed = true;
		this.history.reset(this.snapshot());
		this.build();
		this.updateHistoryButtons();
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
		const blocks = this.wardley.readOnlyBlocks;
		if (blocks.length) {
			const details = this.contentEl.createEl("details", { cls: "pg-wardley-readonly" });
			details.createEl("summary", { text: t("高级语法只读，原样保留（{0} 处）", blocks.length) });
			for (const block of blocks) details.createEl("pre", { text: t("第{0}行：{1}", block.line, block.raw) });
		}
		this.titleInput = this.buildHeader(this.draft.title, value => {
			this.draft.title = value;
			this.schedulePreview();
		}, () => this.recordHistory());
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
		const viewport = canvasWrap.createDiv({ cls: "pg-wardley-viewport" });
		const stage = this.mountStage(viewport, actions);
		this.canvas = new WardleyCanvas(stage, actions, this.canvasHost());
		head.title = t("拖动节点调整可见性与演化；方向键微调，Shift 5；Delete 删除，Enter 打开字段。");

		const formHost = body.createDiv({ cls: "pg-builder-form-drawer" });
		formHost.id = "pg-wardley-fields";
		this.formDrawerEl = formHost;
		const drawerHead = formHost.createDiv({ cls: "pg-builder-drawer-head" });
		drawerHead.createSpan({ cls: "pg-label", text: t("字段与图") });
		this.drawerBtn.setAttribute("aria-controls", formHost.id);
		const form = formHost.createDiv({ cls: "pg-builder-form pg-wardley-form" });
		this.formEl = form;
		this.renderFields(form);
		this.buildFooter(t("关闭"));
		this.syncDrawerState();
		this.renderPreviewNow();
	}

	private canvasHost(): WardleyActions {
		return {
			draft: () => this.draft,
			commit: (id, evolution, visibility) => this.commitPosition(id, evolution, visibility),
			removeNode: id => this.removeNode(id),
			openNode: id => this.openNode(id),
			createLink: (from, to) => this.createCanvasLink(from, to),
			openLink: id => {
				this.formCollapsed = false;
				this.syncDrawerState();
				this.openLink(id);
			},
		};
	}

	private commitPosition(id: string, evolution: number, visibility: number): void {
		const node = this.draft.nodes.find(item => item.id === id);
		if (node?.readOnly) return;
		const item = node ?? this.draft.notes.find(note => note.id === id);
		if (item) {
			if (item.evolution === evolution && item.visibility === visibility) return;
			item.evolution = evolution;
			item.visibility = visibility;
		} else {
			const trend = this.draft.evolves.find(item => item.id === id);
			if (!trend || trend.target === evolution) return;
			trend.target = evolution;
		}
		this.recordHistory();
		this.rebuild(node?.id);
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
		if (!from || !to || from.readOnly || to.readOnly || from.id === to.id) return null;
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
		this.formEl?.querySelectorAll<HTMLElement>(".pg-wardley-link-row").forEach(row => {
			row.classList.toggle("is-selected", row.dataset.linkId === linkId);
		});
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
		let last = value;
		const syncNumber = (): number | null => {
			if (input.value.trim() === "") return null;
			const next = Number(input.value);
			if (!Number.isFinite(next)) return null;
			const clamped = Math.max(min, Math.min(max, next));
			last = clamped;
			onChange(clamped);
			return clamped;
		};
		input.addEventListener("input", () => {
			if (syncNumber() === null) return;
			this.schedulePreview();
		});
		input.addEventListener("change", () => {
			const clamped = syncNumber();
			input.value = String(clamped ?? last);
			this.recordHistory();
			this.schedulePreview();
		});
		return input;
	}

	private renderFields(host: HTMLElement): void {
		const advanced = host.createEl("details", { cls: "pg-accessibility-options" });
		advanced.createEl("summary", { text: t("高级 / 无障碍") });
		this.field(advanced, t("无障碍标题"), this.draft.accTitle, (value) => {
			this.draft.accTitle = value;
		});
		this.field(advanced, t("无障碍描述"), this.draft.accDescr, (value) => {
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
		host.createEl("p", { cls: "pg-hint", text: t("阶段边界要么全部填写（0–1，严格递增，最后一项 1.0），要么全部留空。") });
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
			});
			name.addEventListener("change", () => this.recordHistory());
			const second = card.createEl("input", { cls: "pg-input pg-wardley-stage-second" });
			second.value = stage.secondName;
			second.placeholder = t("第二名称（可选）");
			second.addEventListener("input", () => {
				stage.secondName = second.value;
				this.schedulePreview();
			});
			second.addEventListener("change", () => this.recordHistory());
			const boundary = card.createEl("input", { cls: "pg-input pg-wardley-stage-boundary" });
			boundary.type = "number";
			boundary.min = "0";
			boundary.max = "1";
			boundary.step = "0.01";
			boundary.placeholder = t("边界 0–1");
			boundary.value = stage.boundary === undefined ? "" : String(stage.boundary);
			const syncBoundary = (): void => {
				if (boundary.value.trim() === "") stage.boundary = undefined;
				else {
					const next = Number(boundary.value);
					if (Number.isFinite(next)) stage.boundary = Math.max(0, Math.min(1, next));
				}
			};
			boundary.addEventListener("input", () => {
				syncBoundary();
				this.schedulePreview();
			});
			boundary.addEventListener("change", () => {
				syncBoundary();
				boundary.value = stage.boundary === undefined ? "" : String(stage.boundary);
				this.recordHistory();
				this.schedulePreview();
			});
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
			if (node.readOnly) {
				card.createSpan({ text: node.name + " · " + t("管线父组件为只读。") });
				continue;
			}
			const top = card.createDiv({ cls: "pg-wardley-card-head" });
			const name = top.createEl("input", { cls: "pg-input pg-wardley-node-name-input" });
			name.dataset.nodeId = node.id;
			name.value = node.name;
			name.setAttribute("aria-label", t("节点名"));
			name.readOnly = Boolean(node.nameLocked);
			if (node.nameLocked) name.title = t("只读连线引用了此节点，无法改名或删除。");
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
			remove.disabled = Boolean(node.nameLocked);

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
			});
			to.addEventListener("change", () => {
				link.to = to.value;
				this.recordHistory();
				this.schedulePreview();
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
			});
			const target = row.createEl("input", { cls: "pg-input pg-wardley-evolve-target" });
			target.type = "number";
			target.min = "0";
			target.max = "100";
			target.step = "0.1";
			target.value = String(evolve.target);
			target.setAttribute("aria-label", t("演化目标"));
			const syncTarget = (): boolean => {
				if (target.value.trim() === "") return false;
				const next = Number(target.value);
				if (!Number.isFinite(next)) return false;
				evolve.target = Math.max(0, Math.min(100, next));
				return true;
			};
			target.addEventListener("input", () => {
				if (!syncTarget()) return;
				this.schedulePreview();
			});
			target.addEventListener("change", () => {
				syncTarget();
				target.value = String(evolve.target);
				this.recordHistory();
				this.schedulePreview();
			});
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
			const syncVisibility = (): boolean => {
				if (visibility.value.trim() === "") return false;
				const next = Number(visibility.value);
				if (!Number.isFinite(next)) return false;
				note.visibility = Math.max(0, Math.min(100, next));
				return true;
			};
			visibility.addEventListener("input", () => {
				if (!syncVisibility()) return;
				this.schedulePreview();
			});
			visibility.addEventListener("change", () => {
				syncVisibility();
				visibility.value = String(note.visibility);
				this.recordHistory();
				this.schedulePreview();
			});
			const evolution = row.createEl("input", { cls: "pg-input pg-wardley-note-evolution" });
			evolution.type = "number";
			evolution.min = "0";
			evolution.max = "100";
			evolution.step = "0.1";
			evolution.value = String(note.evolution);
			evolution.setAttribute("aria-label", t("注释演化"));
			const syncEvolution = (): boolean => {
				if (evolution.value.trim() === "") return false;
				const next = Number(evolution.value);
				if (!Number.isFinite(next)) return false;
				note.evolution = Math.max(0, Math.min(100, next));
				return true;
			};
			evolution.addEventListener("input", () => {
				if (!syncEvolution()) return;
				this.schedulePreview();
			});
			evolution.addEventListener("change", () => {
				syncEvolution();
				evolution.value = String(note.evolution);
				this.recordHistory();
				this.schedulePreview();
			});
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
		if (!node || node.readOnly || node.nameLocked) return false;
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
		if (!node || node.readOnly || node.nameLocked) return;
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

	private rebuild(focusNode?: string | null): void {
		if (!this.formEl) return;
		this.formEl.empty();
		this.titleInput.value = this.draft.title;
		this.renderFields(this.formEl);
		this.updateHistoryButtons();
		this.renderPreviewNow(focusNode);
	}

	private schedulePreview(): void {
		this.setDirty(true);
		this.stage.markStale(null);
		this.runtime?.schedulePreview(200, () => this.renderPreviewNow());
	}

	private renderPreviewNow(focusNode?: string | null): void {
		this.renderStage();
		if (focusNode !== undefined) this.canvas.refresh(focusNode);
	}

	protected afterRender(): void {
		this.canvas.refresh();
	}

	protected currentSource(): string {
		return serializeWardley(this.wardley, this.draft);
	}

	protected revertAll(): void {
		this.stage.cancelGesture();
		this.draft = wardleyDraft(this.wardley);
		this.history.reset(this.snapshot());
		this.selectedLink = this.pendingFocus = this.pendingLinkFocus = null;
		this.build();
		this.updateHistoryButtons();
	}

	private snapshot(): string {
		return JSON.stringify(this.draft);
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
	}
}
