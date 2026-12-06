import { describe, expect, it } from "vitest";
import {
	KANBAN_SPEC,
	FormValues,
	QUADRANT_SPEC,
	TIMELINE_SPEC,
	XYCHART_SPEC,
	editableRows,
	fieldOptions,
	isAscii,
	quoteLabel,
	rowsValue,
	specForKind,
	type SelectField,
} from "../src/formSpec";
import { XYCHART_PALETTE_PRESETS } from "../src/xychartConfig";

describe("timeline spec", () => {
	it("generates title, section and dated entries", () => {
		const source = TIMELINE_SPEC.generate({
			title: "产品发展",
			section: "公司",
			rows: [
				{ date: "2024", text: "立项", extra: "" },
				{ date: "2025", text: "内测", extra: "北京" },
			],
		});
		expect(source.split(String.fromCharCode(10))[0]).toBe("timeline");
		expect(source).toContain("title 产品发展");
		expect(source).toContain("section 公司");
		expect(source).toContain("2024 : 立项");
		expect(source).toContain("2025 : 内测 : 北京");
	});

	it("parses a round-trip back to the same rows", () => {
		const source = TIMELINE_SPEC.generate({
			title: "T",
			section: "S",
			rows: [{ date: "2024", text: "A", extra: "" }],
		});
		const parsed = TIMELINE_SPEC.parse?.(source) ?? {};
		expect(parsed.title).toBe("T");
		expect(rowsValue(parsed, "rows")).toEqual([{ section: "S", date: "2024", text: "A", extra: "" }]);
	});

	it("keeps explicit timeline LR/TD direction and defaults to bare timeline", () => {
		for (const direction of ["LR", "TD"] as const) {
			const source = ["timeline " + direction, "    title 排期", "    2026 : A"].join(String.fromCharCode(10));
			const parsed = TIMELINE_SPEC.parse?.(source) ?? {};
			expect(parsed.direction).toBe(direction);
			const out = TIMELINE_SPEC.generate(parsed);
			expect(out.split(String.fromCharCode(10))[0]).toBe("timeline " + direction);
			expect(TIMELINE_SPEC.parse?.(out)?.direction).toBe(direction);
		}
		const bare = ["timeline", "    2026 : A"].join(String.fromCharCode(10));
		const parsed = TIMELINE_SPEC.parse?.(bare) ?? {};
		expect(parsed.direction).toBe("");
		expect(TIMELINE_SPEC.generate(parsed).split(String.fromCharCode(10))[0]).toBe("timeline");
	});

	it("ignores accessibility directives in the form parser", () => {
		const source = ["timeline", "    accTitle: 摘要", "    accDescr: 说明", "    2026 : A"].join(String.fromCharCode(10));
		const rows = rowsValue(TIMELINE_SPEC.parse?.(source) ?? {}, "rows");
		expect(rows).toEqual([{ section: "", date: "2026", text: "A", extra: "" }]);
	});

	it("keeps a bare period instead of inventing an event", async () => {
		const source = [
			"timeline",
			"    title 阶段",
			"    section 早期",
			"        2023",
			"        2024 : 立项",
			"    section 后期",
			"        2025",
		].join(String.fromCharCode(10));
		const parsed = TIMELINE_SPEC.parse?.(source) ?? {};
		expect(rowsValue(parsed, "rows")).toEqual([
			{ section: "早期", date: "2023", text: "", extra: "" },
			{ section: "早期", date: "2024", text: "立项", extra: "" },
			{ section: "后期", date: "2025", text: "", extra: "" },
		]);
		const out = TIMELINE_SPEC.generate(parsed);
		expect(out).toContain("        2023");
		expect(out).toContain("        2025");
		expect(out).not.toContain("2023 : 事件");
		expect(out).not.toContain("2025 : 事件");
		const again = TIMELINE_SPEC.parse?.(out) ?? {};
		expect(rowsValue(again, "rows")).toEqual(rowsValue(parsed, "rows"));
		const { parse } = await import("pele");
		expect(() => parse(out)).not.toThrow();
	});

	it("keeps the event placeholder only when an extra note is present", () => {
		const out = TIMELINE_SPEC.generate({
			rows: [{ date: "2024", text: "", extra: "备注" }],
		});
		expect(out).toContain("    2024 : 事件 : 备注");
	});

	it("keeps non-numeric time points, several sections and continuation lines", () => {
		const source = [
			"timeline",
			"    title 治疗流程",
			"    section 急性期",
			"        第一阶段 : 评估",
			"                 : 镇痛",
			"    section 恢复期",
			"        第二阶段 : 行为训练",
		].join(String.fromCharCode(10));
		const rows = rowsValue(TIMELINE_SPEC.parse?.(source) ?? {}, "rows");
		expect(rows).toEqual([
			{ section: "急性期", date: "第一阶段", text: "评估", extra: "镇痛" },
			{ section: "恢复期", date: "第二阶段", text: "行为训练", extra: "" },
		]);
		const again = TIMELINE_SPEC.generate({ title: "治疗流程", rows });
		expect(again).toContain("section 急性期");
		expect(again).toContain("section 恢复期");
		expect(rowsValue(TIMELINE_SPEC.parse?.(again) ?? {}, "rows")).toEqual(rows);
	});

	it("generated TD timeline still parses in Pele", async () => {
		const { parse } = await import("pele");
		const source = TIMELINE_SPEC.generate({
			direction: "TD",
			title: "排期",
			rows: [{ date: "2026", text: "A", extra: "" }],
		});
		expect(source.split(String.fromCharCode(10))[0]).toBe("timeline TD");
		expect(() => parse(source)).not.toThrow();
	});

	it("every generated spec output parses in Pele", async () => {
		const { parse } = await import("pele");
		for (const spec of [TIMELINE_SPEC, KANBAN_SPEC, QUADRANT_SPEC, XYCHART_SPEC]) {
			const defaults: Record<string, unknown> = {};
			for (const field of spec.fields) defaults[field.key] = field.type === "rows" ? field.default ?? [] : field.default ?? "";
			expect(() => parse(spec.generate(defaults as never)), spec.id).not.toThrow();
		}
	});
});

