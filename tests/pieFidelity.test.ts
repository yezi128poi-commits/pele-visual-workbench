import { describe, expect, it } from "vitest";
import { parsePie, pieRenderInfo, serializePie } from "../src/pieModel";

const SOURCE = [
	"---",
	"title: 配置",
	"config:",
	"  themeVariables:",
	'    pie1: "#111111"',
	"---",
	"%% 块前说明",
	'pie showData title 时间分配',
	"    %% 工作注释",
	'    "工作" : 40',
	"    %% 休息注释",
	'    "休息" : 10',
	"    accTitle: 保留",
].join(String.fromCharCode(10));

describe("pie line fidelity", () => {
	it.each([
		'pie\r\n   showData\n  "研发" : 01.00\r\n\n',
		'%% head\npie title  First   \r\n title   Second  \n  "A": 2',
		'pie\n   title    \n%% no slices\n',
	])("returns the original bytes for %j", source => {
		expect(serializePie(parsePie(source))).toBe(source);
	});

	it("parse -> serialize is byte-identical when nothing changed", () => {
		expect(serializePie(parsePie(SOURCE))).toBe(SOURCE);
	});

	it("can add and then clear a title without disturbing slices", () => {
		const source = 'pie\r\n   "A": 1  %% note\r\n';
		const doc = parsePie(source);
		doc.title = "Stats";
		expect(serializePie(doc)).toBe(source.replace("pie", "pie\r\n    title Stats"));
		doc.title = "";
		expect(serializePie(doc)).toBe(source);
	});

	it("only rewrites the target row when one value changes", () => {
		const doc = parsePie(SOURCE);
		doc.rows[0].value = "45";
		const out = serializePie(doc);
		expect(out.split(String.fromCharCode(10))).toEqual(SOURCE.split(String.fromCharCode(10)).map((line) => (line === '    "工作" : 40' ? '    "工作" : 45' : line)));
	});

	it("moves data rows with their attached comments and leaves unrelated lines in place", () => {
		const doc = parsePie(SOURCE);
		doc.rows.reverse();
		const out = serializePie(doc);
		expect(out).toContain(["    %% 休息注释", '    "休息" : 10', "    %% 工作注释", '    "工作" : 40'].join(String.fromCharCode(10)));
		expect(out).toContain("    accTitle: 保留");
		expect(out.indexOf('"休息"')).toBeLessThan(out.indexOf('"工作"'));
	});

	it("keeps CRLF and a trailing newline", () => {
		const source = ["pie", '    "A" : 1', ""].join("\r\n");
		expect(serializePie(parsePie(source))).toBe(source);
	});

	it("keeps the inline title on the header line until it is edited", () => {
		const doc = parsePie(SOURCE);
		expect(doc.title).toBe("时间分配");
		expect(serializePie(doc).split(String.fromCharCode(10))[7]).toBe("pie showData title 时间分配");
		doc.title = "新的标题";
		expect(serializePie(doc)).toContain("pie showData title 新的标题");
	});

	it("does not treat a full-line comment containing a colon as a data row", () => {
		const source = ["pie", "    %% Note: preserve this", '    "A" : 10', '    "B" : 20'].join(String.fromCharCode(10));
		const doc = parsePie(source);
		expect(doc.rows.map((row) => row.label)).toEqual(["A", "B"]);
		expect(serializePie(doc)).toBe(source);
		doc.rows[0].value = "15";
		expect(serializePie(doc)).toBe(source.replace('"A" : 10', '"A" : 15'));
	});

	it("keeps a trailing comment after the value when the value changes", () => {
		const source = ["pie", '    "A": 1 %% note', '    "B": 2'].join(String.fromCharCode(10));
		const doc = parsePie(source);
		expect(doc.rows[0].value).toBe("1");
		doc.rows[0].value = "7";
		expect(serializePie(doc)).toBe(source.replace('"A": 1 %% note', '"A": 7 %% note'));
	});

	it("splits labels on a colon outside quotes and rewrites only the value", () => {
		const source = ["pie", '    "A:B": 1', '    "C": 2'].join(String.fromCharCode(10));
		const doc = parsePie(source);
		expect(doc.rows.map((row) => row.label)).toEqual(["A:B", "C"]);
		doc.rows[0].value = "9";
		expect(serializePie(doc)).toBe(source.replace('"A:B": 1', '"A:B": 9'));
		doc.rows.reverse();
		const sorted = serializePie(doc).split(String.fromCharCode(10));
		expect(sorted[1]).toBe('    "C": 2');
		expect(sorted[2]).toBe('    "A:B": 9');
	});

	it("sorts rows with comments and quoted labels without losing their source lines", () => {
		const source = ["pie", "    %% A note", '    "A:B" : 10', "    %% C note", '    "C" : 30'].join(String.fromCharCode(10));
		const doc = parsePie(source);
		doc.rows.reverse();
		const out = serializePie(doc).split(String.fromCharCode(10));
		expect(out.slice(0, 5)).toEqual(["pie", "    %% C note", '    "C" : 30', "    %% A note", '    "A:B" : 10']);
	});

	it("keeps extra spaces on a standalone title line and does not synthesize a title for an inline-title zero-data pie", () => {
		const titled = ["pie", "    title    Test   ", '    "A": 1'].join(String.fromCharCode(10));
		const doc = parsePie(titled);
		expect(serializePie(doc)).toBe(titled);
		doc.rows[0].value = "2";
		expect(serializePie(doc)).toBe(titled.replace('"A": 1', '"A": 2'));
		const inline = "pie showData title Test";
		expect(serializePie(parsePie(inline))).toBe(inline);
	});

	it("adds a new canonical row after existing rows without touching unknown lines", () => {
		const doc = parsePie(SOURCE);
		doc.rows.push({ label: "新增", value: "5" });
		const out = serializePie(doc);
		expect(out).toContain('    "新增" : 5');
		expect(out.indexOf('"新增"')).toBeLessThan(out.indexOf("accTitle"));
	});
});

describe("pie render summary", () => {
	it("uses relative shares when the total is over 100", () => {
		const info = pieRenderInfo([
			{ label: "A", value: "20" },
			{ label: "B", value: "200" },
			{ label: "C", value: "5" },
		]);
		expect(info.sum).toBe(225);
		expect(info.slices[1].share).toBeCloseTo(200 / 225);
		expect(info.drawable).toBe(true);
	});

	it("reports no drawable slices for all-zero values", () => {
		const info = pieRenderInfo([
			{ label: "A", value: "0" },
			{ label: "B", value: "0" },
		]);
		expect(info.drawable).toBe(false);
		expect(info.slices).toHaveLength(2);
	});

	it("merges duplicate labels the way Pele's Map does", () => {
		const info = pieRenderInfo([
			{ label: "A", value: "10" },
			{ label: "B", value: "30" },
			{ label: "A", value: "999" },
		]);
		expect(info.slices.map((slice) => [slice.label, slice.value])).toEqual([
			["A", 10],
			["B", 30],
		]);
		expect(info.slices[0].rows).toEqual([0, 2]);
		expect(info.sum).toBe(40);
	});

	it("marks sub-1% slices as not drawn, matching Pele's renderer", () => {
		const info = pieRenderInfo([{ label: "A", value: "1" }, { label: "B", value: "199" }]);
		expect(info.slices.map((slice) => slice.drawn)).toEqual([false, true]);
		expect(info.drawable).toBe(true);
	});

	it("flags negative values as invalid", () => {
		const info = pieRenderInfo([{ label: "A", value: "-1" }]);
		expect(info.invalid).toEqual([0]);
		expect(info.drawable).toBe(false);
	});
});
