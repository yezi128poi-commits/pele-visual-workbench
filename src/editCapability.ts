/**
 * 一张图的“编辑能力”唯一判定处。
 *
 * 模板画廊的标记、`openBlock()` 的分发都从这里取，避免 UI 另维护一份
 * 类型名单、和真实入口漂移。判定只依赖各模型自己的谓词：
 * `isFlowchartSource` / `isMindmapSource` / `detectKind`。
 *
 * `safety` 只描述“结构编辑器能不能理解全部源码”，不描述图是否适合
 * Mermaid，也不替 Pele 的渲染结果背书：
 * - `full`：解析器认识每一行，或只遇到 classDef/click 这类已知原样保留行；
 * - `partial`：解析器有没认出的行，或思维导图暂时不能安全结构化。
 *
 * `unknown` 的语义是“解析器没认出、但会原样保留的源码行”，不是
 * “Pele 不支持的所有语法”。行号是源码中的物理行（1 起）；映射不到时
 * 保留 `line: null`，调用方只能展示数量和示例，不能称为“N 行”。
 */

import { t } from "./i18n";
import { detectKind, parsePie, type PieDoc } from "./dataModel";
import { specForKind, type FormSpec, type FormValues } from "./formSpec";
import { prepareFlowchart, type PreparedFlowchart } from "./flow/appearance";
import { JourneyUnsupportedError, parseJourney, type JourneyDoc } from "./journeyModel";
import { isMindmapSource, MindmapMultiRootError, MindmapUnsupportedError, parseMindmap, type MindDoc } from "./mindmapModel";
import { isFlowchartSource } from "./model";
import { parseWardley, WardleyUnsupportedError, type WardleyDoc } from "./wardleyModel";
import { KanbanUnsupportedError, parseKanban, type KanbanDoc } from "./kanbanModel";
import { parseTimeline, TimelineUnsupportedError, type TimelineDoc } from "./timelineModel";
import { parseGantt, GanttUnsupportedError, type GanttDoc } from "./ganttModel";
import { parseQuadrantTemplate, type QuadrantParseResult } from "./quadrantModel";
import { parseTreeView, type TreeViewDoc } from "./treeViewModel";
import { parseIshikawa, type IshikawaDoc } from "./ishikawaModel";
import { parseTreemap, type TreemapDoc } from "./treemapModel";

/** 点击铅笔后实际会打开的编辑器。 */
type EditorInput = {
	flowchart: PreparedFlowchart;
	mindmap: MindDoc;
	builder: { spec: FormSpec; values: FormValues };
	data: PieDoc;
	journey: JourneyDoc;
	wardley: WardleyDoc;
	kanban: KanbanDoc;
	timeline: TimelineDoc;
	gantt: GanttDoc;
	quadrant: QuadrantParseResult;
	treeview: TreeViewDoc;
	ishikawa: IshikawaDoc;
	treemap: TreemapDoc;
	none: null;
};

export type EditorKind = keyof EditorInput;

/** 给用户看的编辑方式。 */
export type EditMode = "structure" | "form" | "source";

/** 结构编辑的可安全编辑范围。 */
export type EditSafety = "full" | "partial";

export interface UnknownSyntax {
	/** 原样保留的源码行（已 trim）。 */
	text: string;
	/** 源码中的物理行号（1 起）；映射不到时为 null。 */
	line: number | null;
}

interface CapabilityDetails {
	mode: EditMode;
	/** 表单/源码类图的类型名（flowchart/mindmap 为 null）。 */
	kind: string | null;
	/** partial 表示有不识别的语法或必须回退源码。 */
	safety: EditSafety;
	/** `safety === "partial"` 时列出解析器未识别的源码行。 */
	unknown: UnknownSyntax[];
	/** 直接展示给用户的简短原因。 */
	reason: string;
}

/** initial belongs to this opening and may be mutated by the selected editor. */
export type Capability<K extends EditorKind = EditorKind> = {
	[Key in K]: CapabilityDetails & { editor: Key; initial: EditorInput[Key] };
}[K];

