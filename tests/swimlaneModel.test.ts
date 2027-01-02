import { readFileSync } from "node:fs";
import { parse, render } from "pele";
import { expect, it } from "vitest";
import { capabilityFor } from "../src/editCapability";
import { APPEARANCE_BEGIN, composeAppearance, parseAppearance, setManagedStyle, sourceOverrides } from "../src/flow/appearance";
import * as ops from "../src/flow/ops";
import { GALLERY2 } from "../src/gallery2";
import {
	isFlowchartSource, isSwimlaneDoc, isSwimlaneSource, parseFlowchart, serializeWithAnchors, SubgraphSourceError, type GraphDoc,
} from "../src/model";

const samples = readFileSync("docs/samples/examples/swimlane.md", "utf8")
	.split("\x60\x60\x60mermaid").slice(1).map(part => part.split("\x60\x60\x60")[0].trim());
const gallery = GALLERY2.find(item => item.type === "swimlane-beta")!;

function verify(source: string) {
	expect(parse(source)).toBeTruthy();
	expect(render(source, { autoDirection: false }).svg).toContain("pele-swimlane");
}

function roundTrip(doc: GraphDoc) {
	const { source } = serializeWithAnchors(doc, true);
	verify(source);
	return parseFlowchart(source);
}

it.each(["", " LR", " TB", " BT", " RL", "; A --> B", " LR; A --> B"])("recognizes swimlane-beta%s after trivia and YAML", suffix => {
	const source = "\n%% note\n---\ntitle: Work\n---\n%% more\nswimlane-beta" + suffix;
	expect(isSwimlaneSource(source)).toBe(true);
	expect(isFlowchartSource(source)).toBe(false);
	const doc = parseFlowchart(source);
	expect(isSwimlaneDoc(doc)).toBe(true);
	expect(doc.direction).toBe(suffix.match(/ [A-Z]{2}/)?.[0].trim() ?? "TB");
	if (suffix.includes(";")) expect(doc.edges).toHaveLength(1);
	expect(serializeWithAnchors(doc).source).toBe(source);
});

it.each(["SWIMLANE-BETA LR", "swimlane LR", "swimlane-beta2", "swimlane-beta-x", "---\ntitle: Demo\nswimlane-beta"])(
	"rejects %s", source => {
		expect(isSwimlaneSource(source)).toBe(false);
		expect(isSwimlaneDoc(parseFlowchart(source))).toBe(false);
	},
);

it.each(["graph", "FlowChart", "FLOWCHART-ELK"])("preserves %s spelling and inline statements", keyword => {
	const source = keyword + " LR; A-->B";
	const doc = parseFlowchart(source);
	expect(isFlowchartSource(source)).toBe(true);
	expect(isSwimlaneSource(source)).toBe(false);
	expect(doc.diagramKind).toBe("flowchart");
	expect(doc.edges).toHaveLength(1);
	ops.setDirection(doc, "TB");
	expect(serializeWithAnchors(doc, true).source).toMatch(new RegExp("^" + keyword + " TB"));
});

it.each([...samples, gallery.source, gallery.sourceEn])("round-trips and edits official/gallery example %#", source => {
	expect(samples).toHaveLength(14);
	expect(isSwimlaneSource(source)).toBe(true);
	const cap = capabilityFor(source);
	expect(cap).toMatchObject({ editor: "swimlane", safety: "full", unknown: [] });
	if (cap.editor !== "swimlane") throw new Error("Expected swimlane editor");
	const { doc } = cap.initial;
	expect(serializeWithAnchors(doc).source).toBe(source);
	const id = doc.nodes[0].id;
	expect(ops.renameNode(doc, id, "Updated")).toBe(true);
	const edited = roundTrip(doc);
	expect(edited.nodes.find(node => node.id === id)?.label).toBe("Updated");
	expect(edited.src?.text.split("\n")[0]).toBe(source.split("\n")[0]);
});

