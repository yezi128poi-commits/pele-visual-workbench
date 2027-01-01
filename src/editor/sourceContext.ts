import { leadingEnd } from "../dataModel";
import { t } from "../i18n";

type BlockKind = "data" | "class" | "entity" | "state" | "requirement" | "element" | "boundary" | "subgraph";
interface Block {
	kind: BlockKind;
	name: string;
	label?: string;
	line: number;
}

export interface SourceRow {
	text: string;
	block?: Block;
	closed?: Block;
}

// Keep quoted labels intact. Braces in attributes and ER cardinalities never open a block.
function statement(raw: string): string {
	return raw.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|%%.*$/g, part => part.startsWith("%%") ? "" : part).trim();
}

function blockHeader(kind: string, text: string, line: number): Block | undefined {
	const block = (type: BlockKind, name?: string, label?: string) => name ? { kind: type, name, label, line } : undefined;
	if (kind === "flowchart" || kind === "swimlane-beta") {
		const match = /^subgraph\s+(?:"([^"]+)"|([^\s[]+))/i.exec(text);
		return block("subgraph", match?.[1] ?? match?.[2], /\[\s*"?([^"\]]+)/.exec(text)?.[1]?.trim());
	}
	if (!text.endsWith("{")) return;
	switch (kind) {
		case "eventmodeling": return block("data", /^data\s+(\w+)\s*\{$/i.exec(text)?.[1]);
		case "erDiagram": return block("entity", /^([^\s{[]+)(?:\[.*\])?\s*\{$/.exec(text)?.[1]);
		case "classDiagram": return block("class", /^class\s+([^\s[{~]+)(?:\[.*\]|~.*~)?\s*\{$/i.exec(text)?.[1]);
		case "stateDiagram-v2": {
			const match = /^state\s+(?:"([^"]+)"\s+as\s+)?([^\s{]+)\s*\{$/i.exec(text);
			return block("state", match?.[2], match?.[1]);
		}
		case "requirementDiagram": {
			const match = /^(\w*requirement|designConstraint|element)\s+([^\s{]+)\s*\{$/i.exec(text);
			return block(match?.[1].toLowerCase() === "element" ? "element" : "requirement", match?.[2]);
		}
		case "C4Context": {
			const match = /^(?:\w+_)?Boundary\(\s*([^,\s)]+)(?:\s*,\s*"([^"]+)")?/i.exec(text);
			return block("boundary", match?.[1], match?.[2]);
		}
	}
}

/** Physical rows, including frontmatter and comments, keep their original offsets. */
export function sourceRows(kind: string, lines: readonly string[]): SourceRow[] {
	const header = leadingEnd(lines);
	const stack: Block[] = [];
	let closed: Block | undefined;
	return lines.map((raw, index) => {
		const text = index <= header ? "" : statement(raw);
		const parent = stack[stack.length - 1];
		if (!text) return { text, block: parent, closed };
		const open = blockHeader(kind, text, index + 1);
		closed = undefined;
		if (open) stack.push(open);
		else if (parent && (parent.kind === "subgraph" ? /^end$/i : /^};?$/).test(text)) closed = stack.pop();
		return { text, block: open ?? parent, closed };
	});
}

export function eventFrame(text: string) {
	const match = /^(?:timeframe|resetframe|tf|rf)\s+(\d+)\s+\w+\s+([^\s[]+)(?:\s*\[\[([^\]]+)\]\])?/i.exec(text);
	return match && { id: match[1], name: match[2], card: match[3] };
}

export function dataCards(source: string, cursorLine = Infinity) {
	const defined = new Set<string>();
	const references = new Set<string>();
	sourceRows("eventmodeling", source.split(/\r?\n/)).forEach(({ text, block }, index) => {
		if (block?.kind === "data") defined.add(block.name);
		else if (index < cursorLine) {
			const card = eventFrame(text)?.card;
			if (card) references.add(card);
		}
	});
	return { defined, next: Array.from(references).find(name => !defined.has(name)) };
}

interface HintGuide {
	kind: string;
	lineHints: readonly { text: string }[];
}

export function resolveContextGhostHint(guide: HintGuide, lines: readonly string[], cursorLineIndex: number,
	rows = sourceRows(guide.kind, lines)): string | null {
	if (lines[cursorLineIndex]?.trim() !== "" || (lines.length === 1 && !lines[0])) return null;
	const { block, closed } = rows[cursorLineIndex];
	switch (block?.kind) {
		case "data": return t("格式：<字段名>: <类型或值>（如 description: '说明' 或 price: number）");
		case "class": return t("格式：+<属性或方法>（如 +id: string 或 +save()）");
		case "entity": return t('格式：<类型> <字段名> [PK|FK] ["注释"]');
		case "state": return t("格式：<原状态> --> <新状态> : <触发条件>");
		case "requirement": return t("格式：id / text / risk / verifymethod，每行填写一个字段");
		case "element": return t("格式：type: <元素类型> 或 docRef: <文档引用>");
		case "boundary": return t('格式：Component(代号, "名称") 或 Rel(起点, 终点, "说明")');
		case "subgraph": return t('格式：节点代号["显示名称"] --> 下一节点，用 end 结束分组');
	}
	switch (closed?.kind) {
		case "data": return t("格式：data <数据卡名> { 字段: 值 }（对应上方 [[数据卡名]] 的详情）");
		case "class": return t("格式：class <类名> { 换行填写属性或方法 }");
		case "entity": return t("格式：<实体名> { 换行填写类型和字段名 }");
		case "requirement":
		case "element": return t("格式：<元素代号> - satisfies -> <需求代号>");
		case "boundary": return t('格式：Rel(起点, 终点, "说明")');
	}
	return guide.lineHints[0]?.text ?? null;
}
