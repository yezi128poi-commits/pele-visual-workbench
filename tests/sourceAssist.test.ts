import { describe, expect, it } from "vitest";
import { applySequenceAction, detectIndent, detectKind, sequenceActions } from "../src/sourceAssist";

const BASE = ["sequenceDiagram", "    autonumber", "    participant 主人", "    主人->>前台: 挂号"].join("\n");

const lines = (s: string) => s.split("\n");

describe("detectKind", () => {
	it("跳过前导注释与空行识别 sequenceDiagram", () => {
		expect(detectKind("%% 说明\n\nsequenceDiagram\n  A->>B: hi")).toBe("sequence");
		expect(detectKind("---\ntitle: API\n---\nsequenceDiagram\n  A->>B: hi")).toBe("sequence");
	});
	it("其它类型返回 none", () => {
		expect(detectKind("flowchart TB\n  A --> B")).toBe("none");
		expect(detectKind("")).toBe("none");
	});
});

describe("detectIndent", () => {
	it("沿用已有 4 空格缩进", () => {
		expect(detectIndent(BASE)).toBe("    ");
	});
	it("默认 4 空格", () => {
		expect(detectIndent("sequenceDiagram")).toBe("    ");
	});
});

describe("participant", () => {
	it("追加参与者，已有行逐字节不变", () => {
		const res = applySequenceAction(BASE, "participant", { name: "医生" });
		expect(res.ok).toBe(true);
		const out = lines(res.source as string);
		expect(out.slice(0, 4)).toEqual(lines(BASE));
		expect(out[4]).toBe("    participant 医生");
	});

	it("带别名时用 as，显示名含空格要加引号", () => {
		const res = applySequenceAction(BASE, "participant", { name: "pet", alias: "宠物 主人" });
		expect(res.source).toContain('    participant pet as "宠物 主人"');
	});

	it("名称为空时拒绝", () => {
		expect(applySequenceAction(BASE, "participant", { name: "   " }).ok).toBe(false);
	});
});

describe("message", () => {
	it("默认真线箭头 ->>", () => {
		const res = applySequenceAction(BASE, "message", { from: "前台", to: "医生", text: "分诊" });
		expect(res.source).toContain("    前台->>医生: 分诊");
	});

	it("虚线箭头与单向线", () => {
		expect(
			applySequenceAction(BASE, "message", { from: "A", to: "B", text: "x", style: "dashed" }).source
		).toContain("    A-->>B: x");
		expect(
			applySequenceAction(BASE, "message", { from: "A", to: "B", text: "x", style: "open" }).source
		).toContain("    A->B: x");
		expect(
			applySequenceAction(BASE, "message", { from: "A", to: "B", text: "x", style: "openDashed" }).source
		).toContain("    A-->B: x");
	});

	it("缺少内容或换行时拒绝", () => {
		expect(applySequenceAction(BASE, "message", { from: "A", to: "B", text: "" }).ok).toBe(false);
		expect(applySequenceAction(BASE, "message", { from: "A", to: "B", text: "a\nb" }).ok).toBe(false);
	});
});

describe("note", () => {
	it("over 多目标", () => {
		const res = applySequenceAction(BASE, "note", { position: "over", targets: "医生, 检验科", text: "异常时电话通知" });
		expect(res.source).toContain("    Note over 医生,检验科: 异常时电话通知");
	});
	it("left of / right of", () => {
		expect(
			applySequenceAction(BASE, "note", { position: "left", targets: "A", text: "x" }).source
		).toContain("    Note left of A: x");
		expect(
			applySequenceAction(BASE, "note", { position: "right", targets: "A", text: "x" }).source
		).toContain("    Note right of A: x");
	});
	it("缺目标拒绝", () => {
		expect(applySequenceAction(BASE, "note", { position: "over", targets: " , ", text: "x" }).ok).toBe(false);
	});
});

describe("嵌套块与换行", () => {
	it("alt/else/end 原样保留，只追加在末尾", () => {
		const src = [
			"sequenceDiagram",
			"    participant A",
			"    participant B",
			"    alt 需要化验",
			"        A->>B: 开单",
			"    else 直接处置",
			"        B-->>A: 回执",
			"    end",
		].join("\n");
		const res = applySequenceAction(src, "message", { from: "A", to: "B", text: "复诊" });
		const out = lines(res.source as string);
		expect(out.slice(0, 8)).toEqual(lines(src));
		expect(out[8]).toBe("    A->>B: 复诊");
	});

	it("CRLF 源保持 CRLF", () => {
		const src = "sequenceDiagram\r\n    participant A";
		const res = applySequenceAction(src, "participant", { name: "B" });
		expect(res.source).toBe("sequenceDiagram\r\n    participant A\r\n    participant B");
		expect((res.source as string).includes("\n    participant B")).toBe(true);
	});
});

describe("action 清单", () => {
	it("只暴露四类高频结构", () => {
		expect(sequenceActions().map((a) => a.id)).toEqual(["participant", "message", "note"]);
	});
	it("未知 action 拒绝", () => {
		expect(applySequenceAction(BASE, "box", {}).ok).toBe(false);
	});
});
