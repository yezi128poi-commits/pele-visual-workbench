import { describe, expect, it } from "vitest";
import { QUADRANT_SPEC, editableRows } from "../src/formSpec";
import {
	parseQuadrantPointLine,
	parseQuadrantTemplate,
	quadrantPointUnsupported,
	serializeQuadrant,
	unsupportedQuadrantSyntax,
	type QuadrantHeaderKey,
} from "../src/quadrantModel";

const NL = String.fromCharCode(10);

function headerOf(values: Record<string, string | unknown>): Record<QuadrantHeaderKey, string> {
	const out = {} as Record<QuadrantHeaderKey, string>;
	for (const key of ["title", "xLow", "xHigh", "yLow", "yHigh", "q1", "q2", "q3", "q4"] as QuadrantHeaderKey[]) {
		out[key] = String(values[key] ?? "");
	}
	return out;
}

function roundtrip(source: string): string {
	const parsed = parseQuadrantTemplate(source);
	return serializeQuadrant(parsed.template, headerOf(parsed.values), parsed.rows);
}

const SAMPLE = [
	"---",
	"config:",
	"  theme: base",
	"---",
	"%% 图来源：验收",
	"quadrantChart",
	"    title 需求优先级",
	"    x-axis 低成本 --> 高成本",
	"    y-axis 低价值 --> 高价值",
	"    quadrant-1 先做",
	"    quadrant-2 计划",
	"    quadrant-3 可选",
	"    quadrant-4 放弃",
	"    %% 点从高价值开始",
	"    离线导出: [0.2, 0.9] radius: 9, color: #ff0000",
	'    "在线同步": [0.7, 0.6]',
	"    未知指令原样保留",
].join(NL);

describe("quadrant point line", () => {
	it("parses the four native point styles and keeps their values", () => {
		const point = parseQuadrantPointLine(
			"    离线导出: [0.2, 0.9] radius: 9, color: #ff0000, stroke-color: #00ff00, stroke-width: 3px",
		);
		expect(point).toMatchObject({
			indent: 4,
			label: "离线导出",
			x: "0.2",
			y: "0.9",
			radius: "9",
			color: "#ff0000",
			strokeColor: "#00ff00",
			strokeWidth: "3px",
			className: "",
			unsupported: [],
		});
	});

	it("accepts case and spacing variations, and does not read style words from the label", () => {
		const point = parseQuadrantPointLine("  A: [0.2,0.3]  RADIUS: 9 , Color: #f00 ");
		expect(point).toMatchObject({ label: "A", radius: "9", color: "#f00", unsupported: [] });
		const labelOnly = parseQuadrantPointLine("    color: red: [0.3, 0.6]");
		expect(labelOnly).toMatchObject({ label: "color: red", unsupported: [] });
		expect(quadrantPointUnsupported("    color: red: [0.3, 0.6]")).toEqual([]);
	});

	it("reports :::class and unknown style keys as unsupported", () => {
		expect(quadrantPointUnsupported("    A:::hot: [0.2, 0.3] color: #ff0000")).toEqual([":::hot"]);
		expect(quadrantPointUnsupported("    A: [0.2, 0.3] foo: bar")).toEqual(["foo: bar"]);
	});
});

