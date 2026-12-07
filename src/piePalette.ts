/**
 * 饼图配色方案：只改块内 frontmatter 的 config.themeVariables.pie1–pie8。
 *
 * Pele 按扇区顺序取这 8 个色槽，第 9 个扇区回到 pie1，所以这里叫“方案”而不是逐扇区颜色。
 * 其余 frontmatter（Obsidian 属性、config 的其他键、注释、空行）保持原样；没有 frontmatter
 * 时才新建一段最小配置。只处理块状 YAML；config 写成非空单行 flow map 时不改，避免误伤。
 */

import {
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
import { CHART_PALETTE_PRESETS, type ChartPalettePreset } from "./palettePresets";

export const PIE_PALETTE_SLOTS = 8;
export const PIE_PALETTE_THEME = "theme";
export const PIE_PALETTE_CUSTOM = "custom";

export type PiePalettePreset = ChartPalettePreset;

/** 固定色值，不随皮肤/主题变化；Pele 会为标签自动选 on-light / on-dark 文字色。 */
export const PIE_PALETTE_PRESETS = CHART_PALETTE_PRESETS;

const PIE_ENTRY_RE = /^\s*pie([1-8])\s*:\s*(.*)$/;

function themeBlock(lines: string[]): { fm: FrontmatterRange; config: number; theme: number; end: number } | null {
	const fm = frontmatterRange(lines);
	if (!fm) return null;
	const config = findTopKey(lines, fm.start + 1, fm.end, "config");
	if (config < 0) return null;
	const end = blockEnd(lines, config, fm.end, indentation(lines[config]));
	const theme = findChildKey(lines, config + 1, end, indentation(lines[config]), "themeVariables");
	if (theme < 0) return null;
	return { fm, config, theme, end: blockEnd(lines, theme, fm.end, indentation(lines[theme])) };
}

function hasUnsupportedConfigInline(lines: readonly string[]): boolean {
	const fm = frontmatterRange(lines);
	if (!fm) return false;
	const config = findTopKey(lines, fm.start + 1, fm.end, "config");
	if (config < 0) return false;
	return !supportedRest(restOf(lines[config], "config"));
}

/** Whether the block-shaped config can safely accept direct pie colour slots. */
export function canEditPiePalette(leading: readonly string[]): boolean {
	if (hasUnsupportedConfigInline(leading)) return false;
	const lines = [...leading];
	const fm = frontmatterRange(lines);
	if (!fm) return true;
	const config = findTopKey(lines, fm.start + 1, fm.end, "config");
	if (config < 0) return true;
	const configEnd = blockEnd(lines, config, fm.end, indentation(lines[config]));
	const theme = findChildKey(lines, config + 1, configEnd, indentation(lines[config]), "themeVariables");
	if (theme < 0) {
		const nestedTheme = lines.findIndex((line, index) => index > config && index < configEnd && /^\s*themeVariables\s*:/.test(line));
		if (nestedTheme >= 0) return false;
		return true;
	}
	const block = themeBlock(lines);
	return !block || supportedRest(restOf(leading[block.theme], "themeVariables"));
}

/** 当前 8 个色槽；未设置的槽为 undefined。只读 themeVariables 的直接子项。 */
export function piePaletteColors(leading: readonly string[]): (string | undefined)[] {
	const slots: (string | undefined)[] = Array.from({ length: PIE_PALETTE_SLOTS }, () => undefined);
	const block = themeBlock(leading.slice());
	if (!block) return slots;
	if (!supportedRest(restOf(leading[block.theme], "themeVariables"))) return slots;
	const childIndent = directChildIndent(leading, block.theme + 1, block.end, indentation(leading[block.theme]));
	if (childIndent < 0) return slots;
	for (let i = block.theme + 1; i < block.end; i += 1) {
		if (indentation(leading[i]) !== childIndent) continue;
		const match = leading[i].match(PIE_ENTRY_RE);
		if (!match) continue;
		const value = match[2].replace(/\s+#.*$/, "").trim().replace(/^["']|["']$/g, "");
		if (value) slots[Number(match[1]) - 1] = value;
	}
	return slots;
}

/** theme / 某个预设 id / custom。只配置了一部分时算 custom，不猜方案。 */
export function piePaletteId(leading: readonly string[]): string {
	if (hasUnsupportedConfigInline(leading)) return PIE_PALETTE_CUSTOM;
	const block = themeBlock(leading.slice());
	if (block && !supportedRest(restOf(leading[block.theme], "themeVariables"))) return PIE_PALETTE_CUSTOM;
	const colors = piePaletteColors(leading);
	if (colors.every((color) => color === undefined)) return PIE_PALETTE_THEME;
	for (const preset of PIE_PALETTE_PRESETS) {
		if (colors.every((color, index) => (color ?? "").toLowerCase() === preset.colors[index].toLowerCase())) return preset.id;
	}
	return PIE_PALETTE_CUSTOM;
}

function removePalette(lines: string[]): string[] {
	const out = [...lines];
	const block = themeBlock(out);
	if (!block) return out;
	// 内联 map / 标量超出支持范围：不回显成主题，也不清理整行。
	if (!supportedRest(restOf(out[block.theme], "themeVariables"))) return out;

	const childIndent = directChildIndent(out, block.theme + 1, block.end, indentation(out[block.theme]));
	if (childIndent >= 0) {
		for (let i = block.end - 1; i > block.theme; i -= 1) {
			if (indentation(out[i]) === childIndent && PIE_ENTRY_RE.test(out[i])) out.splice(i, 1);
		}
	}

	// 只删除由本次操作变空的块；注释或其他配置保留。
	const afterThemeEnd = blockEnd(out, block.theme, frontmatterRange(out)?.end ?? out.length, indentation(out[block.theme]));
	const themeRest = restOf(out[block.theme], "themeVariables");
	if (themeRest === "" && !hasContent(out, block.theme + 1, afterThemeEnd)) out.splice(block.theme, 1);

	const fm = frontmatterRange(out);
	if (!fm) return out;
	const config = findTopKey(out, fm.start + 1, fm.end, "config");
	if (config >= 0) {
		const configEnd = blockEnd(out, config, fm.end, indentation(out[config]));
		if (restOf(out[config], "config") === "" && !hasContent(out, config + 1, configEnd)) out.splice(config, 1);
	}

	const after = frontmatterRange(out);
	if (after && !hasContent(out, after.start + 1, after.end)) out.splice(after.start, after.end - after.start + 1);
	return out;
}

export interface PiePaletteChoice {
	leading: string[];
	/** 草稿是否真的变化；内联配置/无操作时为 false。 */
	changed: boolean;
	/** 按实际草稿回显的选中值。 */
	active: string;
}

/** 把一次下拉选择落到草稿；只有真正改了 frontmatter 才算 changed。 */
export function choosePiePalette(leading: readonly string[], requested: string): PiePaletteChoice {
	const current = [...leading];
	if (requested === PIE_PALETTE_CUSTOM) {
		return { leading: current, changed: false, active: piePaletteId(current) };
	}
	const next = applyPiePalette(current, requested);
	const changed = next.length !== current.length || next.some((line, index) => line !== current[index]);
	return { leading: next, changed, active: piePaletteId(next) };
}

/** Update one slot in place, or append it under the existing themeVariables block. */
export function setPiePaletteColor(leading: readonly string[], slot: number, color: string): string[] {
	if (!Number.isInteger(slot) || slot < 1 || slot > PIE_PALETTE_SLOTS || !/^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(color)) {
		return [...leading];
	}
	if (!canEditPiePalette(leading)) return [...leading];
	let out = [...leading];
	if (!frontmatterRange(out)) out = ["---", "---", ...out];
	let fm = frontmatterRange(out);
	if (!fm) return [...leading];
	let config = findTopKey(out, fm.start + 1, fm.end, "config");
	if (config < 0) {
		config = contentEnd(out, fm.start + 1, fm.end);
		out.splice(config, 0, "config:");
	} else if (restOf(out[config], "config") === "{}") {
		out[config] = whitespace(out[config]) + "config:";
	}
	fm = frontmatterRange(out);
	if (!fm) return [...leading];
	let configEnd = blockEnd(out, config, fm.end, indentation(out[config]));
	let theme = findChildKey(out, config + 1, configEnd, indentation(out[config]), "themeVariables");
	if (theme < 0) {
		theme = contentEnd(out, config + 1, configEnd);
		out.splice(theme, 0, whitespace(out[config]) + "  themeVariables:");
	} else if (restOf(out[theme], "themeVariables") === "{}") {
		out[theme] = whitespace(out[theme]) + "themeVariables:";
	}
	fm = frontmatterRange(out);
	if (!fm) return [...leading];
	configEnd = blockEnd(out, config, fm.end, indentation(out[config]));
	const themeEnd = blockEnd(out, theme, fm.end, indentation(out[theme]));
	const childIndent = directChildIndent(out, theme + 1, themeEnd, indentation(out[theme]));
	const entryIndent = childIndent >= 0 ? whitespace(out.slice(theme + 1, themeEnd).find((line) => indentation(line) === childIndent) ?? "") : whitespace(out[theme]) + "  ";
	const key = "pie" + slot;
	const entry = new RegExp("^(\\s*" + key + "\\s*:\\s*)(.*?)(\\s+#.*)?$");
	for (let index = Math.min(themeEnd, configEnd) - 1; index > theme; index -= 1) {
		if (indentation(out[index]) !== childIndent || childIndent < 0) continue;
		const match = entry.exec(out[index]);
		if (!match) continue;
		const value = match[2].trimEnd();
		const valueSpacing = match[2].slice(value.length);
		const quote = value.startsWith("\"") && value.endsWith("\"")
			? '"'
			: value.startsWith("'") && value.endsWith("'")
				? "'"
				: "";
		out[index] = match[1] + quote + color + quote + valueSpacing + (match[3] ?? "");
		return out;
	}
	const end = blockEnd(out, theme, fm.end, indentation(out[theme]));
	const at = contentEnd(out, theme + 1, end);
	out.splice(at, 0, entryIndent + key + ': "' + color + '"');
	return out;
}

/** 写入一个方案的 8 个 pieN；theme 会删除 pie1–pie8。 */
export function applyPiePalette(leading: readonly string[], paletteId: string): string[] {
	if (paletteId === PIE_PALETTE_THEME) return removePalette([...leading]);
	const preset = PIE_PALETTE_PRESETS.find((item) => item.id === paletteId);
	if (!preset || preset.colors.length !== PIE_PALETTE_SLOTS) return [...leading];

	let out = [...leading];
	if (!frontmatterRange(out)) out = ["---", "---", ...out];
	let fm = frontmatterRange(out);
	if (!fm) return [...leading];

	let config = findTopKey(out, fm.start + 1, fm.end, "config");
	if (config < 0) {
		const at = contentEnd(out, fm.start + 1, fm.end);
		out.splice(at, 0, "config:");
		config = at;
	} else {
		const rest = restOf(out[config], "config");
		if (!supportedRest(rest)) return [...leading];
		if (rest === "{}") out[config] = whitespace(out[config]) + "config:";
	}

	fm = frontmatterRange(out);
	if (!fm) return [...leading];
	let configEnd = blockEnd(out, config, fm.end, indentation(out[config]));
	let theme = findChildKey(out, config + 1, configEnd, indentation(out[config]), "themeVariables");
	if (theme < 0) {
		const at = contentEnd(out, config + 1, configEnd);
		out.splice(at, 0, whitespace(out[config]) + "  themeVariables:");
		theme = at;
	} else {
		const rest = restOf(out[theme], "themeVariables");
		if (!supportedRest(rest)) return [...leading];
		if (rest === "{}") out[theme] = whitespace(out[theme]) + "themeVariables:";
	}

	fm = frontmatterRange(out);
	if (!fm) return [...leading];
	configEnd = blockEnd(out, config, fm.end, indentation(out[config]));
	theme = findChildKey(out, config + 1, configEnd, indentation(out[config]), "themeVariables");
	if (theme < 0) return [...leading];

	const themeEnd = blockEnd(out, theme, fm.end, indentation(out[theme]));
	const childIndent = directChildIndent(out, theme + 1, themeEnd, indentation(out[theme]));
	let entryIndent = whitespace(out[theme]) + "  ";
	if (childIndent >= 0) {
		for (let i = theme + 1; i < themeEnd; i += 1) {
			if (indentation(out[i]) === childIndent) {
				entryIndent = whitespace(out[i]);
				break;
			}
		}
	}
	for (let i = themeEnd - 1; i > theme; i -= 1) {
		if (indentation(out[i]) === childIndent && PIE_ENTRY_RE.test(out[i])) out.splice(i, 1);
	}
	const end = blockEnd(out, theme, out.length, indentation(out[theme]));
	const at = contentEnd(out, theme + 1, end);
	preset.colors.forEach((color, index) => {
		out.splice(at + index, 0, entryIndent + "pie" + (index + 1) + ': "' + color + '"');
	});
	return out;
}
