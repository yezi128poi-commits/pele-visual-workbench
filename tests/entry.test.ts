// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { Compartment, Text } from "@codemirror/state";
import { EditorView, ViewUpdate } from "@codemirror/view";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { blockEditExtension } from "../src/entry";

const source = ["```mermaid", "flowchart LR", "  A --> B", "```", ""].join("\n");
const views: EditorView[] = [];

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	for (const view of views.splice(0)) view.destroy();
	document.body.replaceChildren();
	vi.restoreAllMocks();
	vi.useRealTimers();
});

function mountEditor(livePreview = false, doc = source) {
	const shell = document.createElement("div");
	shell.classList.add("markdown-source-view");
	shell.classList.toggle("is-live-preview", livePreview);
	document.body.append(shell);
	const extension = blockEditExtension(vi.fn());
	const compartment = new Compartment();
	const view = new EditorView({ doc, parent: shell, extensions: compartment.of(extension) });
	views.push(view);
	return { shell, view, extension, compartment };
}

function addEmbed(view: EditorView): HTMLElement {
	const embed = document.createElement("div");
	embed.className = "cm-embed-block cm-lang-mermaid";
	view.dom.append(embed);
	return embed;
}

async function settleEmbeds(): Promise<void> {
	await vi.advanceTimersByTimeAsync(100);
}

