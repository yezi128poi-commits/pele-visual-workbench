import { describe, expect, it } from "vitest";
import {
	parseSeriesValues,
	parseXychartTemplate,
	serializeXychart,
	unsupportedXychartSyntax,
	validateXychart,
	xychartRowIssue,
	type XychartHeader,
	type XychartTemplate,
} from "../src/xychartModel";

const NL = String.fromCharCode(10);

function headerFrom(template: XychartTemplate, patch: Partial<XychartHeader> = {}): XychartHeader {
	const x = template.xAxis;
	const y = template.yAxis;
	return {
		title: template.titleValue,
		xAxisMode: x?.mode ?? "band",
		xAxisTitle: x?.title ?? "",
		xCategories: x?.mode === "band" ? x.categories.join(", ") : "",
		xMin: x?.mode === "linear" ? x.min : "",
		xMax: x?.mode === "linear" ? x.max : "",
		yAxisTitle: y?.title ?? "",
		yMin: y?.min ?? "",
		yMax: y?.max ?? "",
		...patch,
	};
}

function rowsFrom(template: XychartTemplate): Array<Record<string, string>> {
	return template.series.map((series) => ({
		type: series.type,
		name: series.name,
		values: series.values.join(", "),
		__key: series.key,
		__raw: series.raw.trim(),
		__o: JSON.stringify({ type: series.type, name: series.name, values: series.values.join(", ") }),
	}));
}

function render(template: XychartTemplate, patch: Partial<XychartHeader> = {}, rows = rowsFrom(template)): string {
	return serializeXychart(template, headerFrom(template, patch), rows);
}

const BASE = [
	"xychart",
	'    title "月度产出"',
	"    x-axis [Jan, Feb, Mar]",
	'    y-axis "产出" 0 --> 100',
	'    bar "销量" [12, 45, 78]',
	'    line "趋势" [10, 40, 70]',
].join(NL);

describe("xychart template parsing", () => {
	it("reads title, band axis, y range and named series", () => {
		const { template, values, issues } = parseXychartTemplate(BASE);
		expect(issues).toEqual([]);
		expect(template.titleValue).toBe("月度产出");
		expect(template.xAxis).toMatchObject({ mode: "band", categories: ["Jan", "Feb", "Mar"] });
		expect(template.yAxis).toMatchObject({ mode: "linear", title: "产出", min: "0", max: "100" });
		expect(template.series.map((series) => [series.type, series.name, series.values])).toEqual([
			["bar", "销量", ["12", "45", "78"]],
			["line", "趋势", ["10", "40", "70"]],
		]);
		expect(values.title).toBe("月度产出");
		expect(values.xAxisMode).toBe("band");
		expect(values.xCategories).toBe("Jan, Feb, Mar");
		expect(values.xMin).toBe("");
	});

	it("keeps frontmatter, comments, accTitle and xychart-beta horizontal untouched", () => {
		const source = [
			"---",
			"config:",
			"  theme: base",
			"---",
			"%% 来源：验收",
			"xychart-beta horizontal",
			"    accTitle: 季度产出",
			"    title \"季度\"",
			"    x-axis [Q1, Q2]",
			"    bar [1, 2]",
			"    %% 系列说明",
		].join(NL);
		const { template, issues } = parseXychartTemplate(source);
		expect(issues).toEqual([]);
		expect(template.keywordRaw).toBe("xychart-beta horizontal");
		expect(template.leading).toEqual(["---", "config:", "  theme: base", "---", "%% 来源：验收"]);
		expect(serializeXychart(template, headerFrom(template), rowsFrom(template))).toBe(source);
	});

	it("returns the original bytes when nothing changed", () => {
		const { template } = parseXychartTemplate(BASE);
		expect(serializeXychart(template, headerFrom(template), rowsFrom(template))).toBe(BASE);
	});

	it("keeps parser support limited to directives it can round-trip", () => {
		const pointLabel = ["xychart", "    x-axis [Jan, Feb]", "    line [25 \"上线\", 45]"].join(NL);
		const issues = unsupportedXychartSyntax(pointLabel);
		expect(issues).toHaveLength(1);
		expect(issues[0].line).toBe(3);
		expect(issues[0].text).toContain("上线");

		const unknown = ["xychart", "    fancy 1"].join(NL);
		expect(unsupportedXychartSyntax(unknown)[0]).toMatchObject({ line: 2, text: "fancy 1" });

		const duplicate = ["xychart", "    title A", "    title B"].join(NL);
		expect(unsupportedXychartSyntax(duplicate)[0]).toMatchObject({ line: 3, text: "title B" });
	});
});