/** 把 `GraphDoc.unknown` 映射回源码物理行号；src 缺失或对不上时回退 null。 */
function unknownOfFlowchart({ doc, appearance }: PreparedFlowchart): UnknownSyntax[] {
	if (doc.unknown.length === 0) return [];
	const lines = doc.src?.lines ?? [];
	let cursor = lines.findIndex((line) => line.kind === "header") + 1;
	return doc.unknown.map((text) => {
		while (cursor < lines.length) {
			const line = lines[cursor++];
			if (line.kind === "keep" && line.text.trim() === text) {
				const offset = appearance.removedAt !== undefined && line.row >= appearance.removedAt ? appearance.lineCount : 0;
				return { text, line: line.row + offset + 1 };
			}
		}
		return { text, line: null };
	});
}

function flowchartCapability(source: string): Capability {
	const initial = prepareFlowchart(source);
	const unknown = unknownOfFlowchart(initial);
	const partial = unknown.length > 0;
	return {
		editor: "flowchart",
		initial,
		mode: "structure",
		kind: null,
		safety: partial ? "partial" : "full",
		unknown,
		// banner 已用 unknown 拼出“N 行/N 处 + 样例”，这里不再重复同一句话。
		reason: "",
	};
}

function mindmapCapability(source: string): Capability {
	try {
		return { editor: "mindmap", initial: parseMindmap(source), mode: "structure", kind: null, safety: "full", unknown: [], reason: "" };
	} catch (error) {
		const reason =
			error instanceof MindmapUnsupportedError
				? error.reason
				: error instanceof MindmapMultiRootError
					? t("这个思维导图有多个顶层节点，暂不支持结构化编辑，请直接编辑源码。")
					: t("思维导图解析失败：{0}", (error instanceof Error ? error.message : String(error)).split(String.fromCharCode(10))[0]);
		return { editor: "none", initial: null, mode: "source", kind: null, safety: "partial", unknown: [], reason };
	}
}

