// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exportPdf, PDF_SCALE, type ExportContext, type PdfExportOptions } from "../src/export";
import type { Pele } from "../src/editor/canvas";

function fakeContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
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
let pdfs: ArrayBuffer[] = [];

beforeEach(() => {
	pdfs = [];
	originalGetContext = HTMLCanvasElement.prototype.getContext;
	vi.stubGlobal("createEl", (tag: string) => document.createElement(tag));
	vi.stubGlobal("Image", FakeImage);
	vi.stubGlobal("CompressionStream", FakeCompressionStream);
	HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
		return fakeContext(this);
	} as unknown as typeof HTMLCanvasElement.prototype.getContext;
});

afterEach(() => {
	HTMLCanvasElement.prototype.getContext = originalGetContext;
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

function context(): ExportContext {
	const app = {
		vault: {
			getAbstractFileByPath: () => null,
			createFolder: async () => {},
			createBinary: async (_path: string, data: ArrayBuffer) => { pdfs.push(data); },
			create: async () => {},
		},
	} as unknown as ExportContext["app"];
	const pele = {
		render: () => ({ svg: '<svg class="pele" viewBox="0 0 100 50"><rect width="100" height="50" fill="#ffffff"/></svg>' }),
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
		expect(pdfs).toHaveLength(1);
		const text = new TextDecoder().decode(new Uint8Array(pdfs[0]!));
		expect(text).toContain("%PDF-1.4");
		expect(text).toContain("/Width 200 /Height 100");
		expect(text).toContain("/MediaBox [0 0 150 75]");
	});
});
