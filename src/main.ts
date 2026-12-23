import { MarkdownRenderer, MarkdownView, Notice, Plugin, TFile, type Editor, type MarkdownPostProcessorContext } from "obsidian";
import type { EditorView } from "@codemirror/view";
import { FlowEditorModal } from "./editor/modal";
import type { Pele } from "./editor/canvas";
import { TemplatesModal } from "./templatesModal";
import { DEFAULT_SETTINGS, PeleSettingTab, type PeleEditorSettings } from "./settings";
import { setLang, t } from "./i18n";
import { blockEditExtension } from "./entry";
import { NEWLINE, allBlocks, findBlockAt } from "./blocks";
import { capabilityFor } from "./editCapability";
import { SourceModal } from "./sourceModal";
import { DataEditorModal } from "./dataEditors";
import { BuilderModal, builderForKind } from "./builderModal";
import { MindmapModal } from "./mindmapModal";
import { JourneyModal } from "./journeyModal";
import { WardleyModal } from "./wardleyModal";
import { KanbanModal } from "./kanbanModal";
import { TimelineModal } from "./timelineModal";
import { GanttModal } from "./ganttModal";
import { MindmapMultiRootError, MindmapUnsupportedError } from "./mindmapModel";
import { readBlock, undoLast, writeBlock, type BlockTarget } from "./writeback";
import type { SaveOutcome } from "./editSession";
import { missingPeleMethods } from "./contract";
import { applyAppearance, disposeAppearance, isAppearanceScope, skinIdOf } from "./appearance";
import { cleanSeriesPreset, normalizeHex, type ColorSeriesPreset } from "./colorSeries";
import { clearToasts } from "./toast";
import { disableLegacyPlugin, loadSettingsData } from "./migration";

declare global {
	interface Window {
		pele?: Pele;
		loadMermaid?: () => Promise<unknown>;
	}
}

export default class PeleEditorPlugin extends Plugin {
	private pelePromise: Promise<Pele | null> | null = null;
	settings: PeleEditorSettings = { ...DEFAULT_SETTINGS };

