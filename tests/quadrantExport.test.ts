// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import { render } from "pele";
import { mountSvg } from "../src/mountSvg";
import { captureSvg } from "../src/snapshot";

beforeAll(() => {
	Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null, configurable: true });
});

const SOURCE = [
	"quadrantChart",
	"    title 点样式",
	"    x-axis 低 --> 高",
	"    y-axis 低 --> 高",
	"    quadrant-1 Q1",
	"    quadrant-2 Q2",
	"    quadrant-3 Q3",
	"    quadrant-4 Q4",
	"    离线导出: [0.2, 0.9] radius: 9, color: #ff0000, stroke-color: #00ff00, stroke-width: 3px",
	"    在线同步: [0.7, 0.6]",
].join(String.fromCharCode(10));

function host(): HTMLElement {
	const el = document.createElement("div");
	mountSvg(el, render(SOURCE).svg);
	document.body.appendChild(el);
	return el;
}

describe("quadrant points in Pele output", () => {
	it("keeps data-id, radius and native style on circle.pele-point", () => {
		const el = host();
		const a = el.querySelector('circle.pele-point[data-id="离线导出"]');
		expect(a).not.toBeNull();
		expect(a?.getAttribute("r")).toBe("9");
		const style = a?.getAttribute("style") ?? "";
		expect(style).toContain("fill:#ff0000");
		expect(style).toContain("stroke:#00ff00");
		expect(style).toContain("stroke-width:3px");
		const b = el.querySelector('circle.pele-point[data-id="在线同步"]');
		expect(b).not.toBeNull();
		expect(b?.getAttribute("r")).toBe("5");
		el.remove();
	});

	it("captures the same point styles into an export snapshot", () => {
		const el = host();
		const svg = el.querySelector<SVGSVGElement>("svg.pele");
		expect(svg).not.toBeNull();
		const snapshot = captureSvg(svg!);
		expect(snapshot.width).toBeGreaterThan(0);
		const parsed = new DOMParser().parseFromString(snapshot.svg, "image/svg+xml");
		const a = parsed.querySelector('circle[data-id="离线导出"]');
		expect(a).not.toBeNull();
		expect(a?.getAttribute("r")).toBe("9");
		const style = a?.getAttribute("style") ?? "";
		expect(style).toContain("fill:#ff0000");
		expect(style).toContain("stroke:#00ff00");
		expect(style).toContain("stroke-width:3px");
		el.remove();
	});
});
