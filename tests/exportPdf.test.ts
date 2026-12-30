// @vitest-environment jsdom
import { inflateSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exportPdf, exportPng, PDF_SCALE, type ExportContext, type PdfExportOptions } from "../src/export";
import type { Pele } from "../src/editor/canvas";

const notice = vi.hoisted(() => vi.fn());
const NativeCompressionStream = globalThis.CompressionStream;
vi.mock("obsidian", async (importOriginal) => ({
	...await importOriginal<typeof import("obsidian")>(),
	Notice: class {
		constructor(message: string) { notice(message); }
	},
}));

function fakeContext(): CanvasRenderingContext2D {
	return {
		fillStyle: "",
		fillRect: () => {},
		drawImage: () => {},
		getImageData: (_x: number, _y: number, width: number, height: number) => ({
			data: new Uint8ClampedArray(width * height * 4),
			width,
			height,
		}),
	} as unknown as CanvasRenderingContext2D;
}

class FakeImage {
	onload: (() => void) | null = null;
	onerror: (() => void) | null = null;
	set src(_value: string) {
		queueMicrotask(() => this.onload?.());
	}
}

class FakeCompressionStream {
	readonly writable = new WritableStream<Uint8Array>({ write() {} });
	readonly readable: ReadableStream<Uint8Array>;
	constructor(_format: string) {
		this.readable = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(new Uint8Array([1, 2, 3]));
				controller.close();
			},
		});
	}
}

let originalGetContext: typeof HTMLCanvasElement.prototype.getContext;
let writes: ArrayBuffer[] = [];

beforeEach(() => {
	writes = [];
	notice.mockClear();
	originalGetContext = HTMLCanvasElement.prototype.getContext;
	vi.stubGlobal("createEl", (tag: string) => document.createElement(tag));
	vi.stubGlobal("Image", FakeImage);
	vi.stubGlobal("CompressionStream", FakeCompressionStream);
	HTMLCanvasElement.prototype.getContext = function () {
		return fakeContext();
	} as unknown as typeof HTMLCanvasElement.prototype.getContext;
});

afterEach(() => {
	HTMLCanvasElement.prototype.getContext = originalGetContext;
	document.body.replaceChildren();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

function context(width = 100, height = 50): ExportContext {
	const app = {
		vault: {
			getAbstractFileByPath: () => null,
			createFolder: async () => {},
			createBinary: async (_path: string, data: ArrayBuffer) => { writes.push(data); },
			create: async () => {},
		},
	} as unknown as ExportContext["app"];
	const pele = {
		render: () => ({ svg: `<svg xmlns="http://www.w3.org/2000/svg" class="pele" viewBox="0 0 ${width} ${height}"><rect width="100" height="50" fill="#ffffff"/></svg>` }),
	} as unknown as Pele;
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	svg.setAttribute("viewBox", "0 0 100 50");
	svg.setAttribute("width", "100");
	svg.setAttribute("height", "50");
	svg.setAttribute("class", "pele");
	const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
	rect.setAttribute("width", "100");
	rect.setAttribute("height", "50");
	rect.setAttribute("fill", "#ffffff");
	svg.appendChild(rect);
	svg.getBoundingClientRect = () => ({ x: 0, y: 0, top: 0, left: 0, right: 100, bottom: 50, width: 100, height: 50, toJSON: () => ({}) }) as DOMRect;
	document.body.appendChild(svg);
	return { app, pele, source: "flowchart TB\n A --> B", name: "contract", folder: "", svgEl: svg };
}

describe("PDF export contract", () => {
	it("always rasterizes at 2x and ignores a legacy scale option", async () => {
		expect(PDF_SCALE).toBe(2);
		const ctx = context();
		await exportPdf(ctx, { background: "transparent", scale: 4 } as unknown as PdfExportOptions);
		ctx.svgEl?.remove();
		expect(writes).toHaveLength(1);
		const text = new TextDecoder().decode(new Uint8Array(writes[0]!));
		expect(text).toContain("%PDF-1.4");
		expect(text).toContain("/Width 200 /Height 100");
		expect(text).toContain("/MediaBox [0 0 150 75]");
	});

	it.each(["write", "close"] as const)("rejects a failed compression %s without writing a PDF", async (stage) => {
		const problem = new Error(`deflate ${stage} failed`);
		vi.stubGlobal("CompressionStream", class extends FakeCompressionStream {
			override readonly writable = new WritableStream({
				[stage]() { throw problem; },
			});
		});
		await expect(exportPdf(context())).rejects.toBe(problem);
		expect(writes).toHaveLength(0);
	});

	it("writes a complete RGB stream with native compression", async () => {
		vi.stubGlobal("CompressionStream", NativeCompressionStream);
		await exportPdf(context(4, 2));
		expect(writes).toHaveLength(1);
		const pdf = Buffer.from(writes[0]!);
		const image = pdf.indexOf("/Subtype /Image");
		const start = pdf.indexOf("stream\n", image) + "stream\n".length;
		const end = pdf.indexOf("\nendstream", start);
		expect(inflateSync(pdf.subarray(start, end))).toEqual(Buffer.alloc(8 * 4 * 3));
	});
});

describe("raster export limits", () => {
	it.each([
		{ width: 10_000, height: 20, maxWidth: 8_192, maxHeight: 16 },
		{ width: 3_000, height: 3_000, maxWidth: 4_096, maxHeight: 4_096 },
	])("reduces a 4x export of $width × $height and notifies the user", async ({ width, height, maxWidth, maxHeight }) => {
		const bitmapSizes: Array<[number, number]> = [];
		vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (this: HTMLCanvasElement, callback) {
			bitmapSizes.push([this.width, this.height]);
			callback({ arrayBuffer: async () => new ArrayBuffer(1) } as Blob);
		});
		await exportPng(context(width, height), { scale: 4 });
		expect(writes).toHaveLength(1);
		expect(bitmapSizes).toEqual([[maxWidth, maxHeight]]);
		expect(notice).toHaveBeenCalledWith(expect.stringContaining("4× →"));
		expect(notice).toHaveBeenCalledWith(expect.stringContaining(`${maxWidth} × ${maxHeight} px`));
	});

	it("rejects a non-finite scale without allocating or encoding a canvas", async () => {
		const encode = vi.spyOn(HTMLCanvasElement.prototype, "toBlob");
		await expect(exportPng(context(), { scale: Infinity })).rejects.toThrow("位图导出尺寸或倍率无效");
		expect(encode).not.toHaveBeenCalled();
		expect(writes).toHaveLength(0);
	});
});