	async onload(): Promise<void> {
		// 0.20.0 插件 id 从 pele-editor 改为 pele-visual-workbench：新目录第一次启动时
		// 读旧目录的 data.json 带入设置；笔记里的 %% pele-editor appearance 标记不迁移。
		const loaded = await loadSettingsData(this);
		const rawData = loaded.data as (Partial<PeleEditorSettings> & { realtime?: unknown }) | null;
		const { realtime: _legacyRealtime, ...cleanData } = rawData ?? {};
		void _legacyRealtime;
		const data = cleanData as Partial<PeleEditorSettings>;
		this.settings = {
			...DEFAULT_SETTINGS,
			...data,
			appearance: { ...DEFAULT_SETTINGS.appearance, ...(data?.appearance ?? {}) },
		};
		this.settings.appearance.skin = skinIdOf(this.settings.appearance.skin);
		this.settings.appearance.scope = isAppearanceScope(this.settings.appearance.scope) ? this.settings.appearance.scope : "app";
		this.settings.appearance.syncEditor = data?.appearance?.syncEditor === true;
		const scale = Number(this.settings.exportScale);
		this.settings.exportScale = scale === 1 || scale === 2 || scale === 4 ? scale : 3;
		const background = this.settings.exportBackground;
		this.settings.exportBackground = background === "white" || background === "transparent" ? background : "skin";
		this.settings.colorPresets = (Array.isArray(data?.colorPresets) ? data.colorPresets : []).filter(
			(p): p is NonNullable<typeof p> => Boolean(p && typeof p.id === "string" && typeof p.name === "string" && normalizeHex(p.color)),
		);
		this.settings.seriesPresets = (Array.isArray(data?.seriesPresets) ? data.seriesPresets : [])
			.map(cleanSeriesPreset)
			.filter((p): p is ColorSeriesPreset => p !== null);
		setLang(this.settings.lang);
		if (loaded.migrated) {
			await this.saveData(this.settings);
			new Notice(t("已从旧版 Pele 结构编辑器带入设置。"));
		}
		if (await disableLegacyPlugin(this.app)) {
			new Notice(t("已停用旧版 pele-editor，避免两个入口同时生效。"));
		}
		applyAppearance(this.settings.appearance);
		this.addSettingTab(new PeleSettingTab(this.app, this));
		// 代码块内的铅笔按钮和「插入 Mermaid 模板」已经覆盖日常入口；
		// 「编辑光标所在 Mermaid 图」要求先把光标放进 md 再点侧栏，属于重复入口，0.12.5 移除。
		this.addRibbonIcon("layout-template", t("插入 Mermaid 模板"), () => void this.openTemplatesAtCursor());

		this.addCommand({
			id: "edit-mermaid-structure",
			name: t("编辑 Mermaid 结构"),
			editorCallback: () => void this.openAtCursor(),
		});
		this.addCommand({
			id: "insert-mermaid-template",
			name: t("插入 Mermaid 模板…"),
			editorCallback: (editor) => void this.openTemplates(editor),
		});
		this.addCommand({
			id: "undo-last-structure-edit",
			name: t("撤销上一次结构编辑"),
			callback: () => {
				const file = this.app.workspace.getActiveFile();
				if (file) void undoLast(this.app, file);
			},
		});
		this.addCommand({
			id: "toggle-language",
			name: "切换界面语言（中文 / English）",
			callback: () => void this.toggleLanguage(),
		});

		this.registerEditorExtension(blockEditExtension((line, view) => void this.openAtEditorLine(line, view)));
		this.registerMarkdownPostProcessor((el, ctx) => this.decorateReadingView(el, ctx));
		this.registerEvent(
			this.app.workspace.on("editor-menu", (menu, editor) => {
				if (!findBlockAt(editor.getValue().split(NEWLINE), editor.getCursor().line)) return;
				menu.addItem((item) =>
					item.setTitle(t("在 Pele 可视化工作台中打开")).setIcon("workflow").onClick(() => void this.openAtCursor()),
				);
			}),
		);
	}

	onunload(): void {
		this.pelePromise = null;
		disposeAppearance();
		clearToasts();
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	/* ------------------------------ entry points ------------------------------ */

	private activeMarkdown(): { file: TFile; editor: Editor } | null {
		const view = this.app.workspace.getActiveViewOfType(MarkdownView);
		return view?.file ? { file: view.file, editor: view.editor } : null;
	}

	/**
	 * A pencil click must resolve the pane it belongs to, not whatever pane is
	 * active. Pencil mousedown is intercepted so Obsidian never focuses its leaf;
	 * in a split this used to open (and save to) the other pane.
	 */
	private markdownForEditor(view: EditorView): MarkdownView | null {
		for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
			const md = leaf.view;
			if (md instanceof MarkdownView && md.containerEl.contains(view.dom)) return md;
		}
		return this.app.workspace.getActiveViewOfType(MarkdownView);
	}

	private async openAtEditorLine(line: number, view: EditorView): Promise<void> {
		const md = this.markdownForEditor(view);
		if (!md?.file) {
			new Notice(t("找不到正在编辑的笔记，请先点一下笔记正文再试。"));
			return;
		}
		await this.openAtLine(line, { file: md.file, editor: md.editor });
	}

	private async openAtCursor(): Promise<void> {
		const active = this.activeMarkdown();
		if (!active) {
			new Notice(t("先在笔记里打开一个 Mermaid 代码块"));
			return;
		}
		await this.openAtLine(active.editor.getCursor().line, active);
	}

	/** `line` is 0-based and may be anywhere inside the block (fence lines included). */
	private async openAtLine(line: number, active = this.activeMarkdown()): Promise<void> {
		if (!active) {
			new Notice(t("找不到正在编辑的笔记，请先点一下笔记正文再试。"));
			return;
		}
		const lines = active.editor.getValue().split(NEWLINE);
		const block = findBlockAt(lines, line);
		if (!block) {
			new Notice(t("光标不在 Mermaid 代码块内"));
			return;
		}
		const index = allBlocks(lines).findIndex((b) => b.openLine === block.openLine);
		await this.openBlock(active.file, index);
	}

