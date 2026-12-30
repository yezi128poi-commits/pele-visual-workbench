import { t } from "../i18n";
import { BARE_NAME } from "./tokens";
import type { Span, WardleyCoordStyle } from "./types";

export function checkCoord(value: number, what: string): number {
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

export function formatCoord(value: number, style: WardleyCoordStyle): string {
	const rounded = Math.round(value * 100) / 100;
	if (style === "fraction") return formatFixed(rounded / 100, 4);
	if (rounded <= 1) return formatFixed(rounded / 100, 4);
	return formatFixed(rounded, 2);
}

export function formatBoundary(value: number): string {
	return formatFixed(Math.round(value * 10000) / 10000, 4);
}

function needsQuote(name: string): boolean {
	if (!BARE_NAME.test(name) || BARE_NAME.exec(name)?.[0] !== name) return true;
	return /^(?:title|accTitle|accDescr|size|evolution|anchor|component|label|inertia|evolve|pipeline|note|annotations?|accelerator|deaccelerator)\b/i.test(name);
}

export function quoteName(name: string): string {
	return needsQuote(name) ? JSON.stringify(name) : name;
}

export function quoteString(value: string): string {
	return JSON.stringify(value);
}

export function replaceSpans(raw: string, replacements: Array<{ span: Span; text: string }>): string {
	const sorted = [...replacements].sort((a, b) => b.span.start - a.span.start);
	let out = raw;
	for (const item of sorted) out = out.slice(0, item.span.start) + item.text + out.slice(item.span.end);
	return out;
}
