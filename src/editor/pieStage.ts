import type { SvgStage } from "./svgStage";

function pieFrame(svg: SVGSVGElement) {
	const [x, y, width, height] = (svg.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
	if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return null;
	const transform = svg.querySelector(".pele-slices")?.getAttribute("transform") ?? "";
	const center = /^translate\(\s*(-?[\d.]+)[,\s]+(-?[\d.]+)\s*\)$/.exec(transform);
	return {
		width, height,
		cx: center ? Number(center[1]) - x : width / 2,
		cy: center ? Number(center[2]) - y : height / 2,
	};
}

/** Keep the pie center fixed when Pele switches between inside and outside labels. */
export class PieStage {
	private reference: ReturnType<typeof pieFrame> = null;
	private selected = "";

	constructor(private readonly stage: SvgStage, focus: (label: string) => void) {
		stage.root.classList.add("pg-preview-viewport", "is-scale-stable");
		stage.svgSlot.classList.add("pg-preview-body");
		stage.interactions = {
			click: target => {
				const hit = target.closest(".pele-slice[data-id], .pele-legend-item[data-id]");
				const label = hit?.getAttribute("data-id") ?? "";
				this.select(label);
				if (label) focus(label);
			},
		};
	}

	fit(): void {
		this.reference = null;
		this.refresh();
	}

	colors(): Map<string, string> {
		const colors = new Map<string, string>();
		this.stage.currentSvg?.querySelectorAll("path.pele-slice[data-id]").forEach(slice => {
			colors.set(slice.getAttribute("data-id")!, slice.getAttribute("fill") ?? "");
		});
		return colors;
	}

	refresh(): void {
		const { currentSvg: svg, root } = this.stage;
		if (!svg) return;
		const frame = pieFrame(svg);
		if (frame) {
			const ref = this.reference ??= frame;
			root.style.setProperty("--pg-preview-reference-width", String(ref.width));
			root.style.setProperty("--pg-preview-reference-height", String(ref.height));
			const dx = ref.width / 2 + frame.cx - ref.cx;
			const dy = ref.height / 2 + frame.cy - ref.cy;
			const left = "50cqw - " + dx + " * var(--pg-preview-unit)";
			const top = "50cqh - " + dy + " * var(--pg-preview-unit)";
			this.stage.setLayerBounds(
				"calc(" + frame.width + " * var(--pg-preview-unit))",
				"calc(" + frame.height + " * var(--pg-preview-unit))",
				left, top,
			);
		}
		this.select(this.selected);
	}

	select(label: string): void {
		this.selected = label;
		const { currentSvg: svg, overlay } = this.stage;
		overlay.replaceChildren();
		if (!svg || !label) return;
		const slice = Array.from(svg.querySelectorAll("path.pele-slice")).find(path => path.getAttribute("data-id") === label);
		const path = slice?.getAttribute("d");
		if (!slice || !path) return;
		const outline = overlay.ownerDocument.createElementNS("http://www.w3.org/2000/svg", "path");
		outline.setAttribute("d", path);
		const transform = slice.closest(".pele-slices")?.getAttribute("transform");
		if (transform) outline.setAttribute("transform", transform);
		outline.classList.add("pg-pie-outline");
		overlay.append(outline);
	}
}
