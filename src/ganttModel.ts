import { t } from "./i18n";
import { diagramPrologue } from "./yamlBlock";

export class GanttUnsupportedError extends Error {
	constructor(
		readonly reason: string,
		readonly line: number,
		readonly text: string,
	) {
		super(reason);
		this.name = "GanttUnsupportedError";
	}
}

export const GANTT_TAGS = ["crit", "done", "active", "milestone", "vert"] as const;
export type GanttTag = typeof GANTT_TAGS[number];

const DIRECTIVES = [
	"title", "dateFormat", "axisFormat", "excludes", "includes", "todayMarker",
	"tickInterval", "weekday", "weekend", "inclusiveEndDates", "topAxis", "accTitle", "accDescr",
] as const;
export type GanttDirective = typeof DIRECTIVES[number];

interface Span {
	readonly start: number;
	readonly end: number;
	readonly text: string;
}

interface SourceLine {
	readonly uid: string;
	readonly raw: string;
	readonly eol: string;
}

interface DirectiveLocation {
	readonly index: number;
	readonly endIndex: number;
	readonly value: Span;
	readonly block: boolean;
}

export interface GanttSection {
	readonly uid: string;
	readonly name: string;
	readonly line: number;
}

export type GanttStart =
	| { readonly kind: "date"; readonly value: string }
	| { readonly kind: "after"; readonly ids: readonly string[] }
	| { readonly kind: "implicit" };

export type GanttEnd = { readonly kind: "date" | "duration"; readonly value: string };

export interface GanttTask {
	readonly uid: string;
	readonly line: number;
	readonly name: string;
	readonly sectionUid: string | null;
	readonly explicitId: string | null;
	readonly id: string;
	readonly tags: readonly GanttTag[];
	readonly start: GanttStart;
	readonly end: GanttEnd;
	/** The effective predecessors, including the previous row for an implicit start. */
	readonly predecessorUids: readonly string[];
	readonly drag: { readonly shift: boolean; readonly resizeEnd: boolean; readonly reason: string | null };
}

export interface GanttDoc {
	readonly dateFormat: string;
	readonly directives: Readonly<Partial<Record<GanttDirective, string>>>;
	readonly sections: readonly GanttSection[];
	readonly tasks: readonly GanttTask[];
}

interface TaskLocation {
	readonly index: number;
	readonly name: Span;
	readonly tags: readonly (Span & { readonly text: GanttTag })[];
	readonly id: Span | null;
	readonly start: Span | null;
	readonly refs: readonly Span[];
	readonly end: Span;
}

interface SourceLayout {
	readonly lines: readonly SourceLine[];
	readonly header: number;
	readonly directives: ReadonlyMap<GanttDirective, DirectiveLocation>;
	readonly tasks: ReadonlyMap<string, TaskLocation>;
}

const layouts = new WeakMap<GanttDoc, SourceLayout>();
const DURATION = /^\d+(?:\.\d+)?(?:ms|[smhdwMy])$/;
const ID = /^[\w-]+$/;
const FLAGS = new Set<GanttDirective>(["inclusiveEndDates", "topAxis"]);
const CALENDAR = ["excludes", "includes", "inclusiveEndDates"] as const;

function fail(lines: readonly SourceLine[], index: number, reason: string): never {
	throw new GanttUnsupportedError(reason, index + 1, lines[index]?.raw.trim() ?? "");
}

function span(raw: string, start: number, end: number): Span {
	const fragment = raw.slice(start, end);
	const left = start + fragment.length - fragment.trimStart().length;
	const text = fragment.trim();
	return { start: left, end: left + text.length, text };
}

function readLines(source: string): SourceLine[] {
	const lines: SourceLine[] = [];
	for (const [, raw, eol] of source.matchAll(/([^\r\n]*)(\r\n|\n|\r|$)/g)) {
		if (raw || eol) lines.push({ uid: String(lines.length), raw, eol });
	}
	return lines;
}

