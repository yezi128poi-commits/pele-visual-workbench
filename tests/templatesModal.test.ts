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
	it("adds comments only on request and leaves gallery sources intact", () => {
		const pick = vi.fn();
		const { root, modal } = mountModal(pick);
		const first = GALLERY2[0].source;
		root.querySelector<HTMLElement>(".pg-tpl-card")!.click();
		const checkbox = root.querySelector<HTMLInputElement>(".pg-template-comments input")!;
		expect(checkbox.checked).toBe(false);
		checkbox.click();
		root.querySelector<HTMLElement>(".is-variant")!.click();
		expect(pick.mock.calls[0][0].source.split("\n")[1]).toMatch(/^%% /);
		expect(GALLERY2[0].source).toBe(first);
		modal.onClose();
	});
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

	it("localizes swimlane controls", () => {
		expect(t("泳道图")).toBe("泳道图");
		setLang("en");
		expect(t("泳道图")).toBe("Swimlane");
		expect(t("新建泳道")).toBe("Create lane");
		expect(t("在此泳道新建节点")).toBe("Add node to this lane");
	});

	it("shows level-1 syntaxes with star visual badges, filters by capability, and searches variants", () => {
		const { modal, root } = mountModal();
		const cards = () => Array.from(root.querySelectorAll<HTMLElement>(".pg-tpl-card"));
		expect(cards().length).toBe(GALLERY2.length);

		const flowchartCard = cards().find((el) => el.textContent?.includes("flowchart"))!;
		expect(flowchartCard.querySelector(".pg-tpl-mode.is-visual .pg-tpl-star")).not.toBeNull();
		const lane = cards().find(el => el.textContent?.includes("swimlane-beta"))!;
		expect(lane.dataset.mode).toBe("structure");
		expect(lane.querySelector(".pg-tpl-mode.is-visual .pg-tpl-star")).not.toBeNull();
		const tree = cards().find(el => el.textContent?.includes("treeView-beta"))!;
		expect(tree.dataset.mode).toBe("structure");
		expect(tree.querySelector(".pg-tpl-mode.is-visual .pg-tpl-star")).not.toBeNull();
		const treemap = cards().find(el => el.textContent?.includes("treemap-beta"))!;
		expect(treemap.dataset.mode).toBe("structure");
		expect(treemap.querySelector(".pg-tpl-mode.is-visual .pg-tpl-star")).not.toBeNull();
		const fish = cards().find(el => el.textContent?.includes("ishikawa-beta"))!;
		expect(fish.dataset.mode).toBe("structure");
		expect(fish.querySelector(".pg-tpl-mode.is-visual .pg-tpl-star")).not.toBeNull();
		for (const variant of GALLERY2.find(item => item.type === "ishikawa-beta")!.variants) {
			for (const source of [variant.source, variant.sourceEn]) {
				expect(capabilityFor(source)).toMatchObject({ editor: "ishikawa", mode: "structure", safety: "full" });
			}
		}

		const seqCard = cards().find((el) => el.textContent?.includes("sequenceDiagram"))!;
		expect(seqCard.querySelector(".pg-tpl-mode.is-source")).not.toBeNull();
		expect(seqCard.querySelector(".pg-tpl-star")).toBeNull();

		const filterBtns = Array.from(root.querySelectorAll<HTMLButtonElement>(".pg-tpl-filter"));
		filterBtns.find((b) => b.textContent?.includes("可视化编辑"))!.click();
		const visibleVisual = cards().filter((el) => !el.classList.contains("is-hidden"));
		expect(visibleVisual.length).toBeGreaterThan(0);
		expect(visibleVisual).toContain(lane);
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
		search.value = "Critical Path & Milestones";
		search.dispatchEvent(new Event("input"));
		expect(cards().filter((el) => !el.classList.contains("is-hidden"))).toEqual(matched);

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
		const labels = () => [
			...GALLERY_CATS.flatMap(({ title, hint }) => [title, hint]),
			...GALLERY2.flatMap(({ name, desc, tag, variants }) => [
				name, desc, tag,
				...variants.flatMap((variant) => [variant.name, variant.desc, variant.tag]),
			]),
		];
		const original = labels();
		setLang("en");
		expect(t("插入 Mermaid 模板")).toBe("Insert Mermaid template");
		expect(labels()).toEqual(original.map((label) => t(label)));
		labels().forEach((label, index) => expect(label, original[index]).not.toBe(original[index]));
	});
});
