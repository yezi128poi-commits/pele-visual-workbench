/**
 * 外观层：只改 Pele 的 CSS 变量，不碰 Mermaid 源码。
 *
 * 宿主实测（Obsidian 1.15.1）：
 * - Obsidian 主题在 `body, .mermaid` 上声明 `--pele-*`，所以给 body 直接设变量不会穿透到图里；
 *   变量必须落在 `svg.pele` 本身，或落在它某个祖先上。
 * - 这条样式用 `:where()` 把所有选择器特异性压到 0：源码 `style` / `classDef` / themeCSS
 *   只要真的作用到元素上，仍然优先；皮肤只是“没有显式样式时的默认值”。
 * - 默认 `obsidian` 不写任何变量，保持宿主原样。
 */

export type SkinId = "obsidian" | "paper" | "ink" | "slate" | "warm";
export type AppearanceScope = "app" | "editor";

export interface AppearanceSettings {
	skin: SkinId;
	/** app：整个 Obsidian 窗口；editor：只有本插件的弹窗。 */
	scope: AppearanceScope;
	/** 让 Pele 编辑器外壳同步当前图表皮肤；默认关闭，不影响图表与导出。 */
	syncEditor: boolean;
}

interface SkinPalette {
	bg: string;
	fg: string;
	muted: string;
	line: string;
	surface: string;
	surfaceAlt: string;
	border: string;
	accent: string;
	critical: string;
	radius: string;
	series: [string, string, string, string, string, string, string, string];
}

interface SkinDefinition {
	label: string;
	light: SkinPalette;
	dark: SkinPalette;
}

const SKINS: Record<Exclude<SkinId, "obsidian">, SkinDefinition> = {
	paper: {
		label: "纸感",
		light: {
			bg: "#fbf7ef",
			fg: "#2b2a26",
			muted: "#7c766a",
			line: "#5b564d",
			surface: "#f2ede2",
			surfaceAlt: "#eae3d5",
			border: "#d6cdbc",
			accent: "#a9572f",
			critical: "#b23a2b",
			radius: "6px",
			series: ["#2f6f8f", "#3f8a6e", "#b7791f", "#a34d6b", "#5b6fa8", "#7a8f3f", "#8a5a9e", "#4f7f7f"],
		},
		dark: {
			bg: "#201f1c",
			fg: "#eee8dc",
			muted: "#a9a294",
			line: "#d3ccbe",
			surface: "#2a2824",
			surfaceAlt: "#34312b",
			border: "#4a463e",
			accent: "#e0a070",
			critical: "#ff7a6b",
			radius: "6px",
			series: ["#79b6d4", "#77c3a3", "#e0b25f", "#d98aa8", "#93a6df", "#b4c474", "#c39bd8", "#86c1c1"],
		},
	},
	ink: {
		label: "墨线",
		light: {
			bg: "#ffffff",
			fg: "#111111",
			muted: "#666666",
			line: "#222222",
			surface: "#f4f4f4",
			surfaceAlt: "#e8e8e8",
			border: "#b9b9b9",
			accent: "#111111",
			critical: "#b00020",
			radius: "2px",
			series: ["#111111", "#3a3a3a", "#5c5c5c", "#707070", "#8a8a8a", "#2e2e2e", "#666666", "#4a4a4a"],
		},
		dark: {
			bg: "#111111",
			fg: "#f2f2f2",
			muted: "#a8a8a8",
			line: "#f2f2f2",
			surface: "#1b1b1b",
			surfaceAlt: "#242424",
			border: "#3a3a3a",
			accent: "#f2f2f2",
			critical: "#ff6b6b",
			radius: "2px",
			series: ["#f2f2f2", "#d0d0d0", "#aaaaaa", "#888888", "#7c7c7c", "#e0e0e0", "#bbbbbb", "#999999"],
		},
	},
	slate: {
		label: "石板",
		light: {
			bg: "#f5f7fa",
			fg: "#1f2933",
			muted: "#64748b",
			line: "#334155",
			surface: "#eef2f7",
			surfaceAlt: "#e2e8f0",
			border: "#cbd5e1",
			accent: "#3b6ea5",
			critical: "#c2410c",
			radius: "8px",
			series: ["#3b6ea5", "#3f8a6e", "#b7791f", "#a34d6b", "#5b6fa8", "#7a8f3f", "#8a5a9e", "#4f7f7f"],
		},
		dark: {
			bg: "#151b24",
			fg: "#e6edf5",
			muted: "#9aa8ba",
			line: "#c7d2e0",
			surface: "#1d2632",
			surfaceAlt: "#263140",
			border: "#3a4758",
			accent: "#7fb2e5",
			critical: "#ff8a65",
			radius: "8px",
			series: ["#7fb2e5", "#79c6a5", "#e0b25f", "#d98aa8", "#93a6df", "#b4c474", "#c39bd8", "#86c1c1"],
		},
	},
	warm: {
		label: "暖砂",
		light: {
			bg: "#fff8ee",
			fg: "#3a2f28",
			muted: "#8a7565",
			line: "#5a463a",
			surface: "#f7ecdf",
			surfaceAlt: "#efe0cf",
			border: "#d9c3ac",
			accent: "#c2703d",
			critical: "#b3261e",
			radius: "10px",
			series: ["#b35c2e", "#3f8a6e", "#b7791f", "#a34d6b", "#5b6fa8", "#7a8f3f", "#8a5a9e", "#4f7f7f"],
		},
		dark: {
			bg: "#241d18",
			fg: "#f2e7db",
			muted: "#b3a08d",
			line: "#e0d1c0",
			surface: "#30261f",
			surfaceAlt: "#3b3028",
			border: "#55463b",
			accent: "#e8a06f",
			critical: "#ff8a7a",
			radius: "10px",
			series: ["#e0955f", "#79c6a5", "#e0b25f", "#d98aa8", "#93a6df", "#b4c474", "#c39bd8", "#86c1c1"],
		},
	},
};

