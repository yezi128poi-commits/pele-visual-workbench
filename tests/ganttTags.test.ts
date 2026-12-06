import { describe, expect, it } from "vitest";
import { ganttTagLabel, normalizeGanttTags, parseGantt, serializeGantt, toggleGanttTag } from "../src/dataModel";

describe("gantt tags", () => {
	it("normalizes case, whitespace and duplicates without reordering", () => {
		expect(normalizeGanttTags([" crit ", "DONE", "crit", "bogus", ""])).toEqual(["crit", "done"]);
	});

	it("adds a tag at the end and removes it again", () => {
		expect(toggleGanttTag(["done", "crit"], "milestone")).toEqual(["done", "crit", "milestone"]);
		expect(toggleGanttTag(["done", "crit", "milestone"], "crit")).toEqual(["done", "milestone"]);
	});

	it("ignores unknown tags instead of dropping the valid ones", () => {
		expect(toggleGanttTag(["done"], "bogus")).toEqual(["done"]);
	});

	it("labels one tag directly and collapses a set to first + count", () => {
		expect(ganttTagLabel([])).toBe("—");
		expect(ganttTagLabel(["done"])).toBe("done");
		expect(ganttTagLabel(["done", "crit"])).toBe("done +1");
	});

	it("keeps every leading tag through parse and serialize", () => {
		const doc = parseGantt(["gantt", "    dateFormat YYYY-MM-DD", "    完成关键 : done, crit, t1, 2026-11-01, 2d"].join("\n"));
		expect(doc.rows[0].tags).toEqual(["done", "crit"]);
		const out = serializeGantt(doc);
		expect(out).toContain("完成关键 :done, crit, t1, 2026-11-01, 2d");
	});
});
