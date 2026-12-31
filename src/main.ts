import { Component, MarkdownRenderer, MarkdownView, Notice, Plugin, TFile, setTooltip, type Command, type Editor, type MarkdownPostProcessorContext } from "obsidian";
import type { EditorView } from "@codemirror/view";
import type { Pele } from "./pele";
import { TemplatesModal } from "./templatesModal";
import { DEFAULT_SETTINGS, PeleSettingTab, type PeleEditorSettings } from "./settings";
import { setLang, t, type Lang } from "./i18n";
import { blockEditExtension } from "./entry";
import { NEWLINE, allBlocks, findBlockAt } from "./blocks";
import { openBlockEditor } from "./editorRegistry";
import { clearWriteJournal, readBlock, undoLast, writeBlock, type BlockTarget } from "./writeback";
import { missingPeleMethods } from "./contract";
import { applyAppearance, disposeAppearance, isAppearanceScope, skinIdOf } from "./appearance";
import { cleanSeriesPreset, normalizeHex, type ColorSeriesPreset } from "./colorSeries";
import { clearToasts } from "./toast";
import { disableLegacyPlugin, loadSettingsData } from "./migration";
import { probeCm6Exports, type Cm6ProbeResult } from "./cm6Probe";

declare global {
	interface Window {
		pele?: Pele;
		loadMermaid?: () => Promise<unknown>;
	}
}

export default class PeleEditorPlugin extends Plugin {
	probeCm6Exports(): Cm6ProbeResult {
		return probeCm6Exports();
	}

	private pelePromise: Promise<Pele | null> | null = null;
	private languageCommands: Array<{ command: Command; name: () => string }> = [];
	private templateRibbon: HTMLElement | null = null;
	private settingsTab: PeleSettingTab | null = null;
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
		this.settingsTab = new PeleSettingTab(this.app, this);
		this.addSettingTab(this.settingsTab);
		// 代码块内的铅笔按钮和「插入 Mermaid 模板」已经覆盖日常入口；
		// 「编辑光标所在 Mermaid 图」要求先把光标放进 md 再点侧栏，属于重复入口，0.12.5 移除。
		this.templateRibbon = this.addRibbonIcon("layout-template", t("插入 Mermaid 模板"), () => void this.openTemplatesAtCursor());

		this.addLocalizedCommand(() => t("编辑 Mermaid 结构"), {
			id: "edit-mermaid-structure",
			editorCallback: () => void this.openAtCursor(),
		});
		this.addLocalizedCommand(() => t("插入 Mermaid 模板…"), {
			id: "insert-mermaid-template",
			editorCallback: (editor) => void this.openTemplates(editor),
		});
		this.addLocalizedCommand(() => t("撤销上一次结构编辑"), {
			id: "undo-last-structure-edit",
			callback: () => {
				const file = this.app.workspace.getActiveFile();
				if (file) void undoLast(this.app, file);
			},
		});
		this.addLocalizedCommand(() => t("切换界面语言（中文 / English）"), {
			id: "toggle-language",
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
		clearWriteJournal();
		disposeAppearance();
		clearToasts();
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	private addLocalizedCommand(name: () => string, options: Omit<Command, "name">): void {
		const command = this.addCommand({ ...options, name: name() });
		this.languageCommands.push({ command, name });
	}

	async changeLanguage(lang: Lang): Promise<void> {
		this.settings.lang = lang;
		setLang(lang);
		for (const { command, name } of this.languageCommands) {
			command.name = `${this.manifest.name}: ${name()}`;
		}
		if (this.templateRibbon) setTooltip(this.templateRibbon, t("插入 Mermaid 模板"), { placement: "right" });
		this.app.workspace.iterateAllLeaves(({ view }) => {
			view.containerEl.querySelectorAll(".pg-edit-badge").forEach((badge) => {
				badge.setAttribute("aria-label", t("在 Pele 可视化工作台中打开"));
				badge.textContent = t("编辑");
			});
			view.containerEl.querySelectorAll<HTMLElement>(".pg-block-edit, .pg-embed-edit").forEach((button) => {
				button.title = t("编辑这个图表");
				button.setAttribute("aria-label", button.title);
			});
		});
		if (this.settingsTab?.containerEl.isConnected) this.settingsTab.display();
		await this.saveSettings();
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
		await this.openBlock(active.file, index, active.editor);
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
	private async openBlock(file: TFile, index: number, editor?: Editor): Promise<void> {
		const source = await readBlock(this.app, file, index, editor);
		if (source === null) {
			new Notice(t("找不到这个图表对应的代码块。"));
			return;
		}
		const pele = await this.loadPele();
		if (!pele) {
			new Notice(t("当前 Obsidian 没有 Pele 渲染器（需要 1.15+）"));
			return;
		}
		const target: BlockTarget = { file, index, original: source, editor };
		openBlockEditor({
			app: this.app,
			source,
			pele,
			onSave: (next) => writeBlock(this.app, target, next),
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
		}, {
			presets: { colorPresets: this.settings.colorPresets, seriesPresets: this.settings.seriesPresets },
			onPresetsChanged: (colorPresets, seriesPresets) => {
				this.settings.colorPresets = colorPresets;
				this.settings.seriesPresets = seriesPresets;
				void this.saveSettings();
			},
		});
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
		await this.changeLanguage(this.settings.lang === "zh" ? "en" : "zh");
		new Notice(t("界面语言已切换为中文。"));
	}

	/* ---------------------------------- Pele ---------------------------------- */

	private loadPele(): Promise<Pele | null> {
		if (!this.pelePromise) {
			this.pelePromise = this.bootPele().catch(() => null).then((value) => {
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
					new Notice(t("当前 Pele 缺少 {0}()：校验或支持判定会降级。", gaps.join(" / ")));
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
		const tempComponent = new Component();
		try {
			tempComponent.load();
			await MarkdownRenderer.render(this.app, ["```mermaid", "flowchart TB", "  A --> B", "```"].join(NEWLINE), host, "", tempComponent);
			for (let i = 0; i < 20 && !window.pele; i++) await new Promise((resolve) => window.setTimeout(resolve, 80));
		} catch {
			/* ignore */
		} finally {
			try {
				tempComponent.unload();
			} finally {
				host.remove();
			}
		}
		return window.pele ?? null;
	}
}
