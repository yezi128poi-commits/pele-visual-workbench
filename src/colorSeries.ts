import { t } from "./i18n";
/**
 * 离散色序列：色带上的 N 个采样色，在 OKLCH 里沿短色相路线插值，再回到 sRGB。
 *
 * 支持两种预设：
 *  - 旧格式 first → last 的两色带；
 *  - 0% → 100% 的 16 色短路线（stops），采样时保留原始色标与首尾色。
 * 这是纯函数模块，不引第三方颜色库；渐变/混合模式不在范围内，输出统一为 #rrggbb。
 */

export interface ColorSeriesPreset {
	id: string;
	name: string;
	first: string;
	last: string;
	/** 2–16 个色标；省略时按 first→last 两色插值，兼容 0.20.x 的设置。 */
	stops?: string[];
}

export interface ColorPreset {
	id: string;
	name: string;
	color: string;
}

const ROUTE_VIOLET_SUNSET = [
	"#9383ca", "#a785c9", "#b988c6", "#c88bc2", "#d58fbe", "#e095b9", "#e99bb5", "#efa2b1",
	"#f4aaad", "#f8b2ab", "#f9bbaa", "#fac4ab", "#faceae", "#f9d7b2", "#f8e0b8", "#f6e9bf",
];
const ROUTE_BLUE_ORANGE = [
	"#3fb8f5", "#59b3fe", "#73aeff", "#8aa8ff", "#9ea1ff", "#b19aff", "#c292fc", "#d28cf1",
	"#e086e2", "#ed80d0", "#f77bbc", "#fe77a5", "#ff788f", "#ff7977", "#ff7a5a", "#ff7a2f",
];
const ROUTE_PINK_GLOW = [
	"#f7b5cd", "#f3b0cd", "#eeabce", "#e9a6ce", "#e4a2cf", "#de9dd0", "#d799d1", "#d195d2",
	"#ca91d4", "#c38dd5", "#bb8ad6", "#b386d7", "#aa83d7", "#a180d8", "#987dd8", "#8e7ad8",
];
const ROUTE_LIME_MORNING = [
	"#42bdb2", "#4fc1af", "#5cc5ac", "#68c9aa", "#74cda7", "#80d0a5", "#8cd4a4", "#98d7a2",
	"#a4daa2", "#b0dda2", "#bce0a2", "#c7e3a3", "#d3e5a5", "#dee8a8", "#e9ebab", "#f4edaf",
];

/** 四组 16 色短路线；顺序即 0% → 100%。 */
export const COLOR_ROUTE_PRESETS: ColorSeriesPreset[] = [
	{ id: "violet-sunset", get name() { return t("紫黄夕阳"); }, first: ROUTE_VIOLET_SUNSET[0], last: ROUTE_VIOLET_SUNSET[15], stops: [...ROUTE_VIOLET_SUNSET] },
	{ id: "blue-orange", get name() { return t("蓝橙时刻"); }, first: ROUTE_BLUE_ORANGE[0], last: ROUTE_BLUE_ORANGE[15], stops: [...ROUTE_BLUE_ORANGE] },
	{ id: "pink-glow", get name() { return t("粉紫微光"); }, first: ROUTE_PINK_GLOW[0], last: ROUTE_PINK_GLOW[15], stops: [...ROUTE_PINK_GLOW] },
	{ id: "lime-morning", get name() { return t("青柠清晨"); }, first: ROUTE_LIME_MORNING[0], last: ROUTE_LIME_MORNING[15], stops: [...ROUTE_LIME_MORNING] },
];

/** 内置预设只保留四组短路线；旧两色预设不再出现在列表，但仍按用户数据格式读取。 */
export const BUILTIN_SERIES_PRESETS: ColorSeriesPreset[] = [...COLOR_ROUTE_PRESETS];

const HEX_RE = /^#[0-9a-f]{6}$/i;

/** #rgb / #rrggbb → #rrggbb；其它值返回 null。 */
export function normalizeHex(value: string): string | null {
	const text = value.trim();
	if (HEX_RE.test(text)) return text.toLowerCase();
	const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(text);
	if (!short) return null;
	return ("#" + short[1] + short[1] + short[2] + short[2] + short[3] + short[3]).toLowerCase();
}

/** 只接受 2 个以上、全部可解析的 #rrggbb 色标；失败返回 null。 */
export function normalizeStops(value: unknown): string[] | null {
	if (!Array.isArray(value) || value.length < 2) return null;
	const stops: string[] = [];
	for (const item of value) {
		if (typeof item !== "string") return null;
		const color = normalizeHex(item);
		if (!color) return null;
		stops.push(color);
	}
	return stops;
}

