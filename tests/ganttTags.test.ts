import { describe, expect, it } from "vitest";
import { GANTT_TAGS, parseGantt, serializeGantt, setGanttTaskTag } from "../src/ganttModel";

const source = "gantt\n    dateFormat YYYY-MM-DD\n    完成关键 : done, crit, t1, 2026-11-01, 2d";

describe("gantt tags", () => {
	it("reads stacked source tags in order", () => {
		expect(parseGantt(source).tasks[0]!.tags).toEqual(["done", "crit"]);
	});
	it("appends a new tag without reordering existing tags", () => {
		const doc = parseGantt(source);
		expect(setGanttTaskTag(doc, doc.tasks[0]!.uid, "milestone", true).tasks[0]!.tags).toEqual(["done", "crit", "milestone"]);
	});
	it("removes only the requested tag", () => {
		const doc = parseGantt(source);
		expect(serializeGantt(setGanttTaskTag(doc, doc.tasks[0]!.uid, "crit", false))).toBe(source.replace("crit, ", ""));
	});
	it("supports the host vertical marker tag along with the other statuses", () => {
		expect(GANTT_TAGS).toEqual(expect.arrayContaining(["vert", "done", "crit", "active", "milestone"]));
	});
	it("keeps the untouched tag prefix byte for byte", () => {
		expect(serializeGantt(parseGantt(source))).toBe(source);
	});
});
