import { describe, expect, it } from "vitest";
import {
	deleteJourneySection,
	journeyDraft,
	moveJourneyTask,
	parseJourney,
	serializeJourney,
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

function reparse(source: string): { sections: string[]; tasks: string[] } {
	const doc = parseJourney(source);
	return {
		sections: doc.sections.map((section) => section.name),
		tasks: doc.tasks.map((task) => (task.sectionId ?? "unfiled") + ":" + task.name + ":" + task.score + ":" + task.actors.join(",")),
	};
}

describe("journey layout moves", () => {
	it("reorders tasks in one section and keeps unrelated rows", () => {
		const source = lines(
			"journey",
			"    section A",
			"      One: 5",
			"      Two: 4",
			"    section B",
			"      Three: 3",
		);
		const out = edit(source, (draft) => {
			const two = draft.tasks.find((task) => task.name === "Two");
			draft.tasks = moveJourneyTask(draft, two?.id ?? "", draft.sections[0].id, 0).tasks;
		});
		expect(out).toBe(lines(
			"journey",
			"    section A",
			"      Two: 4",
			"      One: 5",
			"    section B",
			"      Three: 3",
		));
		expect(reparse(out).tasks).toEqual(["s1:Two:4:", "s1:One:5:", "s2:Three:3:"]);
	});

	it("moves attached comments with the task and reindents for the target section", () => {
		const source = lines(
			"journey",
			"    section A",
			"      %% A note",
			"      One: 5",
			"      Two: 4",
			"    section B",
			"      Three: 3",
		);
		const out = edit(source, (draft) => {
			const one = draft.tasks.find((task) => task.name === "One");
			draft.tasks = moveJourneyTask(draft, one?.id ?? "", draft.sections[1].id, 1).tasks;
		});
		expect(out).toBe(lines(
			"journey",
			"    section A",
			"      Two: 4",
			"    section B",
			"      Three: 3",
			"      %% A note",
			"      One: 5",
		));
		expect(reparse(out).tasks).toEqual(["s1:Two:4:", "s2:Three:3:", "s2:One:5:"]);
	});

	it("moves a task into an empty section", () => {
		const source = lines(
			"journey",
			"    section A",
			"      One: 5",
			"    section Empty",
		);
		const out = edit(source, (draft) => {
			const one = draft.tasks[0];
			draft.tasks = moveJourneyTask(draft, one.id, draft.sections[1].id, 0).tasks;
		});
		expect(out).toBe(lines(
			"journey",
			"    section A",
			"    section Empty",
			"      One: 5",
		));
		expect(reparse(out).tasks).toEqual(["s2:One:5:"]);
	});

	it("moves a task to unfiled before the first section", () => {
		const source = lines(
			"journey",
			"    title Day",
			"    section A",
			"      One: 5",
		);
		const out = edit(source, (draft) => {
			const one = draft.tasks[0];
			draft.tasks = moveJourneyTask(draft, one.id, null, 0).tasks;
		});
		expect(out).toBe(lines(
			"journey",
			"    title Day",
			"    One: 5",
			"    section A",
		));
		expect(reparse(out).tasks).toEqual(["unfiled:One:5:"]);
	});

	it("moves a task from a later section to unfiled without falling back to its previous section", () => {
		const source = lines(
			"journey",
			"    section A",
			"      One: 5",
			"    section B",
			"      %% Two note",
			"      Two: 4",
		);
		const out = edit(source, (draft) => {
			const two = draft.tasks[1];
			draft.tasks = moveJourneyTask(draft, two.id, null, 0).tasks;
		});
		expect(out).toBe(lines(
			"journey",
			"    %% Two note",
			"    Two: 4",
			"    section A",
			"      One: 5",
			"    section B",
		));
		expect(reparse(out).tasks).toEqual(["unfiled:Two:4:", "s1:One:5:"]);
	});

	it("moves one of two identical raw task rows by its stable body index", () => {
		const source = lines(
			"journey",
			"    section A",
			"      %% first",
			"      Same: 5",
			"    section B",
			"      %% second",
			"      Same: 5",
		);
		const out = edit(source, (draft) => {
			const second = draft.tasks[1];
			draft.tasks = moveJourneyTask(draft, second.id, draft.sections[0].id, 0).tasks;
		});
		expect(out).toBe(lines(
			"journey",
			"    section A",
			"      %% second",
			"      Same: 5",
			"      %% first",
			"      Same: 5",
			"    section B",
		));
		expect(reparse(out).tasks).toEqual(["s1:Same:5:", "s1:Same:5:"]);
	});

	it("moves tasks between duplicate section names by section id", () => {
		const source = lines(
			"journey",
			"    section Keep",
			"      One: 5",
			"    section Keep",
			"      Two: 4",
		);
		const out = edit(source, (draft) => {
			const two = draft.tasks[1];
			draft.tasks = moveJourneyTask(draft, two.id, draft.sections[0].id, 1).tasks;
		});
		expect(out).toBe(lines(
			"journey",
			"    section Keep",
			"      One: 5",
			"      Two: 4",
			"    section Keep",
		));
		expect(reparse(out).sections).toEqual(["Keep", "Keep"]);
		expect(reparse(out).tasks).toEqual(["s1:One:5:", "s1:Two:4:"]);
	});

	it("deletes a middle section and appends its tasks to the previous section", () => {
		const source = lines(
			"journey",
			"    section A",
			"      One: 5",
			"    section B",
			"      Two: 4",
			"      Three: 3",
			"    section C",
			"      Four: 2",
		);
		const out = edit(source, (draft) => {
			const next = deleteJourneySection(draft, draft.sections[1].id);
			draft.sections = next.sections;
			draft.tasks = next.tasks;
		});
		expect(out).toBe(lines(
			"journey",
			"    section A",
			"      One: 5",
			"      Two: 4",
			"      Three: 3",
			"    section C",
			"      Four: 2",
		));
		expect(reparse(out).tasks).toEqual(["s1:One:5:", "s1:Two:4:", "s1:Three:3:", "s2:Four:2:"]);
	});

	it("deletes the first section into unfiled and updates the draft, not just the header", () => {
		const source = lines(
			"journey",
			"    section A",
			"      One: 5",
			"    section B",
			"      Two: 4",
		);
		const doc = parseJourney(source);
		const draft = journeyDraft(doc);
		const next = deleteJourneySection(draft, draft.sections[0].id);
		expect(next.tasks[0].sectionId).toBeNull();
		expect(serializeJourney(doc, next)).toBe(lines(
			"journey",
			"    One: 5",
			"    section B",
			"      Two: 4",
		));
	});

	it("deleting one of two identical rows keeps the attached comment of the other row", () => {
		const source = lines(
			"journey",
			"    section A",
			"      %% keep",
			"      Same: 5",
			"      %% drop",
			"      Same: 5",
		);
		const out = edit(source, (draft) => {
			draft.tasks = draft.tasks.filter((task) => task.id !== draft.tasks[1].id);
		});
		expect(out).toBe(lines(
			"journey",
			"    section A",
			"      %% keep",
			"      Same: 5",
		));
	});

	it("keeps a comment separated by a blank line in place", () => {
		const source = lines(
			"journey",
			"    section A",
			"      %% section note",
			"",
			"      One: 5",
			"    section B",
		);
		const out = edit(source, (draft) => {
			const one = draft.tasks[0];
			draft.tasks = moveJourneyTask(draft, one.id, draft.sections[1].id, 0).tasks;
		});
		expect(out).toBe(lines(
			"journey",
			"    section A",
			"      %% section note",
			"",
			"    section B",
			"      One: 5",
		));
	});

	it("only rewrites the edited task line and keeps comments and siblings byte-identical", () => {
		const source = lines(
			"journey",
			"    section A",
			"      %% keep",
			"      One: 5: Me",
			"      Two: 4 # trailing",
		);
		const out = edit(source, (draft) => {
			draft.tasks[0].score = 2;
		});
		expect(out).toBe(lines(
			"journey",
			"    section A",
			"      %% keep",
			"      One: 2: Me",
			"      Two: 4 # trailing",
		));
	});

	it("preserves CRLF while reordering", () => {
		const source = [
			"journey",
			"    section A",
			"      One: 5",
			"      Two: 4",
		].join(CRLF) + CRLF;
		const out = edit(source, (draft) => {
			const two = draft.tasks[1];
			draft.tasks = moveJourneyTask(draft, two.id, draft.sections[0].id, 0).tasks;
		});
		expect(out).toBe([
			"journey",
			"    section A",
			"      Two: 4",
			"      One: 5",
		].join(CRLF) + CRLF);
	});

	it("reparses a cross-section move to the same ownership and order", () => {
		const source = lines(
			"journey",
			"    section A",
			"      One: 5",
			"      Two: 4",
			"    section B",
			"      Three: 3",
		);
		const out = edit(source, (draft) => {
			const two = draft.tasks[1];
			draft.tasks = moveJourneyTask(draft, two.id, draft.sections[1].id, 0).tasks;
		});
		const doc = parseJourney(out);
		expect(doc.tasks.map((task) => [task.sectionId, task.name, task.score])).toEqual([
			[doc.sections[0].id, "One", 5],
			[doc.sections[1].id, "Two", 4],
			[doc.sections[1].id, "Three", 3],
		]);
	});

	it("appends a new section with moved and new tasks, then reparses ownership", () => {
		const source = lines(
			"journey",
			"    section A",
			"      One: 5",
			"    section B",
			"      Three: 3",
		);
		const out = edit(source, (draft) => {
			draft.sections.push({ id: "new-section", name: "新分段" });
			const one = draft.tasks[0];
			draft.tasks = moveJourneyTask(draft, one.id, "new-section", 0).tasks;
			draft.tasks.push({ id: "new-task", sectionId: "new-section", name: "新任务", score: 2, actors: ["我"] });
		});
		expect(out).toContain(lines("    section 新分段", "      One: 5", "      新任务: 2: 我"));
		const doc = parseJourney(out);
		expect(doc.sections.map((section) => section.name)).toEqual(["A", "B", "新分段"]);
		expect(doc.tasks.map((task) => [doc.sections.find((section) => section.id === task.sectionId)?.name, task.name, task.score])).toEqual([
			["B", "Three", 3],
			["新分段", "One", 5],
			["新分段", "新任务", 2],
		]);
	});
});
