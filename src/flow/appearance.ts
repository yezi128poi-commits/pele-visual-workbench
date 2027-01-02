/**
 * 图表级外观：写回 Mermaid 块内的受管理样式区。
 *
 * 设计边界：
 *  - 只有用户主动应用才写入；打开编辑器不会改源码。
 *  - 外观块放在 header 后，让后续手写 style 优先。行级填充会覆盖 classDef，
 *    因此绑定填充类的节点在写入外观状态前就要排除 fill。
 *  - 元数据 JSON 与块内 style 行必须一致。用户手改块内内容时返回 issue，
 *    编辑器拒绝静默保存覆盖（由 FlowEditorModal 兜底）。
 *  - 解析时把整个区块剥离后再交给流程图模型；序列化时再合成回去。
 */

import { t } from "../i18n";
import { normalizeHex, normalizeStops, seriesColors, seriesColorsFromStops } from "../colorSeries";
import { diagramPrologue } from "../yamlBlock";
import { matchFlowHeader, parseFlowchart } from "./parse";
import { styleToMermaid } from "./styles";
import type { GraphDoc, NodeStyle, SerializeResult } from "./types";

export const APPEARANCE_BEGIN = "%% pele-editor appearance begin";
export const APPEARANCE_END = "%% pele-editor appearance end";
export const APPEARANCE_META = "%% pele-editor appearance v1 ";
const VERSION = 1;

export interface ManagedSeries {
	first: string;
	last: string;
	/** 16 色短路线时保存完整色标；两色旧格式省略。 */
	stops?: string[];
	ids: string[];
}

/** Only the properties this layer owns; unknown/source-only styles stay outside. */
export interface ManagedStyle {
	fill?: string;
	stroke?: string;
	color?: string;
	strokeWidth?: number;
	dashed?: boolean;
}

export interface AppearanceState {
	version: 1;
	entries: Record<string, ManagedStyle>;
	series?: ManagedSeries;
}

export interface AppearanceParse {
	/** Source with the managed block removed. */
	graphSource: string;
	state: AppearanceState | null;
	/** Set when the block is present but malformed / hand-edited. */
	issue: string | null;
	/** The block was present in the input. */
	present: boolean;
	lineCount: number;
	/** Zero-based start of the stripped block, when present and closed. */
	removedAt?: number;
}

export interface PreparedFlowchart {
	doc: GraphDoc;
	appearance: AppearanceParse;
}

export function prepareFlowchart(source: string): PreparedFlowchart {
	const appearance = parseAppearance(source);
	return { doc: parseFlowchart(appearance.graphSource), appearance };
}

/** Use the physical rows of the current draft, including any managed block. */
export function unknownOfFlowchart(doc: GraphDoc, appearance: AppearanceParse): { text: string; line: number | null }[] {
	if (!doc.unknown.length) return [];
	// Structural patches can move preserved statements without changing the original source map.
	const live = doc.src?.text === appearance.graphSource ? doc : parseFlowchart(appearance.graphSource);
	return live.unknown.map((text, index) => {
		const row = live.src?.unknownRows?.[index];
		if (row === undefined) return { text, line: null };
		const offset = appearance.removedAt !== undefined && row >= appearance.removedAt ? appearance.lineCount : 0;
		return { text, line: row + offset + 1 };
	});
}

const ID_RE = /^[^\s,]+$/;

