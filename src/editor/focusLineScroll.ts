/**
 * 当源码定位条因抽屉宽度变化而超出 textarea 可视区时，计算最小的 scrollTop 修正。
 * 输入使用 textarea 的内容坐标；viewport 高度已去掉上下内边距。
 *
 * 边界：定位范围本身高于可视区时无法完整展示，固定到范围起始处，
 * 避免“先贴底、再贴顶”的来回拉扯。
 */
export interface FocusLineScrollInput {
	scrollTop: number;
	clientHeight: number;
	paddingTop: number;
	paddingBottom: number;
	contentTop: number;
	height: number;
	maxScroll: number;
}

const EPSILON = 0.5;

function clamp(value: number, min: number, max: number): number {
	return Math.min(Math.max(value, min), Math.max(min, max));
}

export function focusLineScrollTop(input: FocusLineScrollInput): number | null {
	const viewport = Math.max(0, input.clientHeight - input.paddingTop - input.paddingBottom);
	if (viewport <= 0 || input.height <= 0 || input.maxScroll <= 0) return null;

	const maxScroll = Math.max(0, input.maxScroll);
	const start = clamp(input.contentTop, 0, maxScroll);

	// 范围比可视区还高：完整展示不可能，锚定起始处，避免上下边界互相拉扯。
	if (input.height >= viewport) {
		return Math.abs(start - input.scrollTop) < EPSILON ? null : start;
	}

	if (input.contentTop < input.scrollTop) {
		const target = clamp(input.contentTop, 0, maxScroll);
		return Math.abs(target - input.scrollTop) < EPSILON ? null : target;
	}

	const bottom = input.contentTop + input.height;
	const viewportBottom = input.scrollTop + viewport;
	if (bottom > viewportBottom) {
		const target = clamp(bottom - viewport, 0, maxScroll);
		return Math.abs(target - input.scrollTop) < EPSILON ? null : target;
	}

	return null;
}
