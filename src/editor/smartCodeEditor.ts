import type { EditorState, Extension } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { createPeleStreamToken, peleTokens } from "./peleTokens";
import { resolveContextGhostHint, sourceRows, type SourceRow } from "./sourceContext";
import { wizardExample } from "../syntaxWizards";
import { t } from "../i18n";
import type { SyntaxGuide } from "../syntaxGuides";
import { loadCm6Runtime, type Cm6Runtime } from "./cm6Runtime";

export interface SmartCodeEditor {
	getValue(): string;
	getCursorLine(): number;
	onCursorLineChange(listener: (line: number) => void): () => void;
	setFocusLine(line: number | null): void;
	setValue(text: string, options?: { cursorAtEnd?: boolean }): void;
	insertSnippet(snippet: string, options?: { asLine?: boolean; literal?: boolean }): void;
	scrollToLine(line: number, options?: { caretOnly?: boolean; focus?: boolean }): void;
	setErrorLine(line: number | null): void;
	setGuide(guide: SyntaxGuide | null): void;
	focus(): void;
	blur(): void;
	hasFocus(): boolean;
	consumeEscape(): boolean;
	isCm6Active(): boolean;
	dispose(): void;
}

interface Options {
	value: string;
	onChange(): void;
	guide?: SyntaxGuide | null;
	runtime?: Cm6Runtime | null;
}

export function expandSnippet(code: string) {
	let first: { from: number; to: number } | undefined;
	const text = code.replace(/\$\{\d+(?::([^}]*))?\}/g, (_match, word = "", offset: number) => {
		if (!first) first = { from: offset, to: offset + word.length };
		return word;
	});
	return { text, selection: first ?? { from: text.length, to: text.length } };
}

function lineAt(text: string, number: number) {
	const lines = text.split("\n");
	const index = Math.max(0, Math.min(lines.length - 1, number - 1));
	const from = lines.slice(0, index).reduce((length, line) => length + line.length + 1, 0);
	return { index, from, to: from + lines[index].length };
}

// Both editors expose LF offsets. getValue restores the original file's line endings.
function insertLine(source: string, head: number, snippet: string, columnOne: boolean) {
	const start = head === 0 ? 0 : source.lastIndexOf("\n", head - 1) + 1;
	const next = source.indexOf("\n", head);
	const end = next < 0 ? source.length : next;
	const line = source.slice(start, end);
	const blank = !line.trim();
	const lines = snippet.replace(/\r\n?/g, "\n").split("\n");
	const indentOf = (text: string) => /^[ \t]*/.exec(text)![0];
	const base = indentOf(lines[0]);
	const current = indentOf(line);
	const neighbor = source.slice(0, start).trimEnd().split("\n").pop() ?? "";
	const body = source.slice(end).match(/^\n(?:[ \t]*\n)*([ \t]+)\S/);
	const indent = columnOne ? "" : current || (blank && indentOf(neighbor)) || body?.[1] || base;
	const inserted = lines.map(part => {
		const relative = part.startsWith(base) ? part.slice(base.length) : part;
		return indent + relative;
	}).join("\n");
	return { from: blank ? start : end, to: end, text: blank ? inserted : "\n" + inserted };
}

