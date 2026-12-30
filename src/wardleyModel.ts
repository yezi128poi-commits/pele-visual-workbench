import { t } from "./i18n";
/**
 * Wardley 的结构化模型：解析、行保真序列化、草稿校验。
 *
 * 这里只覆盖 0.33.0 的核心子集：title/acc、evolution 阶段、anchor/component、
 * 基础 link、evolve、note。pipeline / annotations / forces 等高级语法直接回退，
 * 避免把作者源码保存坏。每一条语句都记录原始物理行与 token 区间，未编辑复用
 * 原文，编辑只重写目标行。
 */

export class WardleyUnsupportedError extends Error {
	constructor(
		readonly reason: string,
		readonly line: number,
		readonly text: string,
	) {
		super(reason);
		this.name = "WardleyUnsupportedError";
	}
}

export type WardleyKind = "anchor" | "component";
export type WardleyCoordStyle = "fraction" | "percent";
export type WardleyFlow = "none" | "forward" | "backward" | "both";
export type WardleyStrategy = "build" | "buy" | "outsource" | "market";

export interface Span {
	start: number;
	end: number;
}

export interface WardleyStage {
	name: string;
	secondName?: string;
	boundary?: number;
}

export interface WardleyNode {
	id: string;
	kind: WardleyKind;
	name: string;
	visibility: number;
	evolution: number;
	visibilityStyle: WardleyCoordStyle;
	evolutionStyle: WardleyCoordStyle;
	strategy?: WardleyStrategy;
	inertia: boolean;
	line: number;
	bodyIndex: number;
	indent: string;
	suffix: string;
	gap: string;
	nameToken: string;
	visibilityToken: string;
	evolutionToken: string;
	visibilitySpan: Span;
	evolutionSpan: Span;
	/** ] 之后、行尾注释之前的原文，包含 label / strategy / inertia */
	tail: string;
	labelRaw: string;
	raw: string;
	attachedStart: number;
}

export interface WardleyLink {
	id: string;
	from: string;
	to: string;
	dashed: boolean;
	flow: WardleyFlow;
	label?: string;
	labelStyle: "arrow" | "tail" | "none";
	line: number;
	bodyIndex: number;
	indent: string;
	suffix: string;
	fromToken: string;
	toToken: string;
	fromSpan: Span;
	toSpan: Span;
	raw: string;
	attachedStart: number;
}

export interface WardleyEvolve {
	id: string;
	component: string;
	target: number;
	targetStyle: WardleyCoordStyle;
	line: number;
	bodyIndex: number;
	indent: string;
	suffix: string;
	componentToken: string;
	componentSpan: Span;
	targetToken: string;
	targetSpan: Span;
	raw: string;
	attachedStart: number;
}

export interface WardleyNote {
	id: string;
	text: string;
	visibility: number;
	evolution: number;
	visibilityStyle: WardleyCoordStyle;
	evolutionStyle: WardleyCoordStyle;
	line: number;
	bodyIndex: number;
	indent: string;
	suffix: string;
	textToken: string;
	textSpan: Span;
	visibilityToken: string;
	evolutionToken: string;
	visibilitySpan: Span;
	evolutionSpan: Span;
	raw: string;
	attachedStart: number;
}

export interface WardleyDoc {
	source: string;
	eol: string;
	finalNewline: boolean;
	leading: string[];
	keywordRaw: string;
	title: string;
	accTitle: string;
	accDescr: string;
	sizeRaw: string;
	stages: WardleyStage[];
	nodes: WardleyNode[];
	links: WardleyLink[];
	evolves: WardleyEvolve[];
	notes: WardleyNote[];
}

export interface WardleyDraftStage {
	id: string;
	name: string;
	secondName: string;
	boundary?: number;
}

export interface WardleyDraftNode {
	id: string;
	kind: WardleyKind;
	name: string;
	visibility: number;
	evolution: number;
	visibilityStyle: WardleyCoordStyle;
	evolutionStyle: WardleyCoordStyle;
	strategy?: WardleyStrategy;
	inertia: boolean;
}

export interface WardleyDraftLink {
	id: string;
	from: string;
	to: string;
	dashed: boolean;
	flow: WardleyFlow;
	label: string;
}

export interface WardleyDraftEvolve {
	id: string;
	component: string;
	target: number;
	targetStyle: WardleyCoordStyle;
}

export interface WardleyDraftNote {
	id: string;
	text: string;
	visibility: number;
	evolution: number;
	visibilityStyle: WardleyCoordStyle;
	evolutionStyle: WardleyCoordStyle;
}

export interface WardleyDraft {
	title: string;
	accTitle: string;
	accDescr: string;
	stages: WardleyDraftStage[];
	nodes: WardleyDraftNode[];
	links: WardleyDraftLink[];
	evolves: WardleyDraftEvolve[];
	notes: WardleyDraftNote[];
}

export interface WardleyIssue {
	message: string;
	nodeId?: string;
	linkId?: string;
	evolveId?: string;
	noteId?: string;
}

interface HeaderSlot {
	kind: "title" | "accTitle" | "accDescrLine" | "accDescrBlock" | "size" | "evolution";
	bodyIndex: number;
	line: number;
	raw: string;
	indent: string;
	suffix: string;
	endIndex?: number;
}

interface Layout {
	eol: string;
	finalNewline: boolean;
	leading: string[];
	keywordRaw: string;
	body: string[];
	header: HeaderSlot[];
	headerEnd: number;
}

const layouts = new WeakMap<WardleyDoc, Layout>();
const unsupportedHead = /^(?:pipeline|annotations?|accelerator|deaccelerator)\b/i;

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function splitLines(source: string): { eol: string; lines: string[]; finalNewline: boolean } {
	const eol = source.includes("\r\n") ? "\r\n" : "\n";
	const lines = source.split(/\r?\n/);
	const finalNewline = lines.length > 0 && lines[lines.length - 1] === "";
	if (finalNewline) lines.pop();
	return { eol, lines, finalNewline };
}

function leadingEnd(lines: string[]): number {
	let i = 0;
	const skip = (): void => {
		while (i < lines.length && (lines[i].trim() === "" || lines[i].trim().startsWith("%%"))) i += 1;
	};
	skip();
	if (i < lines.length && lines[i].trim() === "---") {
		let close = i + 1;
		while (close < lines.length && lines[close].trim() !== "---") close += 1;
		if (close < lines.length) {
			i = close + 1;
			skip();
		}
	}
	return i;
}

