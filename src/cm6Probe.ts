export type Cm6ModuleProbe = {
	requireAvailable: boolean;
	symbols: Record<string, boolean>;
	error?: string;
};

export type Cm6ProbeResult = Record<string, Cm6ModuleProbe>;
type ModuleLoader = (name: string) => Record<string, unknown>;

const SYMBOLS = {
	"@codemirror/view": ["EditorView", "Decoration", "ViewPlugin", "WidgetType", "lineNumbers", "keymap"],
	"@codemirror/state": ["EditorState", "StateField", "StateEffect", "EditorSelection", "RangeSetBuilder"],
	"@codemirror/language": ["LanguageSupport", "syntaxTree", "StreamLanguage"],
	"@codemirror/autocomplete": ["autocompletion", "CompletionContext", "snippet"],
	"@codemirror/commands": ["defaultKeymap", "history", "undo", "redo"],
} as const;

function resultFor(module: Record<string, unknown>, symbols: readonly string[]): Cm6ModuleProbe {
	return {
		requireAvailable: true,
		symbols: Object.fromEntries(symbols.map((symbol) => [symbol, symbol in module])),
	};
}

function errorResult(error: unknown, symbols: readonly string[]): Cm6ModuleProbe {
	return {
		requireAvailable: false,
		symbols: Object.fromEntries(symbols.map((symbol) => [symbol, false])),
		error: String(error instanceof Error ? error.message : error),
	};
}

/** Read-only inspection of CM6 exports from Obsidian's plugin CJS scope. */
export function probeCm6Exports(loadModule?: ModuleLoader): Cm6ProbeResult {
	const result: Cm6ProbeResult = {};
	try {
		const loaded = loadModule ? loadModule("@codemirror/view") : require("@codemirror/view");
		result["@codemirror/view"] = resultFor(loaded, SYMBOLS["@codemirror/view"]);
	} catch (error) {
		result["@codemirror/view"] = errorResult(error, SYMBOLS["@codemirror/view"]);
	}
	try {
		const loaded = loadModule ? loadModule("@codemirror/state") : require("@codemirror/state");
		result["@codemirror/state"] = resultFor(loaded, SYMBOLS["@codemirror/state"]);
	} catch (error) {
		result["@codemirror/state"] = errorResult(error, SYMBOLS["@codemirror/state"]);
	}
	try {
		const loaded = loadModule ? loadModule("@codemirror/language") : require("@codemirror/language");
		result["@codemirror/language"] = resultFor(loaded, SYMBOLS["@codemirror/language"]);
	} catch (error) {
		result["@codemirror/language"] = errorResult(error, SYMBOLS["@codemirror/language"]);
	}
	try {
		const loaded = loadModule ? loadModule("@codemirror/autocomplete") : require("@codemirror/autocomplete");
		result["@codemirror/autocomplete"] = resultFor(loaded, SYMBOLS["@codemirror/autocomplete"]);
	} catch (error) {
		result["@codemirror/autocomplete"] = errorResult(error, SYMBOLS["@codemirror/autocomplete"]);
	}
	try {
		const loaded = loadModule ? loadModule("@codemirror/commands") : require("@codemirror/commands");
		result["@codemirror/commands"] = resultFor(loaded, SYMBOLS["@codemirror/commands"]);
	} catch (error) {
		result["@codemirror/commands"] = errorResult(error, SYMBOLS["@codemirror/commands"]);
	}
	return result;
}
