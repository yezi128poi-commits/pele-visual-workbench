import { describe, expect, it } from "vitest";
import {
	TimelineUnsupportedError,
	addTimelineEvent,
	addTimelinePeriod,
	addTimelineSection,
	deleteTimelineSection,
	deleteTimelineEvent,
	deleteTimelinePeriod,
	moveTimelinePeriod,
	moveTimelineSection,
	parseTimeline,
	renameTimelineSection,
	serializeTimeline,
	setTimelineDirection,
	updateTimelineAccDescr,
	updateTimelineAccTitle,
	updateTimelineEvent,
	updateTimelinePeriodDate,
	updateTimelineTitle,
	type TimelineDoc,
} from "../src/timelineModel";

const LF = "\n";
const CRLF = "\r\n";

const OFFICIAL_ONE = [
	"timeline",
	"    title Timeline of the Hawaiian Islands",
	"    section Older islands",
	"        Kauaʻi : 5 million years old, Canyons, Sea <br>cliffs",
	"        Oʻahu : 3 million years old, Diamond Head, Surf breaks",
	"        Molokaʻi : 2 million years old, Fishponds, Tall cliffs",
	"    section Younger islands",
	"        Maui : 1 million years old, Haleakalā, Whale watching",
	"        Hawaiʻi : Still growing, Mauna Kea, Kīlauea",
].join(LF);

const OFFICIAL_TWO = [
	"timeline",
	"        title Hawaiʻi's History Timeline",
	"        section Voyagers",
	"          1000 AD : Polynesian voyagers reach Hawaiʻi in sailing canoes",
	"          1778 : Captain Cook lands on Kauaʻi.<br> Islanders and Europeans meet for the first time.",
	"        section Kingdom",
	"          1810 : King Kamehameha unites the islands. <br>They are ruled as one kingdom for the first time.",
	"                  : Ships from around the world stop to trade.",
	"          1882 : ʻIolani Palace is completed in Honolulu.<br> It soon has electric lights and telephones.",
	"                  : Most people in the kingdom can read and write.",
].join(LF);

function cloneAnd(source: string, change: (doc: TimelineDoc) => void): string {
	const doc = parseTimeline(source);
	change(doc);
	return serializeTimeline(doc);
}

function expectUnsupported(run: () => void): TimelineUnsupportedError {
	try {
		run();
	} catch (error) {
		if (error instanceof TimelineUnsupportedError) return error;
		throw error;
	}
	throw new Error("expected TimelineUnsupportedError");
}

