import { t } from "./i18n";
/**
 * Row-preserving Kanban model. Parsed rows keep their physical source line so
 * moves and metadata edits can retain unrelated syntax byte-for-byte.
 */

export type KanbanMetadataKey = "ticket" | "assigned" | "priority";

export class KanbanUnsupportedError extends Error {
	constructor(
		readonly reason: string,
		readonly line: number,
		readonly text: string,
	) {
		super(reason);
		this.name = "KanbanUnsupportedError";
	}
}

interface RawRow {
	kind: "blank" | "comment";
	raw: string;
	line: number;
}

interface ColumnRow {
	kind: "column";
	raw: string;
	line: number;
	uid: string;
	sourceId?: string;
	title: string;
	indent: string;
}

interface MetadataEntry {
	key: string;
	value: string;
	valueStart: number;
	valueEnd: number;
	quote: "'" | '"' | null;
}

interface CardRow {
	kind: "card";
	raw: string;
	line: number;
	uid: string;
	sourceId?: string;
	title: string;
	indent: string;
	metadata: Record<string, string>;
	metadataEntries: MetadataEntry[];
	metadataStart: number | null;
}

type KanbanRow = RawRow | ColumnRow | CardRow;

export interface KanbanColumn {
	uid: string;
	sourceId?: string;
	title: string;
	line: number;
	indent: string;
	cards: KanbanCard[];
}

export interface KanbanCard {
	uid: string;
	sourceId?: string;
	title: string;
	line: number;
	indent: string;
	metadata: Readonly<Record<string, string>>;
	columnUid: string;
}

export interface KanbanDoc {
	eol: string;
	finalNewline: boolean;
	leading: string[];
	keywordRaw: string;
	rows: KanbanRow[];
	columns: KanbanColumn[];
}

interface PropertySegment {
	start: number;
	end: number;
}

function unsupported(line: number, text: string, reason: string): never {
	throw new KanbanUnsupportedError(reason, line, text.trim());
}

function indentation(raw: string): string {
	return raw.match(/^\s*/)?.[0] ?? "";
}

function isBlank(raw: string): boolean {
	return raw.trim() === "";
}

function isComment(raw: string): boolean {
	return /^\s*%%/.test(raw);
}

function splitSource(source: string): { eol: string; lines: string[]; finalNewline: boolean } {
	const eol = source.includes("\r\n") ? "\r\n" : "\n";
	const lines = source.split(/\r?\n/);
	const finalNewline = lines.length > 0 && lines[lines.length - 1] === "";
	if (finalNewline) lines.pop();
	return { eol, lines, finalNewline };
}

function findHeader(lines: readonly string[]): number {
	let index = 0;
	while (index < lines.length && (isBlank(lines[index]!) || isComment(lines[index]!))) index += 1;
	if (lines[index]?.trim() === "---") {
		let close = index + 1;
		while (close < lines.length && lines[close]!.trim() !== "---") close += 1;
		if (close < lines.length) {
			index = close + 1;
			while (index < lines.length && (isBlank(lines[index]!) || isComment(lines[index]!))) index += 1;
		}
	}
	return index;
}

function splitMetadataProperties(body: string, line: number, raw: string): PropertySegment[] {
	const properties: PropertySegment[] = [];
	let start = 0;
	let quote: "'" | '"' | null = null;
	let escaped = false;
	for (let index = 0; index < body.length; index += 1) {
		const char = body[index]!;
		if (quote) {
			if (escaped) escaped = false;
			else if (char === "\\") escaped = true;
			else if (char === quote) quote = null;
			continue;
		}
		if (char === "'" || char === '"') {
			quote = char;
			continue;
		}
		if (char === ",") {
			properties.push({ start, end: index });
			start = index + 1;
		}
	}
	if (quote) unsupported(line, raw, t("卡片元数据中的引号没有闭合。"));
	if (body.slice(start).trim()) properties.push({ start, end: body.length });
	return properties;
}

