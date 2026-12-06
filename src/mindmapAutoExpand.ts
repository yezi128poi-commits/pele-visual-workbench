/**
 * 拖拽悬停自动展开的计时器控制。
 *
 * 只负责“什么时候该展开”，不碰 DOM：便于用假计时器覆盖
 * “到时展开 / 提前离开取消 / 非法目标不展开 / 换目标只展开最后一个”。
 */

export interface AutoExpandOptions {
	/** 悬停多久后展开，默认 420ms。 */
	delay?: number;
	/** 目标当前是否处于折叠状态。 */
	isCollapsed(id: string): boolean;
	/** 该目标当前是否允许放下（拖拽中 + 移动校验通过）。 */
	isAllowed(id: string): boolean;
	/** 真正执行展开（只改隐藏状态，不重建 DOM）。 */
	expand(id: string): void;
	setTimeoutFn?: (handler: () => void, ms: number) => number;
	clearTimeoutFn?: (handle: number) => void;
}

export class AutoExpander {
	private readonly delay: number;
	private readonly opts: AutoExpandOptions;
	private handle: number | null = null;
	private pendingId: string | null = null;

	constructor(opts: AutoExpandOptions) {
		this.opts = opts;
		this.delay = opts.delay ?? 420;
	}

	/** 悬停在某个目标上：合法且折叠才安排；同一目标重复调用不会重置计时。 */
	hover(id: string): void {
		if (!this.opts.isAllowed(id) || !this.opts.isCollapsed(id)) {
			this.cancel();
			return;
		}
		if (this.handle !== null && this.pendingId === id) return;
		this.cancel();
		this.pendingId = id;
		const schedule = this.opts.setTimeoutFn ?? ((handler, ms) => window.setTimeout(handler, ms));
		this.handle = schedule(() => {
			this.handle = null;
			const target = this.pendingId;
			this.pendingId = null;
			if (!target) return;
			// 到点时状态可能已变：仍折叠且仍合法才展开。
			if (!this.opts.isCollapsed(target) || !this.opts.isAllowed(target)) return;
			this.opts.expand(target);
		}, this.delay);
	}

	/** 离开目标 / 放下 / 拖拽结束：取消待执行的展开。 */
	cancel(): void {
		if (this.handle !== null) {
			const clear = this.opts.clearTimeoutFn ?? ((handle: number) => window.clearTimeout(handle));
			clear(this.handle);
			this.handle = null;
		}
		this.pendingId = null;
	}

	get pending(): string | null {
		return this.pendingId;
	}
}
