import type { EditorState, Extension } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { t } from "../i18n";
import type { SyntaxGuide } from "../syntaxGuides";
import { loadCm6Runtime, type Cm6Runtime } from "./cm6Runtime";

export interface SmartCodeEditor {
	getValue(): string;
	setValue(text: string, options?: { cursorAtEnd?: boolean }): void;
	insertSnippet(snippet: string, options?: { asLine?: boolean }): void;
	scrollToLine(line: number): void;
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

const tokens: [string, RegExp][] = [
	["meta", /^%%\{.*$/],
	["comment", /^%%.*$/],
	["string", /^"(?:[^"\\]|\\.)*"/],
	["operator", /^(?:[-=.]+>>?|<[-=.]+|:::+)/],
	["number", /^-?\d+(?:\.\d+)?/],
	["keyword", /^(?:flowchart|graph|sequenceDiagram|treeView-beta|title|section|participant|actor|subgraph|end|classDef|direction|note|loop|alt|else|style|state|class|component|axis|bar|line|task|service|commit)\b/i],
];

function codeExtensions(cm: Cm6Runtime, guide: () => SyntaxGuide | null, onChange: () => void) {
	const { EditorView, Decoration, WidgetType, keymap, lineNumbers } = cm.view;
	const { StateEffect, StateField } = cm.state;
	const error = StateEffect.define<number | null>();
	const refreshGuide = StateEffect.define<null>();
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
		const hint = guide()?.lineHints.find(item => item.pattern.test(line.text))?.text;
		if (hint) ranges.push(Decoration.widget({ widget: new Ghost(hint), side: 1 }).range(line.to));
		return Decoration.set(ranges, true);
	}
	const language = cm.language.StreamLanguage.define({
		token(stream) {
			for (const [name, pattern] of tokens) if (stream.match(pattern)) return name;
			stream.next();
			return null;
		},
	});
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
			const text = view.state.sliceDoc(from, to);
			for (const match of text.matchAll(tokenPattern)) {
				const name = tokens.find(([, pattern]) => pattern.test(match[0]))?.[0];
				const start = from + (match.index ?? 0);
				marks.push(Decoration.mark({ class: "pg-code-" + name }).range(start, start + match[0].length));
			}
		}
		return Decoration.set(marks);
	}
	const tokenPattern = new RegExp(tokens.map(([, re]) => re.source.slice(1)).join("|"), "gim");
	const completion = cm.autocomplete.autocompletion({
		override: [context => {
			const word = context.matchBefore(/[\w-]*/);
			if (!context.explicit && !word?.text) return null;
			const current = guide();
			if (!current) return null;
			return {
				from: word?.from ?? context.pos,
				options: current.snippets.map(entry => ({
					label: entry.keyword, detail: entry.label, apply: cm.autocomplete.snippet(entry.code.trimStart()),
				})),
			};
		}],
	});
	const extensions: Extension[] = [
		lineNumbers(), language, highlights, errorField, decorations, completion,
		cm.commands.history(),
		keymap.of([
			{ key: "Mod-z", run: cm.commands.undo, shift: cm.commands.redo, preventDefault: true },
			{ key: "Ctrl-y", run: cm.commands.redo, preventDefault: true },
			...cm.commands.defaultKeymap.filter(binding => !/^(Mod|Ctrl|Cmd)-(s|\/)$/i.test(binding.key ?? "")),
		]),
		EditorView.contentAttributes.of({ "aria-label": t("Mermaid 源码"), spellcheck: "false" }),
		EditorView.updateListener.of(update => { if (update.docChanged) onChange(); }),
	];
	return { extensions, error, refreshGuide };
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
	const changed = () => { if (!syncing) options.onChange(); };
	if (cm) {
		try {
			config = codeExtensions(cm, () => guide, changed);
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
		root.append(area);
	}
	const read = () => view?.state.doc.toString() ?? area?.value ?? "";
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
		getValue() {
			const text = read();
			if (text === normalize(original)) return original;
			return original.includes("\r\n") ? text.replace(/\n/g, "\r\n") : text;
		},
		setValue(text, opts) {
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
			let from = view?.state.selection.main.from ?? area?.selectionStart ?? 0;
			let to = view?.state.selection.main.to ?? area?.selectionEnd ?? from;
			if (opts?.asLine && from === to) {
				const source = read();
				// An untouched CM view starts at offset zero. Don't insert above the diagram header.
				if (from === 0 && source.trim()) from = to = source.length;
				if (from > 0 && source[from - 1] !== "\n") code = "\n" + code;
				if (to < source.length && source[to] !== "\n") code += "\n";
			}
			const { text, selection } = expandSnippet(code);
			const anchor = from + selection.from;
			const head = from + selection.to;
			if (view) {
				view.dispatch({ changes: { from, to, insert: text }, selection: { anchor, head }, scrollIntoView: true });
			} else if (area) {
				area.setRangeText(text, from, to);
				area.setSelectionRange(anchor, head);
				changed();
			}
			this.focus();
		},
		scrollToLine(number) {
			const { index, from, to } = lineAt(read(), number);
			this.focus();
			if (view) view.dispatch({ selection: { anchor: from, head: to }, scrollIntoView: true });
			if (area) {
				area.setSelectionRange(from, to);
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
			area?.removeEventListener("input", changed);
			view?.destroy();
			root.remove();
		},
	};
}
