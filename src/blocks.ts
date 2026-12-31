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

export interface BlockRange {
	/** 0-based line of the opening fence. */
	openLine: number;
	/** 0-based line of the closing fence. */
	closeLine: number;
	/** Quote prefix shared by every line (`""`, `"> "`, `"> > "` …). */
	prefix: string;
}

export interface BlockBounds extends BlockRange {
	/** Body with any quote prefix removed. */
	source: string;
}

const OPEN_RE = /^((?:[ \t]*>[ \t]?)*)[ \t]*(`{3,}|~{3,})[ \t]*(mermaid|mmd)\b[^`]*$/i;
const FENCE_RE = /^((?:[ \t]*>[ \t]?)*) {0,3}(`{3,}|~{3,})[ \t]*(.*)$/;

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

function closerFor(fence: string): RegExp {
	const ch = fence[0] === "`" ? "`" : "~";
	return new RegExp(`^(?:[ \\t]*>[ \\t]?)*[ \\t]*${ch === "`" ? "`" : "~"}{${fence.length},}[ \\t]*$`);
}

function commonMarkCloserFor(fence: string): RegExp {
	const ch = fence[0] === "`" ? "`" : "~";
	return new RegExp(`^(?:[ \\t]*>[ \\t]?)* {0,3}${ch}{${fence.length},}[ \\t]*$`);
}

function nonMermaidFence(line: string): { fence: string; prefix: string } | null {
	const match = FENCE_RE.exec(withoutCr(line));
	if (!match) return null;
	const [, prefix, fence, info] = match;
	// CommonMark forbids backticks in a backtick fence's info string. Such a
	// line is ordinary text and must not hide Mermaid fences later in the note.
	if (fence[0] === "`" && info.includes("`")) return null;
	if (/^(?:mermaid|mmd)\b/i.test(info.trim())) return null;
	return { fence, prefix };
}

/** Locate fences from a line cursor without copying the document or extracting bodies. */
export function* blockRanges(linesFrom: (firstLine: number) => Iterator<string>): Generator<BlockRange> {
	let lines = linesFrom(0);
	let lineNumber = 0;
	let outerFence: { fence: string; prefix: string } | null = null;
	for (let row = lines.next(); !row.done; row = lines.next()) {
		const openLine = lineNumber++;
		const line = withoutCr(row.value);
		if (outerFence) {
			if (outerFence.prefix && !quotePrefix(line).trim()) {
				outerFence = null;
			} else {
				if (commonMarkCloserFor(outerFence.fence).test(line)) outerFence = null;
				continue;
			}
		}
		const match = OPEN_RE.exec(line);
		if (!match) {
			outerFence = nonMermaidFence(line);
			continue;
		}
		const [, prefix, fence] = match;
		const closer = closerFor(fence);
		// Keep the original cursor in case this opener is unclosed. In that case
		// the following lines may still contain a valid block with a different fence.
		const body = linesFrom(lineNumber);
		let closeLine = lineNumber;
		for (let next = body.next(); !next.done; next = body.next(), closeLine += 1) {
			const line = withoutCr(next.value);
			if (closer.test(line)) {
				yield { openLine, closeLine, prefix };
				lines = body;
				lineNumber = closeLine + 1;
				break;
			}
			if (prefix && !quotePrefix(line).trim()) break;
		}
	}
}

function stripPrefix(line: string, prefix: string): string {
	if (!prefix) return line;
	if (line.startsWith(prefix)) return line.slice(prefix.length);
	return line.replace(/^(?:[ \t]*>[ \t]?)*/, "");
}

/** Every Mermaid block, in document order. */
export function allBlocks(lines: string[]): BlockBounds[] {
	return Array.from(
		blockRanges(function* (from) {
			for (let i = from; i < lines.length; i += 1) yield lines[i];
		}),
		(range) => {
			const body = lines.slice(range.openLine + 1, range.closeLine).map((line) => stripPrefix(withoutCr(line), range.prefix));
			return { ...range, source: body.join(NEWLINE) };
		},
	);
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
