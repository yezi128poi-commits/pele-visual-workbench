import { render } from "pele";
import { describe, expect, it } from "vitest";
import { parseFlowchart, serializeWithAnchors } from "../src/model";
import {
	APPEARANCE_BEGIN,
	APPEARANCE_END,
	appearanceKey,
	classDefFillIds,
	clearManagedStyles,
	composeAppearance,
	explicitOverrideIds,
	parseAppearance,
	pruneAppearance,
	setManagedStyle,
	sourceOverrides,
	type AppearanceState,
} from "../src/flow/appearance";
import { EditorStore } from "../src/editor/store";

const SOURCE = "flowchart TB\n    A[甲] --> B[乙]";

function stateWith(entries: AppearanceState["entries"]): AppearanceState {
	return { version: 1, entries };
}

describe("flow appearance block", () => {
	it("ignores appearance markers and header-like text inside YAML scalars", () => {
		const prologue = ["---", "title: |", "  flowchart LR", `  ${APPEARANCE_BEGIN}`, `  ${APPEARANCE_END}`, "---", ""].join("\r\n");
		const source = prologue + SOURCE.replace(/\n/g, "\r\n");
		const doc = parseFlowchart(source);
		const state = stateWith({ A: { fill: "#e7f5ff" } });
		expect(parseAppearance(source)).toMatchObject({ present: false, graphSource: source });
		const composed = composeAppearance(serializeWithAnchors(doc), state, doc);
		expect(composed.source.startsWith(prologue + "flowchart TB\r\n" + APPEARANCE_BEGIN + "\r\n")).toBe(true);
		expect(parseAppearance(composed.source)).toMatchObject({ graphSource: source, issue: null });
	});

	it("composes after the header and round-trips through parseAppearance", () => {
		const doc = parseFlowchart(SOURCE);
		const base = serializeWithAnchors(doc);
		const state = setManagedStyle(null, ["A"], { fill: "#e7f5ff" })!;
		const composed = composeAppearance(base, state, doc);
		expect(composed.source.startsWith("flowchart TB\n" + APPEARANCE_BEGIN)).toBe(true);
		expect(composed.source).toContain("style A fill:#e7f5ff");
		expect(composed.source.endsWith(APPEARANCE_END + "\n    A[甲] --> B[乙]")).toBe(true);

		const parsed = parseAppearance(composed.source);
		expect(parsed.issue).toBeNull();
		expect(appearanceKey(parsed.state)).toBe(appearanceKey(state));
		expect(parsed.graphSource).toBe(base.source);
	});

	it("shifts stale anchors by the inserted block plus newlines", () => {
		const doc = parseFlowchart(SOURCE);
		const base = serializeWithAnchors(doc);
		const state = stateWith({ A: { fill: "#e7f5ff" }, B: { fill: "#ffe3e3" } });
		const composed = composeAppearance(base, state, doc);
		const anchor = base.anchors["node:A"];
		expect(anchor).toBeTruthy();
		const moved = composed.anchors["node:A"];
		const delta = composed.source.length - base.source.length;
		expect(moved.start - anchor.start).toBe(delta);
		expect(composed.source.slice(moved.start, moved.end)).toBe(base.source.slice(anchor.start, anchor.end));
	});

	it("reports a hand-edited style line instead of silently repairing", () => {
		const doc = parseFlowchart(SOURCE);
		const state = stateWith({ A: { fill: "#e7f5ff" } });
		const source = composeAppearance(serializeWithAnchors(doc), state, doc).source;
		const edited = source.replace("style A fill:#e7f5ff", "style A fill:#ff0000");
		const parsed = parseAppearance(edited);
		expect(parsed.issue).toContain("手动修改");
		expect(parsed.graphSource).not.toContain(APPEARANCE_BEGIN);
	});

	it("strips a closed but malformed block so reset can remove it", () => {
		const broken = SOURCE + "\n" + APPEARANCE_BEGIN + "\n" + "%% pele-editor appearance v1 {broken" + "\n" + APPEARANCE_END;
		const parsed = parseAppearance(broken);
		expect(parsed.issue).toContain("无法解析");
		expect(parsed.graphSource).toBe(SOURCE);
	});

	it("keeps explicit source styles visible and prunes removed nodes", () => {
		const doc = parseFlowchart("flowchart TB\n    A[甲]\n    style A fill:#ff0000\n    B[乙]");
		const state = stateWith({ A: { fill: "#e7f5ff" }, gone: { fill: "#ffffff" } });
		expect(explicitOverrideIds(state, doc)).toEqual(["A"]);
		const pruned = pruneAppearance(state, doc);
		expect(Object.keys(pruned!.entries)).toEqual(["A"]);
	});

	it("clears one node or the whole state", () => {
		const state = stateWith({ A: { fill: "#e7f5ff" }, B: { fill: "#ffe3e3" } });
		const one = clearManagedStyles(state, ["A"])!;
		expect(Object.keys(one.entries)).toEqual(["B"]);
		expect(clearManagedStyles(one, ["B"])).toBeNull();
		expect(clearManagedStyles(state)).toBeNull();
	});

	it("keeps series metadata consistent when only part of it is cleared", () => {
		const state: AppearanceState = {
			version: 1,
			entries: { A: { fill: "#111111" }, B: { fill: "#222222" }, C: { fill: "#333333" } },
			series: { first: "#111111", last: "#333333", ids: ["A", "B", "C"] },
		};
		const partial = clearManagedStyles(state, ["B"])!;
		expect(partial.series?.ids).toEqual(["A", "C"]);
		expect(clearManagedStyles(partial, ["A", "B", "C"])).toBeNull();
	});

	it("treats a classDef assignment as a possible override", () => {
		const doc = parseFlowchart("flowchart TB\n    A[甲]\n    classDef hot fill:#ff0000\n    class A hot\n    B[乙]");
		const state = stateWith({ A: { fill: "#e7f5ff" }, B: { fill: "#ffe3e3" } });
		expect(explicitOverrideIds(state, doc)).toEqual(["A"]);
	});
});

