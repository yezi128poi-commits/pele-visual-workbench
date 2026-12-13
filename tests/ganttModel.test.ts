import { describe, expect, it } from "vitest";
import { parse } from "pele";
import {
	GanttUnsupportedError,
	addGanttSection,
	addGanttTask,
	deleteGanttSection,
	deleteGanttTask,
	moveGanttTask,
	parseGantt,
	renameGanttSection,
	renameGanttTask,
	renameGanttTaskId,
	serializeGantt,
	setGanttDirective,
	setGanttTaskEnd,
	setGanttTaskStart,
	setGanttTaskTag,
} from "../src/ganttModel";

const officialTimestamp = [
	"gantt",
	"    title Git Issues - days since last update",
	"    dateFormat X",
	"    axisFormat %s",
	"    section Issue19062",
	"    71   : 0, 71",
	"    section Issue19401",
	"    36   : 0, 36",
	"    section Issue193",
	"    34   : 0, 34",
	"    section Issue7441",
	"    9    : 0, 9",
	"    section Issue1300",
	"    5    : 0, 5",
].join("\n");

const officialCalendar = [
	"gantt",
	"    title A Gantt Diagram",
	"    %% This is a comment",
	"    dateFormat YYYY-MM-DD",
	"    section Section",
	"        A task          :a1, 2014-01-01, 30d",
	"        Another task    :after a1, 20d",
	"    section Another",
	"        Task in Another :2014-01-12, 12d",
	"        another task    :24d",
].join("\n");

describe("Gantt physical source", () => {
	it("round-trips the official timestamp example and changes only the end token", () => {
		const doc = parseGantt(officialTimestamp);
		expect(serializeGantt(doc)).toBe(officialTimestamp);
		expect(doc.dateFormat).toBe("X");
		expect(doc.tasks[0]).toMatchObject({
			explicitId: null, id: "task1", start: { kind: "date", value: "0" },
			end: { kind: "date", value: "71" }, drag: { shift: false, resizeEnd: false },
		});
		const out = serializeGantt(setGanttTaskEnd(doc, doc.tasks[0]!.uid, "72"));
		expect(out).toBe(officialTimestamp.replace("0, 71", "0, 72"));
		expect(() => parse(out)).not.toThrow();
	});

	it("round-trips the official calendar example and changes only the dependent task duration", () => {
		const doc = parseGantt(officialCalendar);
		const [first, dependent, fixed, implicit] = doc.tasks;
		expect(serializeGantt(doc)).toBe(officialCalendar);
		expect(doc.tasks.map((task) => task.id)).toEqual(["a1", "task1", "task2", "task3"]);
		expect(dependent!.predecessorUids).toEqual([first!.uid]);
		expect(implicit!.predecessorUids).toEqual([fixed!.uid]);
		expect(first!.drag).toEqual({ shift: true, resizeEnd: true, reason: null });
		expect(dependent!.drag).toMatchObject({ shift: false, resizeEnd: true });
		const out = serializeGantt(setGanttTaskEnd(doc, dependent!.uid, "2w"));
		expect(out).toBe(officialCalendar.replace("after a1, 20d", "after a1, 2w"));
		expect(() => parse(out)).not.toThrow();
	});

	it("keeps mixed line endings, comments, frontmatter, and all recognized directives in place", () => {
		const source = "---\r\nconfig:\r\n  gantt:\r\n    barHeight: 24\r\n---\n%% lead\n"
			+ "  gantt  \r\n    title Plan\n\tdateFormat  YYYY-MM-DD  \r\n    axisFormat %d/%m\n"
			+ "    excludes weekends\r\n    includes 2026-01-04\n    todayMarker stroke:#f00\n"
			+ "    tickInterval 1week\n    weekday monday\n    weekend friday\n    inclusiveEndDates\n    topAxis\n"
			+ "    accTitle: Schedule\n    accDescr {\r\n        First line  \n\r\n        Last line\r\n    }\n"
			+ "    section Design\n\n        %% task note\r\n        Kickoff : 2026-01-01, 3d";
		const doc = parseGantt(source);
		expect(serializeGantt(doc)).toBe(source);
		expect(doc.directives.accDescr).toBe("First line\n\nLast line");
		expect(doc.directives.accTitle).toBe("Schedule");
		expect(doc.tasks[0]!.drag.reason).toContain("日历");
		expect(serializeGantt(setGanttDirective(doc, "accDescr", "First line\n\nRevised")))
			.toBe(source.replace("Last line", "Revised"));
		expect(serializeGantt(renameGanttSection(doc, doc.sections[0]!.uid, "Build")))
			.toBe(source.replace("section Design", "section Build"));
	});

	it("updates dateFormat, axisFormat, and a single-line accessibility description independently", () => {
		const source = "gantt\r\n    dateFormat   YYYY-MM-DD  \r\n    axisFormat   %Y  \r\n    accDescr:   Detail  \r\n";
		const doc = parseGantt(source);
		expect(serializeGantt(setGanttDirective(doc, "dateFormat", "X"))).toBe(source.replace("YYYY-MM-DD", "X"));
		expect(serializeGantt(setGanttDirective(doc, "axisFormat", "%m"))).toBe(source.replace("%Y", "%m"));
		expect(serializeGantt(setGanttDirective(doc, "accDescr", "New detail"))).toBe(source.replace("Detail", "New detail"));
		expect(serializeGantt(setGanttDirective(parseGantt("gantt"), "title", "Schedule"))).toBe("gantt\n    title Schedule");
	});

	it("keeps tag order and touches only the edited field", () => {
		const source = "gantt\n    Review  :  done , crit, active, milestone  , t-1, 2026-01-02, 0d  \n";
		const doc = parseGantt(source);
		const { uid } = doc.tasks[0]!;
		expect(doc.tasks[0]!.tags).toEqual(["done", "crit", "active", "milestone"]);
		expect(serializeGantt(setGanttTaskTag(doc, uid, "crit", false))).toBe(source.replace("crit, ", ""));
		expect(serializeGantt(renameGanttTask(doc, uid, "Release review"))).toBe(source.replace("Review", "Release review"));
		expect(() => setGanttTaskStart(doc, uid, "2026-01-01, 2026-01-02")).toThrow("英文逗号");
		expect(serializeGantt(doc)).toBe(source);
	});
});

