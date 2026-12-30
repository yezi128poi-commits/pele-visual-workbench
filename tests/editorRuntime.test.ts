// @vitest-environment jsdom
import { Modal, type App } from "obsidian";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { applyAppearance, getAppearance } from "../src/appearance";
import { consumeEditorEscape } from "../src/editor/escape";
import { DirtyCloseGuard } from "../src/editor/dirtyClose";
import { EditorRuntime } from "../src/editor/runtime";
import { installDomHelpers } from "./domHelpers";

vi.mock("obsidian", async (importOriginal) => {
	const stub = await importOriginal<typeof import("./stubs/obsidian")>();
	return {
		...stub,
		Modal: class extends stub.Modal {
			readonly titleEl = document.createElement("h2");
			readonly contentEl = document.createElement("div");
			onClose?: () => void;

			open(): void {
				document.body.append(this.titleEl, this.contentEl);
			}

			close(): void {
				this.titleEl.remove();
				this.contentEl.remove();
				this.onClose?.();
			}
		},
	};
});

beforeAll(installDomHelpers);

afterEach(() => {
	vi.restoreAllMocks();
	vi.useRealTimers();
	document.body.replaceChildren();
});

function setup({ dirty = false, saved = true, modalEl = document.createElement("div") } = {}) {
	const closeNative = vi.fn();
	const save = vi.fn(async () => saved);
	const runtime = new EditorRuntime({
		app: {} as App,
		modalEl,
		closeNative,
		isDirty: () => dirty,
		save,
		skin: { decorateOnOpen: true, clearOnClose: true },
	});
	return { runtime, closeNative, save };
}

function choose(button: string): void {
	const action = Array.from(document.querySelectorAll("button")).find((element) => element.textContent === button);
	expect(action).toBeDefined();
	action?.click();
}

describe("EditorRuntime close guard", () => {
	it("closes a clean modal directly", () => {
		const { runtime, closeNative, save } = setup();

		runtime.requestClose();

		expect(closeNative).toHaveBeenCalledTimes(1);
		expect(save).not.toHaveBeenCalled();
		expect(document.querySelector("button")).toBeNull();
	});

	it("keeps one prompt open, then leaves the draft open on cancel", async () => {
		const { runtime, closeNative, save } = setup({ dirty: true });

		runtime.requestClose();
		runtime.requestClose();
		expect(document.querySelectorAll("h2")).toHaveLength(1);
		choose("继续编辑");
		await Promise.resolve();

		expect(closeNative).not.toHaveBeenCalled();
		expect(save).not.toHaveBeenCalled();
		expect(document.querySelector("button")).toBeNull();
	});

	it.each([true, false])("only closes after a confirmed save when it succeeds (%s)", async (saved) => {
		const { runtime, closeNative, save } = setup({ dirty: true, saved });

		runtime.requestClose();
		choose("保存");

		await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(1));
		expect(closeNative).toHaveBeenCalledTimes(saved ? 1 : 0);
	});

	it("discards a dirty draft without saving", async () => {
		const { runtime, closeNative, save } = setup({ dirty: true });

		runtime.requestClose();
		choose("放弃");
		await Promise.resolve();

		expect(closeNative).toHaveBeenCalledTimes(1);
		expect(save).not.toHaveBeenCalled();
	});

	it("uses the direct close path after a footer save", () => {
		const { runtime, closeNative, save } = setup({ dirty: true });

		runtime.closeAfterSave();

		expect(closeNative).toHaveBeenCalledTimes(1);
		expect(save).not.toHaveBeenCalled();
		expect(document.querySelector("button")).toBeNull();
	});
});

describe("DirtyCloseGuard prompt lifecycle", () => {
	it("treats dismissing the prompt as cancel and allows asking again", async () => {
		let prompt: Modal | undefined;
		const openNative = Modal.prototype.open;
		const open = vi.spyOn(Modal.prototype, "open").mockImplementation(function (this: Modal) {
			prompt = this;
			openNative.call(this);
		});
		const closeNow = vi.fn();
		const save = vi.fn(async () => true);
		const guard = new DirtyCloseGuard({} as App, () => true, save, closeNow);

		guard.close();
		prompt?.close();
		await vi.waitFor(() => {
			guard.close();
			expect(open).toHaveBeenCalledTimes(2);
		});
		expect(save).not.toHaveBeenCalled();
		expect(closeNow).not.toHaveBeenCalled();
	});

	it("coalesces close requests during a failed save and allows a retry", async () => {
		let finishSave: ((ok: boolean) => void) | undefined;
		const save = vi.fn(() => new Promise<boolean>((resolve) => { finishSave = resolve; }));
		const closeNow = vi.fn();
		const guard = new DirtyCloseGuard({} as App, () => true, save, closeNow);

		guard.close();
		choose("保存");
		await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(1));
		guard.close();
		expect(document.querySelector("button")).toBeNull();
		finishSave?.(false);
		await vi.waitFor(() => {
			guard.close();
			expect(document.querySelectorAll("h2")).toHaveLength(1);
		});
		expect(closeNow).not.toHaveBeenCalled();
		choose("放弃");
		await vi.waitFor(() => expect(closeNow).toHaveBeenCalledTimes(1));
		expect(save).toHaveBeenCalledTimes(1);
	});
});

