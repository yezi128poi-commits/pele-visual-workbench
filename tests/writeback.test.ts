import type { App, EditorPosition, MarkdownViewModeType, TFile } from "obsidian";
import { describe, expect, it, vi } from "vitest";
import { clearWriteJournal, readBlock, undoLast, writeBlock } from "../src/writeback";
import { MarkdownView } from "./stubs/obsidian";

const original = "flowchart LR\n  A --> B";
const edited = "flowchart LR\n  A --> C";
const external = "flowchart LR\n  A --> D";
const extraFence = "```\n```mermaid\npie";

function note(source: string): string {
	return [
		"# Before",
		"~~~mermaid",
		"pie",
		'  "A": 1',
		"~~~",
		"> [!note]",
		"> ```mermaid",
		...source.split("\n").map((line) => "> " + line),
		"> ```",
		"# After",
	].join("\n");
}

function memoryEditor(initial: string) {
	let text = initial;
	let previous = initial;
	return {
		getValue: () => text,
		replaceRange: vi.fn((replacement: string, from: EditorPosition, to: EditorPosition) => {
			const lines = text.split("\n");
			function offset({ line, ch }: EditorPosition): number {
				return lines.slice(0, line).reduce((length, row) => length + row.length + 1, ch);
			}
			previous = text;
			text = text.slice(0, offset(from)) + replacement + text.slice(offset(to));
		}),
		undo: vi.fn(() => {
			text = previous;
		}),
	};
}

function host(path: string, content: string, editor?: ReturnType<typeof memoryEditor>, mode: MarkdownViewModeType = "source") {
	const file = { path } as TFile;
	let disk = content;
	const read = vi.fn(async () => disk);
	const process = vi.fn(async (_file: TFile, update: (text: string) => string) => {
		disk = update(disk);
		return disk;
	});
	const app = {
		workspace: {
			iterateAllLeaves(callback: (leaf: { view: MarkdownView }) => void) {
				if (editor) callback({ view: new MarkdownView(file, editor, mode) });
			},
		},
		vault: { read, process },
	} as unknown as App;
	return { app, file, read, process, diskText: () => disk };
}