describe("Mermaid editor entry", () => {
	it("switches between source decorations and one button per live embed", async () => {
		const { shell, view, extension } = mountEditor();
		const embed = addEmbed(view);
		await settleEmbeds();
		expect(view.plugin(extension)?.decorations.size).toBe(1);
		expect(view.dom.querySelectorAll(".pg-block-edit")).toHaveLength(1);
		expect(embed.querySelector(".pg-embed-edit")).toBeNull();

		shell.classList.add("is-live-preview");
		await settleEmbeds();
		expect(view.plugin(extension)?.decorations.size).toBe(0);
		expect(view.dom.querySelectorAll(".pg-block-edit")).toHaveLength(0);
		const button = embed.querySelector(".pg-embed-edit");
		expect(button).not.toBeNull();

		embed.append(document.createElement("span"));
		const second = addEmbed(view);
		await settleEmbeds();
		expect(Array.from(embed.querySelectorAll(".pg-embed-edit"))).toEqual([button]);
		expect(second.querySelectorAll(".pg-embed-edit")).toHaveLength(1);

		shell.classList.remove("is-live-preview");
		await settleEmbeds();
		expect(view.plugin(extension)?.decorations.size).toBe(1);
		expect(view.dom.querySelectorAll(".pg-block-edit")).toHaveLength(1);
		expect(view.dom.querySelectorAll(".pg-embed-edit")).toHaveLength(0);

		shell.classList.add("is-live-preview");
		await settleEmbeds();
		expect(view.plugin(extension)?.decorations.size).toBe(0);
		expect(embed.querySelectorAll(".pg-embed-edit")).toHaveLength(1);
		expect(second.querySelectorAll(".pg-embed-edit")).toHaveLength(1);
	});

	it("keeps the range and decoration cache on viewport updates in a large note", async () => {
		const scan = vi.spyOn(Text.prototype, "iterLines");
		const flatten = vi.spyOn(Text.prototype, "toString");
		const fixture = readFileSync("tests/fixtures/vault/04-perf-120.md", "utf8");
		const { shell, view, extension } = mountEditor(false, fixture + "\nparagraph\n".repeat(12_000));
		const plugin = view.plugin(extension)!;
		const initial = plugin.decorations;
		expect(initial.size).toBe(1);
		expect(scan).toHaveBeenCalled();
		scan.mockClear();

		vi.spyOn(ViewUpdate.prototype, "viewportChanged", "get").mockReturnValue(true);
		for (let line = 1_000; line <= 12_000; line += 1_000) {
			view.dispatch({ selection: { anchor: view.state.doc.line(line).from } });
		}
		expect(plugin.decorations).toBe(initial);
		expect(scan).not.toHaveBeenCalled();
		expect(flatten).not.toHaveBeenCalled();

		view.dispatch({ changes: { from: view.state.doc.length, insert: source } });
		expect(plugin.decorations).not.toBe(initial);
		expect(plugin.decorations.size).toBe(2);
		expect(scan).toHaveBeenCalled();
		expect(flatten).not.toHaveBeenCalled();
		scan.mockClear();

		shell.classList.add("is-live-preview");
		await settleEmbeds();
		expect(plugin.decorations.size).toBe(0);
		shell.classList.remove("is-live-preview");
		await settleEmbeds();
		expect(plugin.decorations.size).toBe(2);
		expect(scan).not.toHaveBeenCalled();

		shell.classList.add("is-live-preview");
		await settleEmbeds();
		view.dispatch({ changes: { from: view.state.doc.length, insert: source + "```mermaid" } });
		expect(scan).not.toHaveBeenCalled();
		shell.classList.remove("is-live-preview");
		await settleEmbeds();
		expect(plugin.decorations.size).toBe(3);
		expect(scan).toHaveBeenCalled();
		expect(flatten).not.toHaveBeenCalled();
	});

	it("ignores its own button insertions but reconciles host replacements", async () => {
		const schedule = vi.spyOn(window, "setTimeout");
		const { shell, view } = mountEditor(true);
		const embed = addEmbed(view);
		const embedSchedules = () => schedule.mock.calls.filter(([, delay]) => delay === 80);
		await settleEmbeds();
		await settleEmbeds();
		expect(embed.querySelectorAll(".pg-embed-edit")).toHaveLength(1);
		expect(embedSchedules()).toHaveLength(1);

		schedule.mockClear();
		embed.replaceChildren(document.createElement("span"));
		await settleEmbeds();
		await settleEmbeds();
		expect(embed.querySelectorAll(".pg-embed-edit")).toHaveLength(1);
		expect(embedSchedules()).toHaveLength(1);

		schedule.mockClear();
		shell.classList.remove("is-live-preview");
		await settleEmbeds();
		expect(embed.querySelector(".pg-embed-edit")).toBeNull();
		expect(embedSchedules()).toHaveLength(0);
	});

	it("disconnects the observer, cancels pending work, and removes buttons on extension teardown", async () => {
		const observe = vi.spyOn(MutationObserver.prototype, "observe");
		const disconnect = vi.spyOn(MutationObserver.prototype, "disconnect");
		const schedule = vi.spyOn(window, "setTimeout");
		const cancel = vi.spyOn(window, "clearTimeout");
		const { shell, view, extension, compartment } = mountEditor(true);
		const embed = addEmbed(view);
		await settleEmbeds();
		expect(embed.querySelectorAll(".pg-embed-edit")).toHaveLength(1);
		const observerIndex = observe.mock.calls.findIndex(([target]) => target === view.dom);
		expect(observerIndex).toBeGreaterThanOrEqual(0);
		const observer = observe.mock.contexts[observerIndex];

		schedule.mockClear();
		const pending = addEmbed(view);
		await Promise.resolve();
		expect(schedule).toHaveBeenCalled();
		const timer = schedule.mock.results[schedule.mock.results.length - 1].value;
		expect(pending.querySelector(".pg-embed-edit")).toBeNull();

		view.dispatch({ effects: compartment.reconfigure([]) });

		expect(disconnect.mock.contexts).toContain(observer);
		expect(cancel).toHaveBeenCalledWith(timer);
		expect(view.plugin(extension)).toBeNull();
		expect(view.dom.querySelectorAll(".pg-embed-edit")).toHaveLength(0);
		shell.classList.remove("is-live-preview");
		shell.classList.add("is-live-preview");
		addEmbed(view);
		await settleEmbeds();
		expect(view.dom.querySelectorAll(".pg-embed-edit")).toHaveLength(0);
	});
});