describe("source overrides shown in the appearance panel", () => {
	it("reports explicit fill and assigned classDef as separate sources", () => {
		const doc = parseFlowchart(
			[
				"flowchart TB",
				"    A[甲]",
				"    style A fill:#ff0000,stroke:#00ff00",
				"    classDef hot fill:#e7f5ff",
				"    class A hot",
				"    B[乙]",
				"    class B missing",
				"    C[丙]",
			].join("\n"),
		);
		const overrides = sourceOverrides(doc);
		expect(overrides.map((o) => o.id)).toEqual(["A"]);
		expect(overrides[0].label).toBe("甲");
		expect(overrides[0].style).toBe("fill: #ff0000, stroke: #00ff00");
		expect(overrides[0].classDefs).toEqual(["hot"]);
	});

	it("limits the report to the current range", () => {
		const doc = parseFlowchart("flowchart TB\n    A[甲]\n    style A fill:#ff0000\n    B[乙]\n    style B fill:#00ff00");
		expect(sourceOverrides(doc, ["B"]).map((o) => o.id)).toEqual(["B"]);
	});

	it("ignores stroke-only source styles because they do not override fill", () => {
		const doc = parseFlowchart("flowchart TB\n    A[甲]\n    style A stroke:#ff0000\n    B[乙]");
		expect(sourceOverrides(doc)).toEqual([]);
	});

	it("ignores classDefs that only set stroke or fill-opacity", () => {
		const doc = parseFlowchart(
			"flowchart TB\n    A[甲]\n    B[乙]\n    classDef plain stroke:#333333\n    classDef soft fill-opacity:0.5\n    class A plain\n    class B soft",
		);
		expect(sourceOverrides(doc)).toEqual([]);
	});

	it("reports a fill-setting classDef without inventing a final colour", () => {
		const doc = parseFlowchart("flowchart TB\n    A[甲]\n    classDef hot fill:#e7f5ff\n    class A hot");
		const overrides = sourceOverrides(doc);
		expect(overrides).toHaveLength(1);
		expect(overrides[0].classDefs).toEqual(["hot"]);
		expect(overrides[0].style).toBeUndefined();
	});

	it("splits comma-separated classDef names without dropping the second class", () => {
		const doc = parseFlowchart(
			"flowchart TB\n    A[甲]\n    B[乙]\n    classDef foo,bar fill:#ff0000\n    class A foo\n    class B bar",
		);
		const overrides = sourceOverrides(doc);
		expect(overrides.map((o) => [o.id, o.classDefs])).toEqual([
			["A", ["foo"]],
			["B", ["bar"]],
		]);
	});

	it("ignores a classDef whose semicolon-joined fill Pele renders invalid", () => {
		const doc = parseFlowchart(
			"flowchart TB\n    A[甲]\n    classDef broken fill:#f00;stroke:#333\n    class A broken",
		);
		expect(sourceOverrides(doc)).toEqual([]);
	});

	it("reports a fill-setting classDef with a harmless trailing semicolon", () => {
		const doc = parseFlowchart(
			"flowchart TB\n    A[甲]\n    classDef ok fill:#f00;\n    class A ok",
		);
		const overrides = sourceOverrides(doc);
		expect(overrides.map((o) => [o.id, o.classDefs])).toEqual([["A", ["ok"]]]);
	});
});

