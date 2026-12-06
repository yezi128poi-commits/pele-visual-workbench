import { type DecorationSet, Decoration, EditorView, ViewPlugin, WidgetType, type ViewUpdate } from "@codemirror/view";
import { RangeSetBuilder } from "@codemirror/state";
import { setIcon } from "obsidian";
import { t } from "./i18n";
import { NEWLINE, allBlocks } from "./blocks";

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
		const btn = pencil("pg-block-edit");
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

function pencil(cls: string): HTMLButtonElement {
	const btn = createEl("button", { cls, attr: { "aria-label": t("编辑这个图表"), title: t("编辑这个图表") } });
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

function buildDecorations(view: EditorView, onEdit: OpenAt): DecorationSet {
	const builder = new RangeSetBuilder<Decoration>();
	if (isLivePreview(view)) return builder.finish();
	const doc = view.state.doc;
	const lines = doc.toString().split(NEWLINE);
	for (const block of allBlocks(lines)) {
		const after = doc.line(Math.min(block.closeLine + 2, doc.lines));
		builder.add(after.from, after.from, Decoration.widget({ widget: new EditWidget(onEdit, block.openLine), side: -1 }));
	}
	return builder.finish();
}

export function blockEditExtension(onEdit: OpenAt) {
	return ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;
			private observer: MutationObserver;
			private timer = 0;
			private destroyed = false;
			private livePreview: boolean;

			constructor(private readonly view: EditorView) {
				this.livePreview = isLivePreview(view);
				this.decorations = buildDecorations(view, onEdit);
				this.observer = new MutationObserver(() => this.onDomChange());
				this.observer.observe(view.dom, { childList: true, subtree: true });
				// 阅读/源码/Live Preview 切换改的是外层 class，不在 view.dom 的 childList 里。
				const shell = view.dom.closest(".markdown-source-view");
				if (shell) this.observer.observe(shell, { attributes: true, attributeFilter: ["class"] });
				this.attachEmbeds();
			}

			update(update: ViewUpdate): void {
				const modeChanged = this.syncMode();
				if (modeChanged || update.docChanged || update.viewportChanged) {
					if (!modeChanged) this.decorations = buildDecorations(update.view, onEdit);
					this.schedule();
				}
			}

			destroy(): void {
				this.destroyed = true;
				this.observer.disconnect();
				window.clearTimeout(this.timer);
				this.removeEmbedButtons();
			}

			private onDomChange(): void {
				// 观察器可能比 ViewPlugin.destroy 晚一拍到达；销毁后不再碰 DOM。
				if (this.destroyed) return;
				if (this.syncMode()) this.view.requestMeasure();
				this.schedule();
			}

			/** 模式切换后源码模式装饰要重建，Live Preview 的按钮要清掉。 */
			private syncMode(): boolean {
				const live = isLivePreview(this.view);
				if (live === this.livePreview) return false;
				this.livePreview = live;
				this.decorations = buildDecorations(this.view, onEdit);
				if (!live) this.removeEmbedButtons();
				return true;
			}

			private schedule(): void {
				if (this.destroyed) return;
				window.clearTimeout(this.timer);
				this.timer = window.setTimeout(() => this.attachEmbeds(), 80);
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
					const btn = pencil("pg-embed-edit");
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
					embed.appendChild(btn);
				}
			}
		},
		{ decorations: (plugin) => plugin.decorations },
	);
}
