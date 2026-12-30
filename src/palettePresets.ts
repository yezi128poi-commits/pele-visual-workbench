/**
 * 图表配色预设：固定色值，不随 Obsidian 主题/插件皮肤变化。
 * 饼图写 pie1–pie8，XY 图写 xyChart.plotColorPalette；两者都按 8 个色槽循环。
 *
 * 四组 16 色短路线从同一个色带函数均匀采样 8 色，保留首尾；旧的四套 8 色
 * 预设保持原值，已有图表和用户选择仍能回显。
 */

import { t } from "./i18n";
import { COLOR_ROUTE_PRESETS, seriesColorsFromStops } from "./colorSeries";

export interface ChartPalettePreset {
	id: string;
	name: string;
	colors: readonly string[];
}

export const CHART_PALETTE_PRESETS: readonly ChartPalettePreset[] = [
	{
		id: "classic",
		get name() { return t("经典"); },
		colors: ["#4c78a8", "#f58518", "#54a24b", "#e45756", "#72b7b2", "#eeca3b", "#b279a2", "#9d755d"],
	},
	{
		id: "cool",
		get name() { return t("冷色"); },
		colors: ["#2f6f8f", "#3b6ea5", "#5b6fa8", "#4f7f7f", "#3f8a6e", "#6b8eb0", "#416b8a", "#7f8fa8"],
	},
	{
		id: "warm",
		get name() { return t("暖色"); },
		colors: ["#b35c2e", "#c2703d", "#b7791f", "#a34d6b", "#8f4f5f", "#d08a4a", "#8a5a9e", "#7a5a3f"],
	},
	{
		id: "soft",
		get name() { return t("柔和"); },
		colors: ["#8f8a80", "#a79a88", "#7f8c8d", "#9c8aa5", "#8a9a7b", "#b0a08f", "#7d8fa1", "#a58c8c"],
	},
	...COLOR_ROUTE_PRESETS.map((preset) => ({
		id: preset.id,
		get name() { return preset.name; },
		colors: seriesColorsFromStops(preset.stops ?? [preset.first, preset.last], 8),
	})),
];
