/**
 * 模板画廊 2.0（两级交互）：
 *  - 一级：按工作方式展示图表语法，醒目标注【✦ 可视化】兼容标签，支持按编辑能力筛选与搜索；
 *  - 二级：点入某个语法后展示精选通用模板（源自官方 examples 精简），按当前插件语言插入中文或英文源码。
 * 渲染失败或当前 Pele 不支持的模板会被标记并禁用插入。
 */

import { Modal, setIcon, type App } from "obsidian";
import { clearEditorAppearance, decorateEditorSkin } from "./appearance";
import { editModeOf, type EditMode } from "./editCapability";
import type { Pele } from "./editor/canvas";
import { GALLERY2, GALLERY_CATS, resolveTemplateSource, type GalleryItem, type TemplateVariant } from "./gallery2";
import { t } from "./i18n";
import { mountSvg } from "./mountSvg";
import { supportsSource } from "./validate";

/** Unique id prefix per thumbnail: many SVGs on one page must not share gradient / marker ids. */
let thumbSeq = 0;

export interface TemplatePick {
	source: string;
	flowchart: boolean;
}

export interface TemplatesModalLayout {
	sizeRatio?: { width?: number; height?: number };
	onResize?: (width: number, height: number) => void;
}

type CapabilityFilter = "all" | "visual" | "source";

export class TemplatesModal extends Modal {
	private cards: Array<{ item: GalleryItem; mode: EditMode; el: HTMLElement }> = [];
	private sections: Array<{ cat: string; el: HTMLElement; grid: HTMLElement }> = [];
	private activeSyntax: GalleryItem | null = null;
	private searchQuery = "";
	private filterMode: CapabilityFilter = "all";

	constructor(
		app: App,
		private readonly pele: Pele | null,
		private readonly onPick: (pick: TemplatePick) => void,
		private readonly layout: TemplatesModalLayout = {},
	) {
		super(app);
	}

	onOpen(): void {
		this.modalEl.addClass("pg-tpl-modal");
		decorateEditorSkin(this.modalEl);
		this.applySize();
		this.installResizer();
		this.activeSyntax = null;
		this.searchQuery = "";
		this.filterMode = "all";
		this.renderView();
	}

	private renderView(): void {
		this.contentEl.empty();
		this.cards = [];
		this.sections = [];
		if (this.activeSyntax) {
			this.renderLevel2(this.activeSyntax);
			return;
		}
		this.renderLevel1();
	}

	private renderLevel1(): void {
		const head = this.contentEl.createDiv({ cls: "pg-tpl-head" });
		head.createEl("h3", { text: t("插入模板") });
		head.createEl("p", {
			cls: "pg-tpl-sub",
			text: t("先选图表语法（带星标支持可视化编辑），再选具体通用模板。"),
		});

		const toolbar = this.contentEl.createDiv({ cls: "pg-tpl-toolbar" });
		const search = toolbar.createEl("input", {
			cls: "pg-tpl-search",
			type: "search",
			placeholder: t("搜索：语法 / 模板名 / 用途标签"),
			value: this.searchQuery,
		});
		search.addEventListener("input", () => {
			this.searchQuery = search.value;
			this.applyFilter();
		});

		const filters = toolbar.createDiv({ cls: "pg-tpl-filters", attr: { role: "group" } });
		const filterOptions: Array<{ id: CapabilityFilter; label: string; star?: boolean }> = [
			{ id: "all", label: t("全部") },
			{ id: "visual", label: t("可视化编辑"), star: true },
			{ id: "source", label: t("仅源码") },
		];
		for (const opt of filterOptions) {
			const btn = filters.createEl("button", {
				cls: `pg-tpl-filter${this.filterMode === opt.id ? " is-active" : ""}`,
				attr: { type: "button", "aria-pressed": String(this.filterMode === opt.id) },
			});
			if (opt.star) {
				const star = btn.createSpan({ cls: "pg-tpl-star" });
				setIcon(star, "sparkles");
			}
			btn.createSpan({ text: opt.label });
			btn.addEventListener("click", () => {
				this.filterMode = opt.id;
				for (const child of Array.from(filters.querySelectorAll("button"))) {
					child.removeClass("is-active");
					child.setAttribute("aria-pressed", "false");
				}
				btn.addClass("is-active");
				btn.setAttribute("aria-pressed", "true");
				this.applyFilter();
			});
		}

		for (const cat of GALLERY_CATS) {
			const heading = this.contentEl.createDiv({ cls: "pg-tpl-section-head" });
			heading.createEl("span", { cls: "pg-tpl-section-title", text: t(cat.title) });
			heading.createEl("span", { cls: "pg-tpl-section-hint", text: t(cat.hint) });
			const grid = this.contentEl.createDiv({ cls: "pg-tpl-grid" });
			this.sections.push({ cat: cat.id, el: heading, grid });
			for (const item of GALLERY2.filter((g) => g.cat === cat.id)) {
				const source = resolveTemplateSource(item);
				const mode = editModeOf(source);
				this.cards.push({ item, mode, el: this.syntaxCard(grid, item, source, mode) });
			}
		}
		this.applyFilter();
		search.focus();
	}

