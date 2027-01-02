/**
 * Single source of truth for the flowchart editor: the document, the current
 * selection and the undo history. Every change goes through `apply()`, which
 * records history and notifies subscribers once — the canvas, inspector, code
 * drawer and status strip all re-render from that one signal.
 */

import { serializeWithAnchors, type GraphDoc, type SerializeResult, type SourceMap } from "../model";
import {
	appearanceKey,
	classDefFillIds,
	clearManagedStyles,
	composeAppearance,
	expectedStyleLines,
	explicitOverrideIds,
	prepareFlowchart,
	pruneAppearance as pruneAppearanceState,
	setManagedStyle,
	setSeries,
	type AppearanceState,
	type ManagedStyle,
} from "../flow/appearance";

export type Selection =
	| { kind: "none" }
	| { kind: "nodes"; ids: string[] }
	| { kind: "edge"; key: number }
	| { kind: "group"; id: string };

export type ChangeReason = "edit" | "selection" | "history" | "source";

type Listener = (reason: ChangeReason) => void;

const HISTORY_LIMIT = 80;

interface HistoryEntry {
	/** JSON of the doc without `src` (that part never changes within one parse). */
	doc: string;
	src: SourceMap | undefined;
	selection: Selection;
	/** JSON of the chart-level appearance block, or "" when absent. */
	appearance: string;
	appearanceIssue: string | null;
}

export class EditorStore {
	doc: GraphDoc;
	selection: Selection = { kind: "none" };
	/** Chart-level appearance written back into a managed Mermaid comment block. */
	appearance: AppearanceState | null = null;
	/** Set when that block was hand-edited; saving is refused until reset. */
	appearanceIssue: string | null = null;
	private history: HistoryEntry[] = [];
	private index = -1;
	private listeners = new Set<Listener>();
	private cache: { state: string; result: SerializeResult } | null = null;
	/** The text the editor was opened (or last saved) with. */
	original: string;

	constructor(source: string, initial = prepareFlowchart(source)) {
		this.original = source;
		this.appearance = initial.appearance.state;
		this.appearanceIssue = initial.appearance.issue;
		this.doc = initial.doc;
		this.record();
	}

	subscribe(listener: Listener): () => void {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	}

	private emit(reason: ChangeReason): void {
		for (const listener of this.listeners) listener(reason);
	}

	/* -------------------------------- edits -------------------------------- */

	/**
	 * Run a mutation. `fn` returns false (or nothing changed) → no history entry.
	 * An optional selection is applied together with the edit.
	 */
	apply(fn: (doc: GraphDoc) => boolean | void, select?: Selection): boolean {
		const before = this.stateKey();
		const result = fn(this.doc);
		const changed = result !== false && this.stateKey() !== before;
		if (changed) this.pruneAppearance();
		if (select) this.selection = select;
		this.pruneSelection();
		if (!changed) {
			if (select) this.emit("selection");
			return false;
		}
		this.record();
		this.emit("edit");
		return true;
	}

	/** Check a subgraph edit against the current source before recording it. */
	applySubgraph(fn: (doc: GraphDoc) => boolean | Selection, validate?: (source: string) => void): boolean {
		const { doc, appearance } = prepareFlowchart(this.source);
		const selection = fn(doc);
		if (selection === false) return false;
		const result = serializeWithAnchors(doc, true);
		const source = composeAppearance(result, appearance.state, doc).source;
		if (source === this.source) return false;
		validate?.(source);
		this.loadSource(source, selection === true ? undefined : selection);
		return true;
	}

	/** Replace the whole document from source text (code drawer). */
	loadSource(source: string, selection?: Selection): void {
		const { appearance, doc } = prepareFlowchart(source);
		this.appearance = appearance.issue ? appearance.state : pruneAppearanceState(appearance.state, doc);
		this.appearanceIssue = appearance.issue;
		this.doc = doc;
		this.cache = null;
		if (selection) this.selection = selection;
		this.pruneSelection();
		this.record();
		this.emit("source");
	}

	select(selection: Selection): void {
		if (JSON.stringify(selection) === JSON.stringify(this.selection)) return;
		this.selection = selection;
		this.emit("selection");
	}

	/* ----------------------------- chart appearance ---------------------------- */

	/** Replace the managed block state. Does not repair an existing issue (use reset). */
	setAppearance(next: AppearanceState | null): boolean {
		const pruned = pruneAppearanceState(next, this.doc);
		if (appearanceKey(pruned) === appearanceKey(this.appearance)) return false;
		this.appearance = pruned;
		this.record();
		this.emit("edit");
		return true;
	}

	/** Apply a managed style patch to nodes (does not touch explicit source styles). */
	applyManagedStyle(ids: string[], patch: ManagedStyle): boolean {
		const locked = classDefFillIds(this.doc);
		if (patch.fill && Object.keys(patch).length === 1 && ids.every(id => locked.has(id))) return false;
		return this.setAppearance(setManagedStyle(this.appearance, ids, patch, locked));
	}

