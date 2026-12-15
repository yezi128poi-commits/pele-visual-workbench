// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { capabilityFor } from "../src/editCapability";
import { GALLERY2, GALLERY_CATS } from "../src/gallery2";
import { setLang, t } from "../src/i18n";
import { TemplatesModal, type TemplatePick } from "../src/templatesModal";
import { installDomHelpers } from "./domHelpers";

beforeAll(installDomHelpers);

afterEach(() => {
	setLang("zh");
	document.body.replaceChildren();
	vi.restoreAllMocks();
});

function mountModal(onPick: (pick: TemplatePick) => void = () => {}) {
	const root = document.body.createDiv();
	const content = root.createDiv();
	const title = root.createDiv();
	const render = vi.fn(() => ({ svg: '<svg class="pele"></svg>' }));
	const modal = new TemplatesModal({} as never, { render } as never, onPick);
	Object.assign(modal, { modalEl: root, contentEl: content, titleEl: title });
	modal.onOpen();
	return { modal, root, render };
}

describe("TemplatesModal two-level board & i18n", () => {
	it("keeps every curated zh/en variant at full edit capability for visualizable syntaxes", () => {
		for (const item of GALLERY2) {
			const baseMode = capabilityFor(item.source).mode;
			for (const variant of item.variants) {
				const zhCap = capabilityFor(variant.source);
				const enCap = capabilityFor(variant.sourceEn);
				expect(zhCap.mode, `${item.type}/${variant.id} zh`).toBe(baseMode);
				expect(enCap.mode, `${item.type}/${variant.id} en`).toBe(baseMode);
				if (baseMode !== "source") {
					expect(zhCap.safety, `${item.type}/${variant.id} zh`).toBe("full");
					expect(enCap.safety, `${item.type}/${variant.id} en`).toBe("full");
				}
			}
		}
	});

	it("shows level-1 syntaxes with star visual badges, filters by capability, and searches variants", () => {
		const { modal, root } = mountModal();
		const cards = () => Array.from(root.querySelectorAll<HTMLElement>(".pg-tpl-card"));
		expect(cards().length).toBe(GALLERY2.length);

		const flowchartCard = cards().find((el) => el.textContent?.includes("flowchart"))!;
		expect(flowchartCard.querySelector(".pg-tpl-mode.is-visual .pg-tpl-star")).not.toBeNull();

		const seqCard = cards().find((el) => el.textContent?.includes("sequenceDiagram"))!;
		expect(seqCard.querySelector(".pg-tpl-mode.is-source")).not.toBeNull();
		expect(seqCard.querySelector(".pg-tpl-star")).toBeNull();

		const filterBtns = Array.from(root.querySelectorAll<HTMLButtonElement>(".pg-tpl-filter"));
		filterBtns.find((b) => b.textContent?.includes("可视化编辑"))!.click();
		const visibleVisual = cards().filter((el) => !el.classList.contains("is-hidden"));
		expect(visibleVisual.length).toBeGreaterThan(0);
		expect(visibleVisual.every((el) => el.dataset.mode !== "source")).toBe(true);

		filterBtns.find((b) => b.textContent?.includes("仅源码"))!.click();
		const visibleSource = cards().filter((el) => !el.classList.contains("is-hidden"));
		expect(visibleSource.length).toBeGreaterThan(0);
		expect(visibleSource.every((el) => el.dataset.mode === "source")).toBe(true);

		filterBtns.find((b) => b.textContent?.includes("全部"))!.click();
		const search = root.querySelector<HTMLInputElement>(".pg-tpl-search")!;
		search.value = "关键路径";
		search.dispatchEvent(new Event("input"));
		const matched = cards().filter((el) => !el.classList.contains("is-hidden"));
		expect(matched.map((el) => el.textContent)).toEqual([expect.stringContaining("gantt")]);

		modal.onClose();
	});

	it("navigates to level-2 variants, returns back, and picks zh/en source by language", () => {
		const picks: TemplatePick[] = [];
		const { modal, root } = mountModal((pick) => picks.push(pick));
		const ganttCard = Array.from(root.querySelectorAll<HTMLElement>(".pg-tpl-card")).find((el) =>
			el.textContent?.includes("gantt"),
		)!;
		ganttCard.click();

		const variants = Array.from(root.querySelectorAll<HTMLElement>(".pg-tpl-card.is-variant"));
		expect(variants.length).toBe(3);
		expect(root.querySelector(".pg-tpl-level2-title .pg-tpl-mode.is-visual .pg-tpl-star")).not.toBeNull();

		root.querySelector<HTMLButtonElement>(".pg-tpl-back")!.click();
		expect(root.querySelectorAll(".pg-tpl-card:not(.is-variant)").length).toBe(GALLERY2.length);

		const kanbanCard = Array.from(root.querySelectorAll<HTMLElement>(".pg-tpl-card")).find((el) =>
			el.textContent?.includes("kanban"),
		)!;
		kanbanCard.click();
		root.querySelectorAll<HTMLElement>(".pg-tpl-card.is-variant")[1]!.click();
		expect(picks[0]?.source).toContain("补充接口文档");

		setLang("en");
		const enModal = mountModal((pick) => picks.push(pick));
		expect(enModal.root.querySelector(".pg-tpl-head h3")?.textContent).toBe("Insert template");
		const enKanban = Array.from(enModal.root.querySelectorAll<HTMLElement>(".pg-tpl-card")).find((el) =>
			el.textContent?.includes("kanban"),
		)!;
		enKanban.click();
		enModal.root.querySelectorAll<HTMLElement>(".pg-tpl-card.is-variant")[1]!.click();
		expect(picks[1]?.source).toContain("Update API docs");

		modal.onClose();
		enModal.modal.onClose();
	});

	it("provides English translations for all gallery categories, items, variants, and ribbon label", () => {
		setLang("en");
		expect(t("插入 Mermaid 模板")).toBe("Insert Mermaid template");
		for (const cat of GALLERY_CATS) {
			expect(t(cat.title), cat.title).not.toBe(cat.title);
			expect(t(cat.hint), cat.hint).not.toBe(cat.hint);
		}
		for (const item of GALLERY2) {
			expect(t(item.name), `${item.id}.name`).not.toBe(item.name);
			expect(t(item.desc), `${item.id}.desc`).not.toBe(item.desc);
			expect(t(item.tag), `${item.id}.tag`).not.toBe(item.tag);
			for (const variant of item.variants) {
				expect(t(variant.name), `${item.id}/${variant.id}.name`).not.toBe(variant.name);
				expect(t(variant.desc), `${item.id}/${variant.id}.desc`).not.toBe(variant.desc);
				expect(t(variant.tag), `${item.id}/${variant.id}.tag`).not.toBe(variant.tag);
			}
		}
	});
});
