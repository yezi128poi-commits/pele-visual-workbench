import { t } from "./i18n";
/** Physical-line-preserving model for Mermaid Timeline diagrams. */

export type TimelineDirection = "auto" | "LR" | "TD";

export class TimelineUnsupportedError extends Error {
	constructor(
		readonly reason: string,
		readonly line: number,
		readonly text: string,
	) {
		super(reason);
		this.name = "TimelineUnsupportedError";
	}
}

export interface TimelineEvent {
	uid: string;
	text: string;
	rowUid: string;
	start: number;
	end: number;
	continuation: boolean;
}

export interface TimelineSection {
	uid: string;
	name: string;
	line: number;
	indent: string;
	periods: TimelinePeriod[];
}

export interface TimelinePeriod {
	uid: string;
	date: string;
	line: number;
	indent: string;
	sectionUid: string | null;
	purePeriod: boolean;
	events: TimelineEvent[];
}

export type TimelineRowKind =
	| "blank"
	| "comment"
	| "title"
	| "accTitle"
	| "accDescr"
	| "accDescrBody"
	| "accDescrEnd"
	| "section"
	| "period"
	| "continuation";

export interface TimelineRow {
	uid: string;
	raw: string;
	line: number;
	kind: TimelineRowKind;
	indent: string;
	sectionUid: string | null;
	periodUid: string | null;
	value: string;
	events: TimelineEvent[];
	dateStart: number | null;
	dateEnd: number | null;
	valueStart: number | null;
	valueEnd: number | null;
}

export interface TimelineDoc {
	source: string;
	eol: string;
	finalNewline: boolean;
	leading: string[];
	keywordRaw: string;
	keywordLine: number;
	direction: TimelineDirection;
	title: string;
	accTitle: string;
	accDescr: string;
	accDescrFormat: "none" | "line" | "block";
	rows: TimelineRow[];
	sections: TimelineSection[];
	periods: TimelinePeriod[];
	nextUid: number;
}

interface ParsedEvents {
	events: Omit<TimelineEvent, "uid" | "rowUid" | "continuation">[];
	start: number;
	end: number;
}

function unsupported(line: number, raw: string, reason: string): never {
	throw new TimelineUnsupportedError(reason, line, raw.trim());
}

function indentOf(raw: string): string {
	return raw.match(/^\s*/)?.[0] ?? "";
}

function isComment(raw: string): boolean {
	return /^\s*%%/.test(raw);
}

function splitSource(source: string): { eol: string; lines: string[]; finalNewline: boolean } {
	const eol = source.includes("\r\n") ? "\r\n" : "\n";
	const lines = source.split(/\r?\n/);
	const finalNewline = lines.at(-1) === "";
	if (finalNewline) lines.pop();
	return { eol, lines, finalNewline };
}

function headerIndex(lines: readonly string[]): number {
	let index = 0;
	const skip = (): void => {
		while (index < lines.length && (!lines[index]!.trim() || isComment(lines[index]!))) index += 1;
	};
	skip();
	if (lines[index]?.trim() === "---") {
		const opening = index;
		index += 1;
		while (index < lines.length && lines[index]!.trim() !== "---") index += 1;
		if (index >= lines.length) unsupported(opening + 1, lines[opening]!, t("frontmatter 没有闭合。"));
		index += 1;
		skip();
	}
	if (!/^\s*timeline(?:\s+(?:LR|TD))?\s*$/i.test(lines[index] ?? "")) {
		unsupported(index + 1, lines[index] ?? "", t("未找到受支持的 timeline、timeline LR 或 timeline TD 入口。"));
	}
	return index;
}