	/** Apply a first→last or 16-stop route series to the selected nodes, in selection order. */
	applySeries(ids: string[], first: string, last: string, stops?: readonly string[]): boolean {
		const locked = classDefFillIds(this.doc);
		const targets = ids.filter(id => !locked.has(id));
		if (!targets.length) return false;
		return this.setAppearance(setSeries(this.appearance, targets, first, last, stops));
	}

	/** Remove managed styles for selected nodes / the whole chart. */
	clearManaged(ids?: string[]): boolean {
		return this.setAppearance(clearManagedStyles(this.appearance, ids));
	}

	/** Remove the whole managed block and clear a hand-edit conflict. */
	resetAppearance(): boolean {
		if (!this.appearance && !this.appearanceIssue) return false;
		this.appearance = null;
		this.appearanceIssue = null;
		this.record();
		this.emit("edit");
		return true;
	}

	get managedStyleCount(): number {
		return this.appearance ? Object.keys(this.appearance.entries).length : 0;
	}

	/** Nodes whose hand-written style line can override the managed fill. */
	get appearanceOverrides(): string[] {
		return explicitOverrideIds(this.appearance, this.doc);
	}

	/** Lines the managed block should contain, in document order (for diagnostics/tests). */
	get appearanceStyleLines(): string[] {
		return this.appearance ? expectedStyleLines(this.appearance, this.doc) : [];
	}

	private pruneAppearance(): void {
		const next = pruneAppearanceState(this.appearance, this.doc);
		if (appearanceKey(next) !== appearanceKey(this.appearance)) this.appearance = next;
	}

	/* ------------------------------- history ------------------------------- */

	get canUndo(): boolean {
		return this.index > 0;
	}

	get canRedo(): boolean {
		return this.index < this.history.length - 1;
	}

	undo(): boolean {
		if (!this.canUndo) return false;
		this.restore(this.index - 1);
		return true;
	}

	redo(): boolean {
		if (!this.canRedo) return false;
		this.restore(this.index + 1);
		return true;
	}

	private record(): void {
		const entry: HistoryEntry = {
			doc: this.docKey(),
			src: this.doc.src,
			selection: this.selection,
			appearance: appearanceKey(this.appearance),
			appearanceIssue: this.appearanceIssue,
		};
		const previous = this.history[this.index];
		if (previous?.doc === entry.doc && previous.src === entry.src && previous.appearance === entry.appearance && previous.appearanceIssue === entry.appearanceIssue) return;
		this.history = this.history.slice(0, this.index + 1);
		this.history.push(entry);
		if (this.history.length > HISTORY_LIMIT) this.history.shift();
		this.index = this.history.length - 1;
	}

	private restore(index: number): void {
		const entry = this.history[index];
		this.index = index;
		this.doc = { ...(JSON.parse(entry.doc) as GraphDoc), src: entry.src };
		this.cache = null;
		this.appearance = entry.appearance ? (JSON.parse(entry.appearance) as AppearanceState) : null;
		this.appearanceIssue = entry.appearanceIssue;
		this.selection = entry.selection;
		this.pruneSelection();
		this.emit("history");
	}

	/* ------------------------------- derived ------------------------------- */

	private docKey(): string {
		const { src: _src, ...rest } = this.doc;
		return JSON.stringify(rest);
	}

	private stateKey(): string {
		return this.docKey() + "\u0000" + appearanceKey(this.appearance);
	}

	/** Serialized source + anchors, memoized per document state. */
	get output(): SerializeResult {
		const key = this.stateKey();
		if (this.cache?.state !== key) {
			const base = serializeWithAnchors(this.doc);
			this.cache = { state: key, result: composeAppearance(base, this.appearance, this.doc) };
		}
		return this.cache.result;
	}

	get source(): string {
		return this.output.source;
	}

	get dirty(): boolean {
		return this.source !== this.original;
	}

	/** 写回成功后把基线推进到当前文本，Ctrl+S 不再让窗口保持“脏”。 */
	markSaved(): void {
		this.original = this.source;
		this.emit("edit");
	}

	get selectedNodes(): string[] {
		return this.selection.kind === "nodes" ? this.selection.ids : [];
	}

	/** Drop selected things that no longer exist. */
	private pruneSelection(): void {
		const s = this.selection;
		if (s.kind === "nodes") {
			const ids = s.ids.filter((id) => this.doc.nodes.some((n) => n.id === id));
			this.selection = ids.length ? { kind: "nodes", ids } : { kind: "none" };
		} else if (s.kind === "edge" && !this.doc.edges.some((e) => e.key === s.key)) {
			this.selection = { kind: "none" };
		} else if (s.kind === "group" && !this.doc.groups.some((g) => g.id === s.id)) {
			this.selection = { kind: "none" };
		}
	}
}
