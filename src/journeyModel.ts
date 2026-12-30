import { t } from "./i18n";
/**
 * User journey 的结构化模型。
 *
 * 这里不把整块 Mermaid 重新排版：每个分段/任务/header 都记录原始物理行，
 * 只替换用户真正编辑的行；未编辑保存返回原文，增删按原锚点插入/删除。
 * 评分只接受 1–5 的整数；其它写法在入口处回退源码，绝不静默 clamp。
 */

export type JourneyScore = 1 | 2 | 3 | 4 | 5;

export class JourneyUnsupportedError extends Error {
	constructor(
		readonly reason: string,
		readonly line: number,
		readonly text: string,
	) {
		super(reason);
		this.name = "JourneyUnsupportedError";
	}
}

export interface JourneySection {
	id: string;
	name: string;
	raw: string;
	indent: string;
	suffix: string;
	line: number;
	/** 在 layout.body 中的物理行下标（不含 frontmatter/首行）。 */
	bodyIndex: number;
}

export interface JourneyTask {
	id: string;
	sectionId: string | null;
	name: string;
	score: JourneyScore;
	actors: string[];
	raw: string;
	indent: string;
	suffix: string;
	line: number;
	/** 在 layout.body 中的任务行下标。 */
	bodyIndex: number;
	/** 任务块起点：紧贴任务上方、无空行隔断的连续 %% 注释的第一行。 */
	blockStart: number;
}

export interface JourneyDoc {
	source: string;
	eol: string;
	finalNewline: boolean;
	leading: string[];
	keywordRaw: string;
	keywordLine: number;
	title: string;
	accTitle: string;
	accDescr: string;
	sections: JourneySection[];
	tasks: JourneyTask[];
}

export interface JourneyDraftSection {
	id: string;
	name: string;
}

export interface JourneyDraftTask {
	id: string;
	sectionId: string | null;
	name: string;
	score: JourneyScore;
	actors: string[];
}

export interface JourneyDraft {
	title: string;
	accTitle: string;
	accDescr: string;
	sections: JourneyDraftSection[];
	tasks: JourneyDraftTask[];
}

export interface JourneyIssue {
	message: string;
	taskId?: string;
	sectionId?: string;
}

interface HeaderSlot {
	kind: "title" | "accTitle" | "accDescrLine" | "accDescrBlock";
	raw: string;
	indent: string;
	bodyIndex: number;
	line: number;
	value: string;
	suffix: string;
	/** block 专用：闭合行在 body 中的下标（含）。 */
	endIndex?: number;
	bodyLines?: string[];
}

interface JourneyLayout {
	eol: string;
	finalNewline: boolean;
	leading: string[];
	keywordRaw: string;
	keywordIndex: number;
	body: string[];
	header: HeaderSlot[];
	headerEnd: number;
	nodes: Map<number, JourneySection | JourneyTask>;
}

const layouts = new WeakMap<JourneyDoc, JourneyLayout>();

function isCommentOrBlank(raw: string): boolean {
	const trimmed = raw.trim();
	return trimmed === "" || trimmed.startsWith("%") || trimmed.startsWith("#");
}