describe("quadrant template", () => {
	it("round-trips an untouched source byte for byte", () => {
		expect(roundtrip(SAMPLE)).toBe(SAMPLE);
	});

	it("preserves three-decimal coordinates when only colour or one axis changes", () => {
		const source = ["quadrantChart", "    A: [0.125, 0.876] color: #ff0000"].join(NL);
		const parsed = QUADRANT_SPEC.parse?.(source) ?? {};
		const rows = editableRows(parsed, "rows");
		rows[0].color = "#00ff00";
		expect(QUADRANT_SPEC.generate(parsed)).toBe("quadrantChart" + NL + "    A: [0.125, 0.876] color: #00ff00");
		rows[0].x = "0.1234";
		expect(QUADRANT_SPEC.generate(parsed)).toContain("A: [0.1234, 0.876]");
		rows[0].x = "0.125";
		rows[0].y = "0.98765";
		expect(QUADRANT_SPEC.generate(parsed)).toContain("A: [0.125, 0.98765]");
	});

	it("keeps CRLF line endings on untouched and single-point edits", () => {
		const CRLF = String.fromCharCode(13, 10);
		const source = ["quadrantChart", "    title 测试", "    A: [0.2, 0.3] color: #ff0000"].join(CRLF);
		expect(roundtrip(source)).toBe(source);
		const parsed = QUADRANT_SPEC.parse?.(source) ?? {};
		const rows = editableRows(parsed, "rows");
		rows[0].color = "#00ff00";
		const out = QUADRANT_SPEC.generate(parsed);
		expect(out).toBe("quadrantChart" + CRLF + "    title 测试" + CRLF + "    A: [0.2, 0.3] color: #00ff00");
		expect(out.replace(/\r\n/g, "")).not.toContain(NL);
	});

	it("keeps unknown point styles when an editable style or coordinate changes", () => {
		const source = [
			"quadrantChart",
			"    A: [0.125, 0.876] color: #ff0000, opacity: 0.5",
			"    classDef hot fill:#f00",
			"    B:::hot: [0.2, 0.8]",
			"    pluginDirective preserve this",
		].join(NL);
		const parsed = parseQuadrantTemplate(source);
		const rows = parsed.rows;
		rows[0].color = "#00ff00";
		rows[1].x = "0.25";
		const output = serializeQuadrant(parsed.template, headerOf(parsed.values), rows);
		expect(output).toContain("A: [0.125, 0.876] color: #00ff00, opacity: 0.5");
		expect(output).toContain("B:::hot: [0.25, 0.8]");
		expect(output).toContain("classDef hot fill:#f00");
		expect(output).toContain("pluginDirective preserve this");
	});

	it("preserves the final newline and reports non-empty unknown rows with physical lines", () => {
		const source = ["quadrantChart", "    A: [0.2, 0.8]", "    extensionRow keep me", ""].join(NL);
		const parsed = parseQuadrantTemplate(source);
		expect(unsupportedQuadrantSyntax(source)).toEqual([{ text: "extensionRow keep me", line: 3 }]);
		expect(serializeQuadrant(parsed.template, headerOf(parsed.values), parsed.rows)).toBe(source);
	});

	it("only rewrites the changed point, preserving other lines and style order", () => {
		const parsed = QUADRANT_SPEC.parse?.(SAMPLE) ?? {};
		const rows = editableRows(parsed, "rows");
		rows[1].color = "#00ff00";
		const out = QUADRANT_SPEC.generate(parsed);
		expect(out).toContain("    %% 点从高价值开始");
		expect(out).toContain("    离线导出: [0.2, 0.9] radius: 9, color: #ff0000");
		expect(out).toContain('    "在线同步": [0.7, 0.6] color: #00ff00');
		expect(out).toContain("    未知指令原样保留");
		expect(out.startsWith("---" + NL + "config:" + NL + "  theme: base" + NL + "---")).toBe(true);
	});

	it("adds a point after the last point and fills a numeric stroke width with px", () => {
		const parsed = QUADRANT_SPEC.parse?.(SAMPLE) ?? {};
		editableRows(parsed, "rows").push({
			label: "新点",
			x: "0.5",
			y: "0.4",
			radius: "7",
			color: "#123456",
			strokeColor: "",
			strokeWidth: "2",
		});
		const out = QUADRANT_SPEC.generate(parsed);
		expect(out).toContain("    新点: [0.5, 0.4] radius: 7, color: #123456, stroke-width: 2px");
		expect(out.indexOf("新点")).toBeGreaterThan(out.indexOf("在线同步"));
		expect(out.indexOf("未知指令原样保留")).toBeGreaterThan(out.indexOf("新点"));
	});

	it("deletes a point without touching the remaining source", () => {
		const parsed = QUADRANT_SPEC.parse?.(SAMPLE) ?? {};
		const rows = editableRows(parsed, "rows");
		rows.splice(0, 1);
		const out = QUADRANT_SPEC.generate(parsed);
		expect(out).not.toContain("离线导出");
		expect(out).toContain('    "在线同步": [0.7, 0.6]');
		expect(out).toContain("    未知指令原样保留");
	});

	it("quotes a changed label that would break Pele syntax", () => {
		const parsed = QUADRANT_SPEC.parse?.('quadrantChart' + NL + '    A: [0.2, 0.3]') ?? {};
		const rows = editableRows(parsed, "rows");
		rows[0].label = "A: B";
		expect(QUADRANT_SPEC.generate(parsed)).toContain('    "A: B": [0.2, 0.3]');
	});

	it("rewrites an axis when only its high end changes", () => {
		const parsed = QUADRANT_SPEC.parse?.(SAMPLE) ?? {};
		parsed.xHigh = "很高成本";
		const out = QUADRANT_SPEC.generate(parsed);
		expect(out).toContain("    x-axis 低成本 --> 很高成本");
		expect(out).toContain("    y-axis 低价值 --> 高价值");
	});

	it("inserts an axis when only one end exists", () => {
		const out = QUADRANT_SPEC.generate({ xHigh: "高成本", yLow: "低价值" });
		expect(out.split(NL)[0]).toBe("quadrantChart");
		expect(out).toContain("    x-axis 低 --> 高成本");
		expect(out).toContain("    y-axis 低价值 --> 高");
	});

	it("removes an axis only when both ends are cleared", () => {
		const parsed = QUADRANT_SPEC.parse?.(SAMPLE) ?? {};
		parsed.xLow = "";
		parsed.xHigh = "";
		const out = QUADRANT_SPEC.generate(parsed);
		expect(out).not.toContain("x-axis");
		expect(out).toContain("    y-axis 低价值 --> 高价值");
	});
});

describe("quadrant capability detection", () => {
	it("ignores classDef/::: in comments and labels that merely contain style words", () => {
		const source = [
			"quadrantChart",
			"    %% classDef 不在这里生效",
			"    %% A:::hot 只是注释",
			"    color: red: [0.3, 0.6]",
			"    B: [0.4, 0.5] RADIUS: 8, color: #ff0000",
		].join(NL);
		expect(unsupportedQuadrantSyntax(source)).toEqual([]);
	});

	it("reports classDef, :::class and unknown point style with physical line numbers", () => {
		const source = [
			"---",
			"config:",
			"  theme: base",
			"---",
			"quadrantChart",
			"    classDef hot fill:#ff0000",
			"    A:::hot: [0.2, 0.3]",
			"    B: [0.4, 0.5] foo: bar",
		].join(NL);
		const found = unsupportedQuadrantSyntax(source);
		expect(found.map((item) => item.line)).toEqual([6, 7, 8]);
		expect(found.map((item) => item.text)).toEqual(["classDef hot fill:#ff0000", "A:::hot: [0.2, 0.3]", "B: [0.4, 0.5] foo: bar"]);
	});
});
