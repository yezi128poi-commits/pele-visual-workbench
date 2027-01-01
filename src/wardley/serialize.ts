import { t } from "../i18n";
import { formatBoundary, formatCoord, quoteName, quoteString, replaceSpans } from "./format";
import { layouts } from "./layout";
import { sameStage, validateWardleyDraft, wardleyDraft, wardleyDraftEqual } from "./ops";
import type {
	WardleyDoc,
	WardleyDraft,
	WardleyDraftEvolve,
	WardleyDraftLink,
	WardleyDraftNode,
	WardleyDraftNote,
	WardleyDraftStage,
	WardleyEvolve,
	WardleyLink,
	WardleyNode,
	WardleyNote,
} from "./types";

function nodeLine(node: WardleyDraftNode, original: WardleyNode | undefined, indent: string): string {
	if (!original) {
		const tail = (node.strategy ? " (" + node.strategy + ")" : "") + (node.inertia ? " (inertia)" : "");
		return indent + node.kind + " " + quoteName(node.name) + " [" + formatCoord(node.visibility, node.visibilityStyle) + ", " + formatCoord(node.evolution, node.evolutionStyle) + "]" + tail;
	}
	const nameToken = node.name === original.name ? original.nameToken : quoteName(node.name);
	const visToken = node.visibility === original.visibility && node.visibilityStyle === original.visibilityStyle
		? original.visibilityToken
		: formatCoord(node.visibility, node.visibilityStyle);
	const evoToken = node.evolution === original.evolution && node.evolutionStyle === original.evolutionStyle
		? original.evolutionToken
		: formatCoord(node.evolution, node.evolutionStyle);
	if (node.kind === "anchor") {
		return original.indent + "anchor " + nameToken + original.gap + "[" + visToken + ", " + evoToken + "]" + original.suffix;
	}
	const sameTail = node.strategy === original.strategy && node.inertia === original.inertia;
	const label = original.labelRaw ? " " + original.labelRaw : "";
	const tail = sameTail ? original.tail : label + (node.strategy ? " (" + node.strategy + ")" : "") + (node.inertia ? " (inertia)" : "");
	return original.indent + node.kind + " " + nameToken + original.gap + "[" + visToken + ", " + evoToken + "]" + tail + original.suffix;
}

function linkLine(link: WardleyDraftLink, original: WardleyLink | undefined, indent: string): string {
	const fromToken = original && link.from === original.from ? original.fromToken : quoteName(link.from);
	const toToken = original && link.to === original.to ? original.toToken : quoteName(link.to);
	let syntax = "";
	if (link.flow === "none") syntax = link.dashed ? "-.->" : "->";
	else {
		const port = link.flow === "both" ? "+<>" : link.flow === "backward" ? "+<" : "+>";
		syntax = port + (link.dashed ? " -.->" : "");
	}
	let label = "";
	if (link.label) {
		if (original?.labelStyle === "arrow" && !link.dashed && !link.label.includes("'")) {
			const arrow = "+'" + link.label + "'" + (link.flow === "both" ? "<>" : link.flow === "backward" ? "<" : ">");
			syntax = arrow;
		} else {
			label = "; " + link.label;
		}
	}
	return indent + fromToken + " " + syntax + " " + toToken + label;
}

function evolveLine(evolve: WardleyDraftEvolve, original: WardleyEvolve | undefined, indent: string): string {
	const component = original && evolve.component === original.component ? original.componentToken : quoteName(evolve.component);
	const target = original && evolve.target === original.target && evolve.targetStyle === original.targetStyle
		? original.targetToken
		: formatCoord(evolve.target, evolve.targetStyle);
	return indent + "evolve " + component + " " + target;
}

function noteLine(note: WardleyDraftNote, original: WardleyNote | undefined, indent: string): string {
	const text = original && note.text === original.text ? original.textToken : quoteString(note.text);
	const vis = original && note.visibility === original.visibility && note.visibilityStyle === original.visibilityStyle
		? original.visibilityToken
		: formatCoord(note.visibility, note.visibilityStyle);
	const evo = original && note.evolution === original.evolution && note.evolutionStyle === original.evolutionStyle
		? original.evolutionToken
		: formatCoord(note.evolution, note.evolutionStyle);
	return indent + "note " + text + " [" + vis + ", " + evo + "]";
}

function stageText(stage: WardleyDraftStage): string {
	let text = quoteName(stage.name);
	if (stage.boundary !== undefined) text += "@" + formatBoundary(stage.boundary);
	if (stage.secondName) text += " / " + quoteName(stage.secondName);
	return text;
}

function accDescrLines(indent: string, value: string): string[] {
	const out = [indent + "accDescr {"];
	for (const line of value.split(/\r?\n/)) out.push(indent + "  " + line.replace(/^\s+/, ""));
	out.push(indent + "}");
	return out;
}

