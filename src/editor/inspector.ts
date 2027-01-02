/** Right-hand property panel. Re-rendered from the store on every change. */

import { FuzzySuggestModal, Notice, type App, type TFile } from "obsidian";
import { t } from "../i18n";
import { SHAPES, effectiveEdgeColor, isSwimlaneDoc, type EdgeStyle, type GraphEdge, type GraphNode, type Shape } from "../model";
import * as ops from "../flow/ops";
import { BUILTIN_SERIES_PRESETS, reverseSeries, reverseSeriesStops, seriesColors, seriesColorsFromStops, seriesPresetStops, type ColorPreset, type ColorSeriesPreset } from "../colorSeries";
import { sourceOverrides, type SourceOverride } from "../flow/appearance";
import { PALETTES, addLaneNode, edit, editSubgraph, packSelection, type EditorContext } from "./context";
import { cssColorToHex } from "./color";
import { edgeSample, type EdgeSampleSpec } from "./edgePreview";
import { promptName } from "./namePrompt";

/** Saved presets live in plugin settings; the editor only reads/writes through this bridge. */
export interface AppearancePresetHost {
	colorPresets: ColorPreset[];
	seriesPresets: ColorSeriesPreset[];
	onChange(colorPresets: ColorPreset[], seriesPresets: ColorSeriesPreset[]): void;
}

/** Eight quick fills for the managed chart-level layer (not the source style palette). */
const APPEARANCE_FILLS = ["#e7f5ff", "#ebfbee", "#fff4e6", "#ffe3e3", "#f3f0ff", "#e3fafc", "#fff9db", "#f8f9fa"];

