import { NEWLINE as NL } from "../text";
import type { GraphDoc, Snapshot, SourceMap, SrcLine } from "./types";

export class SubgraphSourceError extends Error {
	constructor(readonly line: number) {
		super(`Cannot preserve subgraph source at line ${line}`);
	}
}

/** Relocate whole source statements before the anchored emitter updates membership. */
export function relocateSubgraphLines(doc: GraphDoc, src: SourceMap, now: Snapshot): SrcLine[] {
	const lines = [...src.lines];
	const original = src.text.split(NL);
	const scopes = new Map(doc.groups.map((group) => [group.id, group.parent]));
	const indentFor = (id: string | undefined): string => {
		if (!id) return "    ";
		const opener = lines.find((line) => line.kind === "subgraph" && line.gid === id);
		const content = lines.find((line) => line.group === id && line.text.trim());
		return content?.indent ?? `${opener?.indent ?? "    "}    `;
	};
	const move = (start: number, last: number, from: string | undefined, target: string | undefined): void => {
		const row = lines[start].row;
		let targetIndex = target ? lines.findIndex((line) => line.kind === "end" && line.gid === target) : lines.length;
		if (!target) {
			while (targetIndex > 0) {
				const line = lines[targetIndex - 1];
				if (!line.group && (line.kind === "header" || line.kind === "stmt" || line.kind === "end")) break;
				targetIndex -= 1;
			}
		}
		if (targetIndex < 0 || targetIndex > start && targetIndex <= last ||
			lines[start - 1]?.row === row || lines[last + 1]?.row === lines[last].row) {
			throw new SubgraphSourceError(row + 1);
		}
		const indent = lines[start].indent;
		const targetIndent = indentFor(target);
		while (start > 0) {
			const prev = lines[start - 1];
			if (prev.group !== from || prev.indent !== indent || !prev.text.trimStart().startsWith("%%") || prev.text.trim() === "%% pele:color") break;
			start -= 1;
		}
		const moved = lines.splice(start, last - start + 1).map((line) => {
			const nextIndent = line.indent.startsWith(indent) ? targetIndent + line.indent.slice(indent.length) : line.indent;
			return {
				...line,
				group: line.group === from ? target : line.group,
				indent: line.text.trim() ? nextIndent : line.indent,
				text: line.text.trim() ? nextIndent + line.text.slice(line.indent.length) : line.text,
			};
		});
		if (targetIndex > last) targetIndex -= moved.length;
		lines.splice(targetIndex, 0, ...moved);
	};

	for (const group of doc.groups) {
		const previous = src.orig.groups[group.id];
		if (!previous || previous.split("\u0000")[1] === (group.parent ?? "")) continue;
		const start = lines.findIndex((line) => line.kind === "subgraph" && line.gid === group.id);
		const end = lines.findIndex((line) => line.kind === "end" && line.gid === group.id);
		if (start < 0 || end < start || lines.slice(start, end + 1).some((line) => doc.unknown.includes(line.text.trim()))) {
			throw new SubgraphSourceError((lines[start]?.row ?? 0) + 1);
		}
		move(start, end, lines[start].group, group.parent);
	}

	const ancestry = (id: string | undefined): Array<string | undefined> => {
		const path: Array<string | undefined> = [];
		while (id && !path.includes(id)) {
			path.push(id);
			id = scopes.get(id);
		}
		path.push(undefined);
		return path;
	};
	for (const line of [...lines]) {
		const refs = line.refs?.filter((ref) => !scopes.has(ref.id));
		if (!refs?.some(({ id }) => src.orig.member[id] !== now.member[id])) continue;
		const parents = refs.map(({ id }) => ancestry(now.member[id]));
		const scope = ancestry(line.group);
		const common = parents[0].find((id) => parents.every((path) => path.includes(id)));
		const standalone = refs.length === 1 && !line.edges?.length;
		let destination = standalone ? now.member[refs[0].id] : undefined;
		if (!standalone || (destination && !src.orig.groups[destination])) {
			if (parents.every((path) => path.includes(line.group))) continue;
			destination = scope.find((id) => parents.every((path) => path.includes(id))) ?? common;
		}
		if (destination === line.group) continue;
		const index = lines.indexOf(line);
		if (line.text !== original[line.row].replace(/\r$/, "")) throw new SubgraphSourceError(line.row + 1);
		move(index, index, line.group, destination);
	}
	return lines;
}
