/**
 * Locating Mermaid fences inside a Markdown note.
 *
 * Supports ``` and ~~~ fences of any length (the closer must use the same
 * character and be at least as long), and blocks inside block quotes /
 * callouts (`> ` prefixes). Blocks are addressed by ordinal so that edits
 * elsewhere in the note do not invalidate the target.
 */

import { NEWLINE } from "./text";

export { NEWLINE } from "./text";

export interface BlockBounds {
	/** 0-based line of the opening fence. */
	openLine: number;
	/** 0-based line of the closing fence. */
	closeLine: number;
	/** Body with any quote prefix removed. */
	source: string;
	/** Quote prefix shared by every line (`""`, `"> "`, `"> > "` …). */
	prefix: string;
}

const OPEN_RE = /^((?:[ \t]*>[ \t]?)*)[ \t]*(`{3,}|~{3,})[ \t]*(mermaid|mmd)\b[^`]*$/i;

function withoutCr(line: string): string {
	return line.endsWith("\r") ? line.slice(0, -1) : line;
}

function quotePrefix(line: string): string {
	return /^((?:[ \t]*>[ \t]?)*)/.exec(line)?.[1] ?? "";
}

/** Is this line the opening fence of a Mermaid block? */
export function isMermaidOpen(line: string): boolean {
	return OPEN_RE.test(withoutCr(line));
}

function closerFor(open: string): RegExp {
	const m = OPEN_RE.exec(withoutCr(open))!;
	const fence = m[2];
	const ch = fence[0] === "`" ? "`" : "~";
	return new RegExp(`^(?:[ \\t]*>[ \\t]?)*[ \\t]*${ch === "`" ? "`" : "~"}{${fence.length},}[ \\t]*$`);
}

function boundsFrom(lines: string[], open: number): BlockBounds | null {
	const close = closerFor(lines[open]);
	const prefix = OPEN_RE.exec(withoutCr(lines[open]))![1];
	for (let i = open + 1; i < lines.length; i += 1) {
		const line = withoutCr(lines[i]);
		if (close.test(line)) {
			const body = lines.slice(open + 1, i).map((l) => stripPrefix(withoutCr(l), prefix));
			return { openLine: open, closeLine: i, source: body.join(NEWLINE), prefix };
		}
		// A block quote that ends before the closer means the fence was never closed.
		if (prefix && !quotePrefix(line).trim()) return null;
	}
	return null;
}

function stripPrefix(line: string, prefix: string): string {
	if (!prefix) return line;
	if (line.startsWith(prefix)) return line.slice(prefix.length);
	return line.replace(/^(?:[ \t]*>[ \t]?)*/, "");
}

/** Every Mermaid block, in document order. */
export function allBlocks(lines: string[]): BlockBounds[] {
	const blocks: BlockBounds[] = [];
	for (let i = 0; i < lines.length; i += 1) {
		if (!isMermaidOpen(lines[i])) continue;
		const block = boundsFrom(lines, i);
		if (!block) continue;
		blocks.push(block);
		i = block.closeLine;
	}
	return blocks;
}

/** The block whose fence range contains `line` (0-based). */
export function findBlockAt(lines: string[], line: number): BlockBounds | null {
	return allBlocks(lines).find((b) => line >= b.openLine && line <= b.closeLine) ?? null;
}

/** Ordinal of the block that opens on `openLine`, or -1. */
export function fenceIndexAt(lines: string[], openLine: number): number {
	return allBlocks(lines).findIndex((b) => b.openLine === openLine);
}

export function blockByIndex(lines: string[], index: number): BlockBounds | null {
	return allBlocks(lines)[index] ?? null;
}

/** Body lines ready to sit between the fences (prefix re-applied, no trailing blank lines). */
export function bodyLines(source: string, prefix: string): string[] {
	const body = source.replace(/\s+$/, "");
	return body.split(NEWLINE).map((line) => (prefix ? (line ? prefix + line : prefix.replace(/\s+$/, "")) : line));
}

/**
 * Replace the body of block `index` in `text`. Returns null when the block is
 * gone or the expected original body no longer matches (the note changed).
 */
export function replaceBlock(text: string, index: number, expected: string | null, source: string): string | null {
	const newline = text.includes("\r\n") ? "\r\n" : NEWLINE;
	const lines = text.split(/\r?\n/);
	const block = blockByIndex(lines, index);
	if (!block) return null;
	if (expected !== null && normalize(block.source) !== normalize(expected)) return null;
	const next = [...lines.slice(0, block.openLine + 1), ...bodyLines(source, block.prefix), ...lines.slice(block.closeLine)];
	const out = next.join(newline);
	// Never change how many Mermaid blocks the note has.
	return allBlocks(out.split(NEWLINE)).length === allBlocks(lines).length ? out : null;
}

function normalize(source: string): string {
	return source.replace(/\r/g, "").replace(/\s+$/, "");
}
