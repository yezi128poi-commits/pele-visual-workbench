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
import * as xychart from "../src/xychartModel";
import { installDomHelpers } from "./domHelpers";

beforeAll(installDomHelpers);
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
	["flowchart LR\n A --> B", FlowEditorModal, () => vi.spyOn(appearance, "prepareFlowchart")],
	["mindmap\n  root\n    child", MindmapModal, () => vi.spyOn(mindmap, "parseMindmap")],
	["quadrantChart\n  A: [0.1, 0.5]", BuilderModal, () => vi.spyOn(quadrant, "parseQuadrantTemplate")],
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
	Object.assign(modal, { modalEl: root, titleEl: root.createDiv(), contentEl: root.createDiv() });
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
