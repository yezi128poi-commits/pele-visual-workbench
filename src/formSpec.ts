/**
 * 结构化表单 → Mermaid 源码的“生成器”框架。
 *
 * 设计目标：
 * - 与具体图类型解耦：一种图 = 一份 FormSpec（字段定义 + parse + generate）。
 * - 字段类型只保留五种（text / number / date / select / rows），够覆盖绝大多数 Pele 图类型。
 * - generate 只产出标准 Mermaid 文本，交给 Pele 渲染，插件不参与排版。
 */
import { t } from "./i18n";
import { NEWLINE } from "./text";
import { leadingEnd } from "./dataModel";
import type { FormCanvasSpec } from "./editor/formCanvas";
import { QUADRANT_CANVAS } from "./editor/quadrantCanvas";
import type { FormValues, Row } from "./formValues";
import {
	parseQuadrantTemplate,
	serializeQuadrant,
	type QuadrantHeaderKey,
	type QuadrantRow,
	type QuadrantTemplate,
} from "./quadrantModel";
import {
	parseXychartTemplate,
	serializeXychart,
	validateXychart,
	xychartRowIssue,
	type XychartHeader,
	type XychartTemplate,
	type XychartValues,
} from "./xychartModel";
import {
	applyXychartConfig,
	readXychartConfig,
	xychartConfigIssue,
	XYCHART_PALETTE_CUSTOM,
	XYCHART_PALETTE_PRESETS,
	XYCHART_PALETTE_THEME,
	type XychartConfigDraft,
	type XychartDisplayMode,
} from "./xychartConfig";

export type { FieldValue, FormValues, Row } from "./formValues";


/**
 * 图表关键字之前的空行、`%%` 注释和 frontmatter：真实笔记常在这里写来源/配置。
 * 这些内容原样保留，不能算进字段。
 */
function splitLeading(source: string): { leading: string[]; rest: string } {
	const lines = source.split(/\r?\n/);
	const end = leadingEnd(lines);
	return { leading: lines.slice(0, end), rest: lines.slice(end).join(NEWLINE) };
}

function withLeading(values: FormValues, leading: string[]): void {
	if (leading.length) values.leading = leading.join(NEWLINE);
}

/** 写回时把图表关键字之前的注释/配置放回最前面。 */
function startWith(values: FormValues, keyword: string): string[] {
	const raw = values.leading;
	if (typeof raw !== "string" || raw === "") return [keyword];
	return [...raw.split(NEWLINE), keyword];
}

export interface SelectOption {
	value: string;
	label: string;
}

export interface ColumnDef {
	key: string;
	label: string;
	type: "text" | "number" | "date" | "select";
	placeholder?: string;
	width?: string;
	/** type 为 select 时显示的选项。 */
	options?: SelectOption[];
}

export interface BaseField {
	key: string;
	label: string;
	help?: string;
	/** 例如 X 轴分类只在“分类”模式显示。隐藏时值仍保留。 */
	visible?: (values: FormValues) => boolean;
	/** 只读字段：例如内联 config 暂时无法安全写回时。 */
	disabled?: (values: FormValues) => boolean;
}

export interface TextField extends BaseField {
	type: "text";
	default?: string;
	placeholder?: string;
}

export interface NumberField extends BaseField {
	type: "number";
	default?: number;
	min?: number;
	max?: number;
	step?: number;
	placeholder?: string;
}

export interface DateField extends BaseField {
	type: "date";
	default?: string;
}

export interface SelectField extends BaseField {
	type: "select";
	/** 选项可以是静态数组，也可以随当前表单值变化（例如“自定义”只在当前配色下出现）。 */
	options: SelectOption[] | ((values: FormValues) => SelectOption[]);
	default?: string;
}

export interface RowsField extends BaseField {
	type: "rows";
	columns: ColumnDef[];
	default?: Row[];
	addLabel?: string;
	emptyRow?: Row;
	/** 是否提供上移/下移按钮；只给顺序有意义的表格（例如 xychart 系列）。 */
	reorder?: boolean;
}

export type FieldDef = TextField | NumberField | DateField | SelectField | RowsField;

export interface FormInspection {
	values: FormValues;
	issues: { text: string; line: number }[];
}

