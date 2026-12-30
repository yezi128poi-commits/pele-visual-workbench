import { t } from "../i18n";
import { checkCoord } from "./format";
import { attachedStart, fail, indentOf, type Layout, lineOf } from "./layout";
import { coordStyle, coordValue, readName, readPair, skipSpace, splitComment } from "./tokens";
import type {
	WardleyEvolve,
	WardleyFlow,
	WardleyKind,
	WardleyLink,
	WardleyNode,
	WardleyNote,
	WardleyStage,
	WardleyStrategy,
} from "./types";

export function parseNode(layout: Layout, bodyIndex: number, kind: WardleyKind): WardleyNode {
	const raw = layout.body[bodyIndex];
	const split = splitComment(raw);
	const indent = indentOf(split.code);
	let at = skipSpace(split.code, indent.length + kind.length);
	const name = readName(split.code, at);
	if (!name) fail(layout, bodyIndex, kind + t(" 行缺少名称"));
	at = skipSpace(split.code, name.end);
	const pair = readPair(split.code, at);
	if (!pair) fail(layout, bodyIndex, kind + t(" 坐标必须是 [visibility, evolution] 的十进制"));
	const tail = split.code.slice(pair.end);
	if (kind === "anchor" && tail.trim()) fail(layout, bodyIndex, t("anchor 行不支持 strategy / inertia / label 后缀"));
	const visibility = checkCoord(coordValue(split.code.slice(pair.firstSpan.start, pair.firstSpan.end)), "visibility");
	const evolution = checkCoord(coordValue(split.code.slice(pair.secondSpan.start, pair.secondSpan.end)), "evolution");
	const label = /label\s*\[\s*-?\d+\s*,\s*-?\d+\s*\]/i.exec(tail);
	const strategyMatch = /\(\s*(build|buy|outsource|market)\s*\)/i.exec(tail);
	const strategy = strategyMatch ? (strategyMatch[1].toLowerCase() as WardleyStrategy) : undefined;
	const inertia = /\binertia\b/i.test(tail);
	const gap = split.code.slice(name.end, pair.start);
	return {
		id: kind + "-" + bodyIndex,
		kind,
		name: name.value,
		visibility,
		evolution,
		visibilityStyle: coordStyle(split.code.slice(pair.firstSpan.start, pair.firstSpan.end)),
		evolutionStyle: coordStyle(split.code.slice(pair.secondSpan.start, pair.secondSpan.end)),
		strategy,
		inertia,
		line: lineOf(layout, bodyIndex),
		bodyIndex,
		indent,
		suffix: split.suffix,
		gap,
		nameToken: name.raw,
		visibilityToken: split.code.slice(pair.firstSpan.start, pair.firstSpan.end),
		evolutionToken: split.code.slice(pair.secondSpan.start, pair.secondSpan.end),
		visibilitySpan: pair.firstSpan,
		evolutionSpan: pair.secondSpan,
		tail,
		labelRaw: label ? label[0] : "",
		raw,
		attachedStart: attachedStart(layout, bodyIndex),
	};
}

const PORT = /^\+<>|^\+>|^\+</;

const ARROW = /^(?:-->|-\.->|\+'[^']*'<>|\+'[^']*'<|\+'[^']*'>|\+'[^']*'|->|>)/;

function arrowFlow(arrow: string): WardleyFlow {
	if (arrow.includes("<")) return arrow.includes(">") && arrow.indexOf("<") < arrow.indexOf(">") ? "both" : "backward";
	if (arrow.startsWith("+")) return "forward";
	if (arrow.includes("<>")) return "both";
	return "none";
}

function arrowLabel(arrow: string): string | undefined {
	const start = arrow.indexOf("'");
	const end = arrow.lastIndexOf("'");
	return start >= 0 && end > start ? arrow.slice(start + 1, end) : undefined;
}

