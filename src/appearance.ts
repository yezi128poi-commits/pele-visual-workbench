import { t } from "./i18n";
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

export type SkinId = "obsidian" | "mist" | "wisteria" | "matcha" | "coral";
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
	mist: {
		get label() { return t("冰川薄雾"); },
		light: {
			bg: "#FFFFFF",
			fg: "#1B2838",
			muted: "#64788E",
			line: "#6E8CA8",
			surface: "#F0FAFE",
			surfaceAlt: "#EBF9F7",
			border: "#9CD8F7",
			accent: "#4E8BFF",
			critical: "#F27474",
			radius: "8px",
			series: ["#70C4FA", "#8CE8DF", "#4E8BFF", "#9BB5FF", "#6AD7EB", "#A6E3C5", "#87A8FF", "#B5D9FF"],
		},
		dark: {
			bg: "#11161E",
			fg: "#EAF2FA",
			muted: "#8DA2B8",
			line: "#7E97B0",
			surface: "#182330",
			surfaceAlt: "#15262B",
			border: "#2D4A66",
			accent: "#70C4FA",
			critical: "#F89090",
			radius: "8px",
			series: ["#70C4FA", "#7EE0D6", "#5E9BFF", "#A2B8FF", "#6CD6EA", "#8EDBB8", "#8EACFF", "#A8D2FF"],
		},
	},
	wisteria: {
		get label() { return t("紫藤空气"); },
		light: {
			bg: "#FFFFFF",
			fg: "#241E38",
			muted: "#746C8E",
			line: "#7F75A3",
			surface: "#F7F4FE",
			surfaceAlt: "#FDF2F9",
			border: "#D5C2FA",
			accent: "#87A8FF",
			critical: "#EE7F86",
			radius: "8px",
			series: ["#C6A8FC", "#F7C2E4", "#87A8FF", "#DFB8FA", "#A5C4FF", "#F5B2D4", "#B5AEFC", "#9CD6F5"],
		},
		dark: {
			bg: "#14131E",
			fg: "#EFEBF9",
			muted: "#9E96B8",
			line: "#8F86AD",
			surface: "#1F1C2E",
			surfaceAlt: "#281E2C",
			border: "#463D66",
			accent: "#C6A8FC",
			critical: "#F49298",
			radius: "8px",
			series: ["#C6A8FC", "#F0B6DB", "#87A8FF", "#D9B0FA", "#9EBFFF", "#EDA4CA", "#B2ABFC", "#94CEE8"],
		},
	},
	matcha: {
		get label() { return t("抹茶晨露"); },
		light: {
			bg: "#FFFFFF",
			fg: "#1B2E26",
			muted: "#5F7A6D",
			line: "#5E8774",
			surface: "#EFFAF4",
			surfaceAlt: "#F7FBEB",
			border: "#96E0AA",
			accent: "#4FC098",
			critical: "#EE7F76",
			radius: "8px",
			series: ["#96E0AA", "#6FD4B0", "#CFE88E", "#4FC098", "#8AE3C8", "#B5E69A", "#70C4FA", "#A2EFE8"],
		},
		dark: {
			bg: "#111A16",
			fg: "#E8F4ED",
			muted: "#89A898",
			line: "#7AA18E",
			surface: "#182921",
			surfaceAlt: "#1E291C",
			border: "#2F5442",
			accent: "#6ED4AF",
			critical: "#F28B82",
			radius: "8px",
			series: ["#85D69B", "#63C9A5", "#B8D47C", "#4FC098", "#7ED6BB", "#A2D688", "#70C4FA", "#8DE0D8"],
		},
	},
	coral: {
		get label() { return t("珊瑚晨曦"); },
		light: {
			bg: "#FFFFFF",
			fg: "#212836",
			muted: "#6E778A",
			line: "#79889E",
			surface: "#F2F8FF",
			surfaceAlt: "#FFF3F4",
			border: "#B2DAFF",
			accent: "#FC9272",
			critical: "#E55C50",
			radius: "8px",
			series: ["#B2DAFF", "#FFB0BA", "#FC9E82", "#8DC4FA", "#FAC4CC", "#96E0AA", "#C6A8FC", "#FFE89B"],
		},
		dark: {
			bg: "#121620",
			fg: "#EDF1F7",
			muted: "#939EB2",
			line: "#8492A8",
			surface: "#1B2230",
			surfaceAlt: "#232030",
			border: "#374A6B",
			accent: "#FF9E94",
			critical: "#FF8A80",
			radius: "8px",
			series: ["#8DC4FA", "#F5A3B2", "#FF9E94", "#75B2ED", "#EBB8C5", "#7ED1A2", "#B89DF2", "#E8D080"],
		},
	},
};

export const SKIN_IDS: SkinId[] = ["obsidian", "mist", "wisteria", "matcha", "coral"];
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
	if (value && isSkinId(value)) return value;
	if (value === "slate") return "mist";
	if (value === "paper") return "coral";
	if (value === "warm") return "matcha";
	return "obsidian";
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