describe("xychart serialization", () => {
	it("rewrites only the changed title line", () => {
		const { template } = parseXychartTemplate(BASE);
		const out = render(template, { title: "季度产出" });
		const before = BASE.split(NL);
		const after = out.split(NL);
		expect(after).toHaveLength(before.length);
		expect(after[1]).toBe('    title "季度产出"');
		for (const index of [0, 2, 3, 4, 5]) expect(after[index]).toBe(before[index]);
	});

	it("rewrites only the changed series, preserving other series and comments", () => {
		const source = [
			"xychart",
			"    title \"订单\"",
			"    x-axis [Jan, Feb]",
			"    bar \"销量\" [12, 45]",
			"    %% 说明行",
			"    line \"趋势\" [10, 40]",
		].join(NL);
		const { template } = parseXychartTemplate(source);
		const rows = rowsFrom(template);
		rows[0].values = "12, 46";
		const out = render(template, {}, rows);
		expect(out).toContain('    bar "销量" [12, 46]');
		expect(out).toContain("    %% 说明行");
		expect(out).toContain('    line "趋势" [10, 40]');
		expect(out).toContain('    title "订单"');
	});

	it("switches band axis to a linear range without touching y or series", () => {
		const { template } = parseXychartTemplate(BASE);
		const out = render(template, { xAxisMode: "linear", xAxisTitle: "月份", xMin: "0", xMax: "12", xCategories: "" });
		expect(out).toContain('    x-axis "月份" 0 --> 12');
		expect(out).toContain('    y-axis "产出" 0 --> 100');
		expect(out).toContain('    bar "销量" [12, 45, 78]');
		const again = parseXychartTemplate(out);
		expect(again.issues).toEqual([]);
		expect(again.template.xAxis).toMatchObject({ mode: "linear", min: "0", max: "12" });
	});

	it("adds, removes and reorders series in row order", () => {
		const { template } = parseXychartTemplate(BASE);
		const rows = rowsFrom(template);
		const out = render(template, {}, [rows[1], { type: "bar", name: "新增", values: "1, 2, 3" }]);
		const bar = out.indexOf('bar "新增"');
		const line = out.indexOf('line "趋势"');
		expect(bar).toBeGreaterThan(-1);
		expect(line).toBeGreaterThan(-1);
		expect(line).toBeLessThan(bar);
		expect(out).not.toContain("bar \"销量\"");
		const again = parseXychartTemplate(out);
		expect(again.template.series.map((series) => [series.type, series.name])).toEqual([
			["line", "趋势"],
			["bar", "新增"],
		]);
	});

	it("inserts missing axes instead of dropping them", () => {
		const source = ["xychart", "    bar [1, 2]"].join(NL);
		const { template } = parseXychartTemplate(source);
		const out = render(template, { title: "T", xAxisTitle: "类别", xCategories: "A, B", yAxisTitle: "值", yMin: "0", yMax: "10" });
		expect(out).toContain('    title "T"');
		expect(out).toContain('    x-axis "类别" ["A", "B"]');
		expect(out).toContain('    y-axis "值" 0 --> 10');
		expect(out).toContain("    bar [1, 2]");
	});

	it("preserves CRLF when rewriting one line", () => {
		const source = ["xychart", "    title \"A\"", "    x-axis [Jan, Feb]", "    bar [1, 2]"].join("\r\n");
		const { template } = parseXychartTemplate(source);
		expect(serializeXychart(template, headerFrom(template), rowsFrom(template))).toBe(source);
		const out = render(template, { title: "B" });
		expect(out.includes("\r\n")).toBe(true);
		expect(out.split("\n").filter((line) => line === "").length).toBe(0);
		expect(parseXychartTemplate(out).template.titleValue).toBe("B");
	});

	it("writes a changed leading config even when the chart body is untouched", () => {
		const source = [
			"---",
			"title: 旧",
			"---",
			"xychart",
			'    title "A"',
			"    x-axis [Jan]",
			"    bar [1]",
		].join(NL);
		const { template } = parseXychartTemplate(source);
		const leading = ["---", "title: 新", "---"];
		const out = serializeXychart(template, headerFrom(template), rowsFrom(template), { leading });
		expect(out).toBe(
			[
				...leading,
				"xychart",
				'    title "A"',
				"    x-axis [Jan]",
				"    bar [1]",
			].join(NL),
		);
		expect(parseXychartTemplate(out).template.leading).toEqual(leading);
	});

	it("keeps the original source when leading is unchanged", () => {
		const source = ["---", "title: 旧", "---", "xychart", '    title "A"', "    bar [1]"].join(NL);
		const { template } = parseXychartTemplate(source);
		expect(
			serializeXychart(template, headerFrom(template), rowsFrom(template), {
				leading: template.leading,
			}),
		).toBe(source);
	});

	it("keeps CRLF when only the leading config is rewritten", () => {
		const source = ["---", "title: 旧", "---", "xychart", '    title "A"', "    bar [1]"].join("\r\n");
		const { template } = parseXychartTemplate(source);
		const leading = ["---", "title: 新", "---"];
		const out = serializeXychart(template, headerFrom(template), rowsFrom(template), { leading });
		expect(out.replace(/\r\n/g, "").includes("\n")).toBe(false);
		expect(out.includes("title: 新\r\n---\r\nxychart\r\n")).toBe(true);
	});

	it("keeps frontmatter, comments and accTitle when editing other fields", () => {
		const source = [
			"---",
			"config:",
			"  themeVariables:",
			"    xyChart:",
			"      showDataLabel: true",
			"---",
			"%% 来源",
			"xychart",
			"    accDescr: 说明",
			"    title \"旧\"",
			"    x-axis [A, B]",
			"    bar [1, 2]",
			"    %% 尾注",
		].join(NL);
		const { template } = parseXychartTemplate(source);
		const out = render(template, { title: "新" });
		expect(out.startsWith("---" + NL + "config:" + NL + "  themeVariables:" + NL)).toBe(true);
		expect(out).toContain("    accDescr: 说明");
		expect(out).toContain("    %% 尾注");
		expect(out).toContain('    title "新"');
		expect(out).toContain("    bar [1, 2]");
	});
});