describe("kanban spec", () => {
	it("groups cards by column and keeps first-seen order", () => {
		const source = KANBAN_SPEC.generate({
			rows: [
				{ column: "待办", card: "甲" },
				{ column: "进行中", card: "乙" },
				{ column: "待办", card: "丙" },
			],
		});
		const lines = source.split(String.fromCharCode(10));
		expect(lines[0]).toBe("kanban");
		expect(lines[1]).toContain("col1[待办]");
		expect(source).toContain("甲");
		expect(source).toContain("丙");
		expect(source).toContain("col2[进行中]");
		expect(source).toContain("乙");
		expect(source.indexOf("col2[进行中]")).toBeGreaterThan(source.indexOf("甲"));
	});

	it("parses columns and cards", () => {
		const source = ["kanban", "    col1[待办]", "        a[写文档]", "    col2[已完成]", "        b[发布]"].join(
			String.fromCharCode(10),
		);
		const parsed = KANBAN_SPEC.parse?.(source) ?? {};
		expect(rowsValue(parsed, "rows")).toEqual([
			{ column: "待办", card: "写文档" },
			{ column: "已完成", card: "发布" },
		]);
	});

	it("parses gallery bare-text cards", () => {
		const source = ["kanban", "    todo[待写]", "      选题池", "      大纲", "    doing[写作中]", "      初稿"].join(
			String.fromCharCode(10),
		);
		const parsed = KANBAN_SPEC.parse?.(source) ?? {};
		expect(rowsValue(parsed, "rows")).toEqual([
			{ column: "待写", card: "选题池" },
			{ column: "待写", card: "大纲" },
			{ column: "写作中", card: "初稿" },
		]);
		const once = KANBAN_SPEC.generate(parsed);
		const again = KANBAN_SPEC.parse?.(once) ?? {};
		expect(rowsValue(again, "rows")).toEqual(rowsValue(parsed, "rows"));
		expect(KANBAN_SPEC.generate(again)).toBe(once);
	});
});

