import type { App } from "obsidian";
import { clearEditorAppearance, decorateEditorSkin } from "../appearance";
import { showExportMenu, type ExportDefaults, type ExportContext } from "../export";
import { DirtyCloseGuard } from "./dirtyClose";

interface EditorRuntimeOptions {
	app: App;
	modalEl: HTMLElement;
	closeNative: () => void;
	isDirty: () => boolean;
	save: () => Promise<boolean>;
	skin: { decorateOnOpen: boolean; clearOnClose: boolean };
}

/** Owns resources for one opening of a modal. */
export class EditorRuntime {
	readonly doc: Document;
	readonly win: Window;
	private readonly guard: DirtyCloseGuard;
	private readonly cleanups = new Set<() => void>();
	private previewTimer: number | null = null;
	private disposed = false;

	constructor(private readonly options: EditorRuntimeOptions) {
		this.doc = options.modalEl.ownerDocument;
		this.win = this.doc.defaultView ?? window;
		this.guard = new DirtyCloseGuard(
			options.app,
			options.isDirty,
			async () => !this.disposed && options.save(),
			() => {
				if (!this.disposed) options.closeNative();
			},
		);
		if (options.skin.decorateOnOpen) decorateEditorSkin(options.modalEl);
		const onKeyDown = (event: KeyboardEvent): void => {
			if (event.isComposing || event.defaultPrevented || event.altKey || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "s") return;
			event.preventDefault();
			event.stopPropagation();
			this.defer(() => {
				const active = this.doc.activeElement;
				if (
					active &&
					this.options.modalEl.contains(active) &&
					active.nodeType === 1 &&
					typeof (active as Element).matches === "function" &&
					(active as Element).closest("input, textarea, select, .cm-editor, [contenteditable=true]") &&
					typeof (active as HTMLElement).blur === "function"
				) {
					(active as HTMLElement).blur();
				}
				void this.options.save();
			});
		};
		options.modalEl.addEventListener("keydown", onKeyDown);
		this.onDispose(() => options.modalEl.removeEventListener("keydown", onKeyDown));
	}

	requestClose(): void {
		if (!this.disposed) this.guard.close();
	}

	closeAfterSave(): void {
		if (!this.disposed) this.guard.forceClose();
	}

	schedulePreview(delayMs: number, render: () => void): void {
		if (this.disposed) return;
		this.cancelPreview();
		this.previewTimer = this.win.setTimeout(() => {
			this.previewTimer = null;
			if (!this.disposed) render();
		}, delayMs);
	}

	cancelPreview(): void {
		if (this.previewTimer === null) return;
		this.win.clearTimeout(this.previewTimer);
		this.previewTimer = null;
	}

	defer(run: () => void): void {
		if (this.disposed) return;
		const timer = this.win.setTimeout(() => {
			release();
			if (!this.disposed) run();
		}, 0);
		const release = this.onDispose(() => this.win.clearTimeout(timer));
	}

	/** Release now or at dispose, whichever comes first. */
	onDispose(cleanup: () => void): () => void {
		if (this.disposed) {
			cleanup();
			return () => {};
		}
		const release = (): void => {
			if (this.cleanups.delete(release)) cleanup();
		};
		this.cleanups.add(release);
		return release;
	}

	dispose(): void {
		if (this.disposed) return;
		this.disposed = true;
		this.cancelPreview();
		if (this.options.skin.clearOnClose) clearEditorAppearance(this.options.modalEl);
		for (const release of this.cleanups) release();
	}

	openExportMenu(
		event: MouseEvent,
		getContext: () => Omit<ExportContext, "app" | "scopeEl">,
		defaults: ExportDefaults,
	): void {
		if (this.disposed) return;
		showExportMenu(event, { ...getContext(), app: this.options.app, scopeEl: this.options.modalEl }, defaults);
	}
}