function presetId(): string {
	return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** 多色色标用硬边渐变绘制，色块边界与离散采样一致。 */
function hardStopGradient(stops: readonly string[]): string {
	const n = stops.length;
	const parts = stops.map((color, index) => color + " " + (index / n) * 100 + "% " + ((index + 1) / n) * 100 + "%");
	return "linear-gradient(90deg, " + parts.join(", ") + ")";
}

export class Inspector {
	private appearanceScope: "selected" | "all" = "selected";
	private seriesFirst = "#1d90d7";
	private seriesLast = "#c421bf";
	private seriesStops: string[] | null = null;
	private seriesLoaded = false;
	private colorPresets: ColorPreset[] = [];
	private seriesPresets: ColorSeriesPreset[] = [];
	private readonly root: HTMLElement;
	/** Current section card. Reassigned while a card is being built. */
	private el: HTMLElement;

	constructor(root: HTMLElement, private readonly ctx: EditorContext, private readonly presets?: AppearancePresetHost) {
		this.root = root;
		this.el = root;
		this.colorPresets = [...(presets?.colorPresets ?? [])];
		this.seriesPresets = [...(presets?.seriesPresets ?? [])];
	}

	/** Commit + blur a focused text field so the next render can repaint. */
	blurActiveField(): void {
		const active = document.activeElement;
		if (active instanceof HTMLInputElement && this.root.contains(active)) active.blur();
	}

	render(): void {
		// Keep focus in a field the user is typing into (re-render happens on blur/change).
		const active = document.activeElement;
		if (active instanceof HTMLInputElement && this.root.contains(active) && active.type === "text") return;
		this.root.empty();
		this.el = this.root;
		const { store } = this.ctx;
		const s = store.selection;
		// Chart appearance currently edits node fill only. Showing it above an
		// edge/group panel would offer an unrelated “all nodes” control, so these
		// selections are content-first and omit appearance entirely.
		if (s.kind === "edge") return this.section(() => this.renderEdge(s.key));
		if (s.kind === "group") return this.section(() => this.renderGroup(s.id));
		if (s.kind === "nodes" && s.ids.length > 1) {
			this.section(() => this.renderMany(s.ids));
			this.section(() => this.appearanceSection());
			return;
		}
		const node = s.kind === "nodes" ? store.doc.nodes.find((n) => n.id === s.ids[0]) : undefined;
		if (node) {
			this.section(() => this.renderNode(node));
			this.section(() => this.appearanceSection());
			return;
		}
		this.section(() => this.appearanceSection());
		this.section(() => this.renderEmpty());
	}

	/** Build one visual card; keeps every existing panel method appending to `this.el`. */
	private section(render: () => void): void {
		const card = this.root.createDiv({ cls: "pg-inspector-section" });
		const previous = this.el;
		this.el = card;
		try {
			render();
		} finally {
			this.el = previous;
		}
	}

	/* --------------------------- chart appearance --------------------------- */

	/**
	 * Chart-level appearance is written into a managed comment block, so it
	 * follows the note. It is separate from the per-node source `style` editor
	 * below: explicit source styles always win over this layer.
	 */
	private appearanceSection(): void {
		const { store } = this.ctx;
		const allIds = store.doc.nodes.map((n) => n.id);
		const selected = store.selectedNodes;
		const ids = this.appearanceScope === "selected" ? selected : allIds;

		const head = this.el.createDiv({ cls: "pg-inspector-head pg-appearance-head" });
		head.createEl("h4", { text: t("图表外观") });
		if (store.managedStyleCount) head.createSpan({ cls: "pg-id", text: `${store.managedStyleCount} ${t("节点")}` });

		if (store.appearanceIssue) {
			const box = this.el.createDiv({ cls: "pg-appearance-issue" });
			box.createEl("p", { text: store.appearanceIssue });
			const row = box.createDiv({ cls: "pg-row" });
			this.button(row, t("重置外观"), () => store.resetAppearance());
			if (this.ctx.openSource) this.button(row, t("改用源码编辑"), this.ctx.openSource);
			return;
		}

		this.segmented(
			t("范围"),
			[
				["selected", t("选中节点")],
				["all", t("全部节点")],
			],
			this.appearanceScope,
			(v) => {
				this.appearanceScope = v;
				this.render();
			},
		);

		if (!ids.length) {
			this.hint(this.appearanceScope === "selected" ? t("先在画布上选中节点；或把范围切到「全部节点」。") : t("这张图还没有节点。"));
			return;
		}

		const overrides = sourceOverrides(store.doc, ids);
		const locked = new Set(overrides.filter(item => item.classDefs.length).map(item => item.id));
		const fillIds = ids.filter(id => !locked.has(id));
		const fillOf = (id: string): string | undefined => store.appearance?.entries[id]?.fill;
		const firstFill = fillOf(fillIds[0]);

		this.el.createDiv({ cls: "pg-label", text: t("填充（写回源码，随笔记保存）") });
		const swatches = this.el.createDiv({ cls: "pg-appearance-swatches" });
		for (const fill of APPEARANCE_FILLS) {
			const swatch = swatches.createEl("button", { cls: "pg-appearance-swatch", attr: { "aria-label": fill, title: fill } });
			swatch.setCssStyles({ background: fill });
			swatch.disabled = !fillIds.length;
			if (fillIds.length && fillIds.every(id => fillOf(id) === fill)) swatch.addClass("is-active");
			swatch.addEventListener("click", () => store.applyManagedStyle(ids, { fill }));
		}

		const fillField = this.field(t("自定义填充"));
		const fillPick = fillField.createEl("input", { type: "color", cls: "pg-appearance-picker" });
		fillPick.disabled = !fillIds.length;
		fillPick.value = firstFill ?? "#ffffff";
		fillPick.addEventListener("change", () => store.applyManagedStyle(ids, { fill: fillPick.value }));

		this.seriesField(fillIds);

		const actions = this.el.createDiv({ cls: "pg-row" });
		const clear = this.button(actions, this.appearanceScope === "all" ? t("清除全部外观") : t("清除所选外观"), () => {
			store.clearManaged(this.appearanceScope === "all" ? undefined : ids);
		});
		clear.disabled = !store.managedStyleCount;
		const reset = this.button(actions, t("恢复默认"), () => store.resetAppearance());
		reset.disabled = !store.managedStyleCount;

		this.sourceOverrideSection(overrides);
		this.hint(t("外观写成受管理的 Mermaid 注释块；不选节点时用「全部节点」批量应用。"));
	}

	/** Read-only report of hand-written style / classDef; never mixed into the editable palette. */
	private sourceOverrideSection(overrides: SourceOverride[]): void {
		if (!overrides.length) return;
		const details = this.el.createEl("details", { cls: "pg-source-overrides" });
		const summary = details.createEl("summary", { cls: "pg-source-overrides-summary" });
		summary.createSpan({ cls: "pg-source-overrides-title", text: t("源码覆盖") });
		summary.createSpan({ cls: "pg-source-overrides-count", text: `${overrides.length} ${t("个节点")}` });
		const names = overrides.slice(0, 3).map((o) => o.label).join("、");
		summary.createSpan({ cls: "pg-source-overrides-names", text: names + (overrides.length > 3 ? "…" : "") });
		summary.createSpan({ cls: "pg-source-overrides-flag", text: t("源码样式优先") });

		const body = details.createDiv({ cls: "pg-source-overrides-body" });
		body.createEl("p", {
			cls: "pg-hint",
			text: t("以下节点的填充由 Mermaid style / classDef 控制，图表外观预设不会覆盖。"),
		});
		for (const override of overrides) this.sourceOverrideRow(body, override);
	}

	private sourceOverrideRow(parent: HTMLElement, override: SourceOverride): void {
		const row = parent.createDiv({ cls: "pg-source-override" });
		const head = row.createDiv({ cls: "pg-source-override-head" });
		head.createSpan({ cls: "pg-source-override-name", text: override.label });
		if (override.label !== override.id) head.createSpan({ cls: "pg-source-override-id", text: override.id });
		if (override.style) {
			const line = row.createDiv({ cls: "pg-source-override-line" });
			line.createSpan({ cls: "pg-source-override-source", text: "style" });
			line.createSpan({ cls: "pg-source-override-value", text: override.style, attr: { title: override.style } });
		}
		for (const name of override.classDefs) {
			const line = row.createDiv({ cls: "pg-source-override-line" });
			line.createSpan({ cls: "pg-source-override-source", text: `classDef ${name}` });
			line.createSpan({ cls: "pg-source-override-value", text: t("存在源码覆盖（无法确定最终颜色）") });
		}
	}

	private seriesField(ids: string[]): void {
		const { store } = this.ctx;
		if (!this.seriesLoaded) {
			const current = store.appearance?.series;
			if (current) {
				this.seriesFirst = current.first;
				this.seriesLast = current.last;
				this.seriesStops = current.stops ? [...current.stops] : null;
			}
			this.seriesLoaded = true;
		}
		const box = this.el.createDiv({ cls: "pg-series" });
		const label = box.createDiv({ cls: "pg-label", text: t("色序列（首色 → 末色，OKLCH）") });
		label.setAttribute("aria-label", t("按选择顺序给节点分配离散颜色"));

		const inputs = box.createDiv({ cls: "pg-series-inputs" });
		const first = this.seriesInput(inputs, t("首色"), this.seriesFirst, (value) => {
			this.seriesFirst = value;
			if (this.seriesStops) {
				const stops = [...this.seriesStops];
				stops[0] = value;
				this.seriesStops = stops;
			}
			paint();
		});
		const last = this.seriesInput(inputs, t("末色"), this.seriesLast, (value) => {
			this.seriesLast = value;
			if (this.seriesStops) {
				const stops = [...this.seriesStops];
				stops[stops.length - 1] = value;
				this.seriesStops = stops;
			}
			paint();
		});
		this.hint(this.seriesStops
			? t("多色预设按整条色带采样：选 16 个节点时逐色使用原始色标，其它数量沿短色相路线插值，首尾色保留。")
			: t("两色序列按首色 → 末色沿短色相路线插值；多色预设会显示完整色带。"));

		const preview = box.createDiv({ cls: "pg-series-preview" });
		const paint = (): void => {
			preview.empty();
			const fallback = this.seriesStops?.length ?? 6;
			const count = ids.length || fallback;
			const colors = this.seriesStops
				? seriesColorsFromStops(this.seriesStops, count)
				: seriesColors(this.seriesFirst, this.seriesLast, count);
			for (const color of colors) {
				const cell = preview.createSpan({ cls: "pg-series-cell" });
				cell.setCssStyles({ background: color });
				cell.title = color;
			}
			if (!ids.length) preview.addClass("is-empty");
		};
		paint();

		const row = box.createDiv({ cls: "pg-row" });
		this.button(row, t("反转"), () => {
			if (this.seriesStops) {
				const reversed = reverseSeriesStops(this.seriesStops);
				this.seriesStops = reversed;
				this.seriesFirst = reversed[0];
				this.seriesLast = reversed[reversed.length - 1];
			} else {
				const next = reverseSeries(this.seriesFirst, this.seriesLast);
				this.seriesFirst = next.first;
				this.seriesLast = next.last;
			}
			first.value = this.seriesFirst;
			last.value = this.seriesLast;
			paint();
		});
		const apply = this.button(row, t("应用到") + " " + ids.length + " " + t("个节点"), () => {
			store.applySeries(ids, this.seriesFirst, this.seriesLast, this.seriesStops ?? undefined);
		}, "is-accent");

		const presets = [...BUILTIN_SERIES_PRESETS, ...this.seriesPresets];
		if (presets.length) {
			const chips = box.createDiv({ cls: "pg-series-presets" });
			for (const preset of presets) {
				const chip = chips.createDiv({ cls: "pg-preset-chip" });
				const stops = seriesPresetStops(preset);
				const solid = stops.length > 2;
				const title = solid
					? t("{0} 色 · {1} → {2}", stops.length, stops[0], stops[stops.length - 1])
					: preset.first + " → " + preset.last;
				const button = chip.createEl("button", { cls: "pg-preset-apply", text: preset.name, attr: { title } });
				button.setCssStyles({ background: solid ? hardStopGradient(stops) : "linear-gradient(90deg, " + preset.first + ", " + preset.last + ")" });
				button.addEventListener("click", () => {
					const picked = seriesPresetStops(preset);
					this.seriesStops = picked.length > 2 ? [...picked] : null;
					this.seriesFirst = picked[0] ?? preset.first;
					this.seriesLast = picked[picked.length - 1] ?? preset.last;
					first.value = this.seriesFirst;
					last.value = this.seriesLast;
					paint();
				});
				if (!BUILTIN_SERIES_PRESETS.some((p) => p.id === preset.id)) {
					this.button(chip, "×", () => {
						this.seriesPresets = this.seriesPresets.filter((p) => p.id !== preset.id);
						this.commitPresets();
						this.render();
					});
				}
			}
		}

		const saveRow = box.createDiv({ cls: "pg-row" });
		this.button(saveRow, t("保存为色序列预设"), () => {
			const fallback = this.seriesFirst + " → " + this.seriesLast;
			const stops = this.seriesStops && this.seriesStops.length > 2 ? [...this.seriesStops] : undefined;
			promptName(this.ctx.app, t("预设名称"), fallback, (name) => {
				this.seriesPresets = [...this.seriesPresets, { id: presetId(), name, first: this.seriesFirst, last: this.seriesLast, ...(stops ? { stops } : {}) }];
				this.commitPresets();
				this.render();
			});
		});
		this.button(saveRow, t("把当前填充存为颜色预设"), () => {
			const color = store.appearance?.entries[ids[0]]?.fill;
			if (!color) {
				new Notice(t("先给一个节点应用填充色，再存为预设。"));
				return;
			}
			promptName(this.ctx.app, t("预设名称"), color, (name) => {
				this.colorPresets = [...this.colorPresets, { id: presetId(), name, color }];
				this.commitPresets();
				this.render();
			});
		});
		if (this.colorPresets.length) {
			const chips = box.createDiv({ cls: "pg-color-presets pg-appearance-colors" });
			for (const preset of this.colorPresets) {
				const chip = chips.createDiv({ cls: "pg-preset-chip" });
				const button = chip.createEl("button", { cls: "pg-color-preset", attr: { title: preset.color, "aria-label": preset.name } });
				button.setCssStyles({ background: preset.color });
				button.addEventListener("click", () => store.applyManagedStyle(ids, { fill: preset.color }));
				this.button(chip, "×", () => {
					this.colorPresets = this.colorPresets.filter((p) => p.id !== preset.id);
					this.commitPresets();
					this.render();
				});
			}
		}

		apply.disabled = !ids.length;
	}
	private seriesInput(parent: HTMLElement, label: string, value: string, apply: (value: string) => void): HTMLInputElement {
		const wrapper = parent.createEl("label", { cls: "pg-series-input" });
		wrapper.createSpan({ text: label });
		const input = wrapper.createEl("input", { type: "color" });
		input.value = value;
		input.addEventListener("input", () => apply(input.value));
		return input;
	}

	private commitPresets(): void {
		this.presets?.onChange([...this.colorPresets], [...this.seriesPresets]);
	}

	/* -------------------------------- panels -------------------------------- */

	private renderEmpty(): void {
		this.heading(t("属性"));
		const doc = this.ctx.store.doc;
		const swimlane = isSwimlaneDoc(doc);
		this.hint(`${doc.nodes.length} ${t("节点")} · ${doc.edges.length} ${t("连线")} · ${doc.groups.length} ${swimlane ? t("泳道") : t("子图")}`);
		const tips = this.el.createEl("ul", { cls: "pg-tips" });
		for (const tip of [
			t("单击选中，Shift+单击 / Shift+拖框多选"),
			swimlane ? t("双击节点、连线或泳道标题直接改文字") : t("双击节点、连线或子图标题直接改文字"),
			t("从节点拖到另一个节点即可连线"),
			t("Tab 加子节点，Enter 加并列节点"),
			t("右键查看更多操作"),
		]) {
			tips.createEl("li", { text: tip });
		}
	}

	private renderNode(node: GraphNode): void {
		const ids = [node.id];
		this.heading(t("节点"), node.id);

		const label = this.textField(t("文字"), node.label, (value) => edit(this.ctx, (d) => ops.renameNode(d, node.id, value)));
		label.addEventListener("keydown", (event) => {
			if (event.key === "Enter") label.blur();
		});

		this.linkField(node);
		this.shapeField(ids, node.shape);
		this.styleFields(ids, node);
		this.nodeGroupFields(ids);
	}

	private renderMany(ids: string[]): void {
		this.heading(`${t("已选中")} ${ids.length} ${t("个节点")}`);
		const first = this.ctx.store.doc.nodes.find((n) => n.id === ids[0]);
		this.shapeField(ids, first?.shape ?? "rect");
		this.styleFields(ids, undefined);
		this.nodeGroupFields(ids);
		const row = this.el.createDiv({ cls: "pg-row" });
		this.button(row, t("删除所选"), () => edit(this.ctx, (d) => ops.removeNodes(d, ids), { kind: "none" }), "is-danger");
	}

	private nodeGroupFields(ids: string[]): void {
		const { doc } = this.ctx.store;
		const swimlane = isSwimlaneDoc(doc);
		this.button(this.el.createDiv({ cls: "pg-row" }), swimlane ? t("打包为泳道") : t("打包为子图"), () => packSelection(this.ctx, ids));
		if (doc.groups.length === 0) return;
		const parents = ids.map((id) => ops.groupsOf(doc, id)[0]?.id);
		const current = parents.every((parent) => parent === parents[0]) ? parents[0] ?? "" : null;
		this.groupDestination(swimlane ? t("移动到泳道") : t("移动到子图"), current, () => true, (target) =>
			editSubgraph(this.ctx, (draft) => ops.moveNodesToGroup(draft, ids, target)));
	}

	private groupDestination(label: string, current: string | null, valid: (id: string) => boolean, move: (target?: string) => boolean): void {
		const field = this.field(label);
		const select = field.createEl("select", { cls: "pg-input dropdown", attr: { "aria-label": label } });
		const { groups } = this.ctx.store.doc;
		if (current === null) select.createEl("option", { text: t("选择目标"), value: "", attr: { disabled: "" } });
		select.createEl("option", { text: t("图表顶层"), attr: { value: "" } });
		for (const group of groups) {
			if (!valid(group.id) && group.id !== current) continue;
			const path = [group.title];
			const seen = new Set([group.id]);
			let parent = groups.find((candidate) => candidate.id === group.parent);
			while (parent && !seen.has(parent.id)) {
				path.unshift(parent.title);
				seen.add(parent.id);
				const next = parent.parent;
				parent = groups.find((candidate) => candidate.id === next);
			}
			select.createEl("option", { text: `${path.join(" / ")} (${group.id})`, attr: { value: group.id } });
		}
		if (current === null) select.selectedIndex = 0;
		else select.value = current;
		select.addEventListener("change", () => {
			if (move(select.value || undefined)) return;
			if (current === null) select.selectedIndex = 0;
			else select.value = current;
		});
	}

	private renderEdge(key: number): void {
		const e = this.ctx.store.doc.edges.find((x) => x.key === key);
		if (!e) return;
		const name = (id: string): string => this.ctx.store.doc.nodes.find((n) => n.id === id)?.label ?? id;
		this.heading(t("连线"), `${name(e.from)} → ${name(e.to)}`);
		this.edgePreview(e);
		const label = this.textField(t("连线文字"), e.label ?? "", (value) => edit(this.ctx, (d) => ops.setEdgeLabel(d, key, value)));
		label.addEventListener("keydown", (event) => {
			if (event.key === "Enter") label.blur();
		});

		const styles: Array<[EdgeStyle, string, EdgeSampleSpec]> = [
			["solid", t("实线"), { style: "solid", arrow: true }],
			["dashed", t("虚线"), { style: "dashed", arrow: true }],
			["thick", t("粗线"), { style: "thick", arrow: true }],
		];
		this.sampleSegmented(t("线型"), styles, e.style, (v) => edit(this.ctx, (d) => ops.setEdgeStyle(d, key, v)));
		const head: ops.EdgeHead = e.arrow ? "arrow" : e.head === "cross" ? "cross" : e.head === "circle" ? "circle" : "none";
		this.sampleSegmented(
			t("端点"),
			[
				["arrow", t("箭头"), { style: "solid", arrow: true }],
				["cross", t("叉端"), { style: "solid", arrow: false, head: "cross" }],
				["circle", t("圆端"), { style: "solid", arrow: false, head: "circle" }],
				["none", t("无"), { style: "solid", arrow: false }],
			],
			head,
			(v) => edit(this.ctx, (d) => ops.setEdgeHead(d, key, v as ops.EdgeHead)),
		);
		if (head !== "none") {
			this.segmented(
				t("方向"),
				[
					["one", t("单向")],
					["both", t("双向")],
				],
				e.bidirectional ? "both" : "one",
				(v) => edit(this.ctx, (d) => ops.setEdgeBidirectional(d, key, v === "both")),
			);
		}
		this.edgeColorField(e, key);

		const row = this.el.createDiv({ cls: "pg-row" });
		this.button(row, t("反转方向"), () => edit(this.ctx, (d) => ops.reverseEdge(d, key)));
		this.button(row, t("删除连线"), () => edit(this.ctx, (d) => ops.removeEdges(d, [key]), { kind: "none" }), "is-danger");
	}

	/** One visible summary of the whole edge: colour, dash, width, head and direction. */
	private edgePreview(e: GraphEdge): void {
		const colour = effectiveEdgeColor(e);
		const box = this.el.createDiv({ cls: "pg-edge-preview" });
		const sample = edgeSample({ style: e.style, arrow: e.arrow, bidirectional: e.bidirectional, head: e.head });
		if (colour) sample.style.color = colour;
		box.appendChild(sample);
		const text = box.createDiv({ cls: "pg-edge-preview-text" });
		const styleName = e.style === "dashed" ? t("虚线") : e.style === "thick" ? t("粗线") : t("实线");
		const headName = e.arrow ? t("箭头") : e.head === "cross" ? t("叉端") : e.head === "circle" ? t("圆端") : t("无端点");
		const direction = e.bidirectional ? ` · ${t("双向")}` : "";
		text.createSpan({ cls: "pg-edge-preview-title", text: `${styleName} · ${headName}${direction}` });
		text.createSpan({
			cls: "pg-edge-preview-color",
			text: e.color ? `${t("自定义")} · ${colour}` : e.sourceColor ? `${t("源样式")} · ${e.sourceColor}` : t("默认颜色"),
		});
	}

	/** Colour is optional: unset = default, source = hand-written linkStyle, custom = managed override. */
	private edgeColorField(e: GraphEdge, key: number): void {
		const effective = effectiveEdgeColor(e);
		const wrapper = this.field(t("连线颜色"));
		const row = wrapper.createDiv({ cls: "pg-color-line" });
		if (!effective) row.addClass("is-unset");
		const swatch = row.createSpan({ cls: "pg-color-swatch" });
		swatch.setCssStyles({ background: effective ?? "var(--background-modifier-border)" });
		swatch.title = effective ?? t("默认");
		swatch.setAttribute("aria-hidden", "true");
		const value = row.createSpan({ cls: "pg-color-value", text: effective ?? t("默认") });
		if (e.color) value.setText(`${t("自定义")} · ${effective ?? t("默认")}`);
		else if (e.sourceColor) value.setText(`${t("源样式")} · ${e.sourceColor}`);
		if (effective && !cssColorToHex(effective)) {
			row.createSpan({ cls: "pg-color-note", text: t("源码颜色") });
		}

		const presets = wrapper.createDiv({ cls: "pg-color-presets" });
		const makePreset = (colour: string | undefined, title: string): void => {
			const active = colour ? cssColorToHex(effective) === colour : !effective;
			const button = presets.createEl("button", {
				cls: `pg-color-preset${active ? " is-active" : ""}`,
				attr: { "aria-label": title, title },
			});
			button.setCssStyles({ background: colour ?? "var(--background-primary)" });
			if (!colour) button.addClass("is-default");
			button.addEventListener("click", () => edit(this.ctx, (d) => ops.setEdgeColor(d, key, colour)));
		};
		makePreset(undefined, t("默认颜色"));
		for (const [label, colour] of [
			[t("红"), "#e03131"],
			[t("蓝"), "#1971c2"],
			[t("绿"), "#2f9e44"],
			[t("橙"), "#e67700"],
			[t("紫"), "#7048e8"],
			[t("灰"), "#868e96"],
		] as Array<[string, string]>) {
			makePreset(colour, label);
		}

		const custom = wrapper.createEl("label", { cls: "pg-color-pick" });
		custom.createSpan({ text: t("自定义") });
		const input = custom.createEl("input", { type: "color" });
		input.value = cssColorToHex(effective) ?? "#868e96";
		input.title = effective ?? t("默认");
		input.addEventListener("change", () => edit(this.ctx, (d) => ops.setEdgeColor(d, key, input.value)));

		const actions = wrapper.createDiv({ cls: "pg-row" });
		const reset = this.button(actions, e.sourceColor ? t("恢复源样式") : t("恢复默认"), () =>
			edit(this.ctx, (d) => ops.setEdgeColor(d, key, undefined)),
		);
		reset.disabled = !e.color;
		if (e.sourceColor && !e.color) this.hint(t("颜色来自源码 linkStyle；选择新颜色会新增覆盖，恢复后回到源样式。"));
		else if (effective && !cssColorToHex(effective)) this.hint(t("这段源码颜色无法精确转成取色器格式；色块显示的是实际颜色。"));
	}

	private renderGroup(id: string): void {
		const g = this.ctx.store.doc.groups.find((x) => x.id === id);
		if (!g) return;
		const swimlane = isSwimlaneDoc(this.ctx.store.doc);
		this.heading(swimlane ? (g.parent ? t("子泳道") : t("泳道")) : t("子图"), g.id);
		this.textField(t("标题"), g.title, (value) => editSubgraph(this.ctx, (d) => ops.renameGroup(d, id, value)));
		if (swimlane) {
			this.button(this.el.createDiv({ cls: "pg-row" }), t("在此泳道新建节点"), () => addLaneNode(this.ctx, id));
		} else {
			const directionLabel = t("子图方向");
			const direction = this.field(directionLabel).createEl("select", { cls: "pg-input dropdown", attr: { "aria-label": directionLabel } });
			for (const [value, label] of [["", t("继承外层方向")], ["TB", t("从上到下")], ["LR", t("从左到右")], ["BT", t("从下到上")], ["RL", t("从右到左")]]) {
				direction.createEl("option", { text: label, attr: { value } });
			}
			direction.value = g.direction ?? "";
			direction.addEventListener("change", () => {
				if (!editSubgraph(this.ctx, (d) => ops.setGroupDirection(d, id, direction.value))) direction.value = g.direction ?? "";
			});
		}
		this.groupDestination(swimlane ? t("移动泳道到") : t("移动子图到"), g.parent ?? "", (target) => ops.canMoveSubgraph(this.ctx.store.doc, id, target), (target) =>
			editSubgraph(this.ctx, (d) => ops.moveSubgraph(d, id, target)));
		const children = this.ctx.store.doc.groups.filter((group) => group.parent === id);
		this.hint(`${g.members.length + children.length} ${t("个成员")}`);
		if (children.length) {
			const childRow = this.el.createDiv({ cls: "pg-row" });
			for (const child of children) {
				this.button(childRow, child.title, () => this.ctx.store.select({ kind: "group", id: child.id }));
			}
		}
		const row = this.el.createDiv({ cls: "pg-row" });
		this.button(row, t("选中成员"), () => {
			const ids = g.members.filter((m) => this.ctx.store.doc.nodes.some((n) => n.id === m));
			if (ids.length) this.ctx.store.select({ kind: "nodes", ids });
		});
		this.button(row, swimlane ? t("取消泳道") : t("取消子图"), () => editSubgraph(this.ctx, (d) => ops.unpackSubgraph(d, id) && { kind: "none" }), "is-danger");
	}
	/* -------------------------------- fields -------------------------------- */

	private shapeField(ids: string[], current: Shape): void {
		const field = this.field(t("形状"));
		const select = field.createEl("select", { cls: "pg-input dropdown" });
		for (const item of SHAPES) select.createEl("option", { value: item.shape, text: item.label });
		select.value = current;
		select.addEventListener("change", () => edit(this.ctx, (d) => ops.setShape(d, ids, select.value as Shape)));
	}

	private styleFields(ids: string[], node: GraphNode | undefined): void {
		this.el.createDiv({ cls: "pg-label", text: t("配色") });
		const palette = this.el.createDiv({ cls: "pg-palette" });
		for (const p of PALETTES) {
			const swatch = palette.createEl("button", { cls: "pg-swatch", attr: { "aria-label": p.name, title: p.name } });
			swatch.setCssStyles({ background: p.fill, borderColor: p.stroke });
			if (node?.style?.fill === p.fill && node.style.stroke === p.stroke) swatch.addClass("is-active");
			swatch.addEventListener("click", () =>
				edit(this.ctx, (d) => ops.setNodeStyle(d, ids, { fill: p.fill, stroke: p.stroke, color: p.color, strokeWidth: 1.5 })),
			);
		}
		const style = node?.style ?? {};
		const colors = this.el.createDiv({ cls: "pg-colors" });
		this.colorField(colors, t("填充"), style.fill, "#ffffff", (v) => edit(this.ctx, (d) => ops.setNodeStyle(d, ids, { fill: v })));
		this.colorField(colors, t("描边"), style.stroke, "#868e96", (v) => edit(this.ctx, (d) => ops.setNodeStyle(d, ids, { stroke: v })));
		this.colorField(colors, t("文字"), style.color, "#1f1f1f", (v) => edit(this.ctx, (d) => ops.setNodeStyle(d, ids, { color: v })));

		const width = this.field(t("线宽")).createEl("input", { cls: "pg-input", type: "number", attr: { min: "0.5", max: "8", step: "0.5" } });
		width.value = String(style.strokeWidth ?? 1);
		width.addEventListener("change", () => edit(this.ctx, (d) => ops.setNodeStyle(d, ids, { strokeWidth: Number(width.value) || undefined })));

		const row = this.el.createDiv({ cls: "pg-row" });
		const label = row.createEl("label", { cls: "pg-check" });
		const dash = label.createEl("input", { type: "checkbox" });
		dash.checked = Boolean(style.dashed);
		label.createSpan({ text: t("虚线边框") });
		dash.addEventListener("change", () => edit(this.ctx, (d) => ops.setNodeStyle(d, ids, { dashed: dash.checked })));
		this.button(row, t("清除样式"), () => edit(this.ctx, (d) => ops.clearNodeStyle(d, ids)));
	}

	/** Native Obsidian internal link: node text equals the note name, plus `internal-link`. */
	private linkField(node: GraphNode): void {
		const field = this.field(t("笔记链接（原生）"));
		const { app } = this.ctx;
		if (node.classes?.includes("internal-link")) {
			const chip = field.createDiv({ cls: "pg-link-chip" });
			const file = app.metadataCache.getFirstLinkpathDest(node.label, "");
			chip.createSpan({ cls: "pg-link-target", text: file ? node.label : `⚠ ${node.label}` });
			this.button(chip, t("打开"), () => void app.workspace.openLinkText(node.label, "", "tab"));
			this.button(chip, t("移除"), () => edit(this.ctx, (d) => ops.clearNodeLink(d, node.id)));
			this.hint(file ? t("点击时按笔记名解析；给笔记改名会断开这条链接。") : t("⚠ 未找到同名笔记（点击会新建）"));
			return;
		}
		const row = field.createDiv({ cls: "pg-row" });
		this.button(row, t("链接到笔记…"), () =>
			new NotePicker(app, (file) => edit(this.ctx, (d) => ops.setNodeLink(d, node.id, file.basename))).open(),
		);
		const same = app.metadataCache.getFirstLinkpathDest(node.label, "");
		if (same) this.button(row, t("按当前文字链接"), () => edit(this.ctx, (d) => ops.setNodeLink(d, node.id, node.label)), "is-accent");
		field.createEl("p", { cls: "pg-hint", text: t("原生内链要求节点文字与笔记名完全一致。") });
	}

	/* ------------------------------- primitives ------------------------------ */

	private heading(title: string, sub?: string): void {
		const head = this.el.createDiv({ cls: "pg-inspector-head" });
		head.createEl("h4", { text: title });
		if (sub) head.createSpan({ cls: "pg-id", text: sub });
	}

	private hint(text: string): void {
		this.el.createEl("p", { cls: "pg-hint", text });
	}

	private field(label: string): HTMLElement {
		const wrapper = this.el.createDiv({ cls: "pg-field" });
		wrapper.createDiv({ cls: "pg-label", text: label });
		return wrapper;
	}

	private textField(label: string, value: string, commit: (value: string) => void): HTMLInputElement {
		const input = this.field(label).createEl("input", { cls: "pg-input", type: "text" });
		input.value = value;
		// Commit on blur/Enter; re-render is deferred until the field is left.
		input.addEventListener("change", () => commit(input.value));
		input.addEventListener("blur", () => window.setTimeout(() => this.render(), 0));
		return input;
	}

	private segmented<T extends string>(label: string, options: Array<[T, string]>, value: string, pick: (value: T) => void): void {
		const bar = this.field(label).createDiv({ cls: "pg-segmented" });
		for (const [v, text] of options) {
			const b = bar.createEl("button", { cls: "pg-seg", text });
			if (v === value) b.addClass("is-active");
			b.addEventListener("click", () => pick(v));
		}
	}

	/** Segmented control with real SVG line samples, matching the drag menu. */
	private sampleSegmented<T extends string>(
		label: string,
		options: Array<[T, string, EdgeSampleSpec]>,
		value: string,
		pick: (value: T) => void,
	): void {
		const bar = this.field(label).createDiv({ cls: "pg-segmented pg-segmented-samples" });
		for (const [v, text, sample] of options) {
			const b = bar.createEl("button", { cls: "pg-seg pg-seg-sample", attr: { "aria-label": text, title: text } });
			b.appendChild(edgeSample(sample));
			b.createSpan({ cls: "pg-seg-label", text });
			if (v === value) b.addClass("is-active");
			b.addEventListener("click", () => pick(v));
		}
	}

	private colorField(parent: HTMLElement, label: string, value: string | undefined, fallback: string, apply: (v: string) => void): void {
		const wrapper = parent.createEl("label", { cls: "pg-color" });
		wrapper.createSpan({ text: label });
		const input = wrapper.createEl("input", { type: "color" });
		input.value = cssColorToHex(value) ?? fallback;
		if (!value) wrapper.addClass("is-unset");
		input.addEventListener("change", () => apply(input.value));
	}

	private button(parent: HTMLElement, text: string, onClick: () => void, cls = ""): HTMLButtonElement {
		const b = parent.createEl("button", { cls: `pg-mini ${cls}`.trim(), text });
		b.addEventListener("click", onClick);
		return b;
	}
}

/** Fuzzy picker over every Markdown note. */
class NotePicker extends FuzzySuggestModal<TFile> {
	constructor(
		app: App,
		private readonly onChoose: (file: TFile) => void,
	) {
		super(app);
		this.setPlaceholder(t("选择要链接到的笔记…"));
	}

	getItems(): TFile[] {
		return this.app.vault.getMarkdownFiles();
	}

	getItemText(file: TFile): string {
		return file.path;
	}

	onChooseItem(file: TFile): void {
		this.onChoose(file);
	}
}
