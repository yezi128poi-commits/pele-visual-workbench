import { describe, expect, it } from "vitest";
import { parse } from "pele";
import {
	KanbanUnsupportedError,
	moveKanbanCard,
	moveKanbanColumn,
	addKanbanCard,
	addKanbanColumn,
	deleteKanbanCard,
	deleteKanbanColumn,
	parseKanban,
	renameKanbanCard,
	renameKanbanColumn,
	serializeKanban,
	setKanbanCardMetadata,
} from "../src/kanbanModel";

const EOL = "\r\n";
const OFFICIAL_SIMPLE = [
	"kanban",
	"todo[Todo]",
	"  id3[Update Database Function]@{ ticket: MC-2037, assigned: 'knsv', priority: 'High' }",
].join(EOL);

const OFFICIAL_RICH = [
	"---",
	"config:",
	"  kanban:",
	"    ticketBaseUrl: 'https://mermaidchart.atlassian.net/browse/#TICKET#'",
	"---",
	"kanban",
	"  Todo",
	"    [Create Documentation]",
	"    docs[Create Blog about the new diagram]",
	"  [In progress]",
	"    id6[Create renderer so that it works in all cases. We also add some extra text here for testing purposes. And some more just for the extra flare.]",
	"  id9[Ready for deploy]",
	"    id8[Design grammar]@{ assigned: 'knsv' }",
	"  id10[Ready for test]",
	"    id4[Create parsing tests]@{ ticket: MC-2038, assigned: 'K.Sveidqvist', priority: 'High' }",
	"    id66[last item]@{ priority: 'Very Low', assigned: 'knsv' }",
	"  id11[Done]",
	"    id5[define getData]",
	"    id2[Title of diagram is more than 100 chars when user duplicates diagram with 100 char]@{ ticket: MC-2036, priority: 'Very High'}",
	"    id3[Update DB function]@{ ticket: MC-2037, assigned: knsv, priority: 'High' }",
	"",
	"  id12[Can't reproduce]",
	"    id3[Weird flickering in Firefox]",
].join(EOL);