function eventRanges(raw: string, start: number, line: number): ParsedEvents {
	let end = raw.length;
	while (end > start && /\s/.test(raw[end - 1]!)) end -= 1;
	let cursor = start;
	const events: ParsedEvents["events"] = [];
	while (cursor <= end) {
		const separator = /,|:(?=\s)/.exec(raw.slice(cursor, end));
		const segmentEnd = separator ? cursor + separator.index : end;
		let valueStart = cursor;
		let valueEnd = segmentEnd;
		while (valueStart < valueEnd && /\s/.test(raw[valueStart]!)) valueStart += 1;
		while (valueEnd > valueStart && /\s/.test(raw[valueEnd - 1]!)) valueEnd -= 1;
		if (valueStart === valueEnd) unsupported(line, raw, t("事件列表中存在空项，无法安全定位事件。"));
		events.push({ text: raw.slice(valueStart, valueEnd), start: valueStart, end: valueEnd });
		if (segmentEnd === end) break;
		cursor = segmentEnd + 1;
	}
	if (!events.length) unsupported(line, raw, t("事件行缺少事件内容。"));
	return { events, start, end };
}

function emptyRow(uid: string, raw: string, line: number): TimelineRow {
	return {
		uid, raw, line, kind: "blank", indent: indentOf(raw), sectionUid: null, periodUid: null,
		value: "", events: [], dateStart: null, dateEnd: null, valueStart: null, valueEnd: null,
	};
}

function assignEvents(doc: TimelineDoc, row: TimelineRow, parsed: ParsedEvents, continuation: boolean, previous: readonly TimelineEvent[] = row.events): void {
	row.events = parsed.events.map((event, index) => ({
		uid: previous[index]?.uid ?? `timeline-event-${doc.nextUid++}`,
		text: event.text,
		rowUid: row.uid,
		start: event.start,
		end: event.end,
		continuation,
	}));
	row.valueStart = parsed.start;
	row.valueEnd = parsed.end;
}

