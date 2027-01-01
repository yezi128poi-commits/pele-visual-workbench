import type { SmartCodeEditor } from "./smartCodeEditor";
import { eventFrame, sourceRows, type SourceRow } from "./sourceContext";

interface Target {
	elements: Element[];
	definitions: Set<number>;
	references: Set<number>;
}

// A node may have several painted parts (Sankey) or repeated instances (actors).
// Clusters are only addressable through their title, never the background rect.
const nodeSelector = [
	"g.pele-node", "g.pele-card", "g.pele-actor", "g.pele-state", "rect.pele-sankey-node",
	"g.pele-sankey-nodes > rect[data-id]", "g.pele-labels > g.pele-label[data-id]",
	"g.pele-cluster:not(.pele-em-lane) > text.pele-cluster-label",
].join(",");

function svgTargets(svg: SVGSVGElement) {
	const byId = new Map<string, Target>();
	const byLabel = new Map<string, Target | null>();
	const byElement = new Map<Element, Target>();
	for (const element of Array.from(svg.querySelectorAll(nodeSelector + ", g[data-id]"))) {
		if (!element.matches(nodeSelector)) {
			if (element.matches(".pele-cluster, .pele-edge, .pele-edge-label, .pele-bg, .pele-background")) continue;
			if (!element.querySelector(":scope > text") || element.querySelector("g[data-id]")) continue;
		}
		const title = element.matches("text.pele-cluster-label");
		const id = (title ? element.parentElement : element)?.getAttribute("data-id");
		const label = (title ? element : element.querySelector("text.pele-label") ?? element.querySelector("text:not(.pele-c4-type, .pele-stereotype)"))
			?.textContent?.trim();
		if (!id && !label) continue;
		const target: Target = (id && byId.get(id)) || { elements: [], definitions: new Set(), references: new Set() };
		target.elements.push(element);
		byElement.set(element, target);
		if (id) byId.set(id, target);
		// Equal labels with different identities are ambiguous. Only an ID can disambiguate them.
		if (label) byLabel.set(label, byLabel.has(label) && byLabel.get(label) !== target ? null : target);
	}
	return { byId, byLabel, byElement };
}

type Link = (id: string, definition?: boolean, label?: string) => void;

const relations: Record<string, RegExp> = {
	erDiagram: /^(\S+?)\s*[|o{}]{2}(?:--|\.\.)[|o{}]{2}\s*([^\s:]+)/,
	classDiagram: /^(\S+?)\s*(?:"[^"]*"\s*)?(?:<\||[<*o])?(?:--|\.\.)(?:\|>|[>*o])?\s*(?:"[^"]*"\s*)?([^\s:]+)/,
	requirementDiagram: /^(\S+)\s+(?:-\s+\w+\s+->|<-\s+\w+\s+-)\s+([^\s:]+)/,
};

function sankeyNodes(text: string): string[] {
	const fields = Array.from(text.matchAll(/(?:^|,)\s*("(?:[^"]|"")*"|[^,]*)/g), match =>
		match[1].trim().replace(/^"|"$/g, "").replace(/""/g, '"'));
	return fields.slice(0, 2);
}

/** Extract only the endpoint portion of a statement, excluding attributes and prose. */
function linkStatement(kind: string, text: string, link: Link) {
	if (/^(?:title|direction|accTitle|accDescr|classDef|style|click|linkStyle)\b/i.test(text)) return;
	if (kind === "sankey") {
		for (const node of sankeyNodes(text)) link(node);
		return;
	}
	if (kind === "C4Context") {
		const call = /^(\w+)\(\s*([^,\s)]+)\s*,\s*("[^"]*"|[^,\s)]+)/.exec(text);
		if (!call) return;
		if (/^(?:Bi)?Rel/i.test(call[1])) {
			link(call[2]);
			link(call[3]);
		} else link(call[2], true, call[3].replace(/^"|"$/g, ""));
		return;
	}
	if (kind === "sequenceDiagram") {
		const actor = /^(?:participant|actor)\s+(\S+)(?:\s+as\s+(.+))?/i.exec(text);
		if (actor) return link(actor[1], true, actor[2]);
		const message = /^(.+?)\s*<?--?(?:>>?|x|\))[-+]?\s*([^:]+):/.exec(text);
		if (message) {
			link(message[1].trim());
			link(message[2].trim());
		}
		const note = /^(?:activate|deactivate|note\s+(?:over|left of|right of))\s+([^:]+)/i.exec(text);
		if (note) for (const name of note[1].split(",")) link(name.trim());
		return;
	}
	if (kind === "stateDiagram-v2") {
		const state = /^state\s+(?:"([^"]+)"\s+as\s+)?([^\s{]+)/i.exec(text);
		if (state) return link(state[2], true, state[1]);
		const transition = /^(\S+?)\s*-->\s*([^\s:]+)/.exec(text);
		if (transition) {
			link(transition[1]);
			link(transition[2]);
			return;
		}
	}
	if (kind === "classDiagram" || kind === "erDiagram" || kind === "requirementDiagram") {
		const declaration = /^class\s+([^\s[{~]+)/i.exec(text);
		if (declaration) return link(declaration[1], true);
		const relation = relations[kind].exec(text);
		if (relation) {
			link(relation[1]);
			link(relation[2]);
		} else if (text.includes(":")) link(text.split(":")[0].trim());
		return;
	}
	// Flow-style nodes, plus a conservative exact-ID fallback for other Pele kinds.
	const content = text.replace(/\|[^|]*\|/g, " ").replace(/:::?\w+/g, " ");
	for (const match of content.matchAll(/([\p{L}\d_$]+(?:-[\p{L}\d_$]+)*)(?:\s*[[({]+["']?([^\])}"']*)["']?[\])}]+)?|"([^"]*)"/gu)) {
		if (match[1]) link(match[1], match[2] !== undefined, match[2]);
		else if (match[3]) link(match[3]);
	}
}

