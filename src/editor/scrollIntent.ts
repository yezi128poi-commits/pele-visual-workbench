/**
 * 记录“用户主动滚动”的时间点。
 *
 * 不能依据 scroll 事件判断用户滚动：设置 scrollTop、窗口/抽屉宽度变化导致
 * 的自动滚动也会触发 scroll，自动居中后 200ms 内的 settle 会被误判成用户操作。
 * 这里只接受滚轮、触控、键盘和指针输入这些明确的用户意图。
 */

export class ScrollIntent {
	private userAt = 0;

	/** 记录一次明确的用户滚动意图（wheel / touch / 键盘 / 指针）。 */
	markUser(now = Date.now()): void {
		this.userAt = now;
	}

	get lastUserAt(): number {
		return this.userAt;
	}

	isRecentUser(thresholdMs = 200, now = Date.now()): boolean {
		return now - this.userAt < thresholdMs;
	}
}