describe("xychart validation", () => {
	it("summarizes category/value count mismatch without claiming data was deleted", () => {
		const { values } = parseXychartTemplate(BASE);
		const warning = validateXychart({ ...values, rows: [{ type: "bar", name: "销量", values: "1, 2" }] });
		expect(warning).toContain("X 轴有 3 个分类");
		expect(warning).toContain("「销量」有 2 个数值");
		expect(warning).toContain("笔记里的数值不会被删除");
	});

	it("flags incomplete ranges and per-row issues", () => {
		expect(validateXychart({ xAxisMode: "linear", xMin: "0", xMax: "", yAxisTitle: "", yMin: "", yMax: "", rows: [] })).toContain("X 轴数值范围");
		expect(validateXychart({ xAxisMode: "band", xCategories: "A, , B", rows: [] })).toContain("X 轴分类有空项");
		expect(xychartRowIssue({ type: "pie", values: "1, 2" })).toContain("line 或 bar");
		expect(xychartRowIssue({ type: "bar", values: "1, x" })).toContain("逗号分隔的数字");
		expect(xychartRowIssue({ type: "bar", values: "1, 2" })).toBeNull();
		expect(parseSeriesValues("1, -2.5, .5")).toEqual(["1", "-2.5", ".5"]);
	});
});