function codeExtensions(cm: Cm6Runtime, guide: () => SyntaxGuide | null, onChange: () => void, onCursor: () => void) {
	const { EditorView, Decoration, WidgetType, keymap, lineNumbers } = cm.view;
	const { StateEffect, StateField } = cm.state;
	const error = StateEffect.define<number | null>();
	const focusLine = StateEffect.define<number | null>();
	const focusField = StateField.define<ReturnType<typeof Decoration.set>>({
		create: () => Decoration.none,
		update(previous, tr) {
			for (const effect of tr.effects) {
				if (!effect.is(focusLine)) continue;
				const n = effect.value;
				if (!n || n < 1 || n > tr.newDoc.lines) return Decoration.none;
				return Decoration.set([Decoration.line({ class: "pg-smart-focus-line" }).range(tr.newDoc.line(n).from)]);
			}
			return tr.docChanged || tr.selection ? Decoration.none : previous;
		},
		provide: field => EditorView.decorations.from(field),
	});
	const refreshGuide = StateEffect.define<null>();
	let context: { doc: EditorState["doc"]; kind: string; lines: string[]; rows: SourceRow[] } | undefined;
	const errorField = StateField.define<number | null>({
		create: () => null,
		update(value, transaction) {
			for (const effect of transaction.effects) if (effect.is(error)) return effect.value;
			return transaction.docChanged ? null : value;
		},
	});
	class Ghost extends WidgetType {
		constructor(readonly hint: string) { super(); }
		eq(other: Ghost) { return other.hint === this.hint; }
		toDOM(view: EditorView) {
			const element = view.dom.ownerDocument.createElement("span");
			element.className = "pg-code-ghost";
			element.setAttribute("aria-hidden", "true");
			element.textContent = this.hint;
			return element;
		}
	}
	const decorations = StateField.define<ReturnType<typeof Decoration.set>>({
		create: decorate,
		update(previous, tr) {
			return tr.docChanged || tr.selection || tr.effects.some(e => e.is(error) || e.is(refreshGuide))
				? decorate(tr.state) : previous;
		},
		provide: field => EditorView.decorations.from(field),
	});
	function decorate(state: EditorState) {
		const ranges = [];
		const invalid = state.field(errorField);
		if (invalid && invalid > 0 && invalid <= state.doc.lines) {
			ranges.push(Decoration.line({ class: "pg-code-error" }).range(state.doc.line(invalid).from));
		}
		const line = state.doc.lineAt(state.selection.main.head);
		const current = guide();
		if (current && state.doc.length && state.selection.main.empty && !line.text.trim()) {
			if (context?.doc !== state.doc || context.kind !== current.kind) {
				const lines = state.doc.toJSON();
				context = { doc: state.doc, kind: current.kind, lines, rows: sourceRows(current.kind, lines) };
			}
			const hint = resolveContextGhostHint(current, context.lines, line.number - 1, context.rows);
			if (hint) ranges.push(Decoration.widget({ widget: new Ghost(hint), side: 1 }).range(line.to));
		}
		return Decoration.set(ranges, true);
	}
	const language = cm.language.StreamLanguage.define({ token: createPeleStreamToken() });
	// The host may not install its syntax highlighter in a standalone view.
	const highlights = cm.view.ViewPlugin.define(view => ({
		marks: visibleMarks(view),
		update(update) {
			if (update.docChanged || update.viewportChanged) this.marks = visibleMarks(update.view);
		},
	}), { decorations: plugin => plugin.marks });
	function visibleMarks(view: EditorView) {
		const marks = [];
		for (const { from, to } of view.visibleRanges) {
			let line = view.state.doc.lineAt(from);
			while (line.from < to) {
				for (const { from: start, to: end, color } of peleTokens(line.text)) {
					const left = Math.max(from, line.from + start);
					const right = Math.min(to, line.from + end);
					if (left < right) marks.push(Decoration.mark({ class: "pg-code-" + color }).range(left, right));
				}
				if (line.to >= to) break;
				line = view.state.doc.line(line.number + 1);
			}
		}
		return Decoration.set(marks);
	}
	const completion = cm.autocomplete.autocompletion({
		override: [context => {
			const word = context.matchBefore(/[\w-]*/);
			if (!context.explicit && !word?.text) return null;
			const current = guide();
			if (!current) return null;
			return {
				from: word?.from ?? context.pos,
				options: current.snippets.map(entry => ({
					label: entry.keyword,
					detail: entry.detail ?? entry.label,
					apply: (view, choice, from, to) => {
						const line = view.state.doc.lineAt(from);
						const code = entry.build ? wizardExample(entry, view.state.doc.toString(), line.number) : entry.code;
						if (current.kind === "eventmodeling" && entry.keyword === "data") {
							if (!code || view.state.sliceDoc(line.from, from).trim()) return;
							// The wizard supplies a column-one closing brace and indented fields.
							view.dispatch({ changes: { from: line.from, to, insert: code }, selection: { anchor: line.from + code.length } });
						} else if (code) cm.autocomplete.snippet(code.trimStart())(view, choice, from, to);
					},
				})),
			};
		}],
	});
	const extensions: Extension[] = [
		lineNumbers(), EditorView.lineWrapping, language, highlights, errorField, decorations, focusField, completion,
		cm.commands.history(),
		keymap.of([
			{ key: "Mod-z", run: cm.commands.undo, shift: cm.commands.redo, preventDefault: true },
			{ key: "Ctrl-y", run: cm.commands.redo, preventDefault: true },
			...cm.commands.defaultKeymap.filter(binding => !/^(Mod|Ctrl|Cmd)-(s|\/)$/i.test(binding.key ?? "")),
		]),
		EditorView.contentAttributes.of({ "aria-label": t("Mermaid 源码"), spellcheck: "false" }),
		EditorView.updateListener.of(update => {
			if (update.docChanged) onChange();
			else if (update.selectionSet) onCursor();
		}),
	];
	return { extensions, error, focusLine, refreshGuide };
}