describe("Timeline physical-line model", () => {
	it("round-trips both official examples byte-for-byte", () => {
		for (const [source, count] of [[OFFICIAL_ONE, 5], [OFFICIAL_TWO, 4]] as const) {
			const doc = parseTimeline(source);
			expect(serializeTimeline(doc)).toBe(source);
			expect(doc.sections).toHaveLength(2);
			expect(doc.periods).toHaveLength(count);
		}
		const second = parseTimeline(OFFICIAL_TWO);
		expect(second.periods[1]!.events).toHaveLength(1);
		expect(second.rows.filter((row) => row.kind === "continuation")).toHaveLength(2);
		expect(second.rows.find((row) => row.kind === "continuation")?.raw).toContain("Ships from around");
	});

	it("preserves frontmatter, comments, mixed indentation, CRLF and final newline", () => {
		const source = [
			"---", "title: keep", "---", "%% before timeline", "timeline TD", "  accTitle: Accessible",
			"        accDescr: A single line", "    section Group %% inline-looking value", "        2024", "          : First, Second", "",
		].join(CRLF);
		const doc = parseTimeline(source);
		expect(doc.direction).toBe("TD");
		expect(doc.leading).toEqual(["---", "title: keep", "---", "%% before timeline"]);
		expect(doc.periods[0]!.purePeriod).toBe(true);
		expect(doc.rows.find((row) => row.kind === "continuation")?.indent).toBe("          ");
		expect(serializeTimeline(doc)).toBe(source);
	});

	it("updates only the requested title, date, direction, and event spans", () => {
		const source = OFFICIAL_TWO;
		const out = cloneAnd(source, (doc) => {
			updateTimelineTitle(doc, "Renamed timeline");
			updateTimelinePeriodDate(doc, doc.periods[0]!.uid, "1001 AD");
			updateTimelineEvent(doc, doc.periods[0]!.events[0]!.uid, "New voyagers");
			setTimelineDirection(doc, "LR");
		});
		expect(out).toContain("timeline LR");
		expect(out).toContain("        title Renamed timeline");
		expect(out).toContain("          1001 AD : New voyagers");
		expect(out).toContain("        section Kingdom");
		expect(out).toContain(": Ships from around the world stop to trade.");
	});

	it("adds and deletes independent events without collapsing continuation rows", () => {
		const doc = parseTimeline(OFFICIAL_TWO);
		const first = doc.periods[1]!;
		const added = addTimelineEvent(doc, first.uid, "Another event");
		expect(serializeTimeline(doc)).toContain("first time. : Another event");
		updateTimelineEvent(doc, added, "Changed event");
		expect(serializeTimeline(doc)).toContain("first time. : Changed event");
		deleteTimelineEvent(doc, added);
		expect(serializeTimeline(doc)).toBe(OFFICIAL_TWO);

		const continuationPeriod = doc.periods[2]!;
		const continuation = addTimelineEvent(doc, continuationPeriod.uid, "Third line", true);
		expect(serializeTimeline(doc)).toContain(": Third line");
		deleteTimelineEvent(doc, continuation);
		expect(serializeTimeline(doc)).toBe(OFFICIAL_TWO);
	});

	it("deletes a spaced unique inline event into a clean pure period", () => {
		const doc = parseTimeline(OFFICIAL_TWO);
		const period = doc.periods[0]!;
		deleteTimelineEvent(doc, period.events[0]!.uid);
		const row = doc.rows.find((item) => item.uid === period.uid)!;
		expect(row.raw).toBe("          1000 AD");
		expect(row.value).toBe("1000 AD");
		expect(doc.periods[0]!.date).toBe("1000 AD");
		expect(doc.periods[0]!.purePeriod).toBe(true);
		expect(serializeTimeline(doc)).toContain("          1000 AD\n");
	});

	it("supports section and period CRUD plus group and period moves", () => {
		const doc = parseTimeline(OFFICIAL_ONE);
		const newSection = addTimelineSection(doc, "Middle");
		const newPeriod = addTimelinePeriod(doc, newSection, "2020", ["Added event"]);
		renameTimelineSection(doc, newSection, "Renamed middle");
		updateTimelinePeriodDate(doc, newPeriod, "2021");
		moveTimelinePeriod(doc, newPeriod, doc.sections[0]!.uid, 0);
		expect(doc.sections[0]!.periods[0]!.date).toBe("2021");
		moveTimelineSection(doc, newSection, 0);
		expect(doc.sections[0]!.name).toBe("Renamed middle");
		deleteTimelinePeriod(doc, newPeriod);
		expect(serializeTimeline(doc)).toContain("section Renamed middle");
	});

	it("reports exact physical lines for unknown instructions and orphan continuations", () => {
		const cases: readonly [string, number][] = [
			[["timeline", "    section A", "        2024", "    ::: mystery"].join(LF), 4],
			[["timeline", "    : orphan"].join(LF), 2],
		];
		for (const [source, line] of cases) {
			try {
				parseTimeline(source);
				expect.fail("expected TimelineUnsupportedError");
			} catch (error) {
				expect(error).toBeInstanceOf(TimelineUnsupportedError);
				expect(error).toMatchObject({ line, text: source.split(LF)[line - 1]!.trim() });
			}
		}
	});

	it("appends to the end of a populated section and moves the whole section", () => {
		const doc = parseTimeline(OFFICIAL_ONE);
		const older = doc.sections[0]!;
		const period = addTimelinePeriod(doc, older.uid, "Late arrival");
		expect(doc.sections[0]!.periods.at(-1)?.uid).toBe(period);
		moveTimelineSection(doc, older.uid, 1);
		expect(doc.sections.map((section) => section.name)).toEqual(["Younger islands", "Older islands"]);
		expect(doc.sections[1]!.periods.map((item) => item.date)).toEqual(["Kauaʻi", "Oʻahu", "Molokaʻi", "Late arrival"]);
		deleteTimelineSection(doc, older.uid);
		expect(serializeTimeline(doc)).toBe(OFFICIAL_ONE.split("\n").filter((_, index) => index < 2 || index > 5).join("\n"));
	});

	it("keeps surviving event identities and both inline separator styles", async () => {
		const source = "timeline TD\n    2026 : First : Second, Third\n";
		const doc = parseTimeline(source);
		const [first, second, third] = doc.periods[0]!.events;
		expect([first!.text, second!.text, third!.text]).toEqual(["First", "Second", "Third"]);
		deleteTimelineEvent(doc, first!.uid);
		updateTimelineEvent(doc, third!.uid, "Updated");
		expect(doc.periods[0]!.events.map((event) => event.uid)).toEqual([second!.uid, third!.uid]);
		expect(serializeTimeline(doc)).toBe("timeline TD\n    2026 : Second, Updated\n");
		const { parse } = await import("pele");
		expect(() => parse(serializeTimeline(doc))).not.toThrow();
	});

	it("moves the continuation and its internal comments without moving the separator blank", () => {
		const source = "timeline\n    section A\n      2024 : First\n      %% detail\n        : More\n\n    section B\n      2025";
		const doc = parseTimeline(source);
		moveTimelinePeriod(doc, doc.periods[0]!.uid, doc.sections[1]!.uid, 1);
		expect(serializeTimeline(doc)).toBe("timeline\n    section A\n\n    section B\n      2025\n      2024 : First\n      %% detail\n        : More");
	});

	it("changes a title matching its keyword and preserves period whitespace", () => {
		const doc = parseTimeline("timeline  LR  \n    title title  \n    2026  ");
		updateTimelineTitle(doc, "New title");
		setTimelineDirection(doc, "TD");
		updateTimelinePeriodDate(doc, doc.periods[0]!.uid, "2027");
		expect(serializeTimeline(doc)).toBe("timeline  TD  \n    title New title  \n    2027  ");
	});

	it("rejects unsupported accDescr blocks explicitly", () => {
		const source = ["timeline", "    accDescr {", "      text } still open", "    2024 : Event"].join(LF);
		try {
			parseTimeline(source);
			expect.fail("expected unsupported accDescr block");
		} catch (error) {
			expect(error).toBeInstanceOf(TimelineUnsupportedError);
			expect(error).toMatchObject({ line: 3 });
		}
	});
	it("rejects blank and unsafe values without mutating the document", () => {
		const source = ["timeline", "    section A", "      2024 : First", "      2025 : Second"].join(LF);
		const doc = parseTimeline(source);
		const first = doc.periods[0]!;
		const section = doc.sections[0]!;
		expect(() => addTimelineEvent(doc, first.uid, "   ")).toThrow("事件不能为空。");
		expect(() => addTimelineEvent(doc, first.uid, "a,b")).toThrow("事件包含无法安全写入的语法。");
		expect(() => addTimelineEvent(doc, first.uid, "a{b")).toThrow("事件包含无法安全写入的语法。");
		expect(() => addTimelineEvent(doc, first.uid, "a" + String.fromCharCode(10) + "b")).toThrow("事件包含无法安全写入的语法。");
		expect(() => addTimelinePeriod(doc, section.uid, "  ")).toThrow("时间点不能为空。");
		expect(() => addTimelinePeriod(doc, section.uid, "2026", ["ok", "bad,event"])).toThrow("事件包含无法安全写入的语法。");
		expect(() => addTimelineSection(doc, " ")).toThrow("分组名称不能为空。");
		expect(() => addTimelineSection(doc, "A:B")).toThrow("分组名称包含无法安全写入的语法。");
		expect(() => renameTimelineSection(doc, section.uid, "A{B")).toThrow("分组名称包含无法安全写入的语法。");
		expect(() => updateTimelinePeriodDate(doc, first.uid, " ")).toThrow("时间点不能为空。");
		expect(serializeTimeline(doc)).toBe(source);
	});

	it("keeps non-separator colons but rejects line breaks in events", () => {
		const source = ["timeline", "    2024 : 12:30"].join(LF) + LF;
		const doc = parseTimeline(source);
		const event = doc.periods[0]!.events[0]!;
		expect(event.text).toBe("12:30");
		updateTimelineEvent(doc, event.uid, "12:30:45");
		expect(serializeTimeline(doc)).toBe(["timeline", "    2024 : 12:30:45"].join(LF) + LF);
		const split = parseTimeline(["timeline", "    2024 : 12:30, 13:00"].join(LF) + LF);
		expect(split.periods[0]!.events.map((item) => item.text)).toEqual(["12:30", "13:00"]);
		expect(() => updateTimelineEvent(split, split.periods[0]!.events[0]!.uid, "a" + String.fromCharCode(13) + "b")).toThrow("事件包含无法安全写入的语法。");
		expect(() => updateTimelineEvent(split, split.periods[0]!.events[0]!.uid, "a" + String.fromCharCode(10) + "b")).toThrow("事件包含无法安全写入的语法。");
	});

	it("reports missing accDescr closing braces on the opening line", () => {
		const source = ["timeline", "    accDescr {", "      body"].join(LF);
		const error = expectUnsupported(() => parseTimeline(source));
		expect(error.reason).toBe("accDescr 块没有闭合的右花括号。");
		expect(error.line).toBe(2);
		expect(error.text).toBe("accDescr {");
		const doc = parseTimeline(["timeline", "    2024 : Event"].join(LF) + LF);
		expect(() => updateTimelineAccDescr(doc, "bad}value")).toThrow("accDescr 包含无法安全写入的语法。");
		expect(() => updateTimelineAccDescr(doc, "bad" + String.fromCharCode(13) + "value")).toThrow("accDescr 包含无法安全写入的语法。");
	});

	it("round-trips multi-line accDescr blocks and converts line format", () => {
		const source = ["timeline", "    accDescr {", "      first", "        second", "    }", "    2024 : Event"].join(LF);
		const doc = parseTimeline(source);
		expect(doc.accDescr).toBe(["first", "second"].join(LF));
		expect(doc.accDescrFormat).toBe("block");
		expect(serializeTimeline(doc)).toBe(source);
		updateTimelineAccDescr(doc, ["one", "two"].join(LF));
		expect(serializeTimeline(doc)).toBe(["timeline", "    accDescr {", "      one", "        two", "    }", "    2024 : Event"].join(LF));
		const lineDoc = parseTimeline(["timeline", "    accDescr: old", "    2024"].join(LF));
		expect(lineDoc.accDescrFormat).toBe("line");
		updateTimelineAccDescr(lineDoc, ["new one", "new two"].join(LF));
		expect(lineDoc.accDescrFormat).toBe("block");
		expect(serializeTimeline(lineDoc)).toBe(["timeline", "    accDescr {", "      new one", "      new two", "    }", "    2024"].join(LF));
	});

	it("clears blank titles but keeps blank sections and dates invalid", () => {
		const doc = parseTimeline(["timeline", "    title T", "    accTitle: A", "    2024"].join(LF));
		updateTimelineTitle(doc, "   ");
		updateTimelineAccTitle(doc, String.fromCharCode(9));
		expect(serializeTimeline(doc)).toBe(["timeline", "    2024"].join(LF));
		expect(() => updateTimelineTitle(doc, "{bad}")).toThrow("标题包含无法安全写入的语法。");
		expect(() => addTimelineSection(doc, "  ")).toThrow("分组名称不能为空。");
		expect(() => addTimelinePeriod(doc, null, " ")).toThrow("时间点不能为空。");
	});

	it("moves a commented period and its continuation across sections", () => {
		const source = [
			"timeline", "    %% section A", "    section A", "      %% about 2024", "      2024 : A1",
			"        : A1 detail", "      2025 : A2", "    %% section B", "    section B", "      2026 : B1",
		].join(LF);
		const doc = parseTimeline(source);
		moveTimelinePeriod(doc, doc.periods[0]!.uid, doc.sections[1]!.uid, 0);
		expect(serializeTimeline(doc)).toBe([
			"timeline", "    %% section A", "    section A", "      2025 : A2", "    %% section B", "    section B",
			"      %% about 2024", "      2024 : A1", "        : A1 detail", "      2026 : B1",
		].join(LF));
		const stable = serializeTimeline(doc);
		moveTimelinePeriod(doc, doc.periods.find((item) => item.date === "2025")!.uid, doc.sections[0]!.uid, 0);
		expect(serializeTimeline(doc)).toBe(stable);
	});

	it("moves a commented section as a block and reorders within a section", () => {
		const source = ["timeline", "    %% A comment", "    section A", "      2024 : A", "    %% B comment", "    section B", "      2025 : B"].join(LF);
		const doc = parseTimeline(source);
		moveTimelineSection(doc, doc.sections[0]!.uid, 1);
		expect(serializeTimeline(doc)).toBe(["timeline", "    %% B comment", "    section B", "      2025 : B", "    %% A comment", "    section A", "      2024 : A"].join(LF));
		const stable = serializeTimeline(doc);
		moveTimelineSection(doc, doc.sections[1]!.uid, 1);
		expect(serializeTimeline(doc)).toBe(stable);
		const reorder = parseTimeline(["timeline", "    section A", "      2024 : A1", "      %% between", "      2025 : A2"].join(LF));
		moveTimelinePeriod(reorder, reorder.periods[1]!.uid, reorder.sections[0]!.uid, 0);
		expect(serializeTimeline(reorder)).toBe(["timeline", "    section A", "      %% between", "      2025 : A2", "      2024 : A1"].join(LF));
	});

	it("appends periods before separator blanks in ungrouped, named and final sections", () => {
		const source = [
			"timeline", "    1900 : Ungrouped", "", "    %% about A", "    section A",
			"      1910 : First", "        : More", "  ", "", "    %% about B",
			"    section B", "      1920 : Last", "", "",
		].join(CRLF);
		const doc = parseTimeline(source);
		addTimelinePeriod(doc, null, "1901");
		addTimelinePeriod(doc, doc.sections[0]!.uid, "1911");
		addTimelinePeriod(doc, doc.sections[1]!.uid, "1921");
		expect(serializeTimeline(doc)).toBe([
			"timeline", "    1900 : Ungrouped", "    1901", "", "    %% about A", "    section A",
			"      1910 : First", "        : More", "      1911", "  ", "", "    %% about B",
			"    section B", "      1920 : Last", "      1921", "", "",
		].join(CRLF));
	});

	it("edits flat and sectioned periods without disturbing the other lane", () => {
		const source = ["timeline TD", "    1800 : Flat", "    %% S comment", "    section S", "      1900 : A", "      1910 : B"].join(LF);
		const doc = parseTimeline(source);
		updateTimelinePeriodDate(doc, doc.periods[0]!.uid, "1801");
		addTimelinePeriod(doc, null, "1850", ["Flat 2"]);
		deleteTimelinePeriod(doc, doc.periods.find((item) => item.date === "1801")!.uid);
		moveTimelinePeriod(doc, doc.periods.find((item) => item.date === "1900")!.uid, null, 0);
		expect(doc.periods.find((item) => item.date === "1900")!.sectionUid).toBeNull();
		expect(serializeTimeline(doc)).toBe([
			"timeline TD", "      1900 : A", "    1850 : Flat 2", "    %% S comment", "    section S", "      1910 : B",
		].join(LF));
		updateTimelineEvent(doc, doc.periods.find((item) => item.date === "1850")!.events[0]!.uid, "Flat two");
		deleteTimelinePeriod(doc, doc.periods.find((item) => item.date === "1910")!.uid);
		renameTimelineSection(doc, doc.sections[0]!.uid, "Renamed");
		expect(serializeTimeline(doc)).toBe([
			"timeline TD", "      1900 : A", "    1850 : Flat two", "    %% S comment", "    section Renamed",
		].join(LF));
	});

	it("preserves CRLF and the final newline through moves and appends", () => {
		const source = [
			"timeline LR", "    section A", "      2024 : First", "      2025 : Second", "    section B", "      2026 : Third",
		].join(CRLF) + CRLF;
		const doc = parseTimeline(source);
		moveTimelinePeriod(doc, doc.periods[0]!.uid, doc.sections[1]!.uid, 0);
		addTimelineEvent(doc, doc.periods.find((item) => item.date === "2025")!.uid, "More", true);
		deleteTimelinePeriod(doc, doc.periods.find((item) => item.date === "2026")!.uid);
		addTimelineSection(doc, "C");
		const out = serializeTimeline(doc);
		expect(out).toBe([
			"timeline LR", "    section A", "      2025 : Second", " ".repeat(14) + ": More", "    section B",
			"      2024 : First", "    section C",
		].join(CRLF) + CRLF);
		expect(out.endsWith(CRLF)).toBe(true);
		expect(out.split(CRLF).join("")).not.toContain(LF);
	});

	it("appends a section before trailing comments and blank lines, and keeps no-op moves stable", () => {
		const source = ["timeline", "    section A", "      2024 : Event", "    %% tail", "", ""].join(LF);
		const doc = parseTimeline(source);
		const added = addTimelineSection(doc, "B");
		expect(serializeTimeline(doc)).toBe([
			"timeline", "    section A", "      2024 : Event", "    %% tail", "    section B", "",
		].join(LF) + LF);
		const stable = serializeTimeline(doc);
		moveTimelineSection(doc, added, 1);
		expect(serializeTimeline(doc)).toBe(stable);
	});
});
