/**
 * 模板画廊 2.0：按「高频工作方式 / 决策和复盘 / 工程产品数据 / 策略与专门图」分组。
 *
 * 每张卡片显示：Pele 实时缩略图 + 说明性短句 + 图表类型 + 用途标签。
 * 点击后：流程图类替换画布内容（可继续可视化编辑）；其余类型以源码插入笔记光标处。
 * 渲染失败的模板会被标记并禁用插入 —— 相当于插入前的语法自检。
 */

import { mountSvg } from "./mountSvg";
import { Modal, setIcon, type App } from "obsidian";
import { clearEditorAppearance, decorateEditorSkin } from "./appearance";
import { GALLERY2, GALLERY_CATS, type GalleryItem } from "./gallery2";
import { editModeOf } from "./editCapability";
import { supportsSource } from "./validate";
import type { Pele } from "./editor/canvas";
import { t } from "./i18n";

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

export class TemplatesModal extends Modal {
	private cards: Array<{ item: GalleryItem; el: HTMLElement }> = [];
	private sections: Array<{ cat: string; el: HTMLElement; grid: HTMLElement }> = [];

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
		this.contentEl.empty();
		this.cards = [];
		this.sections = [];

		const head = this.contentEl.createDiv({ cls: "pg-tpl-head" });
		head.createEl("h3", { text: t("插入模板") });
		head.createEl("p", {
			cls: "pg-tpl-sub",
			text: t("按工作方式挑选；标记说明插入后点铅笔会进入哪种编辑：结构 / 表单 / 源码。"),
		});

		const search = this.contentEl.createEl("input", {
			cls: "pg-tpl-search",
			type: "search",
			placeholder: t("搜索：模板名 / 类型 / 用途标签"),
		});
		search.addEventListener("input", () => this.filter(search.value));
		search.focus();

		for (const cat of GALLERY_CATS) {
			const heading = this.contentEl.createDiv({ cls: "pg-tpl-section-head" });
			heading.createEl("span", { cls: "pg-tpl-section-title", text: cat.title });
			heading.createEl("span", { cls: "pg-tpl-section-hint", text: cat.hint });
			const grid = this.contentEl.createDiv({ cls: "pg-tpl-grid" });
			this.sections.push({ cat: cat.id, el: heading, grid });
			for (const item of GALLERY2.filter((g) => g.cat === cat.id)) {
				this.cards.push({ item, el: this.card(grid, item) });
			}
		}
	}

	private card(grid: HTMLElement, item: GalleryItem): HTMLElement {
		const card = grid.createDiv({ cls: "pg-tpl-card" });
		card.dataset.cat = item.cat;
		const thumb = card.createDiv({ cls: "pg-tpl-thumb" });
		const meta = card.createDiv({ cls: "pg-tpl-meta" });
		meta.createEl("strong", { cls: "pg-tpl-name", text: item.name });
		meta.createEl("span", { cls: "pg-tpl-type", text: item.type });
		meta.createEl("p", { cls: "pg-tpl-desc", text: item.desc });
		const badges = meta.createDiv({ cls: "pg-tpl-badges" });
		badges.createEl("span", { cls: "pg-tpl-tag", text: item.tag });
		const mode = editModeOf(item.source);
		card.dataset.mode = mode;
		const modeText = mode === "structure" ? t("结构编辑") : mode === "form" ? t("表单编辑") : t("源码编辑");
		badges.createEl("span", {
			cls: `pg-tpl-mode is-${mode}`,
			text: modeText,
			attr: { title: mode === "structure" ? t("插入后点铅笔可进结构编辑器") : mode === "form" ? t("插入后点铅笔可进表单编辑器") : t("暂无专用编辑器，插入后直接改源码") },
		});
		// 能力矩阵由 Pele 自己回答：换一台 Obsidian 版本、少了某类图，这里会先知道
		if (supportsSource(item.source) === false) {
			card.addClass("is-bad");
			meta.createEl("span", { cls: "pg-tpl-cap", text: "当前 Pele 不支持" });
			card.title = `当前 Obsidian 的 Pele 不支持 ${item.type}`;
		}
		void this.fill(thumb, card, item.source);
		card.addEventListener("click", () => {
			if (card.hasClass("is-bad")) return;
			this.onPick({ source: item.source, flowchart: item.type.startsWith("flowchart") });
			this.close();
		});
		return card;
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

	private filter(raw: string): void {
		const q = raw.trim().toLowerCase();
		for (const { item, el } of this.cards) {
			const hay = `${item.name} ${item.type} ${item.desc} ${item.tag} ${item.cat}`.toLowerCase();
			el.toggleClass("is-hidden", q.length > 0 && !hay.includes(q));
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