export function serializeWardley(doc: WardleyDoc, draft: WardleyDraft): string {
	const layout = layouts.get(doc);
	if (!layout) return doc.source;
	const initial = wardleyDraft(doc);
	if (wardleyDraftEqual(draft, initial)) return doc.source;
	const draftNodes = new Map(draft.nodes.map((node) => [node.id, node]));
	for (const node of initial.nodes) {
		const next = draftNodes.get(node.id);
		if (node.readOnly && JSON.stringify(next) !== JSON.stringify(node)) throw new Error(t("管线父组件为只读。"));
		if (node.nameLocked && next?.name !== node.name) throw new Error(t("只读连线引用了此节点，无法改名或删除。"));
	}
	const issues = validateWardleyDraft(draft);
	if (issues.length > 0) throw new Error(issues[0].message);

	const originalNodes = new Map(doc.nodes.map((node) => [node.id, node]));
	const originalLinks = new Map(doc.links.map((link) => [link.id, link]));
	const originalEvolves = new Map(doc.evolves.map((evolve) => [evolve.id, evolve]));
	const originalNotes = new Map(doc.notes.map((note) => [note.id, note]));
	const rename = new Map<string, string>();
	for (const node of doc.nodes) {
		const next = draftNodes.get(node.id);
		if (next && next.name !== node.name) {
			if (next.name.trim() === "") throw new Error(t("节点名不能为空。"));
			rename.set(node.name, next.name);
		}
	}
	const finalNames = new Set(draft.nodes.map((node) => node.name));

	const replacements = new Map<number, string[]>();
	const deleted = new Set<number>();
	const insertBefore = new Map<number, string[]>();
	const append: string[] = [];
	const headerIndent = (layout.header[0]?.raw.match(/^\s*/)?.[0] ?? "");
	const nodeIndent = doc.nodes[0]?.indent ?? "    ";

	const headerAdd: string[] = [];
	if (doc.title !== draft.title) {
		const slot = layout.header.find((item) => item.kind === "title");
		if (slot) {
			if (draft.title) replacements.set(slot.bodyIndex, [slot.indent + "title " + draft.title + slot.suffix]);
			else deleted.add(slot.bodyIndex);
		} else if (draft.title) headerAdd.push(headerIndent + "title " + draft.title);
	}
	if (doc.accTitle !== draft.accTitle) {
		const slot = layout.header.find((item) => item.kind === "accTitle");
		if (slot) {
			if (draft.accTitle) replacements.set(slot.bodyIndex, [slot.indent + "accTitle: " + draft.accTitle + slot.suffix]);
			else deleted.add(slot.bodyIndex);
		} else if (draft.accTitle) headerAdd.push(headerIndent + "accTitle: " + draft.accTitle);
	}
	if (doc.accDescr !== draft.accDescr) {
		const slot = layout.header.find((item) => item.kind === "accDescrLine" || item.kind === "accDescrBlock");
		if (slot) {
			if (!draft.accDescr) {
				deleted.add(slot.bodyIndex);
				if (slot.endIndex !== undefined) for (let i = slot.bodyIndex + 1; i <= slot.endIndex; i += 1) deleted.add(i);
			} else if (draft.accDescr.includes("\n") || slot.kind === "accDescrBlock") {
				replacements.set(slot.bodyIndex, accDescrLines(slot.indent, draft.accDescr));
				if (slot.endIndex !== undefined) for (let i = slot.bodyIndex + 1; i <= slot.endIndex; i += 1) deleted.add(i);
			} else replacements.set(slot.bodyIndex, [slot.indent + "accDescr: " + draft.accDescr + slot.suffix]);
		} else if (draft.accDescr) {
			headerAdd.push(...(draft.accDescr.includes("\n") ? accDescrLines(headerIndent, draft.accDescr) : [headerIndent + "accDescr: " + draft.accDescr]));
		}
	}

	const stageSlot = layout.header.find((item) => item.kind === "evolution");
	if (doc.stages.length !== draft.stages.length || doc.stages.some((stage, index) => !sameStage(stage, draft.stages[index]))) {
		if (draft.stages.length === 0) {
			if (stageSlot) deleted.add(stageSlot.bodyIndex);
		} else {
			const line = (stageSlot?.indent ?? headerIndent) + "evolution " + draft.stages.map(stageText).join(" -> ") + (stageSlot?.suffix ?? "");
			if (stageSlot) replacements.set(stageSlot.bodyIndex, [line]);
			else headerAdd.push(line);
		}
	}
	if (headerAdd.length > 0) insertBefore.set(layout.headerEnd, headerAdd);

	for (const node of doc.nodes) {
		const next = draftNodes.get(node.id);
		if (!next) {
			for (let i = node.attachedStart; i <= node.bodyIndex; i += 1) deleted.add(i);
			continue;
		}
		if (
			node.name !== next.name || node.kind !== next.kind || node.visibility !== next.visibility
			|| node.evolution !== next.evolution || node.visibilityStyle !== next.visibilityStyle
			|| node.evolutionStyle !== next.evolutionStyle || node.strategy !== next.strategy || node.inertia !== next.inertia
		) {
			replacements.set(node.bodyIndex, [nodeLine(next, node, nodeIndent)]);
		}
	}
	for (const node of draft.nodes) if (!originalNodes.has(node.id)) append.push(nodeLine(node, undefined, nodeIndent));

	for (const link of doc.links) {
		const next = draft.links.find((item) => item.id === link.id);
		if (!next) {
			for (let i = link.attachedStart; i <= link.bodyIndex; i += 1) deleted.add(i);
			continue;
		}
		const from = next.from === link.from ? rename.get(link.from) ?? link.from : next.from;
		const to = next.to === link.to ? rename.get(link.to) ?? link.to : next.to;
		const changed = from !== link.from || to !== link.to || next.dashed !== link.dashed
			|| next.flow !== link.flow || next.label !== (link.label ?? "");
		if (!changed) continue;
		const onlyRename = from !== link.from || to !== link.to;
		const fieldsSame = next.dashed === link.dashed && next.flow === link.flow && next.label === (link.label ?? "");
		if (onlyRename && fieldsSame) {
			replacements.set(link.bodyIndex, [replaceSpans(link.raw, [
				{ span: link.fromSpan, text: quoteName(from) },
				{ span: link.toSpan, text: quoteName(to) },
			])]);
		} else {
			replacements.set(link.bodyIndex, [linkLine({ ...next, from, to }, link, link.indent) + link.suffix]);
		}
	}
	for (const link of draft.links) {
		if (!originalLinks.has(link.id)) append.push(linkLine(link, undefined, "    "));
	}

	for (const evolve of doc.evolves) {
		const next = draft.evolves.find((item) => item.id === evolve.id);
		if (!next) {
			for (let i = evolve.attachedStart; i <= evolve.bodyIndex; i += 1) deleted.add(i);
			continue;
		}
		const component = next.component === evolve.component ? rename.get(evolve.component) ?? evolve.component : next.component;
		const changed = component !== evolve.component || next.target !== evolve.target || next.targetStyle !== evolve.targetStyle;
		if (!changed) continue;
		if (component !== evolve.component && next.target === evolve.target && next.targetStyle === evolve.targetStyle) {
			replacements.set(evolve.bodyIndex, [replaceSpans(evolve.raw, [{ span: evolve.componentSpan, text: quoteName(component) }])]);
		} else {
			replacements.set(evolve.bodyIndex, [evolveLine({ ...next, component }, evolve, evolve.indent) + evolve.suffix]);
		}
	}
	for (const evolve of draft.evolves) {
		if (!originalEvolves.has(evolve.id)) append.push(evolveLine(evolve, undefined, "    "));
	}

	for (const note of doc.notes) {
		const next = draft.notes.find((item) => item.id === note.id);
		if (!next) {
			for (let i = note.attachedStart; i <= note.bodyIndex; i += 1) deleted.add(i);
			continue;
		}
		const changed = next.text !== note.text || next.visibility !== note.visibility
			|| next.evolution !== note.evolution || next.visibilityStyle !== note.visibilityStyle
			|| next.evolutionStyle !== note.evolutionStyle;
		if (changed) replacements.set(note.bodyIndex, [noteLine(next, note, note.indent) + note.suffix]);
	}
	for (const note of draft.notes) {
		if (!originalNotes.has(note.id)) append.push(noteLine(note, undefined, "    "));
	}

	if (rename.size > 0) {
		for (const node of draft.nodes) {
			if (!finalNames.has(node.name)) throw new Error(t("节点改名后名称无效。"));
		}
	}

	// Carry the physical line endings with unchanged lines, including mixed-EOL pipelines.
	const endings = doc.source.match(/\r?\n/g) ?? [];
	const out = [...doc.leading, doc.keywordRaw].map((line, i) => line + (endings[i] ?? doc.eol));
	for (let i = 0; i <= layout.body.length; i += 1) {
		const before = insertBefore.get(i);
		if (before) for (const line of before) out.push(line + doc.eol);
		if (i < layout.body.length && !deleted.has(i)) {
			const replacement = replacements.get(i);
			const ending = endings[doc.leading.length + 1 + i] ?? doc.eol;
			out.push((replacement?.join(doc.eol) ?? layout.body[i]) + ending);
		}
	}
	for (const line of append) out.push(line + doc.eol);
	const joined = out.join("");
	return doc.finalNewline ? joined : joined.replace(/\r?\n$/, "");
}