it("takes direction only from the swimlane header and preserves a top-level direction statement", () => {
	const source = "swimlane-beta\ndirection LR\nA --> B";
	const doc = parseFlowchart(source);
	expect(doc.direction).toBe("TB");
	expect(doc.src?.lines[1].kind).toBe("keep");
	expect(serializeWithAnchors(doc).source).toBe(source);
	expect(ops.setDirection(doc, "LR")).toBe(true);
	const lr = roundTrip(doc);
	expect(lr.src?.text).toBe(source.replace("beta", "beta LR"));
	ops.setDirection(lr, "TB");
	expect(roundTrip(lr).src?.text).toBe(source.replace("beta", "beta TB"));
	expect(parseFlowchart("graph TB\ndirection LR").direction).toBe("LR");
});

it("rejects a wrong-kind patch and keeps the swimlane keyword on canonical fallback", () => {
	const doc = parseFlowchart("swimlane-beta\nA --> B");
	doc.src!.lines[0].text = "flowchart TB";
	ops.renameNode(doc, "A", "First");
	expect(() => serializeWithAnchors(doc, true)).toThrow(SubgraphSourceError);
	verify(serializeWithAnchors(doc).source);
	delete doc.src;
	verify(serializeWithAnchors(doc).source);
});

it("adds, renames and removes the final empty lane with local patches", () => {
	let doc = parseFlowchart("swimlane-beta");
	const id = ops.addGroup(doc);
	expect(id).toBe("sg1");
	doc = roundTrip(doc);
	expect(doc.groups).toMatchObject([{ id, title: "新泳道", members: [] }]);
	expect(ops.renameGroup(doc, id, "Sales")).toBe(true);
	doc = roundTrip(doc);
	expect(doc.groups[0].title).toBe("Sales");
	expect(ops.unpackSubgraph(doc, id)).toBe(true);
	expect(roundTrip(doc).src?.text).toBe("swimlane-beta");
});

it("numbers lanes independently of nodes and avoids collisions with both", () => {
	const doc = parseFlowchart("swimlane-beta\nA --> B --> C --> D --> E\nsg1\nsg3");
	expect(ops.addGroup(doc)).toBe("sg2");
	expect(ops.addGroup(doc)).toBe("sg4");
	expect(roundTrip(doc).groups.map(g => g.id).sort()).toEqual(["sg2", "sg4"]);
});

it("adds the first node, moves a node between lanes and connects across lanes", () => {
	let doc = parseFlowchart("swimlane-beta LR\n  subgraph sales\n    A[Start]\n    B[Pay]\n  end");
	const id = ops.addGroup(doc, "Warehouse");
	doc = roundTrip(doc);
	const first = ops.addRoot(doc, "Ship", id);
	doc = roundTrip(doc);
	expect(doc.groups.find(g => g.id === id)?.members).toEqual([first]);
	expect(ops.moveNodesToGroup(doc, ["B"], id)).toBe(true);
	doc = roundTrip(doc);
	expect(doc.groups.find(g => g.id === id)?.members).toContain("B");
	expect(ops.connect(doc, "A", first)).not.toBeNull();
	doc = roundTrip(doc);
	expect(doc.edges[0]).toMatchObject({ from: "A", to: first });
	expect(ops.unpackSubgraph(doc, id)).toBe(true);
	doc = roundTrip(doc);
	expect(doc.groups).toMatchObject([{ id: "sales", members: ["A"] }]);
	expect(doc.nodes).toHaveLength(3);
});

it.each(["\n", "\r\n"])("keeps YAML and source overrides around managed styles with %j", eol => {
	const header = ["---", "title: Process", "---", "%% note", "swimlane-beta LR"].join(eol);
	const source = [header, "  accTitle: Work", "  accDescr: Steps", "  A[Plan] --> B[Ship]",
		"  classDef hot fill:#ff0000;", "  class A hot;", "  style B stroke:#000", "  linkStyle 0 stroke:#000"].join(eol);
	expect(capabilityFor(source)).toMatchObject({ safety: "full", unknown: [] });
	const doc = parseFlowchart(source);
	expect(serializeWithAnchors(doc).source).toBe(source);
	expect(sourceOverrides(doc)).toMatchObject([{ id: "A", classDefs: ["hot"] }]);
	const state = setManagedStyle(null, ["B"], { fill: "#e7f5ff" });
	const result = composeAppearance(serializeWithAnchors(doc), state, doc);
	expect(result.source.startsWith(header + eol + APPEARANCE_BEGIN + eol)).toBe(true);
	expect(parseAppearance(result.source)).toMatchObject({ graphSource: source, issue: null });
	verify(result.source);
});
