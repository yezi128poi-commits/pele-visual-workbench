import { t } from "./i18n";
/**
 * 保存闸门的纯逻辑：只决定“这次保存该做什么”，不碰 DOM、不写盘。
 *
 * 五类编辑器共用这一处顺序，避免源码面板有校验、结构编辑器只靠渲染
 * 闸门之类的行为分叉：
 * 1. 语法无效 → 拒绝；
 * 2. 没有改动 → 直接关闭（未改动不能被渲染失败拦下）；
 * 3. 能解析但渲染失败 → 拒绝；
 * 4. 否则写回。
 *
 * 写回之后的冲突/失败由 `SaveOutcome` 表达，`save` 为 false 时窗口
 * 必须保持打开，用户的修改还在。
 */

import type { SourceCheck } from "./sourceSession";

/** 保存动作的结果；`conflict` 表示目标块在编辑期间被改过。 */
export type SaveOutcome =
	| { ok: true }
	| { ok: false; reason: "conflict" | "failed"; message?: string };

export type CommitDecision = "reject-invalid" | "close" | "reject-render" | "write";

/** 保存闸门。参数与 `SourceSession.flush()` 的返回值直接对应。 */
export function decideCommit(check: SourceCheck, renderable: boolean, payload: string | null): CommitDecision {
	if (!check.valid) return "reject-invalid";
	if (payload === null) return "close";
	if (!renderable) return "reject-render";
	return "write";
}

/** 写回失败时统一的用户文案；成功返回 null。 */
export function saveFailureMessage(outcome: SaveOutcome): string | null {
	if (outcome.ok) return null;
	if (outcome.reason === "conflict") {
		return t("原 Mermaid 代码块已经变化，这次修改没有写入。请重新打开编辑器。");
	}
	const detail = outcome.message ? `：${outcome.message}` : "";
	return t("写回笔记失败，这次修改没有写入{0}", detail);
}