describe("Gantt dependency mutations", () => {
	it("adds and removes a section with CRLF and preserves the final newline policy", () => {
		const source = "gantt\r\n    section Old\r\n        Plan : plan, 2026-01-01, 1d";
		const doc = parseGantt(source);
		const grouped = addGanttSection(doc, "New");
		const section = grouped.sections[1]!;
		const withTask = addGanttTask(grouped, section.uid, { name: "Build", start: "after plan", end: "2d" });
		expect(serializeGantt(withTask)).toBe(source + "\r\n    section New\r\n        Build :pg1, after plan, 2d");
		expect(withTask.tasks[1]!.predecessorUids).toEqual([doc.tasks[0]!.uid]);
		expect(() => deleteGanttSection(withTask, doc.sections[0]!.uid)).toThrow(/Build/);
		expect(serializeGantt(deleteGanttSection(withTask, section.uid))).toBe(source);
	});

	it("rejects insertion that changes the implicit predecessor of an existing task", () => {
		const source = "gantt\n    section Empty\n    section Work\n        Implicit :1d\n";
		const doc = parseGantt(source);
		expect(() => addGanttTask(doc, doc.sections[0]!.uid, { name: "New", start: "2026-01-01", end: "1d" })).toThrow(/Implicit/);
		expect(serializeGantt(doc)).toBe(source);
	});

	const chain = [
		"gantt", "  section Plan", "    A : a, 2026-01-01, 1d", "    B : after  a, 2w",
		"  section Build", "    C : c, after a  task1, 3d", "    D : 1d",
	].join("\n");

	it("renames explicit IDs and updates exact after tokens in one change", () => {
		const doc = parseGantt(chain);
		const next = renameGanttTaskId(doc, doc.tasks[0]!.uid, "review-ready");
		expect(serializeGantt(next)).toBe(chain.replace(": a,", ": review-ready,")
			.replace("after  a,", "after  review-ready,").replace("after a  task1,", "after review-ready  task1,"));
		expect(next.tasks.map((task) => task.uid)).toEqual(doc.tasks.map((task) => task.uid));
		expect(next.tasks.map((task) => task.predecessorUids)).toEqual(doc.tasks.map((task) => task.predecessorUids));
	});

	it("blocks deleting a referenced task and names all affected tasks", () => {
		const doc = parseGantt(chain);
		expect(() => deleteGanttTask(doc, doc.tasks[0]!.uid)).toThrow(/B（第 4 行）.*C（第 6 行）/);
		expect(serializeGantt(doc)).toBe(chain);
	});

	it("blocks changing an implicit previous task across a section", () => {
		const doc = parseGantt(chain);
		expect(() => moveGanttTask(doc, doc.tasks[3]!.uid, doc.sections[0]!.uid, 1)).toThrow(/D.*前序|前序.*D/);
		expect(serializeGantt(doc)).toBe(chain);
	});

	it("blocks reordering or deleting when an automatic ID would rebind", () => {
		const source = [
			"gantt", "  Ready : 2026-01-01, 1d", "  Start : 2026-01-02, 1d",
			"  Other : 2026-01-03, 1d", "  Child : c, after task2, 1d",
		].join("\n");
		const doc = parseGantt(source);
		expect(() => moveGanttTask(doc, doc.tasks[1]!.uid, null, 0)).toThrow(/前序.*Child/);
		expect(() => deleteGanttTask(doc, doc.tasks[0]!.uid)).toThrow(/前序.*Child/);
		expect(serializeGantt(doc)).toBe(source);
	});

	it("moves a task together with adjacent comments and leaves separator rows in place", () => {
		const source = [
			"gantt", "  section A", "    %% standalone", "", "    %% note", "    %% more",
			"    A : a, 2026-01-01, 2w", "", "  section B", "    B : b, after a, 1d",
		].join("\r\n");
		const doc = parseGantt(source);
		const moved = moveGanttTask(doc, doc.tasks[0]!.uid, doc.sections[1]!.uid, 1);
		expect(serializeGantt(moved)).toBe([
			"gantt", "  section A", "    %% standalone", "", "", "  section B",
			"    B : b, after a, 1d", "    %% note", "    %% more", "    A : a, 2026-01-01, 2w",
		].join("\r\n"));
		expect(moved.tasks[1]!.uid).toBe(doc.tasks[0]!.uid);
		expect(moved.tasks[0]!.predecessorUids).toEqual([moved.tasks[1]!.uid]);
	});

	it("validates a newly edited dependency before accepting it", () => {
		const doc = parseGantt(chain);
		const uid = doc.tasks[0]!.uid;
		expect(() => setGanttTaskStart(doc, uid, "after c")).toThrow(/形成环/);
		expect(() => setGanttTaskStart(doc, uid, "after missing")).toThrow(/不存在.*missing/);
		const next = setGanttTaskStart(doc, doc.tasks[3]!.uid, "2026-01-01");
		expect(serializeGantt(next)).toBe(chain.replace("D : 1d", "D : 2026-01-01, 1d"));
		expect(next.tasks[3]!.predecessorUids).toEqual([]);
	});
});

