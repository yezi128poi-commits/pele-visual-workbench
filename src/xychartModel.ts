/**
 * xychart 的结构模型：只认识 Pele 已经能解析的常用指令，并把原始行保留下来。
 *
 * 表单不是"重新生成整张图"，而是：
 * - 未修改的行继续用原文；
 * - 只重写用户真正改动过的 title / x-axis / y-axis / 系列行；
 * - 点标签、未知指令、重复指令等无法安全往返的写法在入口处退回源码。
 *
 * 这样即使 Pele 能渲染，也不会因为插件重新排版而丢掉注释、无障碍描述或
 * 用户手写的格式。
 */
import { t } from "./i18n";
import { NEWLINE } from "./text";
import { leadingEnd } from "./dataModel";

const NUMBER_RE = /^-?(?:\d+(?:\.\d*)?|\.\d+)$/;

export type XychartAxisMode = "band" | "linear";

export interface XychartAxis {
	raw: string;
	mode: XychartAxisMode;
	title: string;
	categories: string[];
	min: string;
	max: string;
}

export interface XychartSeries {
	raw: string;
	type: "line" | "bar";
	name: string;
	values: string[];
	key: string;
}

export type XychartEntry =
	| { kind: "title"; raw: string; value: string }
	| { kind: "x"; raw: string; axis: XychartAxis }
	| { kind: "y"; raw: string; axis: XychartAxis }
	| { kind: "series"; raw: string; series: XychartSeries }
	| { kind: "other"; raw: string };

export interface XychartTemplate {
	source: string;
	newline: "\n" | "\r\n";
	indent: string;
	leading: string[];
	keywordRaw: string;
	titleValue: string;
	xAxis?: XychartAxis;
	yAxis?: XychartAxis;
	series: XychartSeries[];
	entries: XychartEntry[];
}

export interface XychartIssue {
	text: string;
	line: number;
}

export type XychartValues = Record<string, string | Array<Record<string, string>>>;

export interface XychartHeader {
	title: string;
	xAxisMode: XychartAxisMode;
	xAxisTitle: string;
	xCategories: string;
	xMin: string;
	xMax: string;
	yAxisTitle: string;
	yMin: string;
	yMax: string;
}

export interface XychartParse {
	template: XychartTemplate;
	values: XychartValues;
	issues: XychartIssue[];
}

