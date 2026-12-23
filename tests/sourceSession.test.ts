import { describe, expect, it } from "vitest";
import { parse as peleParse } from "pele";
import { SourceSession, decideSave } from "../src/sourceSession";
import type { ParseResult } from "../src/validate";

/** 用 npm 的 pele 解析器当裁判，等价于 Obsidian 里的 window.pele.parse。 */
function validate(text: string): ParseResult {
	try {
		const parsed = peleParse(text) as unknown as { type?: string };
		return { ok: true, type: parsed?.type ?? null };
	} catch (error) {
		const message = String((error as Error)?.message ?? error);
		const m = message.match(/line (\d+)/i);
		return { ok: false, issue: { message, line: m ? Number(m[1]) : null } };
	}
}

const SOURCE = [
	"sequenceDiagram",
	"    participant 主人",
	"    participant 前台",
	"    主人->>前台: 挂号",
	"    前台-->>主人: 号码",
].join("\n");

describe("source session", () => {
	it("打开未改时既不算脏也没有可写内容", () => {
		const session = new SourceSession(SOURCE, validate);
		expect(session.dirty).toBe(false);
		expect(session.check().valid).toBe(true);
		expect(session.savePayload()).toBeNull();
	});

	it("改动后给出可写文本，并标记为脏", () => {
		const session = new SourceSession(SOURCE, validate);
		const next = SOURCE.replace("挂号", "挂号（线上）");
		const check = session.update(next);
		expect(check.valid).toBe(true);
		expect(check.dirty).toBe(true);
		expect(session.savePayload()).toBe(next);
	});

	it("改回原文后视为未改，保存不写盘", () => {
		const session = new SourceSession(SOURCE, validate);
		session.update(SOURCE.replace("挂号", "挂号（线上）"));
		const check = session.update(SOURCE);
		expect(check.dirty).toBe(false);
		expect(session.savePayload()).toBeNull();
	});

	it("拒绝无效源码，并带出行号", () => {
		const session = new SourceSession(SOURCE, validate);
		const broken = [SOURCE, "    participant 检验科", "    主人->>:"].join("\n");
		const check = session.update(broken);
		expect(check.valid).toBe(false);
		expect(check.line).toBe(7);
		expect(session.savePayload()).toBeNull();
	});

	it("还原回到原文，清掉脏状态", () => {
		const session = new SourceSession(SOURCE, validate);
		session.update(SOURCE + "\n    前台->>主人: 请稍等");
		expect(session.dirty).toBe(true);
		const check = session.revert();
		expect(check.dirty).toBe(false);
		expect(session.text).toBe(SOURCE);
		expect(session.savePayload()).toBeNull();
	});

	it("保存文本与打开时逐字节一致，不做任何补写", () => {
		const session = new SourceSession(SOURCE, validate);
		session.update(SOURCE);
		expect(session.text).toBe(SOURCE);
		expect(session.savePayload()).toBeNull();
	});

	// —— 保存路径的时序回归（m11061：防抖只延迟预览，不能决定保存什么）——
	it("flush 用当前输入覆盖会话，不依赖防抖是否已跑", () => {
		const session = new SourceSession(SOURCE, validate);
		// 模拟：用户刚敲完，240ms 防抖还没触发
		const next = SOURCE + "\n    Note over 医生: 新增";
		const { payload, check } = session.flush(next);
		expect(check.valid).toBe(true);
		expect(check.dirty).toBe(true);
		expect(payload).toBe(next);
	});

	it("flush 拿到无效源码时拒绝写入，并带回行号", () => {
		const trip = (text: string): ParseResult => {
			if (text.includes("坏")) return { ok: false, issue: { message: "第 7 行解析错误", line: 7 } };
			return validate(text);
		};
		const session = new SourceSession(SOURCE, trip);
		const { payload, check } = session.flush(SOURCE + "\n    坏");
		expect(check.valid).toBe(false);
		expect(check.line).toBe(7);
		expect(payload).toBeNull();
	});

	it("flush 在内容与原文一致时仍返回 null（保持零字节）", () => {
		const session = new SourceSession(SOURCE, validate);
		const { payload, check } = session.flush(SOURCE);
		expect(check.dirty).toBe(false);
		expect(payload).toBeNull();
	});

	it("成功保存后推进基线并清除脏状态", () => {
		const session = new SourceSession(SOURCE, validate);
		const next = SOURCE.replace("挂号", "挂号（已保存）");
		session.update(next);
		expect(session.dirty).toBe(true);
		expect(session.commitSaved(next).dirty).toBe(false);
		expect(session.originalText).toBe(next);
		expect(session.savePayload()).toBeNull();
	});

	// —— 保存动作判定（m11275：未修改时不能被“渲染失败”拦下）——
	const valid = { valid: true, dirty: false, line: null, message: "" };
	const invalid = { valid: false, dirty: true, line: 3, message: "boom" };

	it("未修改（payload 为空）时直接关闭，即使渲染失败", () => {
		expect(decideSave(valid, true, null)).toBe("close");
		expect(decideSave(valid, false, null)).toBe("close");
	});

	it("语法错误优先于其它判断", () => {
		expect(decideSave(invalid, true, "text")).toBe("reject-invalid");
		expect(decideSave(invalid, false, null)).toBe("reject-invalid");
	});

	it("有改动且渲染失败时拒绝写回", () => {
		expect(decideSave(valid, false, "text")).toBe("reject-render");
	});

	it("有改动且渲染通过时写入", () => {
		expect(decideSave(valid, true, "text")).toBe("write");
	});
});