describe("Gantt unsupported source", () => {
	it.each([
		{ rows: ["gantt", "  %% note", "  bogus option"], line: 3, text: "bogus option", reason: /未知指令/ },
		{ rows: ["gantt", "  click a href \"x\""], line: 2, text: "click a href \"x\"", reason: /不支持/ },
		{ rows: ["gantt", "  A : a, 2026-01-01, 1d", "  B : a, 2026-01-02, 1d"], line: 3, text: "B : a, 2026-01-02, 1d", reason: /ID 重复/ },
		{ rows: ["gantt", "  A : task1, 2026-01-01, 1d", "  B : 2026-01-02, 1d"], line: 3, text: "B : 2026-01-02, 1d", reason: /ID 重复/ },
		{ rows: ["gantt", "  A : a, after b, 1d", "  B : b, after a, 1d"], line: 3, text: "B : b, after a, 1d", reason: /形成环/ },
		{ rows: ["gantt", "  A : a, after a, 1d"], line: 2, text: "A : a, after a, 1d", reason: /形成环/ },
		{ rows: ["---", "title: keep", "---", "gantt", "  A : after missing, 1d"], line: 5, text: "A : after missing, 1d", reason: /不存在/ },
		{ rows: ["gantt", "  A : draft, a, 2026-01-01, 1d"], line: 2, text: "A : draft, a, 2026-01-01, 1d", reason: /任务字段/ },
		{ rows: ["gantt", "  accDescr {", "    text } extra"], line: 3, text: "text } extra", reason: /花括号/ },
		{ rows: ["gantt", "  accDescr {", "    text"], line: 2, text: "accDescr {", reason: /闭合/ },
	])("reports physical line $line for $text", ({ rows, line, text, reason }) => {
		expect(() => parseGantt(rows.join("\n"))).toThrow(GanttUnsupportedError);
		expect(() => parseGantt(rows.join("\n"))).toThrow(expect.objectContaining({ line, text, reason: expect.stringMatching(reason) }));
	});
});

