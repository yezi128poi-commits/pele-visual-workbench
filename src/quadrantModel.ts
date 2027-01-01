/**
 * 四象限图（quadrantChart）的行级模型。
 *
 * 表单只负责“直接写在点上的原生样式”，并且尽量做到：
 * - 未改动的行原样写回（包括缩进、点样式顺序、引号写法）；
 * - 非点行（注释、空行、未识别的指令）原样保留；
 * - 只重写用户实际修改过的指令/点。
 *
 * classDef、:::class 和未知点样式键由结构编辑器原样保留并提示。
 */
import { NEWLINE } from "./text";
import { leadingEnd } from "./dataModel";


export type QuadrantHeaderKey = "title" | "xLow" | "xHigh" | "yLow" | "yHigh" | "q1" | "q2" | "q3" | "q4";

export interface QuadrantPointStyle {
	radius: string;
	color: string;
	strokeColor: string;
	strokeWidth: string;
}

export interface QuadrantPointLine extends QuadrantPointStyle {
	indent: number;
	label: string;
	/** 原始 label token（可能带引号），未改标签时直接复用。 */
	labelToken: string;
	className: string;
	x: string;
	y: string;
	/** 无法归类的样式片段由序列化器原样保留。 */
	unsupported: string[];
}

export interface QuadrantRow extends QuadrantPointStyle {
	label: string;
	x: string;
	y: string;
	__key: string;
	__indent: string;
	__raw: string;
	__labelToken: string;
	__className: string;
	__unsupported: string[];
	__o: string;
}

export interface QuadrantEntry {
	kind: "title" | "xaxis" | "yaxis" | "quadrant" | "point" | "other";
	raw: string;
	indent: number;
	/** point 用 pN，directive 用 header key。 */
	key?: string;
	slot?: number;
}

export interface QuadrantTemplate {
	leading: string[];
	keywordRaw: string;
	/** 源文件换行符；解析时记录，序列化时保持。 */
	newline?: "\n" | "\r\n";
	header: Record<QuadrantHeaderKey, string>;
	entries: QuadrantEntry[];
}

export interface QuadrantParseResult {
	template: QuadrantTemplate;
	values: Record<string, string | QuadrantRow[]>;
	rows: QuadrantRow[];
	issues: { text: string; line: number }[];
}

function emptyHeader(): Record<QuadrantHeaderKey, string> {
	return { title: "", xLow: "", xHigh: "", yLow: "", yHigh: "", q1: "", q2: "", q3: "", q4: "" };
}

function indentOf(line: string): number {
	return line.length - line.trimStart().length;
}