const attention = "\n  classDef attention fill:#fff2cc,stroke:#d6a500,color:#111;\n  class A attention;";

function renderedFill(source: string, id: string) {
	const svg = render(source, { autoDirection: false }).svg;
	const rect = svg.split('data-id="' + id + '"')[1]?.match(/<rect\b[^>]*>/)?.[0];
	return rect?.match(/(?:;|style=")fill:([^;"]+)/)?.[1];
}

describe.each(["swimlane-beta LR", "flowchart TB"])("managed fills on %s", header => {
	const graph = header + "\n  A[Review] --> B[Ship]";
	const source = graph + attention;

	it("skips single fills and series on class-controlled nodes without a dirty or undo step", () => {
		const store = new EditorStore(source);
		expect(classDefFillIds(store.doc)).toEqual(new Set(["A"]));
		expect(store.applyManagedStyle(["A"], { fill: "#123456" })).toBe(false);
		expect(store.applySeries(["A"], "#123456", "#abcdef")).toBe(false);
		expect(store.appearance).toBeNull();
		expect(store.canUndo).toBe(false);
		expect(store.dirty).toBe(false);
		expect(store.source).toBe(source);
		expect(renderedFill(store.source, "A")).toBe("#fff2cc");
	});

	it("samples only eligible nodes, then saves and reopens a consistent managed block", () => {
		const store = new EditorStore(source);
		expect(store.applySeries(["A", "B"], "#123456", "#abcdef")).toBe(true);
		expect(store.appearance?.entries).toEqual({ B: { fill: "#123456" } });
		expect(store.appearance?.series?.ids).toEqual(["B"]);
		expect(store.appearanceStyleLines).toEqual(["style B fill:#123456"]);
		store.markSaved();
		expect(store.applyManagedStyle(["A"], { fill: "#abcdef" })).toBe(false);
		expect(store.dirty).toBe(false);
		const reopened = new EditorStore(store.original);
		expect(reopened.appearanceIssue).toBeNull();
		expect(reopened.source).toBe(store.original);
		expect(reopened.appearance).toEqual(store.appearance);
		expect(renderedFill(reopened.source, "A")).toBe("#fff2cc");
		expect(renderedFill(reopened.source, "B")).toBe("#123456");
		expect(store.undo()).toBe(true);
		expect(store.source).toBe(source);
	});

	it("preserves other properties when a class is assigned in the drawer, including undo and redo", () => {
		const store = new EditorStore(graph);
		store.applySeries(["A", "B"], "#123456", "#abcdef");
		store.applyManagedStyle(["A"], { stroke: "#987654", dashed: true });
		const before = store.source;
		store.loadSource(before + attention);
		expect(store.appearance?.entries).toEqual({ A: { stroke: "#987654", dashed: true }, B: { fill: "#abcdef" } });
		expect(store.appearance?.series?.ids).toEqual(["B"]);
		expect(store.source).toContain("style A stroke:#987654,stroke-dasharray:4 3");
		expect(renderedFill(store.source, "A")).toBe("#fff2cc");
		const after = store.source;
		expect(parseAppearance(after)).toMatchObject({ state: store.appearance, issue: null, graphSource: source });
		expect(new EditorStore(after).source).toBe(after);
		store.undo();
		expect(store.source).toBe(before);
		store.redo();
		expect(store.source).toBe(after);
	});

	it("prunes the last fill and its series, but still locks genuinely tampered blocks", () => {
		const store = new EditorStore(graph);
		store.applySeries(["A"], "#123456", "#abcdef");
		const before = store.source;
		store.loadSource(before + attention);
		expect(store.appearance).toBeNull();
		expect(store.source).toBe(source);
		expect(store.appearanceIssue).toBeNull();
		store.loadSource(before.replace("style A fill:#123456", "style A fill:#abcdef") + attention);
		expect(store.appearanceIssue).toContain("手动修改");
	});

	it("applies mixed patches to inline classes and ignores stroke-only classes", () => {
		const store = new EditorStore(header + "\n  A[Review]:::hot --> B[Ship]:::plain\n  classDef hot fill:#fff2cc;\n  classDef plain stroke:#111;");
		expect(store.applyManagedStyle(["A", "B"], { fill: "#123456", stroke: "#987654" })).toBe(true);
		expect(store.appearance?.entries).toEqual({ A: { stroke: "#987654" }, B: { fill: "#123456", stroke: "#987654" } });
		expect(renderedFill(store.source, "A")).toBe("#fff2cc");
		expect(renderedFill(store.source, "B")).toBe("#123456");
		expect(parseAppearance(store.source).issue).toBeNull();
	});
});

