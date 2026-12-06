import { describe, expect, it } from "vitest";
import { decideCommit, saveFailureMessage } from "../src/editSession";
import type { SourceCheck } from "../src/sourceSession";

const clean: SourceCheck = { valid: true, dirty: true, line: null, message: "" };
const invalid: SourceCheck = { valid: false, dirty: true, line: 2, message: "第 2 行解析错误" };

describe("decideCommit（只决定保存动作，不负责关闭确认）", () => {
	it("无效源码优先拒绝，即使还没有改动", () => {
		expect(decideCommit(invalid, true, null)).toBe("reject-invalid");
		expect(decideCommit(invalid, false, "x")).toBe("reject-invalid");
	});

	it("没有可写 payload 就是未改动关闭", () => {
		expect(decideCommit(clean, true, null)).toBe("close");
		expect(decideCommit(clean, false, null)).toBe("close");
	});

	it("能解析但渲染失败时拒绝保存", () => {
		expect(decideCommit(clean, false, "flowchart TB")).toBe("reject-render");
	});

	it("有效、可渲染、有 payload 才写回", () => {
		expect(decideCommit(clean, true, "flowchart TB")).toBe("write");
	});
});

describe("saveFailureMessage（冲突与失败分开说）", () => {
	it("冲突沿用写回层的原文案", () => {
		expect(saveFailureMessage({ ok: false, reason: "conflict" })).toContain("原 Mermaid 代码块已经变化");
	});

	it("失败带底层原因，也允许没有原因", () => {
		expect(saveFailureMessage({ ok: false, reason: "failed", message: "磁盘只读" })).toContain("磁盘只读");
		expect(saveFailureMessage({ ok: false, reason: "failed" })).toContain("写回笔记失败");
	});

	it("成功时没有失败文案", () => {
		expect(saveFailureMessage({ ok: true })).toBeNull();
	});
});
