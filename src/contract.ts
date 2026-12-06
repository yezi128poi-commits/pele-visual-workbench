/**
 * Pele / Obsidian 契约常量。
 *
 * 这些值是"本插件写在代码里的承诺"，不是从宿主读到的运行时版本：
 * - MIN_OBSIDIAN 来自 manifest.minAppVersion；
 * - TESTED_PELE_VERSION 是 tests / devDependencies 里用来跑语义裁判的 npm 包版本，
 *   它不代表 Obsidian 内嵌 Pele 的版本，也不能用来推断用户实际运行的 Pele。
 * 宿主内到底支持什么，只能由 scripts/obsidian-pele-probe.js 在 Obsidian 里实测。
 */

export const MIN_OBSIDIAN = "1.15.0";

/** 仅测试依赖：roundtrip 等测试用 npm pele@1.13.0 做语义裁判。 */
export const TESTED_PELE_VERSION = "1.13.0";

/** 渲染必须存在；parse / supports 缺失时校验与支持判定会降级。 */
export const REQUIRED_PELE_METHODS = ["render"] as const;
export const EXPECTED_PELE_METHODS = ["render", "parse", "supports"] as const;

/** 渲染结果的稳定选择器；插件命中测试、内链和导出都依赖它们。 */
export const PELE_SELECTORS = {
	root: "svg.pele",
	node: "g.pele-node[data-id]",
	edge: "g.pele-edge[data-id]",
	label: "text.pele-label",
	internalLink: ".internal-link",
} as const;

export type PeleMethod = (typeof EXPECTED_PELE_METHODS)[number];

/** 返回缺失的方法名；用于启动预检和可视化文档，而不是版本探测。 */
export function missingPeleMethods(pele: unknown): PeleMethod[] {
	if (!pele || typeof pele !== "object") return [...EXPECTED_PELE_METHODS];
	const api = pele as Record<string, unknown>;
	return EXPECTED_PELE_METHODS.filter((name) => typeof api[name] !== "function");
}
