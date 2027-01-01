/**
 * Pie 的结构化模型：解析、行保真序列化、渲染摘要。
 *
 * 饼图源码里既有配置 frontmatter，也有标题、注释和未知行。表单只应该改用户
 * 真正编辑的那一行，不能把整块重新排版；排序时也只移动数据行和紧跟其上的
 * 注释。这个文件把“原样行”与“可编辑字段”分开保存，UI 不需要知道行号。
 */

export interface PieRow {
	label: string;
	value: string;
}

export interface PieDoc {
	/** 头部之前的空行 / `%%` 注释，写回时原样保留 */
	leading?: string[];
	title: string;
	showData: boolean;
	rows: PieRow[];
	trailing: string[];
}

interface PieSlot {
	/** 正文行号（0 是 pie 行） */
	line: number;
	/** 紧贴在数据行上方、随行一起移动的注释行 */
	attached: number[];
	raw: string;
	labelStart: number;
	labelEnd: number;
	/** 数值 token 的起止；行尾注释与空白在 valueEnd 之后原样保留 */
	valueStart: number;
	valueEnd: number;
	quoted: boolean;
	label: string;
	value: string;
}

interface PieLayout {
	source: string;
	title: string;
	eol: string;
	leading: string[];
	/** 从 pie 行开始的正文；header 固定是第 0 行 */
	body: string[];
	headerRaw: string;
	showData: boolean;
	inlineTitle: boolean;
	inlineTitleText: string;
	titleLine: number | null;
	showDataLines: number[];
	slots: PieSlot[];
}

const layouts = new WeakMap<PieDoc, PieLayout>();
const slotsByRow = new WeakMap<PieRow, PieSlot>();

function leadingEnd(lines: string[]): number {
	let i = 0;
	const skipBlankAndComments = (): void => {
		while (i < lines.length && (lines[i].trim() === "" || lines[i].trim().startsWith("%%"))) i += 1;
	};
	skipBlankAndComments();
	if (i < lines.length && lines[i].trim() === "---") {
		let close = i + 1;
		while (close < lines.length && lines[close].trim() !== "---") close += 1;
		if (close < lines.length) {
			i = close + 1;
			skipBlankAndComments();
		}
	}
	return i;
}

function parseHeader(header: string): { showData: boolean; inlineTitle: boolean; title: string } {
	const body = header.replace(/^pie\b/i, "");
	const showData = /^\s*showData\b/i.test(body);
	const rest = body.replace(/^\s*showData\b/i, "");
	const match = rest.match(/^\s*title\b\s*(.*)$/i);
	return { showData, inlineTitle: Boolean(match), title: (match?.[1] ?? "").trim() };
}

/** 找到引号外的分隔冒号；"A:B": 1 必须按第二个冒号切分。 */
function findLabelColon(raw: string, from: number): number {
	let quote = "";
	for (let i = from; i < raw.length; i += 1) {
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
		if (ch === ":") return i;
	}
	return -1;
}

