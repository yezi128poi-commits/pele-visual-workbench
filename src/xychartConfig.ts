/**
 * XY 图的配色与显示设置：只改块内 frontmatter 的
 * config.themeVariables.xyChart.plotColorPalette 与 config.xyChart.showTitle/showLegend/showDataLabel。
 *
 * 只处理块状 YAML；遇到内联 config 时整块配置不动，并给表单一个可读提示。
 * 不改图表正文（系列/轴），也不改同一 config 下的 width/height 或其它键。
 */
import { t } from "./i18n";
import { CHART_PALETTE_PRESETS } from "./palettePresets";
import {
	blank,
	blockEnd,
	contentEnd,
	directChildIndent,
	findChildKey,
	findTopKey,
	frontmatterRange,
	hasContent,
	indentation,
	restOf,
	supportedRest,
	whitespace,
	type FrontmatterRange,
} from "./yamlBlock";

export const XYCHART_PALETTE_THEME = "theme";
export const XYCHART_PALETTE_CUSTOM = "custom";
export const XYCHART_PALETTE_PRESETS = CHART_PALETTE_PRESETS;

export function inlineXychartConfigIssue(): string {
	return t("已有 config 使用内联写法，配色与显示设置暂不能在表单中修改；保存会原样保留。请用源码编辑。");
}

export type XychartDisplayMode = "default" | "on" | "off";

export interface XychartConfigDraft {
	palette: string;
	showTitle: XychartDisplayMode;
	showLegend: XychartDisplayMode;
	showDataLabel: XychartDisplayMode;
}

export interface XychartConfigRead extends XychartConfigDraft {
	blocked: boolean;
	issue: string | null;
}

export interface XychartConfigResult {
	leading: string[];
	changed: boolean;
	blocked: boolean;
}

interface MapBlock {
	index: number;
	indent: number;
	end: number;
}

type MapLookup = { kind: "absent" } | { kind: "inline" } | { kind: "block"; block: MapBlock };

const DISPLAY_KEYS = ["showTitle", "showLegend", "showDataLabel"] as const;
const PALETTE_PATH = ["config", "themeVariables", "xyChart"] as const;
const DISPLAY_PATH = ["config", "xyChart"] as const;

function blockAt(lines: readonly string[], index: number, to: number): MapBlock {
	const indent = indentation(lines[index]);
	return { index, indent, end: blockEnd(lines, index, to, indent) };
}

/** 找到一条键路径，并区分“不存在 / 内联写不进去 / 块状可用”。 */
function mapAt(lines: readonly string[], path: readonly string[]): MapLookup {
	const fm = frontmatterRange(lines);
	if (!fm) return { kind: "absent" };
	let parent: MapBlock | null = null;
	for (const key of path) {
		const from = parent ? parent.index + 1 : fm.start + 1;
		const to = parent ? parent.end : fm.end;
		const parentIndent = parent ? parent.indent : 0;
		const index = parent
			? findChildKey(lines, from, to, parentIndent, key)
			: findTopKey(lines, from, to, key);
		if (index < 0) return { kind: "absent" };
		const rest = restOf(lines[index], key);
		if (!supportedRest(rest)) return { kind: "inline" };
		parent = blockAt(lines, index, fm.end);
	}
	return parent ? { kind: "block", block: parent } : { kind: "absent" };
}

/** 把值拆成“可重写的值”和原样的行尾注释（# 前空格也保留）。 */
function splitComment(text: string): { value: string; suffix: string } {
	let quote: '"' | "'" | null = null;
	let escaped = false;
	for (let i = 0; i < text.length; i += 1) {
		const ch = text[i];
		if (quote === '"') {
			if (escaped) escaped = false;
			else if (ch === "\\") escaped = true;
			else if (ch === '"') quote = null;
			continue;
		}
		if (quote === "'") {
			if (ch === "'") {
				if (text[i + 1] === "'") i += 1;
				else quote = null;
			}
			continue;
		}
		if (ch === '"' || ch === "'") {
			quote = ch;
			continue;
		}
		if (ch === "#" && (i === 0 || /\s/.test(text[i - 1]))) {
			const before = text.slice(0, i);
			const value = before.replace(/\s+$/, "");
			return { value, suffix: before.slice(value.length) + text.slice(i) };
		}
	}
	return { value: text.replace(/\s+$/, ""), suffix: "" };
}

