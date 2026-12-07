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

import { detectKind } from "./dataModel";
import { specForKind } from "./formSpec";
import { JourneyUnsupportedError, parseJourney } from "./journeyModel";
import { MindmapUnsupportedError, parseMindmap } from "./mindmapModel";
import { isMindmapSource } from "./mindmapModel";
import { isFlowchartSource, parseFlowchart } from "./model";
import { unsupportedQuadrantSyntax } from "./quadrantModel";
import { unsupportedXychartSyntax } from "./xychartModel";
import { parseWardley, WardleyUnsupportedError } from "./wardleyModel";
import { KanbanUnsupportedError, parseKanban } from "./kanbanModel";

/** 点击铅笔后实际会打开的编辑器。 */
export type EditorKind = "flowchart" | "mindmap" | "builder" | "data" | "journey" | "wardley" | "kanban" | "none";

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

export interface Capability {
	editor: EditorKind;
	mode: EditMode;
	/** 表单/源码类图的类型名（flowchart/mindmap 为 null）。 */
	kind: string | null;
	/** 仅结构编辑有意义；表单和源码模式恒为 full。 */
	safety: EditSafety;
	/** `safety === "partial"` 时列出解析器未识别的源码行。 */
	unknown: UnknownSyntax[];
	/** 直接展示给用户的简短原因。 */
	reason: string;
}

/** 把 `GraphDoc.unknown` 映射回源码物理行号；src 缺失或对不上时回退 null。 */
function unknownOfFlowchart(source: string): UnknownSyntax[] {
	const doc = parseFlowchart(source);
	if (doc.unknown.length === 0) return [];
	const lines = doc.src?.lines ?? [];
	let cursor = lines.findIndex((line) => line.kind === "header") + 1;
	return doc.unknown.map((text) => {
		while (cursor < lines.length) {
			const line = lines[cursor++];
			if (line.kind === "keep" && line.text.trim() === text) return { text, line: line.row + 1 };
		}
		return { text, line: null };
	});
}

function flowchartCapability(source: string): Capability {
	const unknown = unknownOfFlowchart(source);
	const partial = unknown.length > 0;
	return {
		editor: "flowchart",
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
		parseMindmap(source);
		return { editor: "mindmap", mode: "structure", kind: null, safety: "full", unknown: [], reason: "" };
	} catch (error) {
		const reason =
			error instanceof MindmapUnsupportedError
				? error.reason
				: error instanceof Error && error.name === "MindmapMultiRootError"
					? "这个思维导图有多个顶层节点，暂时不能结构化编辑。"
					: `思维导图解析失败：${(error instanceof Error ? error.message : String(error)).split(String.fromCharCode(10))[0]}`;
		return { editor: "mindmap", mode: "structure", kind: null, safety: "partial", unknown: [], reason };
	}
}

/**
 * Generic forms only understand the fields they expose. These directives carry
 * meaning the form would drop on save, so the block must stay in source mode
 * until the form learns to round-trip them.
 */
const FORM_ADVANCED_SYNTAX: Record<string, RegExp[]> = {
	// TD/LR 由时间线表单的“方向”字段承载；其他方向写法、可访问性指令和内部注释
	// 仍没有安全往返，继续退回源码。
	timeline: [/^timeline\s+(?!(?:LR|TD)\s*$)\S/i, /^accTitle\b/i, /^accDescr\b/i, /^%%/],
};

/** Lines after the diagram keyword, ignoring %% comments and frontmatter. */
function bodyLines(source: string, kind: string, includeComments = false): { text: string; line: number }[] {
	const lines = source.split(String.fromCharCode(10));
	const start = lines.findIndex((line) => line.trim().toLowerCase().startsWith(kind.toLowerCase()));
	if (start === -1) return [];
	return lines
		.slice(start)
		.map((text, index) => ({ text, line: start + index + 1 }))
		.filter((entry) => entry.text.trim() && (includeComments || !entry.text.trim().startsWith("%%")));
}

/** Advanced syntax the generic form cannot round-trip; empty means the form is safe. */
function unsupportedFormSyntax(source: string, kind: string): UnknownSyntax[] {
	if (kind === "quadrantchart") return unsupportedQuadrantSyntax(source);
	if (kind === "xychart") return unsupportedXychartSyntax(source);
	const patterns = FORM_ADVANCED_SYNTAX[kind];
	if (!patterns) return [];
	return bodyLines(source, kind, kind === "timeline")
		.filter((entry) => patterns.some((pattern) => pattern.test(entry.text.trim())))
		.map((entry) => ({ text: entry.text.trim(), line: entry.line }));
}

export function capabilityFor(source: string): Capability {
	if (isFlowchartSource(source)) return flowchartCapability(source);
	if (isMindmapSource(source)) return mindmapCapability(source);
	const kind = detectKind(source);
	if (kind === "journey") {
		try {
			parseJourney(source);
			return { editor: "journey", mode: "form", kind, safety: "full", unknown: [], reason: "" };
		} catch (error) {
			const reason = error instanceof JourneyUnsupportedError
				? `第${error.line}行：${error.reason}`
				: "用户旅程解析失败：" + (error instanceof Error ? error.message : String(error)).split(String.fromCharCode(10))[0];
			const unknown = error instanceof JourneyUnsupportedError
				? [{ text: error.text, line: error.line }]
				: [];
			return { editor: "none", mode: "source", kind, safety: "partial", unknown, reason };
		}
	}
	if (kind === "wardley") {
		try {
			parseWardley(source);
			return { editor: "wardley", mode: "form", kind, safety: "full", unknown: [], reason: "" };
		} catch (error) {
			const reason = error instanceof WardleyUnsupportedError
				? `第${error.line}行：${error.reason}`
				: "Wardley 图解析失败：" + (error instanceof Error ? error.message : String(error)).split(String.fromCharCode(10))[0];
			const unknown = error instanceof WardleyUnsupportedError
				? [{ text: error.text, line: error.line }]
				: [];
			return { editor: "none", mode: "source", kind, safety: "partial", unknown, reason };
		}
	}
	if (kind === "kanban") {
		try {
			parseKanban(source);
			return { editor: "kanban", mode: "structure", kind, safety: "full", unknown: [], reason: "" };
		} catch (error) {
			const reason = error instanceof KanbanUnsupportedError
				? `第${error.line}行：${error.reason}`
				: "看板解析失败：" + (error instanceof Error ? error.message : String(error)).split(String.fromCharCode(10))[0];
			const unknown = error instanceof KanbanUnsupportedError ? [{ text: error.text, line: error.line }] : [];
			return { editor: "none", mode: "source", kind, safety: "partial", unknown, reason };
		}
	}
	if (kind) {
		const spec = specForKind(kind);
		if (spec) {
			const unknown = unsupportedFormSyntax(source, kind);
			if (unknown.length > 0) {
				return {
					editor: "none",
					mode: "source",
					kind,
					safety: "partial",
					unknown,
					reason: "这个图包含表单暂未覆盖的语法，已改用源码编辑，避免保存时丢失。",
				};
			}
			return { editor: "builder", mode: "form", kind, safety: "full", unknown: [], reason: "" };
		}
		if (kind === "pie" || kind === "gantt") return { editor: "data", mode: "form", kind, safety: "full", unknown: [], reason: "" };
	}
	return { editor: "none", mode: "source", kind, safety: "full", unknown: [], reason: "" };
}

export function editModeOf(source: string): EditMode {
	return capabilityFor(source).mode;
}