export interface FormSpec {
	id: string;
	title: string;
	description?: string;
	/** 用来识别“这个代码块该用哪份表单”的图类型（与 detectKind 的返回值一致）。 */
	kind: string;
	fields: FieldDef[];
	/** Optional group for the non-row settings in the field drawer. */
	settingsLabel?: string;
	/** 预填：从现有源码解析回表单值；解析不了就返回空对象。 */
	parse?: (source: string) => FormValues;
	/** Read form values and report unsupported syntax in the same model pass. */
	inspect?: (source: string) => FormInspection;
	/** 生成：表单值 → 完整 Mermaid 源码（不含围栏）。 */
	generate: (values: FormValues) => string;
	/** 行内校验：返回给用户看的简短问题，null 表示没问题。 */
	rowIssue?: (row: Row) => string | null;
	/** 跨字段提示（例如 X 轴分类数与系列数值数不一致）；不阻止保存。 */
	validate?: (values: FormValues) => string | null;
	/** 打开已有空图时保持零行，不注入示例行；新建模板必须自己带示例。 */
	allowEmptyRows?: boolean;
	/** 可选的直接操作画布；挂载在字段上方，与表格共用同一份值。 */
	canvas?: FormCanvasSpec;
}

/* ------------------------------ helpers ------------------------------ */

export function fieldOptions(field: SelectField, values: FormValues): SelectOption[] {
	return typeof field.options === "function" ? field.options(values) : field.options;
}

export function textValue(values: FormValues, key: string): string {
	const raw = values[key];
	return typeof raw === "string" ? raw.trim() : "";
}

export function rowsValue(values: FormValues, key: string): Row[] {
	const raw = values[key];
	if (!Array.isArray(raw)) return [];
	return raw
		.map((row) => {
			const out: Row = {};
			for (const [k, v] of Object.entries(row)) out[k] = String(v ?? "").trim();
			return out;
		})
		.filter((row) => Object.values(row).some((v) => v.length > 0));
}

/** Editable rows retain blank drafts; generators should use rowsValue() to omit them. */
export function editableRows(values: FormValues, key: string): Row[] {
	const raw = values[key];
	if (Array.isArray(raw)) return raw as Row[];
	const rows: Row[] = [];
	values[key] = rows;
	return rows;
}

