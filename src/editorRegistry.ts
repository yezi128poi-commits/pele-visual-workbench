import { Notice, type Modal } from "obsidian";
import { BuilderModal } from "./builderModal";
import { DataEditorModal } from "./dataEditors";
import { leadingEnd } from "./dataModel";
import { capabilityFor, type Capability, type EditorKind } from "./editCapability";
import type { SaveOutcome } from "./editSession";
import { FlowEditorModal, type FlowEditorOptions } from "./editor/modal";
import type { EditorModalOptions } from "./editor/modalHost";
import { GanttModal } from "./ganttModal";
import { JourneyModal } from "./journeyModal";
import { KanbanModal } from "./kanbanModal";
import { MindmapModal } from "./mindmapModal";
import { SourceModal } from "./sourceModal";
import { NEWLINE } from "./text";
import { TimelineModal } from "./timelineModal";
import { WardleyModal } from "./wardleyModal";
import { QuadrantWorkbenchModal } from "./quadrantWorkbenchModal";
import { TreeViewWorkbenchModal } from "./treeViewWorkbenchModal";
import { IshikawaWorkbenchModal } from "./ishikawaWorkbenchModal";
import { TreemapWorkbenchModal } from "./treemapWorkbenchModal";

interface BlockEditorOptions extends EditorModalOptions {
	source: string;
	onSave(source: string): Promise<SaveOutcome>;
}

type FlowSettings = Pick<FlowEditorOptions, "presets" | "onPresetsChanged">;
type OpenSource = (draft: string) => void;
type EditorRoutes = {
	[K in Exclude<EditorKind, "none">]: (
		cap: Capability<K>, options: BlockEditorOptions, openSource: OpenSource, flowSettings: FlowSettings,
	) => Modal;
};

function flowEditor(
	{ initial, safety, unknown, reason }: Capability<"flowchart" | "swimlane">,
	options: BlockEditorOptions, onOpenSource: OpenSource, flowSettings: FlowSettings,
): Modal {
	return new FlowEditorModal({ ...options, ...flowSettings, initial, safety, unknown, reason, onOpenSource });
}

const editors: EditorRoutes = {
	flowchart: flowEditor,
	swimlane: flowEditor,
	mindmap: ({ initial }, options) => new MindmapModal({ ...options, initial }),
	builder: ({ initial }, options) => new BuilderModal({ ...options, spec: initial.spec, initial: initial.values }),
	data: ({ initial }, options) => new DataEditorModal({ ...options, initial }),
	journey: ({ initial }, options) => new JourneyModal({ ...options, initial }),
	wardley: ({ initial }, options) => new WardleyModal({ ...options, initial }),
	kanban: ({ initial }, options) => new KanbanModal({ ...options, initial }),
	timeline: ({ initial }, options) => new TimelineModal({ ...options, initial }),
	gantt: ({ initial }, options) => new GanttModal({ ...options, initial }),
	quadrant: ({ initial }, options) => new QuadrantWorkbenchModal({ ...options, initial }),
	treeview: ({ initial }, options) => new TreeViewWorkbenchModal({ ...options, initial }),
	ishikawa: ({ initial }, options) => new IshikawaWorkbenchModal({ ...options, initial }),
	treemap: ({ initial }, options) => new TreemapWorkbenchModal({ ...options, initial }),
};

function createEditor<K extends Exclude<EditorKind, "none">>(
	cap: Capability<K>, options: BlockEditorOptions, openSource: OpenSource, flowSettings: FlowSettings,
): Modal {
	return editors[cap.editor](cap, options, openSource, flowSettings);
}

export function openBlockEditor(options: BlockEditorOptions, flowSettings: FlowSettings = {}): void {
	const { source } = options;
	const lines = source.split(NEWLINE);
	let chip = lines[leadingEnd(lines)]?.trim().match(/^\S+/)?.[0];
	let savedBaseline = source;
	const openSource: OpenSource = (draft) => {
		new SourceModal({ ...options, source: draft, baseline: savedBaseline, chip }).open();
	};
	const editorOptions: BlockEditorOptions = {
		...options,
		onOpenSource: openSource,
		onSave: async (draft) => {
			const outcome = await options.onSave(draft);
			if (outcome.ok) savedBaseline = draft;
			return outcome;
		},
	};
	try {
		const cap = capabilityFor(source);
		chip = cap.kind ?? chip;
		if (cap.editor !== "none") {
			createEditor(cap, editorOptions, openSource, flowSettings).open();
			return;
		}
		if (cap.reason) new Notice(cap.reason);
	} catch (error) {
		new Notice(error instanceof Error ? error.message : String(error));
	}
	openSource(source);
}