function refresh(doc: TimelineDoc): void {
	const previousEvents = new Map(doc.rows.map((row) => [row.uid, row.events] as const));
	const sections: TimelineSection[] = [];
	const periods: TimelinePeriod[] = [];
	let currentSection: TimelineSection | null = null;
	let currentPeriod: TimelinePeriod | null = null;
	let contentStarted = false;
	let titleSeen = false;
	let accTitleSeen = false;
	let accDescrSeen = false;
	doc.title = "";
	doc.accTitle = "";
	doc.accDescr = "";
	doc.accDescrFormat = "none";

	for (let index = 0; index < doc.rows.length; index += 1) {
		const row = doc.rows[index]!;
		const line = doc.keywordLine + index + 1;
		row.line = line;
		row.indent = indentOf(row.raw);
		row.sectionUid = currentSection?.uid ?? null;
		row.periodUid = null;
		row.value = "";
		row.events = [];
		row.dateStart = null;
		row.dateEnd = null;
		row.valueStart = null;
		row.valueEnd = null;
		const trimmed = row.raw.trim();
		if (!trimmed) {
			row.kind = "blank";
			continue;
		}
		if (isComment(row.raw)) {
			row.kind = "comment";
			continue;
		}

		const title = /^(\s*title\s+)(\S.*?)\s*$/i.exec(row.raw);
		if (title) {
			if (contentStarted || titleSeen) unsupported(line, row.raw, t("title 必须在时间线内容前且只能出现一次。"));
			row.kind = "title";
			row.value = title[2]!;
			row.valueStart = title[1]!.length;
			row.valueEnd = row.valueStart + title[2]!.length;
			doc.title = row.value;
			titleSeen = true;
			continue;
		}

		const accTitle = /^(\s*accTitle\s*:\s*)(.*?)\s*$/i.exec(row.raw);
		if (accTitle) {
			if (contentStarted || accTitleSeen) unsupported(line, row.raw, t("accTitle 必须在时间线内容前且只能出现一次。"));
			row.kind = "accTitle";
			row.value = accTitle[2]!;
			row.valueStart = accTitle[1]!.length;
			row.valueEnd = row.valueStart + row.value.length;
			doc.accTitle = row.value;
			accTitleSeen = true;
			continue;
		}

		if (/^\s*accDescr\b/i.test(row.raw)) {
			if (contentStarted || accDescrSeen) unsupported(line, row.raw, t("accDescr 必须在时间线内容前且只能出现一次。"));
			const single = /^(\s*accDescr\s*:\s*)(.*?)\s*$/i.exec(row.raw);
			if (single) {
				row.kind = "accDescr";
				row.value = single[2]!;
				row.valueStart = single[1]!.length;
				row.valueEnd = row.valueStart + row.value.length;
				doc.accDescr = row.value;
				doc.accDescrFormat = "line";
				accDescrSeen = true;
				continue;
			}
			if (!/^\s*accDescr\s*\{\s*$/i.test(row.raw)) unsupported(line, row.raw, t("不支持此 accDescr 格式；仅支持单行冒号形式或独立花括号块。"));
			row.kind = "accDescr";
			const body: string[] = [];
			let close = index + 1;
			while (close < doc.rows.length && !/^\s*\}\s*$/.test(doc.rows[close]!.raw)) {
				if (doc.rows[close]!.raw.includes("}")) unsupported(doc.rows[close]!.line, doc.rows[close]!.raw, t("accDescr 块中的右花括号格式不明确。"));
				body.push(doc.rows[close]!.raw.replace(/^\s+/, ""));
				const bodyRow = doc.rows[close]!;
				bodyRow.line = doc.keywordLine + close + 1;
				bodyRow.kind = "accDescrBody";
				close += 1;
			}
			if (close >= doc.rows.length) unsupported(line, row.raw, t("accDescr 块没有闭合的右花括号。"));
			const closeRow = doc.rows[close]!;
			closeRow.line = doc.keywordLine + close + 1;
			closeRow.kind = "accDescrEnd";
			doc.accDescr = body.join("\n");
			doc.accDescrFormat = "block";
			accDescrSeen = true;
			index = close;
			continue;
		}

		const section = /^(\s*)section\s+(.+?)\s*$/i.exec(row.raw);
		if (section) {
			if (!section[2]!.trim()) unsupported(line, row.raw, t("section 缺少分组名称。"));
			row.kind = "section";
			row.value = section[2]!;
			currentSection = { uid: row.uid, name: row.value, line, indent: section[1]!, periods: [] };
			sections.push(currentSection);
			currentPeriod = null;
			contentStarted = true;
			continue;
		}

		const continuation = /^\s*:(?!:)/.exec(row.raw);
		if (continuation) {
			if (!currentPeriod) unsupported(line, row.raw, t("续写行没有可关联的前置时间点。"));
			row.kind = "continuation";
			row.periodUid = currentPeriod.uid;
			row.sectionUid = currentPeriod.sectionUid;
			const parsed = eventRanges(row.raw, continuation[0].length, line);
			assignEvents(doc, row, parsed, true, previousEvents.get(row.uid));
			currentPeriod.events.push(...row.events);
			contentStarted = true;
			continue;
		}

		if (/^(?:::|(?:timeline|title|section|accTitle|direction|classDef|class|style|click|subgraph|end)\b)/i.test(trimmed)) {
			unsupported(line, row.raw, t("遇到未知或格式不完整的 Timeline 指令。"));
		}
		const colon = row.raw.indexOf(":");
		if (colon >= 0) {
			const dateStart = row.indent.length;
			let dateEnd = colon;
			while (dateEnd > dateStart && /\s/.test(row.raw[dateEnd - 1]!)) dateEnd -= 1;
			const date = row.raw.slice(dateStart, dateEnd);
			if (!date.trim()) unsupported(line, row.raw, t("时间点缺少日期或时间标签。"));
			row.kind = "period";
			row.value = date;
			row.dateStart = dateStart;
			row.dateEnd = dateEnd;
			row.sectionUid = currentSection?.uid ?? null;
			const payloadStart = colon + 1;
			const parsed = eventRanges(row.raw, payloadStart, line);
			assignEvents(doc, row, parsed, false, previousEvents.get(row.uid));
			const period: TimelinePeriod = {
				uid: row.uid, date, line, indent: row.indent, sectionUid: row.sectionUid,
				purePeriod: false, events: [...row.events],
			};
			periods.push(period);
			currentSection?.periods.push(period);
			currentPeriod = period;
			contentStarted = true;
			continue;
		}

		row.kind = "period";
		row.value = trimmed;
		row.dateStart = row.indent.length;
		row.dateEnd = row.raw.trimEnd().length;
		row.sectionUid = currentSection?.uid ?? null;
		const period: TimelinePeriod = {
			uid: row.uid, date: trimmed, line, indent: row.indent, sectionUid: row.sectionUid,
			purePeriod: true, events: [],
		};
		periods.push(period);
		currentSection?.periods.push(period);
		currentPeriod = period;
		contentStarted = true;
	}

	doc.sections = sections;
	doc.periods = periods;
}

