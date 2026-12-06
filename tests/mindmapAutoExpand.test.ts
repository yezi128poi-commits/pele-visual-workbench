import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AutoExpander } from "../src/mindmapAutoExpand";

function makeExpander(state: {
	collapsed: Set<string>;
	allowed: Set<string>;
	expanded: string[];
}) {
	return new AutoExpander({
		delay: 420,
		isCollapsed: (id) => state.collapsed.has(id),
		isAllowed: (id) => state.allowed.has(id),
		expand: (id) => {
			state.expanded.push(id);
			state.collapsed.delete(id);
		},
		setTimeoutFn: (handler, ms) => setTimeout(handler, ms) as unknown as number,
		clearTimeoutFn: (handle) => clearTimeout(handle as unknown as NodeJS.Timeout),
	});
}

describe("AutoExpander（拖拽悬停自动展开的计时器）", () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it("到时展开，且只展开一次", () => {
		const state = { collapsed: new Set(["a"]), allowed: new Set(["a"]), expanded: [] as string[] };
		const expander = makeExpander(state);
		expander.hover("a");
		expect(state.expanded).toEqual([]);
		vi.advanceTimersByTime(419);
		expect(state.expanded).toEqual([]);
		vi.advanceTimersByTime(1);
		expect(state.expanded).toEqual(["a"]);
		vi.advanceTimersByTime(2000);
		expect(state.expanded).toEqual(["a"]);
	});

	it("提前离开会取消，不再展开", () => {
		const state = { collapsed: new Set(["a"]), allowed: new Set(["a"]), expanded: [] as string[] };
		const expander = makeExpander(state);
		expander.hover("a");
		vi.advanceTimersByTime(200);
		expander.cancel();
		vi.advanceTimersByTime(2000);
		expect(state.expanded).toEqual([]);
		expect(expander.pending).toBeNull();
	});

	it("非法目标不安排计时器，也不展开", () => {
		const state = { collapsed: new Set(["a"]), allowed: new Set<string>(), expanded: [] as string[] };
		const expander = makeExpander(state);
		expander.hover("a");
		expect(expander.pending).toBeNull();
		vi.advanceTimersByTime(2000);
		expect(state.expanded).toEqual([]);
	});

	it("已展开的节点不再安排", () => {
		const state = { collapsed: new Set<string>(), allowed: new Set(["a"]), expanded: [] as string[] };
		const expander = makeExpander(state);
		expander.hover("a");
		expect(expander.pending).toBeNull();
		vi.advanceTimersByTime(2000);
		expect(state.expanded).toEqual([]);
	});

	it("同一目标重复悬停不会重置计时", () => {
		const state = { collapsed: new Set(["a"]), allowed: new Set(["a"]), expanded: [] as string[] };
		const expander = makeExpander(state);
		expander.hover("a");
		vi.advanceTimersByTime(300);
		expander.hover("a");
		vi.advanceTimersByTime(120);
		expect(state.expanded).toEqual(["a"]);
	});

	it("换目标时只展开最后一个", () => {
		const state = {
			collapsed: new Set(["a", "b"]),
			allowed: new Set(["a", "b"]),
			expanded: [] as string[],
		};
		const expander = makeExpander(state);
		expander.hover("a");
		vi.advanceTimersByTime(200);
		expander.hover("b");
		vi.advanceTimersByTime(419);
		expect(state.expanded).toEqual([]);
		vi.advanceTimersByTime(1);
		expect(state.expanded).toEqual(["b"]);
	});

	it("到点前状态变化（已被别的操作展开）则不展开", () => {
		const state = { collapsed: new Set(["a"]), allowed: new Set(["a"]), expanded: [] as string[] };
		const expander = makeExpander(state);
		expander.hover("a");
		vi.advanceTimersByTime(200);
		state.collapsed.delete("a");
		vi.advanceTimersByTime(400);
		expect(state.expanded).toEqual([]);
	});
});