function leadingEnd(lines: string[]): number {
	let i = 0;
	const skip = (): void => {
		while (i < lines.length && isCommentOrBlank(lines[i])) i += 1;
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

/** 行尾 # 注释属于原行，改字段时原样接回去。 */
function splitComment(raw: string): { code: string; suffix: string } {
	const hash = raw.indexOf("#");
	let cut = hash >= 0 ? hash : raw.length;
	while (cut > 0 && (raw[cut - 1] === " " || raw[cut - 1] === "\t")) cut -= 1;
	return { code: raw.slice(0, cut), suffix: raw.slice(cut) };
}

function lineOf(layout: JourneyLayout, bodyIndex: number): number {
	return layout.keywordIndex + bodyIndex + 2;
}

function fail(layout: JourneyLayout, bodyIndex: number, detail: string): never {
	const raw = layout.body[bodyIndex] ?? "";
	throw new JourneyUnsupportedError(
		t("这个用户旅程暂不支持结构化编辑：{0}，请直接编辑源码。", detail),
		lineOf(layout, bodyIndex),
		raw.trim(),
	);
}

function safeText(value: string, what: string, allowColon = false): string {
	const text = value.trim();
	if (!text) throw new Error(what + t("不能为空。"));
	if (allowColon ? /[#;]/.test(text) : /[:#;]/.test(text)) {
		throw new Error(what + (allowColon ? t("不能包含井号或分号。") : t("不能包含英文冒号、井号或分号。")));
	}
	return text;
}

function scoreOf(raw: string): JourneyScore {
	if (!/^[1-5]$/.test(raw)) throw new Error(t("评分必须是 1–5 的整数。"));
	return Number(raw) as JourneyScore;
}

function parseTitle(layout: JourneyLayout, bodyIndex: number): HeaderSlot {
	const raw = layout.body[bodyIndex];
	const { code, suffix } = splitComment(raw);
	const match = code.match(/^(\s*)title\b\s+(.*?)\s*$/i);
	if (!match || !match[2].trim()) fail(layout, bodyIndex, t("title 行没有标题文字"));
	return {
		kind: "title",
		raw,
		indent: match[1],
		bodyIndex,
		line: lineOf(layout, bodyIndex),
		value: match[2].trim(),
		suffix,
	};
}

function parseAccTitle(layout: JourneyLayout, bodyIndex: number): HeaderSlot {
	const raw = layout.body[bodyIndex];
	const { code, suffix } = splitComment(raw);
	const match = code.match(/^(\s*)accTitle\s*:\s*(.*?)\s*$/i);
	if (!match) fail(layout, bodyIndex, t("accTitle 行格式不正确"));
	return {
		kind: "accTitle",
		raw,
		indent: match[1],
		bodyIndex,
		line: lineOf(layout, bodyIndex),
		value: match[2].trim(),
		suffix,
	};
}

function parseAccDescr(layout: JourneyLayout, bodyIndex: number): HeaderSlot {
	const raw = layout.body[bodyIndex];
	const { code, suffix } = splitComment(raw);
	const single = code.match(/^(\s*)accDescr\s*:\s*(.*?)\s*$/i);
	if (single) {
		return {
			kind: "accDescrLine",
			raw,
			indent: single[1],
			bodyIndex,
			line: lineOf(layout, bodyIndex),
			value: single[2].trim(),
			suffix,
		};
	}
	if (!/^\s*accDescr\s*\{\s*$/i.test(code)) fail(layout, bodyIndex, t("accDescr 行格式不正确"));
	const bodyLines: string[] = [];
	let close = bodyIndex + 1;
	while (close < layout.body.length && !/^\s*\}\s*$/.test(layout.body[close])) {
		if (layout.body[close].includes("}")) fail(layout, close, t("accDescr 块里出现了无法安全解析的右花括号"));
		bodyLines.push(layout.body[close]);
		close += 1;
	}
	if (close >= layout.body.length) fail(layout, bodyIndex, t("accDescr 块没有闭合的右花括号"));
	return {
		kind: "accDescrBlock",
		raw,
		indent: code.match(/^\s*/)?.[0] ?? "",
		bodyIndex,
		line: lineOf(layout, bodyIndex),
		value: bodyLines.map((line) => line.replace(/^\s+/, "")).join("\n"),
		suffix: "",
		endIndex: close,
		bodyLines,
	};
}

function parseSection(layout: JourneyLayout, bodyIndex: number, id: string): JourneySection {
	const raw = layout.body[bodyIndex];
	const { code, suffix } = splitComment(raw);
	const match = code.match(/^(\s*)section\s+(.+?)\s*$/i);
	if (!match || !match[2].trim()) fail(layout, bodyIndex, t("section 行没有分段名"));
	const name = match[2].trim();
	if (/[:#;]/.test(name)) fail(layout, bodyIndex, t("分段名里不能有英文冒号、井号或分号"));
	return {
		id,
		name,
		raw,
		indent: match[1],
		suffix,
		line: lineOf(layout, bodyIndex),
		bodyIndex,
	};
}

function parseTask(layout: JourneyLayout, bodyIndex: number, id: string, sectionId: string | null): JourneyTask {
	const raw = layout.body[bodyIndex];
	const { code, suffix } = splitComment(raw);
	const colon = code.indexOf(":");
	if (colon < 0) fail(layout, bodyIndex, t("任务行缺少第一个冒号"));
	const name = code.slice(0, colon).trim();
	if (!name) fail(layout, bodyIndex, t("任务名不能为空"));
	if (/[:#;]/.test(name)) fail(layout, bodyIndex, t("任务名里不能有英文冒号、井号或分号"));
	const rest = code.slice(colon + 1);
	const second = rest.indexOf(":");
	if (second >= 0 && rest.slice(second + 1).includes(":")) {
		fail(layout, bodyIndex, t("任务行有多个冒号，Pele 只会保留第二段参与者"));
	}
	const scoreText = (second >= 0 ? rest.slice(0, second) : rest).trim();
	let score: JourneyScore;
	try {
		score = scoreOf(scoreText);
	} catch {
		fail(layout, bodyIndex, t("评分 {0} 不是 1–5 的整数", scoreText || t("（空）")));
	}
	const actorText = second >= 0 ? rest.slice(second + 1).trim() : "";
	if (actorText.includes(";")) fail(layout, bodyIndex, t("参与者里不能有分号"));
	const actors = actorText
		.split(",")
		.map((actor) => actor.trim())
		.filter((actor) => actor !== "");
	if (actorText && actors.length === 0) fail(layout, bodyIndex, t("参与者不能为空"));
	return {
		id,
		sectionId,
		name,
		score,
		actors,
		raw,
		indent: code.match(/^\s*/)?.[0] ?? "",
		suffix,
		line: lineOf(layout, bodyIndex),
		bodyIndex,
		blockStart: attachedCommentStart(layout, bodyIndex),
	};
}

/** 紧贴任务上方、无空行隔断的连续 %% 注释属于这个任务。 */
function attachedCommentStart(layout: JourneyLayout, bodyIndex: number): number {
	let start = bodyIndex;
	while (start > 0 && /^\s*%%/.test(layout.body[start - 1])) start -= 1;
	return start;
}

/**
 * 解析一块不含围栏的 journey 源码；不支持的写法抛 JourneyUnsupportedError。
 */
export function parseJourney(source: string): JourneyDoc {
	const lines = source.split(/\r?\n/);
	const crlf = (source.match(/\r\n/g) ?? []).length;
	const lf = (source.match(/\n/g) ?? []).length;
	if (crlf > 0 && lf > crlf) {
		throw new JourneyUnsupportedError(
			t("这个用户旅程混用了 CRLF 与 LF 行尾，暂不支持结构化编辑，请直接编辑源码。"),
			1,
			lines[0]?.trim() ?? "",
		);
	}
	const eol = crlf > 0 ? "\r\n" : "\n";
	const finalNewline = /\r?\n$/.test(source);
	const start = leadingEnd(lines);
	if (start >= lines.length) {
		throw new JourneyUnsupportedError(t("这个代码块不是用户旅程（缺少 journey 行）。"), 1, "");
	}
	const keywordRaw = lines[start];
	if (!/^\s*journey\s*$/i.test(keywordRaw)) {
		throw new JourneyUnsupportedError(
			t("这个代码块不是用户旅程（首行不是 journey）。"),
			start + 1,
			keywordRaw.trim(),
		);
	}
	const layout: JourneyLayout = {
		eol,
		finalNewline,
		leading: lines.slice(0, start),
		keywordRaw,
		keywordIndex: start,
		body: lines.slice(start + 1),
		header: [],
		headerEnd: 0,
		nodes: new Map(),
	};
	const doc: JourneyDoc = {
		source,
		eol,
		finalNewline,
		leading: layout.leading,
		keywordRaw,
		keywordLine: start + 1,
		title: "",
		accTitle: "",
		accDescr: "",
		sections: [],
		tasks: [],
	};
	const headerSeen = new Set<string>();
	let inBody = false;
	let currentSectionId: string | null = null;
	let sectionSeq = 0;
	let taskSeq = 0;
	let index = 0;
	while (index < layout.body.length) {
		const raw = layout.body[index];
		if (isCommentOrBlank(raw)) {
			index += 1;
			continue;
		}
		const trimmed = raw.trim();
		const isHeader = /^(?:title\b|accTitle\b|accDescr\b)/i.test(trimmed);
		if (!inBody && isHeader) {
			const kind = /^title\b/i.test(trimmed)
				? "title"
				: /^accTitle\b/i.test(trimmed)
					? "accTitle"
					: "accDescr";
			if (headerSeen.has(kind)) fail(layout, index, t("同一种头部指令出现了多次"));
			headerSeen.add(kind);
			const slot = kind === "title"
				? parseTitle(layout, index)
				: kind === "accTitle"
					? parseAccTitle(layout, index)
					: parseAccDescr(layout, index);
			layout.header.push(slot);
			layout.headerEnd = (slot.endIndex ?? index) + 1;
			if (slot.kind === "title") doc.title = slot.value;
			if (slot.kind === "accTitle") doc.accTitle = slot.value;
			if (slot.kind === "accDescrLine" || slot.kind === "accDescrBlock") doc.accDescr = slot.value;
			index = slot.kind === "accDescrBlock" ? (slot.endIndex ?? index) + 1 : index + 1;
			continue;
		}
		if (!inBody) {
			if (!/^section\b/i.test(trimmed) && !/^[^:]+\s*:/.test(trimmed)) {
				fail(layout, index, t("无法识别的行"));
			}
			inBody = true;
		}
		if (/^section\b/i.test(trimmed)) {
			sectionSeq += 1;
			const section = parseSection(layout, index, "s" + sectionSeq);
			layout.nodes.set(index, section);
			doc.sections.push(section);
			currentSectionId = section.id;
			index += 1;
			continue;
		}
		if (trimmed.includes(":")) {
			taskSeq += 1;
			const task = parseTask(layout, index, "t" + taskSeq, currentSectionId);
			layout.nodes.set(index, task);
			doc.tasks.push(task);
			index += 1;
			continue;
		}
		fail(layout, index, t("无法识别的行"));
	}
	layouts.set(doc, layout);
	return doc;
}

export function journeyDraft(doc: JourneyDoc): JourneyDraft {
	return {
		title: doc.title,
		accTitle: doc.accTitle,
		accDescr: doc.accDescr,
		sections: doc.sections.map((section) => ({ id: section.id, name: section.name })),
		tasks: doc.tasks.map((task) => ({
			id: task.id,
			sectionId: task.sectionId,
			name: task.name,
			score: task.score,
			actors: [...task.actors],
		})),
	};
}

export function cloneJourneyDraft(draft: JourneyDraft): JourneyDraft {
	return JSON.parse(JSON.stringify(draft)) as JourneyDraft;
}

export function journeyDraftEqual(a: JourneyDraft, b: JourneyDraft): boolean {
	return JSON.stringify(a) === JSON.stringify(b);
}

export function journeySummary(draft: JourneyDraft): { sections: number; tasks: number } {
	return { sections: draft.sections.length, tasks: draft.tasks.length };
}

/** 某个分段（null 表示未分段）里按草稿顺序排列的任务。 */
export function journeyTasksOf(draft: JourneyDraft, sectionId: string | null): JourneyDraftTask[] {
	return draft.tasks.filter((task) => task.sectionId === sectionId);
}

/**
 * 把任务移动到目标分段的目标序号；目标序号是移除该任务后的段内位置。
 * 返回新草稿，调用方负责记录一次历史。
 */
export function moveJourneyTask(
	draft: JourneyDraft,
	taskId: string,
	targetSectionId: string | null,
	targetIndex: number,
): JourneyDraft {
	const source = draft.tasks.find((task) => task.id === taskId);
	if (!source) return cloneJourneyDraft(draft);
	if (targetSectionId !== null && !draft.sections.some((section) => section.id === targetSectionId)) {
		return cloneJourneyDraft(draft);
	}
	const next = cloneJourneyDraft(draft);
	const task = next.tasks.find((item) => item.id === taskId);
	if (!task) return next;
	next.tasks = next.tasks.filter((item) => item.id !== taskId);
	const siblings = next.tasks.filter((item) => item.sectionId === targetSectionId);
	const at = Math.max(0, Math.min(targetIndex, siblings.length));
	const anchor = siblings[at]?.id ?? null;
	task.sectionId = targetSectionId;
	if (anchor === null) {
		next.tasks.push(task);
		return next;
	}
	const out: JourneyDraftTask[] = [];
	let inserted = false;
	for (const item of next.tasks) {
		if (item.id === anchor) {
			out.push(task);
			inserted = true;
		}
		out.push(item);
	}
	if (!inserted) out.push(task);
	next.tasks = out;
	return next;
}

/**
 * 删除分段：任务按原顺序并入前一分段；删除首个分段时并入未分段。
 * 这是界面、画布和源码写回共用的唯一规则。
 */
export function deleteJourneySection(draft: JourneyDraft, sectionId: string): JourneyDraft {
	const at = draft.sections.findIndex((section) => section.id === sectionId);
	if (at < 0) return cloneJourneyDraft(draft);
	const previous = at > 0 ? draft.sections[at - 1].id : null;
	const next = cloneJourneyDraft(draft);
	next.sections = next.sections.filter((section) => section.id !== sectionId);
	for (const task of next.tasks) {
		if (task.sectionId === sectionId) task.sectionId = previous;
	}
	return next;
}

export function validateJourneyDraft(draft: JourneyDraft): JourneyIssue[] {
	const issues: JourneyIssue[] = [];
	if (draft.title.trim()) {
		try {
			safeText(draft.title, t("标题"), true);
		} catch (error) {
			issues.push({ message: messageOf(error) });
		}
	}
	if (/[#;]/.test(draft.accTitle)) issues.push({ message: t("无障碍标题不能包含井号或分号。") });
	if (draft.accDescr.includes("}")) issues.push({ message: t("无障碍描述里不能出现右花括号。") });
	for (const section of draft.sections) {
		try {
			safeText(section.name, t("分段名"));
		} catch (error) {
			issues.push({ sectionId: section.id, message: messageOf(error) });
		}
	}
	for (const task of draft.tasks) {
		try {
			safeText(task.name, t("任务名"));
		} catch (error) {
			issues.push({ taskId: task.id, message: messageOf(error) });
		}
		if (![1, 2, 3, 4, 5].includes(task.score)) {
			issues.push({ taskId: task.id, message: t("评分必须是 1–5 的整数。") });
		}
		for (const actor of task.actors) {
			try {
				safeText(actor, t("参与者"));
			} catch (error) {
				issues.push({ taskId: task.id, message: messageOf(error) });
			}
		}
	}
	return issues;
}

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function taskLine(task: JourneyDraftTask, indent: string, suffix: string): string {
	const actors = task.actors.length > 0 ? ": " + task.actors.join(", ") : "";
	return indent + task.name + ": " + task.score + actors + suffix;
}

function sectionLine(section: JourneyDraftSection, indent: string, suffix: string): string {
	return indent + "section " + section.name + suffix;
}

function headerLine(slot: HeaderSlot, value: string): string {
	if (slot.kind === "title") return slot.indent + "title " + value + slot.suffix;
	if (slot.kind === "accTitle") return slot.indent + "accTitle: " + value + slot.suffix;
	if (slot.kind === "accDescrLine") return slot.indent + "accDescr: " + value + slot.suffix;
	return slot.indent + "accDescr {";
}

function accDescrBlockLines(slot: HeaderSlot, value: string): string[] {
	const lines = value.split(/\r?\n/);
	const out = [slot.indent + "accDescr {"];
	for (const line of lines) out.push(slot.indent + "  " + line.replace(/^\s+/, ""));
	out.push(slot.indent + "}");
	return out;
}

/**
 * 把草稿写回源码；未修改返回原文，修改只替换目标行/块。
 *
 * 结构变化（同段排序、跨段移动、删除分段）不能靠 indexOf(raw) 原地替换：
 * 任务块以「紧贴上方的 %% 注释 + 任务行」为单位移动，未移动的行逐字节保留。
 * 模型验收以保存后重新解析的结果为准。
 */
export function serializeJourney(doc: JourneyDoc, draft: JourneyDraft): string {
	const layout = layouts.get(doc);
	if (!layout) return doc.source;
	if (journeyDraftEqual(draft, journeyDraft(doc))) return doc.source;

	const draftSections = new Map(draft.sections.map((section) => [section.id, section]));
	const originalSections = new Map(doc.sections.map((section) => [section.id, section]));
	const originalTasks = new Map(doc.tasks.map((task) => [task.id, task]));
	const draftTasks = new Map(draft.tasks.map((task) => [task.id, task]));

	// 删除分段后，残留的草稿任务按源码顺序并入前一个仍存在的分段；
	// 首个分段被删时并入未分段。这样草稿语义和源码语义不会分叉。
	const effectiveSectionId = (task: JourneyDraftTask): string | null => {
		if (task.sectionId === null) return null;
		if (draftSections.has(task.sectionId)) return task.sectionId;
		const original = originalTasks.get(task.id);
		if (!original || original.sectionId === null) return null;
		const at = doc.sections.findIndex((section) => section.id === original.sectionId);
		for (let index = at - 1; index >= 0; index -= 1) {
			const candidate = doc.sections[index];
			if (draftSections.has(candidate.id)) return candidate.id;
		}
		return null;
	};

	const newSectionIndent = doc.sections[0]?.indent || layout.header[0]?.indent || "    ";
	const indentFor = (task: JourneyDraftTask): string => {
		const original = originalTasks.get(task.id);
		const target = effectiveSectionId(task);
		if (original && original.sectionId === target) return original.indent;
		if (target) {
			const sibling = doc.tasks.find((item) => item.sectionId === target);
			if (sibling) return sibling.indent;
			return (originalSections.get(target)?.indent ?? newSectionIndent) + "  ";
		}
		const unfiled = doc.tasks.find((item) => item.sectionId === null);
		return unfiled?.indent ?? doc.sections[0]?.indent ?? "    ";
	};

	const reindent = (raw: string, indent: string): string => indent + raw.replace(/^\s*/, "");

	const blockFor = (task: JourneyDraftTask): string[] => {
		const original = originalTasks.get(task.id);
		const target = effectiveSectionId(task);
		const indent = indentFor(task);
		if (!original) return [taskLine(task, indent, "")];
		const moved = original.sectionId !== target;
		const changed = task.name !== original.name
			|| task.score !== original.score
			|| !sameActors(task.actors, original.actors);
		const line = changed
			? taskLine(task, indent, original.suffix)
			: moved
				? reindent(original.raw, indent)
				: original.raw;
		const out: string[] = [];
		for (let index = original.blockStart; index < original.bodyIndex; index += 1) {
			out.push(moved ? reindent(layout.body[index], indent) : layout.body[index]);
		}
		out.push(line);
		return out;
	};

	const groupOf = (task: JourneyDraftTask): string | null => effectiveSectionId(task);
	const desiredByGroup = new Map<string | null, JourneyDraftTask[]>();
	for (const task of draft.tasks) {
		const key = groupOf(task);
		const list = desiredByGroup.get(key) ?? [];
		list.push(task);
		desiredByGroup.set(key, list);
	}
	const slotsByGroup = new Map<string | null, JourneyTask[]>();
	for (const task of doc.tasks) {
		const list = slotsByGroup.get(task.sectionId) ?? [];
		list.push(task);
		slotsByGroup.set(task.sectionId, list);
	}

	const assignments = new Map<number, JourneyDraftTask>();
	const after = new Map<number, string[]>();
	const before = new Map<number, string[]>();
	const append: string[] = [];
	const addAfter = (at: number, lines: string[]): void => {
		const list = after.get(at) ?? [];
		list.push(...lines);
		after.set(at, list);
	};
	const addBefore = (at: number, lines: string[], prepend = false): void => {
		const list = before.get(at) ?? [];
		if (prepend) list.unshift(...lines);
		else list.push(...lines);
		before.set(at, list);
	};
	const consumed = new Set<string | null>();

	for (const [key, slots] of slotsByGroup) {
		const desired = desiredByGroup.get(key) ?? [];
		const count = Math.min(slots.length, desired.length);
		for (let index = 0; index < count; index += 1) {
			assignments.set(slots[index].blockStart, desired[index]);
		}
		const extras = desired.slice(slots.length);
		if (extras.length > 0) addAfter(slots[slots.length - 1].bodyIndex, extras.flatMap(blockFor));
		consumed.add(key);
	}

	// 已有但原本没有任务的 section，以及未分段区，需要显式锚点。
	for (const [key, desired] of desiredByGroup) {
		if (consumed.has(key) || desired.length === 0) continue;
		if (key === null) {
			addBefore(layout.headerEnd, desired.flatMap(blockFor));
			continue;
		}
		const section = originalSections.get(key);
		if (section) addAfter(section.bodyIndex, desired.flatMap(blockFor));
	}

	const deleted = new Set<number>();
	const replacements = new Map<number, string[]>();

	// 头部指令的局部替换/删除。
	const headerByKind = new Map<string, HeaderSlot>();
	for (const slot of layout.header) {
		headerByKind.set(slot.kind === "accDescrBlock" || slot.kind === "accDescrLine" ? "accDescr" : slot.kind, slot);
	}
	for (const slot of layout.header) {
		const value = slot.kind === "accDescrBlock" || slot.kind === "accDescrLine"
			? draft.accDescr
			: slot.kind === "title"
				? draft.title
				: draft.accTitle;
		const original = slot.kind === "accDescrBlock" || slot.kind === "accDescrLine"
			? doc.accDescr
			: slot.kind === "title"
				? doc.title
				: doc.accTitle;
		if (value === original) continue;
		if (!value) {
			deleted.add(slot.bodyIndex);
			if (slot.kind === "accDescrBlock" && slot.endIndex !== undefined) {
				for (let index = slot.bodyIndex + 1; index <= slot.endIndex; index += 1) deleted.add(index);
			}
			continue;
		}
		if ((slot.kind === "accDescrBlock" || slot.kind === "accDescrLine") && value.includes("\n")) {
			replacements.set(slot.bodyIndex, accDescrBlockLines(slot, value));
			if (slot.endIndex !== undefined) {
				for (let index = slot.bodyIndex + 1; index <= slot.endIndex; index += 1) deleted.add(index);
			}
		} else if (slot.kind === "accDescrBlock") {
			replacements.set(slot.bodyIndex, [slot.indent + "accDescr: " + value + slot.suffix]);
			if (slot.endIndex !== undefined) {
				for (let index = slot.bodyIndex + 1; index <= slot.endIndex; index += 1) deleted.add(index);
			}
		} else {
			replacements.set(slot.bodyIndex, [headerLine(slot, value)]);
		}
	}

	// 删除分段只删分段头；任务块由 effectiveSectionId 重新归组。
	for (const section of doc.sections) {
		if (!draftSections.has(section.id)) deleted.add(section.bodyIndex);
	}
	// 重命名分段保留原缩进和行尾注释。
	for (const section of doc.sections) {
		const next = draftSections.get(section.id);
		if (!next || next.name === section.name) continue;
		replacements.set(section.bodyIndex, [sectionLine(next, section.indent, section.suffix)]);
	}

	// 新增 header 插在已有 header 之后。
	const headerIndent = doc.sections[0]?.indent ?? layout.header[0]?.indent ?? "    ";
	const headerInsert: string[] = [];
	if (!headerByKind.has("title") && draft.title) headerInsert.push(headerIndent + "title " + draft.title);
	if (!headerByKind.has("accTitle") && draft.accTitle) headerInsert.push(headerIndent + "accTitle: " + draft.accTitle);
	if (!headerByKind.has("accDescr") && draft.accDescr) {
		if (draft.accDescr.includes("\n")) {
			headerInsert.push(...accDescrBlockLines({
				kind: "accDescrBlock",
				raw: "",
				indent: headerIndent,
				bodyIndex: -1,
				line: 0,
				value: "",
				suffix: "",
			}, draft.accDescr));
		} else {
			headerInsert.push(headerIndent + "accDescr: " + draft.accDescr);
		}
	}
	if (headerInsert.length > 0) addBefore(layout.headerEnd, headerInsert, true);

	// 新增分段追加在正文末尾，并带上它自己的任务。
	const newSections = draft.sections.filter((section) => !originalSections.has(section.id));
	if (newSections.length > 0) {
		for (const section of newSections) {
			append.push(sectionLine(section, newSectionIndent, ""));
			for (const task of draft.tasks) {
				if (effectiveSectionId(task) === section.id) append.push(...blockFor(task));
			}
		}
	}

	const nodeAt = layout.nodes;
	const taskBlockAt = new Map<number, JourneyTask>();
	for (const task of doc.tasks) taskBlockAt.set(task.blockStart, task);

	const bodyOut: string[] = [];
	let index = 0;
	while (index < layout.body.length) {
		const pendingBefore = before.get(index);
		if (pendingBefore) bodyOut.push(...pendingBefore);

		const block = taskBlockAt.get(index);
		if (block) {
			const assigned = assignments.get(index);
			if (assigned) bodyOut.push(...blockFor(assigned));
			const stop = block.bodyIndex;
			const pendingAfter = after.get(stop);
			if (pendingAfter) bodyOut.push(...pendingAfter);
			index = stop + 1;
			continue;
		}

		if (!deleted.has(index)) {
			const replacement = replacements.get(index);
			if (replacement) bodyOut.push(...replacement);
			else bodyOut.push(layout.body[index]);
		} else {
			const replacement = replacements.get(index);
			if (replacement) bodyOut.push(...replacement);
		}
		const pendingAfter = after.get(index);
		if (pendingAfter) bodyOut.push(...pendingAfter);
		index += 1;
	}

	const tailBefore = before.get(layout.body.length);
	if (tailBefore) bodyOut.push(...tailBefore);
	bodyOut.push(...append);

	const joined = [...doc.leading, doc.keywordRaw, ...bodyOut].join(doc.eol);
	return joined + (doc.finalNewline && !joined.endsWith(doc.eol) ? doc.eol : "");
}

function sameActors(a: string[], b: string[]): boolean {
	return a.length === b.length && a.every((value, index) => value === b[index]);
}


export function journeyLineCount(doc: JourneyDoc): number {
	const layout = layouts.get(doc);
	return layout ? layout.body.length + 1 : 1;
}
