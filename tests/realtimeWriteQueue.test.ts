// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { RealtimeWriteQueue } from "../src/editor/realtimeWriteQueue";

afterEach(() => vi.useRealTimers());

it("waits for an active write and follows edits that arrive during save", async () => {
	vi.useFakeTimers();
	let draft = "first";
	let finishFirst!: (ok: boolean) => void;
	let finishSecond!: (ok: boolean) => void;
	const write = vi.fn<(source: string) => Promise<boolean>>()
		.mockImplementationOnce(() => new Promise((resolve) => { finishFirst = resolve; }))
		.mockImplementationOnce(() => new Promise((resolve) => { finishSecond = resolve; }))
		.mockResolvedValue(true);
	const currentSaved = vi.fn();
	const queue = new RealtimeWriteQueue({ win: window, source: () => draft, write, onCurrentSaved: currentSaved });
	queue.changed();
	queue.schedule();
	await vi.advanceTimersByTimeAsync(260);
	expect(write.mock.calls).toEqual([["first"]]);

	const saving = queue.flushLatest();
	draft = "second";
	queue.changed();
	queue.schedule();
	finishFirst(true);
	await vi.advanceTimersByTimeAsync(0);
	expect(write.mock.calls).toEqual([["first"], ["second"]]);
	expect(currentSaved).not.toHaveBeenCalled();

	draft = "last";
	queue.changed();
	queue.schedule();
	finishSecond(false);
	expect(await saving).toBe(true);
	await vi.advanceTimersByTimeAsync(260);
	expect(write.mock.calls).toEqual([["first"], ["second"], ["last"]]);
	expect(currentSaved).toHaveBeenCalledTimes(1);
});

it("cancels the debounce on disposal and does not update the closed editor", async () => {
	vi.useFakeTimers();
	let finish!: (ok: boolean) => void;
	const write = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
	const currentSaved = vi.fn();
	const queue = new RealtimeWriteQueue({ win: window, source: () => "draft", write, onCurrentSaved: currentSaved });
	queue.changed();
	queue.schedule();
	await vi.advanceTimersByTimeAsync(260);
	queue.changed();
	queue.schedule();
	queue.dispose();
	finish(true);
	await vi.advanceTimersByTimeAsync(260);
	expect(write).toHaveBeenCalledTimes(1);
	expect(currentSaved).not.toHaveBeenCalled();
});

it("drains a burst of drafts made during an in-flight write", async () => {
	vi.useFakeTimers();
	let draft = "v1";
	let finish!: (ok: boolean) => void;
	const write = vi.fn<(source: string) => Promise<boolean>>()
		.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }))
		.mockResolvedValue(true);
	const currentSaved = vi.fn();
	const queue = new RealtimeWriteQueue({ win: window, source: () => draft, write, onCurrentSaved: currentSaved });
	queue.changed();
	queue.schedule();
	await vi.advanceTimersByTimeAsync(260);
	expect(write.mock.calls).toEqual([["v1"]]);

	const saving = queue.flushLatest();
	for (const value of ["v2", "v3", "v4", "v5"]) {
		draft = value;
		queue.changed();
		queue.schedule();
	}
	finish(true);
	expect(await saving).toBe(true);
	expect(write.mock.calls).toEqual([["v1"], ["v5"]]);
	expect(currentSaved).toHaveBeenCalledTimes(1);
});