export const SKIN_IDS: SkinId[] = ["obsidian", "paper", "ink", "slate", "warm"];
export const DEFAULT_APPEARANCE: AppearanceSettings = { skin: "obsidian", scope: "app", syncEditor: false };

const STYLE_ID = "pele-editor-skin-styles";
let current: AppearanceSettings = { ...DEFAULT_APPEARANCE };

export function isSkinId(value: string): value is SkinId {
	return (SKIN_IDS as string[]).includes(value);
}

export function isAppearanceScope(value: string): value is AppearanceScope {
	return value === "app" || value === "editor";
}

export function skinIdOf(value: string | undefined): SkinId {
	return value && isSkinId(value) ? value : "obsidian";
}

/** 旧设置没有 syncEditor 时一律按 false 处理，只有显式 true 才开启。 */
export function normalizeAppearance(value: Partial<AppearanceSettings> | null | undefined): AppearanceSettings {
	const scope = value && typeof value.scope === "string" && isAppearanceScope(value.scope) ? value.scope : "app";
	return {
		skin: skinIdOf(typeof value?.skin === "string" ? value.skin : undefined),
		scope,
		syncEditor: value?.syncEditor === true,
	};
}

export function skinClass(id: SkinId): string {
	return "pele-skin-" + id;
}

/** 供对比度回归测试读取；obsidian 没有自己的系列色。 */
export function skinSeries(id: SkinId, theme: "light" | "dark"): readonly string[] | null {
	if (id === "obsidian") return null;
	return SKINS[id][theme].series;
}

function paletteToVars(palette: SkinPalette): Record<string, string> {
	return {
		"--pele-bg": palette.bg,
		"--pele-fg": palette.fg,
		"--pele-muted": palette.muted,
		"--pele-line": palette.line,
		"--pele-surface": palette.surface,
		"--pele-surface-alt": palette.surfaceAlt,
		"--pele-border": palette.border,
		"--pele-accent": palette.accent,
		"--pele-critical": palette.critical,
		"--pele-radius": palette.radius,
		"--pele-series-1": palette.series[0],
		"--pele-series-2": palette.series[1],
		"--pele-series-3": palette.series[2],
		"--pele-series-4": palette.series[3],
		"--pele-series-5": palette.series[4],
		"--pele-series-6": palette.series[5],
		"--pele-series-7": palette.series[6],
		"--pele-series-8": palette.series[7],
	};
}