describe("Kanban model fidelity", () => {
	it("round-trips the first official Kanban example byte-for-byte", () => {
		expect(serializeKanban(parseKanban(OFFICIAL_SIMPLE))).toBe(OFFICIAL_SIMPLE);
	});

	it("round-trips the frontmatter and full official Kanban example byte-for-byte", () => {
		expect(serializeKanban(parseKanban(OFFICIAL_RICH))).toBe(OFFICIAL_RICH);
	});

	it("assigns distinct internal identities to repeated source IDs without changing them", () => {
		const doc = parseKanban(OFFICIAL_RICH);
		const duplicateCards = doc.columns.flatMap((column) => column.cards).filter((card) => card.sourceId === "id3");
		expect(duplicateCards).toHaveLength(2);
		expect(new Set(duplicateCards.map((card) => card.uid)).size).toBe(2);
		expect(serializeKanban(doc)).toBe(OFFICIAL_RICH);
	});

	it("replaces only the requested metadata value and preserves unknown metadata", () => {
		const source = [
			"kanban",
			"  Todo",
			'    id7[Task]@{ ticket: T-7, assigned: "Ada Lovelace", priority: High, custom: "keep, comma" }',
		].join(EOL);
		const doc = parseKanban(source);
		const card = doc.columns[0]!.cards[0]!;
		setKanbanCardMetadata(doc, card.uid, "priority", "Very High");
		expect(serializeKanban(doc)).toBe(source.replace("priority: High", "priority: 'Very High'"));
		expect(doc.columns[0]!.cards[0]!.metadata.custom).toBe("keep, comma");
	});

	it("retains the existing double-quote style when editing a quoted field", () => {
		const source = ["kanban", "  Todo", '    id1[Task]@{ assigned: "Ada Lovelace" }'].join(EOL);
		const doc = parseKanban(source);
		setKanbanCardMetadata(doc, doc.columns[0]!.cards[0]!.uid, "assigned", "Grace Hopper");
		expect(serializeKanban(doc)).toBe(source.replace('"Ada Lovelace"', '"Grace Hopper"'));
	});

	it("adds supported metadata using a local line edit and round-trips quoted and unquoted values", () => {
		const source = ["kanban", "  Todo", "    id1[Task]"].join(EOL);
		const doc = parseKanban(source);
		setKanbanCardMetadata(doc, doc.columns[0]!.cards[0]!.uid, "assigned", "Jane Doe");
		expect(serializeKanban(doc)).toBe(source + "@{ assigned: 'Jane Doe' }");
		const reparsed = parseKanban(serializeKanban(doc));
		expect(reparsed.columns[0]!.cards[0]!.metadata.assigned).toBe("Jane Doe");
	});

	it("adds all three metadata fields to a new card with Pele-compatible quoting", () => {
		const source = ["kanban", "  Todo", "    %% note", "    Existing[Keep]"].join(EOL);
		const doc = parseKanban(source);
		const uid = addKanbanCard(doc, doc.columns[0]!.uid, "新建卡片");
		const assigned = "O'Neil, \"QA\" \\ Team }";
		setKanbanCardMetadata(doc, uid, "ticket", "QA");
		setKanbanCardMetadata(doc, uid, "assigned", assigned);
		setKanbanCardMetadata(doc, uid, "priority", "Very High");
		const saved = serializeKanban(doc);
		expect(saved).toBe(source + EOL + '    [新建卡片]@{ ticket: QA, assigned: "O\'Neil, \\u0022QA\\u0022 \\\\ Team \\u007d", priority: \'Very High\' }');
		expect(parse(saved)).toMatchObject({
			sections: [{ items: [{ label: "Keep" }, { label: "新建卡片", ticket: "QA", assigned, priority: "Very High" }] }],
		});
		expect(parseKanban(saved).columns[0]!.cards[1]!.metadata).toEqual({ ticket: "QA", assigned, priority: "Very High" });
		setKanbanCardMetadata(doc, uid, "ticket", "");
		const cleared = serializeKanban(doc);
		expect(cleared).toBe(saved.replace("ticket: QA", "ticket: ''"));
		expect(() => parse(cleared)).not.toThrow();
		expect(parseKanban(cleared).columns[0]!.cards[1]!.metadata.ticket).toBe("");
	});

	it("moves cards with their preceding comments and leaves the emptied column in place", () => {
		const source = [
			"kanban",
			"  Todo",
			"    %% attached to Alpha",
			"    idA[Alpha]",
			"  Doing",
			"    idB[Beta]",
		].join(EOL);
		const doc = parseKanban(source);
		const alpha = doc.columns[0]!.cards[0]!;
		const doingUid = doc.columns[1]!.uid;
		moveKanbanCard(doc, alpha.uid, doingUid, 0);
		expect(doc.columns.map((column) => column.title)).toEqual(["Todo", "Doing"]);
		expect(doc.columns[0]!.cards).toHaveLength(0);
		expect(doc.columns[1]!.cards.map((card) => card.title)).toEqual(["Alpha", "Beta"]);
		expect(serializeKanban(doc)).toBe([
			"kanban",
			"  Todo",
			"  Doing",
			"    %% attached to Alpha",
			"    idA[Alpha]",
			"    idB[Beta]",
		].join(EOL));
	});

	it("moves a column and all of its card rows as one source-preserving group", () => {
		const source = ["kanban", "  Todo", "    a[Alpha]", "  Doing", "    b[Beta]", "  Done", "    c[Gamma]"].join(EOL);
		const doc = parseKanban(source);
		moveKanbanColumn(doc, doc.columns[0]!.uid, 2);
		expect(doc.columns.map((column) => column.title)).toEqual(["Doing", "Done", "Todo"]);
		expect(doc.columns.map((column) => column.cards[0]?.title)).toEqual(["Beta", "Gamma", "Alpha"]);
	});

	it("preserves empty columns and line endings when a card moves away", () => {
		const source = ["kanban", "  Empty", "  Full", "    card[Task]", ""].join(EOL);
		const doc = parseKanban(source);
		moveKanbanCard(doc, doc.columns[1]!.cards[0]!.uid, doc.columns[0]!.uid, 0);
		const output = serializeKanban(doc);
		expect(doc.columns.map((column) => column.title)).toEqual(["Empty", "Full"]);
		expect(doc.columns[1]!.cards).toHaveLength(0);
		expect(output).toContain(EOL);
		expect(output.endsWith(EOL)).toBe(true);
	});

	it("adds, renames, and deletes columns and cards while retaining unrelated source rows", () => {
		const source = [
			"---", "title: keep", "---", "kanban", "  %% column note", "  Todo", "    %% card note",
			"    id3[First]@{ ticket: T-1 }", "  Done", "    id3[Second]", "",
		].join(EOL);
		const doc = parseKanban(source);
		const baseline = serializeKanban(doc);
		const addedColumn = addKanbanColumn(doc, "Review");
		expect(doc.columns.at(-1)?.uid).toBe(addedColumn);
		const addedCard = addKanbanCard(doc, addedColumn, "Check release");
		renameKanbanColumn(doc, addedColumn, "Reviewed");
		renameKanbanCard(doc, addedCard, "Check final release");
		setKanbanCardMetadata(doc, addedCard, "ticket", "T-9");
		const expected = baseline.slice(0, baseline.length - EOL.length)
			+ EOL + "  Reviewed" + EOL + "    [Check final release]@{ ticket: T-9 }" + EOL;
		expect(serializeKanban(doc)).toBe(expected);
		deleteKanbanCard(doc, addedCard);
		deleteKanbanColumn(doc, addedColumn);
		expect(serializeKanban(doc)).toBe(baseline);
		expect(serializeKanban(doc)).toContain("title: keep");
		expect(serializeKanban(doc).match(/id3\[/g)).toHaveLength(2);
	});

	it("deletes only the selected duplicate-ID card by its internal uid", () => {
		const doc = parseKanban(OFFICIAL_RICH);
		const duplicates = doc.columns.flatMap((column) => column.cards).filter((card) => card.sourceId === "id3");
		deleteKanbanCard(doc, duplicates[0]!.uid);
		const output = serializeKanban(doc);
		expect(output).not.toContain("id3[Update DB function]");
		expect(output).toContain("id3[Weird flickering in Firefox]");
	});

	it("inserts a card before comments attached to the following column", () => {
		const source = ["kanban", "  Todo", "    a[Alpha]", "  %% stays with Done", "  Done", "    b[Beta]"].join(EOL);
		const doc = parseKanban(source);
		addKanbanCard(doc, doc.columns[0]!.uid, "New task");
		expect(serializeKanban(doc)).toBe([
			"kanban", "  Todo", "    a[Alpha]", "    [New task]", "  %% stays with Done", "  Done", "    b[Beta]",
		].join(EOL));
	});

	it("falls back with physical line numbers for unsupported directives", () => {
		for (const directive of ["::: columns", "mystery: command"]) {
			const source = ["---", "title: preserved", "---", "kanban", "  Todo", "    card[A]", directive].join(EOL);
			try {
				parseKanban(source);
				expect.fail("expected unsupported directive fallback");
			} catch (error) {
				expect(error).toBeInstanceOf(KanbanUnsupportedError);
				expect(error).toMatchObject({ line: 7, text: directive });
			}
		}
	});

	it("falls back with a line number for malformed metadata but safely retains unknown keys", () => {
		const safe = parseKanban(["kanban", "  Todo", "    task[A]@{ extra: keep, priority: High }"].join(EOL));
		expect(safe.columns[0]!.cards[0]!.metadata.extra).toBe("keep");
		const malformed = ["kanban", "  Todo", '    task[A]@{ assigned: "unterminated }'].join(EOL);
		try {
			parseKanban(malformed);
			expect.fail("expected malformed metadata fallback");
		} catch (error) {
			expect(error).toBeInstanceOf(KanbanUnsupportedError);
			expect(error).toMatchObject({ line: 3 });
		}
	});
});
