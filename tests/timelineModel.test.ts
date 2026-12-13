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
});