describe("EditorStore appearance integration", () => {
	it("writes the block into source, undo removes it, and reopening restores it", () => {
		const store = new EditorStore(SOURCE);
		expect(store.source).toBe(SOURCE);
		store.applyManagedStyle(["A", "B"], { fill: "#e7f5ff" });
		expect(store.dirty).toBe(true);
		expect(store.source).toContain(APPEARANCE_BEGIN);
		expect(store.managedStyleCount).toBe(2);

		const reopened = new EditorStore(store.source);
		expect(reopened.appearanceIssue).toBeNull();
		expect(reopened.managedStyleCount).toBe(2);
		expect(reopened.source).toBe(store.source);

		expect(store.undo()).toBe(true);
		expect(store.managedStyleCount).toBe(0);
		expect(store.source).toBe(SOURCE);
	});

	it("applies a series in selection order and keeps explicit source styles", () => {
		const store = new EditorStore("flowchart TB\n    A[甲]\n    style A fill:#ff0000\n    B[乙]\n    C[丙]");
		store.applySeries(["C", "B", "A"], "#1d90d7", "#c421bf");
		expect(store.appearance?.series?.ids).toEqual(["C", "B", "A"]);
		expect(store.appearance?.entries.C.fill).toBe("#1d90d7");
		expect(store.appearance?.entries.A.fill).toBe("#c421bf");
		expect(store.appearanceOverrides).toEqual(["A"]);
		expect(renderedFill(store.source, "A")).toBe("#ff0000");
	});
});
