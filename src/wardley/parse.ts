import { t } from "../i18n";
import { WardleyUnsupportedError } from "./errors";
import { fail, indentOf, type Layout, layouts, leadingEnd, lineOf, splitLines } from "./layout";
import { parseEvolution, parseEvolve, parseLink, parseNode, parseNote } from "./statements";
import { splitComment } from "./tokens";
import type { WardleyDoc, WardleyNode } from "./types";

const unsupportedHead = /^(?:pipeline|annotations?|accelerator|deaccelerator)\b/i;

export function parseWardley(source: string): WardleyDoc {
	const { eol, lines, finalNewline } = splitLines(source);
	const start = leadingEnd(lines);
	const keywordRaw = lines[start] ?? "";
	if (!/^\s*wardley-beta\b/i.test(keywordRaw)) {
		throw new WardleyUnsupportedError(t("首行不是 wardley-beta，请直接编辑源码。"), start + 1, keywordRaw.trim());
	}
	const layout: Layout = {
		eol,
		finalNewline,
		leading: lines.slice(0, start),
		keywordRaw,
		body: lines.slice(start + 1),
		header: [],
		headerEnd: 0,
	};
	const doc: WardleyDoc = {
		source,
		eol,
		finalNewline,
		leading: layout.leading,
		keywordRaw,
		title: "",
		accTitle: "",
		accDescr: "",
		sizeRaw: "",
		stages: [],
		nodes: [],
		links: [],
		evolves: [],
		notes: [],
	};

	let index = 0;
	const seenHeader = new Set<string>();
	while (index < layout.body.length) {
		const raw = layout.body[index];
		const trimmed = raw.trim();
		if (!trimmed || trimmed.startsWith("%%")) {
			index += 1;
			continue;
		}
		const split = splitComment(raw);
		const code = split.code.trim();
		let handled = true;
		if (/^title\b/i.test(code)) {
			if (seenHeader.has("title")) fail(layout, index, t("重复的 title"));
			seenHeader.add("title");
			const match = /^title\b\s*(.*?)\s*$/i.exec(code);
			doc.title = (match?.[1] ?? "").trim();
			layout.header.push({ kind: "title", bodyIndex: index, line: lineOf(layout, index), raw, indent: indentOf(raw), suffix: split.suffix });
		} else if (/^accTitle\s*:/i.test(code)) {
			if (seenHeader.has("accTitle")) fail(layout, index, t("重复的 accTitle"));
			seenHeader.add("accTitle");
			const match = /^accTitle\s*:\s*(.*?)\s*$/i.exec(code);
			doc.accTitle = (match?.[1] ?? "").trim();
			layout.header.push({ kind: "accTitle", bodyIndex: index, line: lineOf(layout, index), raw, indent: indentOf(raw), suffix: split.suffix });
		} else if (/^accDescr\s*:/i.test(code)) {
			if (seenHeader.has("accDescr")) fail(layout, index, t("重复的 accDescr"));
			seenHeader.add("accDescr");
			const match = /^accDescr\s*:\s*(.*?)\s*$/i.exec(code);
			doc.accDescr = match?.[1] ?? "";
			layout.header.push({ kind: "accDescrLine", bodyIndex: index, line: lineOf(layout, index), raw, indent: indentOf(raw), suffix: split.suffix });
		} else if (/^accDescr\s*\{\s*$/i.test(code)) {
			if (seenHeader.has("accDescr")) fail(layout, index, t("重复的 accDescr"));
			seenHeader.add("accDescr");
			const bodyLines: string[] = [];
			let close = index + 1;
			while (close < layout.body.length && !/^\s*\}\s*$/.test(layout.body[close])) {
				if (layout.body[close].includes("}")) fail(layout, close, t("accDescr 块里出现了无法安全解析的右花括号"));
				bodyLines.push(layout.body[close]);
				close += 1;
			}
			if (close >= layout.body.length) fail(layout, index, t("accDescr 块没有闭合的右花括号"));
			doc.accDescr = bodyLines.map((line) => line.replace(/^\s+/, "")).join("\n");
			layout.header.push({ kind: "accDescrBlock", bodyIndex: index, line: lineOf(layout, index), raw, indent: indentOf(raw), suffix: "", endIndex: close });
			index = close + 1;
			continue;
		} else if (/^size\b/i.test(code)) {
			if (seenHeader.has("size")) fail(layout, index, t("重复的 size"));
			seenHeader.add("size");
			if (!/^size\s*\[\s*\d+\s*,\s*\d+\s*\]\s*$/i.test(code)) fail(layout, index, t("size 必须是 [宽, 高] 的整数"));
			doc.sizeRaw = raw;
			layout.header.push({ kind: "size", bodyIndex: index, line: lineOf(layout, index), raw, indent: indentOf(raw), suffix: split.suffix });
		} else if (/^evolution\b/i.test(code)) {
			if (seenHeader.has("evolution")) fail(layout, index, t("重复的 evolution"));
			seenHeader.add("evolution");
			doc.stages = parseEvolution(layout, index);
			layout.header.push({ kind: "evolution", bodyIndex: index, line: lineOf(layout, index), raw, indent: indentOf(raw), suffix: split.suffix });
		} else {
			handled = false;
		}
		if (handled) {
			index += 1;
			continue;
		}
		break;
	}
	layout.headerEnd = index;

	for (let i = layout.headerEnd; i < layout.body.length; i += 1) {
		const raw = layout.body[i];
		const trimmed = raw.trim();
		if (!trimmed || trimmed.startsWith("%%")) continue;
		const split = splitComment(raw);
		const code = split.code.trim();
		if (unsupportedHead.test(code)) fail(layout, i, t("包含首版未支持的高级语法"));
		if (/^anchor\b/i.test(code)) {
			doc.nodes.push(parseNode(layout, i, "anchor"));
		} else if (/^component\b/i.test(code)) {
			doc.nodes.push(parseNode(layout, i, "component"));
		} else if (/^evolve\b/i.test(code)) {
			doc.evolves.push(parseEvolve(layout, i));
		} else if (/^note\b/i.test(code)) {
			doc.notes.push(parseNote(layout, i));
		} else if (/^(title|accTitle|accDescr|size|evolution)\b/i.test(code)) {
			fail(layout, i, t("头部指令必须位于第一条节点/连线之前"));
		} else {
			doc.links.push(parseLink(layout, i));
		}
	}

	const names = new Map<string, WardleyNode>();
	for (const node of doc.nodes) {
		if (names.has(node.name)) fail(layout, node.bodyIndex, t("节点名与前面的节点重名： ") + node.name);
		names.set(node.name, node);
	}
	for (const link of doc.links) {
		if (!names.has(link.from)) fail(layout, link.bodyIndex, t("连线起点不存在： ") + link.from);
		if (!names.has(link.to)) fail(layout, link.bodyIndex, t("连线终点不存在： ") + link.to);
	}
	for (const evolve of doc.evolves) {
		if (!names.has(evolve.component)) fail(layout, evolve.bodyIndex, t("evolve 引用的组件不存在： ") + evolve.component);
	}
	layouts.set(doc, layout);
	return doc;
}