describe("Mermaid writeback", () => {
	it("uses one editor transaction for the quoted block in the current buffer", async () => {
		const editor = memoryEditor(note(original));
		const { app, file, read, process, diskText } = host("buffer.md", note(external), editor);
		const target = { file, index: 1, original };
		expect(await readBlock(app, file, 1)).toBe(original);

		expect(await writeBlock(app, target, edited)).toEqual({ ok: true });

		expect(editor.replaceRange).toHaveBeenCalledTimes(1);
		expect(editor.replaceRange).toHaveBeenCalledWith(
			"> flowchart LR\n>   A --> C\n",
			{ line: 7, ch: 0 },
			{ line: 9, ch: 0 },
		);
		expect(editor.getValue()).toBe(note(edited));
		expect(target.original).toBe(edited);
		expect(read).not.toHaveBeenCalled();
		expect(process).not.toHaveBeenCalled();
		expect(diskText()).toBe(note(external));
		expect(await undoLast(app, file)).toBe(true);
		expect(editor.getValue()).toBe(note(original));
		expect(editor.undo).not.toHaveBeenCalled();
	});

	it("prefers a live initiating source editor when the same note is open in two panes", async () => {
		const initiating = memoryEditor(note(original));
		const otherPane = memoryEditor(note(external));
		const file = { path: "split.md" } as TFile;
		const app = {
			workspace: {
				iterateAllLeaves(callback: (leaf: { view: MarkdownView }) => void) {
					callback({ view: new MarkdownView(file, otherPane, "source") });
					callback({ view: new MarkdownView(file, initiating, "source") });
				},
			},
			vault: { read: vi.fn(), process: vi.fn() },
		} as unknown as App;
		const target = { file, index: 1, original, editor: initiating as never };

		expect(await readBlock(app, file, 1, initiating as never)).toBe(original);
		expect(await writeBlock(app, target, edited)).toEqual({ ok: true });
		expect(initiating.getValue()).toBe(note(edited));
		expect(otherPane.getValue()).toBe(note(external));
	});

	it("falls back to disk when the initiating editor is no longer a live source view", async () => {
		const stale = memoryEditor(note(original));
		const { app, file, process, diskText } = host("stale-editor.md", note(original));
		const target = { file, index: 1, original, editor: stale as never };

		expect(await writeBlock(app, target, edited)).toEqual({ ok: true });
		expect(stale.replaceRange).not.toHaveBeenCalled();
		expect(process).toHaveBeenCalledOnce();
		expect(diskText()).toBe(note(edited));
	});

	it.each([
		["another file", "other.md", "source" as const],
		["preview mode", "mode.md", "preview" as const],
	])("rejects an initiating editor attached to %s and falls back to the live same-file source editor", async (_label, viewPath, mode) => {
		const initiating = memoryEditor(note(original));
		const fallback = memoryEditor(note(original));
		const file = { path: "target.md" } as TFile;
		const viewFile = { path: viewPath } as TFile;
		const app = {
			workspace: {
				iterateAllLeaves(callback: (leaf: { view: MarkdownView }) => void) {
					callback({ view: new MarkdownView(viewFile, initiating, mode) });
					callback({ view: new MarkdownView(file, fallback, "source") });
				},
			},
			vault: { read: vi.fn(), process: vi.fn() },
		} as unknown as App;
		const target = { file, index: 1, original, editor: initiating as never };

		expect(await writeBlock(app, target, edited)).toEqual({ ok: true });
		expect(initiating.replaceRange).not.toHaveBeenCalled();
		expect(fallback.getValue()).toBe(note(edited));
	});

	describe.each(["source", "preview"] as const)("%s view", (mode) => {
		it("rejects a block changed since the editor opened", async () => {
			const buffer = mode === "source" ? note(external) : note(original);
			const editor = memoryEditor(buffer);
			const { app, file, process, diskText } = host(`conflict-${mode}.md`, note(external), editor, mode);
			const target = { file, index: 1, original };

			expect(await writeBlock(app, target, edited)).toEqual({ ok: false, reason: "conflict" });

			expect(target.original).toBe(original);
			expect(editor.replaceRange).not.toHaveBeenCalled();
			expect(editor.getValue()).toBe(buffer);
			expect(diskText()).toBe(note(external));
			expect(process).toHaveBeenCalledTimes(mode === "source" ? 0 : 1);
			expect(await undoLast(app, file)).toBe(false);
		});

		it("rejects a draft that would split the target into more Mermaid blocks", async () => {
			const editor = memoryEditor(note(original));
			const { app, file, diskText } = host(`fence-guard-${mode}.md`, note(original), editor, mode);
			const target = { file, index: 1, original };

			expect(await writeBlock(app, target, edited + "\n" + extraFence)).toEqual({ ok: false, reason: "conflict" });

			expect(target.original).toBe(original);
			expect(editor.replaceRange).not.toHaveBeenCalled();
			expect(editor.getValue()).toBe(note(original));
			expect(diskText()).toBe(note(original));
			expect(await undoLast(app, file)).toBe(false);
		});
	});

	it("rolls back when the host replacement changes the block count after preflight", async () => {
		const editor = memoryEditor(note(original));
		const replace = editor.replaceRange.getMockImplementation()!;
		editor.replaceRange.mockImplementationOnce((text, from, to) => {
			replace(text + "> ```\n> ```mermaid\n> pie\n", from, to);
		});
		const { app, file } = host("host-replacement.md", note(original), editor);
		const target = { file, index: 1, original };

		expect(await writeBlock(app, target, edited)).toEqual({ ok: false, reason: "conflict" });

		expect(editor.replaceRange).toHaveBeenCalledTimes(1);
		expect(editor.undo).toHaveBeenCalledTimes(1);
		expect(editor.getValue()).toBe(note(original));
		expect(target.original).toBe(original);
		expect(await undoLast(app, file)).toBe(false);
	});

	it("reverts successive disk writes in reverse order for the requested file", async () => {
		const first = host("journal-a.md", note(original));
		const second = host("journal-b.md", note(original));
		const target = { file: first.file, index: 1, original };
		expect(await writeBlock(first.app, target, edited + "\n\n")).toEqual({ ok: true });
		expect(first.diskText()).toBe(note(edited));
		expect(await writeBlock(first.app, target, external)).toEqual({ ok: true });
		expect(first.diskText()).toBe(note(external));
		expect(await writeBlock(second.app, { file: second.file, index: 1, original }, edited)).toEqual({ ok: true });

		expect(await undoLast(first.app, first.file)).toBe(true);
		expect(first.diskText()).toBe(note(edited));
		expect(await undoLast(first.app, first.file)).toBe(true);
		expect(first.diskText()).toBe(note(original));
		expect(await undoLast(first.app, first.file)).toBe(false);
		expect(second.diskText()).toBe(note(edited));
		expect(await undoLast(second.app, second.file)).toBe(true);
		expect(second.diskText()).toBe(note(original));
	});

	it("does not undo an intervening external edit and consumes the stale journal entry", async () => {
		const { app, file, process, diskText } = host("journal-conflict.md", note(original));
		expect(await writeBlock(app, { file, index: 1, original }, edited)).toEqual({ ok: true });
		await process(file, () => note(external));

		expect(await undoLast(app, file)).toBe(false);
		expect(diskText()).toBe(note(external));
		await process(file, () => note(edited));
		expect(await undoLast(app, file)).toBe(false);
		expect(diskText()).toBe(note(edited));
	});

	it("reports a disk write failure without advancing the target or journal", async () => {
		const { app, file, process, diskText } = host("disk-failure.md", note(original));
		process.mockRejectedValueOnce(new Error("disk unavailable"));
		const target = { file, index: 1, original };

		expect(await writeBlock(app, target, edited)).toEqual({ ok: false, reason: "failed", message: "disk unavailable" });

		expect(target.original).toBe(original);
		expect(diskText()).toBe(note(original));
		expect(await undoLast(app, file)).toBe(false);
	});

	it("clears journal entries on request", async () => {
		const { app, file } = host("clear-journal.md", note(original));
		expect(await writeBlock(app, { file, index: 1, original }, edited)).toEqual({ ok: true });
		clearWriteJournal();
		expect(await undoLast(app, file)).toBe(false);
	});
});