function rule(theme: "light" | "dark", id: Exclude<SkinId, "obsidian">, palette: SkinPalette): string {
	const selector = [
		":where(body.theme-" + theme + "." + skinClass(id) + ") :where(svg.pele)",
		":where(body.theme-" + theme + ") :where(." + skinClass(id) + ") :where(svg.pele)",
	].join(",\n");
	const decls = Object.entries(paletteToVars(palette))
		.map(([key, value]) => "\t" + key + ": " + value + ";")
		.join("\n");
	return selector + " {\n" + decls + "\n}";
}

/** 生成全部皮肤样式；选择器特异性为 0，源码显式样式仍然优先。 */
export function skinCss(): string {
	const blocks: string[] = [];
	for (const id of SKIN_IDS) {
		if (id === "obsidian") continue;
		const skin = SKINS[id];
		blocks.push(rule("light", id, skin.light));
		blocks.push(rule("dark", id, skin.dark));
	}
	return blocks.join("\n\n");
}

function ensureStyle(doc: Document): HTMLStyleElement {
	let el = doc.getElementById(STYLE_ID) as HTMLStyleElement | null;
	if (!el) {
		el = doc.createElement("style");
		el.id = STYLE_ID;
		el.textContent = skinCss();
		doc.head.appendChild(el);
	}
	return el;
}

function clearSkinClasses(el: Element): void {
	for (const name of Array.from(el.classList)) {
		if (name.startsWith("pele-skin-")) el.classList.remove(name);
	}
}

export const SKIN_SYNC_ATTR = "data-skin-sync";
export const EDITOR_CONTAINERS =
	".pg-modal, .pg-tpl-modal, .pg-data-modal, .pg-source-modal, .pg-help-modal, .pg-skin-preview";

/**
 * 统一清掉外观留下的全部痕迹：body 类、已打开弹窗类、注入的 style 节点。
 * 切回 obsidian 和插件 unload 都走这里，避免 reload 后残留旧规则。
 */
function clearAppearanceArtifacts(doc: Document): void {
	clearSkinClasses(doc.body);
	doc.querySelectorAll<HTMLElement>(EDITOR_CONTAINERS).forEach((el) => clearEditorAppearance(el));
	doc.getElementById(STYLE_ID)?.remove();
}

/**
 * 给单个 Pele 编辑器容器套用当前皮肤。
 * 图表皮肤 class 与外壳同步属性分开：scope 只影响图表 SVG，syncEditor 只影响编辑器外壳。
 */
export function applyEditorAppearance(el: HTMLElement | null, skinId: SkinId, syncEditor: boolean): void {
	if (!el) return;
	clearSkinClasses(el);
	el.removeAttribute(SKIN_SYNC_ATTR);
	if (skinId === "obsidian") return;
	el.classList.add(skinClass(skinId));
	if (syncEditor) el.setAttribute(SKIN_SYNC_ATTR, skinId);
}

/** 弹窗关闭时调用：清掉皮肤类与同步属性，避免同一 DOM 复用时残留。 */
export function clearEditorAppearance(el: HTMLElement | null): void {
	if (!el) return;
	clearSkinClasses(el);
	el.removeAttribute(SKIN_SYNC_ATTR);
}

/** 打开弹窗时调用：editor 范围只给当前弹窗加类，不影响笔记正文。 */
export function decorateEditorSkin(el: HTMLElement | null): void {
	applyEditorAppearance(el, current.skin, current.syncEditor);
}

/**
 * 应用外观。scope=app 时把类挂在 body 上，影响整个 Obsidian 窗口里的 Pele 图；
 * scope=editor 时不挂 body，只由各弹窗在 onOpen 时调用 decorateEditorSkin。
 */
export function applyAppearance(appearance: AppearanceSettings, doc: Document = document): void {
	current = normalizeAppearance(appearance);
	const body = doc.body;
	clearSkinClasses(body);
	if (current.skin === "obsidian") {
		clearAppearanceArtifacts(doc);
	} else {
		ensureStyle(doc);
		if (current.scope === "app") body.classList.add(skinClass(current.skin));
	}
	// 已经打开的插件弹窗跟着切换；只处理本插件自己的容器。
	doc.querySelectorAll<HTMLElement>(EDITOR_CONTAINERS).forEach((el) => decorateEditorSkin(el));
}

export function getAppearance(): AppearanceSettings {
	return { ...current };
}

export function disposeAppearance(doc: Document = document): void {
	clearAppearanceArtifacts(doc);
	current = { ...DEFAULT_APPEARANCE };
}