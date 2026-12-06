import { describe, expect, it } from "vitest";
import { detectKind, hasFrontmatter, parseGantt, parsePie, serializeGantt, serializePie } from "../src/dataModel";
import { specForKind } from "../src/formSpec";

describe("pie editor model", () => {
	const source = ['pie', '    title 时间分配', '    "工作" : 40', '    "休息" : 10'].join("\n");

	it("parses rows and title", () => {
		const doc = parsePie(source);
		expect(doc.title).toBe("时间分配");
		expect(doc.rows).toEqual([
			{ label: "工作", value: "40" },
			{ label: "休息", value: "10" },
		]);
	});

	it("round-trips through serialize", () => {
		const again = parsePie(serializePie(parsePie(source)));
		expect(again.rows.length).toBe(2);
		expect(again.title).toBe("时间分配");
	});

	it("keeps a title written on the pie header line", () => {
		const doc = parsePie(["pie title 时间分配", '    "工作" : 40'].join("\n"));
		expect(doc.title).toBe("时间分配");
		const out = serializePie(doc);
		expect(out.startsWith("pie title 时间分配\n")).toBe(true);
		doc.title = "新标题";
		expect(serializePie(doc).startsWith("pie title 新标题\n")).toBe(true);
	});

	it("keeps showData and title when both are on the pie header line", () => {
		const doc = parsePie(["pie showData title 时间分配", '    "工作" : 40'].join("\n"));
		expect(doc.showData).toBe(true);
		expect(doc.title).toBe("时间分配");
	});

	it("keeps unknown lines as trailing", () => {
		const doc = parsePie(["pie", "    title 占比", '    "A" : 1', "    showData"].join("\n"));
		expect(doc.showData).toBe(true);
	});
});

describe("gantt editor model", () => {
	const source = [
		"gantt",
		"    title 项目排期",
		"    dateFormat YYYY-MM-DD",
		"    section 设计",
		"    需求分析 :a1, 2025-01-06, 5d",
		"    原型设计 :a2, after a1, 4d",
		"    section 开发",
		"    编码 :b1, 2025-01-20, 10d",
	].join("\n");

	it("parses sections, dates and after-dependencies", () => {
		const doc = parseGantt(source);
		expect(doc.title).toBe("项目排期");
		expect(doc.rows.length).toBe(3);
		expect(doc.rows[0]).toMatchObject({ name: "需求分析", id: "a1", start: "2025-01-06", section: "设计" });
		expect(doc.rows[1]).toMatchObject({ name: "原型设计", dep: "a1", start: "" });
		expect(doc.rows[2].section).toBe("开发");
	});

	it("round-trips and keeps after-dependencies", () => {
		const out = serializeGantt(parseGantt(source));
		expect(out).toContain("section 设计");
		expect(out).toContain("原型设计 :a2, after a1, 4d");
		expect(parseGantt(out).rows.length).toBe(3);
	});

	it("keeps rows without ids as two fields", () => {
		const out = serializeGantt({
			title: "",
			dateFormat: "YYYY-MM-DD",
			trailing: [],
			rows: [{ name: "写文档", id: "", start: "2025-02-01", duration: "2d", dep: "", section: "" }],
		});
		expect(out).toContain("写文档 :2025-02-01, 2d");
		expect(parseGantt(out).rows[0]).toMatchObject({ id: "", start: "2025-02-01", duration: "2d" });
	});

	it("reads Pele's tag prefix instead of treating it as the id", () => {
		const src = ["gantt", "    dateFormat HH:mm", "    axisFormat %H:%M", "    Initial milestone : milestone, m1, 17:49, 2m"].join("\n");
		const doc = parseGantt(src);
		expect(doc.rows[0]).toMatchObject({ tags: ["milestone"], id: "m1", start: "17:49", duration: "2m" });
		const out = serializeGantt(doc);
		expect(out).toContain("Initial milestone :milestone, m1, 17:49, 2m");
	});

	it("keeps a no-id HH:mm row readable", () => {
		const src = ["gantt", "    dateFormat HH:mm", "    axisFormat %H:%M", "    滴一轮 :11:00, 30m"].join("\n");
		const doc = parseGantt(src);
		expect(doc.dateFormat).toBe("HH:mm");
		expect(doc.axisFormat).toBe("%H:%M");
		expect(doc.rows[0]).toMatchObject({ id: "", start: "11:00", duration: "30m" });
		const out = serializeGantt(doc);
		expect(out).toContain("滴一轮 :11:00, 30m");
		expect(parseGantt(out).rows[0]).toMatchObject({ start: "11:00", duration: "30m" });
	});

	it("keeps a one-field duration row", () => {
		const doc = parseGantt(["gantt", "    dateFormat YYYY-MM-DD", "    写文档 :2d"].join("\n"));
		expect(doc.rows[0]).toMatchObject({ id: "", start: "", duration: "2d" });
		expect(serializeGantt(doc)).toContain("写文档 :2d");
	});

	it("keeps Mermaid frontmatter and still parses the gantt body", () => {
		const fm = [
			"---",
			"    displayMode: compact",
			"    config:",
			'        themeCSS: " #item36 { fill: CadetBlue } "',
			"        gantt:",
			"            useWidth: 400",
			"            numberSectionStyles: 2",
			"---",
		].join("\n");
		const src = [
			fm,
			"gantt",
			"    title Timeline - Gantt Sampler",
			"    dateFormat YYYY",
			"    axisFormat %y",
			"    tickInterval 1decade",
			"    section Issue19062",
			"    71   :            item71, 1900, 1930",
			"    section Issue19401",
			"    36   :            item36, 1913, 1935",
			"    section Issue1300",
			"    0    : milestone, item0,  1918, 1s",
			"    9    : vert,              1906, 1s",
		].join("\n");
		expect(hasFrontmatter(src)).toBe(true);
		expect(detectKind(src)).toBe("gantt");
		const doc = parseGantt(src);
		expect(doc.leading).toEqual(fm.split("\n"));
		expect(doc.title).toBe("Timeline - Gantt Sampler");
		expect(doc.rows.map((row) => row.id)).toEqual(["item71", "item36", "item0", ""]);
		expect(doc.rows[2]).toMatchObject({ tags: ["milestone"], start: "1918", duration: "1s" });
		const out = serializeGantt(doc);
		expect(out.startsWith(fm + "\ngantt\n")).toBe(true);
		expect(out).toContain('themeCSS: " #item36 { fill: CadetBlue } "');
		expect(out).toContain("numberSectionStyles: 2");
		expect(parseGantt(out).rows).toHaveLength(4);
	});

	it("keeps frontmatter before a pie block", () => {
		const src = ["---", "config:", "  theme: dark", "---", "pie", '    "工作" : 40'].join("\n");
		expect(detectKind(src)).toBe("pie");
		const doc = parsePie(src);
		expect(doc.rows[0]).toEqual({ label: "工作", value: "40" });
		expect(serializePie(doc).startsWith("---\nconfig:\n  theme: dark\n---\npie")).toBe(true);
	});

	it("keeps axisFormat and other header directives in place", () => {
		const src = [
			"gantt",
			"    title 一天",
			"    dateFormat HH:mm",
			"    axisFormat %H:%M",
			"    excludes weekends",
			"    todayMarker off",
			"    section 用药",
			"    滴眼药 1 :11:00, 30m",
		].join("\n");
		const doc = parseGantt(src);
		expect(doc.axisFormat).toBe("%H:%M");
		expect(doc.header).toEqual(["excludes weekends", "todayMarker off"]);
		const out = serializeGantt(doc);
		expect(out).toContain("axisFormat %H:%M");
		expect(out).toContain("excludes weekends");
		expect(out).toContain("todayMarker off");
	});
});

