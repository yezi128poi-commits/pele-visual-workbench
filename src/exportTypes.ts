import type { App } from "obsidian";
import type { Pele } from "./editor/canvas";

export type ExportBackground = "skin" | "white" | "transparent";

export interface ExportContext {
	app: App;
	pele: Pele;
	source: string;
	/** 文件名主干，通常取笔记名 */
	name: string;
	/** 导出目录（vault 相对路径） */
	folder: string;
	/** 预览里挂着的 SVG；只用来推断皮肤作用域，不再直接拿它导出。 */
	svgEl?: SVGSVGElement | null;
	/** 编辑器弹窗元素；「仅弹窗」皮肤需要在这里取快照。 */
	scopeEl?: Element | null;
}