export function capabilityFor(source: string): Capability {
	if (isFlowchartSource(source)) return flowchartCapability(source);
	if (isMindmapSource(source)) return mindmapCapability(source);
	const kind = detectKind(source);
	if (kind === "treemap") {
		try {
			const initial = parseTreemap(source);
			return {
				editor: "treemap", mode: "structure", kind, initial,
				safety: initial.issues.length ? "partial" : "full", unknown: initial.issues, reason: "",
			};
		} catch (error) {
			const reason = error instanceof Error ? error.message : String(error);
			return { editor: "none", initial: null, mode: "source", kind, safety: "partial", unknown: [], reason };
		}
	}
	if (kind === "ishikawa") {
		const initial = parseIshikawa(source);
		return {
			editor: "ishikawa", mode: "structure", kind, initial,
			safety: initial.issues.length ? "partial" : "full", unknown: initial.issues, reason: "",
		};
	}
	if (kind === "treeview") {
		const initial = parseTreeView(source);
		return {
			editor: "treeview", mode: "structure", kind, initial,
			safety: initial.issues.length ? "partial" : "full", unknown: initial.issues, reason: "",
		};
	}
	if (kind === "journey") {
		try {
			return { editor: "journey", initial: parseJourney(source), mode: "form", kind, safety: "full", unknown: [], reason: "" };
		} catch (error) {
			const reason = error instanceof JourneyUnsupportedError
				? t("第{0}行：{1}", error.line, error.reason)
				: t("用户旅程解析失败：") + (error instanceof Error ? error.message : String(error)).split(String.fromCharCode(10))[0];
			const unknown = error instanceof JourneyUnsupportedError
				? [{ text: error.text, line: error.line }]
				: [];
			return { editor: "none", initial: null, mode: "source", kind, safety: "partial", unknown, reason };
		}
	}
	if (kind === "wardley") {
		try {
			const initial = parseWardley(source);
			const unknown = initial.readOnlyBlocks.map(block => ({ line: block.line, text: block.raw.split("\n", 1)[0].trim() }));
			return { editor: "wardley", initial, mode: "form", kind, safety: unknown.length ? "partial" : "full", unknown, reason: "" };
		} catch (error) {
			const reason = error instanceof WardleyUnsupportedError
				? t("第{0}行：{1}", error.line, error.reason)
				: t("Wardley 图解析失败：") + (error instanceof Error ? error.message : String(error)).split(String.fromCharCode(10))[0];
			const unknown = error instanceof WardleyUnsupportedError
				? [{ text: error.text, line: error.line }]
				: [];
			return { editor: "none", initial: null, mode: "source", kind, safety: "partial", unknown, reason };
		}
	}
	if (kind === "gantt") {
		try {
			return { editor: "gantt", initial: parseGantt(source), mode: "structure", kind, safety: "full", unknown: [], reason: "" };
		} catch (error) {
			const issue = error instanceof GanttUnsupportedError ? error : null;
			const reason = issue ? t("第 {0} 行：{1}", issue.line, issue.reason) : t("甘特图解析失败：") + String(error);
			const unknown = issue ? [{ text: issue.text, line: issue.line }] : [];
			return { editor: "none", initial: null, mode: "source", kind, safety: "partial", unknown, reason };
		}
	}
	if (kind === "quadrantchart") {
		const initial = parseQuadrantTemplate(source);
		return {
			editor: "quadrant",
			initial,
			mode: "structure",
			kind,
			safety: initial.issues.length > 0 ? "partial" : "full",
			unknown: initial.issues,
			reason: "",
		};
	}
	if (kind === "timeline") {
		try {
			return { editor: "timeline", initial: parseTimeline(source), mode: "structure", kind, safety: "full", unknown: [], reason: "" };
		} catch (error) {
			const issue = error instanceof TimelineUnsupportedError ? error : null;
			const reason = issue ? t("第 {0} 行：{1}", issue.line, issue.reason) : t("时间线解析失败：") + String(error);
			const unknown = issue ? [{ text: issue.text, line: issue.line }] : [];
			return { editor: "none", initial: null, mode: "source", kind, safety: "partial", unknown, reason };
		}
	}
	if (kind === "kanban") {
		try {
			return { editor: "kanban", initial: parseKanban(source), mode: "structure", kind, safety: "full", unknown: [], reason: "" };
		} catch (error) {
			const reason = error instanceof KanbanUnsupportedError
				? t("第{0}行：{1}", error.line, error.reason)
				: t("看板解析失败：") + (error instanceof Error ? error.message : String(error)).split(String.fromCharCode(10))[0];
			const unknown = error instanceof KanbanUnsupportedError ? [{ text: error.text, line: error.line }] : [];
			return { editor: "none", initial: null, mode: "source", kind, safety: "partial", unknown, reason };
		}
	}
	if (kind) {
		const spec = specForKind(kind);
		if (spec) {
			const { values, issues: unknown } = spec.inspect?.(source) ?? { values: spec.parse?.(source) ?? {}, issues: [] };
			if (unknown.length > 0) {
				return {
					editor: "none",
					initial: null,
					mode: "source",
					kind,
					safety: "partial",
					unknown,
					reason: t("这个图包含表单暂未覆盖的语法，已改用源码编辑，避免保存时丢失。"),
				};
			}
			return { editor: "builder", initial: { spec, values }, mode: "form", kind, safety: "full", unknown: [], reason: "" };
		}
		if (kind === "pie") return { editor: "data", initial: parsePie(source), mode: "form", kind, safety: "full", unknown: [], reason: "" };
	}
	return { editor: "none", initial: null, mode: "source", kind, safety: "full", unknown: [], reason: "" };
}

export function editModeOf(source: string): EditMode {
	return capabilityFor(source).mode;
}
