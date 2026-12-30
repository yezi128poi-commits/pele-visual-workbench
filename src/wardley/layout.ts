import { t } from "../i18n";
import { WardleyUnsupportedError } from "./errors";
import type { WardleyDoc } from "./types";

interface HeaderSlot {
	kind: "title" | "accTitle" | "accDescrLine" | "accDescrBlock" | "size" | "evolution";
	bodyIndex: number;
	line: number;
	raw: string;
	indent: string;
	suffix: string;
	endIndex?: number;
}

export interface Layout {
	eol: string;
	finalNewline: boolean;
	leading: string[];
	keywordRaw: string;
	body: string[];
	header: HeaderSlot[];
	headerEnd: number;
}

export const layouts = new WeakMap<WardleyDoc, Layout>();

export function splitLines(source: string): { eol: string; lines: string[]; finalNewline: boolean } {
	const eol = source.includes("\r\n") ? "\r\n" : "\n";
	const lines = source.split(/\r?\n/);
	const finalNewline = lines.length > 0 && lines[lines.length - 1] === "";
	if (finalNewline) lines.pop();
	return { eol, lines, finalNewline };
}

export function leadingEnd(lines: string[]): number {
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

export function lineOf(layout: Layout, bodyIndex: number): number {
	return layout.leading.length + bodyIndex + 2;
}

export function fail(layout: Layout, bodyIndex: number, detail: string): never {
	const text = layout.body[bodyIndex]?.trim() ?? "";
	throw new WardleyUnsupportedError(
		t("这个 Wardley 图暂不支持结构化编辑：{0}，请直接编辑源码。", detail),
		lineOf(layout, bodyIndex),
		text,
	);
}

export function indentOf(raw: string): string {
	return raw.match(/^\s*/)?.[0] ?? "";
}

export function attachedStart(layout: Layout, bodyIndex: number): number {
	let at = bodyIndex;
	while (at > 0 && layout.body[at - 1].trim().startsWith("%%")) at -= 1;
	return at;
}

export function wardleyLineCount(doc: WardleyDoc): number {
	const layout = layouts.get(doc);
	return layout ? layout.body.length + 1 : 1;
}
