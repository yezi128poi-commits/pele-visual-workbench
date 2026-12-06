import { describe, expect, it } from "vitest";
import {
	JourneyUnsupportedError,
	journeyDraft,
	parseJourney,
	serializeJourney,
	validateJourneyDraft,
	type JourneyDraft,
} from "../src/journeyModel";

const LF = String.fromCharCode(10);
const CRLF = String.fromCharCode(13) + LF;

function lines(...values: string[]): string {
	return values.join(LF);
}

function edit(source: string, change: (draft: JourneyDraft) => void): string {
	const doc = parseJourney(source);
	const draft = journeyDraft(doc);
	change(draft);
	return serializeJourney(doc, draft);
}

function unsupported(source: string): JourneyUnsupportedError {
	try {
		parseJourney(source);
	} catch (error) {
		if (error instanceof JourneyUnsupportedError) return error;
		throw error;
	}
	throw new Error("expected JourneyUnsupportedError");
}

const OFFICIAL = lines(
	"journey",
	"    title My working day",
	"    section Go to work",
	"      Make tea: 5: Me",
	"      Go upstairs: 3: Me",
	"      Do work: 1: Me, Cat",
	"    section Go home",
	"      Go downstairs: 5: Me",
	"      Sit down: 5: Me",
);

describe("journey model structure", () => {
	it("parses the official example and keeps every byte when unchanged", () => {
		const doc = parseJourney(OFFICIAL);
		expect(doc.title).toBe("My working day");
		expect(doc.sections.map((section) => section.name)).toEqual(["Go to work", "Go home"]);
		expect(doc.tasks.map((task) => [task.name, task.score, task.actors.join("+")])).toEqual([
			["Make tea", 5, "Me"],
			["Go upstairs", 3, "Me"],
			["Do work", 1, "Me+Cat"],
			["Go downstairs", 5, "Me"],
			["Sit down", 5, "Me"],
		]);
		expect(doc.tasks[2].sectionId).toBe(doc.sections[0].id);
		expect(doc.tasks[3].sectionId).toBe(doc.sections[1].id);
		expect(serializeJourney(doc, journeyDraft(doc))).toBe(OFFICIAL);
	});

	it("keeps frontmatter, comments, CRLF and a final newline", () => {
		const source = [
			"---",
			"title: 配置",
			"---",
			"%% 块前说明",
			"journey",
			"    title 中文标题 # 行尾",
			"    section 出发",
			"      %% 任务说明",
			"      泡茶: 5: 我, 猫",
			"",
		].join(CRLF);
		const doc = parseJourney(source);
		expect(doc.eol).toBe(CRLF);
		expect(doc.leading).toEqual(["---", "title: 配置", "---", "%% 块前说明"]);
		expect(serializeJourney(doc, journeyDraft(doc))).toBe(source);
		const out = edit(source, (draft) => {
			draft.tasks[0].score = 4;
		});
		expect(out).toBe(source.replace("泡茶: 5: 我, 猫", "泡茶: 4: 我, 猫"));
	});

	it("allows sections without tasks, tasks without sections and duplicate section names", () => {
		const source = lines(
			"journey",
			"    A: 3",
			"    section Empty",
			"    section Keep",
			"      One: 1",
			"    section Keep",
			"      Two: 2",
		);
		const doc = parseJourney(source);
		expect(doc.sections.map((section) => section.name)).toEqual(["Empty", "Keep", "Keep"]);
		expect(doc.tasks.map((task) => task.sectionId)).toEqual([null, doc.sections[1].id, doc.sections[2].id]);
		expect(serializeJourney(doc, journeyDraft(doc))).toBe(source);
	});

	it("allows a journey with only a title, or no title at all", () => {
		const titleOnly = lines("journey", "    title 只有标题");
		expect(serializeJourney(parseJourney(titleOnly), journeyDraft(parseJourney(titleOnly)))).toBe(titleOnly);
		const bare = lines("journey", "    section A", "      One: 1");
		const doc = parseJourney(bare);
		expect(doc.title).toBe("");
		expect(serializeJourney(doc, journeyDraft(doc))).toBe(bare);
	});
});