function validIsoDate(value: string): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
	const date = new Date(value + "T00:00:00Z");
	return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

function dateToken(value: string, format: string): boolean {
	if (format === "X" || format === "x") return /^\d+$/.test(value) && Number.isFinite(+new Date(Number(value)));
	if (format === "YYYY-MM-DD") return validIsoDate(value);
	if (format === "YYYY") return /^\d{4}$/.test(value);
	if (format === "YYYY-MM-DD HH:mm") {
		return validIsoDate(value.slice(0, 10)) && /^ (?:[01]\d|2[0-3]):[0-5]\d$/.test(value.slice(10));
	}
	if (format === "HH:mm") return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
	if (format === "HH:mm:ss") return /^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(value);
	return false;
}

function dragCapability(start: GanttStart, end: GanttEnd, format: string, directives: GanttDoc["directives"]): GanttTask["drag"] {
	if (format !== "YYYY-MM-DD") return { shift: false, resizeEnd: false, reason: t("此日期格式需要在字段中编辑。") };
	if (CALENDAR.some((key) => directives[key] !== undefined)) {
		return { shift: false, resizeEnd: false, reason: t("排除、包含或包含结束日的日历需要在字段中编辑。") };
	}
	if (end.kind === "duration" && !/^\d+[dw]$/.test(end.value)) {
		return { shift: false, resizeEnd: false, reason: t("非整天或整周的工期需要在字段中编辑。") };
	}
	if (start.kind !== "date") {
		return { shift: false, resizeEnd: end.kind === "duration", reason: t("起点由前序任务决定。") };
	}
	return { shift: true, resizeEnd: true, reason: null };
}

