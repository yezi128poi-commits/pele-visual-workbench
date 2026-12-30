import { t } from "./i18n";
function isTimeOnlyFormat(format: string): boolean {
	return /^H{1,2}:m{1,2}$/.test(format.trim()) || format.trim() === "HH:mm:ss";
}

/** 日期格式下拉里的「值 + 一句人话说明」；值仍可直接手填。 */
export interface GanttDateFormatOption {
	value: string;
	description: string;
}

export const GANTT_DATE_FORMAT_OPTIONS: readonly GanttDateFormatOption[] = [
	{ value: "YYYY-MM-DD", get description() { return t("年-月-日"); } },
	{ value: "YYYY-MM-DD HH:mm", get description() { return t("年-月-日 时:分"); } },
	{ value: "HH:mm", get description() { return t("时:分（一天内排程）"); } },
	{ value: "YYYY", get description() { return t("只写年份"); } },
	{ value: "X", get description() { return t("Unix 时间戳（秒）"); } },
];

/**
 * 时间制日期格式需要配 %H:%M 的坐标轴；用户已经写了含 %H 的格式时不覆盖。
 * 返回当前应当使用的 axisFormat（可能原样返回空串）。
 */
export function autoAxisFormat(dateFormat: string, axisFormat: string): string {
	const axis = axisFormat.trim();
	if (isTimeOnlyFormat(dateFormat) && (!axis || !axis.includes("%H"))) return "%H:%M";
	return axisFormat;
}
