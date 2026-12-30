// Vitest-only minimal runtime shim. The npm `obsidian` package ships types only;
// tests that import modules using `obsidian` at runtime resolve here via vitest.config.ts.
import type { Editor, MarkdownViewModeType, TFile } from "obsidian";

export class MarkdownView {
	constructor(
		readonly file: Pick<TFile, "path">,
		readonly editor: Pick<Editor, "getValue" | "replaceRange" | "undo">,
		private readonly mode: MarkdownViewModeType = "source",
	) {}

	getMode(): MarkdownViewModeType {
		return this.mode;
	}
}

export class Notice {
	constructor(_message?: string) {}
}

export class Modal {
	constructor(public app?: unknown) {}
	// Real Obsidian Modal exposes a read-only `doc`; keep the stub faithful so a
	// subclass field named `doc` fails here instead of only in the host.
	get doc(): Document {
		return document;
	}
	open(): void {}
	close(): void {}
}

export class FuzzySuggestModal<_T> {
	constructor(public app?: unknown) {}
	setPlaceholder(_text: string): void {}
	open(): void {}
	close(): void {}
}

export class Menu {
	addItem(_callback: (item: Menu) => void): this { return this; }
	addSeparator(): this { return this; }
	showAtMouseEvent(_event: MouseEvent): void {}
}

export function normalizePath(path: string): string {
	return path.replace(/\\/g, "/").replace(/\/+/g, "/");
}

export function setIcon(_el: HTMLElement, _name: string): void {}
