/**
 * Wardley 的结构化模型：解析、行保真序列化、草稿校验。
 *
 * 管线、标注与外力语句作为只读范围保留，管线父组件锁定。
 * 可编辑语句记录物理行与 token 区间，未编辑时直接返回原文。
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
	WardleyReadOnlyBlock,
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
