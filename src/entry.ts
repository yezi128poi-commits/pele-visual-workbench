import { type DecorationSet, Decoration, EditorView, ViewPlugin, WidgetType, type ViewUpdate } from "@codemirror/view";
import { RangeSetBuilder } from "@codemirror/state";
import { setIcon } from "obsidian";
import { t } from "./i18n";
import { blockRanges, type BlockRange } from "./blocks";

const MERMAID_EMBED = ".cm-embed-block.cm-lang-mermaid";

/**
 * Edit buttons for Mermaid blocks in the editor.
 *
 * - Live Preview: Obsidian replaces the fenced block with a rendered widget; we
 *   append a pencil to that widget. A decoration inside the replaced range would
 *   make Obsidian fall back to raw source, so none is added there.
 * - Source mode: a widget on the line after the closing fence.
 *
 * Both resolve the block position at click time, so a stale button never opens
 * the wrong block after lines above it were added or removed.
 */
type OpenAt = (line: number, view: EditorView) => void;

class EditWidget extends WidgetType {
	constructor(
		private readonly onEdit: OpenAt,
		private readonly openLine: number,
	) {
		super();
	}

	eq(other: EditWidget): boolean {
		return other.openLine === this.openLine;
	}

	toDOM(view: EditorView): HTMLElement {
		const btn = pencil(view.dom.ownerDocument, "pg-block-edit");
		btn.addEventListener("click", (event) => {
			event.preventDefault();
			event.stopPropagation();
			try {
				// The widget sits right after the closing fence; the line above is inside the block.
				const pos = view.posAtDOM(btn);
				this.onEdit(Math.max(0, view.state.doc.lineAt(pos).number - 2), view);
			} catch {
				/* widget detached between render and click */
			}
		});
		return btn;
	}

	ignoreEvent(): boolean {
		return true;
	}
}

function pencil(doc: Document, cls: string): HTMLButtonElement {
	const btn = doc.createElement("button");
	btn.className = cls;
	btn.title = t("编辑这个图表");
	btn.setAttribute("aria-label", btn.title);
	setIcon(btn, "pencil");
	btn.addEventListener("mousedown", (event) => {
		event.preventDefault();
		event.stopPropagation();
	});
	return btn;
}

function isLivePreview(view: EditorView): boolean {
	return view.dom.closest(".markdown-source-view")?.classList.contains("is-live-preview") ?? false;
}

export function blockEditExtension(onEdit: OpenAt) {
	return ViewPlugin.fromClass(
		class {
			decorations: DecorationSet = Decoration.none;
			private ranges: BlockRange[] | null = null;
			private readonly observer: MutationObserver;
			private readonly embedButtons = new WeakSet<Node>();
			private readonly win: Window & typeof globalThis;
			private timer: number | undefined;
			private destroyed = false;
			private livePreview: boolean;

			constructor(private readonly view: EditorView) {
				this.win = view.dom.ownerDocument.defaultView ?? window;
				this.livePreview = isLivePreview(view);
				this.rebuildDecorations();
				this.observer = new this.win.MutationObserver((records) => this.onDomChange(records));
				this.observer.observe(view.dom, { childList: true, subtree: true });
				// 阅读/源码/Live Preview 切换改的是外层 class，不在 view.dom 的 childList 里。
				const shell = view.dom.closest(".markdown-source-view");
				if (shell) this.observer.observe(shell, { attributes: true, attributeFilter: ["class"] });
				this.attachEmbeds();
			}

			update(update: ViewUpdate): void {
				if (update.docChanged) this.ranges = null;
				const modeChanged = this.syncMode();
				if (update.docChanged && !modeChanged && !this.livePreview) this.rebuildDecorations();
				if (this.livePreview && (modeChanged || update.docChanged || update.viewportChanged)) {
					this.schedule();
				}
			}

			private rebuildDecorations(): void {
				if (this.livePreview) {
					this.decorations = Decoration.none;
					return;
				}
				const doc = this.view.state.doc;
				this.ranges ??= Array.from(blockRanges((from) => from < doc.lines ? doc.iterLines(from + 1) : [][Symbol.iterator]()));
				const builder = new RangeSetBuilder<Decoration>();
				for (const block of this.ranges) {
					const after = doc.line(Math.min(block.closeLine + 2, doc.lines));
					builder.add(after.from, after.from, Decoration.widget({ widget: new EditWidget(onEdit, block.openLine), side: -1 }));
				}
				this.decorations = builder.finish();
			}

			destroy(): void {
				this.destroyed = true;
				this.observer.disconnect();
				this.win.clearTimeout(this.timer);
				this.removeEmbedButtons();
			}

			private onDomChange(records: MutationRecord[]): void {
				if (this.destroyed || records.every((record) => this.isOwnButtonChange(record))) return;
				// A shell class can change without a CodeMirror transaction or a new viewport.
				if (this.syncMode()) this.view.dispatch({});
				if (this.livePreview) this.schedule();
			}

			private isOwnButtonChange(record: MutationRecord): boolean {
				// In Live Preview an external removal can mean Obsidian is replacing the embed.
				return record.type === "childList"
					&& Array.from(record.addedNodes).every((node) => this.embedButtons.has(node))
					&& Array.from(record.removedNodes).every((node) => !this.livePreview && this.embedButtons.has(node));
			}

			/** 模式切换后源码模式装饰要重建，Live Preview 的按钮要清掉。 */
			private syncMode(): boolean {
				const live = isLivePreview(this.view);
				if (live === this.livePreview) return false;
				this.livePreview = live;
				this.rebuildDecorations();
				if (!live) {
					this.win.clearTimeout(this.timer);
					this.timer = undefined;
					this.removeEmbedButtons();
				}
				return true;
			}

			private schedule(): void {
				if (this.destroyed) return;
				this.win.clearTimeout(this.timer);
				this.timer = this.win.setTimeout(() => {
					this.timer = undefined;
					this.attachEmbeds();
				}, 80);
			}

			private removeEmbedButtons(): void {
				for (const btn of Array.from(this.view.dom.querySelectorAll(".pg-embed-edit"))) btn.remove();
			}

			private attachEmbeds(): void {
				if (this.destroyed) return;
				if (!isLivePreview(this.view)) {
					this.removeEmbedButtons();
					return;
				}
				for (const embed of Array.from(this.view.dom.querySelectorAll<HTMLElement>(MERMAID_EMBED))) {
					if (embed.querySelector(":scope > .pg-embed-edit")) continue;
					const btn = pencil(embed.ownerDocument, "pg-embed-edit");
					btn.addEventListener("click", (event) => {
						event.preventDefault();
						event.stopPropagation();
						try {
							const line = this.view.state.doc.lineAt(this.view.posAtDOM(embed)).number - 1;
							onEdit(line, this.view);
						} catch {
							/* widget detached between render and click */
						}
					});
					this.embedButtons.add(btn);
					embed.appendChild(btn);
				}
			}
		},
		{ decorations: (plugin) => plugin.decorations },
	);
}