function eventCards(rows: SourceRow[], byId: Map<string, Target>, byLabel: Map<string, Target | null>) {
	const cards = new Map<string, Set<Target>>();
	const frames = new Map<number, Target>();
	rows.forEach((row, index) => {
		const frame = eventFrame(row.text);
		if (!frame || row.block) return;
		const target = byId.get(frame.id) ?? byId.get(frame.name) ?? byId.get(frame.card ?? "")
			?? byLabel.get(frame.name) ?? byLabel.get(frame.card ?? "");
		if (!target) return;
		frames.set(index + 1, target);
		if (!frame.card) return;
		const targets = cards.get(frame.card) ?? new Set<Target>();
		targets.add(target);
		cards.set(frame.card, targets);
	});
	return { cards, frames };
}

/** Build once per successful render. Cursor changes only look up a physical line. */
export function indexSourceFocus(svg: SVGSVGElement, source: string, kind: string) {
	const { byId, byLabel, byElement } = svgTargets(svg);
	const rows = sourceRows(kind, source.split(/\r?\n/));
	const events = kind === "eventmodeling" ? eventCards(rows, byId, byLabel) : null;
	const byLine = new Map<number, Set<Target>>();
	const aliases = new Map<string, Target>();
	function associate(line: number, target: Target, role: "definition" | "reference" | "field") {
		const targets = byLine.get(line) ?? new Set<Target>();
		targets.add(target);
		byLine.set(line, targets);
		if (role === "definition") target.definitions.add(line);
		if (role === "reference") target.references.add(line);
	}
	rows.forEach(({ text, block }, i) => {
		const line = i + 1;
		if (events) {
			if (block?.kind === "data") {
				for (const target of events.cards.get(block.name) ?? []) {
					associate(line, target, line === block.line ? "reference" : "field");
				}
			} else {
				const frame = events.frames.get(line);
				if (frame) associate(line, frame, "definition");
			}
			return;
		}
		const link: Link = (id, definition = false, label) => {
			const target = byId.get(id) ?? aliases.get(id) ?? byLabel.get(label ?? id);
			if (!target) return;
			if (definition) aliases.set(id, target);
			associate(line, target, definition ? "definition" : "reference");
		};
		if (block?.line === line) return link(block.name, true, block.label);
		const fields = block && ["entity", "class", "requirement", "element"].includes(block.kind);
		if (!fields && text && !/^(?:};?|end)$/i.test(text)) linkStatement(kind, text, link);
		if (block && !byLine.has(line)) {
			const parent = aliases.get(block.name);
			if (parent) associate(line, parent, "field");
		}
	});
	return {
		forLine: (line: number) => byLine.get(line),
		forClick(element: Element): Target | undefined {
			for (let node: Element | null = element; node && node !== svg; node = node.parentElement) {
				const target = byElement.get(node);
				if (target) return target;
			}
			return undefined;
		},
	};
}

export function bindSourceFocusSync(body: HTMLElement, editor: SmartCodeEditor) {
	let index: ReturnType<typeof indexSourceFocus> | undefined;
	let active = new Set<Target>();
	let last: Target | null = null;
	let cycle = 0;
	let programmaticJumpLine: number | null = null;
	function spotlight(next = new Set<Target>()) {
		for (const target of active) {
			if (!next.has(target)) for (const el of target.elements) el.classList.remove("pg-svg-focus");
		}
		for (const target of next) {
			if (!active.has(target)) for (const el of target.elements) el.classList.add("pg-svg-focus");
		}
		active = next;
	}
	function invalidate() {
		index = undefined;
		last = null;
		programmaticJumpLine = null;
		spotlight();
	}
	const unsubscribe = editor.onCursorLineChange(line => {
		// A jump reports its own selection on the next frame. Keep the clicked
		// target, even when the destination line also references other nodes.
		const echo = programmaticJumpLine === line;
		programmaticJumpLine = null;
		if (echo) return;
		last = null;
		editor.setFocusLine(null);
		spotlight(body.classList.contains("pg-stale") ? undefined : index?.forLine(line));
	});
	let down: { x: number; y: number } | undefined;
	function pointerDown(event: PointerEvent) {
		down = { x: event.clientX, y: event.clientY };
	}
	function click(event: MouseEvent) {
		const dragged = down && Math.hypot(event.clientX - down.x, event.clientY - down.y) > 4;
		down = undefined;
		if (dragged || !index || body.classList.contains("pg-stale")) return;
		const target = index.forClick(event.target as Element);
		if (!target) return;
		const lines = [...new Set([...target.definitions, ...target.references])];
		if (!lines.length) return;
		cycle = target === last ? (cycle + 1) % lines.length : 0;
		last = target;
		const line = lines[cycle];
		programmaticJumpLine = line;
		editor.scrollToLine(line, { caretOnly: true });
		editor.setFocusLine(line);
		spotlight(new Set([target]));
	}
	body.addEventListener("pointerdown", pointerDown);
	body.addEventListener("click", click);
	return {
		invalidate,
		mount(svg: SVGSVGElement, source: string, kind: string) {
			invalidate();
			if (!svg.matches("svg.pele")) return;
			index = indexSourceFocus(svg, source, kind);
			spotlight(index.forLine(editor.getCursorLine()));
		},
		dispose() {
			invalidate();
			unsubscribe();
			body.removeEventListener("pointerdown", pointerDown);
			body.removeEventListener("click", click);
		},
	};
}
