/**
 * 夹具守卫：`tests/fixtures/vault/*.md` 是给手动验收用的真实笔记，
 * 这里保证它们始终能被 Pele 解析，并且流程图夹具“原样往返”不漂移。
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse as peleParse } from "pele";
import { parseFlowchart, serializeFlowchart } from "../src/model";
import { parsePie, serializePie } from "../src/dataModel";
import { parseGantt, serializeGantt } from "../src/ganttModel";
import { specForKind } from "../src/formSpec";
import { parseMindmap, renameNode as renameMindNode, serializeMindmap } from "../src/mindmapModel";
import { parseKanban, serializeKanban } from "../src/kanbanModel";
import { parseTimeline, serializeTimeline } from "../src/timelineModel";

const NL = String.fromCharCode(10);
const FIXTURE_DIR = join(__dirname, "fixtures/vault");

interface Block {
	file: string;
	index: number;
	text: string;
}

function mermaidBlocks(file: string): Block[] {
	const raw = readFileSync(join(FIXTURE_DIR, file), "utf8").split(NL);
	const blocks: Block[] = [];
	let current: string[] | null = null;
	for (const line of raw) {
		if (current === null) {
			if (/^\s*```\s*mermaid\s*$/.test(line)) current = [];
			continue;
		}
		if (/^\s*```\s*$/.test(line)) {
			blocks.push({ file, index: blocks.length + 1, text: current.join(NL) });
			current = null;
			continue;
		}
		current.push(line);
	}
	return blocks;
}

const files = readdirSync(FIXTURE_DIR).filter((f) => f.endsWith(".md") && f !== "README.md");
const all = files.flatMap(mermaidBlocks);

function meaning(text: string): string {
	const m = peleParse(text) as unknown as {
		direction?: string;
		nodes: Map<string, { id: string }>;
		edges: Array<{ start: string; end: string }>;
	};
	return JSON.stringify({
		dir: String(m.direction ?? ""),
		nodes: [...m.nodes.keys()].sort(),
		edges: m.edges.map((e) => e.start + ">" + e.end),
	});
}

describe("vault fixtures", () => {
	it("ships the expected fixture set", () => {
		expect(files.sort()).toEqual([
			"01-flowchart-core.md",
			"02-syntax-edges.md",
			"03-data-forms.md",
			"04-perf-120.md",
			"05-mindmap.md",
		]);
		expect(all.length).toBeGreaterThanOrEqual(8);
	});

	it.each(all.map((b) => [`${b.file} #${b.index}`, b] as const))("%s parses with Pele", (_name, block) => {
		expect(() => peleParse(block.text)).not.toThrow();
	});

	const flowcharts = all.filter((b) => /^(flowchart|graph)/i.test(b.text.replace(/^\s*%%[^\n]*\n/, "").trim()));
	it.each(flowcharts.map((b) => [`${b.file} #${b.index}`, b] as const))("%s round-trips without drift", (_name, block) => {
		const out = serializeFlowchart(parseFlowchart(block.text));
		expect(out).toBe(block.text);
		expect(meaning(out)).toBe(meaning(block.text));
	});
});

/** 第一个既不是空行也不是 `%%` 注释的行——用来判断图表类型。 */
function headerLine(text: string): string {
	return (
		text
			.split(NL)
			.map((line) => line.trim())
			.find((line) => line.length > 0 && !line.startsWith("%%")) ?? ""
	);
}

describe("mindmap fixture", () => {
	const mindBlocks = all.filter((b) => /^mindmap\b/.test(headerLine(b.text)));

	it("has at least one mindmap block", () => {
		expect(mindBlocks.length).toBeGreaterThan(0);
	});

	it.each(mindBlocks.map((b) => [`${b.file} #${b.index}`, b] as const))("%s round-trips without drift", (_name, block) => {
		const doc = parseMindmap(block.text);
		expect(serializeMindmap(doc)).toBe(block.text);
	});

	it("keeps ::icon lines attached to their node when renaming", () => {
		const block = mindBlocks[0];
		const doc = parseMindmap(block.text);
		const backend = doc.root.children.find((n) => n.label === "后端");
		expect(backend).toBeDefined();
		expect(renameMindNode(doc, backend!.id, "服务端")).toBe(true);
		const out = serializeMindmap(doc);
		expect(out).toContain("    后端(服务端)");
		expect(out).toContain("      ::icon(fa fa-server)");
		expect(out).toContain("      数据库");
	});
});

describe("data fixtures (pie / gantt / timeline / kanban / quadrant)", () => {
	const dataBlocks = all.filter((b) => /^(pie|gantt|timeline|kanban|quadrantchart)\b/i.test(headerLine(b.text)));

	it("covers every form-backed type", () => {
		const kinds = new Set(dataBlocks.map((b) => headerLine(b.text).toLowerCase().split(/\s+/)[0]));
		expect([...kinds].sort()).toEqual(["gantt", "kanban", "pie", "quadrantchart", "timeline"]);
	});

	it.each(dataBlocks.map((b) => [`${b.file} #${b.index}`, b] as const))("%s regenerates to valid Pele source", (_name, block) => {
		const head = headerLine(block.text).toLowerCase();
		let out: string;
		if (head.startsWith("pie")) out = serializePie(parsePie(block.text));
		else if (head.startsWith("gantt")) out = serializeGantt(parseGantt(block.text));
		else if (head.startsWith("kanban")) out = serializeKanban(parseKanban(block.text));
		else if (head.startsWith("timeline")) {
			out = serializeTimeline(parseTimeline(block.text));
			expect(out).toBe(block.text);
		}
		else {
			const spec = specForKind(head.startsWith("quadrant") ? "quadrantchart" : head.split(/\s+/)[0])!;
			expect(spec).not.toBeNull();
			out = spec.generate(spec.parse!(block.text));
		}
		// 夹具元数据不能泄漏进图里，序列化结果必须仍被 Pele 接受。
		expect(out).not.toMatch(/fixture:/i);
		expect(() => peleParse(out)).not.toThrow();
	});

	it("keeps pie title, showData and row count", () => {
		const pieBlock = dataBlocks.find((b) => headerLine(b.text).startsWith("pie"));
		expect(pieBlock).toBeDefined();
		const doc = parsePie(pieBlock!.text);
		expect(doc.showData).toBe(true);
		expect(doc.title).toBe("每周时间分配");
		expect(doc.rows).toHaveLength(4);
		expect(doc.rows[0].label).toBe("工作");
	});

	it("keeps gantt title, dateFormat and after-dependencies", () => {
		const ganttBlock = dataBlocks.find((b) => headerLine(b.text).startsWith("gantt"));
		expect(ganttBlock).toBeDefined();
		const doc = parseGantt(ganttBlock!.text);
		expect(doc.directives.title).toBe("项目排期");
		expect(doc.dateFormat).toBe("YYYY-MM-DD");
		expect(doc.tasks).toHaveLength(4);
		expect(doc.tasks[1]).toMatchObject({ name: "原型设计", start: { kind: "after", ids: ["a1"] } });
	});
});