export function parseLink(layout: Layout, bodyIndex: number): WardleyLink {
	const raw = layout.body[bodyIndex];
	const split = splitComment(raw);
	const indent = indentOf(split.code);
	let at = skipSpace(split.code, indent.length);
	const from = readName(split.code, at);
	if (!from) fail(layout, bodyIndex, t("连线缺少起点"));
	at = skipSpace(split.code, from.end);
	const fromPort = PORT.exec(split.code.slice(at))?.[0];
	if (fromPort) at = skipSpace(split.code, at + fromPort.length);
	const arrow = ARROW.exec(split.code.slice(at))?.[0];
	if (arrow) at = skipSpace(split.code, at + arrow.length);
	const to = readName(split.code, at);
	if (!to) fail(layout, bodyIndex, t("连线缺少终点"));
	at = skipSpace(split.code, to.end);
	const toPort = PORT.exec(split.code.slice(at))?.[0];
	if (toPort) at = skipSpace(split.code, at + toPort.length);
	let label: string | undefined;
	if (split.code[at] === ";") {
		label = split.code.slice(at + 1).trim();
		at = split.code.length;
	}
	if (split.code.slice(at).trim()) fail(layout, bodyIndex, t("连线末尾有无法识别的文本"));
	const flowCount = Number(Boolean(fromPort)) + Number(Boolean(toPort)) + Number(Boolean(arrow && arrow.startsWith("+")));
	if (flowCount > 1) fail(layout, bodyIndex, t("同一连线出现多个流向载体，暂不能安全往返"));
	const arrowText = arrowLabel(arrow ?? "");
	if (arrowText !== undefined && label !== undefined) fail(layout, bodyIndex, t("同一连线同时使用了箭头标签和行尾标签"));
	const flow = fromPort ? (fromPort === "+<>" ? "both" : fromPort === "+<" ? "backward" : "forward")
		: toPort ? (toPort === "+<>" ? "both" : toPort === "+<" ? "backward" : "forward")
			: arrowFlow(arrow ?? "");
	return {
		id: "link-" + bodyIndex,
		from: from.value,
		to: to.value,
		dashed: Boolean(arrow && arrow.includes("-.->")),
		flow,
		label: arrowText ?? label,
		labelStyle: arrowText !== undefined ? "arrow" : label !== undefined ? "tail" : "none",
		line: lineOf(layout, bodyIndex),
		bodyIndex,
		indent,
		suffix: split.suffix,
		fromToken: from.raw,
		toToken: to.raw,
		fromSpan: { start: from.start, end: from.end },
		toSpan: { start: to.start, end: to.end },
		raw,
		attachedStart: attachedStart(layout, bodyIndex),
	};
}

export function parseEvolve(layout: Layout, bodyIndex: number): WardleyEvolve {
	const raw = layout.body[bodyIndex];
	const split = splitComment(raw);
	const indent = indentOf(split.code);
	const at = skipSpace(split.code, indent.length + "evolve".length);
	const match = /([0-9]+\.[0-9]+)\s*$/.exec(split.code);
	if (!match) fail(layout, bodyIndex, t("evolve 的目标必须是十进制"));
	const numberAt = match.index;
	const component = readName(split.code, at, numberAt);
	if (!component) fail(layout, bodyIndex, t("evolve 缺少组件名"));
	if (split.code.slice(component.end, numberAt).trim()) fail(layout, bodyIndex, t("evolve 末尾有无法识别的文本"));
	const target = coordValue(match[1]);
	if (target < 0 || target > 100) fail(layout, bodyIndex, t("evolve 目标必须在 0–100"));
	return {
		id: "evolve-" + bodyIndex,
		component: component.value,
		target,
		targetStyle: coordStyle(match[1]),
		line: lineOf(layout, bodyIndex),
		bodyIndex,
		indent,
		suffix: split.suffix,
		componentToken: component.raw,
		componentSpan: { start: component.start, end: component.end },
		targetToken: match[1],
		targetSpan: { start: numberAt, end: numberAt + match[1].length },
		raw,
		attachedStart: attachedStart(layout, bodyIndex),
	};
}

