import type { Extension } from "@codemirror/state";
import type { Command, EditorView, KeyBinding } from "@codemirror/view";

interface StringStream {
	match(pattern: RegExp): RegExpMatchArray | null;
	next(): string | undefined;
}

interface LanguageModule {
	StreamLanguage: { define(spec: { token(stream: StringStream): string | null }): Extension };
}

interface CommandsModule {
	history(): Extension;
	defaultKeymap: readonly KeyBinding[];
	undo: Command;
	redo: Command;
}

interface CompletionContext {
	explicit: boolean;
	pos: number;
	matchBefore(pattern: RegExp): { from: number; text: string } | null;
}

interface CompletionModule {
	autocompletion(config: { override: Array<(context: CompletionContext) => {
		from: number;
		options: Array<{ label: string; detail: string; apply: ReturnType<CompletionModule["snippet"]> }>;
	} | null> }): Extension;
	snippet(text: string): (view: EditorView, completion: unknown, from: number, to: number) => void;
	closeCompletion?: Command;
}

export interface Cm6Runtime {
	state: typeof import("@codemirror/state");
	view: typeof import("@codemirror/view");
	language: LanguageModule;
	commands: CommandsModule;
	autocomplete: CompletionModule;
}

/** Keep literal CJS requests inside the plugin loader. Optional packages have no npm types here. */
export function loadCm6Runtime(): Cm6Runtime | null {
	let state: Cm6Runtime["state"];
	let view: Cm6Runtime["view"];
	let language: LanguageModule;
	let commands: CommandsModule;
	let autocomplete: CompletionModule;
	try {
		state = require("@codemirror/state");
	} catch { return null; }
	try {
		view = require("@codemirror/view");
	} catch { return null; }
	try {
		language = require("@codemirror/language");
	} catch { return null; }
	try {
		commands = require("@codemirror/commands");
	} catch { return null; }
	try {
		autocomplete = require("@codemirror/autocomplete");
	} catch { return null; }
	if (!commands?.undo || !commands.redo || !autocomplete?.snippet || !view?.EditorView ||
		!state?.EditorState || !language?.StreamLanguage) return null;
	return { state, view, language, commands, autocomplete };
}
