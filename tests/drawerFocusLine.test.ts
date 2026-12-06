// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { CodeDrawer } from "../src/editor/drawer";
import type { EditorContext } from "../src/editor/context";
import { installDomHelpers } from "./domHelpers";

installDomHelpers();

function context(): EditorContext {
	return {
		app: {} as EditorContext["app"],
		canvas: {} as EditorContext["canvas"],
		editText: () => {},
		store: {
			output: {
				source: "flowchart TD" + String.fromCharCode(10) + "  A[起点] --> B[终点]",
				anchors: { "node:A": { start: 18, end: 28 } },
			},
			selection: { kind: "nodes", ids: ["A"] },
			doc: { unknown: [], nodes: [], edges: [] },
			dirty: false,
		},
	} as unknown as EditorContext;
}

describe("源码定位高亮层", () => {
	it("未聚焦时也是可见状态，并锁定起始行", () => {
		document.body.replaceChildren();
		const parent = document.body.createDiv();
		const status = document.body.createDiv();
		const drawer = new CodeDrawer(parent, status, context());
		drawer.toggle(true);
		const line = parent.querySelector(".pg-code-focus-line");
		expect(line).not.toBeNull();
		expect(line?.classList.contains("is-visible")).toBe(true);
		expect((line as HTMLElement).dataset.startLine).toBe("1");
	});

	it("使用软换行后的实际行偏移，而不是逻辑行号乘行高", () => {
		document.body.replaceChildren();
		const parent = document.body.createDiv();
		const status = document.body.createDiv();
		const topDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetTop");
		const heightDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight");
		Object.defineProperty(HTMLElement.prototype, "offsetTop", {
			configurable: true,
			get(this: HTMLElement) { return this.tagName === "SPAN" ? 42 : 0; },
		});
		Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
			configurable: true,
			get(this: HTMLElement) { return this.tagName === "SPAN" ? 35 : 0; },
		});
		try {
			const drawer = new CodeDrawer(parent, status, context());
			drawer.toggle(true);
			const line = parent.querySelector(".pg-code-focus-line") as HTMLElement;
			const area = parent.querySelector("textarea") as HTMLTextAreaElement;
			expect(line.dataset.top).toBe("42");
			expect(line.dataset.height).toBe("35");
			area.scrollTop = 0;
			area.dispatchEvent(new Event("scroll"));
			expect(parseFloat(line.style.top)).toBeGreaterThan(40);
		} finally {
			if (topDescriptor) Object.defineProperty(HTMLElement.prototype, "offsetTop", topDescriptor);
			if (heightDescriptor) Object.defineProperty(HTMLElement.prototype, "offsetHeight", heightDescriptor);
		}
	});

	it("scroll 事件不算用户意图，wheel 才算", () => {
		document.body.replaceChildren();
		const parent = document.body.createDiv();
		const status = document.body.createDiv();
		const drawer = new CodeDrawer(parent, status, context());
		drawer.toggle(true);
		const area = parent.querySelector("textarea") as HTMLTextAreaElement;
		const intent = (drawer as unknown as { scrollIntent: { lastUserAt: number } }).scrollIntent;
		area.scrollTop = 0;
		area.dispatchEvent(new Event("scroll"));
		expect(intent.lastUserAt).toBe(0);
		area.dispatchEvent(new WheelEvent("wheel"));
		expect(intent.lastUserAt).toBeGreaterThan(0);
	});

	it("localStorage 不可用时仍可创建源码抽屉", () => {
		document.body.replaceChildren();
		const parent = document.body.createDiv();
		const status = document.body.createDiv();
		const descriptor = Object.getOwnPropertyDescriptor(window, "localStorage");
		Object.defineProperty(window, "localStorage", { configurable: true, value: undefined });
		try {
			const drawer = new CodeDrawer(parent, status, context());
			drawer.toggle(true);
			expect(parent.querySelector("textarea")).not.toBeNull();
		} finally {
			if (descriptor) Object.defineProperty(window, "localStorage", descriptor);
			else delete (window as unknown as { localStorage?: Storage }).localStorage;
		}
	});

	it("输入时先隐藏，重新同步后恢复", () => {
		document.body.replaceChildren();
		const parent = document.body.createDiv();
		const status = document.body.createDiv();
		const drawer = new CodeDrawer(parent, status, context());
		drawer.toggle(true);
		const area = parent.querySelector("textarea") as HTMLTextAreaElement;
		area.dispatchEvent(new Event("input"));
		const line = parent.querySelector(".pg-code-focus-line");
		expect(line?.classList.contains("is-visible")).toBe(false);
		drawer.sync();
		expect(line?.classList.contains("is-visible")).toBe(true);
	});
});