	/** Reading view: the section tells us where the block starts in the file. */
	private decorateReadingView(el: HTMLElement, ctx: MarkdownPostProcessorContext): void {
		const targets = el.hasClass("mermaid") ? [el] : Array.from(el.querySelectorAll<HTMLElement>(".mermaid"));
		for (const target of targets) {
			if (target.querySelector(".pg-edit-badge")) continue;
			const badge = target.createEl("button", { cls: "pg-edit-badge", attr: { "aria-label": t("在 Pele 可视化工作台中打开") } });
			badge.setText(t("编辑"));
			badge.addEventListener("click", (event) => {
				event.preventDefault();
				event.stopPropagation();
				const info = ctx.getSectionInfo(target);
				const file = this.app.vault.getAbstractFileByPath(ctx.sourcePath);
				if (!info || !(file instanceof TFile)) {
					new Notice(t("找不到这个图表对应的代码块。"));
					return;
				}
				const lines = info.text.split(NEWLINE);
				const index = allBlocks(lines).findIndex((b) => b.openLine >= info.lineStart && b.openLine <= info.lineEnd);
				if (index !== -1) void this.openBlock(file, index);
			});
		}
	}
	/** Open the right editor for block `index` of `file`. All entry points end here. */
	private async openBlock(file: TFile, index: number): Promise<void> {
		const source = await readBlock(this.app, file, index);
		if (source === null) {
			new Notice(t("找不到这个图表对应的代码块。"));
			return;
		}
		const pele = await this.loadPele();
		if (!pele) {
			new Notice(t("当前 Obsidian 没有 Pele 渲染器（需要 1.15+）"));
			return;
		}
		const target: BlockTarget = { file, index, original: source };
		const save = (next: string): Promise<SaveOutcome> => writeBlock(this.app, target, next);
		const cap = capabilityFor(source);
		const firstLine = source.split(NEWLINE).find((line) => line.trim() && !line.trim().startsWith("%%")) ?? "";
		const chip = cap.kind ?? (firstLine.trim().split(/\s+/)[0] || undefined);
		const openSource = (next: string, baseline: string = source): void => {
			new SourceModal({
				app: this.app,
				source: next,
				baseline,
				pele,
				chip,
				onSave: (value) => save(value),
				exportFolder: this.settings.exportFolder,
				exportName: file.basename,
				exportScale: this.settings.exportScale,
				exportBackground: this.settings.exportBackground,
				sizeRatio: { width: this.settings.modalWidthRatio, height: this.settings.modalHeightRatio },
				onResize: (width, height) => {
					this.settings.modalWidthRatio = width;
					this.settings.modalHeightRatio = height;
					void this.saveSettings();
				},
			}).open();
		};
		if (cap.editor === "flowchart") {
			new FlowEditorModal({
				app: this.app,
				source,
				pele,
				onSave: save,
				safety: cap.safety,
				unknown: cap.unknown,
				reason: cap.reason,
				onOpenSource: (draft) => openSource(draft),
				exportFolder: this.settings.exportFolder,
				exportName: file.basename,
				exportScale: this.settings.exportScale,
				exportBackground: this.settings.exportBackground,
				presets: { colorPresets: this.settings.colorPresets, seriesPresets: this.settings.seriesPresets },
				onPresetsChanged: (colorPresets, seriesPresets) => {
					this.settings.colorPresets = colorPresets;
					this.settings.seriesPresets = seriesPresets;
					void this.saveSettings();
				},
				sizeRatio: { width: this.settings.modalWidthRatio, height: this.settings.modalHeightRatio },
				onResize: (width, height) => {
					this.settings.modalWidthRatio = width;
					this.settings.modalHeightRatio = height;
					void this.saveSettings();
				},
			}).open();
			return;
		}
		if (cap.editor === "mindmap") {
			try {
				new MindmapModal({
					app: this.app,
					source,
					pele,
					onSave: save,
					exportFolder: this.settings.exportFolder,
					exportName: file.basename,
					exportScale: this.settings.exportScale,
					exportBackground: this.settings.exportBackground,
					sizeRatio: { width: this.settings.modalWidthRatio, height: this.settings.modalHeightRatio },
					onResize: (width, height) => {
						this.settings.modalWidthRatio = width;
						this.settings.modalHeightRatio = height;
						void this.saveSettings();
					},
				}).open();
			} catch (error) {
				if (error instanceof MindmapMultiRootError) {
					new Notice(t("这个思维导图有多个顶层节点，暂不支持结构化编辑，请直接编辑源码。"));
					openSource(source);
					return;
				}
				if (error instanceof MindmapUnsupportedError) {
					new Notice(error.reason);
					openSource(source);
					return;
				}
				throw error;
			}
			return;
		}
		if (cap.editor === "journey") {
			try {
				new JourneyModal({
					app: this.app,
					source,
					pele,
					onSave: (next) => save(next),
					exportFolder: this.settings.exportFolder,
					exportName: file.basename,
					exportScale: this.settings.exportScale,
					exportBackground: this.settings.exportBackground,
					sizeRatio: { width: this.settings.modalWidthRatio, height: this.settings.modalHeightRatio },
					onResize: (width, height) => {
						this.settings.modalWidthRatio = width;
						this.settings.modalHeightRatio = height;
						void this.saveSettings();
					},
				}).open();
			} catch (error) {
				new Notice(error instanceof Error ? error.message : String(error));
				openSource(source);
			}
			return;
		}
		if (cap.editor === "wardley") {
			try {
				new WardleyModal({
					app: this.app,
					source,
					pele,
					onSave: (next) => save(next),
					exportFolder: this.settings.exportFolder,
					exportName: file.basename,
					exportScale: this.settings.exportScale,
					exportBackground: this.settings.exportBackground,
					sizeRatio: { width: this.settings.modalWidthRatio, height: this.settings.modalHeightRatio },
					onResize: (width, height) => {
						this.settings.modalWidthRatio = width;
						this.settings.modalHeightRatio = height;
						void this.saveSettings();
					},
				}).open();
			} catch (error) {
				new Notice(error instanceof Error ? error.message : String(error));
				openSource(source);
			}
			return;
		}
		if (cap.editor === "kanban" || cap.editor === "timeline" || cap.editor === "gantt") {
			try {
				const StructureModal = cap.editor === "gantt" ? GanttModal : cap.editor === "timeline" ? TimelineModal : KanbanModal;
				new StructureModal({
					app: this.app,
					source,
					pele,
					onSave: (next) => save(next),
					exportFolder: this.settings.exportFolder,
					exportName: file.basename,
					exportScale: this.settings.exportScale,
					exportBackground: this.settings.exportBackground,
					sizeRatio: { width: this.settings.modalWidthRatio, height: this.settings.modalHeightRatio },
					onResize: (width, height) => {
						this.settings.modalWidthRatio = width;
						this.settings.modalHeightRatio = height;
						void this.saveSettings();
					},
				}).open();
			} catch (error) {
				new Notice(error instanceof Error ? error.message : String(error));
				openSource(source);
			}
			return;
		}
		if (cap.editor === "builder" && cap.kind) {
			const spec = builderForKind(cap.kind);
			if (spec) {
				new BuilderModal({
					app: this.app,
					spec,
					source,
					pele,
					onSave: (next) => save(next),
					exportFolder: this.settings.exportFolder,
					exportName: file.basename,
					exportScale: this.settings.exportScale,
					exportBackground: this.settings.exportBackground,
					sizeRatio: { width: this.settings.modalWidthRatio, height: this.settings.modalHeightRatio },
					onResize: (width, height) => {
						this.settings.modalWidthRatio = width;
						this.settings.modalHeightRatio = height;
						void this.saveSettings();
					},
				}).open();
				return;
			}
		}
		if (cap.editor === "data") {
			new DataEditorModal({
				app: this.app,
				source,
				pele,
				onSave: (next) => save(next),
				exportFolder: this.settings.exportFolder,
				exportName: file.basename,
				exportScale: this.settings.exportScale,
				exportBackground: this.settings.exportBackground,
				sizeRatio: { width: this.settings.modalWidthRatio, height: this.settings.modalHeightRatio },
				onResize: (width, height) => {
					this.settings.modalWidthRatio = width;
					this.settings.modalHeightRatio = height;
					void this.saveSettings();
				},
			}).open();
			return;
		}
		if (cap.safety === "partial" && cap.reason) new Notice(t(cap.reason));
		openSource(source);
	}

