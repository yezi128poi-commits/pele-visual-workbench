/**
 * 导出：SVG / PNG / PDF / 复制 PNG / 复制源码。
 *
 * 关键点：导出的 SVG 不是 Pele 的原始标记，而是「反序列化」后的自带样式版本
 * （见 snapshot.ts）。Pele 用 `var(--_fg)` 与主题类名着色，原样存盘换个环境打开
 * 就是一片空白；把 computed style 内联进去之后，浏览器 / Inkscape / PDF 工具都能
 * 正确显示。PNG 与 PDF 都从这份 SVG 栅格化：PNG 3× 输出，PDF 用无损 Flate RGB。
 */

import { Menu, Notice, normalizePath, type App } from "obsidian";
import type { ExportBackground, ExportContext } from "./exportTypes";
import { captureFromSource, editorScopeOf, type Snapshot } from "./snapshot";
import { t } from "./i18n";
import { showExcalidrawMenuItems } from "./excalidrawBridge";

export type { ExportBackground, ExportContext } from "./exportTypes";

export interface ExportOptions {
	/** Raster scale for PNG / clipboard. */
	scale?: number;
	/** Background to use when capturing the SVG. */
	background?: ExportBackground;
}

/** PDF 固定 2×；类型上不再暴露 scale，避免“传了但被忽略”的伪契约。 */
export const PDF_SCALE = 2;

export interface PdfExportOptions {
	background?: ExportBackground;
}

export interface ExportDefaults {
	scale: 1 | 2 | 3 | 4;
	background: ExportBackground;
}

const MAX_CANVAS_SIDE = 8_192;
const MAX_CANVAS_PIXELS = 16_777_216;

function snapshotFor(ctx: ExportContext, background: ExportBackground): Snapshot {
	// 预览有防抖，页面上的 SVG 可能对应上一稿；导出必须以当前草稿为准。
	return captureFromSource(ctx.pele, ctx.source, ctx.scopeEl ?? editorScopeOf(ctx.svgEl), { background });
}