function emptyTemplate(leading: string[] = []): XychartTemplate {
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

function unquote(text: string): string {
	const trimmed = text.trim();
	if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
		return trimmed.slice(1, -1).replace(/#quot;/g, '"');
	}
	return trimmed;
}

function quoted(text: string): string {
	return '"' + text.replace(/"/g, "#quot;").replace(/\r?\n/g, "<br/>") + '"';
}

function validNumber(value: string): boolean {
	return NUMBER_RE.test(value.trim());
}

/** 逗号分隔的系列数值；空项或非数字返回 null。点标签由调用方单独拒绝。 */
export function parseSeriesValues(text: string): string[] | null {
	const parts = text.split(",").map((part) => part.trim());
	if (parts.length === 0 || parts.some((part) => part === "" || !validNumber(part))) return null;
	return parts;
}

function splitCategories(body: string): string[] | null {
	const out: string[] = [];
	let current = "";
	let quotedPart = false;
	for (const char of body) {
		if (char === '"') {
			quotedPart = !quotedPart;
			current += char;
			continue;
		}
		if (char === "," && !quotedPart) {
			const piece = unquote(current);
			if (!piece) return null;
			out.push(piece);
			current = "";
			continue;
		}
		current += char;
	}
	if (quotedPart) return null;
	const last = unquote(current);
	if (!last) return null;
	out.push(last);
	return out;
}

function categoriesFromText(text: string): string[] | null {
	if (!text.trim()) return [];
	return splitCategories(text);
}

function parseBandAxis(rest: string): { title: string; categories: string[] } | null {
	const match = /^(?:"((?:[^"]|"")*)"\s*)?\[(.*)\]$/.exec(rest);
	if (!match) return null;
	const categories = splitCategories(match[2]);
	if (!categories || categories.length === 0) return null;
	return { title: match[1] ? match[1].replace(/#quot;/g, '"') : "", categories };
}

function parseRangeAxis(rest: string): { title: string; min: string; max: string } | null {
	const match = /^(?:"((?:[^"]|"")*)"\s*)?(-?(?:\d+(?:\.\d*)?|\.\d+))\s*-->\s*(-?(?:\d+(?:\.\d*)?|\.\d+))$/.exec(rest);
	if (!match) return null;
	return { title: match[1] ? match[1].replace(/#quot;/g, '"') : "", min: match[2], max: match[3] };
}

function parseAxis(raw: string, trimmed: string, kind: "x" | "y"): XychartAxis | null {
	const head = /^(x|y)-axis\b(.*)$/i.exec(trimmed);
	if (!head) return null;
	const rest = head[2].trim();
	if (kind === "x") {
		const band = parseBandAxis(rest);
		if (band) {
			return { raw, mode: "band", title: band.title, categories: band.categories, min: "", max: "" };
		}
	}
	const range = parseRangeAxis(rest);
	if (!range) return null;
	return { raw, mode: "linear", title: range.title, categories: [], min: range.min, max: range.max };
}

function parseTitle(trimmed: string): string | null {
	const value = unquote(trimmed.replace(/^title\b\s*/i, ""));
	return value || null;
}

function parseSeries(raw: string, trimmed: string, index: number): { series: XychartSeries; pointLabels: boolean } | null {
	const match = /^(line|bar)\b\s*(.*?)\s*\[(.*)\]\s*$/i.exec(trimmed);
	if (!match) return null;
	const type = match[1].toLowerCase() === "bar" ? "bar" : "line";
	const nameRaw = match[2].trim();
	const name = nameRaw.startsWith('"') && nameRaw.endsWith('"') ? unquote(nameRaw) : nameRaw;
	if (match[3].includes('"')) {
		return { series: { raw, type, name, values: [], key: "s" + String(index + 1) }, pointLabels: true };
	}
	const values = parseSeriesValues(match[3]);
	if (!values) return null;
	return { series: { raw, type, name, values, key: "s" + String(index + 1) }, pointLabels: false };
}

export function parseXychartTemplate(source: string): XychartParse {
	const lines = source.split(/\r?\n/);
	const newline: "\n" | "\r\n" = source.includes("\r\n") ? "\r\n" : "\n";
	const start = leadingEnd(lines);
	const leading = lines.slice(0, start);
	const keywordLine = lines[start] ?? "";
	const indentMatch = /^(\s*)/.exec(keywordLine);
	// 关键字通常顶格，正文缩进得更深：优先沿用关键字缩进，其次取第一条正文的缩进。
	const bodyIndent = /^(\s+)\S/.exec(lines[start + 1] ?? "")?.[1] ?? "";
	const indent = (indentMatch?.[1] ?? "") || bodyIndent || "    ";
	const issues: XychartIssue[] = [];
	const template: XychartTemplate = {
		source,
		newline,
		indent,
		leading,
		keywordRaw: keywordLine.trim() || "xychart",
		titleValue: "",
		series: [],
		entries: [],
	};

	if (!keywordLine.trim()) {
		return { template, values: valuesOf(template), issues };
	}
	if (!/^\s*xychart(?:-beta)?(?:\s+horizontal)?\s*$/i.test(keywordLine)) {
		issues.push({ text: keywordLine.trim(), line: start + 1 });
	}

	let titleSeen = false;
	let xSeen = false;
	let ySeen = false;
	for (let i = start + 1; i < lines.length; i += 1) {
		const raw = lines[i];
		const trimmed = raw.trim();
		const line = i + 1;
		if (!trimmed || trimmed.startsWith("%%") || /^acc(?:Title|Descr)\b/i.test(trimmed)) {
			template.entries.push({ kind: "other", raw });
			continue;
		}
		if (/^title\b/i.test(trimmed)) {
			if (titleSeen) {
				issues.push({ text: trimmed, line });
				template.entries.push({ kind: "other", raw });
				continue;
			}
			const value = parseTitle(trimmed);
			if (value === null) {
				issues.push({ text: trimmed, line });
				template.entries.push({ kind: "other", raw });
				continue;
			}
			titleSeen = true;
			template.titleValue = value;
			template.entries.push({ kind: "title", raw, value });
			continue;
		}
		if (/^x-axis\b/i.test(trimmed) || /^y-axis\b/i.test(trimmed)) {
			const kind = /^x-axis\b/i.test(trimmed) ? "x" : "y";
			if ((kind === "x" && xSeen) || (kind === "y" && ySeen)) {
				issues.push({ text: trimmed, line });
				template.entries.push({ kind: "other", raw });
				continue;
			}
			const axis = parseAxis(raw, trimmed, kind);
			if (!axis) {
				issues.push({ text: trimmed, line });
				template.entries.push({ kind: "other", raw });
				continue;
			}
			if (kind === "x") {
				xSeen = true;
				template.xAxis = axis;
				template.entries.push({ kind: "x", raw, axis });
			} else {
				ySeen = true;
				template.yAxis = axis;
				template.entries.push({ kind: "y", raw, axis });
			}
			continue;
		}
		if (/^(line|bar)\b/i.test(trimmed)) {
			const parsed = parseSeries(raw, trimmed, template.series.length);
			if (!parsed || parsed.pointLabels) {
				issues.push({ text: trimmed, line });
				template.entries.push({ kind: "other", raw });
				continue;
			}
			template.series.push(parsed.series);
			template.entries.push({ kind: "series", raw, series: parsed.series });
			continue;
		}
		issues.push({ text: trimmed, line });
		template.entries.push({ kind: "other", raw });
	}

	return { template, values: valuesOf(template), issues };
}

function valuesOf(template: XychartTemplate): XychartValues {
	const values: XychartValues = {
		title: template.titleValue,
		xAxisMode: template.xAxis?.mode ?? "band",
		xAxisTitle: template.xAxis?.title ?? "",
		xCategories: template.xAxis?.mode === "band" ? template.xAxis.categories.join(", ") : "",
		xMin: template.xAxis?.mode === "linear" ? template.xAxis.min : "",
		xMax: template.xAxis?.mode === "linear" ? template.xAxis.max : "",
		yAxisTitle: template.yAxis?.title ?? "",
		yMin: template.yAxis?.min ?? "",
		yMax: template.yAxis?.max ?? "",
		rows: template.series.map((series) => {
			const valuesText = series.values.join(", ");
			return {
				type: series.type,
				name: series.name,
				values: valuesText,
				__key: series.key,
				__raw: series.raw.trim(),
				__o: JSON.stringify({ type: series.type, name: series.name, values: valuesText }),
			};
		}),
		__template: JSON.stringify(template),
	};
	if (template.leading.length) values.leading = template.leading.join(NEWLINE);
	return values;
}

export function unsupportedXychartSyntax(source: string): XychartIssue[] {
	return parseXychartTemplate(source).issues;
}

function valueOf(values: XychartValues, key: string): string {
	const raw = values[key];
	return typeof raw === "string" ? raw.trim() : "";
}

function rowsOf(values: XychartValues): Array<Record<string, string>> {
	const raw = values.rows;
	if (!Array.isArray(raw)) return [];
	return raw
		.map((row) => {
			const out: Record<string, string> = {};
			for (const [key, value] of Object.entries(row)) out[key] = String(value ?? "").trim();
			return out;
		})
		.filter((row) => (row.values ?? "").length > 0);
}

function headerOf(values: XychartValues): XychartHeader {
	return {
		title: valueOf(values, "title"),
		xAxisMode: valueOf(values, "xAxisMode") === "linear" ? "linear" : "band",
		xAxisTitle: valueOf(values, "xAxisTitle"),
		xCategories: valueOf(values, "xCategories"),
		xMin: valueOf(values, "xMin"),
		xMax: valueOf(values, "xMax"),
		yAxisTitle: valueOf(values, "yAxisTitle"),
		yMin: valueOf(values, "yMin"),
		yMax: valueOf(values, "yMax"),
	};
}

function sameCategories(text: string, categories: string[]): boolean {
	const parsed = categoriesFromText(text);
	return parsed !== null && parsed.join("\u0000") === categories.join("\u0000");
}

function titleChanged(template: XychartTemplate, header: XychartHeader): boolean {
	return template.titleValue !== header.title;
}

function xChanged(template: XychartTemplate, header: XychartHeader): boolean {
	const x = template.xAxis;
	if (!x) {
		if (header.xAxisMode !== "band" || header.xAxisTitle || header.xMin || header.xMax) return true;
		return (categoriesFromText(header.xCategories)?.length ?? 0) > 0;
	}
	if (x.mode !== header.xAxisMode || x.title !== header.xAxisTitle) return true;
	if (x.mode === "band") return !sameCategories(header.xCategories, x.categories);
	return x.min !== header.xMin || x.max !== header.xMax;
}

function yChanged(template: XychartTemplate, header: XychartHeader): boolean {
	const y = template.yAxis;
	if (!y) return Boolean(header.yAxisTitle || header.yMin || header.yMax);
	return y.title !== header.yAxisTitle || y.min !== header.yMin || y.max !== header.yMax;
}

function sameHeader(template: XychartTemplate, header: XychartHeader): boolean {
	return !titleChanged(template, header) && !xChanged(template, header) && !yChanged(template, header);
}

function sameRows(template: XychartTemplate, rows: Array<Record<string, string>>): boolean {
	if (rows.length !== template.series.length) return false;
	return rows.every((row, index) => {
		const series = template.series[index];
		if ((row.__key ?? "") !== series.key) return false;
		if ((row.type ?? "").toLowerCase() !== series.type) return false;
		if ((row.name ?? "") !== series.name) return false;
		const values = parseSeriesValues(row.values ?? "");
		return values !== null && values.join(",") === series.values.join(",");
	});
}

function headerLines(template: XychartTemplate, header: XychartHeader): { title: string | null; x: string | null; y: string | null } {
	const indent = template.indent;
	const title = header.title ? indent + "title " + quoted(header.title) : null;
	let x: string | null = null;
	if (header.xAxisMode === "band") {
		const categories = categoriesFromText(header.xCategories);
		if (categories === null) throw new Error(t("X 轴分类里有空项，请用逗号分隔非空分类"));
		if (categories.length) {
			const titlePart = header.xAxisTitle ? " " + quoted(header.xAxisTitle) : "";
			x = indent + "x-axis" + titlePart + " [" + categories.map(quoted).join(", ") + "]";
		} else if (header.xAxisTitle) {
			throw new Error(t("填写 X 轴标题时还需要至少一个分类"));
		}
	} else if (header.xMin || header.xMax || header.xAxisTitle) {
		if (!validNumber(header.xMin) || !validNumber(header.xMax)) throw new Error(t("X 轴数值范围需要同时填写最小值和最大值"));
		const titlePart = header.xAxisTitle ? " " + quoted(header.xAxisTitle) : "";
		x = indent + "x-axis" + titlePart + " " + header.xMin + " --> " + header.xMax;
	}
	let y: string | null = null;
	if (header.yAxisTitle || header.yMin || header.yMax) {
		if (!validNumber(header.yMin) || !validNumber(header.yMax)) throw new Error(t("Y 轴需要同时填写最小值和最大值"));
		const titlePart = header.yAxisTitle ? " " + quoted(header.yAxisTitle) : "";
		y = indent + "y-axis" + titlePart + " " + header.yMin + " --> " + header.yMax;
	}
	return { title, x, y };
}

function seriesLine(template: XychartTemplate, row: Record<string, string>): string {
	const type = (row.type ?? "").toLowerCase();
	if (type !== "line" && type !== "bar") throw new Error(t("系列类型只能是 line 或 bar"));
	const values = parseSeriesValues(row.values ?? "");
	if (!values) throw new Error(t("系列数值需为逗号分隔的数字"));
	const name = row.name ?? "";
	const namePart = name ? " " + quoted(name) : "";
	return template.indent + type + namePart + " [" + values.join(", ") + "]";
}

function sameRow(row: Record<string, string>, template: XychartTemplate): boolean {
	const series = template.series.find((item) => item.key === row.__key);
	if (!series || !row.__raw) return false;
	const values = parseSeriesValues(row.values ?? "");
	return (
		values !== null &&
		(row.type ?? "").toLowerCase() === series.type &&
		(row.name ?? "") === series.name &&
		values.join(",") === series.values.join(",")
	);
}

export interface XychartSerializeOptions {
	/** 表单改写了配置时传入新的 leading；只改配置也要落盘。 */
	leading?: readonly string[];
}

function sameLines(a: readonly string[], b: readonly string[]): boolean {
	return a.length === b.length && a.every((line, index) => line === b[index]);
}

/** 把表单值写成源码；未修改时返回原文，保证无意义保存不会重排。 */
export function serializeXychart(
	template: XychartTemplate,
	header: XychartHeader,
	rows: Array<Record<string, string>>,
	options: XychartSerializeOptions = {},
): string {
	const leading = options.leading ?? template.leading;
	const leadingChanged = !sameLines(leading, template.leading);
	if (!leadingChanged && sameHeader(template, header) && sameRows(template, rows)) return template.source;
	const lines: string[] = [...leading, template.keywordRaw];
	const headerLinesOut = headerLines(template, header);
	const titleDiff = titleChanged(template, header);
	const xDiff = xChanged(template, header);
	const yDiff = yChanged(template, header);
	const hasTitle = template.entries.some((entry) => entry.kind === "title");
	const hasX = template.entries.some((entry) => entry.kind === "x");
	const hasY = template.entries.some((entry) => entry.kind === "y");
	if (!hasTitle && headerLinesOut.title) lines.push(headerLinesOut.title);
	if (!hasX && headerLinesOut.x) lines.push(headerLinesOut.x);
	if (!hasY && headerLinesOut.y) lines.push(headerLinesOut.y);

	const orderSame = sameRows(template, rows);
	let seriesIndex = 0;
	let seriesWritten = false;
	for (const entry of template.entries) {
		if (entry.kind === "title") {
			if (!titleDiff) lines.push(entry.raw);
			else if (headerLinesOut.title) lines.push(headerLinesOut.title);
		} else if (entry.kind === "x") {
			if (!xDiff) lines.push(entry.raw);
			else if (headerLinesOut.x) lines.push(headerLinesOut.x);
		} else if (entry.kind === "y") {
			if (!yDiff) lines.push(entry.raw);
			else if (headerLinesOut.y) lines.push(headerLinesOut.y);
		} else if (entry.kind === "series") {
			if (orderSame) {
				const row = rows[seriesIndex];
				seriesIndex += 1;
				if (row) {
					const original = template.series[seriesIndex - 1];
					const values = parseSeriesValues(row.values ?? "") ?? [];
					const changed =
						(row.type ?? "").toLowerCase() !== original.type ||
						(row.name ?? "") !== original.name ||
						values.join(",") !== original.values.join(",");
					lines.push(changed ? seriesLine(template, row) : (row.__raw ? template.indent + row.__raw : entry.raw));
				}
				seriesWritten = true;
			} else if (!seriesWritten) {
				for (const row of rows) {
					lines.push(row.__raw && sameRow(row, template) ? template.indent + row.__raw : seriesLine(template, row));
				}
				seriesWritten = true;
			}
		} else {
			lines.push(entry.raw);
		}
	}
	if (!seriesWritten) {
		for (const row of rows) {
			lines.push(row.__raw && sameRow(row, template) ? template.indent + row.__raw : seriesLine(template, row));
		}
	}
	return lines.join(template.newline);
}

/** 行内校验：只检查这一行本身；跨字段的轴长度不一致由 validate 处理。 */
export function xychartRowIssue(row: Record<string, string>): string | null {
	if (!(row.values ?? "").trim()) return null;
	const type = (row.type ?? "").trim().toLowerCase();
	if (type !== "line" && type !== "bar") return t("系列类型选 line 或 bar");
	if (!parseSeriesValues(row.values ?? "")) return t("系列数值需为逗号分隔的数字");
	return null;
}

/** 表单顶部的非阻塞提示：数据不会被删，但 Pele 可能按分类数截断。 */
export function validateXychart(values: XychartValues): string | null {
	const header = headerOf(values);
	const rows = rowsOf(values);
	const warnings: string[] = [];
	const categories = header.xAxisMode === "band" ? categoriesFromText(header.xCategories) : [];
	if (header.xAxisMode === "band" && categories === null) warnings.push(t("X 轴分类有空项，请用逗号分隔"));
	if (header.xAxisMode === "linear" && (header.xMin === "") !== (header.xMax === "")) warnings.push(t("X 轴数值范围需要同时填写最小值和最大值"));
	if (header.yAxisTitle && (!validNumber(header.yMin) || !validNumber(header.yMax))) warnings.push(t("Y 轴标题需要同时填写最小值和最大值"));
	if (header.xAxisMode === "band" && categories && categories.length > 0) {
		for (const row of rows) {
			if (!(row.values ?? "").trim()) {
				if ((row.name ?? "").trim()) warnings.push(t("「{0}」还没有数值，保存时会跳过", row.name.trim()));
				continue;
			}
			const parsed = parseSeriesValues(row.values ?? "");
			if (!parsed) continue;
			if (parsed.length !== categories.length) {
				const name = row.name || t("未命名系列");
				warnings.push(t("X 轴有 {0} 个分类，「{1}」有 {2} 个数值；Pele 会按分类数截断或留空，笔记里的数值不会被删除", categories.length, name, parsed.length));
			}
		}
	}
	return warnings.length ? warnings.join(t("；")) : null;
}