function srgbToLinear(c: number): number {
	return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c: number): number {
	return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

function clamp01(v: number): number {
	return Math.max(0, Math.min(1, v));
}

function byteHex(v: number): string {
	return Math.round(clamp01(v) * 255)
		.toString(16)
		.padStart(2, "0");
}

export interface Oklch {
	l: number;
	c: number;
	h: number;
}

export function hexToOklch(hex: string): Oklch | null {
	const normalized = normalizeHex(hex);
	if (!normalized) return null;
	const r = srgbToLinear(parseInt(normalized.slice(1, 3), 16) / 255);
	const g = srgbToLinear(parseInt(normalized.slice(3, 5), 16) / 255);
	const b = srgbToLinear(parseInt(normalized.slice(5, 7), 16) / 255);

	const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
	const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
	const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;
	const l_ = Math.cbrt(l);
	const m_ = Math.cbrt(m);
	const s_ = Math.cbrt(s);

	const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
	const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
	const bb = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
	const c = Math.sqrt(a * a + bb * bb);
	let h = (Math.atan2(bb, a) * 180) / Math.PI;
	if (h < 0) h += 360;
	return { l: L, c, h };
}

function oklchToLinearRgb(value: Oklch): [number, number, number] {
	const h = (value.h * Math.PI) / 180;
	const a = value.c * Math.cos(h);
	const b = value.c * Math.sin(h);

	const l_ = value.l + 0.3963377774 * a + 0.2158037573 * b;
	const m_ = value.l - 0.1055613458 * a - 0.0638541728 * b;
	const s_ = value.l - 0.0894841775 * a - 1.291485548 * b;

	const l = l_ * l_ * l_;
	const m = m_ * m_ * m_;
	const s = s_ * s_ * s_;

	return [
		4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
		-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
		-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
	];
}

function inGamut(rgb: [number, number, number]): boolean {
	const epsilon = 0.0001;
	return rgb.every((v) => v >= -epsilon && v <= 1 + epsilon);
}

/** OKLCH → #rrggbb；超出 sRGB 时保持 L/h，二分降低 chroma。 */
export function oklchToHex(value: Oklch): string {
	let next = { ...value, c: Math.max(0, value.c) };
	let rgb = oklchToLinearRgb(next);
	if (!inGamut(rgb)) {
		let lo = 0;
		let hi = next.c;
		for (let i = 0; i < 24; i += 1) {
			const mid = (lo + hi) / 2;
			if (inGamut(oklchToLinearRgb({ ...next, c: mid }))) lo = mid;
			else hi = mid;
		}
		next = { ...next, c: lo };
		rgb = oklchToLinearRgb(next);
	}
	return "#" + rgb.map((v) => byteHex(linearToSrgb(clamp01(v)))).join("");
}

function mixOklch(a: Oklch, b: Oklch, t: number): string {
	let dh = b.h - a.h;
	if (dh > 180) dh -= 360;
	if (dh < -180) dh += 360;
	return oklchToHex({
		l: a.l + (b.l - a.l) * t,
		c: a.c + (b.c - a.c) * t,
		h: a.h + dh * t,
	});
}

/**
 * 沿整条色带均匀采样 count 个颜色（含两端）。
 *
 * 位置是 i * (stops.length - 1) / (count - 1)。位置正好落在色标上时返回
 * 原始 HEX；否则只在相邻两个色标之间插值，不先量化到色标再取色。
 */
export function seriesColorsFromStops(stops: readonly string[], count: number): string[] {
	const normalized = normalizeStops(stops);
	if (!normalized || count <= 0) return [];
	if (count === 1) return [normalized[0]];
	if (count === normalized.length) return [...normalized];
	const values = normalized.map((color) => hexToOklch(color)!);
	const lastStop = normalized.length - 1;
	const out: string[] = [];
	for (let i = 0; i < count; i += 1) {
		if (i === 0) {
			out.push(normalized[0]);
			continue;
		}
		if (i === count - 1) {
			out.push(normalized[lastStop]);
			continue;
		}
		const position = (i * lastStop) / (count - 1);
		const base = Math.floor(position);
		const fraction = position - base;
		if (fraction < 1e-9) {
			out.push(normalized[base]);
		} else {
			out.push(mixOklch(values[base], values[base + 1], fraction));
		}
	}
	return out;
}

/** 旧的两色 API；内部走同一条短路线采样，保持既有调用点行为。 */
export function seriesColors(first: string, last: string, count: number): string[] {
	const start = normalizeHex(first);
	const end = normalizeHex(last);
	if (!start || !end || count <= 0) return [];
	return seriesColorsFromStops([start, end], count);
}

/** 反转完整色标数组；旧的两色序列只交换首尾。 */
export function reverseSeriesStops(stops: readonly string[]): string[] {
	const normalized = normalizeStops(stops);
	return normalized ? normalized.slice().reverse() : [];
}

export function reverseSeries(first: string, last: string): { first: string; last: string } {
	const a = normalizeHex(first);
	const b = normalizeHex(last);
	// Invalid input is passed through unchanged rather than producing a valid-looking colour.
	if (!a || !b) return { first, last };
	return { first: b, last: a };
}

/** 预设的有效色标：新格式用 stops，旧格式回退 first→last。 */
export function seriesPresetStops(preset: ColorSeriesPreset): string[] {
	const stops = normalizeStops(preset.stops);
	if (stops) return stops;
	const first = normalizeHex(preset.first);
	const last = normalizeHex(preset.last);
	return first && last ? [first, last] : [];
}

/** 反转预设；多色带反转完整数组，而不是只换首尾后重算。 */
export function reverseSeriesPreset(preset: ColorSeriesPreset): ColorSeriesPreset {
	const stops = seriesPresetStops(preset);
	if (!stops.length) return { ...preset };
	if (preset.stops) {
		const reversed = stops.slice().reverse();
		return { ...preset, first: reversed[0], last: reversed[reversed.length - 1], stops: reversed };
	}
	const next = reverseSeries(preset.first, preset.last);
	return { ...preset, ...next };
}

/** 从设置 / 旧 data.json 读取预设；兼容两色旧格式与多色 stops。 */
export function cleanSeriesPreset(value: unknown): ColorSeriesPreset | null {
	if (!value || typeof value !== "object" || Array.isArray(value)) return null;
	const raw = value as Record<string, unknown>;
	if (typeof raw.id !== "string" || typeof raw.name !== "string") return null;
	const id = raw.id.trim();
	const name = raw.name.trim();
	if (!id || !name) return null;
	const stops = normalizeStops(raw.stops);
	if (stops) return { id, name, first: stops[0], last: stops[stops.length - 1], stops };
	const first = typeof raw.first === "string" ? normalizeHex(raw.first) : null;
	const last = typeof raw.last === "string" ? normalizeHex(raw.last) : null;
	if (!first || !last) return null;
	return { id, name, first, last };
}
