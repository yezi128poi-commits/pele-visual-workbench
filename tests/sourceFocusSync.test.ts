// @vitest-environment jsdom
import { render } from "pele";
import { beforeAll, expect, it, vi } from "vitest";
import { createSmartCodeEditor } from "../src/editor/smartCodeEditor";
import { bindSourceFocusSync, indexSourceFocus } from "../src/editor/sourceFocusSync";
import { mountSvg } from "../src/mountSvg";
import { guideFor } from "../src/syntaxGuides";
import { testRuntime } from "./cm6Fixture";

beforeAll(() => {
	Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null, configurable: true });
});

function fixture(source: string) {
	const body = document.createElement("div");
	const svg = mountSvg(body, render(source).svg);
	const kind = guideFor(source)!.kind;
	const index = indexSourceFocus(svg, source, kind);
	function ids(line: number) {
		return Array.from(index.forLine(line) ?? [], target => {
			const el = target.elements[0];
			return el.getAttribute("data-id") ?? el.parentElement?.getAttribute("data-id");
		});
	}
	return { body, svg, kind, index, ids };
}

it("maps duplicate EventModeling names by timeframe and shared data cards by reference", () => {
	const source = [
		"eventmodeling", "%% example", "timeframe 02 command AddItem [[AddItem01]]",
		"timeframe 03 event ItemAdded [[ItemAdded]]", "timeframe 04 command AddItem [[AddItem02]]",
		"timeframe 05 event ItemAdded [[ItemAdded]]", "", "data AddItem01 {", "  price: number", "}",
		"data AddItem02 {", "  price: 10", "}", "data ItemAdded {", "  price: 20", "}",
	].join("\r\n");
	const { svg, index, ids } = fixture(source);
	expect(ids(9)).toEqual(["02"]);
	expect(ids(12)).toEqual(["04"]);
	expect(ids(15)).toEqual(["03", "05"]);
	const card = index.forClick(svg.querySelector('[data-id="02"] .pele-em-data')!)!;
	expect([...card.definitions, ...card.references]).toEqual([3, 8]);
	expect(index.forClick(svg.querySelector(".pele-em-lane .pele-cluster-label")!)).toBeUndefined();
});

it("links state transitions and composite titles without selecting the composite frame", () => {
	const { svg, index, ids } = fixture('stateDiagram-v2\n[*] --> Draft\nDraft --> Review\nstate Review {\nA --> B\n}');
	expect(ids(3)).toEqual(["Draft", "Review"]);
	expect(ids(5)).toEqual(["A", "B"]);
	const title = index.forClick(svg.querySelector(".pele-cluster-label")!)!;
	expect([...title.definitions, ...title.references]).toEqual([4, 3]);
	expect(title.elements[0].localName).toBe("text");
	expect(index.forClick(svg.querySelector(".pele-cluster")!)).toBeUndefined();
});

it("groups both sequence actor instances while excluding lifelines and messages", () => {
	const { svg, index, ids } = fixture("sequenceDiagram\nparticipant A as Client\nparticipant B as Server\nA->>B: Request\nB-->>A: Response");
	expect(ids(4)).toEqual(["A", "B"]);
	const actor = index.forClick(svg.querySelector('.pele-actor[data-id="A"] text')!)!;
	expect(actor.elements).toHaveLength(2);
	expect([...actor.definitions, ...actor.references]).toEqual([2, 4, 5]);
	expect(index.forClick(svg.querySelector(".pele-lifeline")!)).toBeUndefined();
	expect(index.forClick(svg.querySelector(".pele-edge-label text")!)).toBeUndefined();
});

it("pairs Sankey rectangles with their labels even for quoted Unicode endpoints", () => {
	const { svg, index, ids } = fixture('sankey\n"广告,活动",访问,100\n访问,购买,20');
	expect(ids(2)).toEqual(["广告,活动", "访问"]);
	const node = index.forClick(svg.querySelector('rect[data-id="访问"]')!)!;
	expect(index.forClick(svg.querySelector('g[data-id="访问"] text')!)).toBe(node);
	expect([...node.references]).toEqual([2, 3]);
});

it.each([
	["erDiagram\nCUSTOMER ||--o{ ORDER : places\nCUSTOMER {\n string id PK\n}", 4, "CUSTOMER", 3, 2, "ORDER"],
	["classDiagram\nclass Foo {\n +save()\n}\nFoo <|-- Bar", 3, "Foo", 2, 5, "Bar"],
	["requirementDiagram\nrequirement r1 {\n id: 1\n text: Save\n risk: low\n verifymethod: test\n}\nelement e1 {\n type: service\n}\ne1 - satisfies -> r1", 5, "r1", 2, 11, "e1"],
] as const)("links fields to the enclosing declaration and separates relationship references in %s", (source, field, id, definition, reference, other) => {
	const { ids, index } = fixture(source);
	expect(ids(field)).toEqual([id]);
	expect(ids(reference).sort()).toEqual([id, other].sort());
	const [node] = index.forLine(field)!;
	expect([...node.definitions, ...node.references]).toEqual([definition, reference]);
});

