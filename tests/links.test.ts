import { describe, expect, it } from "vitest";
import { parseFlowchart, serializeFlowchart } from "../src/model";
import { clearNodeLink, setNodeLink } from "../src/flow/ops";

const source = [
	"flowchart TB",
	'    a["甲"]',
	'    b["乙"]',
	"    a --> b",
	"    class a xref",
	"    class a internal-link",
	"    classDef xref fill:#fff4e6,stroke:#e67700",
].join("\n");

describe("native internal links", () => {
	it("reads node classes from class lines", () => {
		const doc = parseFlowchart(source);
		expect(doc.nodes.find((n) => n.id === "a")?.classes).toEqual(["xref", "internal-link"]);
	});

	it("leaves class lines exactly as written when untouched", () => {
		const doc = parseFlowchart(source);
		expect(serializeFlowchart(doc)).toBe(source);
	});

	it("links a node by renaming it to the note and adding internal-link", () => {
		const doc = parseFlowchart(source);
		expect(setNodeLink(doc, "a", "内科学v9-c11-表1")).toBe(true);
		const out = serializeFlowchart(doc);
		expect(out).toContain('a["内科学v9-c11-表1"]');
		expect(out).toMatch(/class a .*internal-link/);
	});

	it("removes the class but keeps the label", () => {
		const doc = parseFlowchart(source);
		expect(clearNodeLink(doc, "a")).toBe(true);
		const node = doc.nodes.find((n) => n.id === "a");
		expect(node?.classes).toEqual(["xref"]);
	});
});