/** Mermaid 标签里最常见的两个坑：双引号与换行。 */
export function quoteLabel(label: string): string {
	const escaped = label.replace(/"/g, "#quot;").replace(/\r?\n/g, "<br/>");
	return `"${escaped}"`;
}

/** 一些图类型（sankey 等）的字段名必须 ASCII，这里给出可读提示用的判定。 */
export function isAscii(text: string): boolean {
	return /^[\x20-\x7E]*$/.test(text);
}

export function indent(level: number): string {
	return "    ".repeat(level);
}


/* ----------------------------- quadrant ----------------------------- */

export interface QuadrantPoint {
	label: string;
	x: string;
	y: string;
}

function quadrantTemplateFrom(values: FormValues): QuadrantTemplate {
	const raw = textValue(values, "__template");
	if (raw) {
		try {
			return JSON.parse(raw) as QuadrantTemplate;
		} catch {
			// 模板损坏时退回最小模板，至少不丢当前表单值。
		}
	}
	const leadingRaw = values.leading;
	const leading = typeof leadingRaw === "string" && leadingRaw !== "" ? leadingRaw.split(NEWLINE) : [];
	return {
		leading,
		keywordRaw: "quadrantChart",
		header: emptyQuadrantHeader(),
		entries: [],
	};
}

function emptyQuadrantHeader(): Record<QuadrantHeaderKey, string> {
	return { title: "", xLow: "", xHigh: "", yLow: "", yHigh: "", q1: "", q2: "", q3: "", q4: "" };
}

export const QUADRANT_SPEC: FormSpec = {
	id: "quadrant",
	kind: "quadrantchart",
	get title() { return t("四象限"); },
	get settingsLabel() { return t("图表与四象限轴配置"); },
	get description() { return t("两个轴 + 若干点；坐标范围 0–1。点样式写 Pele 原生属性，源码里显式 style / classDef 优先。"); },
	fields: [
		{ key: "title", type: "text", get label() { return t("图表标题"); }, get placeholder() { return t("需求优先级"); } },
		{ key: "xLow", type: "text", get label() { return t("X 轴左端"); }, get placeholder() { return t("低成本"); } },
		{ key: "xHigh", type: "text", get label() { return t("X 轴右端"); }, get placeholder() { return t("高成本"); } },
		{ key: "yLow", type: "text", get label() { return t("Y 轴下端"); }, get placeholder() { return t("低价值"); } },
		{ key: "yHigh", type: "text", get label() { return t("Y 轴上端"); }, get placeholder() { return t("高价值"); } },
		{ key: "q1", type: "text", get label() { return t("象限 1"); }, get placeholder() { return t("先做"); } },
		{ key: "q2", type: "text", get label() { return t("象限 2"); }, get placeholder() { return t("计划"); } },
		{ key: "q3", type: "text", get label() { return t("象限 3"); }, get placeholder() { return t("可选"); } },
		{ key: "q4", type: "text", get label() { return t("象限 4"); }, get placeholder() { return t("放弃"); } },
		{
			key: "rows",
			type: "rows",
			get label() { return t("点位列表"); },
			get addLabel() { return t("添加点"); },
			get help() { return t("点颜色 / 描边颜色写 #rrggbb；描边粗细写 3px（只写 3 会自动补 px）。描边颜色要配合描边粗细才会显示。带 classDef、::: 或未识别样式键的图会改用源码编辑。"); },
			columns: [
				{ key: "label", get label() { return t("点名称"); }, type: "text", get placeholder() { return t("离线导出"); } },
				{ key: "x", get label() { return t("X 位置"); }, type: "number", placeholder: "0.3" },
				{ key: "y", get label() { return t("Y 位置"); }, type: "number", placeholder: "0.8" },
				{ key: "radius", get label() { return t("点大小"); }, type: "number", placeholder: "9", width: "86px" },
				{ key: "color", get label() { return t("点颜色"); }, type: "text", placeholder: "#ff0000", width: "110px" },
				{ key: "strokeColor", get label() { return t("描边颜色"); }, type: "text", placeholder: "#00aa00", width: "110px" },
				{ key: "strokeWidth", get label() { return t("描边粗细"); }, type: "text", placeholder: "3px", width: "96px" },
			],
			default: [
				{ label: "离线导出", x: "0.2", y: "0.85", radius: "", color: "", strokeColor: "", strokeWidth: "" },
				{ label: "云端同步", x: "0.7", y: "0.6", radius: "", color: "", strokeColor: "", strokeWidth: "" },
			],
			emptyRow: { label: "", x: "", y: "", radius: "", color: "", strokeColor: "", strokeWidth: "" },
		},
	],
	parse(source) {
		return parseQuadrantTemplate(source).values as FormValues;
	},
	inspect(source) {
		const { values, issues } = parseQuadrantTemplate(source);
		return { values: values as FormValues, issues };
	},
	rowIssue(row) {
		const touched = ["label", "x", "y", "radius", "color", "strokeColor", "strokeWidth"].some((key) => (row[key] ?? "").trim());
		if (!touched) return null;
		const issues: string[] = [];
		if (!(row.label ?? "").trim()) issues.push(t("点名称不能为空"));
		for (const key of ["x", "y"]) {
			const raw = (row[key] ?? "").trim();
			const value = Number(raw);
			if (raw === "" || !Number.isFinite(value) || value < 0 || value > 1) issues.push(t("{0} 位置需在 0–1", key.toUpperCase()));
		}
		const radius = (row.radius ?? "").trim();
		if (radius && !/^\d+$/.test(radius)) issues.push(t("点大小需为整数"));
		for (const key of ["color", "strokeColor"]) {
			const value = (row[key] ?? "").trim();
			if (value && !/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) issues.push(t("{0}需为 #rrggbb", key === "color" ? t("点颜色") : t("描边颜色")));
		}
		const width = (row.strokeWidth ?? "").trim();
		if (width && !/^(?:\d+)(?:px)?$/i.test(width)) issues.push(t("描边粗细写 3px"));
		if ((row.strokeColor ?? "").trim() && !width) issues.push(t("设置描边颜色后需填写描边粗细，否则 Pele 不显示描边"));
		return issues.length ? issues.join(t("；")) : null;
	},
	allowEmptyRows: true,
	validate(values) {
		const raw = textValue(values, "__template");
		if (!raw) return null;
		try {
			const template = JSON.parse(raw) as QuadrantTemplate;
			if (template.leading.some((line) => /^\s*quadrant[1-4]TextFill\s*:/i.test(line))) {
				return t("Pele 当前未应用象限文字颜色（quadrant1TextFill 等）；配置已原样保留。");
			}
		} catch {
			return null;
		}
		return null;
	},
	canvas: QUADRANT_CANVAS,
	generate(values) {
		const template = quadrantTemplateFrom(values);
		const rows = rowsValue(values, "rows") as unknown as QuadrantRow[];
		rows.forEach((row, index) => {
			if (!row.__key) row.__key = `new${index}`;
			if (!row.__indent) row.__indent = "4";
			if (!row.__labelToken) row.__labelToken = row.label ?? "";
			if (!row.__o) row.__o = JSON.stringify({
				label: row.label ?? "",
				x: row.x ?? "",
				y: row.y ?? "",
				radius: row.radius ?? "",
				color: row.color ?? "",
				strokeColor: row.strokeColor ?? "",
				strokeWidth: row.strokeWidth ?? "",
			});
		});
		const header: Record<QuadrantHeaderKey, string> = {
			title: textValue(values, "title"),
			xLow: textValue(values, "xLow"),
			xHigh: textValue(values, "xHigh"),
			yLow: textValue(values, "yLow"),
			yHigh: textValue(values, "yHigh"),
			q1: textValue(values, "q1"),
			q2: textValue(values, "q2"),
			q3: textValue(values, "q3"),
			q4: textValue(values, "q4"),
		};
		return serializeQuadrant(template, header, rows);
	},
};


/* ------------------------------ xychart ------------------------------ */

function xychartTemplateFrom(values: FormValues): XychartTemplate {
	const raw = textValue(values, "__template");
	if (raw) {
		try {
			return JSON.parse(raw) as XychartTemplate;
		} catch {
			// 模板损坏时退回最小模板，至少保留用户当前填写的内容。
		}
	}
	const leadingRaw = values.leading;
	const leading = typeof leadingRaw === "string" && leadingRaw !== "" ? leadingRaw.split(NEWLINE) : [];
	return {
		source: "",
		newline: "\n",
		indent: "    ",
		leading,
		keywordRaw: "xychart",
		titleValue: "",
		series: [],
		entries: [],
	};
}

const XYCHART_DISPLAY_OPTIONS: SelectOption[] = [
	{ value: "default", get label() { return t("默认"); } },
	{ value: "on", get label() { return t("显示"); } },
	{ value: "off", get label() { return t("隐藏"); } },
];

function xychartDisplayMode(values: FormValues, key: string): XychartDisplayMode {
	const value = textValue(values, key);
	return value === "on" || value === "off" ? value : "default";
}

function xychartConfigDraft(values: FormValues): XychartConfigDraft {
	return {
		palette: textValue(values, "palette") || XYCHART_PALETTE_THEME,
		showTitle: xychartDisplayMode(values, "showTitle"),
		showLegend: xychartDisplayMode(values, "showLegend"),
		showDataLabel: xychartDisplayMode(values, "showDataLabel"),
	};
}

function xychartConfigDisabled(values: FormValues): boolean {
	return textValue(values, "__configBlocked") === "1";
}

function inspectXychartForm(source: string): FormInspection {
	const { template, values, issues } = parseXychartTemplate(source);
	const config = readXychartConfig(template.leading);
	return {
		issues,
		values: {
			...values,
			palette: config.palette,
			showTitle: config.showTitle,
			showLegend: config.showLegend,
			showDataLabel: config.showDataLabel,
			__configBlocked: config.blocked ? "1" : "",
		},
	};
}

export const XYCHART_SPEC: FormSpec = {
	id: "xychart",
	kind: "xychart",
	get title() { return t("XY 图"); },
	get description() { return t("柱线组合图；X 轴可写分类或数值范围，系列按行顺序绘制。"); },
	fields: [
		{ key: "title", type: "text", get label() { return t("图表标题"); }, get placeholder() { return t("月度产出"); } },
		{
			key: "xAxisMode",
			type: "select",
			get label() { return t("X 轴类型"); },
			default: "band",
			options: [
				{ value: "band", get label() { return t("分类"); } },
				{ value: "linear", get label() { return t("数值范围"); } },
			],
			get help() { return t("分类模式写下面的分类；数值范围模式写最小值和最大值。"); },
		},
		{ key: "xAxisTitle", type: "text", get label() { return t("X 轴标题（可选）"); }, get placeholder() { return t("月份"); } },
		{
			key: "xCategories",
			type: "text",
			get label() { return t("X 轴分类"); },
			get placeholder() { return t("一月, 二月, 三月"); },
			get help() { return t("用逗号分隔；分类名里含逗号时用英文引号，例如 \"A,B\"。"); },
			visible: (values) => textValue(values, "xAxisMode") !== "linear",
		},
		{
			key: "xMin",
			type: "number",
			get label() { return t("X 轴最小值"); },
			placeholder: "0",
			visible: (values) => textValue(values, "xAxisMode") === "linear",
		},
		{
			key: "xMax",
			type: "number",
			get label() { return t("X 轴最大值"); },
			placeholder: "10",
			visible: (values) => textValue(values, "xAxisMode") === "linear",
		},
		{ key: "yAxisTitle", type: "text", get label() { return t("Y 轴标题（可选）"); }, get placeholder() { return t("产出"); } },
		{ key: "yMin", type: "number", get label() { return t("Y 轴最小值"); }, placeholder: "0" },
		{ key: "yMax", type: "number", get label() { return t("Y 轴最大值"); }, placeholder: "100" },
		{
			key: "rows",
			type: "rows",
			get label() { return t("系列"); },
			get addLabel() { return t("添加系列"); },
			reorder: true,
			get help() { return t("类型可选柱或线；数值用逗号分隔。系列里的点标签（例如 25 \"上线\"）会退回源码编辑，避免改写时丢失。"); },
			columns: [
				{
					key: "type",
					get label() { return t("类型"); },
					type: "select",
					width: "90px",
					options: [
						{ value: "bar", get label() { return t("柱"); } },
						{ value: "line", get label() { return t("线"); } },
					],
				},
				{ key: "name", get label() { return t("名称"); }, type: "text", get placeholder() { return t("（可空）"); }, width: "120px" },
				{ key: "values", get label() { return t("数值（逗号分隔）"); }, type: "text", placeholder: "12, 45, 78" },
			],
			default: [
				{ type: "bar", name: "", values: "12, 45, 78, 90" },
				{ type: "line", name: "", values: "10, 40, 70, 84" },
			],
			emptyRow: { type: "bar", name: "", values: "" },
		},
		{
			key: "palette",
			type: "select",
			get label() { return t("配色方案"); },
			default: XYCHART_PALETTE_THEME,
			options: (values) => [
				{ value: XYCHART_PALETTE_THEME, get label() { return t("跟随主题（默认）"); } },
				...XYCHART_PALETTE_PRESETS.map((preset) => ({ value: preset.id, label: preset.name })),
				...(textValue(values, "palette") === XYCHART_PALETTE_CUSTOM
					? [{ value: XYCHART_PALETTE_CUSTOM, get label() { return t("自定义（保留现有）"); } }]
					: []),
			],
			get help() { return t("写入 config.themeVariables.xyChart.plotColorPalette；8 个色槽按系列顺序循环，第 9 个系列回到第 1 色。自定义方案不会被表单改写。"); },
			disabled: xychartConfigDisabled,
		},
		{
			key: "showTitle",
			type: "select",
			get label() { return t("标题显示"); },
			default: "default",
			options: XYCHART_DISPLAY_OPTIONS,
			get help() { return t("写入 config.xyChart.showTitle；默认表示不写这个键，保留已有配置。"); },
			disabled: xychartConfigDisabled,
		},
		{
			key: "showLegend",
			type: "select",
			get label() { return t("图例显示"); },
			default: "default",
			options: XYCHART_DISPLAY_OPTIONS,
			get help() { return t("写入 config.xyChart.showLegend；默认表示不写这个键，保留已有配置。"); },
			disabled: xychartConfigDisabled,
		},
		{
			key: "showDataLabel",
			type: "select",
			get label() { return t("数值标签"); },
			default: "default",
			options: XYCHART_DISPLAY_OPTIONS,
			get help() { return t("写入 config.xyChart.showDataLabel；默认不显示数值，也不会写这个键。"); },
			disabled: xychartConfigDisabled,
		},
	],
	parse: (source) => inspectXychartForm(source).values,
	inspect: inspectXychartForm,
	rowIssue(row) {
		return xychartRowIssue(row as Record<string, string>);
	},
	validate(values) {
		const template = xychartTemplateFrom(values);
		const warnings = [
			validateXychart(values as unknown as XychartValues),
			xychartConfigIssue(template.leading),
		].filter((warning): warning is string => Boolean(warning));
		return warnings.length ? warnings.join("；") : null;
	},
	generate(values) {
		const template = xychartTemplateFrom(values);
		const header: XychartHeader = {
			title: textValue(values, "title"),
			xAxisMode: textValue(values, "xAxisMode") === "linear" ? "linear" : "band",
			xAxisTitle: textValue(values, "xAxisTitle"),
			xCategories: textValue(values, "xCategories"),
			xMin: textValue(values, "xMin"),
			xMax: textValue(values, "xMax"),
			yAxisTitle: textValue(values, "yAxisTitle"),
			yMin: textValue(values, "yMin"),
			yMax: textValue(values, "yMax"),
		};
		const config = applyXychartConfig(template.leading, xychartConfigDraft(values));
		return serializeXychart(template, header, rowsValue(values, "rows") as Array<Record<string, string>>, {
			leading: config.leading,
		});
	},
};

/* ------------------------------ registry ------------------------------ */

export const FORM_SPECS: FormSpec[] = [QUADRANT_SPEC, XYCHART_SPEC];

export function specForKind(kind: string): FormSpec | null {
	return FORM_SPECS.find((spec) => spec.kind === kind) ?? null;
}

