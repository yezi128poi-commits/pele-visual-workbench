/**
 * The one place that writes a Mermaid block back into a note.
 *
 * - Open in an editor → a single `replaceRange` over the block body, so one
 *   Ctrl+Z in the note reverts the whole structural edit.
 * - Not open (reading view, closed tab) → `vault.process`, atomic on disk.
 *
 * Both paths re-locate the block by ordinal, refuse to write when its body no
 * longer matches what the editor was opened with (the note changed meanwhile),
 * and never change the number of Mermaid blocks in the note.
 *
 * 失败时返回 `SaveOutcome` 而不在这里发 Notice：编辑器需要区分“目标块被改
 * 过”和“写盘异常”，并在窗口里保留用户的修改。
 */

import { MarkdownView, Notice, type App, type Editor, type TFile } from "obsidian";
import { NEWLINE, allBlocks, blockByIndex, bodyLines, replaceBlock } from "./blocks";
import type { SaveOutcome } from "./editSession";
import { t } from "./i18n";

export interface BlockTarget {
	file: TFile;
	/** Prefer the editor that initiated this edit when the same note is split. */
	editor?: Editor;
	/** Ordinal among the note's Mermaid blocks. */
	index: number;
	/** Block body when the editor opened; used to detect concurrent changes. */
	original: string;
}

interface JournalEntry {
	path: string;
	index: number;
	before: string;
	after: string;
}

const journal: JournalEntry[] = [];

export function editorFor(app: App, file: TFile): Editor | null {
	let found: Editor | null = null;
	app.workspace.iterateAllLeaves((leaf) => {
		if (found) return;
		const view = leaf.view;
		if (view instanceof MarkdownView && view.file?.path === file.path && view.getMode() === "source") found = view.editor;
	});
	return found;
}

function liveTargetEditor(app: App, target: BlockTarget): Editor | null {
	if (!target.editor) return null;
	let live = false;
	app.workspace.iterateAllLeaves((leaf) => {
		if (live) return;
		const view = leaf.view;
		live = view instanceof MarkdownView && view.editor === target.editor && view.file?.path === target.file.path && view.getMode() === "source";
	});
	return live ? target.editor : null;
}

/** Read the current body of the target block (editor buffer first, then disk). */
export async function readBlock(app: App, file: TFile, index: number, initiatingEditor?: Editor): Promise<string | null> {
	const editor = liveTargetEditor(app, { file, index, original: "", editor: initiatingEditor }) ?? editorFor(app, file);
	const text = editor ? editor.getValue() : await app.vault.read(file);
	return blockByIndex(text.split(NEWLINE), index)?.source ?? null;
}

/** Write `source` into the target block. Never throws; inspect the outcome. */
export async function writeBlock(app: App, target: BlockTarget, source: string): Promise<SaveOutcome> {
	const editor = liveTargetEditor(app, target) ?? editorFor(app, target.file);
	let result: SaveOutcome;
	try {
		result = editor ? writeInEditor(editor, target, source) : await writeOnDisk(app, target, source);
	} catch (error) {
		return { ok: false, reason: "failed", message: error instanceof Error ? error.message : String(error) };
	}
	if (!result.ok) return result;
	journal.push({ path: target.file.path, index: target.index, before: target.original, after: source.replace(/\s+$/, "") });
	if (journal.length > 30) journal.shift();
	// The block now holds the new text: later saves from the same window compare against it.
	target.original = source;
	return result;
}

/** Drop pending in-memory undo entries when the plugin unloads. */
export function clearWriteJournal(): void {
	journal.length = 0;
}

function writeInEditor(editor: Editor, target: BlockTarget, source: string): SaveOutcome {
	const text = editor.getValue();
	if (replaceBlock(text, target.index, target.original, source) === null) return { ok: false, reason: "conflict" };
	const lines = text.split(NEWLINE);
	const block = blockByIndex(lines, target.index)!;
	const before = allBlocks(lines).length;
	editor.replaceRange(
		bodyLines(source, block.prefix).join(NEWLINE) + NEWLINE,
		{ line: block.openLine + 1, ch: 0 },
		{ line: block.closeLine, ch: 0 },
	);
	if (allBlocks(editor.getValue().split(NEWLINE)).length !== before) {
		editor.undo();
		return { ok: false, reason: "conflict" };
	}
	return { ok: true };
}

async function writeOnDisk(app: App, target: BlockTarget, source: string): Promise<SaveOutcome> {
	let ok = false;
	await app.vault.process(target.file, (content) => {
		const next = replaceBlock(content, target.index, target.original, source);
		ok = next !== null;
		return next ?? content;
	});
	return ok ? { ok: true } : { ok: false, reason: "conflict" };
}

/** Revert the most recent structural edit in `file`, if its block still holds that edit. */
export async function undoLast(app: App, file: TFile): Promise<boolean> {
	for (let i = journal.length - 1; i >= 0; i--) {
		const entry = journal[i];
		if (entry.path !== file.path) continue;
		journal.splice(i, 1);
		const ok = await writeBlockRaw(app, { file, index: entry.index, original: entry.after }, entry.before);
		new Notice(ok ? t("已恢复上一次结构编辑。") : t("代码块之后又被改过，无法自动撤销。"));
		return ok;
	}
	new Notice(t("没有可撤销的结构编辑"));
	return false;
}

async function writeBlockRaw(app: App, target: BlockTarget, source: string): Promise<boolean> {
	const editor = editorFor(app, target.file);
	try {
		const result = editor ? writeInEditor(editor, target, source) : await writeOnDisk(app, target, source);
		return result.ok;
	} catch {
		return false;
	}
}