function paletteColors(text: string): string[] {
	let value = text.trim();
	const quoted =
		(value.startsWith('"') && value.endsWith('"')) ||
		(value.startsWith("'") && value.endsWith("'"));
	if (quoted) value = value.slice(1, -1);
	else value = value.replace(/\s+#.*$/, "").trim();
	if (!value) return [];
	return value
		.split(",")
		.map((part) => part.trim().replace(/^["']|["']$/g, ""))
		.filter((part) => part.length > 0);
}

function paletteId(colors: readonly string[]): string {
	if (colors.length === 0) return XYCHART_PALETTE_THEME;
	for (const preset of XYCHART_PALETTE_PRESETS) {
		if (
			colors.length === preset.colors.length &&
			preset.colors.every((color, index) => colors[index].toLowerCase() === color.toLowerCase())
		) {
			return preset.id;
		}
	}
	return XYCHART_PALETTE_CUSTOM;
}

function readMode(lines: readonly string[], map: MapLookup, key: string): XychartDisplayMode {
	if (map.kind !== "block") return "default";
	const index = findChildKey(lines, map.block.index + 1, map.block.end, map.block.indent, key);
	if (index < 0) return "default";
	const rest = splitComment(restOf(lines[index], key)).value.trim().toLowerCase();
	if (rest === "true" || rest === "yes" || rest === "on") return "on";
	if (rest === "false" || rest === "no" || rest === "off") return "off";
	return "default";
}

export function readXychartConfig(lines: readonly string[]): XychartConfigRead {
	const paletteMap = mapAt(lines, PALETTE_PATH);
	const displayMap = mapAt(lines, DISPLAY_PATH);
	let blocked = paletteMap.kind === "inline" || displayMap.kind === "inline";
	let palette = XYCHART_PALETTE_THEME;
	let showTitle: XychartDisplayMode = "default";
	let showLegend: XychartDisplayMode = "default";
	let showDataLabel: XychartDisplayMode = "default";

	if (paletteMap.kind === "block") {
		const key = "plotColorPalette";
		const index = findChildKey(lines, paletteMap.block.index + 1, paletteMap.block.end, paletteMap.block.indent, key);
		if (index >= 0) {
			const rest = splitComment(restOf(lines[index], key)).value;
			if (rest.startsWith("[") || rest.startsWith("{")) blocked = true;
			else palette = paletteId(paletteColors(rest));
		}
	}
	if (!blocked) {
		showTitle = readMode(lines, displayMap, "showTitle");
		showLegend = readMode(lines, displayMap, "showLegend");
		showDataLabel = readMode(lines, displayMap, "showDataLabel");
	}
	if (blocked) palette = XYCHART_PALETTE_CUSTOM;
	return {
		palette,
		showTitle,
		showLegend,
		showDataLabel,
		blocked,
		issue: blocked ? inlineXychartConfigIssue() : null,
	};
}

function firstChildWhitespace(lines: readonly string[], block: MapBlock): string {
	const childIndent = directChildIndent(lines, block.index + 1, block.end, block.indent);
	if (childIndent >= 0) {
		for (let i = block.index + 1; i < block.end; i += 1) {
			if (indentation(lines[i]) === childIndent) return whitespace(lines[i]);
		}
	}
	return whitespace(lines[block.index]) + "  ";
}

/** 确保一条键路径存在且是块状；需要时自动补 frontmatter 与父级 map。 */
function ensureMapPath(lines: string[], path: readonly string[]): MapBlock | null {
	if (!frontmatterRange(lines)) lines.unshift("---", "---");
	let fm = frontmatterRange(lines);
	if (!fm) return null;
	let parent: MapBlock | null = null;
	for (const key of path) {
		const from = parent ? parent.index + 1 : fm.start + 1;
		const to = parent ? parent.end : fm.end;
		const parentIndent = parent ? parent.indent : 0;
		const index = parent
			? findChildKey(lines, from, to, parentIndent, key)
			: findTopKey(lines, from, to, key);
		if (index < 0) {
			const indent = parent ? firstChildWhitespace(lines, parent) : "";
			const at = contentEnd(lines, from, to);
			lines.splice(at, 0, indent + key + ":");
			fm = frontmatterRange(lines) ?? fm;
			parent = blockAt(lines, at, fm.end);
			continue;
		}
		const rest = restOf(lines[index], key);
		if (!supportedRest(rest)) return null;
		if (rest === "{}") lines[index] = whitespace(lines[index]) + key + ":";
		fm = frontmatterRange(lines) ?? fm;
		parent = blockAt(lines, index, fm.end);
	}
	return parent;
}

function setChild(lines: string[], parent: MapBlock, key: string, value: string): boolean {
	const index = findChildKey(lines, parent.index + 1, parent.end, parent.indent, key);
	const indent = firstChildWhitespace(lines, parent);
	if (index >= 0) {
		const suffix = splitComment(restOf(lines[index], key)).suffix;
		lines[index] = whitespace(lines[index]) + key + ": " + value + suffix;
		return true;
	}
	const at = contentEnd(lines, parent.index + 1, parent.end);
	lines.splice(at, 0, indent + key + ": " + value);
	return true;
}

function pruneMaps(lines: string[], path: readonly string[]): void {
	for (let depth = path.length; depth >= 1; depth -= 1) {
		const sub = path.slice(0, depth);
		const lookup = mapAt(lines, sub);
		if (lookup.kind !== "block") break;
		const block = lookup.block;
		const rest = restOf(lines[block.index], sub[depth - 1]);
		if (!(rest === "" || rest === "{}")) break;
		if (hasContent(lines, block.index + 1, block.end)) break;
		lines.splice(block.index, 1);
	}
	const fm = frontmatterRange(lines);
	if (fm && !hasContent(lines, fm.start + 1, fm.end)) lines.splice(fm.start, fm.end - fm.start + 1);
}

function removeChild(lines: string[], path: readonly string[], key: string): boolean {
	const lookup = mapAt(lines, path);
	if (lookup.kind !== "block") return false;
	const index = findChildKey(lines, lookup.block.index + 1, lookup.block.end, lookup.block.indent, key);
	if (index < 0) return false;
	lines.splice(index, 1);
	pruneMaps(lines, path);
	return true;
}

function presetById(id: string): readonly string[] | null {
	return XYCHART_PALETTE_PRESETS.find((preset) => preset.id === id)?.colors ?? null;
}

function setPalette(lines: string[], palette: string): boolean {
	const parent = ensureMapPath(lines, PALETTE_PATH);
	if (!parent) return false;
	const colors = presetById(palette);
	if (!colors) return false;
	return setChild(lines, parent, "plotColorPalette", '"' + colors.join(", ") + '"');
}

function setMode(lines: string[], map: readonly string[], key: string, mode: XychartDisplayMode): boolean {
	if (mode === "default") return removeChild(lines, map, key);
	const parent = ensureMapPath(lines, map);
	if (!parent) return false;
	return setChild(lines, parent, key, mode === "on" ? "true" : "false");
}

export function applyXychartConfig(leading: readonly string[], draft: XychartConfigDraft): XychartConfigResult {
	const current = readXychartConfig(leading);
	if (current.blocked) return { leading: [...leading], changed: false, blocked: true };
	const out = [...leading];
	if (draft.palette === XYCHART_PALETTE_THEME && current.palette !== XYCHART_PALETTE_THEME) {
		removeChild(out, PALETTE_PATH, "plotColorPalette");
	} else if (
		draft.palette !== XYCHART_PALETTE_THEME &&
		draft.palette !== XYCHART_PALETTE_CUSTOM &&
		draft.palette !== current.palette
	) {
		setPalette(out, draft.palette);
	}
	for (const key of DISPLAY_KEYS) {
		if (draft[key] !== current[key]) setMode(out, DISPLAY_PATH, key, draft[key]);
	}
	const changed = out.length !== leading.length || out.some((line, index) => line !== leading[index]);
	return { leading: out, changed, blocked: false };
}

export function xychartConfigIssue(leading: readonly string[]): string | null {
	return readXychartConfig(leading).issue;
}