/** 解析一行数据；只记录标签/数值的字符区间，行尾注释与空白不进入可编辑值。 */
function parseRow(raw: string): Omit<PieSlot, "line" | "attached"> | null {
	const indent = raw.match(/^\s*/)?.[0] ?? "";
	const colon = findLabelColon(raw, indent.length);
	if (colon < 0) return null;
	const labelPart = raw.slice(indent.length, colon).trim();
	if (!labelPart) return null;
	let valueStart = colon + 1;
	while (valueStart < raw.length && /\s/.test(raw[valueStart])) valueStart += 1;
	let valueEnd = valueStart;
	while (valueEnd < raw.length && !/\s/.test(raw[valueEnd])) valueEnd += 1;
	const value = raw.slice(valueStart, valueEnd);
	const label = labelPart.replace(/^["']|["']$/g, "").trim();
	if (!label || !value) return null;
	return {
		raw,
		labelStart: indent.length,
		labelEnd: colon,
		valueStart,
		valueEnd,
		quoted: /^["']/.test(labelPart),
		label,
		value,
	};
}

export function parsePie(source: string): PieDoc {
	const doc: PieDoc = { leading: [], title: "", showData: false, rows: [], trailing: [] };
	const eol = source.includes("\r\n") ? "\r\n" : "\n";
	const lines = source.split(/\r?\n/);
	const start = leadingEnd(lines);
	const leading = lines.slice(0, start);
	const body = lines.slice(start);
	const headerRaw = body[0] ?? "pie";
	const header = parseHeader(headerRaw);
	doc.leading = leading;
	doc.showData = header.showData;
	doc.title = header.title;

	const layout: PieLayout = {
		source,
		title: header.title,
		eol,
		leading: leading.slice(),
		body,
		headerRaw,
		showData: header.showData,
		inlineTitle: header.inlineTitle,
		inlineTitleText: header.title,
		titleLine: null,
		showDataLines: [],
		slots: [],
	};

	let attached: number[] = [];
	for (let i = 1; i < body.length; i += 1) {
		const raw = body[i];
		const trimmed = raw.trim();
		if (!trimmed) {
			attached = [];
			continue;
		}
		// 整行注释必须先于数据行判断：%% Note: preserve this 里也有冒号。
		if (trimmed.startsWith("%%")) {
			attached.push(i);
			continue;
		}
		if (/^title\b/i.test(trimmed)) {
			doc.title = trimmed.replace(/^title\s*/i, "").trim();
			layout.titleLine = i;
			attached = [];
			continue;
		}
		if (/^showData\b/i.test(trimmed)) {
			doc.showData = true;
			layout.showDataLines.push(i);
			attached = [];
			continue;
		}
		// Pele 的 pie parser 把 accTitle / accDescr 当无障碍字段，不是数据行。
		if (/^acc(?:Title|Descr)\b/i.test(trimmed)) {
			attached = [];
			continue;
		}
		const slot = parseRow(raw);
		if (slot) {
			const lineSlot: PieSlot = { ...slot, line: i, attached };
			layout.slots.push(lineSlot);
			const row: PieRow = { label: lineSlot.label, value: lineSlot.value };
			doc.rows.push(row);
			slotsByRow.set(row, lineSlot);
			attached = [];
			continue;
		}
		doc.trailing.push(trimmed);
		attached = [];
	}
	layout.title = doc.title;
	layout.showData = doc.showData;
	layouts.set(doc, layout);
	return doc;
}

function quoteLabel(label: string, quoted: boolean): string {
	const text = label.trim();
	const needsQuote = quoted || /[:"]/.test(text) || /^\s|\s$/.test(text);
	if (!needsQuote) return text;
	return `"${text.replace(/"/g, '\\"')}"`;
}

function canonicalRow(row: PieRow): string {
	return `    ${quoteLabel(row.label, true)} : ${row.value.trim() || "0"}`;
}

function patchSlotRow(row: PieRow, slot: PieSlot): string {
	const label = row.label.trim();
	const value = row.value.trim() || "0";
	let next = slot.raw;
	if (value !== slot.value) next = next.slice(0, slot.valueStart) + value + next.slice(slot.valueEnd);
	if (label !== slot.label) {
		next = next.slice(0, slot.labelStart) + quoteLabel(label, slot.quoted) + next.slice(slot.labelEnd);
	}
	return next;
}

function renderHeader(doc: PieDoc, layout: PieLayout): string {
	const inlineTitleChanged = layout.inlineTitle && doc.title.trim() !== layout.inlineTitleText.trim();
	const showDataChanged = doc.showData !== layout.showData;
	if (!inlineTitleChanged && !showDataChanged) return layout.headerRaw;
	if (!layout.inlineTitle && !showDataChanged) return layout.headerRaw;
	// 只改行内标题时保留原来的空白节奏（pie    showData title  X）。
	if (inlineTitleChanged && !showDataChanged) {
		const match = layout.headerRaw.match(/^(\s*pie\b[^]*?\btitle\b\s*)(.*)$/i);
		if (match) return (match[1] + doc.title.trim()).trimEnd();
	}
	const indent = layout.headerRaw.match(/^\s*/)?.[0] ?? "";
	let out = `${indent}pie`;
	if (doc.showData) out += " showData";
	if (layout.inlineTitle && doc.title.trim()) out += ` title ${doc.title.trim()}`;
	return out;
}

function renderTitleLine(doc: PieDoc, line: string): string | null {
	const title = doc.title.trim();
	if (!title) return null;
	const match = line.match(/^(\s*title\b\s*)(.*?)(\s*)$/i);
	if (!match) return null;
	// 标题没改时保留原行；改了也只替换标题文本，保留缩进、原有空白和行尾空白。
	return match[1] + title + match[3];
}

function rowData(row: PieRow, slot: PieSlot | undefined): string | null {
	const label = row.label.trim();
	if (!label) return null;
	return slot ? patchSlotRow(row, slot) : canonicalRow(row);
}

export function serializePie(doc: PieDoc): string {
	const layout = layouts.get(doc);
	if (!layout) {
		const out = [...(doc.leading ?? []), doc.showData ? "pie showData" : "pie"];
		if (doc.title.trim()) out.push(`    title ${doc.title.trim()}`);
		for (const row of doc.rows) {
			if (!row.label.trim()) continue;
			out.push(canonicalRow(row));
		}
		for (const line of doc.trailing) out.push(`    ${line}`);
		return out.join("\n");
	}

	const leading = doc.leading ?? layout.leading;
	if (doc.title === layout.title && doc.showData === layout.showData &&
		leading.length === layout.leading.length && leading.every((line, i) => line === layout.leading[i]) &&
		doc.rows.length === layout.slots.length && doc.rows.every((row, i) => {
			const slot = layout.slots[i];
			return slotsByRow.get(row) === slot && row.label === slot.label && row.value === slot.value;
		})) return layout.source;
	const header = renderHeader(doc, layout);
	const body = layout.body;
	const out: string[] = [...leading, header];
	if (layout.titleLine === null && !layout.inlineTitle && doc.title.trim()) out.push(`    title ${doc.title.trim()}`);

	const emitRows = (): void => {
		for (const row of doc.rows) {
			const data = rowData(row, slotsByRow.get(row));
			if (data) out.push(data);
		}
	};
	if (layout.slots.length === 0) {
		if (layout.titleLine === null) {
			emitRows();
		}
		for (let i = 1; i < body.length; i += 1) {
			if (i === layout.titleLine) {
				const line = renderTitleLine(doc, body[i]);
				if (line) out.push(line);
				emitRows();
				continue;
			}
			if (layout.showDataLines.includes(i) && !doc.showData) continue;
			out.push(body[i]);
		}
		return out.join(layout.eol);
	}

	// 以原数据行槽位为锚点：当前 rows 的第 n 行写到第 n 个槽位。
	// 新行没有槽位，追加在最后一行的位置；删掉的行让后面的行自然上移。
	const starts = new Map<number, number>();
	const slotLines = new Set<number>();
	for (let rank = 0; rank < layout.slots.length; rank += 1) {
		const slot = layout.slots[rank];
		const first = slot.attached.length ? slot.attached[0] : slot.line;
		starts.set(first, rank);
		slotLines.add(slot.line);
		for (const line of slot.attached) slotLines.add(line);
	}
	const units = doc.rows.map((row) => {
		const slot = slotsByRow.get(row);
		const data = rowData(row, slot);
		if (!data) return null;
		const comments = slot ? slot.attached.map((line) => body[line]).filter((line) => line !== undefined) : [];
		return [...comments, data];
	});
	const extra = units.slice(layout.slots.length).filter((unit): unit is string[] => Boolean(unit));
	let emittedExtra = false;

	for (let i = 1; i < body.length; i += 1) {
		const rank = starts.get(i);
		if (rank !== undefined) {
			const unit = units[rank];
			if (unit) out.push(...unit);
			if (rank === layout.slots.length - 1 && extra.length) {
				out.push(...extra.flat());
				emittedExtra = true;
			}
			// 跳过这个槽位的数据行和附带注释；未使用的槽位也不输出。
			continue;
		}
		if (slotLines.has(i)) continue;
		if (i === layout.titleLine) {
			const line = renderTitleLine(doc, body[i]);
			if (line) out.push(line);
			continue;
		}
		if (layout.showDataLines.includes(i) && !doc.showData) continue;
		out.push(body[i]);
	}
	if (!emittedExtra && extra.length) out.push(...extra.flat());
	return out.join(layout.eol);
}

/** 供表单/画布使用的合并后扇区。Pele 对同名标签只保留第一次出现的值。 */
export interface PieSliceInfo {
	label: string;
	value: number;
	share: number;
	/** 在合并后的扇区顺序里的下标，也是色槽下标 */
	index: number;
	/** 该标签在原表格中的行号（第一次与后续重复） */
	rows: number[];
	/** Pele 是否真的会画出这个扇区（小于 1% 的扇区不画） */
	drawn: boolean;
}

export interface PieRenderInfo {
	slices: PieSliceInfo[];
	sum: number;
	/** 是否至少有一个 Pele 会画出来的扇区 */
	drawable: boolean;
	/** 非数字 / 负数行号；有值时 Pele 会拒绝渲染 */
	invalid: number[];
}

export function parsePieValue(value: string): number | null {
	const text = value.trim();
	if (!text) return 0;
	const num = Number(text);
	return Number.isFinite(num) ? num : null;
}

export function pieRenderInfo(rows: readonly PieRow[]): PieRenderInfo {
	const slices: PieSliceInfo[] = [];
	const byLabel = new Map<string, PieSliceInfo>();
	const invalid: number[] = [];
	rows.forEach((row, index) => {
		const num = parsePieValue(row.value);
		if (num === null || num < 0) {
			invalid.push(index);
			return;
		}
		const label = row.label.trim();
		if (!label) return;
		const found = byLabel.get(label);
		if (found) {
			// Pele 的 sections 是 Map：后出现的同名项不会改值，也不占色槽。
			found.rows.push(index);
			return;
		}
		const slice: PieSliceInfo = { label, value: num, share: 0, index: slices.length, rows: [index], drawn: false };
		byLabel.set(label, slice);
		slices.push(slice);
	});
	const sum = slices.reduce((total, slice) => total + slice.value, 0);
	for (const slice of slices) {
		slice.share = sum > 0 ? slice.value / sum : 0;
		slice.drawn = invalid.length === 0 && slice.share * 100 >= 1 && (slice.share * 100).toFixed(0) !== "0";
	}
	const drawable = slices.some((slice) => slice.drawn);
	return { slices, sum, drawable, invalid };
}

/** 标签重复时，后续行不参与绘制；返回它对应的第一个扇区下标。 */
export function pieSliceIndexForRow(info: PieRenderInfo, rowIndex: number): number | null {
	for (const slice of info.slices) {
		if (slice.rows.includes(rowIndex)) return slice.index;
	}
	return null;
}