export function createSmartCodeEditor(parent: HTMLElement, options: Options): SmartCodeEditor {
	const doc = parent.ownerDocument;
	const root = doc.createElement("div");
	root.className = "pg-smart-editor";
	parent.append(root);
	const cm = options.runtime === undefined ? loadCm6Runtime() : options.runtime;
	let guide = options.guide ?? null;
	let view: EditorView | undefined;
	let config: ReturnType<typeof codeExtensions> | undefined;
	let area: HTMLTextAreaElement | undefined;
	let syncing = false;
	let original = options.value;
	const normalize = (text: string) => text.replace(/\r\n?/g, "\n");
	const win = doc.defaultView!;
	const listeners = new Set<(line: number) => void>();
	let frame: number | undefined;
	let previousLine: number | undefined;
	let programmaticCursorLine: number | null = null;
	const cursorLine = () => view ? view.state.doc.lineAt(caret()).number : read().slice(0, caret()).split("\n").length;
	function queueCursor() {
		if (syncing || !listeners.size || frame !== undefined) return;
		frame = win.requestAnimationFrame(() => {
			frame = undefined;
			const line = cursorLine();
			if (programmaticCursorLine === line) programmaticCursorLine = null;
			if (line === previousLine) return;
			previousLine = line;
			for (const listener of listeners) listener(line);
		});
	}
	function changed() {
		if (syncing) return;
		area?.classList.remove("pg-smart-focus-line");
		options.onChange();
		queueCursor();
	}
	const areaEvents = ["select", "selectionchange", "click", "keyup", "pointerup"];
	function areaCursor() {
		if (doc.activeElement !== area) return;
		if (programmaticCursorLine === cursorLine()) {
			queueCursor();
			return;
		}
		area?.classList.remove("pg-smart-focus-line");
		queueCursor();
	}
	if (cm) {
		try {
			config = codeExtensions(cm, () => guide, changed, queueCursor);
			view = new cm.view.EditorView({
				parent: root, root: doc, doc: normalize(original), extensions: config.extensions,
			});
		} catch {
			root.replaceChildren();
		}
	}
	if (!view) {
		area = doc.createElement("textarea");
		area.className = "pg-source-input";
		area.spellcheck = false;
		area.setAttribute("aria-label", t("Mermaid 源码"));
		area.value = original;
		area.addEventListener("input", changed);
		for (const event of areaEvents) area.addEventListener(event, areaCursor);
		doc.addEventListener("selectionchange", areaCursor);
		root.append(area);
	}
	const read = () => view?.state.doc.toString() ?? area?.value ?? "";
	const caret = () => view?.state.selection.main.head ??
		(area?.selectionDirection === "backward" ? area.selectionStart : area?.selectionEnd ?? 0);
	const hasFocus = () => root.contains(doc.activeElement);
	function consumeEscape() {
		if (!hasFocus()) return false;
		if (view && cm?.autocomplete.closeCompletion?.(view)) return true;
		if (view && cm && !cm.autocomplete.closeCompletion && root.querySelector(".cm-tooltip-autocomplete")) {
			// Run the local keymap directly, without reentering Obsidian's modal scope.
			const escape = new doc.defaultView!.KeyboardEvent("keydown", { key: "Escape", cancelable: true });
			if (cm.view.runScopeHandlers?.(view, escape, "editor")) return true;
		}
		blur();
		return true;
	}
	function blur() {
		if (hasFocus()) (doc.activeElement as HTMLElement).blur();
	}
	return {
		getCursorLine: cursorLine,
		onCursorLineChange(listener) {
			listeners.add(listener);
			return () => { listeners.delete(listener); };
		},
		setFocusLine(line) {
			if (view && config) view.dispatch({ effects: config.focusLine.of(line) });
			if (area) {
				area.classList.toggle("pg-smart-focus-line", line !== null);
				if (line !== null) {
					area.dataset.focusLine = String(line);
					area.style.setProperty("--pg-focus-index", String(line - 1));
				}
			}
		},
		getValue() {
			const text = read();
			if (text === normalize(original)) return original;
			return original.includes("\r\n") ? text.replace(/\n/g, "\r\n") : text;
		},
		setValue(text, opts) {
			previousLine = undefined;
			this.setFocusLine(null);
			original = text;
			const next = normalize(text);
			const end = next.length;
			syncing = true;
			try {
				if (view && cm && config) {
					if (read() !== next) {
						view.setState(cm.state.EditorState.create({ doc: next, extensions: config.extensions }));
					}
					if (opts?.cursorAtEnd) view.dispatch({ selection: { anchor: end }, scrollIntoView: true });
				} else if (area) {
					area.value = next;
					if (opts?.cursorAtEnd) {
						area.setSelectionRange(end, end);
						area.scrollTop = area.scrollHeight;
					}
				}
			} finally { syncing = false; }
		},
		insertSnippet(code, opts) {
			const selection = view?.state.selection.main;
			const start = selection?.from ?? area?.selectionStart ?? 0;
			const end = selection?.to ?? area?.selectionEnd ?? start;
			// A completed form can contain literal text that resembles a CM snippet placeholder.
			const expanded = opts?.literal
				? { text: code, selection: { from: code.length, to: code.length } }
				: expandSnippet(code);
			const { from, to, text } = opts?.asLine
				? insertLine(read(), caret(), expanded.text, guide?.kind === "eventmodeling" && /^data\s/.test(code))
				: { from: start, to: end, text: expanded.text };
			const anchor = from + (opts?.asLine ? text.length : expanded.selection.from);
			const head = from + (opts?.asLine ? text.length : expanded.selection.to);
			if (view) {
				view.dispatch({ changes: { from, to, insert: text }, selection: { anchor, head }, scrollIntoView: true });
			} else if (area) {
				area.setRangeText(text, from, to);
				area.setSelectionRange(anchor, head);
				changed();
			}
			this.focus();
		},
		scrollToLine(number, opts) {
			const focus = opts?.focus !== false;
			if (focus) {
				programmaticCursorLine = Math.max(1, Math.min(number, read().split("\n").length));
				this.focus();
			}
			if (view && cm) {
				const { from, to } = view.state.doc.line(Math.max(1, Math.min(number, view.state.doc.lines)));
				if (focus) view.dispatch({ selection: { anchor: from, head: opts?.caretOnly ? from : to }, scrollIntoView: true });
				else view.dispatch({ effects: cm.view.EditorView.scrollIntoView(from, { y: "center" }) });
			}
			if (area) {
				const { index, from, to } = lineAt(area.value, number);
				if (focus) {
					area.setSelectionRange(from, opts?.caretOnly ? from : to);
					queueCursor();
				}
				area.scrollTop = Math.max(0, index * 18 - area.clientHeight / 2);
			}
		},
		setErrorLine(line) {
			if (view && config) view.dispatch({ effects: config.error.of(line) });
			area?.setAttribute("aria-invalid", String(line !== null));
		},
		setGuide(next) {
			guide = next;
			if (view && config) view.dispatch({ effects: config.refreshGuide.of(null) });
		},
		focus() { if (view) view.focus(); else area?.focus(); },
		blur, hasFocus, consumeEscape,
		isCm6Active: () => !!view,
		dispose() {
			if (frame !== undefined) win.cancelAnimationFrame(frame);
			listeners.clear();
			for (const event of areaEvents) area?.removeEventListener(event, areaCursor);
			doc.removeEventListener("selectionchange", areaCursor);
			area?.removeEventListener("input", changed);
			view?.destroy();
			root.remove();
		},
	};
}
