import { describe, expect, it } from "vitest";
import { GALLERY2 } from "../src/gallery2";
import { capabilityFor, editModeOf } from "../src/editCapability";
import { detectKind } from "../src/dataModel";

const FORM_TYPES = new Set(["pie", "xychart", "journey", "wardley-beta"]);
const STRUCTURE_TYPES = new Set(["flowchart", "swimlane-beta", "gantt", "mindmap", "kanban", "timeline", "quadrantChart", "treeView-beta", "ishikawa-beta", "treemap-beta"]);

describe("editCapability（模板标记与真实编辑入口共用一处判定）", () => {
	it("每个画廊模板都能判出编辑方式，且覆盖结构/表单/源码三类", () => {
		const seen = new Set<string>();
		for (const item of GALLERY2) {
			const cap = capabilityFor(item.source);
			seen.add(cap.mode);
			expect(cap.mode, item.type).toMatch(/^(structure|form|source)$/);
			expect(cap.editor, item.type).toMatch(/^(flowchart|swimlane|mindmap|builder|data|journey|wardley|kanban|timeline|gantt|quadrant|treeview|ishikawa|treemap|none)$/);
		}
		expect(seen).toEqual(new Set(["structure", "form", "source"]));
	});

	it("flowchart / mindmap / kanban / timeline / quadrantChart 使用结构编辑器", () => {
		const structure = GALLERY2.filter((item) => editModeOf(item.source) === "structure");
		expect(structure.map((item) => item.type).sort()).toEqual([...STRUCTURE_TYPES].sort());
	});

	it("routes only strict swimlane headers and reports unknown statements on physical lines", () => {
		const source = "%% Intro\n---\ntitle: Process\n---\nswimlane-beta\n  A --> B";
		expect(capabilityFor(source)).toMatchObject({
			editor: "swimlane", mode: "structure", kind: "swimlane-beta", safety: "full", unknown: [],
		});
		const advanced = 'C@{ shape: rect, label: "Review" }';
		expect(capabilityFor(source + "\n  " + advanced)).toMatchObject({
			editor: "swimlane", safety: "partial", unknown: [{ text: advanced, line: 7 }],
		});
		for (const header of ["SWIMLANE-BETA", "swimlane", "swimlane-beta2", "swimlane-beta-x", "---\nswimlane-beta"]) {
			expect(editModeOf(header + " LR\nA --> B")).toBe("source");
		}
	});

	it.each(["treemap", "treemap-beta"])("routes %s strictly and preserves advanced lines", header => {
		const text = "---\ntitle: T\n---\n%% comment\n" + header + '\n"A": 1';
		expect(capabilityFor(text)).toMatchObject({ editor: "treemap", mode: "structure", safety: "full" });
		expect(capabilityFor(text + "\nclassDef hot fill:red;")).toMatchObject({
			editor: "treemap", safety: "partial", unknown: [{ line: 7 }],
		});
		expect(capabilityFor(text + "\nunknown")).toMatchObject({ editor: "none", mode: "source" });
		expect(detectKind(header.toUpperCase())).toBeNull();
	});

	it.each(["ishikawa", "ishikawa-beta"])("routes %s with frontmatter and comments to the outline", header => {
		const text = "---\ntitle: Root\n---\n%% note\n" + header + "\nR\nA";
		expect(capabilityFor(text)).toMatchObject({
			editor: "ishikawa", mode: "structure", safety: "full", initial: { roots: [{ text: "R" }] },
		});
	});

	it.each(["treeView-beta", "treeView"])("routes %s with opaque lines to the partial workbench", header => {
		expect(capabilityFor("%% test\n" + header + "\nsrc/\nclassDef hot fill:red")).toMatchObject({
			editor: "treeview", mode: "structure", safety: "partial", unknown: [{ line: 4 }],
		});
	});

	it("quadrantChart 走结构编辑，pie / xychart 等走表单编辑", () => {
		const form = GALLERY2.filter((item) => editModeOf(item.source) === "form");
		expect(form.map((item) => item.type).sort()).toEqual([...FORM_TYPES].sort());
		for (const item of form) {
			expect(["builder", "data", "journey", "wardley"], item.type).toContain(capabilityFor(item.source).editor);
		}
	});

	it("其余类型只能是源码编辑", () => {
		for (const item of GALLERY2) {
			if (STRUCTURE_TYPES.has(item.type) || FORM_TYPES.has(item.type)) continue;
			const cap = capabilityFor(item.source);
			expect(cap.mode, item.type).toBe("source");
			expect(cap.editor, item.type).toBe("none");
		}
	});

	it("多根 Mindmap 回退源码并保留明确原因", () => {
		const twoRoots = ["mindmap", "  a", "  b"].join("\n");
		const cap = capabilityFor(twoRoots);
		expect(cap).toMatchObject({ editor: "none", mode: "source", initial: null });
		expect(cap.safety).toBe("partial");
		expect(cap.reason).toContain("多个顶层节点");
	});

	it("未闭合的多行 Markdown 标签给出具体原因，而不是误报多根", () => {
		const source = ["mindmap", "  root[\"\`still open", "    child"].join("\n");
		const cap = capabilityFor(source);
		expect(cap).toMatchObject({ editor: "none", mode: "source", initial: null });
		expect(cap.safety).toBe("partial");
		expect(cap.reason).toContain("多行 Markdown 标签");
		expect(cap.reason).toContain("没有结束反引号");
		expect(cap.reason).not.toContain("多个顶层节点");
	});

	it("解析器没认出的 flowchart 语句标为部分支持，并能映射回源码行号", () => {
		const advanced = ["flowchart TB", '    A@{ shape: rect, label: "甲" } --> B'].join("\n");
		const cap = capabilityFor(advanced);
		expect(cap).toMatchObject({ editor: "flowchart", mode: "structure", safety: "partial" });
		expect(cap.unknown).toHaveLength(1);
		expect(cap.unknown[0].line).toBe(2);
		expect(cap.unknown[0].text).toContain("A@{");
		// 文案由 banner 统一拼，capability 不再重复 reason。
		expect(cap.reason).toBe("");
	});

	it("多行引号标签同样标为部分支持，行号可回到原文", () => {
		const multiline = ["flowchart TB", '    A["第一行', '第二行"] --> B'].join("\n");
		const cap = capabilityFor(multiline);
		expect(cap.safety).toBe("partial");
		expect(cap.unknown.length).toBeGreaterThan(0);
		expect(cap.unknown.map((item) => item.line)).toContain(2);
	});

	it("已知保留但不是未识别的 classDef 不降级为部分支持", () => {
		const withClass = ["flowchart TB", "    A --> B", "    classDef warn fill:#fff4e6"].join("\n");
		const cap = capabilityFor(withClass);
		expect(cap).toMatchObject({ editor: "flowchart", safety: "full", unknown: [], reason: "" });
	});

	it("普通 flowchart / mindmap 与表单、源码编辑器都是完整支持", () => {
		expect(capabilityFor(["flowchart TB", "  A --> B"].join("\n"))).toMatchObject({ safety: "full", unknown: [] });
		expect(capabilityFor(["mindmap", "  root"].join("\n"))).toMatchObject({ safety: "full", unknown: [] });
		expect(capabilityFor(["pie", '  "甲" : 1'].join("\n"))).toMatchObject({ safety: "full", unknown: [] });
		expect(capabilityFor(["sequenceDiagram", "  A->>B: hi"].join("\n"))).toMatchObject({ safety: "full", unknown: [] });
	});

	it("用户旅程识别为专属表单；不支持的评分回退源码并带行号", () => {
		const ok = ["journey", "    title 通勤", "    section 出门", "      起床: 3: 我"].join("\n");
		expect(detectKind(ok)).toBe("journey");
		expect(capabilityFor(ok)).toMatchObject({ editor: "journey", mode: "form", kind: "journey", safety: "full" });

		const bad = ["journey", "    section 出门", "      起床: 6"].join("\n");
		const cap = capabilityFor(bad);
		expect(cap).toMatchObject({ editor: "none", mode: "source", kind: "journey", safety: "partial" });
		expect(cap.unknown).toEqual([{ text: "起床: 6", line: 3 }]);
		expect(cap.reason).toContain("第3行");
		expect(cap.reason).toContain("1–5");
	});

	it("带前导注释的模板也能正确判定", () => {
		const pie = ["%% 注释", "pie showData", '  "工作" : 40'].join("\n");
		expect(capabilityFor(pie)).toMatchObject({ editor: "data", mode: "form", kind: "pie" });
		const flow = ["%% 注释", "flowchart TB", "  a --> b"].join("\n");
		expect(capabilityFor(flow)).toMatchObject({ editor: "flowchart", mode: "structure" });
	});

	it.each([
		["flowchart", ["flowchart LR", "  A --> B"]],
		["mindmap", ["mindmap", "  root((Root))"]],
	])("带 frontmatter 的 %s 进入结构编辑", (editor, body) => {
		const source = ["---", "config:", "  theme: default", "---", "", "%% 注释", ...body].join("\n");
		expect(capabilityFor(source)).toMatchObject({ editor, mode: "structure", safety: "full", unknown: [] });
	});

	it("未闭合的 frontmatter 留在源码入口", () => {
		expect(editModeOf("---\ntitle: Demo\nflowchart LR\n  A --> B")).toBe("source");
		expect(editModeOf("---\ntitle: Demo\nmindmap\n  root")).toBe("source");
	});

	it("不安全的 frontmatter Mindmap 提供回退原因与对应行号", () => {
		const source = ["---", "title: Demo", "---", "mindmap", "", "  %% 注释", "  root"].join("\n");
		const cap = capabilityFor(source);
		expect(cap).toMatchObject({ editor: "none", mode: "source", safety: "partial" });
		expect(cap.reason).toContain("第5行");
		expect(cap.reason).toContain("无法原样往返");
	});

	it("Flowchart 部分支持的行号指向图体，不命中 YAML 多行文本", () => {
		const advanced = 'A@{ shape: rect, label: "甲" } --> B';
		const source = ["---", "description: |", `  ${advanced}`, "---", "flowchart TB", `  ${advanced}`].join("\n");
		expect(capabilityFor(source).unknown).toEqual([{ text: advanced, line: 6 }]);
	});

	it("Flowchart 剥离受管理样式块后仍报告原始物理行号", () => {
		const advanced = 'A@{ shape: rect, label: "甲" } --> B';
		const source = [
			"flowchart TB",
			"%% pele-editor appearance begin",
			'%% pele-editor appearance v1 {"version":1,"entries":{}}',
			"%% pele-editor appearance end",
			`  ${advanced}`,
		].join("\n");
		const cap = capabilityFor(source);
		expect(cap.unknown).toEqual([{ text: advanced, line: 5 }]);
		expect(cap).toMatchObject({ editor: "flowchart", initial: { appearance: { issue: null } } });
	});

	it("象限图的已知点样式完整结构编辑，高级行进入 partial 安全编辑", () => {
		const styled = [
			"quadrantChart",
			"    title 风险",
			"    x-axis 低 --> 高",
			"    项目A: [0.7, 0.8] radius: 8, color: #ff0000, stroke-width: 3px",
		].join("\n");
		expect(capabilityFor(styled)).toMatchObject({ editor: "quadrant", mode: "structure", kind: "quadrantchart", safety: "full" });

		const classDef = [
			"quadrantChart",
			"    classDef hot fill:#ff0000",
			"    项目A:::hot: [0.7, 0.8]",
		].join("\n");
		const cap = capabilityFor(classDef);
		expect(cap).toMatchObject({ editor: "quadrant", mode: "structure", kind: "quadrantchart", safety: "partial" });
		expect(cap.unknown.map((item) => item.line)).toEqual([2, 3]);
		expect(cap.reason).toBe("");
	});

	it("普通 xychart 走表单，点标签和未识别指令退回源码", () => {
		const plain = ["xychart", "    x-axis [A, B]", "    bar [1, 2]", "    line [2, 3]"].join("\n");
		expect(capabilityFor(plain)).toMatchObject({ editor: "builder", mode: "form", kind: "xychart", safety: "full" });

		const labelled = ["xychart", "    x-axis [A, B]", '    line [1 "上线", 2]'].join("\n");
		const labelCap = capabilityFor(labelled);
		expect(labelCap).toMatchObject({ editor: "none", mode: "source", kind: "xychart", safety: "partial" });
		expect(labelCap.unknown[0].line).toBe(3);

		const unknown = ["xychart", "    title \"T\"", "    fancy 1"].join("\n");
		const unknownCap = capabilityFor(unknown);
		expect(unknownCap).toMatchObject({ editor: "none", mode: "source", safety: "partial" });
		expect(unknownCap.unknown[0]).toMatchObject({ line: 3, text: "fancy 1" });

		const beta = ["xychart-beta horizontal", "    x-axis [A]", "    bar [1]"].join("\n");
		expect(capabilityFor(beta)).toMatchObject({ editor: "builder", mode: "form", kind: "xychart" });
	});

	it("看板元数据走语义编辑；未知指令回退源码；时间线 LR/TD 走结构编辑", () => {
		const kanban = ["kanban", "    待办", "        [卡片]@{ ticket: A-1, priority: High }"].join("\n");
		const kcap = capabilityFor(kanban);
		expect(kcap).toMatchObject({ editor: "kanban", mode: "structure", safety: "full" });

		const unsupportedKanban = capabilityFor(["kanban", "  Todo", "    task[Task]", "::: columns"].join("\n"));
		expect(unsupportedKanban).toMatchObject({ editor: "none", mode: "source", safety: "partial" });
		expect(unsupportedKanban.unknown[0].line).toBe(4);

		for (const direction of ["LR", "TD"]) {
			const timeline = ["timeline " + direction, "    2026 : 事件"].join("\n");
			expect(capabilityFor(timeline)).toMatchObject({ editor: "timeline", mode: "structure", kind: "timeline" });
		}

		const unknownDirection = capabilityFor(["timeline sideways", "    2026 : 事件"].join("\n"));
		expect(unknownDirection).toMatchObject({ editor: "none", mode: "source", safety: "partial" });
		expect(unknownDirection.unknown[0]).toMatchObject({ line: 1, text: "timeline sideways" });
	});

	it("时间线的无障碍指令、注释、续写及纯时间点均可结构编辑", () => {
		const source = ["timeline TD", "    accTitle: 摘要", "    accDescr {", "        说明", "    }",
			"    2025", "    %% 内部注释", "    2026 : 事件", "         : 续写"].join("\n");
		expect(capabilityFor(source)).toMatchObject({ editor: "timeline", mode: "structure", safety: "full", unknown: [] });
		const unsupported = capabilityFor(source + "\n    ::: unknown");
		expect(unsupported).toMatchObject({ editor: "none", mode: "source", safety: "partial" });
		expect(unsupported.reason).toContain("第 10 行");
		expect(unsupported.unknown).toEqual([{ line: 10, text: "::: unknown" }]);

		const kanbanAcc = ["kanban", "    accTitle: 摘要", "    待办[待办]"].join("\n");
		expect(capabilityFor(kanbanAcc)).toMatchObject({ editor: "none", mode: "source", safety: "partial" });
	});

	it("普通表单语法仍走表单，不因高级检测误伤", () => {
		expect(capabilityFor(["timeline", "    2026 : 事件"].join("\n"))).toMatchObject({ editor: "timeline", mode: "structure" });
		expect(capabilityFor(["timeline TD", "    2026 : 事件"].join("\n"))).toMatchObject({ editor: "timeline", mode: "structure" });
		expect(capabilityFor(["kanban", "    待办", "        [卡片]"].join("\n"))).toMatchObject({ editor: "kanban", mode: "structure" });
		expect(capabilityFor(["quadrantChart", "    title 风险", "    项目A: [0.7, 0.8]"].join("\n"))).toMatchObject({ editor: "quadrant", mode: "structure", safety: "full" });
	});

	it("象限图的注释和标签里的样式词不会误判为高级语法", () => {
		const source = [
			"quadrantChart",
			"    %% classDef hot 只是注释",
			"    %% 项目A:::hot 也是注释",
			"    color: red: [0.3, 0.6]",
			"    项目B: [0.7, 0.8] RADIUS: 8, color: #ff0000",
		].join("\n");
		expect(capabilityFor(source)).toMatchObject({ editor: "quadrant", mode: "structure", kind: "quadrantchart", safety: "full" });
	});

	it("缺少 quadrantChart 类型行时退回源码，不误判成象限表单", () => {
		const source = [
			"---",
			"config:",
			"  quadrantChart:",
			"    chartWidth: 400",
			"---",
			"x-axis Urgent --> Not Urgent",
			"quadrant-1 Do",
		].join(String.fromCharCode(10));
		expect(capabilityFor(source)).toMatchObject({ editor: "none", mode: "source" });
	});

	it("象限图的未知点样式按物理行号进入 partial 结构编辑", () => {
		const source = ["quadrantChart", "    %% 注释", "    项目A: [0.7, 0.8] foo: bar"].join("\n");
		const cap = capabilityFor(source);
		expect(cap).toMatchObject({ editor: "quadrant", mode: "structure", safety: "partial" });
		expect(cap.unknown.map((item) => item.line)).toEqual([3]);
	});
});

	describe("Wardley capability", () => {
		const ok = ["wardley-beta", "    title 支付系统", "    anchor \"用户需求\" [0.95, 0.40]", "    component \"自研模块\" [0.60, 0.50]", "    \"用户需求\" -> \"自研模块\""].join(String.fromCharCode(10));

		it("detects wardley-beta and opens the dedicated editor", () => {
			expect(detectKind(ok)).toBe("wardley");
			expect(capabilityFor(ok)).toMatchObject({ editor: "wardley", mode: "form", kind: "wardley", safety: "full" });
		});

		it("opens pipeline maps with read-only ranges and editable siblings", () => {
			const source = "wardley-beta\ncomponent DB [0.4, 0.5]\npipeline DB {\n component SQL [0.2]\n}\ncomponent API [0.6, 0.5]";
			expect(capabilityFor(source)).toMatchObject({
				editor: "wardley", safety: "partial", unknown: [{ line: 3, text: "pipeline DB {" }],
			});
		});

		it("falls back to source with the physical line for malformed pipeline syntax", () => {
			const source = ["wardley-beta", "    pipeline 交付 [0.2, 0.8]", "    component A [0.5, 0.5]"].join(String.fromCharCode(10));
			const cap = capabilityFor(source);
			expect(cap).toMatchObject({ editor: "none", mode: "source", kind: "wardley", safety: "partial" });
			expect(cap.reason).toContain("第2行");
			expect(cap.unknown[0]).toMatchObject({ line: 2 });
			expect(cap.unknown[0].text).toContain("pipeline");
		});
	});

it("routes valid Gantt to the canvas and reports unsafe source by line", () => {
	const source = "gantt\n    dateFormat YYYY-MM-DD\n    A : a, 2026-01-01, 2d";
	expect(capabilityFor(source)).toMatchObject({ editor: "gantt", mode: "structure", safety: "full" });
	expect(capabilityFor(source + "\n    B : after missing, 2d")).toMatchObject({
		editor: "none", mode: "source", reason: expect.stringContaining("第 4 行"),
	});
});
