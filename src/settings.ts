import { mountSvg } from "./mountSvg";
import { PluginSettingTab, Setting, type App, type Plugin } from "obsidian";
import { setLang, t, type Lang } from "./i18n";
import { applyAppearance, decorateEditorSkin, SKIN_IDS, type AppearanceSettings, type SkinId } from "./appearance";
import type { ExportBackground } from "./exportTypes";
import { normalizeHex, type ColorPreset, type ColorSeriesPreset } from "./colorSeries";
import type { Pele } from "./editor/canvas";

export interface PeleEditorSettings {
	/** Last dragged modal size, as a share of the viewport. */
	modalWidthRatio?: number;
	modalHeightRatio?: number;
	/** Template gallery keeps its own size: it is usually opened much wider than the flow editor. */
	templateModalWidthRatio?: number;
	templateModalHeightRatio?: number;
	/** UI language. */
	lang: Lang;
	/** Vault-relative folder for PNG / SVG / PDF exports. */
	exportFolder: string;
	/** Pele CSS variable skin; does not touch Mermaid source. */
	appearance: AppearanceSettings;
	/** Default raster scale for PNG / clipboard. */
	exportScale: 1 | 2 | 3 | 4;
	/** Default background for PNG / SVG / PDF. */
	exportBackground: ExportBackground;
	/** Pie / Gantt forms write back ~260 ms after each edit instead of waiting for Save. */
	realtime?: boolean;
	/** Reusable single-colour presets (saved here, applied to the chart block). */
	colorPresets?: ColorPreset[];
	/** Reusable first→last colour series; built-ins live in colorSeries.ts. */
	seriesPresets?: ColorSeriesPreset[];
}

export const DEFAULT_SETTINGS: PeleEditorSettings = {
	lang: "zh",
	exportFolder: t("Pele 导出"),
	appearance: { skin: "obsidian", scope: "app", syncEditor: false },
	exportScale: 3,
	exportBackground: "skin",
	realtime: false,
	colorPresets: [],
	seriesPresets: [],
};

interface SettingsPlugin extends Plugin {
	settings: PeleEditorSettings;
	saveSettings(): Promise<void>;
}

