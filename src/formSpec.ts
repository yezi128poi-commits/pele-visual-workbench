/**
 * 结构化表单 → Mermaid 源码的“生成器”框架。
 *
 * 设计目标：
 * - 与具体图类型解耦：一种图 = 一份 FormSpec（字段定义 + parse + generate）。
 * - 字段类型只保留五种（text / number / date / select / rows），够覆盖绝大多数 Pele 图类型。
 * - generate 只产出标准 Mermaid 文本，交给 Pele 渲染，插件不参与排版。
 */
import { leadingEnd } from "./dataModel";
import type { FormCanvasSpec } from "./editor/formCanvas";
import { QUADRANT_CANVAS } from "./editor/quadrantCanvas";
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

const NEWLINE = String.fromCharCode(10);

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

export type FieldValue = string;
export type Row = Record<string, string>;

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

export type FormValues = Record<string, string | Row[]>;

export interface FormSpec {
	id: string;
	title: string;
	description?: string;
	/** 用来识别“这个代码块该用哪份表单”的图类型（与 detectKind 的返回值一致）。 */
	kind: string;
	fields: FieldDef[];
	/** 预填：从现有源码解析回表单值；解析不了就返回空对象。 */
	parse?: (source: string) => FormValues;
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

/* ------------------------------ timeline ------------------------------ */

export interface TimelineEntry {
	date: string;
	text: string;
	extra: string;
}

export const TIMELINE_SPEC: FormSpec = {
	id: "timeline",
	kind: "timeline",
	title: "时间线",
	description: "按年份/时间点罗列事件；同一节可以放多个事件。",
	fields: [
		{
			key: "direction",
			type: "select",
			label: "方向",
			options: [
				{ value: "", label: "自动（默认从左到右）" },
				{ value: "LR", label: "从左到右 LR" },
				{ value: "TD", label: "从上到下 TD" },
			],
			default: "",
			help: "TD 适合事件较多、横向空间不足的笔记。选择自动时保留源码里的 timeline，不额外写方向。",
		},
		{ key: "title", type: "text", label: "标题", placeholder: "产品发展历程" },
		{
			key: "rows",
			type: "rows",
			label: "事件",
			addLabel: "添加事件",
			help: "事件留空时写为只有时间的节点（period），不会自动补“事件”；补充单独填写时会写成事件后的子项。",
			columns: [
				{ key: "section", label: "分组", type: "text", placeholder: "（可空）", width: "90px" },
				{ key: "date", label: "时间", type: "text", placeholder: "2024 / 第一阶段", width: "110px" },
				{ key: "text", label: "事件", type: "text", placeholder: "发布 1.0" },
				{ key: "extra", label: "补充", type: "text", placeholder: "（可空）" },
			],
			default: [
				{ section: "", date: "2024", text: "立项", extra: "" },
				{ section: "", date: "2025", text: "内测", extra: "" },
			],
			emptyRow: { section: "", date: "", text: "", extra: "" },
		},
	],
	parse(source) {
		const values: FormValues = {};
		const rows: Row[] = [];
		let section = "";
		const { leading, rest } = splitLeading(source);
		withLeading(values, leading);
		for (const raw of rest.split(/\r?\n/)) {
			const line = raw.trim();
			if (!line || line.startsWith("%%")) continue;
			const keyword = /^timeline(?:\s+(LR|TD))?\s*$/i.exec(line);
			if (keyword) {
				values.direction = (keyword[1] ?? "").toUpperCase();
				continue;
			}
			if (/^timeline\b/i.test(line)) continue;
			if (/^accTitle\b/i.test(line) || /^accDescr\b/i.test(line)) continue;
			const titleMatch = /^title\s+(.+)$/i.exec(line);
			if (titleMatch) {
				values.title = titleMatch[1].trim();
				continue;
			}
			const sectionMatch = /^section\s+(.+)$/i.exec(line);
			if (sectionMatch) {
				section = sectionMatch[1].trim();
				continue;
			}
			// `: 事件` on its own line continues the previous time point.
			if (line.startsWith(":") && rows.length) {
				const last = rows[rows.length - 1];
				const more = line.slice(1).split(":").map((p) => p.trim()).filter(Boolean);
				last.extra = [last.extra, ...more].filter(Boolean).join(" : ");
				continue;
			}
			const parts = line.split(":").map((p) => p.trim());
			if (parts.length >= 2 && parts[0]) {
				rows.push({ section, date: parts[0], text: parts[1] ?? "", extra: parts.slice(2).filter(Boolean).join(" : ") });
			} else if (parts[0]) {
				rows.push({ section, date: parts[0], text: "", extra: "" });
			}
		}
		values.rows = rows;
		return values;
	},
	generate(values) {
		const direction = textValue(values, "direction").toUpperCase();
		const lines = startWith(values, direction === "LR" || direction === "TD" ? `timeline ${direction}` : "timeline");
		const title = textValue(values, "title");
		if (title) lines.push(`    title ${title}`);
		// Legacy single-section value applies to rows without their own section.
		const fallback = textValue(values, "section");
		let current = "";
		for (const row of rowsValue(values, "rows")) {
			if (!row.date) continue;
			const section = (row.section ?? "").trim() || fallback;
			if (section && section !== current) {
				lines.push(`    section ${section}`);
				current = section;
			}
			// 只有时间、没有事件时保持 Pele 的 period 语义，不要补一个假的“事件”。
			const text = (row.text ?? "").trim();
			const extra = (row.extra ?? "").trim();
			const parts = [row.date];
			if (text) parts.push(text);
			if (extra) {
				if (!text) parts.push("事件");
				parts.push(extra);
			}
			lines.push(`${section ? "        " : "    "}${parts.join(" : ")}`);
		}
		return lines.join(NEWLINE);
	},
};

/* ------------------------------- kanban ------------------------------- */

export interface KanbanCard {
	text: string;
}

export interface KanbanColumn {
	title: string;
	cards: string[];
}

export const KANBAN_SPEC: FormSpec = {
	id: "kanban",
	kind: "kanban",
	title: "看板",
	description: "列 + 卡片；每行一张卡片，用「列名」归组。",
	fields: [
		{ key: "title", type: "text", label: "标题（可选，作为注释）", placeholder: "发布流程" },
		{
			key: "rows",
			type: "rows",
			label: "卡片",
			addLabel: "添加卡片",
			columns: [
				{ key: "column", label: "列", type: "text", placeholder: "待办", width: "140px" },
				{ key: "card", label: "卡片", type: "text", placeholder: "写文档" },
			],
			default: [
				{ column: "待办", card: "需求梳理" },
				{ column: "进行中", card: "写代码" },
				{ column: "已完成", card: "立项" },
			],
			emptyRow: { column: "", card: "" },
		},
	],
	parse(source) {
		const values: FormValues = {};
		const rows: Row[] = [];
		let column = "";
		let columnIndent: number | null = null;
		const { leading, rest } = splitLeading(source);
		withLeading(values, leading);
		for (const raw of rest.split(/\r?\n/)) {
			const line = raw.replace(/\s+$/, "");
			const trimmed = line.trim();
			if (!trimmed || /^kanban\b/i.test(trimmed)) continue;
			if (/^accTitle\b/i.test(trimmed) || /^accDescr\b/i.test(trimmed)) continue;
			if (/^%%/.test(trimmed)) {
				// `%% fixture: …` 是验收夹具的元数据，不能当成看板标题带进图里。
				if (!/^%%\s*fixture:/i.test(trimmed) && columnIndent === null) values.title = trimmed.replace(/^%%\s*/, "");
				continue;
			}
			const indent = line.length - line.trimStart().length;
			// 列/卡片 id 允许中文与任意非空白字符（`待办[待办]` 也是合法写法）。
			const bracket = /^[^\s[\]]+\[(.*)\]$/.exec(trimmed);
			// 列与卡片靠缩进区分：第一层是列，更深一层才是卡片。
			if (columnIndent === null || indent <= columnIndent) {
				if (!bracket) continue;
				column = bracket[1].trim();
				columnIndent = indent;
				continue;
			}
			// Pele 允许卡片直接写文字（模板里的 `选题池` 就是这种写法）。
			rows.push({ column: column || "待办", card: (bracket ? bracket[1] : trimmed).trim() });
		}
		values.rows = rows;
		return values;
	},
	generate(values) {
		const lines = startWith(values, "kanban");
		const title = textValue(values, "title");
		if (title) lines.push(`    %% ${title}`);
		const order: string[] = [];
		const grouped = new Map<string, string[]>();
		for (const row of rowsValue(values, "rows")) {
			if (!row.card) continue;
			const column = row.column || "待办";
			if (!grouped.has(column)) {
				grouped.set(column, []);
				order.push(column);
			}
			grouped.get(column)?.push(row.card);
		}
		order.forEach((column, index) => {
			lines.push(`    col${index + 1}[${column}]`);
			(grouped.get(column) ?? []).forEach((card, cardIndex) => {
				lines.push(`        card${index + 1}_${cardIndex + 1}[${card}]`);
			});
		});
		return lines.join(NEWLINE);
	},
};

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
	title: "四象限",
	description: "两个轴 + 若干点；坐标范围 0–1。点样式写 Pele 原生属性，源码里显式 style / classDef 优先。",
	fields: [
		{ key: "title", type: "text", label: "图表标题", placeholder: "需求优先级" },
		{ key: "xLow", type: "text", label: "X 轴左端", placeholder: "低成本" },
		{ key: "xHigh", type: "text", label: "X 轴右端", placeholder: "高成本" },
		{ key: "yLow", type: "text", label: "Y 轴下端", placeholder: "低价值" },
		{ key: "yHigh", type: "text", label: "Y 轴上端", placeholder: "高价值" },
		{ key: "q1", type: "text", label: "象限 1", placeholder: "先做" },
		{ key: "q2", type: "text", label: "象限 2", placeholder: "计划" },
		{ key: "q3", type: "text", label: "象限 3", placeholder: "可选" },
		{ key: "q4", type: "text", label: "象限 4", placeholder: "放弃" },
		{
			key: "rows",
			type: "rows",
			label: "点",
			addLabel: "添加点",
			help: "点颜色 / 描边颜色写 #rrggbb；描边粗细写 3px（只写 3 会自动补 px）。描边颜色要配合描边粗细才会显示。带 classDef、::: 或未识别样式键的图会改用源码编辑。",
			columns: [
				{ key: "label", label: "点名称", type: "text", placeholder: "离线导出" },
				{ key: "x", label: "X 位置", type: "number", placeholder: "0.3" },
				{ key: "y", label: "Y 位置", type: "number", placeholder: "0.8" },
				{ key: "radius", label: "点大小", type: "number", placeholder: "9", width: "86px" },
				{ key: "color", label: "点颜色", type: "text", placeholder: "#ff0000", width: "110px" },
				{ key: "strokeColor", label: "描边颜色", type: "text", placeholder: "#00aa00", width: "110px" },
				{ key: "strokeWidth", label: "描边粗细", type: "text", placeholder: "3px", width: "96px" },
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
	rowIssue(row) {
		const touched = ["label", "x", "y", "radius", "color", "strokeColor", "strokeWidth"].some((key) => (row[key] ?? "").trim());
		if (!touched) return null;
		const issues: string[] = [];
		if (!(row.label ?? "").trim()) issues.push("点名称不能为空");
		for (const key of ["x", "y"]) {
			const raw = (row[key] ?? "").trim();
			const value = Number(raw);
			if (raw === "" || !Number.isFinite(value) || value < 0 || value > 1) issues.push(`${key.toUpperCase()} 位置需在 0–1`);
		}
		const radius = (row.radius ?? "").trim();
		if (radius && !/^\d+$/.test(radius)) issues.push("点大小需为整数");
		for (const key of ["color", "strokeColor"]) {
			const value = (row[key] ?? "").trim();
			if (value && !/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) issues.push(`${key === "color" ? "点颜色" : "描边颜色"}需为 #rrggbb`);
		}
		const width = (row.strokeWidth ?? "").trim();
		if (width && !/^(?:\d+)(?:px)?$/i.test(width)) issues.push("描边粗细写 3px");
		if ((row.strokeColor ?? "").trim() && !width) issues.push("设置描边颜色后需填写描边粗细，否则 Pele 不显示描边");
		return issues.length ? issues.join("；") : null;
	},
	allowEmptyRows: true,
	validate(values) {
		const raw = textValue(values, "__template");
		if (!raw) return null;
		try {
			const template = JSON.parse(raw) as QuadrantTemplate;
			if (template.leading.some((line) => /^\s*quadrant[1-4]TextFill\s*:/i.test(line))) {
				return "Pele 当前未应用象限文字颜色（quadrant1TextFill 等）；配置已原样保留。";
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
	{ value: "default", label: "默认" },
	{ value: "on", label: "显示" },
	{ value: "off", label: "隐藏" },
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

export const XYCHART_SPEC: FormSpec = {
	id: "xychart",
	kind: "xychart",
	title: "XY 图",
	description: "柱线组合图；X 轴可写分类或数值范围，系列按行顺序绘制。",
	fields: [
		{ key: "title", type: "text", label: "图表标题", placeholder: "月度产出" },
		{
			key: "xAxisMode",
			type: "select",
			label: "X 轴类型",
			default: "band",
			options: [
				{ value: "band", label: "分类" },
				{ value: "linear", label: "数值范围" },
			],
			help: "分类模式写下面的分类；数值范围模式写最小值和最大值。",
		},
		{ key: "xAxisTitle", type: "text", label: "X 轴标题（可选）", placeholder: "月份" },
		{
			key: "xCategories",
			type: "text",
			label: "X 轴分类",
			placeholder: "一月, 二月, 三月",
			help: "用逗号分隔；分类名里含逗号时用英文引号，例如 \"A,B\"。",
			visible: (values) => textValue(values, "xAxisMode") !== "linear",
		},
		{
			key: "xMin",
			type: "number",
			label: "X 轴最小值",
			placeholder: "0",
			visible: (values) => textValue(values, "xAxisMode") === "linear",
		},
		{
			key: "xMax",
			type: "number",
			label: "X 轴最大值",
			placeholder: "10",
			visible: (values) => textValue(values, "xAxisMode") === "linear",
		},
		{ key: "yAxisTitle", type: "text", label: "Y 轴标题（可选）", placeholder: "产出" },
		{ key: "yMin", type: "number", label: "Y 轴最小值", placeholder: "0" },
		{ key: "yMax", type: "number", label: "Y 轴最大值", placeholder: "100" },
		{
			key: "rows",
			type: "rows",
			label: "系列",
			addLabel: "添加系列",
			reorder: true,
			help: "类型可选柱或线；数值用逗号分隔。系列里的点标签（例如 25 \"上线\"）会退回源码编辑，避免改写时丢失。",
			columns: [
				{
					key: "type",
					label: "类型",
					type: "select",
					width: "90px",
					options: [
						{ value: "bar", label: "柱" },
						{ value: "line", label: "线" },
					],
				},
				{ key: "name", label: "名称", type: "text", placeholder: "（可空）", width: "120px" },
				{ key: "values", label: "数值（逗号分隔）", type: "text", placeholder: "12, 45, 78" },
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
			label: "配色方案",
			default: XYCHART_PALETTE_THEME,
			options: (values) => [
				{ value: XYCHART_PALETTE_THEME, label: "跟随主题（默认）" },
				...XYCHART_PALETTE_PRESETS.map((preset) => ({ value: preset.id, label: preset.name })),
				...(textValue(values, "palette") === XYCHART_PALETTE_CUSTOM
					? [{ value: XYCHART_PALETTE_CUSTOM, label: "自定义（保留现有）" }]
					: []),
			],
			help: "写入 config.themeVariables.xyChart.plotColorPalette；8 个色槽按系列顺序循环，第 9 个系列回到第 1 色。自定义方案不会被表单改写。",
			disabled: xychartConfigDisabled,
		},
		{
			key: "showTitle",
			type: "select",
			label: "标题显示",
			default: "default",
			options: XYCHART_DISPLAY_OPTIONS,
			help: "写入 config.xyChart.showTitle；默认表示不写这个键，保留已有配置。",
			disabled: xychartConfigDisabled,
		},
		{
			key: "showLegend",
			type: "select",
			label: "图例显示",
			default: "default",
			options: XYCHART_DISPLAY_OPTIONS,
			help: "写入 config.xyChart.showLegend；默认表示不写这个键，保留已有配置。",
			disabled: xychartConfigDisabled,
		},
		{
			key: "showDataLabel",
			type: "select",
			label: "数值标签",
			default: "default",
			options: XYCHART_DISPLAY_OPTIONS,
			help: "写入 config.xyChart.showDataLabel；默认不显示数值，也不会写这个键。",
			disabled: xychartConfigDisabled,
		},
	],
	parse(source) {
		const parsed = parseXychartTemplate(source);
		const config = readXychartConfig(parsed.template.leading);
		return {
			...parsed.values,
			palette: config.palette,
			showTitle: config.showTitle,
			showLegend: config.showLegend,
			showDataLabel: config.showDataLabel,
			__configBlocked: config.blocked ? "1" : "",
		} as unknown as FormValues;
	},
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

export const FORM_SPECS: FormSpec[] = [TIMELINE_SPEC, KANBAN_SPEC, QUADRANT_SPEC, XYCHART_SPEC];

export function specForKind(kind: string): FormSpec | null {
	return FORM_SPECS.find((spec) => spec.kind === kind) ?? null;
}