function newRow(doc: TimelineDoc, raw: string): TimelineRow {
	return emptyRow(`timeline-row-${doc.nextUid++}`, raw, 0);
}

function lineForRow(doc: TimelineDoc, uid: string): { row: TimelineRow; index: number } {
	const index = doc.rows.findIndex((row) => row.uid === uid);
	const row = doc.rows[index];
	if (index < 0 || !row) throw new Error(`Unknown Timeline row uid ${uid}`);
	return { row, index };
}

function periodRow(doc: TimelineDoc, uid: string): { row: TimelineRow; index: number } {
	const found = lineForRow(doc, uid);
	if (found.row.kind !== "period") throw new Error(`Unknown Timeline period uid ${uid}`);
	return found;
}

function sectionRow(doc: TimelineDoc, uid: string): { row: TimelineRow; index: number } {
	const found = lineForRow(doc, uid);
	if (found.row.kind !== "section") throw new Error(`Unknown Timeline section uid ${uid}`);
	return found;
}

function eventByUid(doc: TimelineDoc, uid: string): { event: TimelineEvent; row: TimelineRow } {
	for (const row of doc.rows) {
		const event = row.events.find((item) => item.uid === uid);
		if (event) return { event, row };
	}
	throw new Error(`Unknown Timeline event uid ${uid}`);
}

function commentStart(rows: readonly TimelineRow[], index: number): number {
	let start = index;
	while (start > 0 && rows[start - 1]?.kind === "comment") start -= 1;
	return start;
}

function nextStructuralStart(rows: readonly TimelineRow[], from: number): number {
	for (let index = from; index < rows.length; index += 1) {
		const row = rows[index]!;
		if (row.kind === "section" || row.kind === "period") return commentStart(rows, index);
	}
	return rows.length;
}

function periodBounds(doc: TimelineDoc, periodIndex: number): { start: number; end: number } {
	const uid = doc.rows[periodIndex]!.uid;
	const limit = nextStructuralStart(doc.rows, periodIndex + 1);
	let end = periodIndex + 1;
	for (let index = end; index < limit; index += 1) {
		if (doc.rows[index]?.periodUid === uid) end = index + 1;
	}
	return {
		start: commentStart(doc.rows, periodIndex),
		end,
	};
}

function sectionBounds(doc: TimelineDoc, sectionIndex: number): { start: number; end: number } {
	const next = doc.rows.findIndex((row, index) => index > sectionIndex && row.kind === "section");
	return {
		start: commentStart(doc.rows, sectionIndex),
		end: next < 0 ? doc.rows.length : commentStart(doc.rows, next),
	};
}

function safeValue(value: string, name: string, forbidden: RegExp): string {
	const trimmed = value.trim();
	if (!trimmed) throw new Error(t("{0}不能为空。", name));
	if (/[\r\n]/.test(trimmed) || forbidden.test(trimmed)) throw new Error(t("{0}包含无法安全写入的语法。", name));
	return trimmed;
}

function replaceSpan(row: TimelineRow, start: number, end: number, value: string): void {
	row.raw = row.raw.slice(0, start) + value + row.raw.slice(end);
}

function insertAtSectionEnd(doc: TimelineDoc, sectionUid: string | null): number {
	let end: number;
	let start = 0;
	if (sectionUid === null) {
		const firstSection = doc.rows.findIndex((row) => row.kind === "section");
		end = firstSection < 0 ? doc.rows.length : commentStart(doc.rows, firstSection);
	} else {
		const section = sectionRow(doc, sectionUid);
		start = section.index + 1;
		end = sectionBounds(doc, section.index).end;
	}
	while (end > start && doc.rows[end - 1]?.kind === "blank") end -= 1;
	return end;
}

