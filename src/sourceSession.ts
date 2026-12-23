import { validateSource, type ParseIssue, type ParseResult } from "./validate";

/**
 * 源码面板的“可测试内核”。
 *
 * 面板本身只管 DOM；这里负责三件会被反复问的事：
 * 1. 有没有改过（没改就不写盘，保证“打开 + 取消”零字节变化）；
 * 2. 当前源码能不能过 Pele 的解析器（不能就不让保存）；
 * 3. 保存时到底该写什么（未改 / 无效时返回 null，调用方直接关闭即可）。
 *
 * 把这三件事放在纯模块里，`sourceModal.ts` 就不会成为“必须打开 Obsidian 才能验证”的黑盒。
 */

export interface SourceCheck {
	valid: boolean;
	dirty: boolean;
	/** 1 起算；解析器没给行号时为 null */
	line: number | null;
	message: string;
}

export class SourceSession {
	private current: string;
	private result: ParseResult;

	constructor(
		private original: string,
		private readonly validate: (source: string) => ParseResult = validateSource
	) {
		this.current = original;
		this.result = validate(original);
	}

	get text(): string {
		return this.current;
	}

	get originalText(): string {
		return this.original;
	}

	get dirty(): boolean {
		return this.current !== this.original;
	}

	get issue(): ParseIssue | null {
		return this.result.ok ? null : this.result.issue;
	}

	get lineCount(): number {
		return this.current.split(/\r?\n/).length;
	}

	/** 更新文本并重新校验；返回的阶段结果给 UI 直接用。 */
	update(next: string): SourceCheck {
		this.current = next;
		this.result = this.validate(next);
		return this.check();
	}

	check(): SourceCheck {
		const issue = this.result.ok ? null : this.result.issue;
		return {
			valid: this.result.ok,
			dirty: this.dirty,
			line: issue?.line ?? null,
			message: issue?.message ?? "",
		};
	}

	/**
	 * 保存前的一次性冲刷：用“此刻的输入”更新会话并同时给出写入内容。
	 *
	 * UI 侧有 240ms 的预览防抖，`update()` 可能还没跑；保存若直接读 `savePayload()`
	 * 会拿到旧文本，甚至误判“未修改”而直接关窗。把“更新 + 取 payload”合成一个原子操作，
	 * 才能在单元测试里覆盖“输入后立刻保存”的时序。
	 */
	flush(next: string): { payload: string | null; check: SourceCheck } {
		const check = this.update(next);
		return { payload: this.savePayload(), check };
	}

	/** Advance the dirty baseline after the host confirms a successful write. */
	commitSaved(next: string): SourceCheck {
		this.original = next;
		this.current = next;
		this.result = this.validate(next);
		return this.check();
	}

	/**
	 * 保存时要写入的文本。
	 * - 源码无效 → null（调用方拦住保存）
	 * - 与原文一致 → null（调用方直接关闭，不触发写盘）
	 * - 否则 → 当前文本
	 */
	savePayload(): string | null {
		if (!this.result.ok) return null;
		if (!this.dirty) return null;
		return this.current;
	}

	revert(): SourceCheck {
		this.current = this.original;
		this.result = this.validate(this.original);
		return this.check();
	}
}

/** 保存动作：把“校验 / 是否改动 / 能否渲染”的优先级写成可单测的判定。 */
export type SaveAction = "reject-invalid" | "close" | "reject-render" | "write";

/**
 * 决定按下“保存”后到底做什么。
 *
 * 顺序很重要：未改动（payload 为空）必须直接关闭，不能被“渲染失败”的判断拦下——
 * 0.11.49 就是把 canWrite(null, gate) 放在前面，导致未修改时永远关不掉面板。
 */
export function decideSave(check: SourceCheck, renderable: boolean, payload: string | null): SaveAction {
	if (!check.valid) return "reject-invalid";
	if (payload === null) return "close";
	if (!renderable) return "reject-render";
	return "write";
}