describe("EditorRuntime resources", () => {
	it.each([{ ctrlKey: true }, { metaKey: true }])("saves from Ctrl/Cmd+S inside an input after the current event (%o)", (modifier) => {
		vi.useFakeTimers();
		const modalEl = document.createElement("div");
		const input = document.createElement("input");
		modalEl.append(input);
		document.body.append(modalEl);
		let observed = "";
		const save = vi.fn(async () => {
			observed = input.value;
			return true;
		});
		const blurred = vi.fn();
		input.addEventListener("blur", blurred);
		const runtime = new EditorRuntime({
			app: {} as App,
			modalEl,
			closeNative: vi.fn(),
			isDirty: () => true,
			save,
			skin: { decorateOnOpen: true, clearOnClose: true },
		});

		input.value = "latest";
		input.focus();
		input.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ...modifier, bubbles: true, cancelable: true }));
		expect(save).not.toHaveBeenCalled();
		vi.runAllTimers();
		expect(save).toHaveBeenCalledTimes(1);
		expect(observed).toBe("latest");
		expect(blurred).toHaveBeenCalledTimes(1);

		runtime.dispose();
		input.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ...modifier, bubbles: true, cancelable: true }));
		vi.runAllTimers();
		expect(save).toHaveBeenCalledTimes(1);
	});

	it("debounces preview work and cancels pending renders", () => {
		vi.useFakeTimers();
		const { runtime } = setup();
		const first = vi.fn();
		const latest = vi.fn();

		runtime.schedulePreview(240, first);
		vi.advanceTimersByTime(100);
		runtime.schedulePreview(240, latest);
		vi.advanceTimersByTime(239);
		expect(first).not.toHaveBeenCalled();
		expect(latest).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(latest).toHaveBeenCalledTimes(1);

		runtime.schedulePreview(240, first);
		runtime.cancelPreview();
		vi.advanceTimersByTime(240);
		expect(first).not.toHaveBeenCalled();
	});

	it("uses the owning window and ignores queued callbacks after disposal", () => {
		const iframe = document.createElement("iframe");
		document.body.append(iframe);
		const doc = iframe.contentDocument!;
		const win = iframe.contentWindow!;
		const timers = vi.spyOn(win, "setTimeout").mockReturnValue(42);
		const cancel = vi.spyOn(win, "clearTimeout");
		const { runtime, closeNative } = setup({ modalEl: doc.createElement("div") });
		const render = vi.fn();

		runtime.schedulePreview(240, render);
		const callback = timers.mock.calls[0]?.[0];
		expect(runtime.doc).toBe(doc);
		expect(runtime.win).toBe(win);
		expect(callback).toBeTypeOf("function");

		runtime.dispose();
		if (typeof callback === "function") callback();
		runtime.schedulePreview(240, render);
		runtime.requestClose();
		runtime.closeAfterSave();

		expect(cancel).toHaveBeenCalledWith(42);
		expect(timers).toHaveBeenCalledTimes(1);
		expect(render).not.toHaveBeenCalled();
		expect(closeNative).not.toHaveBeenCalled();
	});

	it("releases a cleanup early and runs each pending cleanup once", () => {
		const { runtime } = setup();
		const early = vi.fn();
		const pending = vi.fn();
		const release = runtime.onDispose(early);
		const releasePending = runtime.onDispose(pending);

		release();
		release();
		expect(early).toHaveBeenCalledTimes(1);
		expect(pending).not.toHaveBeenCalled();

		runtime.dispose();
		runtime.dispose();
		releasePending();
		expect(early).toHaveBeenCalledTimes(1);
		expect(pending).toHaveBeenCalledTimes(1);

		const late = vi.fn();
		runtime.onDispose(late)();
		expect(late).toHaveBeenCalledTimes(1);
	});

	it("applies and clears the configured modal skin", () => {
		const original = getAppearance();
		const modalEl = document.createElement("div");
		try {
			applyAppearance({ skin: "mist", scope: "editor", syncEditor: true });
			const { runtime } = setup({ modalEl });

			expect(modalEl.classList.contains("pele-skin-mist")).toBe(true);
			expect(modalEl.getAttribute("data-skin-sync")).toBe("mist");
			runtime.dispose();
			expect(modalEl.classList.contains("pele-skin-mist")).toBe(false);
			expect(modalEl.hasAttribute("data-skin-sync")).toBe(false);
		} finally {
			applyAppearance(original);
		}
	});
});

describe("consumeEditorEscape", () => {
	it("visits layers in order and stops at the first consumer", () => {
		const event = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
		const first = vi.fn(() => false);
		const consume = vi.fn((key: KeyboardEvent) => {
			key.preventDefault();
			return true;
		});
		const last = vi.fn(() => true);

		expect(consumeEditorEscape(event, [first, consume, last])).toBe(true);
		expect(first.mock.invocationCallOrder[0]).toBeLessThan(consume.mock.invocationCallOrder[0]);
		expect(consume).toHaveBeenCalledWith(event);
		expect(last).not.toHaveBeenCalled();
		expect(event.defaultPrevented).toBe(true);
	});

	it("leaves fallback handling to the caller and skips pre-consumed events", () => {
		const event = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
		const layer = vi.fn(() => false);

		expect(consumeEditorEscape(event, [layer])).toBe(false);
		expect(event.defaultPrevented).toBe(false);
		event.preventDefault();
		expect(consumeEditorEscape(event, [layer])).toBe(true);
		expect(layer).toHaveBeenCalledTimes(1);
	});
});