describe("journey line fidelity", () => {
	it("changes only the target task line and preserves trailing comments", () => {
		const source = lines(
			"journey",
			"    title Day # keep",
			"    section A # section note",
			"      One: 3: Me # task note",
			"      Two: 4: Me, Cat",
		);
		const out = edit(source, (draft) => {
			draft.tasks[0].score = 5;
		});
		expect(out).toBe(source.replace("One: 3: Me # task note", "One: 5: Me # task note"));
	});

	it("changes names and actors without touching other rows", () => {
		const source = lines("journey", "    section A", "      One: 3: Me, Cat", "      Two: 4");
		const out = edit(source, (draft) => {
			draft.tasks[0].name = "One changed";
			draft.tasks[0].actors = ["Me"];
			draft.tasks[1].actors = ["Cat", "Dog"];
		});
		expect(out).toBe(lines("journey", "    section A", "      One changed: 3: Me", "      Two: 4: Cat, Dog"));
	});

	it("renames a section and keeps its trailing comment", () => {
		const source = lines("journey", "    section Old # keep", "      One: 3");
		const out = edit(source, (draft) => {
			draft.sections[0].name = "New";
		});
		expect(out).toBe(lines("journey", "    section New # keep", "      One: 3"));
	});

	it("deletes only the selected task", () => {
		const source = lines("journey", "    section A", "      One: 3", "      Two: 4", "      Three: 5");
		const out = edit(source, (draft) => {
			draft.tasks = draft.tasks.filter((task) => task.name !== "Two");
		});
		expect(out).toBe(lines("journey", "    section A", "      One: 3", "      Three: 5"));
	});

	it("adds a task after the last task of its section", () => {
		const source = lines("journey", "    section A", "      One: 3", "    section B", "      Two: 4");
		const out = edit(source, (draft) => {
			draft.tasks.push({ id: "new", sectionId: draft.sections[0].id, name: "New", score: 5, actors: ["Me"] });
		});
		expect(out).toBe(lines("journey", "    section A", "      One: 3", "      New: 5: Me", "    section B", "      Two: 4"));
	});

	it("adds a task to an empty section before the next section", () => {
		const source = lines("journey", "    section A", "    section B", "      Two: 4");
		const out = edit(source, (draft) => {
			draft.tasks.push({ id: "new", sectionId: draft.sections[0].id, name: "New", score: 2, actors: [] });
		});
		expect(out).toBe(lines("journey", "    section A", "      New: 2", "    section B", "      Two: 4"));
	});

	it("adds a section at the end of the body", () => {
		const source = lines("journey", "    section A", "      One: 3");
		const out = edit(source, (draft) => {
			draft.sections.push({ id: "new-section", name: "New" });
		});
		expect(out).toBe(lines("journey", "    section A", "      One: 3", "    section New"));
	});

	it("deletes the first section header and moves its tasks to unfiled", () => {
		const source = lines("journey", "    section A", "      One: 3", "    section B", "      Two: 4");
		const out = edit(source, (draft) => {
			draft.sections = draft.sections.filter((section) => section.name !== "A");
		});
		expect(out).toBe(lines("journey", "    One: 3", "    section B", "      Two: 4"));
	});

	it("deletes a title line without disturbing the rest", () => {
		const source = lines("journey", "    title Day", "    section A", "      One: 3");
		const out = edit(source, (draft) => {
			draft.title = "";
		});
		expect(out).toBe(lines("journey", "    section A", "      One: 3"));
	});
});

