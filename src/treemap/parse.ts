import { leadingEnd } from "../dataModel";
import { t } from "../i18n";
import { treemapValue, validTreemapClass, validTreemapName, validTreemapValue } from "./ops";
import type { TreemapDoc, TreemapNode } from "./types";

const row = /^([ \t]*)(?:"([^"]*)"|'([^']*)')(?:([ \t]*[:,][ \t]*)([\d,.]+))?(?::::(\w+))?$/;

export function parseTreemap(source: string): TreemapDoc {
	const lines = source.split(/\r?\n/);
	const header = leadingEnd(lines);
	const invalid = (line: number) => new Error(t("第{0}行：{1}", line + 1, t("无法识别矩形树图语法。")));
	if (!/^treemap(?:-beta)?$/.test(lines[header]?.trim() ?? "")) throw invalid(header);
	const doc: TreemapDoc = {
		source, lines, endings: source.match(/\r?\n/g) ?? [], slots: [], roots: [],
		base: "", indent: "    ", nextId: 1, issues: [], definedClasses: [],
	};
	const stack: Array<{ level: number; node: TreemapNode }> = [];
	const classes = new Set<string>();
	let measured = false;
	for (let line = header + 1; line < lines.length; line++) {
		const raw = lines[line];
		const text = raw.trim();
		if (!text || text.startsWith("%%")) continue;
		const definition = /^classDef\s+([a-zA-Z_]\w*)(?=\s|;|$)/.exec(text);
		if (definition || /^(?:title\s+|accTitle\s*:|accDescr\s*[:{])/.test(text)) {
			if (definition) classes.add(definition[1]);
			const start = line;
			if (/^accDescr\s*\{/.test(text)) {
				while (line < lines.length && !lines[line].includes("}")) line++;
				if (line === lines.length || !/\}\s*$/.test(lines[line])) throw invalid(start);
			}
			doc.issues.push({ line: start + 1, text });
			continue;
		}
		const match = row.exec(raw);
		if (!match) throw invalid(line);
		const [, prefix, double, single, separator, rawValue, className] = match;
		const name = double ?? single;
		if (!validTreemapName(name) || !validTreemapClass(className ?? "") ||
			(rawValue !== undefined && !validTreemapValue(rawValue))) throw invalid(line);

		// Only sections participate in Pele's parent stack. Tabs count as one character.
		const level = prefix.length;
		while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
		const parent = stack[stack.length - 1];
		if (!parent && (!doc.roots.length || level < doc.base.length)) doc.base = prefix;
		if (parent && !measured) {
			doc.indent = prefix.slice(parent.level);
			measured = true;
		}
		const node: TreemapNode = {
			id: String(doc.nextId++), kind: rawValue === undefined ? "section" : "leaf",
			name, className, children: [],
			original: { line, depth: stack.length, prefix, quote: raw[level], separator, raw, rawValue },
		};
		if (rawValue !== undefined) {
			node.rawValue = rawValue;
			node.value = treemapValue(rawValue);
		} else stack.push({ level, node });
		(parent?.node.children ?? doc.roots).push(node);
		doc.slots.push(line);
	}
	doc.definedClasses = [...classes];
	return doc;
}