	/* -------------------------------- templates ------------------------------- */

	private async openTemplatesAtCursor(): Promise<void> {
		const active = this.activeMarkdown();
		if (!active) {
			new Notice(t("先在笔记里打开一个 Mermaid 代码块"));
			return;
		}
		await this.openTemplates(active.editor);
	}

	private async openTemplates(editor: Editor): Promise<void> {
		const pele = await this.loadPele();
		new TemplatesModal(
			this.app,
			pele,
			(pick) => {
				const body = pick.source.replace(/\s+$/, "").split(NEWLINE);
				const cursor = editor.getCursor();
				const lead = cursor.ch > 0 || editor.getLine(cursor.line).trim() ? NEWLINE + NEWLINE : "";
				editor.replaceSelection([lead + "```mermaid", ...body, "```", ""].join(NEWLINE));
				new Notice(t("模板已插入到光标位置。"));
			},
			{
				sizeRatio: { width: this.settings.templateModalWidthRatio, height: this.settings.templateModalHeightRatio },
				onResize: (width, height) => {
					this.settings.templateModalWidthRatio = width;
					this.settings.templateModalHeightRatio = height;
					void this.saveSettings();
				},
			},
		).open();
	}

	private async toggleLanguage(): Promise<void> {
		this.settings.lang = this.settings.lang === "zh" ? "en" : "zh";
		setLang(this.settings.lang);
		await this.saveSettings();
		new Notice(this.settings.lang === "en" ? "Interface language: English (reload the plugin to update menus)" : "界面语言：中文（重新加载插件后菜单生效）");
	}

