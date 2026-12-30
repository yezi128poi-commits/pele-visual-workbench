/**
 * Wardley 的结构化模型：解析、行保真序列化、草稿校验。
 *
 * 这里只覆盖 0.33.0 的核心子集：title/acc、evolution 阶段、anchor/component、
 * 基础 link、evolve、note。pipeline / annotations / forces 等高级语法直接回退，
 * 避免把作者源码保存坏。每一条语句都记录原始物理行与 token 区间，未编辑复用
 * 原文，编辑只重写目标行。
 */

export type {
	WardleyKind,
	WardleyCoordStyle,
	WardleyFlow,
	WardleyStrategy,
	Span,
	WardleyStage,
	WardleyNode,
	WardleyLink,
	WardleyEvolve,
	WardleyNote,
	WardleyDoc,
	WardleyDraftStage,
	WardleyDraftNode,
	WardleyDraftLink,
	WardleyDraftEvolve,
	WardleyDraftNote,
	WardleyDraft,
	WardleyIssue,
} from "./wardley/types";

export { WardleyUnsupportedError, wardleyErrorLine, wardleyErrorMessage } from "./wardley/errors";

export { wardleyLineCount } from "./wardley/layout";

export { parseWardley } from "./wardley/parse";

export { wardleyDraft, cloneWardleyDraft, wardleyDraftEqual, validateWardleyDraft } from "./wardley/ops";

export { serializeWardley } from "./wardley/serialize";