describe("quadrant spec", () => {
	it("clamps coordinates into 0–1", () => {
		const source = QUADRANT_SPEC.generate({
			title: "优先级",
			rows: [
				{ label: "A", x: "1.7", y: "-0.2" },
				{ label: "B", x: "abc", y: "0.5" },
			],
		});
		expect(source).toContain("A: [1, 0]");
		expect(source).toContain("B: [0.5, 0.5]");
	});

	it("parses axes, quadrants and points", () => {
		const source = [
			"quadrantChart",
			"    title 优先级",
			"    x-axis 低 --> 高",
			"    y-axis 小 --> 大",
			"    quadrant-1 先做",
			"    quadrant-2 计划",
			"    quadrant-3 可选",
			"    quadrant-4 放弃",
			"    离线导出: [0.2, 0.9]",
		].join(String.fromCharCode(10));
		const parsed = QUADRANT_SPEC.parse?.(source) ?? {};
		expect(parsed.xLow).toBe("低");
		expect(parsed.yHigh).toBe("大");
		expect(parsed.q1).toBe("先做");
		const rows = rowsValue(parsed, "rows");
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({ label: "离线导出", x: "0.2", y: "0.9" });
	});

	it("keeps a zero-point chart with frontmatter and config byte-identical", () => {
		const source = [
			"---",
			"config:",
			"  quadrantChart:",
			"    chartWidth: 400",
			"    chartHeight: 400",
			"  themeVariables:",
			'    quadrant1TextFill: "ff0000"',
			"---",
			"quadrantChart",
			"    x-axis Urgent --> Not Urgent",
			'    y-axis Not Important --> "Important ❤"',
			"    quadrant-1 Do",
			"    quadrant-2 Plan",
			"    quadrant-3 Delegate",
			"    quadrant-4 Delete",
		].join(String.fromCharCode(10));
		const parsed = QUADRANT_SPEC.parse?.(source) ?? {};
		expect(rowsValue(parsed, "rows")).toHaveLength(0);
		expect(QUADRANT_SPEC.generate(parsed)).toBe(source);
		expect(QUADRANT_SPEC.validate?.(parsed)).toContain("quadrant1TextFill");
		expect(QUADRANT_SPEC.validate?.(parsed)).toContain("原样保留");
	});

	it("validates point coordinates, size, colour and stroke width", () => {
		expect(QUADRANT_SPEC.rowIssue?.({ label: "", x: "", y: "", radius: "", color: "", strokeColor: "", strokeWidth: "" })).toBeNull();
		expect(QUADRANT_SPEC.rowIssue?.({ label: "A", x: "0.2", y: "0.8", radius: "9", color: "#ff0000", strokeColor: "#0f0", strokeWidth: "3px" })).toBeNull();
		const issue = QUADRANT_SPEC.rowIssue?.({ label: "", x: "1.2", y: "-0.1", radius: "9.5", color: "red", strokeColor: "#12345", strokeWidth: "3" });
		expect(issue).toContain("点名称不能为空");
		expect(issue).toContain("X 位置需在 0–1");
		expect(issue).toContain("Y 位置需在 0–1");
		expect(issue).toContain("点大小需为整数");
		expect(issue).toContain("点颜色需为 #rrggbb");
		expect(issue).toContain("描边颜色需为 #rrggbb");
		expect(issue).not.toContain("描边粗细");
		const missingWidth = QUADRANT_SPEC.rowIssue?.({ label: "A", x: "0.2", y: "0.8", radius: "", color: "", strokeColor: "#00aa00", strokeWidth: "" });
		expect(missingWidth).toContain("设置描边颜色后需填写描边粗细");
	});
});