	private renderLevel2(item: GalleryItem): void {
		const source = resolveTemplateSource(item);
		const mode = editModeOf(source);
		const head = this.contentEl.createDiv({ cls: "pg-tpl-level2-head" });
		const back = head.createEl("button", { cls: "pg-tpl-back", attr: { type: "button" } });
		const backIcon = back.createSpan({ cls: "pg-tpl-back-icon" });
		setIcon(backIcon, "arrow-left");
		back.createSpan({ text: t("返回语法列表") });
		back.addEventListener("click", () => {
			this.activeSyntax = null;
			this.renderView();
		});

		const titleRow = head.createDiv({ cls: "pg-tpl-level2-title" });
		titleRow.createEl("h3", { text: `${t(item.name)} · ${item.type}` });
		this.appendModeBadge(titleRow, mode);
		head.createEl("p", {
			cls: "pg-tpl-sub",
			text: `${t(item.desc)} (${item.variants.length} ${t("个模板可用")})`,
		});

		const grid = this.contentEl.createDiv({ cls: "pg-tpl-grid pg-tpl-variants-grid" });
		for (const variant of item.variants) {
			this.variantCard(grid, item, variant);
		}
	}

	private syntaxCard(grid: HTMLElement, item: GalleryItem, source: string, mode: EditMode): HTMLElement {
		const card = grid.createDiv({ cls: "pg-tpl-card" });
		card.dataset.cat = item.cat;
		card.dataset.mode = mode;
		const thumb = card.createDiv({ cls: "pg-tpl-thumb" });
		const meta = card.createDiv({ cls: "pg-tpl-meta" });
		const titleRow = meta.createDiv({ cls: "pg-tpl-name-row" });
		titleRow.createEl("strong", { cls: "pg-tpl-name", text: t(item.name) });
		titleRow.createEl("span", { cls: "pg-tpl-count", text: `${item.variants.length} ${t("个模板")}` });
		meta.createEl("span", { cls: "pg-tpl-type", text: item.type });
		meta.createEl("p", { cls: "pg-tpl-desc", text: t(item.desc) });
		const badges = meta.createDiv({ cls: "pg-tpl-badges" });
		this.appendModeBadge(badges, mode);
		badges.createEl("span", { cls: "pg-tpl-tag", text: t(item.tag) });

		if (supportsSource(source) === false) {
			card.addClass("is-bad");
			meta.createEl("span", { cls: "pg-tpl-cap", text: t("当前 Pele 不支持") });
			card.title = `${t("当前 Pele 不支持")} ${item.type}`;
		}
		void this.fill(thumb, card, source);
		card.addEventListener("click", () => {
			if (card.hasClass("is-bad")) return;
			this.activeSyntax = item;
			this.renderView();
		});
		return card;
	}

	private variantCard(grid: HTMLElement, item: GalleryItem, variant: TemplateVariant): HTMLElement {
		const source = resolveTemplateSource(variant);
		const mode = editModeOf(source);
		const card = grid.createDiv({ cls: "pg-tpl-card is-variant" });
		card.dataset.mode = mode;
		const thumb = card.createDiv({ cls: "pg-tpl-thumb" });
		const meta = card.createDiv({ cls: "pg-tpl-meta" });
		meta.createEl("strong", { cls: "pg-tpl-name", text: t(variant.name) });
		meta.createEl("span", { cls: "pg-tpl-type", text: item.type });
		meta.createEl("p", { cls: "pg-tpl-desc", text: t(variant.desc) });
		const badges = meta.createDiv({ cls: "pg-tpl-badges" });
		this.appendModeBadge(badges, mode);
		badges.createEl("span", { cls: "pg-tpl-tag", text: t(variant.tag) });

		if (supportsSource(source) === false) {
			card.addClass("is-bad");
			meta.createEl("span", { cls: "pg-tpl-cap", text: t("当前 Pele 不支持") });
			card.title = `${t("当前 Pele 不支持")} ${item.type}`;
		}
		void this.fill(thumb, card, source);
		card.addEventListener("click", () => {
			if (card.hasClass("is-bad")) return;
			this.onPick({ source, flowchart: item.type.startsWith("flowchart") });
			this.close();
		});
		return card;
	}

