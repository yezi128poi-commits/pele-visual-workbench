import type { Span, WardleyCoordStyle } from "./types";

/** 找引号外的 %% 注释；返回代码、注释后缀（含前面的空白）。 */
export function splitComment(raw: string): { code: string; suffix: string } {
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

interface NameToken {
	value: string;
	raw: string;
	start: number;
	end: number;
	quoted: boolean;
}

export const BARE_NAME = /^[A-Za-z_0-9][A-Za-z0-9_()&-]*(?:[ \t]+[A-Za-z_0-9(][A-Za-z0-9_()&-]*)*/;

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

export function readName(text: string, from: number, limit = text.length): NameToken | null {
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

export function skipSpace(text: string, from: number): number {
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

export function readPair(text: string, from: number): PairToken | null {
	const at = skipSpace(text, from);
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

export function coordStyle(token: string): WardleyCoordStyle {
	return Number(token) <= 1 ? "fraction" : "percent";
}

/** 源码坐标是 0–1 比例或 0–100 百分数；草稿统一存 0–100 的内部值。 */
export function coordValue(token: string): number {
	const value = Number(token);
	return value <= 1 ? value * 100 : value;
}
