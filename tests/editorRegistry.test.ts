// @vitest-environment jsdom
import type { Modal } from "obsidian";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { BuilderModal } from "../src/builderModal";
import { DataEditorModal } from "../src/dataEditors";
import { FlowEditorModal } from "../src/editor/modal";
import { openBlockEditor } from "../src/editorRegistry";
import * as appearance from "../src/flow/appearance";
import * as gantt from "../src/ganttModel";
import { GanttModal } from "../src/ganttModal";
import * as journey from "../src/journeyModel";
import { JourneyModal } from "../src/journeyModal";
import * as kanban from "../src/kanbanModel";
import { KanbanModal } from "../src/kanbanModal";
import * as mindmap from "../src/mindmapModel";
import { MindmapModal } from "../src/mindmapModal";
import * as pie from "../src/pieModel";
import * as quadrant from "../src/quadrantModel";
import { SourceModal } from "../src/sourceModal";
import * as timeline from "../src/timelineModel";
import { TimelineModal } from "../src/timelineModal";
import * as wardley from "../src/wardleyModel";
import { WardleyModal } from "../src/wardleyModal";
import { QuadrantWorkbenchModal } from "../src/quadrantWorkbenchModal";
import { TreeViewWorkbenchModal } from "../src/treeViewWorkbenchModal";
import * as tree from "../src/treeViewModel";
import { IshikawaWorkbenchModal } from "../src/ishikawaWorkbenchModal";
import * as ishikawa from "../src/ishikawaModel";
import { TreemapWorkbenchModal } from "../src/treemapWorkbenchModal";
import * as treemap from "../src/treemapModel";
import * as xychart from "../src/xychartModel";
import { installDomHelpers } from "./domHelpers";

beforeAll(installDomHelpers);
beforeAll(() => {
	const proto = Element.prototype as unknown as Record<string, unknown>;
	proto.addClass ??= function addClass(this: Element, ...names: string[]) {
		for (const name of names) for (const item of name.split(/\s+/).filter(Boolean)) this.classList.add(item);
	};
});
afterEach(() => {
	vi.restoreAllMocks();
	document.body.replaceChildren();
});

function options(source: string) {
	return {
		app: {} as never, source,
		pele: { render: () => ({ svg: '<svg class="pele"/>' }) },
		onSave: vi.fn(async (_value: string) => ({ ok: true as const })),
		sizeRatio: { width: 0.7, height: 0.8 },
		onResize: vi.fn(),
	};
}

it.each([
	["swimlane-beta LR\n A --> B", FlowEditorModal, () => vi.spyOn(appearance, "prepareFlowchart")],
	["flowchart LR\n A --> B", FlowEditorModal, () => vi.spyOn(appearance, "prepareFlowchart")],
	["mindmap\n  root\n    child", MindmapModal, () => vi.spyOn(mindmap, "parseMindmap")],
	["treeView-beta\nsrc/\n└── index.ts", TreeViewWorkbenchModal, () => vi.spyOn(tree, "parseTreeView")],
	["ishikawa-beta\nRoot\nCategory", IshikawaWorkbenchModal, () => vi.spyOn(ishikawa, "parseIshikawa")],
	['treemap-beta\n"X": 10', TreemapWorkbenchModal, () => vi.spyOn(treemap, "parseTreemap")],
	["quadrantChart\n  A: [0.1, 0.5]", QuadrantWorkbenchModal, () => vi.spyOn(quadrant, "parseQuadrantTemplate")],
	["xychart\n  bar [1, 2]", BuilderModal, () => vi.spyOn(xychart, "parseXychartTemplate")],
	['pie\n  "A": 1', DataEditorModal, () => vi.spyOn(pie, "parsePie")],
	["journey\n  section Plan\n    Work: 3", JourneyModal, () => vi.spyOn(journey, "parseJourney")],
	["wardley-beta\n  component Work [0.5, 0.5]", WardleyModal, () => vi.spyOn(wardley, "parseWardley")],
	["kanban\n  Todo\n    [Work]", KanbanModal, () => vi.spyOn(kanban, "parseKanban")],
	["timeline\n  2026 : Work", TimelineModal, () => vi.spyOn(timeline, "parseTimeline")],
	["gantt\n  dateFormat YYYY-MM-DD\n  Work : a, 2026-02-01, 2d", GanttModal, () => vi.spyOn(gantt, "parseGantt")],
] as const)("opens the registered editor for %s with one parse", (source, modalClass, spyOnParse) => {
	const open = vi.spyOn(modalClass.prototype as Modal, "open");
	const fallback = vi.spyOn(SourceModal.prototype, "open");
	const parse = spyOnParse();
	openBlockEditor(options(source));
	expect(open).toHaveBeenCalledOnce();
	expect(fallback).not.toHaveBeenCalled();
	expect(parse.mock.calls).toEqual([[source]]);
});

function showSource(modal: SourceModal): HTMLElement {
	const root = document.body.createDiv();
	Object.assign(modal, {
		modalEl: root,
		titleEl: root.createDiv(),
		contentEl: root.createDiv(),
		scope: { register: vi.fn(() => ({})), unregister: vi.fn() },
	});
	modal.onOpen();
	return root;
}

it("opens unsupported Mindmap source unchanged without constructing the outline", () => {
	const source = "mindmap\n  A\n  B";
	const open = vi.spyOn(SourceModal.prototype, "open");
	const outline = vi.spyOn(MindmapModal.prototype, "open");
	const parse = vi.spyOn(mindmap, "parseMindmap");
	openBlockEditor(options(source));
	expect(outline).not.toHaveBeenCalled();
	expect(parse.mock.calls).toEqual([[source]]);
	const modal = open.mock.instances[0] as unknown as SourceModal;
	const root = showSource(modal);
	expect(root.querySelector("textarea")?.value).toBe(source);
	expect(root.querySelector(".pg-chip")?.textContent).toBe("mindmap");
	modal.onClose();
});

