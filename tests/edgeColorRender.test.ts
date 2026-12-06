// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import { render } from "pele";
import { mountSvg } from "../src/mountSvg";
import { parseFlowchart, serializeFlowchart } from "../src/model";
import * as ops from "../src/flow/ops";

beforeAll(() => {
	Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null, configurable: true });
});

const SRC = ["flowchart TB", "    A --> B", "    linkStyle 0 stroke:#ff0000,stroke-width:2"].join("\n");

function edgeGroup(source: string): SVGGElement {
	const host = document.createElement("div");
	mountSvg(host, render(source).svg);
	return host.querySelector('g.pele-edge[data-id="L_A_B_0"]') as SVGGElement;
}

describe("rendered edge colour", () => {
	it("renders the hand-written linkStyle colour and width", () => {
		const edge = edgeGroup(SRC);
		expect(edge.getAttribute("style")).toContain("stroke:#ff0000");
		expect(edge.getAttribute("style")).toContain("stroke-width:2");
	});

	it("renders only the last linkStyle entry, matching Pele's replacement rule", () => {
		const source = ["flowchart TB", "    A --> B", "    linkStyle 0 stroke:#ff0000", "    linkStyle 0 stroke-width:5"].join("\n");
		const edge = edgeGroup(source);
		expect(edge.getAttribute("style")).not.toContain("stroke:#ff0000");
		expect(edge.getAttribute("style")).toContain("stroke-width:5");

		const later = ["flowchart TB", "    A --> B", "    linkStyle 0 stroke:#ff0000", "    linkStyle 0 stroke-width:5", "    linkStyle 0 stroke:#0000ff"].join("\n");
		expect(edgeGroup(later).getAttribute("style")).toContain("stroke:#0000ff");
	});

	it("renders the managed override and keeps the other declarations", () => {
		const doc = parseFlowchart(SRC);
		const key = doc.edges[0].key;
		ops.setEdgeColor(doc, key, "#00ff00");
		const edge = edgeGroup(serializeFlowchart(doc));
		expect(edge.getAttribute("style")).toContain("stroke:#00ff00");
		expect(edge.getAttribute("style")).toContain("stroke-width:2");
	});
});