it("selects only C4 boundary titles and maps nested systems independently", () => {
	const { ids, index, svg } = fixture('C4Context\nPerson(user, "User")\nSystem_Boundary(b, "Boundary") {\n System(sys, "Service")\n}\nRel(user, sys, "Calls")');
	expect(ids(3)).toEqual(["b"]);
	expect(ids(4)).toEqual(["sys"]);
	expect(ids(6)).toEqual(["user", "sys"]);
	expect(index.forClick(svg.querySelector(".pele-c4-boundary rect")!)).toBeUndefined();
	expect(index.forClick(svg.querySelector(".pele-c4-system .pele-label")!)?.definitions).toEqual(new Set([4]));
});

it("uses unambiguous labels as a fallback and never targets the SVG or its background", () => {
	const svg = mountSvg(document.createElement("div"), '<svg class="pele"><rect class="pele-bg" data-id="A"/><g class="pele-node"><text>Start</text></g><g class="pele-node"><text>End</text></g><g class="pele-node"><text>End</text></g></svg>');
	const index = indexSourceFocus(svg, "flowchart LR\nA[Start] --> B[End]\nA --> B", "flowchart");
	expect(index.forLine(2)?.size).toBe(1);
	expect(index.forClick(svg.querySelector("text")!)?.references).toEqual(new Set([3]));
	expect(index.forClick(svg.querySelector("rect")!)).toBeUndefined();
	expect(index.forClick(svg)).toBeUndefined();
});

it("uses a unique label for both frame and card when the host omits the ID", () => {
	const svg = mountSvg(document.createElement("div"), '<svg class="pele"><g class="pele-card"><text>AddItem</text></g></svg>');
	const index = indexSourceFocus(svg, "eventmodeling\ntimeframe 02 command AddItem [[AddItem01]]\ndata AddItem01 {\n  price: number\n}", "eventmodeling");
	const target = index.forClick(svg.querySelector("text")!)!;
	expect(index.forLine(4)?.has(target)).toBe(true);
	expect([...target.definitions, ...target.references]).toEqual([2, 3]);
});

it("keeps the same CM6 jump target lit across frame echoes on a shared data card", async () => {
	const source = "eventmodeling\ntimeframe 02 event Saved [[Result]]\ntimeframe 04 event Saved [[Result]]\ndata Result {\n  value: number\n}";
	const { body, svg, kind } = fixture(source);
	const editor = createSmartCodeEditor(document.body, { value: source, onChange: vi.fn(), runtime: testRuntime() });
	const sync = bindSourceFocusSync(body, editor);
	const node = svg.querySelector('.pele-node[data-id="04"]')!;
	const changes: MutationRecord[] = [];
	const watch = new MutationObserver(records => changes.push(...records));
	try {
		sync.mount(svg, source, kind);
		watch.observe(svg, { subtree: true, attributes: true, attributeFilter: ["class"] });
		for (const line of [3, 4, 3, 4]) {
			node.dispatchEvent(new MouseEvent("click", { bubbles: true }));
			await new Promise(resolve => window.requestAnimationFrame(resolve));
			expect(editor.getCursorLine()).toBe(line);
			expect(Array.from(svg.querySelectorAll(".pg-svg-focus"))).toEqual([node]);
		}
		expect(changes).toHaveLength(1);
	} finally {
		watch.disconnect();
		sync.dispose();
		editor.dispose();
	}
});

it("ignores pan, stale and detached targets, and clears focus on invalidation and disposal", () => {
	const source = "flowchart LR\nA --> B\nA[Start]";
	const { body, svg, kind } = fixture(source);
	const editor = createSmartCodeEditor(document.body, { value: source, onChange: vi.fn(), runtime: null });
	const sync = bindSourceFocusSync(body, editor);
	const jump = vi.spyOn(editor, "scrollToLine");
	const label = svg.querySelector('[data-id="A"] text')!;
	const click = () => label.dispatchEvent(new MouseEvent("click", { bubbles: true }));
	try {
		sync.mount(svg, source, kind);
		label.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: 30 }));
		click();
		expect(jump).not.toHaveBeenCalled();
		click();
		expect(editor.getCursorLine()).toBe(3);
		expect(svg.querySelectorAll(".pg-svg-focus")).toHaveLength(1);
		body.classList.add("pg-stale");
		click();
		sync.invalidate();
		body.classList.remove("pg-stale");
		click();
		expect(svg.querySelector(".pg-svg-focus")).toBeNull();
		sync.mount(svg, source, kind);
		sync.dispose();
		click();
		expect(jump).toHaveBeenCalledOnce();
		expect(svg.querySelector(".pg-svg-focus")).toBeNull();
	} finally { editor.dispose(); }
});
