import { describe, expect, it } from "vitest";
import { ScrollIntent } from "../src/editor/scrollIntent";

describe("滚动意图", () => {
	it("明确输入才更新用户滚动时间", () => {
		const intent = new ScrollIntent();
		intent.markUser(1_000);
		expect(intent.lastUserAt).toBe(1_000);
		expect(intent.isRecentUser(200, 1_100)).toBe(true);
		expect(intent.isRecentUser(200, 1_300)).toBe(false);
	});
});