function svgDataUrl(svg: string): string {
	return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

async function uniquePath(app: App, folder: string, base: string, ext: string): Promise<string> {
	const dir = normalizePath(folder || t("Pele 导出"));
	if (!app.vault.getAbstractFileByPath(dir)) {
		try {
			await app.vault.createFolder(dir);
		} catch {
			/* already exists */
		}
	}
	let path = normalizePath(`${dir}/${base}.${ext}`);
	let i = 1;
	while (app.vault.getAbstractFileByPath(path)) {
		path = normalizePath(`${dir}/${base}-${i++}.${ext}`);
	}
	return path;
}

function rasterSize({ width, height }: Snapshot, scale: number): { width: number; height: number } {
	if (![width, height, scale].every((value) => Number.isFinite(value) && value > 0)) {
		throw new Error(t("位图导出尺寸或倍率无效"));
	}
	const requestedWidth = Math.max(1, Math.round(width * scale));
	const requestedHeight = Math.max(1, Math.round(height * scale));
	if (requestedWidth <= MAX_CANVAS_SIDE && requestedHeight <= MAX_CANVAS_SIDE && requestedWidth * requestedHeight <= MAX_CANVAS_PIXELS) {
		return { width: requestedWidth, height: requestedHeight };
	}
	const safeScale = Math.min(
		scale,
		MAX_CANVAS_SIDE / Math.max(width, height),
		Math.sqrt(MAX_CANVAS_PIXELS / width) / Math.sqrt(height),
	);
	// Round down after reducing the scale so rounding cannot undo either cap.
	const safeWidth = Math.max(1, Math.floor(width * safeScale));
	const safeHeight = Math.max(1, Math.floor(height * safeScale));
	new Notice(`${t("图表超出位图导出尺寸上限，已降低倍率")} (${scale}× → ${Number(safeScale.toPrecision(3))}×, ${safeWidth} × ${safeHeight} px)`);
	return { width: safeWidth, height: safeHeight };
}

/** 把 snapshot 画到 canvas 上；PNG 与 PDF 共用，避免两套渲染路径。 */
function drawToCanvas(snapshot: Snapshot, scale: number, background: ExportBackground): Promise<HTMLCanvasElement> {
	return new Promise((resolve, reject) => {
		const transparent = background === "transparent";
		const { width, height } = rasterSize(snapshot, scale);
		const canvas = createEl("canvas");
		canvas.width = width;
		canvas.height = height;
		const ctx = canvas.getContext("2d", { alpha: transparent });
		if (!ctx) {
			reject(new Error(t("Canvas 不可用")));
			return;
		}
		if (!transparent) {
			ctx.fillStyle = snapshot.background;
			ctx.fillRect(0, 0, canvas.width, canvas.height);
		}
		const img = new Image();
		img.onload = () => {
			try {
				ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
				resolve(canvas);
			} catch (error) {
				reject(error);
			}
		};
		img.onerror = () => reject(new Error(t("SVG 加载失败")));
		img.src = svgDataUrl(snapshot.svg);
	});
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<ArrayBuffer> {
	return new Promise((resolve, reject) => {
		canvas.toBlob((blob) => {
			if (!blob) {
				reject(new Error(t("PNG 生成失败")));
				return;
			}
			blob.arrayBuffer().then(resolve, reject);
		}, "image/png");
	});
}

export async function exportSvg(ctx: ExportContext, options: ExportOptions = {}): Promise<void> {
	const background = options.background ?? "skin";
	const snapshot = snapshotFor(ctx, background);
	const path = await uniquePath(ctx.app, ctx.folder, ctx.name, "svg");
	await ctx.app.vault.create(path, snapshot.svg);
	new Notice(t("已导出 {0}：{1}", "SVG", path));
}

export async function exportPng(ctx: ExportContext, options: ExportOptions = {}): Promise<void> {
	const scale = options.scale ?? 3;
	const background = options.background ?? "skin";
	const snapshot = snapshotFor(ctx, background);
	const canvas = await drawToCanvas(snapshot, scale, background);
	const data = await canvasToPng(canvas);
	const path = await uniquePath(ctx.app, ctx.folder, ctx.name, "png");
	await ctx.app.vault.createBinary(path, data);
	new Notice(t("已导出 {0}：{1}", "PNG", path));
}

export async function copyPng(ctx: ExportContext, options: ExportOptions = {}): Promise<void> {
	const scale = options.scale ?? 3;
	const background = options.background ?? "skin";
	const snapshot = snapshotFor(ctx, background);
	const canvas = await drawToCanvas(snapshot, scale, background);
	const data = await canvasToPng(canvas);
	await navigator.clipboard.write([new ClipboardItem({ "image/png": new Blob([data], { type: "image/png" }) })]);
	new Notice(t("PNG 已复制到剪贴板"));
}

async function flate(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
	if (typeof CompressionStream === "undefined") throw new Error(t("CompressionStream 不可用"));
	const stream = new CompressionStream("deflate");
	const writer = stream.writable.getWriter();
	const write = async () => {
		await writer.write(bytes);
		await writer.close();
	};
	try {
		const [out] = await Promise.all([new Response(stream.readable).arrayBuffer(), write()]);
		return new Uint8Array(out);
	} catch (error) {
		await writer.abort(error).catch(() => {});
		throw error;
	} finally {
		writer.releaseLock();
	}
}

/** 最小 PDF 写入器：一页 + 一张图（Flate RGB 或 DCT JPEG）。 */
function buildPdf(
	image: Uint8Array,
	pxW: number,
	pxH: number,
	filter: "FlateDecode" | "DCTDecode",
	colorSpace: "DeviceRGB" | "DeviceGray",
): Uint8Array {
	const NL = String.fromCharCode(10);
	const w = Math.max(1, Math.round(pxW * 0.75));
	const h = Math.max(1, Math.round(pxH * 0.75));
	const enc = new TextEncoder();
	const chunks: Uint8Array[] = [];
	let offset = 0;
	const push = (s: string) => {
		const b = enc.encode(s);
		chunks.push(b);
		offset += b.length;
	};
	const offsets: number[] = [];

	push("%PDF-1.4" + NL);
	offsets[1] = offset;
	push("1 0 obj" + NL + "<< /Type /Catalog /Pages 2 0 R >>" + NL + "endobj" + NL);
	offsets[2] = offset;
	push("2 0 obj" + NL + "<< /Type /Pages /Kids [3 0 R] /Count 1 >>" + NL + "endobj" + NL);
	offsets[3] = offset;
	push(
		"3 0 obj" + NL +
			"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + w + " " + h + "] " +
			"/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>" + NL + "endobj" + NL,
	);
	offsets[4] = offset;
	push(
		"4 0 obj" + NL +
			"<< /Type /XObject /Subtype /Image /Width " + pxW + " /Height " + pxH + " " +
			"/ColorSpace /" + colorSpace + " /BitsPerComponent 8 /Filter /" + filter + " /Length " + image.length + " >>" +
			NL + "stream" + NL,
	);
	chunks.push(image);
	offset += image.length;
	push(NL + "endstream" + NL + "endobj" + NL);
	offsets[5] = offset;
	const content = "q" + NL + w + " 0 0 " + h + " 0 0 cm" + NL + "/Im0 Do" + NL + "Q" + NL;
	push("5 0 obj" + NL + "<< /Length " + content.length + " >>" + NL + "stream" + NL + content + "endstream" + NL + "endobj" + NL);

	const xref = offset;
	const pad = (n: number) => String(n).padStart(10, "0");
	const entries = offsets.slice(1).map((o) => pad(o) + " 00000 n " + NL).join("");
	push("xref" + NL + "0 6" + NL + "0000000000 65535 f " + NL + entries + "trailer" + NL + "<< /Size 6 /Root 1 0 R >>" + NL + "startxref" + NL + xref + NL + "%%EOF" + NL);

	const total = chunks.reduce((n, c) => n + c.length, 0);
	const out = new Uint8Array(total);
	let at = 0;
	for (const c of chunks) {
		out.set(c, at);
		at += c.length;
	}
	return out;
}

export async function exportPdf(ctx: ExportContext, options: PdfExportOptions = {}): Promise<void> {
	const scale = PDF_SCALE;
	// PDF 没有透明页：透明背景落到白底。
	const background: ExportBackground = options.background === "transparent" ? "white" : options.background ?? "skin";
	const snapshot = snapshotFor(ctx, background);
	const canvas = await drawToCanvas(snapshot, scale, background);
	const ctx2d = canvas.getContext("2d");
	if (!ctx2d) throw new Error(t("Canvas 不可用"));
	const img = ctx2d.getImageData(0, 0, canvas.width, canvas.height);
	// PDF 只需要 RGB，去掉 alpha 通道
	const rgb = new Uint8Array((img.data.length / 4) * 3);
	for (let i = 0, j = 0; i < img.data.length; i += 4) {
		rgb[j++] = img.data[i];
		rgb[j++] = img.data[i + 1];
		rgb[j++] = img.data[i + 2];
	}
	const packed = await flate(rgb);
	const pdf = buildPdf(packed, canvas.width, canvas.height, "FlateDecode", "DeviceRGB");
	const path = await uniquePath(ctx.app, ctx.folder, ctx.name, "pdf");
	await ctx.app.vault.createBinary(path, pdf.buffer as ArrayBuffer);
	new Notice(t("已导出 {0}：{1}", "PDF", path));
}

export function showExportMenu(event: MouseEvent, ctx: ExportContext, defaults: ExportDefaults = { scale: 3, background: "skin" }): void {
	const fail = (what: string) => (e: unknown) => new Notice(t("{0}失败：{1}", what, String((e as Error)?.message ?? e)));
	const bgLabel = defaults.background === "white" ? t("白底") : defaults.background === "transparent" ? t("透明背景") : t("跟随外观");
	const menu = new Menu();
	menu.addItem((item) => item.setTitle(t("导出当前预览，包含尚未保存的修改")).setDisabled(true));
	menu.addSeparator();
	menu.addItem((item) =>
		item
			.setTitle(t("导出 PNG（{0}×，{1}）…", defaults.scale, bgLabel))
			.setIcon("image")
			.onClick(() => void exportPng(ctx, { scale: defaults.scale, background: defaults.background }).catch(fail(t("导出")))),
	);
	if (defaults.background !== "transparent") {
		menu.addItem((item) =>
			item
				.setTitle(t("导出 PNG（{0}×，{1}）…", defaults.scale, t("透明背景")))
				.setIcon("image")
				.onClick(() => void exportPng(ctx, { scale: defaults.scale, background: "transparent" }).catch(fail(t("导出")))),
		);
	}
	menu.addItem((item) =>
		item
			.setTitle(t("导出 SVG（{0}）…", bgLabel))
			.setIcon("file-code")
			.onClick(() => void exportSvg(ctx, { background: defaults.background }).catch(fail(t("导出")))),
	);
	menu.addItem((item) =>
		item
			.setTitle(t("导出 PDF（2×）…"))
			.setIcon("printer")
			.onClick(() => void exportPdf(ctx, { background: defaults.background }).catch(fail(t("导出")))),
	);
	menu.addSeparator();
	menu.addItem((item) =>
		item
			.setTitle(t("复制 PNG（{0}×）", defaults.scale))
			.setIcon("clipboard-copy")
			.onClick(() => void copyPng(ctx, { scale: defaults.scale, background: defaults.background }).catch(fail(t("复制")))),
	);
	menu.addItem((item) =>
		item.setTitle(t("复制源码")).setIcon("copy").onClick(() => {
			void navigator.clipboard.writeText(ctx.source);
			new Notice(t("源码已复制"));
		}),
	);
	showExcalidrawMenuItems(menu, ctx);
	menu.showAtMouseEvent(event);
}