describe("journey accessibility fields", () => {
	const SOURCE = lines(
		"journey",
		"    title Day",
		"    accTitle: Accessible",
		"    accDescr {",
		"      line one",
		"      line two",
		"    }",
		"    section A",
		"      One: 3",
	);

	it("round-trips a block accDescr untouched", () => {
		const doc = parseJourney(SOURCE);
		expect(doc.accDescr).toBe("line one" + LF + "line two");
		expect(serializeJourney(doc, journeyDraft(doc))).toBe(SOURCE);
	});

	it("turns a block accDescr into a single line", () => {
		const out = edit(SOURCE, (draft) => {
			draft.accDescr = "just one line";
		});
		expect(out).toBe(lines("journey", "    title Day", "    accTitle: Accessible", "    accDescr: just one line", "    section A", "      One: 3"));
	});

	it("keeps a block when the edited value is multiline", () => {
		const out = edit(SOURCE, (draft) => {
			draft.accDescr = "one" + LF + "two" + LF + "three";
		});
		expect(out).toContain("    accDescr {");
		expect(out).toContain("      one");
		expect(out).toContain("      two");
		expect(out).toContain("      three");
		expect(out).toContain("    section A");
	});

	it("turns a single-line accDescr into a block", () => {
		const source = lines("journey", "    accDescr: one", "    section A", "      One: 3");
		const out = edit(source, (draft) => {
			draft.accDescr = "one" + LF + "two";
		});
		expect(out).toBe(lines("journey", "    accDescr {", "      one", "      two", "    }", "    section A", "      One: 3"));
	});

	it("adds title, accTitle and accDescr in header order", () => {
		const source = lines("journey", "    section A", "      One: 3");
		const out = edit(source, (draft) => {
			draft.title = "Day";
			draft.accTitle = "Accessible";
			draft.accDescr = "one" + LF + "two";
		});
		expect(out).toBe(lines("journey", "    title Day", "    accTitle: Accessible", "    accDescr {", "      one", "      two", "    }", "    section A", "      One: 3"));
	});
});

describe("journey unsupported syntax", () => {
	it("rejects scores outside 1-5, decimals, negatives and non-numbers", () => {
		for (const score of ["0", "6", "2.5", "-1", "x"]) {
			const error = unsupported(lines("journey", "    A: " + score));
			expect(error.line).toBe(2);
			expect(error.text).toContain("A:");
		}
	});

	it("rejects ambiguous task names and extra colons", () => {
		expect(() => parseJourney(lines("journey", "    A:B: 3"))).toThrow(JourneyUnsupportedError);
		expect(unsupported(lines("journey", "    A;B: 3")).reason).toContain("任务名");
		expect(unsupported(lines("journey", "    A: 3: Me: Cat")).reason).toContain("多个冒号");
		expect(unsupported(lines("journey", "    A: 3: ;")).reason).toContain("分号");
	});

	it("rejects unknown lines and duplicate headers", () => {
		expect(() => parseJourney(lines("journey", "    hello"))).toThrow(JourneyUnsupportedError);
		expect(() => parseJourney(lines("journey", "    title A", "    title B"))).toThrow(/多次/);
	});

	it("rejects headers after the body starts", () => {
		expect(() => parseJourney(lines("journey", "    section A", "      One: 3", "    title Late"))).toThrow(JourneyUnsupportedError);
	});

	it("rejects an unclosed accDescr block", () => {
		expect(() => parseJourney(lines("journey", "    accDescr {", "      one"))).toThrow(/没有闭合/);
	});

	it("rejects mixed line endings", () => {
		const source = "journey" + CRLF + "    section A" + LF + "      One: 3";
		expect(() => parseJourney(source)).toThrow(/混用/);
	});
});

describe("journey draft validation", () => {
	it("accepts a title containing a colon and rejects separators", () => {
		const doc = parseJourney(lines("journey", "    section A", "      One: 3"));
		const draft = journeyDraft(doc);
		draft.title = "Day: part 2";
		expect(validateJourneyDraft(draft)).toEqual([]);
		draft.title = "Day; part 2";
		expect(validateJourneyDraft(draft)[0].message).toContain("分号");
	});
});