function insertionIndent(doc: TimelineDoc, sectionUid: string | null, fallbackOffset = 4): string {
	const peer = doc.periods.find((period) => period.sectionUid === sectionUid);
	if (peer) return peer.indent;
	if (sectionUid !== null) return sectionRow(doc, sectionUid).row.indent + " ".repeat(fallbackOffset);
	return doc.periods.find((period) => period.sectionUid === null)?.indent ?? "    ";
}

export function parseTimeline(source: string): TimelineDoc {
	const { eol, lines, finalNewline } = splitSource(source);
	const keywordIndex = headerIndex(lines);
	const keywordRaw = lines[keywordIndex]!;
	const directionMatch = /^\s*timeline(?:\s+(LR|TD))?\s*$/i.exec(keywordRaw);
	const leading = lines.slice(0, keywordIndex);
	const rows = lines.slice(keywordIndex + 1).map((raw, index) => emptyRow(`timeline-row-${index}`, raw, keywordIndex + index + 2));
	const doc: TimelineDoc = {
		source, eol, finalNewline, leading, keywordRaw, keywordLine: keywordIndex + 1,
		direction: (directionMatch?.[1]?.toUpperCase() as TimelineDirection | undefined) ?? "auto",
		title: "", accTitle: "", accDescr: "", accDescrFormat: "none",
		rows, sections: [], periods: [], nextUid: rows.length,
	};
	refresh(doc);
	return doc;
}

export function serializeTimeline(doc: TimelineDoc): string {
	const joined = [...doc.leading, doc.keywordRaw, ...doc.rows.map((row) => row.raw)].join(doc.eol);
	return joined + (doc.finalNewline ? doc.eol : "");
}

export function setTimelineDirection(doc: TimelineDoc, direction: TimelineDirection): void {
	if (doc.direction === direction) return;
	const raw = doc.keywordRaw;
	const match = /^(\s*timeline)(\s+(?:LR|TD))?(\s*)$/i.exec(raw);
	if (!match) unsupported(doc.keywordLine, raw, t("无法安全改写 Timeline 方向头部。"));
	if (direction === "auto") doc.keywordRaw = match[1]! + match[3]!;
	else doc.keywordRaw = match[1]! + (match[2]?.slice(0, -2) ?? " ") + direction + match[3]!;
	doc.direction = direction;
}

export function updateTimelineTitle(doc: TimelineDoc, value: string): void {
	const row = doc.rows.find((item) => item.kind === "title");
	if (!value.trim()) {
		if (row) doc.rows.splice(doc.rows.indexOf(row), 1);
		refresh(doc);
		return;
	}
	const title = safeValue(value, t("标题"), /[{}]/);
	if (row) {
		replaceSpan(row, row.valueStart!, row.valueEnd!, title);
	} else {
		doc.rows.unshift(newRow(doc, `    title ${title}`));
	}
	refresh(doc);
}

export function updateTimelineAccTitle(doc: TimelineDoc, value: string): void {
	const row = doc.rows.find((item) => item.kind === "accTitle");
	if (!value.trim()) {
		if (row) doc.rows.splice(doc.rows.indexOf(row), 1);
		refresh(doc);
		return;
	}
	const accTitle = safeValue(value, "accTitle", /[{}]/);
	if (row) replaceSpan(row, row.valueStart!, row.valueEnd!, accTitle);
	else doc.rows.unshift(newRow(doc, `    accTitle: ${accTitle}`));
	refresh(doc);
}