	/* ---------------------------------- Pele ---------------------------------- */

	private loadPele(): Promise<Pele | null> {
		if (!this.pelePromise) {
			this.pelePromise = this.bootPele().then((value) => {
				if (!value) {
					this.pelePromise = null;
					return null;
				}
				const gaps = missingPeleMethods(value);
				if (gaps.includes("render")) {
					new Notice(t("当前 Pele 缺少 render()，无法打开编辑器（需要 Obsidian 1.15+）"));
					this.pelePromise = null;
					return null;
				}
				if (gaps.length) {
					new Notice(t(`当前 Pele 缺少 ${gaps.join(" / ")}()：校验或支持判定会降级。`));
				}
				return value;
			});
		}
		return this.pelePromise;
	}

	/** Obsidian only exposes window.pele after a Mermaid block renders once. */
	private async bootPele(): Promise<Pele | null> {
		if (window.pele) return window.pele;
		try {
			await window.loadMermaid?.();
		} catch {
			/* fall through to the render probe */
		}
		if (window.pele) return window.pele;
		const host = document.body.createDiv();
		host.setCssStyles({ position: "fixed", left: "-9999px", top: "0", width: "8px", height: "8px", opacity: "0", pointerEvents: "none" });
		try {
			await MarkdownRenderer.render(this.app, ["```mermaid", "flowchart TB", "  A --> B", "```"].join(NEWLINE), host, "", this);
			for (let i = 0; i < 20 && !window.pele; i++) await new Promise((resolve) => window.setTimeout(resolve, 80));
		} catch {
			/* ignore */
		} finally {
			host.remove();
		}
		return window.pele ?? null;
	}
}