describe("detectKind", () => {
	it("recognises pie and gantt, ignores others", () => {
		expect(detectKind("pie\n  \"a\" : 1")).toBe("pie");
		expect(detectKind("gantt\n  title x")).toBe("gantt");
		expect(detectKind("flowchart TB\n A --> B")).toBeNull();
	});
});

describe("leading comments before the chart keyword", () => {
	it("pie keeps the comment and still reads `pie showData`", () => {
		const src = ["%% fixture: pie", "pie showData", "    title 时间分配", '    "工作" : 40'].join("\n");
		const doc = parsePie(src);
		expect(doc.showData).toBe(true);
		expect(doc.leading).toEqual(["%% fixture: pie"]);
		expect(doc.title).toBe("时间分配");
		const out = serializePie(doc);
		expect(out.startsWith("%% fixture: pie\npie showData")).toBe(true);
	});

	it("gantt keeps the comment instead of treating `gantt` as trailing", () => {
		const src = ["%% 来源：排期表", "gantt", "    title 项目排期", "    dateFormat YYYY-MM-DD", "    需求分析 :a1, 2025-01-06, 5d"].join("\n");
		const doc = parseGantt(src);
		expect(doc.leading).toEqual(["%% 来源：排期表"]);
		expect(doc.title).toBe("项目排期");
		expect(doc.rows).toHaveLength(1);
		expect(doc.trailing).toEqual([]);
		const out = serializeGantt(doc);
		expect(out.split("\n")[0]).toBe("%% 来源：排期表");
		expect(parseGantt(out).rows).toHaveLength(1);
	});

	it("timeline keeps leading comments", () => {
		const spec = specForKind("timeline")!;
		const src = ["%% 里程碑", "timeline", "    title 版本", "    2025-01 : 立项"].join("\n");
		const values = spec.parse!(src);
		expect(String(values.leading ?? "")).toBe("%% 里程碑");
		expect(spec!.generate(values).startsWith("%% 里程碑\ntimeline")).toBe(true);
	});

	it("kanban does not turn `%% fixture:` into the title", () => {
		const spec = specForKind("kanban")!;
		const src = ["%% fixture: kanban", "kanban", "    todo[待办]", "        card1[写文档]"].join("\n");
		const values = spec.parse!(src);
		expect(String(values.title ?? "")).toBe("");
		const out = spec.generate(values);
		// 注释行原样保留（它是笔记里的注释，不是图内容），但绝不能变成标题。
		expect(out.split("\n").filter((l) => /fixture:/.test(l))).toHaveLength(1);
		expect(out).toContain("col1[待办]");
		expect(out).toContain("写文档");
	});
});