describe("Gantt edit boundaries", () => {
	const guarded = [
		"gantt",
		"  section Plan",
		"    Alpha : a, 2026-01-01, 2d",
		"    Beta : b, after a, 2d",
		"  section Build",
		"    Gamma : c, after b, 2d",
	].join("\n");

	it("rejects blank or colon task names without mutating source", () => {
		const doc = parseGantt(guarded);
		const uid = doc.tasks[0]!.uid;
		expect(() => renameGanttTask(doc, uid, "   ")).toThrow("字段需要一行非空内容。");
		expect(() => renameGanttTask(doc, uid, "Alpha: X")).toThrow("任务名称不能包含英文冒号。");
		expect(serializeGantt(doc)).toBe(guarded);
	});

	it("rejects tag or duplicate task IDs before rewriting dependencies", () => {
		const doc = parseGantt(guarded);
		const uid = doc.tasks[0]!.uid;
		expect(() => renameGanttTaskId(doc, uid, "crit")).toThrow(/状态标签/);
		expect(() => renameGanttTaskId(doc, uid, "b")).toThrow(/ID 重复/);
		expect(serializeGantt(doc)).toBe(guarded);
	});

	it("rejects an indirect A to B to C to A cycle without touching source", () => {
		const doc = parseGantt(guarded);
		expect(() => setGanttTaskStart(doc, doc.tasks[0]!.uid, "after c")).toThrow(/形成环/);
		expect(serializeGantt(doc)).toBe(guarded);
	});

	it("rejects a missing dependency and a task still referenced downstream", () => {
		const doc = parseGantt(guarded);
		expect(() => setGanttTaskStart(doc, doc.tasks[1]!.uid, "after ghost")).toThrow(/不存在.*ghost/);
		expect(() => deleteGanttTask(doc, doc.tasks[0]!.uid)).toThrow(/Beta/);
		expect(serializeGantt(doc)).toBe(guarded);
	});

	it("blocks moving or deleting a task that anchors an implicit successor", () => {
		const source = [
			"gantt",
			"  section A",
			"    First : 2026-01-01, 1d",
			"    Auto : 2d",
			"  section B",
			"    Tail : 2026-02-01, 1d",
		].join("\n");
		const doc = parseGantt(source);
		expect(doc.tasks[1]!.predecessorUids).toEqual([doc.tasks[0]!.uid]);
		expect(() => moveGanttTask(doc, doc.tasks[0]!.uid, doc.sections[1]!.uid, 0)).toThrow(/前序绑定.*Auto/);
		expect(() => deleteGanttTask(doc, doc.tasks[0]!.uid)).toThrow(/Auto/);
		expect(serializeGantt(doc)).toBe(source);
	});

	it("keeps timestamp and excluded-calendar tasks editable while drag is disabled", () => {
		const stamp = parseGantt(officialTimestamp);
		const stampTask = stamp.tasks[0]!;
		expect(stampTask.drag).toEqual({ shift: false, resizeEnd: false, reason: "此日期格式需要在字段中编辑。" });
		const stamped = setGanttDirective(
			setGanttTaskEnd(renameGanttTask(stamp, stampTask.uid, "Issue renamed"), stampTask.uid, "72"),
			"title",
			"Plan",
		);
		expect(serializeGantt(stamped)).toBe(officialTimestamp
			.replace("Git Issues - days since last update", "Plan")
			.replace("71   : 0, 71", "Issue renamed   : 0, 72"));

		const calendar = [
			"gantt",
			"    title Calendar",
			"    dateFormat YYYY-MM-DD",
			"    excludes weekends",
			"    section Plan",
			"        A : a, 2026-01-01, 3d",
		].join("\n");
		const work = parseGantt(calendar);
		const task = work.tasks[0]!;
		expect(task.drag).toMatchObject({ shift: false, resizeEnd: false });
		expect(task.drag.reason).toContain("日历");
		const edited = setGanttTaskEnd(
			renameGanttTask(setGanttDirective(work, "title", "Holiday plan"), task.uid, "Kickoff"),
			task.uid,
			"4d",
		);
		expect(serializeGantt(edited)).toBe(calendar
			.replace("Calendar", "Holiday plan")
			.replace("A : a, 2026-01-01, 3d", "Kickoff : a, 2026-01-01, 4d"));
	});
});