function lineOf(layout: Layout, bodyIndex: number): number {
	return layout.leading.length + bodyIndex + 2;
}

function fail(layout: Layout, bodyIndex: number, detail: string): never {
	const text = layout.body[bodyIndex]?.trim() ?? "";
	throw new WardleyUnsupportedError(
		t("这个 Wardley 图暂不支持结构化编辑：{0}，请直接编辑源码。", detail),
		lineOf(layout, bodyIndex),
		text,
	);
}

/** 找引号外的 %% 注释；返回代码、注释后缀（含前面的空白）。 */
function splitComment(raw: string): { code: string; suffix: string } {
	let quote = "";
	for (let i = 0; i < raw.length; i += 1) {
		const ch = raw[i];
		if (quote) {
			if (ch === "\\") i += 1;
			else if (ch === quote) quote = "";
			continue;
		}
		if (ch === '"' || ch === "'") {
			quote = ch;
			continue;
		}
		if (ch === "%" && raw[i + 1] === "%") {
			let cut = i;
			while (cut > 0 && (raw[cut - 1] === " " || raw[cut - 1] === "\t")) cut -= 1;
			return { code: raw.slice(0, cut), suffix: raw.slice(cut) };
		}
	}
	return { code: raw, suffix: "" };
}

function indentOf(raw: string): string {
	return raw.match(/^\s*/)?.[0] ?? "";
}

function attachedStart(layout: Layout, bodyIndex: number): number {
	let at = bodyIndex;
	while (at > 0 && layout.body[at - 1].trim().startsWith("%%")) at -= 1;
	return at;
}

interface NameToken {
	value: string;
	raw: string;
	start: number;
	end: number;
	quoted: boolean;
}

