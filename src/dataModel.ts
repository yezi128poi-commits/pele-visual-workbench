/**
 * 数据型图表识别与 Pie 模型入口。
 *
 * 饼图由表格编辑记录，按 Pele 合并后的扇区标签关联原生 SVG。
 */


export type DataKind = "pie" | "gantt" | "timeline" | "kanban" | "quadrantchart" | "xychart" | "journey" | "wardley" | "treeview" | "ishikawa" | "treemap";

/**
 * Mermaid 块可以以 frontmatter（`--- ... ---`）开头，Pele 会读取其中的 config / themeCSS。
 * 找到图表关键字所在行：先跳过空行与 `%%` 注释，再把一段完整 frontmatter 当作头部。
 * 没有闭合 `---` 时不当作 frontmatter，避免把损坏的源码整段吞掉。
 */
export function leadingEnd(lines: readonly string[]): number {
	let i = 0;
	const skipBlankAndComments = (): void => {
		while (i < lines.length && (lines[i].trim() === "" || lines[i].trim().startsWith("%%"))) i += 1;
	};
	skipBlankAndComments();
	if (i < lines.length && lines[i].trim() === "---") {
		let close = i + 1;
		while (close < lines.length && lines[close].trim() !== "---") close += 1;
		if (close < lines.length) {
			i = close + 1;
			skipBlankAndComments();
		}
	}
	return i;
}

/** 这个块是否有 frontmatter 头部；表单只改正文，头部原样保留。 */
export function hasFrontmatter(source: string): boolean {
	const lines = source.split(/\r?\n/);
	const end = leadingEnd(lines);
	return lines.slice(0, end).some((line) => line.trim() === "---");
}

export function detectKind(source: string): DataKind | null {
	const lines = source.split(/\r?\n/);
	const first = lines[leadingEnd(lines)]?.trim() ?? "";
	if (/^pie\b/i.test(first)) return "pie";
	if (/^gantt\b/i.test(first)) return "gantt";
	if (/^timeline\b/i.test(first)) return "timeline";
	if (/^kanban\b/i.test(first)) return "kanban";
	if (/^quadrantchart\b/i.test(first)) return "quadrantchart";
	if (/^xychart(?:-beta)?\b/i.test(first)) return "xychart";
	if (/^journey\b/i.test(first)) return "journey";
	if (/^wardley(?:-beta)?\b/i.test(first)) return "wardley";
	if (/^treeview(?:-beta)?$/i.test(first)) return "treeview";
	if (/^ishikawa(?:-beta)?$/i.test(first)) return "ishikawa";
	if (/^treemap(?:-beta)?$/.test(first)) return "treemap";
	return null;
}

/* ------------------------------- pie ------------------------------- */

export { parsePie, serializePie, pieRenderInfo, pieSliceIndexForRow, parsePieValue } from "./pieModel";
export type { PieDoc, PieRow, PieRenderInfo, PieSliceInfo } from "./pieModel";