it("falls back to original source when the registered editor cannot open", () => {
	const source = "timeline\n  2026 : Work";
	const open = vi.spyOn(SourceModal.prototype, "open");
	vi.spyOn(TimelineModal.prototype, "open").mockImplementation(() => { throw new Error("Open failed"); });
	openBlockEditor(options(source));
	const modal = open.mock.instances[0] as unknown as SourceModal;
	const root = showSource(modal);
	expect(root.querySelector("textarea")?.value).toBe(source);
	modal.onClose();
});

it.each([
	["flowchart LR\n A --> B", FlowEditorModal],
	["swimlane-beta\n A --> B", FlowEditorModal],
	["mindmap\n  root\n    child", MindmapModal],
	["treeView-beta\nsrc/\n└── index.ts", TreeViewWorkbenchModal],
	["ishikawa\nRoot\nCategory", IshikawaWorkbenchModal],
	['treemap\n"X": 10', TreemapWorkbenchModal],
	["quadrantChart\n  A: [0.1, 0.5]", QuadrantWorkbenchModal],
	['pie\n  "A": 1', DataEditorModal],
	["journey\n  section Plan\n    Work: 3", JourneyModal],
	["wardley-beta\n  component Work [0.5, 0.5]", WardleyModal],
	["kanban\n  Todo\n    [Work]", KanbanModal],
	["timeline\n  2026 : Work", TimelineModal],
	["gantt\n  dateFormat YYYY-MM-DD\n  Work : a, 2026-02-01, 2d", GanttModal],
] as const)("adds a source action to %s", (source, modalClass) => {
	const open = vi.spyOn(modalClass.prototype as Modal, "open").mockImplementation(() => {});
	openBlockEditor(options(source));
	const modal = open.mock.instances[0] as unknown as Modal & { onOpen(): void; onClose(): void };
	const root = document.body.createDiv();
	Object.assign(modal, {
		modalEl: root,
		titleEl: root.createDiv(),
		contentEl: root.createDiv(),
		scope: { register: vi.fn(() => ({})), unregister: vi.fn() },
	});
	modal.onOpen();
	expect(root.querySelector<HTMLButtonElement>(".pg-source-action")?.title).toBe("编辑 Mermaid 源码");
	modal.onClose();
});

it("hands off a TreeView draft relative to the last successful save", async () => {
	const sourceOpen = vi.spyOn(SourceModal.prototype, "open");
	const tree = vi.spyOn(TreeViewWorkbenchModal.prototype, "open");
	const opts = options("treeView-beta\ninitial");
	openBlockEditor({ ...opts, pele: { ...opts.pele, parse: vi.fn() } });
	const modal: unknown = tree.mock.instances[0];
	if (!(modal instanceof TreeViewWorkbenchModal)) throw new Error("Expected TreeView");
	const root = document.body.createDiv();
	Object.assign(modal, {
		modalEl: root, titleEl: root.createDiv(), contentEl: root.createDiv(),
		scope: { register: vi.fn(), unregister: vi.fn() },
	});
	modal.onOpen();
	const name = () => root.querySelector<HTMLInputElement>('[data-field="name"]')!;
	name().focus();
	name().value = "saved";
	expect(await modal["save"]()).toBe(true);
	name().focus();
	name().value = "draft";
	root.querySelector<HTMLButtonElement>(".pg-source-action")!.click();
	expect(sourceOpen.mock.instances[0]).toMatchObject({
		session: { originalText: "treeView-beta\nsaved", text: "treeView-beta\ndraft" },
	});
	modal.onClose();
});

it("opens source with the latest saved baseline and the current unsaved draft", async () => {
	const source = "gantt\n    title Initial\n    dateFormat YYYY-MM-DD\n    Work : a, 2026-02-01, 2d";
	const save = vi.fn(async (_draft: string) => ({ ok: true as const }));
	const sourceOpen = vi.spyOn(SourceModal.prototype, "open").mockImplementation(() => {});
	const ganttOpen = vi.spyOn(GanttModal.prototype, "open").mockImplementation(() => {});
	openBlockEditor({ ...options(source), onSave: save });
	const modal = ganttOpen.mock.instances[0] as unknown as {
		onOpen(): void;
		onClose(): void;
		save(): Promise<boolean>;
	};
	const root = document.body.createDiv();
	Object.assign(modal, {
		modalEl: root,
		titleEl: root.createDiv(),
		contentEl: root.createDiv(),
		scope: { register: vi.fn(() => ({})), unregister: vi.fn() },
	});
	modal.onOpen();
	const title = root.querySelector<HTMLInputElement>(".pg-title-slot input")!;
	title.focus();
	title.value = "Saved title";
	title.blur();
	expect(await modal.save()).toBe(true);
	const savedSource = save.mock.calls[0]?.[0];
	title.focus();
	title.value = "Current draft";
	root.querySelector<HTMLButtonElement>(".pg-source-action")!.click();

	const sourceModal = sourceOpen.mock.instances[0] as unknown as {
		session: { originalText: string; text: string };
	};
	expect(sourceModal.session.originalText).toBe(savedSource);
	expect(sourceModal.session.text).toContain("Current draft");
	expect(sourceOpen).toHaveBeenCalledOnce();
	modal.onClose();
});