function emptyState(): AppearanceState {
	return { version: VERSION, entries: {} };
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function cleanStyle(value: unknown): ManagedStyle | null {
	if (!isRecord(value)) return null;
	const out: ManagedStyle = {};
	const fill = typeof value.fill === "string" ? normalizeHex(value.fill) : null;
	const stroke = typeof value.stroke === "string" ? normalizeHex(value.stroke) : null;
	const color = typeof value.color === "string" ? normalizeHex(value.color) : null;
	if (fill) out.fill = fill;
	if (stroke) out.stroke = stroke;
	if (color) out.color = color;
	const width = typeof value.strokeWidth === "number" ? value.strokeWidth : Number(value.strokeWidth);
	if (Number.isFinite(width) && width > 0 && width <= 8) out.strokeWidth = width;
	if (value.dashed === true) out.dashed = true;
	return Object.keys(out).length ? out : null;
}

function cleanState(value: unknown): AppearanceState | null {
	if (!isRecord(value) || value.version !== VERSION || !isRecord(value.entries)) return null;
	const entries: Record<string, ManagedStyle> = {};
	for (const [id, raw] of Object.entries(value.entries)) {
		if (!ID_RE.test(id)) continue;
		const style = cleanStyle(raw);
		if (style) entries[id] = style;
	}
	const state: AppearanceState = { version: VERSION, entries };
	if (isRecord(value.series)) {
		const stops = normalizeStops(value.series.stops);
		const first = stops ? stops[0] : typeof value.series.first === "string" ? normalizeHex(value.series.first) : null;
		const last = stops ? stops[stops.length - 1] : typeof value.series.last === "string" ? normalizeHex(value.series.last) : null;
		const ids = Array.isArray(value.series.ids) ? value.series.ids.filter((id): id is string => typeof id === "string" && ID_RE.test(id)) : [];
		if (first && last && ids.length) {
			state.series = { first, last, ids, ...(stops && stops.length > 2 ? { stops } : {}) };
		}
	}
	return state;
}

function escapePercent(json: string): string {
	return json.replace(/%/g, "\\u0025");
}

function jsonOf(state: AppearanceState): string {
	const entries = Object.fromEntries(Object.entries(state.entries).sort(([a], [b]) => a.localeCompare(b)));
	const body: Record<string, unknown> = { version: VERSION, entries };
	if (state.series) body.series = state.series;
	return escapePercent(JSON.stringify(body));
}

function metaLine(state: AppearanceState): string {
	return APPEARANCE_META + jsonOf(state);
}

/** The style lines a valid block must contain, in document order. */
export function expectedStyleLines(state: AppearanceState, doc?: GraphDoc): string[] {
	const order = doc ? doc.nodes.map((n) => n.id) : Object.keys(state.entries).sort();
	const out: string[] = [];
	for (const id of order) {
		const style = state.entries[id];
		if (!style) continue;
		if (!ID_RE.test(id)) continue;
		const props = styleToMermaid({
			fill: style.fill,
			stroke: style.stroke,
			color: style.color,
			strokeWidth: style.strokeWidth,
			dashed: style.dashed,
		});
		if (props) out.push(`style ${id} ${props}`);
	}
	return out;
}

function blockLines(state: AppearanceState, doc?: GraphDoc): string[] {
	return [APPEARANCE_BEGIN, metaLine(state), ...expectedStyleLines(state, doc), APPEARANCE_END];
}

/** Parse and strip the managed block. Missing / malformed markers are reported, never repaired here. */
export function parseAppearance(source: string): AppearanceParse {
	const lines = source.split("\n");
	const { frontmatter } = diagramPrologue(lines);
	const begin = lines.findIndex((line, index) => index > (frontmatter?.end ?? -1) && line.trim() === APPEARANCE_BEGIN);
	if (begin === -1) return { graphSource: source, state: null, issue: null, present: false, lineCount: 0 };
	const end = lines.findIndex((line, index) => index > begin && line.trim() === APPEARANCE_END);
	if (end === -1) {
		return {
			graphSource: source,
			state: null,
			issue: t("受管理外观块缺少结束标记，未改动源码；请修复或重置外观。"),
			present: true,
			lineCount: 0,
		};
	}
	const block = lines.slice(begin, end + 1);
	// A closed block is always stripped, even when it is malformed: reset must be
	// able to remove it without leaving the broken comment behind in the note.
	const graphSource = [...lines.slice(0, begin), ...lines.slice(end + 1)].join("\n");
	const meta = block.find((line, index) => index > 0 && line.startsWith(APPEARANCE_META));
	if (!meta) {
		return {
			graphSource,
			state: null,
			issue: t("受管理外观块缺少元数据，已忽略这个块；保存已锁定，请修复或重置外观。"),
			present: true,
			lineCount: block.length,
			removedAt: begin,
		};
	}
	let parsed: AppearanceState | null = null;
	try {
		parsed = cleanState(JSON.parse(meta.slice(APPEARANCE_META.length)));
	} catch {
		parsed = null;
	}
	if (!parsed) {
		return {
			graphSource,
			state: null,
			issue: t("受管理外观块的元数据无法解析，已忽略这个块；保存已锁定，请修复或重置外观。"),
			present: true,
			lineCount: block.length,
			removedAt: begin,
		};
	}

	const actual = block.slice(block.indexOf(meta) + 1, -1).map((line) => line.trim()).filter(Boolean).sort();
	const expected = expectedStyleLines(parsed).sort();
	const issue =
		actual.length === expected.length && actual.every((line, index) => line === expected[index])
			? null
			: t("受管理外观块被手动修改，样式行与元数据不一致；保存已锁定，请修复或重置外观。");
	return { graphSource, state: parsed, issue, present: true, lineCount: block.length, removedAt: begin };
}

/** Insert the managed block after the flowchart header; anchors after it shift by the block length. */
export function composeAppearance(result: SerializeResult, state: AppearanceState | null, doc: GraphDoc): SerializeResult {
	if (!state) return result;
	const entries = Object.fromEntries(Object.entries(state.entries).filter(([id]) => doc.nodes.some((n) => n.id === id)));
	if (!Object.keys(entries).length) return result;
	const normalized: AppearanceState = { version: VERSION, entries };
	if (state.series) normalized.series = { ...state.series, ids: state.series.ids.filter((id) => entries[id]) };
	const lines = blockLines(normalized, doc);
	const body = result.source.split("\n");
	const { frontmatter } = diagramPrologue(body);
	let at = body.findIndex((line, index) => index > (frontmatter?.end ?? -1) && matchFlowHeader(line.trim()) !== null);
	if (at === -1) at = 0;
	const eol = body[at]?.endsWith("\r") ? "\r\n" : "\n";
	const block = lines.join(eol) + (eol === "\r\n" ? "\r" : "");
	const offset = body.slice(0, at + 1).join("\n").length + 1;
	// One newline already separated the header from the body, so content after
	// the header moves by the block length plus the single newline added after it.
	const shift = block.length + 1;
	const source =
		body.slice(0, at + 1).join("\n") +
		"\n" +
		block +
		(body.length > at + 1 ? "\n" + body.slice(at + 1).join("\n") : "");
	const anchors: SerializeResult["anchors"] = {};
	for (const [key, range] of Object.entries(result.anchors)) {
		anchors[key] = range.start >= offset ? { start: range.start + shift, end: range.end + shift } : { ...range };
	}
	return { source, anchors, edgeOrder: result.edgeOrder };
}

export function appearanceKey(state: AppearanceState | null): string {
	return state ? JSON.stringify(state) : "";
}

export function managedIds(state: AppearanceState | null): string[] {
	return state ? Object.keys(state.entries) : [];
}

export function setManagedStyle(
	state: AppearanceState | null, ids: string[], patch: ManagedStyle, lockedFills?: ReadonlySet<string>,
): AppearanceState | null {
	const next: AppearanceState = state ? { ...state, entries: { ...state.entries } } : emptyState();
	const { fill, ...other } = patch;
	for (const id of ids) {
		const current = next.entries[id] ?? {};
		const changes = fill && lockedFills?.has(id) ? other : patch;
		const merged: ManagedStyle = { ...current, ...changes };
		for (const key of Object.keys(merged) as Array<keyof ManagedStyle>) {
			const value = merged[key];
			if (value === undefined || value === "" || value === false) delete merged[key];
		}
		if (Object.keys(merged).length) next.entries[id] = merged;
		else delete next.entries[id];
	}
	if (!Object.keys(next.entries).length) return null;
	if (next.series) {
		const keep = next.series.ids.filter(id => next.entries[id]?.fill && next.entries[id].fill === state?.entries[id]?.fill);
		if (keep.length) next.series = { ...next.series, ids: keep };
		else delete next.series;
	}
	return next;
}

export function setSeries(
	state: AppearanceState | null,
	ids: string[],
	first: string,
	last: string,
	stops?: readonly string[],
): AppearanceState | null {
	const route = stops ? normalizeStops(stops) : null;
	const a = route ? route[0] : normalizeHex(first);
	const b = route ? route[route.length - 1] : normalizeHex(last);
	if (!a || !b || !ids.length) return state;
	const colors = route ? seriesColorsFromStops(route, ids.length) : seriesColors(a, b, ids.length);
	const entries = { ...state?.entries };
	ids.forEach((id, index) => {
		entries[id] = { ...entries[id], fill: colors[index] };
	});
	return {
		version: VERSION, entries,
		series: { first: a, last: b, ids: [...ids], ...(route && route.length > 2 ? { stops: route } : {}) },
	};
}

export function clearManagedStyles(state: AppearanceState | null, ids?: string[]): AppearanceState | null {
	if (!state) return null;
	if (!ids) return null;
	const entries = { ...state.entries };
	for (const id of ids) delete entries[id];
	if (!Object.keys(entries).length) return null;
	const next: AppearanceState = { version: VERSION, entries };
	if (state.series) {
		const keep = state.series.ids.filter((id) => entries[id]);
		if (keep.length) next.series = { ...state.series, ids: keep };
	}
	return next;
}

/** Keep source-owned fills out of both managed metadata and generated style lines. */
export function pruneAppearance(state: AppearanceState | null, doc: GraphDoc): AppearanceState | null {
	if (!state) return null;
	const ids = new Set(doc.nodes.map((n) => n.id));
	const locked = classDefFillIds(doc);
	const entries: Record<string, ManagedStyle> = {};
	for (const [id, style] of Object.entries(state.entries)) {
		if (!ids.has(id)) continue;
		if (locked.has(id) && style.fill) {
			const { fill: _fill, ...other } = style;
			if (Object.keys(other).length) entries[id] = other;
		} else {
			entries[id] = style;
		}
	}
	if (!Object.keys(entries).length) return null;
	const next: AppearanceState = { version: VERSION, entries };
	if (state.series) {
		const keep = state.series.ids.filter((id) => entries[id]?.fill);
		if (keep.length) next.series = { ...state.series, ids: keep };
	}
	return next;
}

/** A node whose fill is pinned by hand-written source `style` or an assigned `classDef` that sets `fill`. */
export interface SourceOverride {
	id: string;
	label: string;
	/** Readable `style` summary, e.g. `fill: #ff0000, stroke: #333333`; absent when only classDef applies. */
	style?: string;
	/** classDef names assigned to this node and actually defined in the source. */
	classDefs: string[];
}

/**
 * True when a classDef body contains a `fill:` Pele actually emits as a
 * standalone declaration. Pele splits declarations on commas, not semicolons:
 * `fill:#f00;stroke:#333` becomes the invalid `fill:#f00stroke:#333`, while a
 * trailing `;` is harmless. Empty values, values with internal whitespace, and
 * unbalanced function calls are likewise not independent fill declarations.
 */
function hasIndependentFill(body: string): boolean {
	for (const declaration of body.split(",")) {
		const match = /^\s*fill\s*:\s*(.*)$/i.exec(declaration);
		if (!match) continue;
		let value = match[1].trim();
		if (value.endsWith(";")) value = value.slice(0, -1).trim();
		if (!value || /[;\s]/.test(value)) continue;
		const open = (value.match(/\(/g) ?? []).length;
		const close = (value.match(/\)/g) ?? []).length;
		if (open !== close) continue;
		return true;
	}
	return false;
}

/**
 * classDef names that set `fill`, taken from the preserved source lines.
 * Pele accepts comma-separated names without spaces (`classDef a,b fill:...`);
 * a space after the comma makes the definition unreliable, so only the first
 * whitespace-delimited token is split. A classDef that only sets stroke,
 * color, fill-opacity, etc. must not be reported as a fill override; nor should
 * a semicolon-joined declaration whose fill Pele renders as invalid.
 */
function classDefNames(doc: GraphDoc): Set<string> {
	const names = new Set<string>();
	for (const line of doc.raw) {
		const match = /^\s*classDef\s+(\S+)(.*)$/.exec(line);
		if (!match) continue;
		if (!hasIndependentFill(match[2])) continue;
		for (const name of match[1].split(",")) {
			const trimmed = name.trim();
			if (trimmed) names.add(trimmed);
		}
	}
	return names;
}

function readableStyle(style: NodeStyle | undefined): string {
	const text = styleToMermaid(style);
	return text ? text.replace(/,/g, ", ").replace(/:/g, ": ") : "";
}

/**
 * Source overrides for the chart-appearance panel. Only fill-affecting source
 * declarations count: an explicit `style ... fill:` and assigned classDefs
 * whose definitions include a `fill:` declaration. A classDef's final colour
 * is not resolved here — multiple classes and CSS order make that unsafe — so
 * callers must show “exists”, not a fabricated colour.
 * `ids` limits the result to the current range; omit it for the whole document.
 */
export function sourceOverrides(doc: GraphDoc, ids?: string[]): SourceOverride[] {
	const wanted = ids ? new Set(ids) : null;
	const defs = classDefNames(doc);
	const result: SourceOverride[] = [];
	for (const node of doc.nodes) {
		if (wanted && !wanted.has(node.id)) continue;
		const classDefs = [...new Set((node.classes ?? []).filter((name) => defs.has(name)))];
		if (!node.style?.fill && !classDefs.length) continue;
		const entry: SourceOverride = { id: node.id, label: node.label, classDefs };
		const style = readableStyle(node.style);
		if (style) entry.style = style;
		result.push(entry);
	}
	return result;
}

export function classDefFillIds(doc: GraphDoc): Set<string> {
	return new Set(sourceOverrides(doc).filter(item => item.classDefs.length > 0).map(item => item.id));
}

/** Nodes with managed fill entries whose fill is pinned by explicit source style / classDef. */
export function explicitOverrideIds(state: AppearanceState | null, doc: GraphDoc): string[] {
	if (!state) return [];
	const managed = new Set(Object.keys(state.entries));
	return sourceOverrides(doc)
		.filter((override) => managed.has(override.id))
		.map((override) => override.id);
}
