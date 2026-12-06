// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearToasts, showToast } from "../src/toast";

beforeEach(() => {
	vi.useFakeTimers();
	vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
		callback(0);
		return 0;
	});
	document.body.replaceChildren();
});

afterEach(() => {
	clearToasts();
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

describe("save toast", () => {
	it("creates one host and a success toast with plain text", () => {
		const el = showToast("已保存到笔记");
		expect(el).not.toBeNull();
		const host = document.querySelector(".pg-toast-host");
		expect(host).not.toBeNull();
		expect(host?.getAttribute("aria-live")).toBe("polite");
		expect(host?.querySelectorAll(".pg-toast")).toHaveLength(1);
		expect(el?.classList.contains("is-success")).toBe(true);
		expect(el?.classList.contains("is-in")).toBe(true);
		expect(el?.querySelector(".pg-toast-icon")?.textContent).toBe("✓");
		expect(el?.querySelector(".pg-toast-text")?.textContent).toBe("已保存到笔记");
	});

	it("auto-dismisses and removes the empty host", () => {
		const el = showToast("已保存到笔记", "success", 1200);
		vi.advanceTimersByTime(1200);
		expect(el?.classList.contains("is-out")).toBe(true);
		expect(el?.isConnected).toBe(true);
		vi.advanceTimersByTime(180);
		expect(el?.isConnected).toBe(false);
		expect(document.querySelector(".pg-toast-host")).toBeNull();
	});

	it("stacks toasts and clearToasts removes them all", () => {
		showToast("第一条");
		showToast("第二条", "info");
		expect(document.querySelectorAll(".pg-toast")).toHaveLength(2);
		expect(document.querySelector(".pg-toast-host")?.childElementCount).toBe(2);
		clearToasts();
		expect(document.querySelector(".pg-toast-host")).toBeNull();
	});
});