export class PeleSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private readonly plugin: SettingsPlugin,
	) {
		super(app, plugin);
	}

	display(): void {
		this.containerEl.empty();
		this.containerEl.createEl("h2", { text: t("Pele 可视化工作台") });

		new Setting(this.containerEl)
			.setName(t("语言"))
			.setDesc("中文界面；切到 English 会把主要界面文案换成英文（未收录的条目回退中文）。")
			.addDropdown((drop) =>
				drop
					.addOption("zh", t("中文"))
					.addOption("en", "English")
					.setValue(this.plugin.settings.lang)
					.onChange(async (value) => {
						this.plugin.settings.lang = value === "en" ? "en" : "zh";
						setLang(this.plugin.settings.lang);
						await this.plugin.saveSettings();
						this.display();
					}),
			);

		new Setting(this.containerEl)
			.setName(t("导出目录"))
			.setDesc(t("PNG / SVG / PDF 的保存位置（vault 相对路径）。"))
			.addText((text) =>
				text
					.setPlaceholder(t("Pele 导出"))
					.setValue(this.plugin.settings.exportFolder)
					.onChange(async (value) => {
						this.plugin.settings.exportFolder = value.trim() || t("Pele 导出");
						await this.plugin.saveSettings();
					}),
			);

		this.containerEl.createEl("h3", { text: t("外观（只改 CSS 变量，不改 Mermaid 源码）") });

		new Setting(this.containerEl)
			.setName(t("皮肤"))
			.setDesc(t("作用于 Pele 图：节点、连线、文字、饼图系列色等。默认「跟随 Obsidian」不写任何变量。"))
			.addDropdown((drop) => {
				drop.addOption("obsidian", t("跟随 Obsidian（默认）"));
				drop.addOption("paper", t("纸感"));
				drop.addOption("ink", t("墨线"));
				drop.addOption("slate", t("石板"));
				drop.addOption("warm", t("暖砂"));
				drop.setValue(this.plugin.settings.appearance.skin);
				drop.onChange(async (value) => {
					this.plugin.settings.appearance.skin = (SKIN_IDS as string[]).includes(value) ? (value as SkinId) : "obsidian";
					this.applyAppearanceEverywhere();
					await this.plugin.saveSettings();
				});
			});

		new Setting(this.containerEl)
			.setName(t("应用范围"))
			.setDesc(t("「整个 Obsidian 窗口」会影响该窗口里所有笔记和 Pele 编辑器；「仅编辑器」只影响本插件打开的弹窗，笔记正文保持原主题。"))
			.addDropdown((drop) => {
				drop.addOption("app", t("整个 Obsidian 窗口（笔记 + 编辑器）"));
				drop.addOption("editor", t("仅 Pele 编辑器弹窗"));
				drop.setValue(this.plugin.settings.appearance.scope);
				drop.onChange(async (value) => {
					this.plugin.settings.appearance.scope = value === "editor" ? "editor" : "app";
					this.applyAppearanceEverywhere();
					await this.plugin.saveSettings();
				});
			});

		new Setting(this.containerEl)
			.setName(t("编辑器同步皮肤"))
			.setDesc(t("开启后，Pele 编辑器弹窗会同步当前图表皮肤。关闭后，编辑器外壳继续使用现有工作台样式。不会影响 Mermaid 源码和导出图表。"))
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.appearance.syncEditor === true).onChange(async (value) => {
					this.plugin.settings.appearance.syncEditor = value === true;
					this.applyAppearanceEverywhere();
					await this.plugin.saveSettings();
				}),
			);

		this.renderEditorPreview();

		this.containerEl.createEl("h3", { text: t("颜色预设（跨图表复用）") });
		this.containerEl.createEl("p", {
			cls: "setting-item-description",
			text: t("预设保存在插件设置里；应用时写入当前 Mermaid 块的受管理外观区。内置色序列只有四组 16 色短路线：紫黄夕阳 / 蓝橙时刻 / 粉紫微光 / 青柠清晨。多色预设按整条色带采样；旧的两色序列若已保存在设置里仍可读取。"),
		});
		this.renderPresetSettings();

		this.containerEl.createEl("h3", { text: t("写回") });

		new Setting(this.containerEl)
			.setName(t("饼图 / 甘特表单实时写回"))
			.setDesc(t("开启后停止输入约 260 ms 就写回笔记，不再显示保存按钮；适合连续调数值。默认关闭，保留一次保存一步撤销。"))
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.realtime === true).onChange(async (value) => {
					this.plugin.settings.realtime = value;
					await this.plugin.saveSettings();
				}),
			);

		this.containerEl.createEl("h3", { text: t("导出") });

		new Setting(this.containerEl)
			.setName(t("PNG / 剪贴板倍率"))
			.setDesc(t("默认 3×。PDF 固定按 2× 栅格化（无损 Flate），SVG 为矢量。"))
			.addDropdown((drop) => {
				drop.addOption("1", "1×");
				drop.addOption("2", "2×");
				drop.addOption("3", "3×（默认）");
				drop.addOption("4", "4×");
				drop.setValue(String(this.plugin.settings.exportScale));
				drop.onChange(async (value) => {
					const n = Number(value);
					this.plugin.settings.exportScale = n === 1 || n === 2 || n === 4 ? n : 3;
					await this.plugin.saveSettings();
				});
			});

		new Setting(this.containerEl)
			.setName(t("导出背景"))
			.setDesc(t("「跟随当前外观」保留当前主题/皮肤底色；「透明」只对 PNG / SVG 生效，PDF 会落到白色。"))
			.addDropdown((drop) => {
				drop.addOption("skin", t("跟随当前外观（默认）"));
				drop.addOption("white", t("白色"));
				drop.addOption("transparent", t("透明（PNG / SVG）"));
				drop.setValue(this.plugin.settings.exportBackground);
				drop.onChange(async (value) => {
					this.plugin.settings.exportBackground = value === "white" || value === "transparent" ? value : "skin";
					await this.plugin.saveSettings();
				});
			});

		this.containerEl.createEl("p", {
			cls: "setting-item-description",
			text: t("打开方式：鼠标移到图上点左上角的铅笔（实时预览 / 阅读视图），或在代码块里右键 →「在 Pele 可视化工作台中打开」，也可以用命令面板的「编辑 Mermaid 结构」。"),
		});
	}

	private applyAppearanceEverywhere(): void {
		const doc = this.containerEl.ownerDocument;
		applyAppearance(this.plugin.settings.appearance, document);
		if (doc !== document) applyAppearance(this.plugin.settings.appearance, doc);
	}

	private renderEditorPreview(): void {
		const box = this.containerEl.createDiv({ cls: "pg-skin-preview" });
		decorateEditorSkin(box);
		box.createDiv({ cls: "pg-skin-preview-title", text: t("编辑器预览（当前设置）") });
		const body = box.createDiv({ cls: "pg-skin-preview-body" });
		const controls = body.createDiv({ cls: "pg-skin-preview-controls" });
		controls.createEl("button", { cls: "pg-skin-preview-button", text: t("示例按钮") });
		const input = controls.createEl("input", { cls: "pg-skin-preview-input" });
		input.type = "text";
		input.value = t("示例输入");
		input.readOnly = true;
		const panel = body.createDiv({ cls: "pg-skin-preview-panel" });
		panel.createEl("strong", { text: t("面板") });
		panel.createEl("p", { text: t("按钮、输入框、面板与卡片会跟随当前皮肤。") });
		const chart = body.createDiv({ cls: "pg-skin-preview-chart" });
		const pele = (window as Window & { pele?: Pele }).pele;
		if (!pele) {
			chart.setText(t("加载 Pele 后显示缩略图"));
			return;
		}
		try {
			mountSvg(chart, pele.render("flowchart LR\n  A[纸感] --> B[墨线]").svg);
		} catch {
			chart.setText(t("预览渲染失败"));
		}
	}

	private renderPresetSettings(): void {
		const colors = this.plugin.settings.colorPresets ?? [];
		for (const preset of colors) {
			new Setting(this.containerEl)
				.setName(`${t("颜色")} · ${preset.name}`)
				.setDesc(preset.color)
				.addButton((button) =>
					button.setButtonText(t("删除")).onClick(async () => {
						this.plugin.settings.colorPresets = (this.plugin.settings.colorPresets ?? []).filter((p) => p.id !== preset.id);
						await this.plugin.saveSettings();
						this.display();
					}),
				);
		}

		let colorName = "";
		let colorValue = "#1d90d7";
		new Setting(this.containerEl)
			.setName(t("添加颜色预设"))
			.setDesc(t("名称 + #rrggbb；应用到当前选择或全部节点。"))
			.addText((text) => text.setPlaceholder(t("名称")).onChange((value) => (colorName = value)))
			.addText((text) => text.setPlaceholder("#1d90d7").setValue("#1d90d7").onChange((value) => (colorValue = value)))
			.addButton((button) =>
				button.setButtonText(t("添加")).onClick(async () => {
					const color = normalizeHex(colorValue);
					const name = colorName.trim();
					if (!color || !name) return;
					this.plugin.settings.colorPresets = [...(this.plugin.settings.colorPresets ?? []), { id: presetId(), name, color }];
					await this.plugin.saveSettings();
					this.display();
				}),
			);

		const series = this.plugin.settings.seriesPresets ?? [];
		for (const preset of series) {
			const stopCount = preset.stops?.length ?? 0;
			new Setting(this.containerEl)
				.setName(`${t("色序列")} · ${preset.name}`)
				.setDesc(stopCount > 2 ? `${stopCount} ${t("个色标")} · ${preset.first} → ${preset.last}` : `${preset.first} → ${preset.last}`)
				.addButton((button) =>
					button.setButtonText(t("删除")).onClick(async () => {
						this.plugin.settings.seriesPresets = (this.plugin.settings.seriesPresets ?? []).filter((p) => p.id !== preset.id);
						await this.plugin.saveSettings();
						this.display();
					}),
				);
		}

		let seriesName = "";
		let seriesFirst = "#1d90d7";
		let seriesLast = "#c421bf";
		new Setting(this.containerEl)
			.setName(t("添加色序列预设"))
			.setDesc(t("首色 → 末色，离散插值。"))
			.addText((text) => text.setPlaceholder(t("名称")).onChange((value) => (seriesName = value)))
			.addText((text) => text.setPlaceholder("#1d90d7").setValue("#1d90d7").onChange((value) => (seriesFirst = value)))
			.addText((text) => text.setPlaceholder("#c421bf").setValue("#c421bf").onChange((value) => (seriesLast = value)))
			.addButton((button) =>
				button.setButtonText(t("添加")).onClick(async () => {
					const first = normalizeHex(seriesFirst);
					const last = normalizeHex(seriesLast);
					const name = seriesName.trim();
					if (!first || !last || !name) return;
					this.plugin.settings.seriesPresets = [...(this.plugin.settings.seriesPresets ?? []), { id: presetId(), name, first, last }];
					await this.plugin.saveSettings();
					this.display();
				}),
			);
	}
}

function presetId(): string {
	return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