export function parseNote(layout: Layout, bodyIndex: number): WardleyNote {
	const raw = layout.body[bodyIndex];
	const split = splitComment(raw);
	const indent = indentOf(split.code);
	let at = skipSpace(split.code, indent.length + "note".length);
	const text = readName(split.code, at);
	if (!text || !text.quoted) fail(layout, bodyIndex, t("note 的文本必须是带引号的字符串"));
	at = skipSpace(split.code, text.end);
	const pair = readPair(split.code, at);
	if (!pair) fail(layout, bodyIndex, t("note 坐标必须是 [visibility, evolution] 的十进制"));
	const rest = split.code.slice(pair.end).trim();
	if (rest) fail(layout, bodyIndex, t("note 末尾有无法识别的文本"));
	const visibility = checkCoord(coordValue(split.code.slice(pair.firstSpan.start, pair.firstSpan.end)), "note visibility");
	const evolution = checkCoord(coordValue(split.code.slice(pair.secondSpan.start, pair.secondSpan.end)), "note evolution");
	return {
		id: "note-" + bodyIndex,
		text: text.value,
		visibility,
		evolution,
		visibilityStyle: coordStyle(split.code.slice(pair.firstSpan.start, pair.firstSpan.end)),
		evolutionStyle: coordStyle(split.code.slice(pair.secondSpan.start, pair.secondSpan.end)),
		line: lineOf(layout, bodyIndex),
		bodyIndex,
		indent,
		suffix: split.suffix,
		textToken: text.raw,
		textSpan: { start: text.start, end: text.end },
		visibilityToken: split.code.slice(pair.firstSpan.start, pair.firstSpan.end),
		evolutionToken: split.code.slice(pair.secondSpan.start, pair.secondSpan.end),
		visibilitySpan: pair.firstSpan,
		evolutionSpan: pair.secondSpan,
		raw,
		attachedStart: attachedStart(layout, bodyIndex),
	};
}

function splitArrows(text: string): string[] {
	const parts: string[] = [];
	let start = 0;
	let quote = "";
	for (let i = 0; i < text.length; i += 1) {
		const ch = text[i];
		if (quote) {
			if (ch === "\\") i += 1;
			else if (ch === quote) quote = "";
			continue;
		}
		if (ch === '"' || ch === "'") {
			quote = ch;
			continue;
		}
		if (ch === "-" && text[i + 1] === ">") {
			parts.push(text.slice(start, i));
			start = i + 2;
			i += 1;
		}
	}
	parts.push(text.slice(start));
	return parts;
}

function parseStageText(text: string, layout: Layout, bodyIndex: number): WardleyStage {
	const trimmed = text.trim();
	let at = 0;
	const name = readName(trimmed, at);
	if (!name) fail(layout, bodyIndex, t("evolution 阶段缺少名称"));
	at = skipSpace(trimmed, name.end);
	let boundary: number | undefined;
	if (trimmed[at] === "@") {
		const match = /^@\s*([0-9]+\.[0-9]+)/.exec(trimmed.slice(at));
		if (!match) fail(layout, bodyIndex, t("阶段边界必须是十进制"));
		boundary = Number(match[1]);
		at = skipSpace(trimmed, at + match[0].length);
	}
	let secondName: string | undefined;
	if (trimmed[at] === "/") {
		const second = readName(trimmed, at + 1);
		if (!second) fail(layout, bodyIndex, t("阶段第二名称缺少文字"));
		secondName = second.value;
		at = skipSpace(trimmed, second.end);
	}
	if (trimmed.slice(at).trim()) fail(layout, bodyIndex, t("evolution 阶段末尾有无法识别的文本"));
	return { name: name.value, secondName, boundary };
}

export function parseEvolution(layout: Layout, bodyIndex: number): WardleyStage[] {
	const split = splitComment(layout.body[bodyIndex]);
	const indent = indentOf(split.code);
	const at = skipSpace(split.code, indent.length + "evolution".length);
	const parts = splitArrows(split.code.slice(at));
	const stages = parts.map((part) => parseStageText(part, layout, bodyIndex));
	const withBoundary = stages.filter((stage) => stage.boundary !== undefined).length;
	if (withBoundary > 0 && withBoundary !== stages.length) {
		fail(layout, bodyIndex, t("阶段边界必须全部提供或全部省略"));
	}
	if (withBoundary === stages.length) {
		let previous = 0;
		for (const stage of stages) {
			const boundary = stage.boundary!;
			if (boundary <= previous || boundary > 1) fail(layout, bodyIndex, t("阶段边界必须严格递增且不超过 1.0"));
			previous = boundary;
		}
		if (Math.abs(previous - 1) > 1e-9) fail(layout, bodyIndex, t("阶段边界最后一项必须是 1.0"));
	}
	return stages;
}