describe("leading frontmatter", () => {
	it("keeps frontmatter and comments for all three form specs", () => {
		const leading = ["---", "config:", "  theme: base", "---", "", "%% 来源：验收"].join(String.fromCharCode(10));
		const bodies: Record<string, string> = {
			timeline: ["timeline", "    title T", "    2024 : A"].join(String.fromCharCode(10)),
			kanban: ["kanban", "    todo[待写]", "      甲"].join(String.fromCharCode(10)),
			quadrantchart: ["quadrantChart", "    甲: [0.2, 0.8]"].join(String.fromCharCode(10)),
			xychart: ["xychart", "    x-axis [A, B]", "    bar [1, 2]"].join(String.fromCharCode(10)),
		};
		for (const spec of [TIMELINE_SPEC, KANBAN_SPEC, QUADRANT_SPEC, XYCHART_SPEC]) {
			const parsed = spec.parse?.(leading + String.fromCharCode(10) + bodies[spec.kind]) ?? {};
			expect(parsed.leading, spec.id).toBe(leading);
			const out = spec.generate(parsed);
			expect(out.startsWith(leading + String.fromCharCode(10)), spec.id).toBe(true);
		}
	});
});

describe("xychart spec", () => {
	it("generates a Pele-parseable chart from the default rows", async () => {
		const source = XYCHART_SPEC.generate({
			title: "月度产出",
			xAxisMode: "band",
			xCategories: "Jan, Feb, Mar",
			yAxisTitle: "产出",
			yMin: "0",
			yMax: "100",
			rows: [
				{ type: "bar", name: "销量", values: "12, 45, 78" },
				{ type: "line", name: "趋势", values: "10, 40, 70" },
			],
		});
		const { parse } = await import("pele");
		expect(() => parse(source)).not.toThrow();
		expect(source).toContain('bar "销量" [12, 45, 78]');
		expect(source).toContain('line "趋势" [10, 40, 70]');
	});

	it("parses a chart back into fields and avoids rewriting untouched lines", () => {
		const source = [
			"---",
			"config:",
			"  theme: base",
			"---",
			"xychart",
			'    title "月度产出"',
			"    x-axis [Jan, Feb]",
			'    y-axis "产出" 0 --> 100',
			'    bar "销量" [12, 45]',
		].join(String.fromCharCode(10));
		const parsed = XYCHART_SPEC.parse?.(source) ?? {};
		expect(parsed.title).toBe("月度产出");
		expect(parsed.xAxisMode).toBe("band");
		expect(parsed.xCategories).toBe("Jan, Feb");
		expect(parsed.yMin).toBe("0");
		expect(parsed.leading).toBe(["---", "config:", "  theme: base", "---"].join(String.fromCharCode(10)));
		expect(XYCHART_SPEC.generate(parsed)).toBe(source);
	});

	it("reads palette and display settings from config and round-trips untouched", () => {
		const colors = XYCHART_PALETTE_PRESETS[0].colors.join(", ");
		const source = [
			"---",
			"config:",
			"  themeVariables:",
			"    xyChart:",
			'      plotColorPalette: "' + colors + '"',
			"  xyChart:",
			"    showDataLabel: true",
			"---",
			"xychart",
			'    title "A"',
			"    x-axis [Jan]",
			"    bar [1]",
		].join(String.fromCharCode(10));
		const parsed = XYCHART_SPEC.parse?.(source) ?? {};
		expect(parsed.palette).toBe(XYCHART_PALETTE_PRESETS[0].id);
		expect(parsed.showDataLabel).toBe("on");
		expect(parsed.showTitle).toBe("default");
		expect(parsed.__configBlocked).toBe("");
		expect(XYCHART_SPEC.generate(parsed)).toBe(source);
	});

	it("writes palette and display switches into config when they change", async () => {
		const out = XYCHART_SPEC.generate({
			title: "A",
			xAxisMode: "band",
			xCategories: "Jan",
			yAxisTitle: "",
			yMin: "0",
			yMax: "10",
			rows: [{ type: "bar", name: "", values: "1" }],
			palette: "classic",
			showTitle: "off",
			showLegend: "on",
			showDataLabel: "on",
		});
		expect(out.startsWith("---")).toBe(true);
		expect(out).toContain('plotColorPalette: "' + XYCHART_PALETTE_PRESETS[0].colors.join(", ") + '"');
		expect(out).toContain("showTitle: false");
		expect(out).toContain("showLegend: true");
		expect(out).toContain("showDataLabel: true");
		const { parse } = await import("pele");
		expect(() => parse(out)).not.toThrow();
	});

	it("shows custom only while the draft is custom", () => {
		const field = (XYCHART_SPEC.fields.find((item) => item.key === "palette") ?? XYCHART_SPEC.fields[0]) as SelectField;
		const options = (value: string) => fieldOptions(field, { palette: value }).map((option) => option.value);
		expect(options("classic")).not.toContain("custom");
		expect(options("custom")).toContain("custom");
	});

	it("blocks config fields but still allows structural edits for inline config", () => {
		const source = [
			"---",
			"config: {theme: base}",
			"---",
			"xychart",
			'    title "旧"',
			"    x-axis [Jan]",
			"    bar [1]",
		].join(String.fromCharCode(10));
		const parsed = XYCHART_SPEC.parse?.(source) ?? {};
		expect(parsed.__configBlocked).toBe("1");
		const palette = XYCHART_SPEC.fields.find((field) => field.key === "palette") ?? XYCHART_SPEC.fields[0];
		expect(palette.disabled?.(parsed)).toBe(true);
		expect(XYCHART_SPEC.validate?.(parsed)).toContain("内联写法");
		const out = XYCHART_SPEC.generate({ ...parsed, title: "新" });
		expect(out).toContain("config: {theme: base}");
		expect(out).toContain('    title "新"');
	});

	it("keeps a hand-written palette unchanged when custom is selected", () => {
		const source = [
			"---",
			"config:",
			"  themeVariables:",
			"    xyChart:",
			'      plotColorPalette: "#111111, #222222"',
			"---",
			"xychart",
			"    x-axis [Jan]",
			"    bar [1]",
		].join(String.fromCharCode(10));
		const parsed = XYCHART_SPEC.parse?.(source) ?? {};
		expect(parsed.palette).toBe("custom");
		expect(XYCHART_SPEC.generate(parsed)).toBe(source);
	});

	it("warns about category/value mismatch but still allows saving", () => {
		const values = {
			xAxisMode: "band",
			xCategories: "A, B",
			rows: [{ type: "bar", name: "销量", values: "1, 2, 3" }],
		};
		expect(XYCHART_SPEC.validate?.(values)).toContain("X 轴有 2 个分类");
		expect(XYCHART_SPEC.rowIssue?.({ type: "bar", name: "", values: "1, 2" })).toBeNull();
		expect(XYCHART_SPEC.rowIssue?.({ type: "bar", name: "", values: "" })).toBeNull();
	});
});