const BARE_NAME = /^[A-Za-z_0-9][A-Za-z0-9_()&-]*(?:[ \t]+[A-Za-z_0-9(][A-Za-z0-9_()&-]*)*/;

function decodeString(raw: string): string {
	const quote = raw[0];
	let out = "";
	for (let i = 1; i < raw.length - 1; i += 1) {
		const ch = raw[i];
		if (ch !== "\\") {
			out += ch;
			continue;
		}
		i += 1;
		const next = raw[i];
		if (next === undefined) break;
		if (next === "n") out += "\n";
		else if (next === "t") out += "\t";
		else if (next === "r") out += "\r";
		else out += next;
	}
	if (quote !== '"' && quote !== "'") return raw;
	return out;
}

function readName(text: string, from: number, limit = text.length): NameToken | null {
	const end = Math.min(limit, text.length);
	let start = from;
	while (start < end && (text[start] === " " || text[start] === "\t")) start += 1;
	if (start >= end) return null;
	const ch = text[start];
	if (ch === '"' || ch === "'") {
		let i = start + 1;
		while (i < end) {
			if (text[i] === "\\") {
				i += 2;
				continue;
			}
			if (text[i] === ch) {
				const raw = text.slice(start, i + 1);
				return { value: decodeString(raw), raw, start, end: i + 1, quoted: true };
			}
			i += 1;
		}
		return null;
	}
	const match = BARE_NAME.exec(text.slice(start, end));
	if (!match) return null;
	return { value: match[0], raw: match[0], start, end: start + match[0].length, quoted: false };
}

function skipSpace(text: string, from: number): number {
	let i = from;
	while (i < text.length && (text[i] === " " || text[i] === "\t")) i += 1;
	return i;
}

interface PairToken {
	start: number;
	first: number;
	second: number;
	firstSpan: Span;
	secondSpan: Span;
	end: number;
}

function readPair(text: string, from: number): PairToken | null {
	let at = skipSpace(text, from);
	if (text[at] !== "[") return null;
	const match = /^\[\s*([0-9]+\.[0-9]+)\s*,\s*([0-9]+\.[0-9]+)\s*\]/.exec(text.slice(at));
	if (!match) return null;
	const firstAt = at + match[0].indexOf(match[1]);
	const secondAt = at + match[0].indexOf(match[2], match[1].length + 1);
	return {
		start: at,
		first: Number(match[1]),
		second: Number(match[2]),
		firstSpan: { start: firstAt, end: firstAt + match[1].length },
		secondSpan: { start: secondAt, end: secondAt + match[2].length },
		end: at + match[0].length,
	};
}

function coordStyle(token: string): WardleyCoordStyle {
	return Number(token) <= 1 ? "fraction" : "percent";
}

/** 源码坐标是 0–1 比例或 0–100 百分数；草稿统一存 0–100 的内部值。 */
function coordValue(token: string): number {
	const value = Number(token);
	return value <= 1 ? value * 100 : value;
}

function checkCoord(value: number, what: string): number {
	if (!Number.isFinite(value) || value < 0 || value > 100) {
		throw new Error(what + t("必须在 0–100 之间。"));
	}
	return value;
}

function formatFixed(value: number, maxFraction: number): string {
	let text = value.toFixed(maxFraction);
	while (text.includes(".") && text.endsWith("0")) text = text.slice(0, -1);
	if (text.endsWith(".")) text += "0";
	if (!text.includes(".")) text += ".0";
	return text;
}

function formatCoord(value: number, style: WardleyCoordStyle): string {
	const rounded = Math.round(value * 100) / 100;
	if (style === "fraction") return formatFixed(rounded / 100, 4);
	if (rounded <= 1) return formatFixed(rounded / 100, 4);
	return formatFixed(rounded, 2);
}

function formatBoundary(value: number): string {
	return formatFixed(Math.round(value * 10000) / 10000, 4);
}

function needsQuote(name: string): boolean {
	if (!BARE_NAME.test(name) || BARE_NAME.exec(name)?.[0] !== name) return true;
	return /^(?:title|accTitle|accDescr|size|evolution|anchor|component|label|inertia|evolve|pipeline|note|annotations?|accelerator|deaccelerator)\b/i.test(name);
}

function quoteName(name: string): string {
	return needsQuote(name) ? JSON.stringify(name) : name;
}

function quoteString(value: string): string {
	return JSON.stringify(value);
}

function replaceSpans(raw: string, replacements: Array<{ span: Span; text: string }>): string {
	const sorted = [...replacements].sort((a, b) => b.span.start - a.span.start);
	let out = raw;
	for (const item of sorted) out = out.slice(0, item.span.start) + item.text + out.slice(item.span.end);
	return out;
}

function parseNode(layout: Layout, bodyIndex: number, kind: WardleyKind): WardleyNode {
	const raw = layout.body[bodyIndex];
	const split = splitComment(raw);
	const indent = indentOf(split.code);
	let at = skipSpace(split.code, indent.length + kind.length);
	const name = readName(split.code, at);
	if (!name) fail(layout, bodyIndex, kind + t(" 行缺少名称"));
	at = skipSpace(split.code, name.end);
	const pair = readPair(split.code, at);
	if (!pair) fail(layout, bodyIndex, kind + t(" 坐标必须是 [visibility, evolution] 的十进制"));
	const tail = split.code.slice(pair.end);
	if (kind === "anchor" && tail.trim()) fail(layout, bodyIndex, t("anchor 行不支持 strategy / inertia / label 后缀"));
	const visibility = checkCoord(coordValue(split.code.slice(pair.firstSpan.start, pair.firstSpan.end)), "visibility");
	const evolution = checkCoord(coordValue(split.code.slice(pair.secondSpan.start, pair.secondSpan.end)), "evolution");
	const label = /label\s*\[\s*-?\d+\s*,\s*-?\d+\s*\]/i.exec(tail);
	const strategyMatch = /\(\s*(build|buy|outsource|market)\s*\)/i.exec(tail);
	const strategy = strategyMatch ? (strategyMatch[1].toLowerCase() as WardleyStrategy) : undefined;
	const inertia = /\binertia\b/i.test(tail);
	const gap = split.code.slice(name.end, pair.start);
	return {
		id: kind + "-" + bodyIndex,
		kind,
		name: name.value,
		visibility,
		evolution,
		visibilityStyle: coordStyle(split.code.slice(pair.firstSpan.start, pair.firstSpan.end)),
		evolutionStyle: coordStyle(split.code.slice(pair.secondSpan.start, pair.secondSpan.end)),
		strategy,
		inertia,
		line: lineOf(layout, bodyIndex),
		bodyIndex,
		indent,
		suffix: split.suffix,
		gap,
		nameToken: name.raw,
		visibilityToken: split.code.slice(pair.firstSpan.start, pair.firstSpan.end),
		evolutionToken: split.code.slice(pair.secondSpan.start, pair.secondSpan.end),
		visibilitySpan: pair.firstSpan,
		evolutionSpan: pair.secondSpan,
		tail,
		labelRaw: label ? label[0] : "",
		raw,
		attachedStart: attachedStart(layout, bodyIndex),
	};
}

const PORT = /^\+<>|^\+>|^\+</;
const ARROW = /^(?:-->|-\.->|\+'[^']*'<>|\+'[^']*'<|\+'[^']*'>|\+'[^']*'|->|>)/;

function arrowFlow(arrow: string): WardleyFlow {
	if (arrow.includes("<")) return arrow.includes(">") && arrow.indexOf("<") < arrow.indexOf(">") ? "both" : "backward";
	if (arrow.startsWith("+")) return "forward";
	if (arrow.includes("<>")) return "both";
	return "none";
}

function arrowLabel(arrow: string): string | undefined {
	const start = arrow.indexOf("'");
	const end = arrow.lastIndexOf("'");
	return start >= 0 && end > start ? arrow.slice(start + 1, end) : undefined;
}

function parseLink(layout: Layout, bodyIndex: number): WardleyLink {
	const raw = layout.body[bodyIndex];
	const split = splitComment(raw);
	const indent = indentOf(split.code);
	let at = skipSpace(split.code, indent.length);
	const from = readName(split.code, at);
	if (!from) fail(layout, bodyIndex, t("连线缺少起点"));
	at = skipSpace(split.code, from.end);
	const fromPort = PORT.exec(split.code.slice(at))?.[0];
	if (fromPort) at = skipSpace(split.code, at + fromPort.length);
	const arrow = ARROW.exec(split.code.slice(at))?.[0];
	if (arrow) at = skipSpace(split.code, at + arrow.length);
	const to = readName(split.code, at);
	if (!to) fail(layout, bodyIndex, t("连线缺少终点"));
	at = skipSpace(split.code, to.end);
	const toPort = PORT.exec(split.code.slice(at))?.[0];
	if (toPort) at = skipSpace(split.code, at + toPort.length);
	let label: string | undefined;
	if (split.code[at] === ";") {
		label = split.code.slice(at + 1).trim();
		at = split.code.length;
	}
	if (split.code.slice(at).trim()) fail(layout, bodyIndex, t("连线末尾有无法识别的文本"));
	const flowCount = Number(Boolean(fromPort)) + Number(Boolean(toPort)) + Number(Boolean(arrow && arrow.startsWith("+")));
	if (flowCount > 1) fail(layout, bodyIndex, t("同一连线出现多个流向载体，暂不能安全往返"));
	const arrowText = arrowLabel(arrow ?? "");
	if (arrowText !== undefined && label !== undefined) fail(layout, bodyIndex, t("同一连线同时使用了箭头标签和行尾标签"));
	const flow = fromPort ? (fromPort === "+<>" ? "both" : fromPort === "+<" ? "backward" : "forward")
		: toPort ? (toPort === "+<>" ? "both" : toPort === "+<" ? "backward" : "forward")
			: arrowFlow(arrow ?? "");
	return {
		id: "link-" + bodyIndex,
		from: from.value,
		to: to.value,
		dashed: Boolean(arrow && arrow.includes("-.->")),
		flow,
		label: arrowText ?? label,
		labelStyle: arrowText !== undefined ? "arrow" : label !== undefined ? "tail" : "none",
		line: lineOf(layout, bodyIndex),
		bodyIndex,
		indent,
		suffix: split.suffix,
		fromToken: from.raw,
		toToken: to.raw,
		fromSpan: { start: from.start, end: from.end },
		toSpan: { start: to.start, end: to.end },
		raw,
		attachedStart: attachedStart(layout, bodyIndex),
	};
}

function parseEvolve(layout: Layout, bodyIndex: number): WardleyEvolve {
	const raw = layout.body[bodyIndex];
	const split = splitComment(raw);
	const indent = indentOf(split.code);
	const at = skipSpace(split.code, indent.length + "evolve".length);
	const match = /([0-9]+\.[0-9]+)\s*$/.exec(split.code);
	if (!match) fail(layout, bodyIndex, t("evolve 的目标必须是十进制"));
	const numberAt = match.index;
	const component = readName(split.code, at, numberAt);
	if (!component) fail(layout, bodyIndex, t("evolve 缺少组件名"));
	if (split.code.slice(component.end, numberAt).trim()) fail(layout, bodyIndex, t("evolve 末尾有无法识别的文本"));
	const target = coordValue(match[1]);
	if (target < 0 || target > 100) fail(layout, bodyIndex, t("evolve 目标必须在 0–100"));
	return {
		id: "evolve-" + bodyIndex,
		component: component.value,
		target,
		targetStyle: coordStyle(match[1]),
		line: lineOf(layout, bodyIndex),
		bodyIndex,
		indent,
		suffix: split.suffix,
		componentToken: component.raw,
		componentSpan: { start: component.start, end: component.end },
		targetToken: match[1],
		targetSpan: { start: numberAt, end: numberAt + match[1].length },
		raw,
		attachedStart: attachedStart(layout, bodyIndex),
	};
}

function parseNote(layout: Layout, bodyIndex: number): WardleyNote {
	const raw = layout.body[bodyIndex];
	const split = splitComment(raw);
	const indent = indentOf(split.code);
	let at = skipSpace(split.code, indent.length + "note".length);
	const text = readName(split.code, at);
	if (!text || !text.quoted) fail(layout, bodyIndex, t("note 的文本必须是带引号的字符串"));
	at = skipSpace(split.code, text.end);
	const pair = readPair(split.code, at);
	if (!pair) fail(layout, bodyIndex, t("note 坐标必须是 [visibility, evolution] 的十进制"));
	const rest = split.code.slice(pair.end).trim();
	if (rest) fail(layout, bodyIndex, t("note 末尾有无法识别的文本"));
	const visibility = checkCoord(coordValue(split.code.slice(pair.firstSpan.start, pair.firstSpan.end)), "note visibility");
	const evolution = checkCoord(coordValue(split.code.slice(pair.secondSpan.start, pair.secondSpan.end)), "note evolution");
	return {
		id: "note-" + bodyIndex,
		text: text.value,
		visibility,
		evolution,
		visibilityStyle: coordStyle(split.code.slice(pair.firstSpan.start, pair.firstSpan.end)),
		evolutionStyle: coordStyle(split.code.slice(pair.secondSpan.start, pair.secondSpan.end)),
		line: lineOf(layout, bodyIndex),
		bodyIndex,
		indent,
		suffix: split.suffix,
		textToken: text.raw,
		textSpan: { start: text.start, end: text.end },
		visibilityToken: split.code.slice(pair.firstSpan.start, pair.firstSpan.end),
		evolutionToken: split.code.slice(pair.secondSpan.start, pair.secondSpan.end),
		visibilitySpan: pair.firstSpan,
		evolutionSpan: pair.secondSpan,
		raw,
		attachedStart: attachedStart(layout, bodyIndex),
	};
}

function splitArrows(text: string): string[] {
	const parts: string[] = [];
	let start = 0;
	let quote = "";
	for (let i = 0; i < text.length; i += 1) {
		const ch = text[i];
		if (quote) {
			if (ch === "\\") i += 1;
			else if (ch === quote) quote = "";
			continue;
		}
		if (ch === '"' || ch === "'") {
			quote = ch;
			continue;
		}
		if (ch === "-" && text[i + 1] === ">") {
			parts.push(text.slice(start, i));
			start = i + 2;
			i += 1;
		}
	}
	parts.push(text.slice(start));
	return parts;
}

function parseStageText(text: string, layout: Layout, bodyIndex: number): WardleyStage {
	const trimmed = text.trim();
	let at = 0;
	const name = readName(trimmed, at);
	if (!name) fail(layout, bodyIndex, t("evolution 阶段缺少名称"));
	at = skipSpace(trimmed, name.end);
	let boundary: number | undefined;
	if (trimmed[at] === "@") {
		const match = /^@\s*([0-9]+\.[0-9]+)/.exec(trimmed.slice(at));
		if (!match) fail(layout, bodyIndex, t("阶段边界必须是十进制"));
		boundary = Number(match[1]);
		at = skipSpace(trimmed, at + match[0].length);
	}
	let secondName: string | undefined;
	if (trimmed[at] === "/") {
		const second = readName(trimmed, at + 1);
		if (!second) fail(layout, bodyIndex, t("阶段第二名称缺少文字"));
		secondName = second.value;
		at = skipSpace(trimmed, second.end);
	}
	if (trimmed.slice(at).trim()) fail(layout, bodyIndex, t("evolution 阶段末尾有无法识别的文本"));
	return { name: name.value, secondName, boundary };
}

function parseEvolution(layout: Layout, bodyIndex: number): WardleyStage[] {
	const split = splitComment(layout.body[bodyIndex]);
	const indent = indentOf(split.code);
	const at = skipSpace(split.code, indent.length + "evolution".length);
	const parts = splitArrows(split.code.slice(at));
	const stages = parts.map((part) => parseStageText(part, layout, bodyIndex));
	const withBoundary = stages.filter((stage) => stage.boundary !== undefined).length;
	if (withBoundary > 0 && withBoundary !== stages.length) {
		fail(layout, bodyIndex, t("阶段边界必须全部提供或全部省略"));
	}
	if (withBoundary === stages.length) {
		let previous = 0;
		for (const stage of stages) {
			const boundary = stage.boundary!;
			if (boundary <= previous || boundary > 1) fail(layout, bodyIndex, t("阶段边界必须严格递增且不超过 1.0"));
			previous = boundary;
		}
		if (Math.abs(previous - 1) > 1e-9) fail(layout, bodyIndex, t("阶段边界最后一项必须是 1.0"));
	}
	return stages;
}

export function parseWardley(source: string): WardleyDoc {
	const { eol, lines, finalNewline } = splitLines(source);
	const start = leadingEnd(lines);
	const keywordRaw = lines[start] ?? "";
	if (!/^\s*wardley-beta\b/i.test(keywordRaw)) {
		throw new WardleyUnsupportedError(t("首行不是 wardley-beta，请直接编辑源码。"), start + 1, keywordRaw.trim());
	}
	const layout: Layout = {
		eol,
		finalNewline,
		leading: lines.slice(0, start),
		keywordRaw,
		body: lines.slice(start + 1),
		header: [],
		headerEnd: 0,
	};
	const doc: WardleyDoc = {
		source,
		eol,
		finalNewline,
		leading: layout.leading,
		keywordRaw,
		title: "",
		accTitle: "",
		accDescr: "",
		sizeRaw: "",
		stages: [],
		nodes: [],
		links: [],
		evolves: [],
		notes: [],
	};

	let index = 0;
	const seenHeader = new Set<string>();
	while (index < layout.body.length) {
		const raw = layout.body[index];
		const trimmed = raw.trim();
		if (!trimmed || trimmed.startsWith("%%")) {
			index += 1;
			continue;
		}
		const split = splitComment(raw);
		const code = split.code.trim();
		let handled = true;
		if (/^title\b/i.test(code)) {
			if (seenHeader.has("title")) fail(layout, index, t("重复的 title"));
			seenHeader.add("title");
			const match = /^title\b\s*(.*?)\s*$/i.exec(code);
			doc.title = (match?.[1] ?? "").trim();
			layout.header.push({ kind: "title", bodyIndex: index, line: lineOf(layout, index), raw, indent: indentOf(raw), suffix: split.suffix });
		} else if (/^accTitle\s*:/i.test(code)) {
			if (seenHeader.has("accTitle")) fail(layout, index, t("重复的 accTitle"));
			seenHeader.add("accTitle");
			const match = /^accTitle\s*:\s*(.*?)\s*$/i.exec(code);
			doc.accTitle = (match?.[1] ?? "").trim();
			layout.header.push({ kind: "accTitle", bodyIndex: index, line: lineOf(layout, index), raw, indent: indentOf(raw), suffix: split.suffix });
		} else if (/^accDescr\s*:/i.test(code)) {
			if (seenHeader.has("accDescr")) fail(layout, index, t("重复的 accDescr"));
			seenHeader.add("accDescr");
			const match = /^accDescr\s*:\s*(.*?)\s*$/i.exec(code);
			doc.accDescr = match?.[1] ?? "";
			layout.header.push({ kind: "accDescrLine", bodyIndex: index, line: lineOf(layout, index), raw, indent: indentOf(raw), suffix: split.suffix });
		} else if (/^accDescr\s*\{\s*$/i.test(code)) {
			if (seenHeader.has("accDescr")) fail(layout, index, t("重复的 accDescr"));
			seenHeader.add("accDescr");
			const bodyLines: string[] = [];
			let close = index + 1;
			while (close < layout.body.length && !/^\s*\}\s*$/.test(layout.body[close])) {
				if (layout.body[close].includes("}")) fail(layout, close, t("accDescr 块里出现了无法安全解析的右花括号"));
				bodyLines.push(layout.body[close]);
				close += 1;
			}
			if (close >= layout.body.length) fail(layout, index, t("accDescr 块没有闭合的右花括号"));
			doc.accDescr = bodyLines.map((line) => line.replace(/^\s+/, "")).join("\n");
			layout.header.push({ kind: "accDescrBlock", bodyIndex: index, line: lineOf(layout, index), raw, indent: indentOf(raw), suffix: "", endIndex: close });
			index = close + 1;
			continue;
		} else if (/^size\b/i.test(code)) {
			if (seenHeader.has("size")) fail(layout, index, t("重复的 size"));
			seenHeader.add("size");
			if (!/^size\s*\[\s*\d+\s*,\s*\d+\s*\]\s*$/i.test(code)) fail(layout, index, t("size 必须是 [宽, 高] 的整数"));
			doc.sizeRaw = raw;
			layout.header.push({ kind: "size", bodyIndex: index, line: lineOf(layout, index), raw, indent: indentOf(raw), suffix: split.suffix });
		} else if (/^evolution\b/i.test(code)) {
			if (seenHeader.has("evolution")) fail(layout, index, t("重复的 evolution"));
			seenHeader.add("evolution");
			doc.stages = parseEvolution(layout, index);
			layout.header.push({ kind: "evolution", bodyIndex: index, line: lineOf(layout, index), raw, indent: indentOf(raw), suffix: split.suffix });
		} else {
			handled = false;
		}
		if (handled) {
			index += 1;
			continue;
		}
		break;
	}
	layout.headerEnd = index;

	for (let i = layout.headerEnd; i < layout.body.length; i += 1) {
		const raw = layout.body[i];
		const trimmed = raw.trim();
		if (!trimmed || trimmed.startsWith("%%")) continue;
		const split = splitComment(raw);
		const code = split.code.trim();
		if (unsupportedHead.test(code)) fail(layout, i, t("包含首版未支持的高级语法"));
		if (/^anchor\b/i.test(code)) {
			doc.nodes.push(parseNode(layout, i, "anchor"));
		} else if (/^component\b/i.test(code)) {
			doc.nodes.push(parseNode(layout, i, "component"));
		} else if (/^evolve\b/i.test(code)) {
			doc.evolves.push(parseEvolve(layout, i));
		} else if (/^note\b/i.test(code)) {
			doc.notes.push(parseNote(layout, i));
		} else if (/^(title|accTitle|accDescr|size|evolution)\b/i.test(code)) {
			fail(layout, i, t("头部指令必须位于第一条节点/连线之前"));
		} else {
			doc.links.push(parseLink(layout, i));
		}
	}

	const names = new Map<string, WardleyNode>();
	for (const node of doc.nodes) {
		if (names.has(node.name)) fail(layout, node.bodyIndex, t("节点名与前面的节点重名： ") + node.name);
		names.set(node.name, node);
	}
	for (const link of doc.links) {
		if (!names.has(link.from)) fail(layout, link.bodyIndex, t("连线起点不存在： ") + link.from);
		if (!names.has(link.to)) fail(layout, link.bodyIndex, t("连线终点不存在： ") + link.to);
	}
	for (const evolve of doc.evolves) {
		if (!names.has(evolve.component)) fail(layout, evolve.bodyIndex, t("evolve 引用的组件不存在： ") + evolve.component);
	}
	layouts.set(doc, layout);
	return doc;
}

export function wardleyDraft(doc: WardleyDoc): WardleyDraft {
	return {
		title: doc.title,
		accTitle: doc.accTitle,
		accDescr: doc.accDescr,
		stages: doc.stages.map((stage, index) => ({
			id: "stage-" + index,
			name: stage.name,
			secondName: stage.secondName ?? "",
			boundary: stage.boundary,
		})),
		nodes: doc.nodes.map((node) => ({
			id: node.id,
			kind: node.kind,
			name: node.name,
			visibility: node.visibility,
			evolution: node.evolution,
			visibilityStyle: node.visibilityStyle,
			evolutionStyle: node.evolutionStyle,
			strategy: node.strategy,
			inertia: node.inertia,
		})),
		links: doc.links.map((link) => ({
			id: link.id,
			from: link.from,
			to: link.to,
			dashed: link.dashed,
			flow: link.flow,
			label: link.label ?? "",
		})),
		evolves: doc.evolves.map((evolve) => ({
			id: evolve.id,
			component: evolve.component,
			target: evolve.target,
			targetStyle: evolve.targetStyle,
		})),
		notes: doc.notes.map((note) => ({
			id: note.id,
			text: note.text,
			visibility: note.visibility,
			evolution: note.evolution,
			visibilityStyle: note.visibilityStyle,
			evolutionStyle: note.evolutionStyle,
		})),
	};
}

export function cloneWardleyDraft(draft: WardleyDraft): WardleyDraft {
	return {
		...draft,
		stages: draft.stages.map((stage) => ({ ...stage })),
		nodes: draft.nodes.map((node) => ({ ...node })),
		links: draft.links.map((link) => ({ ...link })),
		evolves: draft.evolves.map((evolve) => ({ ...evolve })),
		notes: draft.notes.map((note) => ({ ...note })),
	};
}

export function wardleyDraftEqual(a: WardleyDraft, b: WardleyDraft): boolean {
	return JSON.stringify(a) === JSON.stringify(b);
}

function sameStage(a: WardleyStage, b: WardleyDraftStage): boolean {
	return a.name === b.name && (a.secondName ?? "") === b.secondName && a.boundary === b.boundary;
}

function checkStages(stages: WardleyDraftStage[], issues: WardleyIssue[]): void {
	const withBoundary = stages.filter((stage) => stage.boundary !== undefined).length;
	if (withBoundary > 0 && withBoundary !== stages.length) {
		issues.push({ message: t("阶段边界必须全部提供或全部省略。") });
		return;
	}
	if (withBoundary === stages.length && stages.length > 0) {
		let previous = 0;
		for (const stage of stages) {
			if (stage.boundary === undefined || stage.boundary <= previous || stage.boundary > 1) {
				issues.push({ message: t("阶段边界必须严格递增且不超过 1.0。") });
				return;
			}
			previous = stage.boundary;
		}
		if (Math.abs(previous - 1) > 1e-9) issues.push({ message: t("阶段边界最后一项必须是 1.0。") });
	}
}

export function validateWardleyDraft(draft: WardleyDraft): WardleyIssue[] {
	const issues: WardleyIssue[] = [];
	const names = new Set<string>();
	for (const node of draft.nodes) {
		if (!node.name.trim()) issues.push({ nodeId: node.id, message: t("节点名不能为空。") });
		if (node.kind === "anchor" && (node.strategy || node.inertia)) {
			issues.push({ nodeId: node.id, message: t("anchor 不支持 strategy / inertia。") });
		}
		if (names.has(node.name)) issues.push({ nodeId: node.id, message: t("节点名不能重复。") });
		names.add(node.name);
		if (!Number.isFinite(node.visibility) || node.visibility < 0 || node.visibility > 100) {
			issues.push({ nodeId: node.id, message: t("visibility 必须在 0–100 之间。") });
		}
		if (!Number.isFinite(node.evolution) || node.evolution < 0 || node.evolution > 100) {
			issues.push({ nodeId: node.id, message: t("evolution 必须在 0–100 之间。") });
		}
	}
	for (const link of draft.links) {
		if (!names.has(link.from) || !names.has(link.to)) issues.push({ linkId: link.id, message: t("连线端点不存在。") });
		if (link.label.includes("\n") || link.label.includes("\r")) issues.push({ linkId: link.id, message: t("连线标签不能换行。") });
		if (link.label.includes("%%")) issues.push({ linkId: link.id, message: t("连线标签不能包含 %% 注释起始符。") });
	}
	for (const evolve of draft.evolves) {
		if (!names.has(evolve.component)) issues.push({ evolveId: evolve.id, message: t("evolve 引用的组件不存在。") });
		if (!Number.isFinite(evolve.target) || evolve.target < 0 || evolve.target > 100) {
			issues.push({ evolveId: evolve.id, message: t("evolve 目标必须在 0–100 之间。") });
		}
	}
	for (const note of draft.notes) {
			if (note.text.includes("\n") || note.text.includes("\r")) issues.push({ noteId: note.id, message: t("note 文本不能换行。") });
		if (!Number.isFinite(note.visibility) || note.visibility < 0 || note.visibility > 100) {
			issues.push({ noteId: note.id, message: t("note visibility 必须在 0–100 之间。") });
		}
		if (!Number.isFinite(note.evolution) || note.evolution < 0 || note.evolution > 100) {
			issues.push({ noteId: note.id, message: t("note evolution 必须在 0–100 之间。") });
		}
	}
	checkStages(draft.stages, issues);
	return issues;
}

function nodeLine(node: WardleyDraftNode, original: WardleyNode | undefined, indent: string): string {
	if (!original) {
		const tail = (node.strategy ? " (" + node.strategy + ")" : "") + (node.inertia ? " (inertia)" : "");
		return indent + node.kind + " " + quoteName(node.name) + " [" + formatCoord(node.visibility, node.visibilityStyle) + ", " + formatCoord(node.evolution, node.evolutionStyle) + "]" + tail;
	}
	const nameToken = node.name === original.name ? original.nameToken : quoteName(node.name);
	const visToken = node.visibility === original.visibility && node.visibilityStyle === original.visibilityStyle
		? original.visibilityToken
		: formatCoord(node.visibility, node.visibilityStyle);
	const evoToken = node.evolution === original.evolution && node.evolutionStyle === original.evolutionStyle
		? original.evolutionToken
		: formatCoord(node.evolution, node.evolutionStyle);
	if (node.kind === "anchor") {
		return original.indent + "anchor " + nameToken + original.gap + "[" + visToken + ", " + evoToken + "]" + original.suffix;
	}
	const sameTail = node.strategy === original.strategy && node.inertia === original.inertia;
	const label = original.labelRaw ? " " + original.labelRaw : "";
	const tail = sameTail ? original.tail : label + (node.strategy ? " (" + node.strategy + ")" : "") + (node.inertia ? " (inertia)" : "");
	return original.indent + node.kind + " " + nameToken + original.gap + "[" + visToken + ", " + evoToken + "]" + tail + original.suffix;
}

function linkLine(link: WardleyDraftLink, original: WardleyLink | undefined, indent: string): string {
	const fromToken = original && link.from === original.from ? original.fromToken : quoteName(link.from);
	const toToken = original && link.to === original.to ? original.toToken : quoteName(link.to);
	let syntax = "";
	if (link.flow === "none") syntax = link.dashed ? "-.->" : "->";
	else {
		const port = link.flow === "both" ? "+<>" : link.flow === "backward" ? "+<" : "+>";
		syntax = port + (link.dashed ? " -.->" : "");
	}
	let label = "";
	if (link.label) {
		if (original?.labelStyle === "arrow" && !link.dashed && !link.label.includes("'")) {
			const arrow = "+'" + link.label + "'" + (link.flow === "both" ? "<>" : link.flow === "backward" ? "<" : ">");
			syntax = arrow;
		} else {
			label = "; " + link.label;
		}
	}
	return indent + fromToken + " " + syntax + " " + toToken + label;
}

function evolveLine(evolve: WardleyDraftEvolve, original: WardleyEvolve | undefined, indent: string): string {
	const component = original && evolve.component === original.component ? original.componentToken : quoteName(evolve.component);
	const target = original && evolve.target === original.target && evolve.targetStyle === original.targetStyle
		? original.targetToken
		: formatCoord(evolve.target, evolve.targetStyle);
	return indent + "evolve " + component + " " + target;
}

function noteLine(note: WardleyDraftNote, original: WardleyNote | undefined, indent: string): string {
	const text = original && note.text === original.text ? original.textToken : quoteString(note.text);
	const vis = original && note.visibility === original.visibility && note.visibilityStyle === original.visibilityStyle
		? original.visibilityToken
		: formatCoord(note.visibility, note.visibilityStyle);
	const evo = original && note.evolution === original.evolution && note.evolutionStyle === original.evolutionStyle
		? original.evolutionToken
		: formatCoord(note.evolution, note.evolutionStyle);
	return indent + "note " + text + " [" + vis + ", " + evo + "]";
}

function stageText(stage: WardleyDraftStage): string {
	let text = quoteName(stage.name);
	if (stage.secondName) text += " / " + quoteName(stage.secondName);
	if (stage.boundary !== undefined) text += "@" + formatBoundary(stage.boundary);
	return text;
}

function headerValue(slot: HeaderSlot, doc: WardleyDoc, draft: WardleyDraft): string | null {
	if (slot.kind === "title") return draft.title || null;
	if (slot.kind === "accTitle") return draft.accTitle || null;
	if (slot.kind === "accDescrLine" || slot.kind === "accDescrBlock") return draft.accDescr || null;
	return null;
}

function accDescrLines(indent: string, value: string): string[] {
	const out = [indent + "accDescr {"];
	for (const line of value.split(/\r?\n/)) out.push(indent + "  " + line.replace(/^\s+/, ""));
	out.push(indent + "}");
	return out;
}

export function serializeWardley(doc: WardleyDoc, draft: WardleyDraft): string {
	const layout = layouts.get(doc);
	if (!layout) return doc.source;
	if (wardleyDraftEqual(draft, wardleyDraft(doc))) return doc.source;
	const issues = validateWardleyDraft(draft);
	if (issues.length > 0) throw new Error(issues[0].message);

	const originalNodes = new Map(doc.nodes.map((node) => [node.id, node]));
	const draftNodes = new Map(draft.nodes.map((node) => [node.id, node]));
	const originalLinks = new Map(doc.links.map((link) => [link.id, link]));
	const originalEvolves = new Map(doc.evolves.map((evolve) => [evolve.id, evolve]));
	const originalNotes = new Map(doc.notes.map((note) => [note.id, note]));
	const rename = new Map<string, string>();
	for (const node of doc.nodes) {
		const next = draftNodes.get(node.id);
		if (next && next.name !== node.name) {
			if (next.name.trim() === "") throw new Error(t("节点名不能为空。"));
			rename.set(node.name, next.name);
		}
	}
	const finalNames = new Set(draft.nodes.map((node) => node.name));

	const replacements = new Map<number, string[]>();
	const deleted = new Set<number>();
	const insertBefore = new Map<number, string[]>();
	const append: string[] = [];
	const headerIndent = (layout.header[0]?.raw.match(/^\s*/)?.[0] ?? "");
	const nodeIndent = doc.nodes[0]?.indent ?? "    ";

	const headerAdd: string[] = [];
	if (doc.title !== draft.title) {
		const slot = layout.header.find((item) => item.kind === "title");
		if (slot) {
			if (draft.title) replacements.set(slot.bodyIndex, [slot.indent + "title " + draft.title + slot.suffix]);
			else deleted.add(slot.bodyIndex);
		} else if (draft.title) headerAdd.push(headerIndent + "title " + draft.title);
	}
	if (doc.accTitle !== draft.accTitle) {
		const slot = layout.header.find((item) => item.kind === "accTitle");
		if (slot) {
			if (draft.accTitle) replacements.set(slot.bodyIndex, [slot.indent + "accTitle: " + draft.accTitle + slot.suffix]);
			else deleted.add(slot.bodyIndex);
		} else if (draft.accTitle) headerAdd.push(headerIndent + "accTitle: " + draft.accTitle);
	}
	if (doc.accDescr !== draft.accDescr) {
		const slot = layout.header.find((item) => item.kind === "accDescrLine" || item.kind === "accDescrBlock");
		if (slot) {
			if (!draft.accDescr) {
				deleted.add(slot.bodyIndex);
				if (slot.endIndex !== undefined) for (let i = slot.bodyIndex + 1; i <= slot.endIndex; i += 1) deleted.add(i);
			} else if (draft.accDescr.includes("\n") || slot.kind === "accDescrBlock") {
				replacements.set(slot.bodyIndex, accDescrLines(slot.indent, draft.accDescr));
				if (slot.endIndex !== undefined) for (let i = slot.bodyIndex + 1; i <= slot.endIndex; i += 1) deleted.add(i);
			} else replacements.set(slot.bodyIndex, [slot.indent + "accDescr: " + draft.accDescr + slot.suffix]);
		} else if (draft.accDescr) {
			headerAdd.push(...(draft.accDescr.includes("\n") ? accDescrLines(headerIndent, draft.accDescr) : [headerIndent + "accDescr: " + draft.accDescr]));
		}
	}

	const stageSlot = layout.header.find((item) => item.kind === "evolution");
	if (doc.stages.length !== draft.stages.length || doc.stages.some((stage, index) => !sameStage(stage, draft.stages[index]))) {
		if (draft.stages.length === 0) {
			if (stageSlot) deleted.add(stageSlot.bodyIndex);
		} else {
			const line = (stageSlot?.indent ?? headerIndent) + "evolution " + draft.stages.map(stageText).join(" -> ") + (stageSlot?.suffix ?? "");
			if (stageSlot) replacements.set(stageSlot.bodyIndex, [line]);
			else headerAdd.push(line);
		}
	}
	if (headerAdd.length > 0) insertBefore.set(layout.headerEnd, headerAdd);

	for (const node of doc.nodes) {
		const next = draftNodes.get(node.id);
		if (!next) {
			for (let i = node.attachedStart; i <= node.bodyIndex; i += 1) deleted.add(i);
			continue;
		}
		if (
			node.name !== next.name || node.kind !== next.kind || node.visibility !== next.visibility
			|| node.evolution !== next.evolution || node.visibilityStyle !== next.visibilityStyle
			|| node.evolutionStyle !== next.evolutionStyle || node.strategy !== next.strategy || node.inertia !== next.inertia
		) {
			replacements.set(node.bodyIndex, [nodeLine(next, node, nodeIndent)]);
		}
	}
	for (const node of draft.nodes) if (!originalNodes.has(node.id)) append.push(nodeLine(node, undefined, nodeIndent));

	for (const link of doc.links) {
		const next = draft.links.find((item) => item.id === link.id);
		if (!next) {
			for (let i = link.attachedStart; i <= link.bodyIndex; i += 1) deleted.add(i);
			continue;
		}
		const from = rename.get(link.from) ?? link.from;
		const to = rename.get(link.to) ?? link.to;
		const changed = from !== link.from || to !== link.to || next.dashed !== link.dashed
			|| next.flow !== link.flow || next.label !== (link.label ?? "");
		if (!changed) continue;
		const onlyRename = from !== link.from || to !== link.to;
		const fieldsSame = next.dashed === link.dashed && next.flow === link.flow && next.label === (link.label ?? "");
		if (onlyRename && fieldsSame) {
			replacements.set(link.bodyIndex, [replaceSpans(link.raw, [
				{ span: link.fromSpan, text: quoteName(from) },
				{ span: link.toSpan, text: quoteName(to) },
			])]);
		} else {
			replacements.set(link.bodyIndex, [linkLine({ ...next, from, to }, link, link.indent) + link.suffix]);
		}
	}
	for (const link of draft.links) {
		if (!originalLinks.has(link.id)) append.push(linkLine(link, undefined, "    "));
	}

	for (const evolve of doc.evolves) {
		const next = draft.evolves.find((item) => item.id === evolve.id);
		if (!next) {
			for (let i = evolve.attachedStart; i <= evolve.bodyIndex; i += 1) deleted.add(i);
			continue;
		}
		const component = rename.get(evolve.component) ?? evolve.component;
		const changed = component !== evolve.component || next.target !== evolve.target || next.targetStyle !== evolve.targetStyle;
		if (!changed) continue;
		if (component !== evolve.component && next.target === evolve.target && next.targetStyle === evolve.targetStyle) {
			replacements.set(evolve.bodyIndex, [replaceSpans(evolve.raw, [{ span: evolve.componentSpan, text: quoteName(component) }])]);
		} else {
			replacements.set(evolve.bodyIndex, [evolveLine({ ...next, component }, evolve, evolve.indent) + evolve.suffix]);
		}
	}
	for (const evolve of draft.evolves) {
		if (!originalEvolves.has(evolve.id)) append.push(evolveLine(evolve, undefined, "    "));
	}

	for (const note of doc.notes) {
		const next = draft.notes.find((item) => item.id === note.id);
		if (!next) {
			for (let i = note.attachedStart; i <= note.bodyIndex; i += 1) deleted.add(i);
			continue;
		}
		const changed = next.text !== note.text || next.visibility !== note.visibility
			|| next.evolution !== note.evolution || next.visibilityStyle !== note.visibilityStyle
			|| next.evolutionStyle !== note.evolutionStyle;
		if (changed) replacements.set(note.bodyIndex, [noteLine(next, note, note.indent) + note.suffix]);
	}
	for (const note of draft.notes) {
		if (!originalNotes.has(note.id)) append.push(noteLine(note, undefined, "    "));
	}

	if (rename.size > 0) {
		for (const node of draft.nodes) {
			if (!finalNames.has(node.name)) throw new Error(t("节点改名后名称无效。"));
		}
	}

	const out: string[] = [];
	for (let i = 0; i <= layout.body.length; i += 1) {
		const before = insertBefore.get(i);
		if (before) out.push(...before);
		if (i < layout.body.length && !deleted.has(i)) {
			const replacement = replacements.get(i);
			if (replacement) out.push(...replacement);
			else out.push(layout.body[i]);
		}
	}
	out.push(...append);
	const joined = [...doc.leading, doc.keywordRaw, ...out].join(doc.eol);
	return joined + (doc.finalNewline && !joined.endsWith(doc.eol) ? doc.eol : "");
}

export function wardleyLineCount(doc: WardleyDoc): number {
	const layout = layouts.get(doc);
	return layout ? layout.body.length + 1 : 1;
}

export function wardleyErrorLine(error: unknown): number | undefined {
	return error instanceof WardleyUnsupportedError ? error.line : undefined;
}

export function wardleyErrorMessage(error: unknown): string {
	return messageOf(error);
}
