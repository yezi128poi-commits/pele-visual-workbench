import { t } from "../i18n";
import { WardleyUnsupportedError } from "./errors";
import { fail, indentOf, type Layout, layouts, leadingEnd, lineOf, splitLines } from "./layout";
import { parseEvolution, parseEvolve, parseLink, parseNode, parseNote } from "./statements";
import { readName, splitComment } from "./tokens";
import type { WardleyDoc, WardleyNode } from "./types";

const readOnlyHead = /^(pipeline|annotations?|forces|accelerator|deaccelerator)\b/i;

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
		readOnlyBlocks: [],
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

	const pipelineParents = new Set<string>();
	const pipelineMembers = new Set<string>();
	const physicalLines = source.split("\n");
	for (let i = layout.headerEnd; i < layout.body.length; i += 1) {
		const raw = layout.body[i];
		const trimmed = raw.trim();
		if (!trimmed || trimmed.startsWith("%%")) continue;
		const split = splitComment(raw);
		const code = split.code.trim();
		const kind = readOnlyHead.exec(code)?.[1].toLowerCase();
		if (kind) {
			const line = lineOf(layout, i);
			let parent: string | undefined;
			if (kind === "pipeline") {
				const name = readName(code, kind.length);
				if (!name || code.slice(name.end).trim() !== "{") fail(layout, i, t("无法确定管线的只读范围。"));
				parent = name.value;
				pipelineParents.add(parent);
			}
			if (code.endsWith("{")) {
				const start = i;
				for (i += 1; i < layout.body.length; i += 1) {
					const inner = splitComment(layout.body[i]).code.trim();
					if (inner === "}") break;
					if (inner.endsWith("{")) fail(layout, i, t("无法确定管线的只读范围。"));
					if (parent && /^component\b/i.test(inner)) {
						const member = readName(inner, "component".length);
						if (!member) continue;
						pipelineMembers.add(member.value);
						pipelineMembers.add(parent + "_" + member.value);
					}
				}
				if (i === layout.body.length) fail(layout, start, t("无法确定管线的只读范围。"));
			}
			const endLine = lineOf(layout, i);
			doc.readOnlyBlocks.push({
				readOnly: true, kind, line, endLine, parent,
				raw: physicalLines.slice(line - 1, endLine).join("\n").replace(/\r$/, ""),
			});
			continue;
		}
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
	// Pele accepts both the member label and its qualified parent_member ID.
	// Keep these references outside the editable form, including forward references.
	const isMember = (name: string): boolean => !names.has(name) && pipelineMembers.has(name);
	const lockedNames = new Set<string>();
	doc.links = doc.links.filter(link => {
		if (isMember(link.from) || isMember(link.to)) {
			doc.readOnlyBlocks.push({ readOnly: true, kind: "link", line: link.line, endLine: link.line, raw: link.raw });
			if (names.has(link.from)) lockedNames.add(link.from);
			if (names.has(link.to)) lockedNames.add(link.to);
			return false;
		}
		if (!names.has(link.from)) fail(layout, link.bodyIndex, t("连线起点不存在： ") + link.from);
		if (!names.has(link.to)) fail(layout, link.bodyIndex, t("连线终点不存在： ") + link.to);
		return true;
	});
	doc.evolves = doc.evolves.filter(evolve => {
		if (isMember(evolve.component)) {
			doc.readOnlyBlocks.push({ readOnly: true, kind: "evolve", line: evolve.line, endLine: evolve.line, raw: evolve.raw });
			return false;
		}
		if (!names.has(evolve.component)) fail(layout, evolve.bodyIndex, t("evolve 引用的组件不存在： ") + evolve.component);
		return true;
	});
	doc.readOnlyBlocks.sort((a, b) => a.line - b.line);
	doc.nodes = doc.nodes.map(node => {
		if (pipelineParents.has(node.name)) return { ...node, readOnly: true };
		if (lockedNames.has(node.name)) return { ...node, nameLocked: true };
		return node;
	});
	layouts.set(doc, layout);
	return doc;
}