describe("helpers", () => {
	it("keeps empty rows in editor state while omitting them from generated values", () => {
		const values: FormValues = { rows: [] };
		editableRows(values, "rows").push({ column: "", card: "" });
		expect(editableRows(values, "rows")).toEqual([{ column: "", card: "" }]);
		expect(rowsValue(values, "rows")).toEqual([]);
		expect(KANBAN_SPEC.generate(values)).not.toMatch(/card\d+_\d+\[/);
		expect(QUADRANT_SPEC.generate(values)).not.toMatch(/:\s*\[/);
	});

	it("escapes quotes in labels", () => {
		expect(quoteLabel('a"b')).toBe('"a#quot;b"');
		expect(quoteLabel("a" + String.fromCharCode(10) + "b")).toBe('"a<br/>b"');
	});

	it("detects ascii-only field names", () => {
		expect(isAscii("Budget")).toBe(true);
		expect(isAscii("预算")).toBe(false);
	});

	it("finds specs by kind", () => {
		expect(specForKind("timeline")?.id).toBe("timeline");
		expect(specForKind("kanban")?.id).toBe("kanban");
		expect(specForKind("quadrantchart")?.id).toBe("quadrant");
		expect(specForKind("xychart")?.id).toBe("xychart");
		expect(specForKind("pie")).toBeNull();
	});
});