	private appendModeBadge(parent: HTMLElement, mode: EditMode): void {
		const isVisual = mode === "structure" || mode === "form";
		const modeText = mode === "structure" ? t("可视化 · 结构") : mode === "form" ? t("可视化 · 表单") : t("仅源码");
		const badge = parent.createEl("span", {
			cls: `pg-tpl-mode is-${mode}${isVisual ? " is-visual" : ""}`,
			attr: {
				title:
					mode === "structure"
						? t("插入后点铅笔可进结构编辑器")
						: mode === "form"
							? t("插入后点铅笔可进表单编辑器")
							: t("暂无专用编辑器，插入后直接改源码"),
			},
		});
		if (isVisual) {
			const star = badge.createSpan({ cls: "pg-tpl-star" });
			setIcon(star, "sparkles");
		}
		badge.createSpan({ text: modeText });
	}

	/** 插入前的自检：渲染不了就标出来，并且不让点。 */
	private async fill(thumb: HTMLElement, card: HTMLElement, source: string): Promise<void> {
		const pele = this.pele ?? (await this.loadPele());
		if (!pele) {
			setIcon(thumb.createDiv({ cls: "pg-tpl-fallback" }), "image-off");
			return;
		}
		try {
			const rendered = pele.render(source, { idPrefix: `pg-tpl-${++thumbSeq}` });
			const holder = thumb.createDiv({ cls: "pg-tpl-svg" });
			mountSvg(holder, rendered.svg);
		} catch (err) {
			card.addClass("is-bad");
			card.title = `这条模板渲染失败：${err instanceof Error ? err.message : String(err)}`;
			setIcon(thumb.createDiv({ cls: "pg-tpl-fallback" }), "alert-triangle");
		}
	}

	private applyFilter(): void {
		const q = this.searchQuery.trim().toLowerCase();
		for (const { item, mode, el } of this.cards) {
			const modeMatch =
				this.filterMode === "all" ||
				(this.filterMode === "visual" && (mode === "structure" || mode === "form")) ||
				(this.filterMode === "source" && mode === "source");
			const variantText = item.variants
				.map((v) => `${v.name} ${t(v.name)} ${v.desc} ${t(v.desc)} ${v.tag} ${t(v.tag)}`)
				.join(" ");
			const hay = `${item.name} ${t(item.name)} ${item.type} ${item.desc} ${t(item.desc)} ${item.tag} ${t(item.tag)} ${item.cat} ${variantText}`.toLowerCase();
			const queryMatch = q.length === 0 || hay.includes(q);
			el.toggleClass("is-hidden", !(modeMatch && queryMatch));
		}
		for (const section of this.sections) {
			const any = this.cards.some(
				({ item, el }) => item.cat === section.cat && !el.hasClass("is-hidden"),
			);
			section.el.toggleClass("is-hidden", !any);
			section.grid.toggleClass("is-hidden", !any);
		}
	}

	/** 记忆的是视口比例；窄窗口上忽略比例，避免弹窗被压得放不下画廊。 */
	private applySize(): void {
		const vw = window.innerWidth;
		const vh = window.innerHeight;
		const ratio = this.layout.sizeRatio;
		const rw = ratio?.width && ratio.width > 0.25 && ratio.width <= 1 ? ratio.width : null;
		const rh = ratio?.height && ratio.height > 0.25 && ratio.height <= 1 ? ratio.height : null;
		const w = vw >= 900 && rw ? `${Math.round(vw * rw)}px` : "min(1180px, 94vw)";
		const h = vh >= 700 && rh ? `${Math.round(vh * rh)}px` : "min(820px, 88vh)";
		this.modalEl.setCssStyles({ width: w, height: h });
	}

	private installResizer(): void {
		const handle = this.modalEl.createDiv({ cls: "pg-resizer", attr: { "aria-label": t("拖动调整大小") } });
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
				const next = this.modalEl.getBoundingClientRect();
				this.layout.onResize?.(next.width / window.innerWidth, next.height / window.innerHeight);
			};
			document.body.addClass("pg-resizing");
			window.addEventListener("pointermove", onMove);
			window.addEventListener("pointerup", onUp);
		});
	}

	private async loadPele(): Promise<Pele | null> {
		const win = window as unknown as { pele?: Pele; loadMermaid?: () => Promise<unknown> };
		if (win.pele) return win.pele;
		try {
			await win.loadMermaid?.();
		} catch {
			return null;
		}
		return win.pele ?? null;
	}

	onClose(): void {
		clearEditorAppearance(this.modalEl);
		this.contentEl.empty();
	}
}