function decodeValue(token: string, line: number, raw: string): { value: string; quote: "'" | '"' | null } {
	const trimmed = token.trim();
	const quote = trimmed[0] === "'" || trimmed[0] === '"' ? trimmed[0] : null;
	if (quote) {
		if (trimmed.length < 2 || trimmed.at(-1) !== quote) unsupported(line, raw, t("卡片元数据值的引号格式不完整。"));
		if (quote === '"') {
			try {
				const value: unknown = JSON.parse(trimmed);
				if (typeof value === "string") return { value, quote };
			} catch {
				// Existing YAML-specific escapes still use the fallback below.
			}
		}
		return { value: trimmed.slice(1, -1).replace(/\\([\\'"\\])/g, "$1"), quote };
	}
	return { value: trimmed, quote: null };
}

function parseMetadata(raw: string, line: number): {
	start: number | null;
	entries: MetadataEntry[];
	values: Record<string, string>;
} {
	const start = raw.indexOf("@{");
	if (start < 0) return { start: null, entries: [], values: {} };
	const close = raw.lastIndexOf("}");
	if (close < start + 2 || raw.slice(close + 1).trim()) unsupported(line, raw, t("卡片元数据必须是完整的 @{...} 片段。"));
	const body = raw.slice(start + 2, close);
	const entries: MetadataEntry[] = [];
	const values: Record<string, string> = {};
	for (const segment of splitMetadataProperties(body, line, raw)) {
		const part = body.slice(segment.start, segment.end);
		const match = /^(\s*)([A-Za-z_][\w-]*)(\s*:\s*)(.*?)(\s*)$/.exec(part);
		if (!match) unsupported(line, raw, t("卡片元数据必须使用 key: value 项，并以逗号分隔。"));
		const key = match[2]!;
		const token = match[4]!;
		if (!token) unsupported(line, raw, t("元数据 {0} 缺少值。", key));
		const decoded = decodeValue(token, line, raw);
		const tokenOffset = segment.start + match[1]!.length + key.length + match[3]!.length;
		const trailingSpaces = match[5]!.length;
		const valueStart = start + 2 + tokenOffset;
		const valueEnd = start + 2 + segment.start + part.length - trailingSpaces;
		entries.push({ key, value: decoded.value, valueStart, valueEnd, quote: decoded.quote });
		if ((key === "ticket" || key === "assigned" || key === "priority") && Object.prototype.hasOwnProperty.call(values, key)) {
			unsupported(line, raw, t("元数据 {0} 重复，无法安全确定编辑目标。", key));
		}
		values[key] = decoded.value;
	}
	return { start, entries, values };
}

function parseColumn(raw: string, line: number, uid: string): ColumnRow {
	const indent = indentation(raw);
	const text = raw.slice(indent.length).trimEnd();
	if (UNSUPPORTED_DIRECTIVE.test(text) || UNKNOWN_DIRECTIVE_PROPERTY.test(text)) {
		unsupported(line, raw, t("遇到当前看板画布尚不支持的指令。"));
	}
	const bracket = /^(?:([^\s\[\]]+)\s*)?\[(.*)\]$/.exec(text);
	if (bracket) {
		return { kind: "column", raw, line, uid, sourceId: bracket[1], title: bracket[2]!, indent };
	}
	if (!text || text.includes("@{")) unsupported(line, raw, t("无法安全识别看板列标题。"));
	return { kind: "column", raw, line, uid, title: text, indent };
}

const UNSUPPORTED_DIRECTIVE = /^(?:::|accTitle\b|accDescr\b|click\b|classDef\b|class\b|style\b|direction\b|subgraph\b|end\b|init\b)/i;
const UNKNOWN_DIRECTIVE_PROPERTY = /^[A-Za-z_][\w-]*\s*:/;

function parseCard(raw: string, line: number, uid: string): CardRow {
	const indent = indentation(raw);
	const text = raw.slice(indent.length).trimEnd();
	if (UNSUPPORTED_DIRECTIVE.test(text) || UNKNOWN_DIRECTIVE_PROPERTY.test(text)) {
		unsupported(line, raw, t("遇到当前看板画布尚不支持的指令。"));
	}
	const metadata = parseMetadata(raw, line);
	const content = metadata.start === null ? text : raw.slice(indent.length, metadata.start).trimEnd();
	if (!content) unsupported(line, raw, t("卡片内容为空，无法安全识别。"));
	const bracket = /^(?:([^\s\[\]]+)\s*)?\[(.*)\]$/.exec(content);
	if (bracket) {
		return {
			kind: "card", raw, line, uid, sourceId: bracket[1], title: bracket[2]!, indent,
			metadata: metadata.values, metadataEntries: metadata.entries, metadataStart: metadata.start,
		};
	}
	return {
		kind: "card", raw, line, uid, title: content, indent,
		metadata: metadata.values, metadataEntries: metadata.entries, metadataStart: metadata.start,
	};
}

function buildColumns(doc: KanbanDoc): KanbanColumn[] {
	const columns: KanbanColumn[] = [];
	let current: KanbanColumn | null = null;
	for (const row of doc.rows) {
		if (row.kind === "column") {
			current = { uid: row.uid, sourceId: row.sourceId, title: row.title, line: row.line, indent: row.indent, cards: [] };
			columns.push(current);
		} else if (row.kind === "card" && current) {
			current.cards.push({
				uid: row.uid,
				sourceId: row.sourceId,
				title: row.title,
				line: row.line,
				indent: row.indent,
				metadata: { ...row.metadata },
				columnUid: current.uid,
			});
		}
	}
	return columns;
}

function refresh(doc: KanbanDoc): void {
	const keywordIndex = doc.leading.length;
	let currentColumn: ColumnRow | null = null;
	for (let index = 0; index < doc.rows.length; index += 1) {
		const row = doc.rows[index]!;
		row.line = keywordIndex + index + 2;
		if (row.kind === "column") currentColumn = row;
		else if (row.kind === "card" && currentColumn && row.indent.length <= currentColumn.indent.length) {
			unsupported(row.line, row.raw, t("卡片缩进必须深于所属列。"));
		}
	}
	doc.columns = buildColumns(doc);
}

export function parseKanban(source: string): KanbanDoc {
	const { eol, lines: sourceLines, finalNewline } = splitSource(source);
	const header = findHeader(sourceLines);
	const headerText = sourceLines[header]?.trim() ?? "";
	if (!/^kanban(?:-beta)?$/i.test(headerText)) {
		unsupported(Math.max(1, header + 1), sourceLines[header] ?? "", t("未找到受支持的 kanban 图表入口。"));
	}
	const rows: KanbanRow[] = [];
	let columnNumber = 0;
	let cardNumber = 0;
	let activeColumnIndent = -1;
	for (let index = header + 1; index < sourceLines.length; index += 1) {
		const raw = sourceLines[index]!;
		const line = index + 1;
		if (isBlank(raw)) {
			rows.push({ kind: "blank", raw, line });
			continue;
		}
		if (isComment(raw)) {
			rows.push({ kind: "comment", raw, line });
			continue;
		}
		const indentLength = indentation(raw).length;
		if (activeColumnIndent < 0 || indentLength <= activeColumnIndent) {
			const column = parseColumn(raw, line, `kanban-column-${columnNumber++}`);
			activeColumnIndent = indentLength;
			rows.push(column);
			continue;
		}
		if (UNSUPPORTED_DIRECTIVE.test(raw.slice(indentLength)) || UNKNOWN_DIRECTIVE_PROPERTY.test(raw.slice(indentLength))) {
			unsupported(line, raw, t("遇到当前看板画布尚不支持的指令。"));
		}
		rows.push(parseCard(raw, line, `kanban-card-${cardNumber++}`));
	}
	const leading = sourceLines.slice(0, header);
	const doc: KanbanDoc = { eol, finalNewline, leading, keywordRaw: sourceLines[header]!, rows, columns: [] };
	refresh(doc);
	return doc;
}

export function serializeKanban(doc: KanbanDoc): string {
	const lines = [...doc.leading, doc.keywordRaw, ...doc.rows.map((row) => row.raw)];
	return lines.join(doc.eol) + (doc.finalNewline ? doc.eol : "");
}

function findCardRow(doc: KanbanDoc, uid: string): { row: CardRow; index: number } {
	const index = doc.rows.findIndex((row) => row.kind === "card" && row.uid === uid);
	const row = doc.rows[index];
	if (index < 0 || !row || row.kind !== "card") throw new Error(`Unknown Kanban card uid ${uid}`);
	return { row, index };
}

function findColumnRow(doc: KanbanDoc, uid: string): { row: ColumnRow; index: number } {
	const index = doc.rows.findIndex((row) => row.kind === "column" && row.uid === uid);
	const row = doc.rows[index];
	if (index < 0 || !row || row.kind !== "column") throw new Error(`Unknown Kanban column uid ${uid}`);
	return { row, index };
}

function attachedStart(rows: readonly KanbanRow[], index: number): number {
	let start = index;
	while (start > 0 && rows[start - 1]?.kind === "comment") start -= 1;
	return start;
}

function encodeMetadataValue(value: string, quote: "'" | '"' | null): string {
	if (!quote && /^[\p{L}_][\p{L}\p{N}_.-]*$/u.test(value) && !/^(?:null|true|false)$/i.test(value)) return value;
	if (quote !== '"' && !/['"\\}\u0000-\u001f\u007f-\u009f]/.test(value)) return "'" + value + "'";
	// Pele's lexer treats double quotes and closing braces as delimiters.
	return JSON.stringify(value).replace(/\\"/g, "\\u0022")
		.replace(/[}\u007f-\u009f\u2028\u2029]/g, (char) => "\\u" + char.charCodeAt(0).toString(16).padStart(4, "0"));
}

export function setKanbanCardMetadata(doc: KanbanDoc, cardUid: string, key: KanbanMetadataKey, value: string): void {
	const { row } = findCardRow(doc, cardUid);
	const existing = row.metadataEntries.find((entry) => entry.key === key);
	if (existing?.value === value || (!existing && !value)) return;
	const replacement = encodeMetadataValue(value, existing?.quote ?? null);
	let raw: string;
	if (existing) {
		raw = row.raw.slice(0, existing.valueStart) + replacement + row.raw.slice(existing.valueEnd);
	} else if (row.metadataStart === null) {
		const end = row.raw.trimEnd().length;
		raw = row.raw.slice(0, end) + "@{ " + key + ": " + replacement + " }" + row.raw.slice(end);
	} else {
		const close = row.raw.lastIndexOf("}");
		const body = row.raw.slice(row.metadataStart + 2, close).trimEnd();
		const end = row.metadataStart + 2 + body.length;
		const separator = !body || body.endsWith(",") ? " " : ", ";
		raw = row.raw.slice(0, end) + separator + key + ": " + replacement + row.raw.slice(end);
	}
	const refreshed = parseCard(raw, row.line, row.uid);
	if (refreshed.metadata[key] !== value || refreshed.title !== row.title || refreshed.sourceId !== row.sourceId) {
		unsupported(row.line, raw, t("这项元数据无法安全写入卡片。"));
	}
	Object.assign(row, refreshed);
	refresh(doc);
}

function cardGroupStart(doc: KanbanDoc, index: number): number {
	return attachedStart(doc.rows, index);
}

function cardIndentFor(doc: KanbanDoc, columnUid: string, fallback: string): string {
	const column = findColumnRow(doc, columnUid).row;
	const columnIndex = doc.rows.findIndex((row) => row === column);
	for (let index = columnIndex + 1; index < doc.rows.length; index += 1) {
		const row = doc.rows[index]!;
		if (row.kind === "column") break;
		if (row.kind === "card") return row.indent;
	}
	return column.indent + (fallback.slice(column.indent.length) || "  ");
}

function nextUid(doc: KanbanDoc, kind: "card" | "column"): string {
	const prefix = `kanban-${kind}-`;
	const used = new Set(doc.rows.flatMap((row) => row.kind === "card" || row.kind === "column" ? [row.uid] : []));
	let candidate = Array.from(used).filter((uid) => uid.startsWith(prefix)).length;
	while (used.has(`${prefix}${candidate}`)) candidate += 1;
	return `${prefix}${candidate}`;
}

function sourceTitleRange(row: ColumnRow | CardRow): { start: number; end: number } {
	const contentEnd = row.kind === "card" && row.metadataStart !== null ? row.metadataStart : row.raw.length;
	const content = row.raw.slice(row.indent.length, contentEnd).trimEnd();
	const bracket = /^(?:[^\s\[\]]+\s*)?\[(.*)\]$/.exec(content);
	if (bracket) {
		const titleStart = content.indexOf("[") + 1;
		return { start: row.indent.length + titleStart, end: row.indent.length + titleStart + bracket[1]!.length };
	}
	return { start: row.indent.length, end: row.indent.length + content.length };
}

function replaceTitle(row: ColumnRow | CardRow, title: string): void {
	const range = sourceTitleRange(row);
	const raw = row.raw.slice(0, range.start) + title + row.raw.slice(range.end);
	const parsed = row.kind === "column"
		? parseColumn(raw, row.line, row.uid)
		: parseCard(raw, row.line, row.uid);
	Object.assign(row, parsed);
}

function appendBeforeTrailingBlankRows(doc: KanbanDoc, rows: KanbanRow[]): void {
	let index = doc.rows.length;
	while (index > 0 && doc.rows[index - 1]?.kind === "blank") index -= 1;
	doc.rows.splice(index, 0, ...rows);
	refresh(doc);
}

export function addKanbanColumn(doc: KanbanDoc, title: string): string {
	const uid = nextUid(doc, "column");
	const indent = doc.columns[0]?.indent ?? "  ";
	appendBeforeTrailingBlankRows(doc, [parseColumn(`${indent}${title}`, 0, uid)]);
	return uid;
}

export function renameKanbanColumn(doc: KanbanDoc, columnUid: string, title: string): void {
	const { row } = findColumnRow(doc, columnUid);
	replaceTitle(row, title);
	refresh(doc);
}

export function deleteKanbanColumn(doc: KanbanDoc, columnUid: string): void {
	const { index } = findColumnRow(doc, columnUid);
	const start = attachedStart(doc.rows, index);
	let end = index + 1;
	while (end < doc.rows.length && doc.rows[end]?.kind !== "column") end += 1;
	doc.rows.splice(start, end - start);
	refresh(doc);
}

export function addKanbanCard(doc: KanbanDoc, columnUid: string, title: string): string {
	const column = findColumnRow(doc, columnUid).row;
	const columnIndex = doc.rows.indexOf(column);
	const nextColumn = doc.rows.findIndex((row, index) => index > columnIndex && row.kind === "column");
	let insertion = nextColumn < 0 ? doc.rows.length : attachedStart(doc.rows, nextColumn);
	if (nextColumn < 0) {
		while (insertion > columnIndex + 1 && doc.rows[insertion - 1]?.kind === "blank") insertion -= 1;
	}
	const indent = cardIndentFor(doc, columnUid, column.indent + "  ");
	const uid = nextUid(doc, "card");
	const row = parseCard(`${indent}[${title}]`, 0, uid);
	doc.rows.splice(insertion, 0, row);
	refresh(doc);
	return uid;
}

export function renameKanbanCard(doc: KanbanDoc, cardUid: string, title: string): void {
	const { row } = findCardRow(doc, cardUid);
	replaceTitle(row, title);
	refresh(doc);
}

export function deleteKanbanCard(doc: KanbanDoc, cardUid: string): void {
	const { index } = findCardRow(doc, cardUid);
	const start = cardGroupStart(doc, index);
	doc.rows.splice(start, index - start + 1);
	refresh(doc);
}

export function moveKanbanCard(doc: KanbanDoc, cardUid: string, targetColumnUid: string, targetIndex: number): void {
	const { row, index } = findCardRow(doc, cardUid);
	findColumnRow(doc, targetColumnUid);
	const start = cardGroupStart(doc, index);
	const group = doc.rows.splice(start, index - start + 1);
	refresh(doc);
	const destination = findColumnRow(doc, targetColumnUid);
	const destinationCards = doc.columns.find((column) => column.uid === targetColumnUid)?.cards ?? [];
	const insertionOrder = Math.max(0, Math.min(targetIndex, destinationCards.length));
	let insertAt: number;
	if (destinationCards[insertionOrder]) {
		const nextCard = findCardRow(doc, destinationCards[insertionOrder]!.uid);
		insertAt = cardGroupStart(doc, nextCard.index);
	} else {
		const nextColumn = doc.rows.findIndex((item, rowIndex) => rowIndex > destination.index && item.kind === "column");
		const lastCard = [...doc.rows.slice(destination.index + 1, nextColumn < 0 ? doc.rows.length : nextColumn)]
			.map((item) => item.kind === "card" ? item : null)
			.filter((item): item is CardRow => item !== null)
			.at(-1);
		insertAt = lastCard ? doc.rows.indexOf(lastCard) + 1 : destination.index + 1;
	}
	const nextIndent = cardIndentFor(doc, targetColumnUid, row.indent);
	const moved = group[group.length - 1];
	if (!moved || moved.kind !== "card") throw new Error("Kanban card group lost its card row");
	const oldIndent = row.indent;
	if (oldIndent !== nextIndent) {
		moved.raw = nextIndent + moved.raw.slice(oldIndent.length);
		moved.indent = nextIndent;
	}
	doc.rows.splice(insertAt, 0, ...group);
	refresh(doc);
}

export function moveKanbanColumn(doc: KanbanDoc, columnUid: string, targetIndex: number): void {
	const { index } = findColumnRow(doc, columnUid);
	const columnsBefore = doc.columns;
	const sourceColumnIndex = columnsBefore.findIndex((column) => column.uid === columnUid);
	const boundedTarget = Math.max(0, Math.min(targetIndex, columnsBefore.length - 1));
	if (boundedTarget === sourceColumnIndex) return;
	const start = attachedStart(doc.rows, index);
	const nextColumnIndex = doc.rows.findIndex((row, rowIndex) => rowIndex > index && row.kind === "column");
	const end = nextColumnIndex < 0 ? doc.rows.length : attachedStart(doc.rows, nextColumnIndex);
	const group = doc.rows.splice(start, end - start);
	refresh(doc);
	const destinationColumns = doc.columns;
	let insertAt: number;
	if (boundedTarget >= destinationColumns.length) insertAt = doc.rows.length;
	else insertAt = attachedStart(doc.rows, findColumnRow(doc, destinationColumns[boundedTarget]!.uid).index);
	doc.rows.splice(insertAt, 0, ...group);
	refresh(doc);
}
