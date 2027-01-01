// @vitest-environment jsdom
import { render } from "pele";
import { beforeAll, expect, it } from "vitest";
import { treeViewSvgAdapter } from "../src/editor/treeViewSvgAdapter";
import { parseTreeView } from "../src/treeViewModel";

beforeAll(() => {
	Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null, configurable: true });
});

it("maps duplicate basenames by native DOM identity, refusing drift in order, kind or count", () => {
	const source = "treeView-beta\nsrc/\n    index.ts\ntest/\n    index.ts";
	const { roots } = parseTreeView(source);
	const svg = new DOMParser().parseFromString(render(source).svg, "image/svg+xml").querySelector("svg")!;
	const files = svg.querySelectorAll<SVGGElement>("g.pele-tree-file");
	const adapter = treeViewSvgAdapter(svg, roots)!;
	for (const [i, file] of Array.from(files).entries()) {
		expect(file.dataset.id).toBe("index.ts");
		const id = roots[i].children[0].id;
		expect(adapter.hit(file.firstElementChild)).toBe(id);
		expect(adapter.elementOf(id)).toBe(file);
	}
	expect(files.length).toBe(2);
	expect(treeViewSvgAdapter(svg, roots.slice().reverse())).toBeNull();
	files[0].classList.add("pele-tree-dir");
	expect(treeViewSvgAdapter(svg, roots)).toBeNull();
	files[0].remove();
	expect(treeViewSvgAdapter(svg, roots)).toBeNull();
});
