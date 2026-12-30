import { t } from "./i18n";
/**
 * 把"活"的 Pele SVG 反序列化成一份自带样式的独立 SVG。
 *
 * Pele 的标记里大量使用 `fill="var(--_fg)"`、`class="pele-node"` 这类依赖当前
 * 文档样式的写法；直接 `outerHTML` 存成 .svg 文件，换一个没有 Obsidian 主题变量
 * 的环境打开就是一片空白。这里的做法是：逐个元素读 computed style，把绘制相关
 * 的属性和 CSS 变量压成行内 style，再补上显式宽高与 xmlns。
 */

import type { ExportBackground } from "./exportTypes";
import type { Pele } from "./pele";
import { mountSvg } from "./mountSvg";

const PAINT_PROPS = [
	"fill",
	"fill-opacity",
	"fill-rule",
	"stroke",
	"stroke-width",
	"stroke-dasharray",
	"stroke-dashoffset",
	"stroke-linecap",
	"stroke-linejoin",
	"stroke-opacity",
	"opacity",
	"color",
	"font-family",
	"font-size",
	"font-weight",
	"font-style",
	"letter-spacing",
	"text-anchor",
	"dominant-baseline",
	"paint-order",
	"stop-color",
	"stop-opacity",
	"shape-rendering",
] as const;

const VAR_PROPS = [
	"--pele-bg",
	"--pele-fg",
	"--pele-muted",
	"--pele-line",
	"--pele-surface",
	"--pele-surface-alt",
	"--pele-border",
	"--pele-accent",
	"--_bg",
	"--_fg",
	"--_l",
	"--_m",
	"--_s",
	"--_a",
	"--_b",
	"--_c",
	"--_r",
] as const;

export interface Snapshot {
	svg: string;
	width: number;
	height: number;
	/** Resolved skin, white or transparent background. */
	background: string;
}

interface SnapshotOptions {
	background?: ExportBackground;
}

function intrinsicSize(root: SVGSVGElement): { width: number; height: number } {
	const vb = root.viewBox?.baseVal;
	if (vb && vb.width > 0 && vb.height > 0) {
		return { width: Math.round(vb.width), height: Math.round(vb.height) };
	}
	// jsdom / 离屏容器里没有 layout，viewBox 的 baseVal 也不一定可用；退回到属性解析。
	const attr = (root.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
	if (attr.length === 4 && attr[2]! > 0 && attr[3]! > 0) {
		return { width: Math.round(attr[2]!), height: Math.round(attr[3]!) };
	}
	const rect = root.getBoundingClientRect();
	return {
		width: Math.max(1, Math.round(rect.width || 800)),
		height: Math.max(1, Math.round(rect.height || 600)),
	};
}

export function captureSvg(root: SVGSVGElement, options: SnapshotOptions = {}): Snapshot {
	const { width, height } = intrinsicSize(root);
	const clone = root.cloneNode(true) as SVGSVGElement;
	const originals = [root, ...Array.from(root.querySelectorAll<SVGElement>("*"))];
	const copies = [clone, ...Array.from(clone.querySelectorAll<SVGElement>("*"))];
	const win = root.ownerDocument.defaultView ?? window;
	const rootStyle = win.getComputedStyle(root);

	for (let i = 0; i < originals.length; i++) {
		const source = originals[i];
		const target = copies[i];
		if (!source || !target) continue;
		const computed = i === 0 ? rootStyle : win.getComputedStyle(source);
		const decls: string[] = [];
		for (const prop of PAINT_PROPS) {
			const value = computed.getPropertyValue(prop);
			if (value && value !== "normal" && value !== "auto") decls.push(`${prop}:${value}`);
		}
		for (const prop of VAR_PROPS) {
			const value = computed.getPropertyValue(prop);
			if (value) decls.push(`${prop}:${value}`);
		}
		if (decls.length > 0) target.setAttribute("style", decls.join(";"));
		target.removeAttribute("class");
		// 去掉原始的 var(--x) 表现属性：样式已经内联，留着只会让别的渲染器困惑
		for (const prop of PAINT_PROPS) target.removeAttribute(prop);
	}

	const mode = options.background ?? "skin";
	const background = mode === "skin" ? rootStyle.getPropertyValue("--pele-bg").trim() || "#ffffff" : mode === "white" ? "#ffffff" : "transparent";
	if (mode !== "transparent") {
		const rect = clone.ownerDocument.createElementNS("http://www.w3.org/2000/svg", "rect");
		rect.setAttribute("x", "0");
		rect.setAttribute("y", "0");
		rect.setAttribute("width", String(width));
		rect.setAttribute("height", String(height));
		rect.setAttribute("fill", background);
		rect.setAttribute("data-pele-export-bg", "1");
		clone.prepend(rect);
	}

	clone.setAttribute("width", String(width));
	clone.setAttribute("height", String(height));
	clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
	clone.removeAttribute("style");

	const body = new win.XMLSerializer().serializeToString(clone);
	const svg = body.startsWith("<?xml") ? body : `<?xml version="1.0" encoding="UTF-8"?>\n${body}`;
	return { svg, width, height, background };
}

/** 本插件编辑器的皮肤作用域容器；导出/桥接需要在这里取快照才能继承「仅弹窗」皮肤。 */
export const EDITOR_SCOPE_SELECTOR = ".pg-modal, .pg-tpl-modal, .pg-data-modal";

/** 从预览 SVG 或弹窗元素向上找最近的编辑器作用域。 */
export function editorScopeOf(el: Element | null | undefined): Element | null {
	return el?.closest?.(EDITOR_SCOPE_SELECTOR) ?? null;
}

/**
 * 按当前草稿重新渲染并取快照。
 *
 * 预览面板有防抖：刚改完字段就导出时，页面上的 SVG 可能还是上一稿，
 * 所以调用方应始终以草稿 source 为准，而不是复用挂着的旧 SVG。
 * `scope` 用来把弹窗上的 `pele-skin-*` 类带进离屏容器，保证「仅弹窗」皮肤一致。
 * 必须真的挂到 document 上，否则 getComputedStyle 拿不到级联样式。
 */
export function captureFromSource(
	pele: Pele,
	source: string,
	scope?: Element | null,
	options: SnapshotOptions = {},
): Snapshot {
	const doc = scope?.ownerDocument ?? document;
	const host = doc.createElement("div");
	host.style.cssText = "position:fixed;left:-100000px;top:0;width:1200px;height:1200px;visibility:hidden;pointer-events:none";
	if (scope) {
		for (const name of Array.from(scope.classList)) {
			if (name.startsWith("pele-skin-")) host.classList.add(name);
		}
	}
	doc.body.appendChild(host);
	try {
		const svg = mountSvg(host, pele.render(source, { idPrefix: "pele-export" }).svg);
		if (!svg.classList.contains("pele")) throw new Error(t("SVG 渲染失败"));
		return captureSvg(svg, options);
	} finally {
		host.remove();
	}
}