function readTask(
	lines: readonly SourceLine[],
	index: number,
	sectionUid: string | null,
	format: string,
	directives: GanttDoc["directives"],
	autoId: number,
): { task: GanttTask; location: TaskLocation } {
	const { raw, uid } = lines[index]!;
	const colon = raw.indexOf(":");
	if (colon < 0 || /[;{}]/.test(raw) || /[#]/.test(raw.slice(colon + 1))) {
		fail(lines, index, t("未知指令或不支持的任务行格式。"));
	}
	const name = span(raw, 0, colon);
	if (!name.text || /^%|^\d{4}-\d{2}-\d{2}\b/.test(name.text)) fail(lines, index, t("无法安全识别任务名称。"));
	let fieldOffset = colon + 1;
	const fields = raw.slice(fieldOffset).split(",").map((piece) => {
		const start = fieldOffset;
		fieldOffset += piece.length + 1;
		return span(raw, start, start + piece.length);
	});
	const tags: (Span & { text: GanttTag })[] = [];
	while (fields.length && isTag(fields[0]!.text)) {
		const field = fields.shift()!;
		const text = field.text as GanttTag;
		if (tags.some((tag) => tag.text === text)) fail(lines, index, t("任务状态标签重复。"));
		tags.push({ ...field, text });
	}
	if (fields.length < 1 || fields.length > 3 || fields.some((field) => !field.text)) {
		fail(lines, index, t("任务字段应为结束日期或工期、起止两项，或 ID 与起止三项。"));
	}
	const id = fields.length === 3 ? fields[0]! : null;
	if (id && !ID.test(id.text)) fail(lines, index, t("任务 ID 含有无法安全引用的字符。"));
	const begin = fields.length >= 2 ? fields[fields.length - 2]! : null;
	const finish = fields[fields.length - 1]!;
	let start: GanttStart = { kind: "implicit" };
	const refs: Span[] = [];
	if (begin) {
		const after = /^after[ \t]+([\w-]+(?: +[\w-]+)*)$/.exec(begin.text);
		if (after) {
			const offset = begin.start + begin.text.length - after[1]!.length;
			for (const match of after[1]!.matchAll(/[\w-]+/g)) {
				const left = offset + match.index!;
				refs.push({ start: left, end: left + match[0].length, text: match[0] });
			}
			start = { kind: "after", ids: refs.map((ref) => ref.text) };
		} else if (dateToken(begin.text, format) && !/^after\b/i.test(begin.text)) {
			start = { kind: "date", value: begin.text };
		} else fail(lines, index, t("起点必须是日期或 after <任务 ID>。"));
	}
	let kind: GanttEnd["kind"];
	if (DURATION.test(finish.text)) kind = "duration";
	else if (!/^until\b/i.test(finish.text) && dateToken(finish.text, format)) kind = "date";
	else fail(lines, index, t("终点必须是结束日期或工期，例如 3d 或 2w。"));
	const end = { kind, value: finish.text };
	const explicitId = id?.text ?? null;
	return {
		task: {
			uid, name: name.text, sectionUid, explicitId, id: explicitId ?? "task" + autoId, tags: tags.map((tag) => tag.text),
			line: index + 1, start, end, predecessorUids: [], drag: dragCapability(start, end, format, directives),
		},
		location: { index, name, tags, id, start: begin, refs, end: finish },
	};
}

function isTag(value: string): value is GanttTag {
	return (GANTT_TAGS as readonly string[]).includes(value);
}

function linkTasks(lines: readonly SourceLine[], tasks: readonly GanttTask[]): GanttTask[] {
	const byId = new Map<string, GanttTask>();
	for (const task of tasks) {
		if (byId.has(task.id)) fail(lines, task.line - 1, t("任务 ID 重复：{0}", task.id));
		byId.set(task.id, task);
	}
	const linked = tasks.map((task, index) => {
		const ids = task.start.kind === "after" ? task.start.ids : [];
		const refs = ids.map((id) => {
			const target = byId.get(id);
			if (!target) fail(lines, task.line - 1, t("任务「{0}」引用了不存在的 ID：{1}", task.name, id));
			return target.uid;
		});
		if (task.start.kind === "implicit" && index > 0) refs.push(tasks[index - 1]!.uid);
		return { ...task, predecessorUids: refs };
	});

	const byUid = new Map(linked.map((task) => [task.uid, task]));
	const done = new Set<string>();
	for (const task of linked) {
		if (done.has(task.uid)) continue;
		const pending = [{ task, edge: 0 }];
		const active = new Set([task.uid]);
		while (pending.length) {
			const frame = pending[pending.length - 1]!;
			const target = frame.task.predecessorUids[frame.edge++];
			if (target === undefined) {
				pending.pop();
				active.delete(frame.task.uid);
				done.add(frame.task.uid);
			} else if (active.has(target)) {
				fail(lines, frame.task.line - 1, t("任务「{0}」的依赖形成环。", frame.task.name));
			} else if (!done.has(target)) {
				pending.push({ task: byUid.get(target)!, edge: 0 });
				active.add(target);
			}
		}
	}
	return linked;
}

function directiveKey(raw: string): GanttDirective | undefined {
	const word = /^\s*([a-zA-Z]+)\b/.exec(raw)?.[1]?.toLowerCase();
	return DIRECTIVES.find((key) => key.toLowerCase() === word);
}

function readDirective(lines: readonly SourceLine[], index: number, key: GanttDirective): DirectiveLocation {
	const raw = lines[index]!.raw;
	const offset = raw.search(/\S/) + key.length;
	if (FLAGS.has(key)) {
		if (raw.slice(offset).trim()) fail(lines, index, t("{0} 指令格式不受支持。", key));
		return { index, endIndex: index, value: span(raw, offset, offset), block: false };
	}
	const acc = key === "accTitle" || key === "accDescr";
	const suffix = raw.slice(offset);
	if (key === "accDescr" && /^\s*\{\s*$/.test(suffix)) {
		const body: string[] = [];
		for (let at = index + 1; at < lines.length; at += 1) {
			const line = lines[at]!.raw;
			if (/^\s*\}\s*$/.test(line)) {
				return { index, endIndex: at, value: { start: offset, end: raw.length, text: body.join("\n") }, block: true };
			}
			if (/[{}]/.test(line)) fail(lines, at, t("accDescr 块中的花括号边界不明确。"));
			body.push(line.trim());
		}
		fail(lines, index, t("accDescr 块缺少独立闭合行。"));
	}
	const separator = (acc ? /^\s*:\s*/ : /^\s+/).exec(suffix);
	if (!separator) fail(lines, index, t("{0} 指令格式不受支持。", key));
	const value = span(raw, offset + separator[0].length, raw.length);
	if ((!value.text && !acc) || (!acc && key !== "title" && /;/.test(value.text))) {
		fail(lines, index, t("{0} 指令值不受支持。", key));
	}
	if (key === "weekday" && !/^(monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/i.test(value.text)) {
		fail(lines, index, t("weekday 需要有效的星期名称。"));
	}
	if (key === "weekend" && !/^(friday|saturday)$/i.test(value.text)) fail(lines, index, t("weekend 仅支持 friday 或 saturday。"));
	if (["dateFormat", "axisFormat", "tickInterval", "includes", "excludes"].includes(key) && value.text.includes("#")) {
		fail(lines, index, t("{0} 指令含有语义不明确的字符。", key));
	}
	return { index, endIndex: index, value, block: false };
}

function isComment(raw: string): boolean {
	return /^\s*%%(?!\{)/.test(raw);
}

function parseLines(lines: readonly SourceLine[]): GanttDoc {
	const { header, frontmatter } = diagramPrologue(lines.map((line) => line.raw));
	const initLine = lines.slice(0, header).findIndex((line, index) => (
		!(frontmatter && index >= frontmatter.start && index <= frontmatter.end) && /^\s*%%\{/.test(line.raw)
	));
	if (initLine >= 0) fail(lines, initLine, t("暂不支持内联 Mermaid 指令。"));
	if (!/^\s*gantt\s*$/i.test(lines[header]?.raw ?? "")) {
		fail(lines, header, lines[header]?.raw.trim() === "---" ? t("frontmatter 未闭合。") : t("未找到受支持的 gantt 头。"));
	}
	const directives: Partial<Record<GanttDirective, string>> = {};
	const directiveLocations = new Map<GanttDirective, DirectiveLocation>();
	const sections: GanttSection[] = [];
	const pending: { index: number; sectionUid: string | null }[] = [];
	let sectionUid: string | null = null;
	for (let index = header + 1; index < lines.length; index += 1) {
		const { raw, uid } = lines[index]!;
		if (!raw.trim() || isComment(raw)) continue;
		const key = directiveKey(raw);
		if (key) {
			if (directiveLocations.has(key)) fail(lines, index, t("{0} 指令重复。", key));
			const location = readDirective(lines, index, key);
			directiveLocations.set(key, location);
			directives[key] = location.value.text;
			index = location.endIndex;
			continue;
		}
		const section = /^\s*section\s+(\S.*)$/i.exec(raw);
		if (section) {
			sectionUid = uid;
			sections.push({ uid, name: section[1]!.trimEnd(), line: index + 1 });
		} else {
			if (/^\s*(?:::|%|(?:section|gantt|click|classDef|class|style|accDescription|displayMode)\b)/i.test(raw)) {
				fail(lines, index, t("暂不支持此 Gantt 指令。"));
			}
			pending.push({ index, sectionUid });
		}
	}

	const dateFormat = directives.dateFormat ?? "YYYY-MM-DD";
	let implicitCount = 0;
	const taskLocations = new Map<string, TaskLocation>();
	const tasks = pending.map(({ index, sectionUid }) => {
		const { task, location } = readTask(lines, index, sectionUid, dateFormat, directives, implicitCount + 1);
		if (task.explicitId === null) implicitCount += 1;
		taskLocations.set(task.uid, location);
		return task;
	});
	const doc = { dateFormat, directives, sections, tasks: linkTasks(lines, tasks) };
	layouts.set(doc, { lines, header, directives: directiveLocations, tasks: taskLocations });
	return doc;
}

export function parseGantt(source: string): GanttDoc {
	return parseLines(readLines(source));
}

export function serializeGantt(doc: GanttDoc): string {
	return layouts.get(doc)!.lines.map(({ raw, eol }) => raw + eol).join("");
}

function singleLine(value: string): string {
	const text = value.trim();
	if (!text || /[\r\n]/.test(text)) throw new Error(t("字段需要一行非空内容。"));
	return text;
}

function scheduleField(value: string): string {
	const text = singleLine(value);
	if (text.includes(",")) throw new Error(t("排期字段不能包含英文逗号。"));
	return text;
}

function replace(lines: SourceLine[], index: number, target: Span, text: string): void {
	const line = lines[index]!;
	lines[index] = { ...line, raw: line.raw.slice(0, target.start) + text + line.raw.slice(target.end) };
}

function assertBindings(before: GanttDoc, after: GanttDoc, except?: string): void {
	const old = new Map(before.tasks.map((task) => [task.uid, task]));
	const changed = after.tasks.filter((task) => {
		const previous = old.get(task.uid);
		return previous && task.uid !== except && (
			previous.predecessorUids.length !== task.predecessorUids.length ||
			previous.predecessorUids.some((uid, index) => uid !== task.predecessorUids[index])
		);
	});
	const first = changed[0];
	if (first) {
		const names = changed.map((task) => t("{0}（第 {1} 行）", task.name, task.line));
		fail(layouts.get(after)!.lines, first.line - 1, t("操作会改变以下任务的前序绑定：") + names.join(t("、")));
	}
}

function taskLocation(doc: GanttDoc, uid: string): TaskLocation {
	const location = layouts.get(doc)!.tasks.get(uid);
	if (!location) throw new Error(t("找不到任务：") + uid);
	return location;
}

function checkEditedTask(next: GanttDoc, uid: string, previous: GanttDoc): GanttTask {
	const task = next.tasks.find((item) => item.uid === uid);
	if (!task) fail(layouts.get(next)!.lines, taskLocation(previous, uid).index, t("编辑后任务行被识别成了其他语法。"));
	return task;
}

function editTask(doc: GanttDoc, uid: string, target: Span, text: string, changeBinding = false): GanttDoc {
	const { index } = taskLocation(doc, uid);
	const lines = [...layouts.get(doc)!.lines];
	replace(lines, index, target, text);
	const next = parseLines(lines);
	checkEditedTask(next, uid, doc);
	assertBindings(doc, next, changeBinding ? uid : undefined);
	return next;
}

export function renameGanttTask(doc: GanttDoc, uid: string, name: string): GanttDoc {
	const value = singleLine(name);
	if (value.includes(":")) throw new Error(t("任务名称不能包含英文冒号。"));
	return editTask(doc, uid, taskLocation(doc, uid).name, value);
}

export function renameGanttSection(doc: GanttDoc, uid: string, name: string): GanttDoc {
	const section = doc.sections.find((entry) => entry.uid === uid);
	if (!section) throw new Error(t("找不到分组：") + uid);
	const lines = [...layouts.get(doc)!.lines];
	const index = section.line - 1;
	const raw = lines[index]!.raw;
	const start = /^\s*section\s+/i.exec(raw)![0].length;
	replace(lines, index, span(raw, start, raw.length), singleLine(name));
	return parseLines(lines);
}

export function setGanttTaskEnd(doc: GanttDoc, uid: string, value: string): GanttDoc {
	return editTask(doc, uid, taskLocation(doc, uid).end, scheduleField(value));
}

/** When an omitted start gains a value, insert its field before the end token. */
export function setGanttTaskStart(doc: GanttDoc, uid: string, value: string): GanttDoc {
	const task = taskLocation(doc, uid);
	const text = scheduleField(value);
	if (task.start) return editTask(doc, uid, task.start, text, true);
	return editTask(doc, uid, { ...task.end, end: task.end.start }, text + ", ", true);
}

export function renameGanttTaskId(doc: GanttDoc, uid: string, id: string): GanttDoc {
	const target = taskLocation(doc, uid);
	if (!target.id) throw new Error(t("该任务使用 Pele 自动分配的 ID。"));
	const value = singleLine(id);
	if (!ID.test(value) || isTag(value)) throw new Error(t("任务 ID 仅支持字母、数字、下划线和连字符，且不能使用状态标签。"));
	if (target.id.text === value) return doc;
	const layout = layouts.get(doc)!;
	const lines = [...layout.lines];
	for (const task of layout.tasks.values()) {
		for (const ref of [...task.refs].reverse()) {
			if (ref.text === target.id.text) replace(lines, task.index, ref, value);
		}
	}
	replace(lines, target.index, target.id, value);
	const next = parseLines(lines);
	assertBindings(doc, next);
	return next;
}

export function setGanttTaskTag(doc: GanttDoc, uid: string, tag: GanttTag, enabled: boolean): GanttDoc {
	const task = taskLocation(doc, uid);
	const index = task.tags.findIndex((item) => item.text === tag);
	if ((index >= 0) === enabled) return doc;
	const nextField = task.id ?? task.start ?? task.end;
	if (enabled) return editTask(doc, uid, { ...nextField, end: nextField.start }, tag + ", ");
	const start = task.tags[index]!;
	const next = task.tags[index + 1] ?? nextField;
	return editTask(doc, uid, { ...start, end: next.start }, "");
}

function adjacentCommentStart(lines: readonly SourceLine[], index: number): number {
	while (index > 0 && isComment(lines[index - 1]!.raw)) index -= 1;
	return index;
}

/** Keep the document's EOF newline policy when the final source row changes. */
function restoreEndings(lines: SourceLine[], original: readonly SourceLine[]): void {
	const final = original[original.length - 1]!.eol;
	const fallback = original.find((line) => line.eol)?.eol ?? "\n";
	for (let index = 0; index < lines.length; index += 1) {
		const line = lines[index]!;
		const eol = index === lines.length - 1 ? (final ? line.eol || final : "") : line.eol || fallback;
		if (eol !== line.eol) lines[index] = { ...line, eol };
	}
}

export function deleteGanttTask(doc: GanttDoc, uid: string): GanttDoc {
	const { index } = taskLocation(doc, uid);
	const layout = layouts.get(doc)!;
	const direct = doc.tasks.filter((task) => task.predecessorUids.includes(uid));
	if (direct.length) {
		const names = direct.map((task) => t("{0}（第 {1} 行）", task.name, task.line));
		fail(layout.lines, index, t("请先修改以下任务的依赖：") + names.join(t("、")));
	}
	const lines = [...layout.lines];
	const start = adjacentCommentStart(lines, index);
	lines.splice(start, index - start + 1);
	restoreEndings(lines, layout.lines);
	const next = parseLines(lines);
	assertBindings(doc, next);
	return next;
}

function insertRows(doc: GanttDoc, at: number, rows: readonly string[]): GanttDoc {
	const { lines: original } = layouts.get(doc)!;
	const lines = [...original];
	const eol = original[at - 1]?.eol || original.find((line) => line.eol)?.eol || "\n";
	const used = new Set(lines.map((line) => line.uid));
	let id = 0;
	const added = rows.map((raw) => {
		while (used.has("new-" + id)) id += 1;
		return { raw, eol, uid: "new-" + id++ };
	});
	lines.splice(at, 0, ...added);
	restoreEndings(lines, original);
	const next = parseLines(lines);
	if (added.some((row) => !next.tasks.some((task) => task.uid === row.uid)
		&& !next.sections.some((section) => section.uid === row.uid))) {
		fail(lines, at, t("新增内容未被识别为分组或任务。"));
	}
	assertBindings(doc, next);
	return next;
}

export function addGanttSection(doc: GanttDoc, name: string): GanttDoc {
	const { lines, header } = layouts.get(doc)!;
	let at = lines.length;
	while (at > header + 1 && !lines[at - 1]!.raw.trim()) at -= 1;
	const indent = doc.sections[0] ? /^\s*/.exec(lines[doc.sections[0].line - 1]!.raw)![0] : "    ";
	return insertRows(doc, at, [indent + "section " + singleLine(name)]);
}

interface NewGanttTask {
	name: string;
	start: string;
	end: string;
}

/** Batch insertion is atomic and assigns explicit IDs without renumbering existing implicit IDs. */
export function addGanttTasks(doc: GanttDoc, sectionUid: string | null, tasks: readonly NewGanttTask[]): GanttDoc {
	if (!tasks.length) return doc;
	const { lines, header, directives } = layouts.get(doc)!;
	const section = doc.sections.find((item) => item.uid === sectionUid);
	if (sectionUid !== null && !section) throw new Error(t("找不到目标分组。"));
	const peer = doc.tasks.filter((task) => task.sectionUid === sectionUid).at(-1);
	const afterHeader = Math.max(header, ...Array.from(directives.values(), (entry) => entry.endIndex)) + 1;
	const firstSection = doc.sections[0];
	const at = peer?.line ?? section?.line ?? (firstSection
		? adjacentCommentStart(lines, firstSection.line - 1) : afterHeader);
	const indent = peer ? /^\s*/.exec(lines[peer.line - 1]!.raw)![0] : section
		? /^\s*/.exec(lines[section.line - 1]!.raw)![0] + "    " : "    ";
	const ids = new Set(doc.tasks.map((task) => task.id));
	let index = 1;
	return insertRows(doc, at, tasks.map((task) => {
		const name = singleLine(task.name);
		if (name.includes(":")) throw new Error(t("任务名称不能包含英文冒号。"));
		while (ids.has("pg" + index)) index += 1;
		const id = "pg" + index++;
		return indent + name + " :" + [id, scheduleField(task.start), scheduleField(task.end)].join(", ");
	}));
}

export function addGanttTask(doc: GanttDoc, sectionUid: string | null, task: NewGanttTask): GanttDoc {
	return addGanttTasks(doc, sectionUid, [task]);
}

/** Remove the section heading and its tasks, preserving intervening directives and blank lines. */
export function deleteGanttSection(doc: GanttDoc, uid: string): GanttDoc {
	const section = doc.sections.find((entry) => entry.uid === uid);
	if (!section) throw new Error(t("找不到分组。"));
	const layout = layouts.get(doc)!;
	const removed = new Set(doc.tasks.filter((task) => task.sectionUid === uid).map((task) => task.uid));
	const affected = doc.tasks.filter((task) => !removed.has(task.uid) && task.predecessorUids.some((id) => removed.has(id)));
	if (affected.length) {
		fail(layout.lines, section.line - 1, t("请先修改以下任务的依赖：") + affected.map((task) => t("{0}（第 {1} 行）", task.name, task.line)).join(t("、")));
	}
	const indices = new Set<number>();
	for (const index of [section.line - 1, ...Array.from(removed, (id) => taskLocation(doc, id).index)]) {
		const start = adjacentCommentStart(layout.lines, index);
		for (let at = start; at <= index; at += 1) indices.add(at);
	}
	const lines = layout.lines.filter((_, index) => !indices.has(index));
	restoreEndings(lines, layout.lines);
	const next = parseLines(lines);
	assertBindings(doc, next);
	return next;
}

/** Index in the destination after removing the moved task. */
export function moveGanttTask(doc: GanttDoc, uid: string, sectionUid: string | null, targetIndex: number): GanttDoc {
	const { index } = taskLocation(doc, uid);
	const moving = doc.tasks.find((task) => task.uid === uid)!;
	const section = doc.sections.find((entry) => entry.uid === sectionUid);
	if (!section && sectionUid !== null) throw new Error(t("找不到目标分组：") + sectionUid);
	if (!Number.isFinite(targetIndex)) throw new Error(t("排序位置无效。"));
	const peers = doc.tasks.filter((task) => task.sectionUid === sectionUid && task.uid !== uid);
	const slot = Math.max(0, Math.min(Math.trunc(targetIndex), peers.length));
	const oldSlot = doc.tasks.filter((task) => task.sectionUid === sectionUid && task.line < moving.line).length;
	if (moving.sectionUid === sectionUid && slot === oldSlot) return doc;

	const layout = layouts.get(doc)!;
	const lines = [...layout.lines];
	const start = adjacentCommentStart(lines, index);
	const target = peers[slot];
	const last = peers[peers.length - 1];
	const at = target ? adjacentCommentStart(lines, target.line - 1)
		: last ? last.line
		: section ? section.line
		: doc.sections.length ? adjacentCommentStart(lines, doc.sections[0]!.line - 1)
		: layout.header + 1;
	const block = lines.splice(start, index - start + 1);
	lines.splice(at > index ? at - block.length : at, 0, ...block);
	restoreEndings(lines, layout.lines);
	const next = parseLines(lines);
	if (checkEditedTask(next, uid, doc).sectionUid !== sectionUid) fail(lines, index, t("无法定位目标分组。"));
	assertBindings(doc, next);
	return next;
}

export function setGanttDirective(doc: GanttDoc, key: GanttDirective, value: string): GanttDoc {
	if (FLAGS.has(key)) throw new Error(t("该指令使用独立开关行。"));
	if (key === "accDescr" && /[{}]|\r(?!\n)/.test(value)) {
		throw new Error(t("无障碍描述不能包含花括号或独立回车符。"));
	}
	const layout = layouts.get(doc)!;
	const location = layout.directives.get(key);
	const lines = [...layout.lines];
	const text = key === "accDescr" ? value.trim() : singleLine(value);
	if (location && (location.block || text.includes("\n"))) {
		if (key !== "accDescr") throw new Error(t("该指令仅支持单行。"));
		const original = lines[location.index]!;
		const indent = /^\s*/.exec(original.raw)![0];
		const eol = original.eol || layout.lines.find((line) => line.eol)?.eol || "\n";
		const body = text.split(/\r?\n/).map((part, index) => {
			const previous = location.block && location.index + 1 + index < location.endIndex ? lines[location.index + 1 + index] : undefined;
			const raw = previous && previous.raw.trim() === part.trim() ? previous.raw : (previous?.raw.match(/^\s*/)?.[0] ?? indent + "    ") + part;
			return { uid: original.uid + ":body:" + index, raw, eol: previous?.eol ?? eol };
		});
		const begin = location.block ? original : { ...original, raw: indent + "accDescr {", eol };
		const end = location.block ? lines[location.endIndex]! : { uid: original.uid + ":close", raw: indent + "}", eol: original.eol };
		lines.splice(location.index, location.endIndex - location.index + 1, begin, ...body, end);
	} else if (location) replace(lines, location.index, location.value, text);
	else {
		const eol = layout.lines[layout.header]!.eol || "\n";
		const prefix = key === "accTitle" || key === "accDescr" ? key + ": " : key + " ";
		const body = text.includes("\n") ? ["    accDescr {", ...text.split(/\r?\n/).map((line) => "        " + line), "    }"] : ["    " + prefix + text];
		lines.splice(layout.header + 1, 0, ...body.map((raw, index) => ({ uid: key + ":new:" + index, raw, eol })));
	}
	restoreEndings(lines, layout.lines);
	const next = parseLines(lines);
	assertBindings(doc, next);
	return next;
}