function unquoteText(raw: string): string {
	const text = raw.trim();
	if (text.length >= 2 && text.startsWith('"') && text.endsWith('"')) {
		return text.slice(1, -1).replace(/#quot;/g, '"').replace(/<br\s*\/?>/gi, "\n");
	}
	return text;
}

function quotePointLabel(label: string): string {
	const escaped = label.replace(/"/g, "#quot;").replace(/\r?\n/g, " ");
	return '"' + escaped + '"';
}

/** 只在 Pele 会把冒号/方括号当成语法时加引号；空格标签本身是合法的。 */
function formatPointLabel(label: string, wasQuoted: boolean): string {
	if (wasQuoted || /[:\]\["]/.test(label) || /^\s|\s$|^(?:title|[xy]-axis|quadrant-[1-4]|classDef|style)\s/i.test(label)) return quotePointLabel(label);
	return label;
}

function formatDirectiveText(text: string): string {
	const value = text.trim();
	if (!value) return "";
	if (/-->/.test(value) || value.startsWith('"')) return '"' + value.replace(/"/g, "#quot;") + '"';
	return value;
}

/** 拆 label / 可选 :::class；class 出现在 point_start 之前。 */
function splitPointPrefix(prefix: string): { labelToken: string; className: string } {
	const match = /:::\s*([^\s:]+)\s*$/.exec(prefix);
	if (!match) return { labelToken: prefix.trim(), className: "" };
	return { labelToken: prefix.slice(0, match.index).trim(), className: match[1] };
}

/** 解析一行点：只在 : [ 之后读取样式，标签里的 color:/radius: 不参与。 */
export function parseQuadrantPointLine(line: string): QuadrantPointLine | null {
	const indent = indentOf(line);
	const body = line.slice(indent);
	const start = body.search(/:\s*\[/);
	if (start < 0) return null;
	const prefix = body.slice(0, start).trim();
	if (!prefix) return null;
	const suffix = /^:\s*\[\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\]\s*(.*)$/.exec(body.slice(start));
	if (!suffix) return null;
	const { labelToken, className } = splitPointPrefix(prefix);
	const style: QuadrantPointStyle = { radius: "", color: "", strokeColor: "", strokeWidth: "" };
	const unsupported: string[] = [];
	const rest = suffix[3].trim();
	if (rest) {
		// Separate keys without splitting the arguments of an unknown function value.
		for (const part of rest.split(/,(?=\s*[\w-]+\s*:)/)) {
			const token = part.trim();
			if (!token) continue;
			const colon = token.indexOf(":");
			if (colon <= 0) {
				unsupported.push(token);
				continue;
			}
			const key = token.slice(0, colon).trim().toLowerCase();
			const value = token.slice(colon + 1).trim();
			if (key === "radius") style.radius = value;
			else if (key === "color") style.color = value;
			else if (key === "stroke-color") style.strokeColor = value;
			else if (key === "stroke-width") style.strokeWidth = value;
			else unsupported.push(token);
		}
	}
	return {
		indent,
		label: unquoteText(labelToken),
		labelToken,
		className,
		x: suffix[1],
		y: suffix[2],
		...style,
		unsupported,
	};
}

function parseDirective(line: string, indent: number): QuadrantEntry | null {
	const text = line.trim();
	let match = /^title\s+(.+)$/i.exec(text);
	if (match) return { kind: "title", raw: line, indent, key: "title" };
	match = /^([xy])-axis\s+(.*)$/i.exec(text);
	if (match) {
		const axis = match[1].toLowerCase() === "x" ? "x" : "y";
		return {
			kind: axis === "x" ? "xaxis" : "yaxis",
			raw: line,
			indent,
			key: axis === "x" ? "xLow" : "yLow",
			slot: axis === "x" ? 0 : 1,
		};
	}
	match = /^quadrant-([1-4])\s+(.+)$/i.exec(text);
	if (match) {
		const slot = Number(match[1]);
		return { kind: "quadrant", raw: line, indent, key: "q" + slot, slot };
	}
	return null;
}

function applyDirective(template: QuadrantTemplate, entry: QuadrantEntry, line: string): void {
	const text = line.trim();
	if (entry.kind === "title") {
		const match = /^title\s+(.+)$/i.exec(text);
		if (match) template.header.title = unquoteText(match[1]);
		return;
	}
	if (entry.kind === "xaxis" || entry.kind === "yaxis") {
		const match = /^([xy])-axis\s+(.*)$/i.exec(text);
		if (!match) return;
		const parts = match[2].split(/\s*-->\s*/);
		const low = parts[0] ?? "";
		const high = parts.slice(1).join(" --> ");
		if (entry.kind === "xaxis") {
			template.header.xLow = unquoteText(low);
			template.header.xHigh = high ? unquoteText(high) : "";
		} else {
			template.header.yLow = unquoteText(low);
			template.header.yHigh = high ? unquoteText(high) : "";
		}
		return;
	}
	if (entry.kind === "quadrant" && entry.slot) {
		const match = /^quadrant-([1-4])\s+(.+)$/i.exec(text);
		if (match) template.header[("q" + match[1]) as QuadrantHeaderKey] = unquoteText(match[2]);
	}
}

function makeRow(key: string, point: QuadrantPointLine, raw: string): QuadrantRow {
	const original = {
		label: point.label,
		x: point.x,
		y: point.y,
		radius: point.radius,
		color: point.color,
		strokeColor: point.strokeColor,
		strokeWidth: point.strokeWidth,
	};
	return {
		__key: key,
		__indent: String(point.indent),
		__raw: raw.slice(point.indent).replace(/\s+$/, ""),
		__labelToken: point.labelToken,
		__className: point.className,
		__unsupported: [...point.unsupported],
		__o: JSON.stringify(original),
		label: point.label,
		x: point.x,
		y: point.y,
		radius: point.radius,
		color: point.color,
		strokeColor: point.strokeColor,
		strokeWidth: point.strokeWidth,
	};
}

export function parseQuadrantTemplate(source: string): QuadrantParseResult {
	const lines = source.split(/\r?\n/);
	const start = leadingEnd(lines);
	const leading = lines.slice(0, start);
	const keywordRaw = lines[start] ?? "quadrantChart";
	const newline: "\n" | "\r\n" = source.includes("\r\n") ? "\r\n" : "\n";
	const template: QuadrantTemplate = {
		leading,
		keywordRaw,
		newline,
		header: emptyHeader(),
		entries: [],
	};
	const rows: QuadrantRow[] = [];
	const issues: QuadrantParseResult["issues"] = [];
	let pointCount = 0;
	for (let index = start + 1; index < lines.length; index += 1) {
		const line = lines[index];
		const indent = indentOf(line);
		const text = line.trim();
		if (text && !text.startsWith("%%")) {
			if (/^classDef\b/i.test(text)) {
				issues.push({ text, line: index + 1 });
				template.entries.push({ kind: "other", raw: line, indent });
				continue;
			}
			const directive = parseDirective(line, indent);
			if (directive) {
				template.entries.push(directive);
				applyDirective(template, directive, line);
				continue;
			}
			const point = parseQuadrantPointLine(line);
			if (point) {
				if (point.className || point.unsupported.length) issues.push({ text, line: index + 1 });
				const key = "p" + pointCount;
				pointCount += 1;
				template.entries.push({ kind: "point", raw: line, indent, key });
				rows.push(makeRow(key, point, line));
				continue;
			}
			issues.push({ text, line: index + 1 });
		}
		template.entries.push({ kind: "other", raw: line, indent });
	}
	const values: Record<string, string | QuadrantRow[]> = { ...template.header, rows };
	if (leading.length) values.leading = leading.join(newline);
	values.__template = JSON.stringify(template);
	return { template, values, rows, issues };
}

function rowMap(rows: QuadrantRow[]): Map<string, QuadrantRow> {
	const map = new Map<string, QuadrantRow>();
	for (const row of rows) map.set(row.__key, row);
	return map;
}

function rowChanged(row: QuadrantRow, original: Record<string, string>): boolean {
	const keys: Array<"label" | "x" | "y" | "radius" | "color" | "strokeColor" | "strokeWidth"> = ["label", "x", "y", "radius", "color", "strokeColor", "strokeWidth"];
	for (const key of keys) {
		if ((row[key] ?? "").trim() !== (original[key] ?? "").trim()) return true;
	}
	return false;
}

function originalOf(row: QuadrantRow): Record<string, string> {
	try {
		return JSON.parse(row.__o || "{}") as Record<string, string>;
	} catch {
		return {};
	}
}

/**
 * 坐标为未修改字段时保留源码原值（含三位以上小数和末尾零）；
 * 只有真正改动的那一轴才做 0–1 归一化，且不擅自截断精度。
 */
function coordinate(raw: string, original: string): string {
	const current = (raw ?? "").trim();
	const previous = (original ?? "").trim();
	if (current === previous && previous !== "") return previous;
	const n = Number(current);
	if (!Number.isFinite(n)) return "0.5";
	return String(Math.min(1, Math.max(0, n)));
}

function styleSuffix(row: QuadrantRow): string {
	const parts: string[] = [];
	const radius = (row.radius ?? "").trim();
	if (radius) parts.push("radius: " + radius);
	const color = (row.color ?? "").trim();
	if (color) parts.push("color: " + color);
	const strokeColor = (row.strokeColor ?? "").trim();
	if (strokeColor) parts.push("stroke-color: " + strokeColor);
	let strokeWidth = (row.strokeWidth ?? "").trim();
	if (strokeWidth) {
		if (/^\d+$/.test(strokeWidth)) strokeWidth += "px";
		parts.push("stroke-width: " + strokeWidth);
	}
	parts.push(...(row.__unsupported ?? []));
	return parts.join(", ");
}

function pointLine(row: QuadrantRow, original: Record<string, string>, raw: string): string {
	const labelChanged = (row.label ?? "").trim() !== (original.label ?? "").trim();
	const label = labelChanged
		? formatPointLabel(row.label.trim(), /^".*"$/.test(row.__labelToken))
		: row.__labelToken;
	const styleChanged = (["radius", "color", "strokeColor", "strokeWidth"] as const).some(
		(key) => (row[key] ?? "").trim() !== (original[key] ?? "").trim(),
	);
	const tokens = /^(\s*)(.*?)(\s*:\s*\[\s*)(-?\d+(?:\.\d+)?)(\s*,\s*)(-?\d+(?:\.\d+)?)(\s*\])(.*)$/.exec(raw);
	if (!tokens) return raw;
	const [, spacing, prefix, beforeX, , beforeY, , close, tail] = tokens;
	const classToken = row.__className ? /\s*:::\s*[^\s:]+$/.exec(prefix)?.[0] ?? ":::" + row.__className : "";
	const suffix = styleChanged ? styleSuffix(row) : "";
	const after = styleChanged ? (suffix ? " " + suffix : "") + tail.slice(tail.trimEnd().length) : tail;
	return spacing + (labelChanged ? label + classToken : prefix) + beforeX + coordinate(row.x, original.x ?? "") +
		beforeY + coordinate(row.y, original.y ?? "") + close + after;
}

function headerLine(key: QuadrantHeaderKey, value: string, indent: number): string {
	const pad = " ".repeat(indent || 4);
	const text = value.trim();
	if (key === "title") return pad + "title " + formatDirectiveText(text);
	if (/^q[1-4]$/.test(key)) return pad + "quadrant-" + key.slice(1) + " " + formatDirectiveText(text);
	return "";
}

function axisLine(low: string, high: string, indent: number, axis: "x" | "y"): string {
	const pad = " ".repeat(indent || 4);
	const left = formatDirectiveText(low) || "低";
	const right = formatDirectiveText(high) || "高";
	return pad + axis + "-axis " + left + " --> " + right;
}

/** 根据原模板、当前表头值和行数据生成源码；未改内容复用原行。 */
export function serializeQuadrant(template: QuadrantTemplate, header: Record<QuadrantHeaderKey, string>, rows: QuadrantRow[]): string {
	const byKey = rowMap(rows);
	const pointEntries = template.entries.filter((entry) => entry.kind === "point");
	const pointKeys = new Set(pointEntries.map((entry) => entry.key));
	const addedPointLines: string[] = [];
	for (const row of rows) {
		if (!row.__key || pointKeys.has(row.__key)) continue;
		if (!(row.label ?? "").trim()) continue;
		const indent = " ".repeat(Number(row.__indent) || 4);
		const suffix = styleSuffix(row);
		addedPointLines.push(
			indent +
				formatPointLabel((row.label ?? "").trim(), /^".*"$/.test(row.__labelToken ?? "")) +
				": [" +
				coordinate(row.x, "") +
				", " +
				coordinate(row.y, "") +
				"]" +
				(suffix ? " " + suffix : ""),
		);
	}
	const missingHeader: string[] = [];
	const existingHeader = new Set(template.entries.map((entry) => entry.key).filter(Boolean));
	const headerOrder: QuadrantHeaderKey[] = ["title", "xLow", "yLow", "q1", "q2", "q3", "q4"];
	for (const key of headerOrder) {
		const value = (header[key] ?? "").trim();
		const needed =
			key === "xLow"
				? Boolean((header.xLow ?? "").trim() || (header.xHigh ?? "").trim())
				: key === "yLow"
					? Boolean((header.yLow ?? "").trim() || (header.yHigh ?? "").trim())
					: Boolean(value);
		if (!needed || existingHeader.has(key)) continue;
		if (key === "xLow") missingHeader.push(axisLine(header.xLow ?? "", header.xHigh ?? "", 4, "x"));
		else if (key === "yLow") missingHeader.push(axisLine(header.yLow ?? "", header.yHigh ?? "", 4, "y"));
		else missingHeader.push(headerLine(key, value, 4));
	}
	const out: string[] = [...template.leading, template.keywordRaw || "quadrantChart"];
	const firstPoint = template.entries.findIndex((entry) => entry.kind === "point");
	const insertHeaderAt = firstPoint >= 0 ? firstPoint : template.entries.length;
	let lastPointEmitted = -1;
	for (let index = 0; index < template.entries.length; index += 1) {
		if (index === insertHeaderAt && missingHeader.length) out.push(...missingHeader);
		const entry = template.entries[index];
		if (entry.kind === "other") {
			out.push(entry.raw);
			continue;
		}
		if (entry.kind === "point") {
			const row = entry.key ? byKey.get(entry.key) : undefined;
			if (row && (row.label ?? "").trim()) {
				const original = originalOf(row);
				out.push(rowChanged(row, original) ? pointLine(row, original, entry.raw) : entry.raw);
				lastPointEmitted = out.length - 1;
			}
			continue;
		}
		const key = entry.key as QuadrantHeaderKey | undefined;
		if (!key) {
			out.push(entry.raw);
			continue;
		}
		if (key === "xLow" || key === "yLow") {
			const axis = key === "xLow" ? "x" : "y";
			const highKey: QuadrantHeaderKey = key === "xLow" ? "xHigh" : "yHigh";
			const low = (header[key] ?? "").trim();
			const high = (header[highKey] ?? "").trim();
			const previousLow = (template.header[key] ?? "").trim();
			const previousHigh = (template.header[highKey] ?? "").trim();
			if (low === previousLow && high === previousHigh) {
				out.push(entry.raw);
				continue;
			}
			if (!low && !high) continue;
			out.push(axisLine(low, high, entry.indent, axis));
			continue;
		}
		const value = (header[key] ?? "").trim();
		const previous = (template.header[key] ?? "").trim();
		if (value === previous) {
			out.push(entry.raw);
			continue;
		}
		if (!value) continue;
		out.push(headerLine(key, value, entry.indent));
	}
	if (insertHeaderAt >= template.entries.length && missingHeader.length) out.push(...missingHeader);
	if (lastPointEmitted >= 0) out.splice(lastPointEmitted + 1, 0, ...addedPointLines);
	else out.push(...addedPointLines);
	return out.join(template.newline === "\r\n" ? "\r\n" : NEWLINE);
}

/* --------------------------- direct manipulation --------------------------- */

/** Arrow steps match the decimal precision the canvas writes back. */
export const QUADRANT_NUDGE = 0.01;
export const QUADRANT_BIG_NUDGE = 0.1;

/** Clamp to Pele's 0–1 plane and quantize to two decimals (no 0.30000000000004). */
export function quantizeQuadrant(value: number): number {
	if (!Number.isFinite(value)) return 0.5;
	const clamped = Math.min(1, Math.max(0, value));
	return Math.round(clamped * 100) / 100;
}

export function formatQuadrant(value: number): string {
	return String(quantizeQuadrant(value));
}

/** Nudge one axis; used by the canvas arrow keys and testable without a DOM. */
export function nudgeQuadrant(raw: string, delta: number): string {
	const text = (raw ?? "").trim();
	const current = text ? Number(text) : 0.5;
	return formatQuadrant((Number.isFinite(current) ? current : 0.5) + delta);
}

export interface QuadrantDelta {
	x: number;
	y: number;
}

/** Arrow keys move 0.01, Shift+arrow 0.1. Returns null for every other key. */
export function quadrantKeyboardDelta(key: string, shift: boolean): QuadrantDelta | null {
	const step = shift ? QUADRANT_BIG_NUDGE : QUADRANT_NUDGE;
	if (key === "ArrowLeft") return { x: -step, y: 0 };
	if (key === "ArrowRight") return { x: step, y: 0 };
	if (key === "ArrowUp") return { x: 0, y: step };
	if (key === "ArrowDown") return { x: 0, y: -step };
	return null;
}

/** 表单/能力判定共用：返回点行上表单不理解的 class 或样式。 */
export function quadrantPointUnsupported(line: string): string[] {
	const point = parseQuadrantPointLine(line);
	if (!point) return [];
	const issues = [...point.unsupported];
	if (point.className) issues.push(":::" + point.className);
	return issues;
}

/** 四象限的高级语法行；行号是源码物理行（1 起）。 */
export function unsupportedQuadrantSyntax(source: string): { text: string; line: number }[] {
	return parseQuadrantTemplate(source).issues;
}
