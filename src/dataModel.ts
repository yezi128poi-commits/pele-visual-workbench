/**
 * 数据型图表的表单编辑器：pie / gantt。
 *
 * 这两类图不是“节点 + 连线”，而是“一行一条记录”。画布拖拽帮不上忙，
 * 但表格非常适合：用户填行，我们生成原生 Mermaid 文本，Pele 负责渲染。
 */


export type DataKind = "pie" | "gantt" | "timeline" | "kanban" | "quadrantchart" | "xychart" | "journey" | "wardley";

/**
 * Mermaid 块可以以 frontmatter（`--- ... ---`）开头，Pele 会读取其中的 config / themeCSS。
 * 找到图表关键字所在行：先跳过空行与 `%%` 注释，再把一段完整 frontmatter 当作头部。
 * 没有闭合 `---` 时不当作 frontmatter，避免把损坏的源码整段吞掉。
 */
export function leadingEnd(lines: string[]): number {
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

/** 这个块是否有 frontmatter 头部；表单只改正文，头部原样保留。 */
export function hasFrontmatter(source: string): boolean {
	const lines = source.split(/\r?\n/);
	const end = leadingEnd(lines);
	return lines.slice(0, end).some((line) => line.trim() === "---");
}

export function detectKind(source: string): DataKind | null {
	const lines = source.split(/\r?\n/);
	const first = lines[leadingEnd(lines)]?.trim() ?? "";
	if (/^pie\b/i.test(first)) return "pie";
	if (/^gantt\b/i.test(first)) return "gantt";
	if (/^timeline\b/i.test(first)) return "timeline";
	if (/^kanban\b/i.test(first)) return "kanban";
	if (/^quadrantchart\b/i.test(first)) return "quadrantchart";
	if (/^xychart(?:-beta)?\b/i.test(first)) return "xychart";
	if (/^journey\b/i.test(first)) return "journey";
	if (/^wardley(?:-beta)?\b/i.test(first)) return "wardley";
	return null;
}

/* ------------------------------- pie ------------------------------- */

export { parsePie, serializePie, pieRenderInfo, pieSliceIndexForRow, parsePieValue } from "./pieModel";
export type { PieDoc, PieRow, PieRenderInfo, PieSliceInfo } from "./pieModel";


/** Pele 在任务行开头识别的状态标签；顺序无关，可以叠多个。 */
export const GANTT_TAGS = ["done", "active", "crit", "milestone", "vert"] as const;

/** 表单回显前清洗标签：去空白、转小写、去重，保留原有顺序。 */
export function normalizeGanttTags(tags: readonly string[] | undefined): string[] {
	const out: string[] = [];
	for (const raw of tags ?? []) {
		const tag = raw.trim().toLowerCase();
		if ((GANTT_TAGS as readonly string[]).includes(tag) && !out.includes(tag)) out.push(tag);
	}
	return out;
}

/** 勾选/取消一个标签；新标签追加到末尾，不重排作者已有顺序。 */
export function toggleGanttTag(tags: readonly string[] | undefined, tag: string): string[] {
	const current = normalizeGanttTags(tags);
	const next = tag.trim().toLowerCase();
	if (!(GANTT_TAGS as readonly string[]).includes(next)) return current;
	return current.includes(next) ? current.filter((item) => item !== next) : [...current, next];
}

/** 单元格只显示首个标签和数量，完整列表放在 title 里。 */
export function ganttTagLabel(tags: readonly string[] | undefined): string {
	const list = normalizeGanttTags(tags);
	if (!list.length) return "—";
	return list.length === 1 ? list[0] : `${list[0]} +${list.length - 1}`;
}

/** 除 title / dateFormat 外，Pele 会读的甘特头部指令。原样保留，避免改一处坏全局。 */
const GANTT_DIRECTIVES = new Set([
	"axisformat",
	"excludes",
	"includes",
	"tickinterval",
	"weekday",
	"todaymarker",
	"inclusiveenddates",
	"topaxis",
]);

const DURATION_RE = /^\d+(?:\.\d+)?(?:ms|s|m|h|d|w|M|y)$/;

/** 甘特最后一段既可以是时长（30m / 2d），也可以是结束日期；这里只判时长。 */
export function isGanttDuration(value: string): boolean {
	return DURATION_RE.test(value.trim());
}

export interface GanttRow {
	name: string;
	/** 前缀标签：done / active / crit / milestone / vert */
	tags?: string[];
	id: string;
	/** 开始日期或时间；与 dep 二选一 */
	start: string;
	/** 最后一段：结束日期，或时长（5d / 30m / 0.5h）。字段名沿用 duration。 */
	duration: string;
	/** 依赖前序任务 id，对应 `after x` */
	dep: string;
	section: string;
}

export interface GanttDoc {
	leading?: string[];
	title: string;
	dateFormat: string;
	/** 例如 %H:%M；为空表示源码里没有这一行。 */
	axisFormat?: string;
	/** axisFormat / excludes / tickInterval 等原样保留的头部指令。 */
	header?: string[];
	rows: GanttRow[];
	trailing: string[];
}

/** 时间轴模式（只有时分）需要显式的 axisFormat，否则 Pele 的默认刻度不可读。 */
export function isTimeOnlyFormat(format: string): boolean {
	const f = format.trim();
	return /^H{1,2}:m{1,2}$/.test(f) || /^HH:mm:ss$/.test(f);
}

function cleanFields(line: string): string[] {
	return line.split(",").map((piece) => piece.trim());
}

export function parseGantt(source: string): GanttDoc {
	const doc: GanttDoc = { leading: [], title: "", dateFormat: "YYYY-MM-DD", axisFormat: "", header: [], rows: [], trailing: [] };
	const lines = source.split(/\r?\n/);
	// frontmatter / 空行 / `%%` 注释整体留在 gantt 之前，序列化时原样写回。
	const start = leadingEnd(lines);
	doc.leading = lines.slice(0, start);
	let section = "";
	let seenRow = false;
	for (let i = start + 1; i < lines.length; i += 1) {
		const line = lines[i].trim();
		if (!line) continue;
		if (line.startsWith("%%")) {
			// 图内注释不属于任务；放在第一行任务之前或之后，位置不同但都是注释。
			(seenRow ? doc.trailing : doc.header!).push(line);
			continue;
		}
		if (/^title\b/i.test(line)) {
			doc.title = line.replace(/^title\s*/i, "").trim();
			continue;
		}
		if (/^dateFormat\b/i.test(line)) {
			doc.dateFormat = line.replace(/^dateFormat\s*/i, "").trim() || "YYYY-MM-DD";
			continue;
		}
		if (/^axisFormat\b/i.test(line)) {
			doc.axisFormat = line.replace(/^axisFormat\s*/i, "").trim();
			continue;
		}
		if (/^section\b/i.test(line)) {
			section = line.replace(/^section\s*/i, "").trim();
			continue;
		}
		const directive = line.split(/\s+/, 1)[0]?.toLowerCase() ?? "";
		if (GANTT_DIRECTIVES.has(directive) && !line.includes(" :")) {
			(seenRow ? doc.trailing : doc.header!).push(line);
			continue;
		}
		const split = line.match(/^(.+?)\s*:\s*(.*)$/);
		if (!split) {
			(seenRow ? doc.trailing : doc.header!).push(line);
			continue;
		}
		const parts = cleanFields(split[2]);
		// Pele 只剥离行首标签；遇到第一个非标签字段就停。
		const tags: string[] = [];
		while (parts.length && (GANTT_TAGS as readonly string[]).includes(parts[0].toLowerCase())) {
			tags.push(parts.shift()!.toLowerCase());
		}
		if (parts.length === 0 || parts.every((p) => !p)) {
			(seenRow ? doc.trailing : doc.header!).push(line);
			continue;
		}
		// Pele 的字段规则：3 段 = id / 开始 / 结束或时长；2 段 = 开始 / 结束或时长；1 段 = 时长。
		let id = "";
		let when = "";
		let duration = "";
		if (parts.length >= 3) {
			id = parts[0];
			when = parts[1];
			duration = parts.slice(2).join(", ");
		} else if (parts.length === 2) {
			when = parts[0];
			duration = parts[1];
		} else {
			duration = parts[0];
		}
		doc.rows.push({
			name: split[1].trim(),
			tags,
			id,
			start: /^after\b/i.test(when) ? "" : when,
			dep: /^after\b/i.test(when) ? when.replace(/^after\s*/i, "").trim() : "",
			duration,
			section,
		});
		seenRow = true;
	}
	return doc;
}

export function serializeGantt(doc: GanttDoc): string {
	const out = [...(doc.leading ?? []), "gantt"];
	if (doc.title.trim()) out.push(`    title ${doc.title.trim()}`);
	out.push(`    dateFormat ${doc.dateFormat.trim() || "YYYY-MM-DD"}`);
	const axis = (doc.axisFormat ?? "").trim();
	if (axis) out.push(`    axisFormat ${axis}`);
	for (const line of doc.header ?? []) out.push(`    ${line}`);
	let section = "";
	for (const row of doc.rows) {
		const name = row.name.trim();
		if (!name) continue;
		if (row.section.trim() !== section) {
			section = row.section.trim();
			if (section) out.push(`    section ${section}`);
		}
		const tags = (row.tags ?? [])
			.map((tag) => tag.trim().toLowerCase())
			.filter((tag) => (GANTT_TAGS as readonly string[]).includes(tag));
		const fields: string[] = [];
		const when = row.dep.trim() ? `after ${row.dep.trim()}` : row.start.trim();
		const last = row.duration.trim();
		if (row.id.trim()) {
			// 显式 id：必须凑满 3 段，否则 Pele 会把 id 当成开始时间。
			fields.push(row.id.trim(), when || "0d", last || "1d");
		} else if (when) {
			// 没有 id 但有开始：交给 Pele 自动编号；补 id 也合法，但会改动用户源码，所以保持两段。
			fields.push(when, last || "1d");
		} else if (last) {
			// 只有时长：Pele 的 1 段写法，自动编号。
			fields.push(last);
		} else {
			continue;
		}
		out.push(`    ${name} :${[...tags, ...fields].join(", ")}`);
	}
	for (const line of doc.trailing) out.push(`    ${line}`);
	return out.join("\n");
}


