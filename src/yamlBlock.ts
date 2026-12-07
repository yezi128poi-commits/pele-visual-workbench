/**
 * 块内 Mermaid frontmatter 的行级 YAML 工具。
 *
 * 只处理块状 YAML：内联 flow map/sequence 超出范围时由调用方原样保留。
 * 这些函数不解析 YAML，只按缩进定位直接子键，避免误伤更深层的同名键。
 */

export interface FrontmatterRange {
	start: number;
	end: number;
}

interface DiagramPrologue {
	header: number;
	frontmatter: FrontmatterRange | null;
}

export function blank(line: string): boolean {
	return line.trim() === "";
}

export function indentation(line: string): number {
	return line.match(/^\s*/)?.[0].length ?? 0;
}

export function whitespace(line: string): string {
	return line.match(/^\s*/)?.[0] ?? "";
}

export function frontmatterRange(lines: readonly string[], from = 0): FrontmatterRange | null {
	let start = -1;
	for (let i = from; i < lines.length; i += 1) {
		if (lines[i].trim() === "---") {
			start = i;
			break;
		}
	}
	if (start < 0) return null;
	const indent = indentation(lines[start].replace(/^\uFEFF/, ""));
	for (let i = start + 1; i < lines.length; i += 1) {
		if (lines[i].trim() === "---" && indentation(lines[i]) === indent) return { start, end: i };
	}
	return null;
}

/** Locate the diagram header after leading blanks, comments and one delimited YAML block. */
export function diagramPrologue(lines: readonly string[]): DiagramPrologue {
	const skipTrivia = (from: number): number => {
		let i = from;
		while (i < lines.length && (blank(lines[i]) || lines[i].trimStart().startsWith("%%"))) i += 1;
		return i;
	};
	const first = skipTrivia(0);
	const frontmatter = lines[first]?.trim() === "---" ? frontmatterRange(lines, first) : null;
	return { header: frontmatter ? skipTrivia(frontmatter.end + 1) : first, frontmatter };
}

/** 内容末尾（最后一个非空行之后），插入新键时保留尾部空行。 */
export function contentEnd(lines: readonly string[], from: number, to: number): number {
	let last = from;
	for (let i = from; i < Math.min(to, lines.length); i += 1) {
		if (!blank(lines[i])) last = i + 1;
	}
	return last;
}

/** 块结束位置：下一个缩进不大于父级的非空、非注释行。 */
export function blockEnd(lines: readonly string[], start: number, to: number, indent: number): number {
	for (let i = start + 1; i < Math.min(to, lines.length); i += 1) {
		const line = lines[i];
		if (blank(line) || line.trim().startsWith("#")) continue;
		if (indentation(line) <= indent) return i;
	}
	return to;
}

export function findTopKey(lines: readonly string[], from: number, to: number, key: string): number {
	const re = new RegExp("^" + key + "\\s*:\\s*(.*)$");
	for (let i = from; i < Math.min(to, lines.length); i += 1) {
		const line = lines[i];
		if (blank(line) || indentation(line) !== 0) continue;
		if (re.test(line.trim())) return i;
	}
	return -1;
}

export function directChildIndent(lines: readonly string[], from: number, to: number, parentIndent: number): number {
	for (let i = from; i < Math.min(to, lines.length); i += 1) {
		const line = lines[i];
		if (blank(line) || line.trim().startsWith("#")) continue;
		const indent = indentation(line);
		return indent > parentIndent ? indent : -1;
	}
	return -1;
}

/**
 * 只找父键的直接子键：先确定第一个子项的真实缩进，再只接受同一缩进的键。
 * 这样 config -> themeVariables、themeVariables -> pie1 都不会误命中更深层的同名键。
 */
export function findChildKey(lines: readonly string[], from: number, to: number, parentIndent: number, key: string): number {
	const childIndent = directChildIndent(lines, from, to, parentIndent);
	if (childIndent < 0) return -1;
	const re = new RegExp("^" + key + "\\s*:\\s*(.*)$");
	for (let i = from; i < Math.min(to, lines.length); i += 1) {
		const line = lines[i];
		if (blank(line) || line.trim().startsWith("#")) continue;
		const indent = indentation(line);
		if (indent < childIndent) return -1;
		if (indent !== childIndent) continue;
		if (re.test(line.trim())) return i;
	}
	return -1;
}

/** 空值、空 flow map 或仅行尾注释才允许改成块状；其他内联配置一律原样保留。 */
export function supportedRest(value: string): boolean {
	return value === "" || value === "{}" || value.startsWith("#");
}

export function restOf(line: string, key: string): string {
	return line.replace(new RegExp("^\\s*" + key + "\\s*:\\s*"), "").trim();
}

export function hasContent(lines: readonly string[], from: number, to: number): boolean {
	for (let i = from; i < Math.min(to, lines.length); i += 1) {
		if (!blank(lines[i])) return true;
	}
	return false;
}
