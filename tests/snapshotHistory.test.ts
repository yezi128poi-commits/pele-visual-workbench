import { describe, expect, it } from "vitest";
import { SnapshotHistory } from "../src/editor/snapshotHistory";

describe("SnapshotHistory", () => {
	it("resets to a baseline and ignores duplicate snapshots", () => {
		const history = new SnapshotHistory(4);
		history.reset("a");
		expect(history.canUndo).toBe(false);
		expect(history.push("a")).toBe(false);
		expect(history.push("b")).toBe(true);
		expect(history.canUndo).toBe(true);
		expect(history.current).toBe("b");
	});

	it("undoes and redoes in order", () => {
		const history = new SnapshotHistory();
		history.reset("a");
		history.push("b");
		history.push("c");
		expect(history.undo()).toBe("b");
		expect(history.undo()).toBe("a");
		expect(history.undo()).toBeNull();
		expect(history.redo()).toBe("b");
		expect(history.redo()).toBe("c");
		expect(history.redo()).toBeNull();
	});

	it("drops redo entries after a new edit", () => {
		const history = new SnapshotHistory();
		history.reset("a");
		history.push("b");
		history.undo();
		expect(history.canRedo).toBe(true);
		history.push("c");
		expect(history.canRedo).toBe(false);
		expect(history.current).toBe("c");
	});

	it("bounds the stack to the limit and keeps the newest steps", () => {
		const history = new SnapshotHistory(3);
		history.reset("0");
		for (const value of ["1", "2", "3", "4"]) history.push(value);
		expect(history.current).toBe("4");
		expect(history.undo()).toBe("3");
		expect(history.undo()).toBe("2");
		expect(history.undo()).toBeNull();
	});
});