export function updateTimelineAccDescr(doc: TimelineDoc, value: string): void {
	if (/[\r]/.test(value) || value.includes("}")) throw new Error(t("accDescr 包含无法安全写入的语法。"));
	const text = value;
	const start = doc.rows.findIndex((row) => row.kind === "accDescr");
	if (start < 0) {
		if (text.includes("\n")) {
			const lines = text.split("\n");
			doc.rows.unshift(newRow(doc, "    accDescr {"), ...lines.map((line) => newRow(doc, `        ${line}`)), newRow(doc, "    }"));
		} else if (text) doc.rows.unshift(newRow(doc, `    accDescr: ${text}`));
		refresh(doc);
		return;
	}
	const current = doc.rows[start]!;
	if (doc.accDescrFormat === "line") {
		if (!text.includes("\n")) replaceSpan(current, current.valueStart!, current.valueEnd!, text);
		else {
			const indent = current.indent;
			const replacement = [newRow(doc, `${indent}accDescr {`), ...text.split("\n").map((line) => newRow(doc, `${indent}  ${line}`)), newRow(doc, `${indent}}`)];
			doc.rows.splice(start, 1, ...replacement);
		}
	} else {
		let end = start + 1;
		while (end < doc.rows.length && doc.rows[end]!.kind !== "accDescrEnd") end += 1;
		if (end >= doc.rows.length) unsupported(current.line, current.raw, t("accDescr 块没有闭合的右花括号。"));
		const indent = current.indent;
		const oldBody = doc.rows.slice(start + 1, end);
		const textLines = text.split("\n");
		const bodyRows = textLines.map((line, index) => {
			const previousIndent = oldBody[index]?.indent ?? `${indent}  `;
			return newRow(doc, previousIndent + line);
		});
		doc.rows.splice(start + 1, end - start - 1, ...bodyRows);
	}
	refresh(doc);
}

export function addTimelineSection(doc: TimelineDoc, name: string): string {
	const title = safeValue(name, t("分组名称"), /[:{}]/);
	let insertion = doc.rows.length;
	while (insertion > 0 && doc.rows[insertion - 1]?.kind === "blank") insertion -= 1;
	const indent = doc.sections[0]?.indent ?? "    ";
	const row = newRow(doc, `${indent}section ${title}`);
	doc.rows.splice(insertion, 0, row);
	refresh(doc);
	return row.uid;
}

export function renameTimelineSection(doc: TimelineDoc, sectionUid: string, name: string): void {
	const { row } = sectionRow(doc, sectionUid);
	const title = safeValue(name, t("分组名称"), /[:{}]/);
	const match = /^(\s*section\s+)(.+?)\s*$/i.exec(row.raw);
	if (!match) unsupported(row.line, row.raw, t("section 行格式不正确。"));
	replaceSpan(row, match[1]!.length, match[1]!.length + match[2]!.length, title);
	refresh(doc);
}

export function deleteTimelineSection(doc: TimelineDoc, sectionUid: string): void {
	const { index } = sectionRow(doc, sectionUid);
	const bounds = sectionBounds(doc, index);
	doc.rows.splice(bounds.start, bounds.end - bounds.start);
	refresh(doc);
}

export function addTimelinePeriod(doc: TimelineDoc, sectionUid: string | null, date: string, eventTexts: readonly string[] = []): string {
	if (sectionUid !== null) sectionRow(doc, sectionUid);
	const periodDate = safeValue(date, t("时间点"), /[:{}]/);
	const events = eventTexts.map((event) => safeValue(event, t("事件"), /[,{}]/));
	const indent = insertionIndent(doc, sectionUid);
	const raw = events.length ? `${indent}${periodDate} : ${events.join(", ")}` : `${indent}${periodDate}`;
	const row = newRow(doc, raw);
	const insertion = insertAtSectionEnd(doc, sectionUid);
	doc.rows.splice(insertion, 0, row);
	refresh(doc);
	return row.uid;
}

export function updateTimelinePeriodDate(doc: TimelineDoc, periodUid: string, date: string): void {
	const { row } = periodRow(doc, periodUid);
	const value = safeValue(date, t("时间点"), /[:{}]/);
	replaceSpan(row, row.dateStart!, row.dateEnd!, value);
	refresh(doc);
}

export function deleteTimelinePeriod(doc: TimelineDoc, periodUid: string): void {
	const { index } = periodRow(doc, periodUid);
	const bounds = periodBounds(doc, index);
	doc.rows.splice(bounds.start, bounds.end - bounds.start);
	refresh(doc);
}

