// Both StreamLanguage and standalone CM views use the same physical-line lexer.
const keywords = new Set((
	"flowchart graph sequenceDiagram stateDiagram stateDiagram-v2 treeView treeView-beta " +
	"requirementDiagram classDiagram classDiagram-v2 erDiagram gitGraph C4Context C4Container C4Component C4Dynamic C4Deployment " +
	"architecture block cynefin ishikawa swimlane railroad railroad-ebnf venn radar sankey quadrantChart xychart " +
	"pie gantt timeline journey mindmap packet kanban eventmodeling wardley usecase agentflow treemap " +
	"timeframe resetframe tf data title direction config section subgraph end classDef class requirement participant " +
	"note loop alt else par critical opt break rect style state axis bar line task commit branch checkout merge " +
	"activate deactivate autonumber person system system_db container component rel curve rule flow junction icon " +
	"accTitle accDescr x-axis y-axis dateFormat showData columns anchor evolve as over click linkStyle " +
	"complex complicated clear chaotic min max rf"
).toLowerCase().split(" "));

const constants = new Set((
	"LR RL TB TD BT true false ui command event processor actor service group set union element " +
	"functionalRequirement performanceRequirement interfaceRequirement physicalRequirement designConstraint " +
	"type risk verifymethod choice terminal repeat optional low medium high test inspection analysis " +
	"demonstration satisfies traces derives contains refines verifies copies after milestone done active crit"
).toLowerCase().split(" "));

type Color = "id" | "keyword" | "constant" | "number" | "string" | "punctuation" | "comment";
export interface PeleToken { from: number; to: number; color: Color }

const lexeme = /%%.*|##.*|---(?=\s*$)|"(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?|(?:\|\||[}o|]{2})[-.]{2}[|o{]{2}|<\|[-.]+|[-.]+\|>|<?[-=.]+>>?|<[-=.]+|:::?|-?\d+(?:\.\d+)?(?:-\d+)?|[\p{L}_$][\p{L}\d_$]*(?:-[\p{L}\d_]+)*|\S/gu;

export function peleTokens(line: string): PeleToken[] {
	const tokens: PeleToken[] = [];
	const ports = /:[LRTB]\s*[-<>]+\s*[LRTB]:/.exec(line);
	const firstPort = ports?.index;
	const lastPort = ports && ports.index + ports[0].length - 1;
	let depth = 0;
	let caption = false;
	let inEdgeLabel = false;
	function mark(from: number, to: number, color: Color) {
		if (from < to) tokens.push({ from, to, color });
	}
	for (const match of line.matchAll(lexeme)) {
		const word = match[0];
		const from = match.index ?? 0;
		const to = from + word.length;
		const lower = word.toLowerCase();
		if (word === "---" || /^(?:%%|##)/.test(word)) {
			mark(from, to, "comment");
		} else if (/^["']/.test(word)) {
			const end = word.length > 1 && word.endsWith(word[0]) ? to - 1 : to;
			mark(from, from + 1, "punctuation");
			mark(from + 1, end, "string");
			mark(end, to, "punctuation");
		} else if (/^-?\d/.test(word)) {
			mark(from, to, "number");
		} else if (/^[\p{L}_$]/u.test(word)) {
			const isKey = /^\s*:(?!:)/.test(line.slice(to)) && lower !== "config" && lower !== "title";
			const isPort = from - 1 === firstPort || to === lastPort;
			const isNode = line[to] === "[" || line[to] === "{" || line.startsWith(":::", to);
			let color: Color = "id";
			if (isPort) color = "constant";
			else if (isKey || (!depth && !caption && isNode)) color = "id";
			else if (depth || inEdgeLabel) color = "string";
			else if (caption) color = constants.has(lower) ? "constant" : "string";
			else if (keywords.has(lower.replace(/-beta$/, ""))) color = "keyword";
			else if (constants.has(lower)) color = "constant";
			mark(from, to, color);
			if (color === "keyword" && (lower === "title" || lower === "section")) caption = true;
		} else {
			mark(from, to, "punctuation");
			if ("[({".includes(word)) depth++;
			if ("])}".includes(word)) depth = Math.max(0, depth - 1);
			if (word === "|") inEdgeLabel = !inEdgeLabel;
			if (word === ":" && !depth && from !== firstPort && from !== lastPort) caption = true;
		}
	}
	return tokens;
}

const streamTags: Record<Color, string> = {
	keyword: "keyword", constant: "atom", id: "variableName",
	string: "string", number: "number", punctuation: "punctuation", comment: "comment",
};

/** Reuse the current line across token calls, including any unstyled whitespace gaps. */
export function createPeleStreamToken() {
	let line = "";
	let tokens: PeleToken[] = [];
	let index = 0;
	return (stream: { string: string; pos: number }): string | null => {
		if (line !== stream.string || stream.pos === 0) {
			line = stream.string;
			tokens = peleTokens(line);
			index = 0;
		}
		while (index < tokens.length && tokens[index].to <= stream.pos) index++;
		const token = tokens[index];
		if (!token || stream.pos < token.from) {
			stream.pos = token?.from ?? line.length;
			return null;
		}
		stream.pos = token.to;
		return streamTags[token.color];
	};
}