export function addTimelineEvent(doc: TimelineDoc, periodUid: string, text: string, continuation = false): string {
	const { row, index } = periodRow(doc, periodUid);
	const value = safeValue(text, t("事件"), /[,{}]/);
	if (continuation) {
		const bounds = periodBounds(doc, index);
		const continuationRows = doc.rows.slice(index + 1, bounds.end).filter((item) => item.kind === "continuation");
		const indent = continuationRows.at(-1)?.indent ?? row.indent + "        ";
		const added = newRow(doc, `${indent}: ${value}`);
		const insertAt = bounds.end;
		doc.rows.splice(insertAt, 0, added);
		refresh(doc);
		return added.events[0]!.uid;
	}
	if (row.kind !== "period" || row.dateEnd === null) throw new Error("Timeline period row is invalid");
	if (row.events.length === 0) {
		const trailing = row.raw.slice(row.dateEnd);
		row.raw = row.raw.slice(0, row.dateEnd) + " : " + value + trailing;
	} else {
		const end = row.valueEnd ?? row.raw.length;
		const separator = row.events.length > 1
			? row.raw.slice(row.events[0]!.end, row.events[1]!.start)
			: " : ";
		row.raw = row.raw.slice(0, end) + separator + value + row.raw.slice(end);
	}
	refresh(doc);
	return row.events.at(-1)!.uid;
}

export function updateTimelineEvent(doc: TimelineDoc, eventUid: string, text: string): void {
	const { event, row } = eventByUid(doc, eventUid);
	const value = safeValue(text, t("事件"), /[,{}]/);
	replaceSpan(row, event.start, event.end, value);
	refresh(doc);
}

export function deleteTimelineEvent(doc: TimelineDoc, eventUid: string): void {
	const { event, row } = eventByUid(doc, eventUid);
	const rowIndex = doc.rows.indexOf(row);
	if (row.events.length > 1) {
		const eventIndex = row.events.findIndex((item) => item.uid === eventUid);
		if (eventIndex > 0) {
			replaceSpan(row, row.events[eventIndex - 1]!.end, event.end, "");
		} else {
			replaceSpan(row, event.start, row.events[eventIndex + 1]!.start, "");
		}
		row.events.splice(eventIndex, 1);
	} else if (event.continuation) {
		doc.rows.splice(rowIndex, 1);
	} else {
		row.raw = row.raw.slice(0, row.dateEnd!);
	}
	refresh(doc);
}

export function moveTimelinePeriod(doc: TimelineDoc, periodUid: string, targetSectionUid: string | null, targetIndex: number): void {
	if (targetSectionUid !== null) sectionRow(doc, targetSectionUid);
	const found = periodRow(doc, periodUid);
	if (found.row.sectionUid === targetSectionUid) {
		const peers = doc.periods.filter((period) => period.sectionUid === targetSectionUid);
		const current = peers.findIndex((period) => period.uid === periodUid);
		if (current === Math.max(0, Math.min(targetIndex, peers.length - 1))) return;
	}
	const bounds = periodBounds(doc, found.index);
	const block = doc.rows.splice(bounds.start, bounds.end - bounds.start);
	refresh(doc);
	const targetPeriods = doc.periods.filter((period) => period.sectionUid === targetSectionUid);
	const index = Math.max(0, Math.min(targetIndex, targetPeriods.length));
	let insertion: number;
	if (targetPeriods[index]) {
		const next = periodRow(doc, targetPeriods[index]!.uid);
		insertion = periodBounds(doc, next.index).start;
	} else insertion = insertAtSectionEnd(doc, targetSectionUid);
	doc.rows.splice(insertion, 0, ...block);
	refresh(doc);
}

export function moveTimelineSection(doc: TimelineDoc, sectionUid: string, targetIndex: number): void {
	const found = sectionRow(doc, sectionUid);
	const sourceIndex = doc.sections.findIndex((section) => section.uid === sectionUid);
	const target = Math.max(0, Math.min(targetIndex, doc.sections.length - 1));
	if (sourceIndex === target) return;
	const bounds = sectionBounds(doc, found.index);
	const block = doc.rows.splice(bounds.start, bounds.end - bounds.start);
	refresh(doc);
	const targetSection = doc.sections[target];
	const insertion = targetSection ? sectionBounds(doc, sectionRow(doc, targetSection.uid).index).start : doc.rows.length;
	doc.rows.splice(insertion, 0, ...block);
	refresh(doc);
}
