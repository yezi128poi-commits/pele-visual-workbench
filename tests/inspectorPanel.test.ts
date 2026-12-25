// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import { EditorStore } from "../src/editor/store";
import { Inspector } from "../src/editor/inspector";
import { installDomHelpers } from "./domHelpers";

beforeAll(() => installDomHelpers());

const SOURCE = [
	"flowchart TB",
	"    A[甲]",
	"    style A fill:#ff0000",
	"    B[乙]",
	"    C[丙]",
	"    A --> B",
].join("\n");

const GROUP_SOURCE = [
	"flowchart TB",
	"    subgraph s1 [一组]",
	"        A[甲] --> B[乙]",
	"    end",
	"    C[丙]",
].join("\n");

function mount(source = SOURCE): { store: EditorStore; host: HTMLElement; inspector: Inspector } {
	const store = new EditorStore(source);
	const host = document.createElement("div");
	const app = {
		metadataCache: { getFirstLinkpathDest: () => null },
		workspace: { openLinkText: () => undefined },
	} as never;
	const inspector = new Inspector(host, {
		app,
		store,
		canvas: {} as never,
		editText: () => undefined,
	});
	return { store, host, inspector };
}

function headings(host: HTMLElement): string[] {
	return Array.from(host.querySelectorAll(".pg-inspector-head h4")).map((el) => el.textContent ?? "");
}

describe("inspector panel state regression", () => {
	it("no selection: chart appearance first, then the properties/tips panel", () => {
		const { host, inspector } = mount();
		inspector.render();
		expect(headings(host)).toEqual(["图表外观", "属性"]);
		expect(host.querySelector(".pg-appearance-head")).toBeTruthy();
		expect(host.querySelector(".pg-appearance-swatches")).toBeNull();
		expect(host.textContent).toContain("先在画布上选中节点");
	});

	it("single node: node content first, chart appearance second", () => {
		const { store, host, inspector } = mount();
		store.select({ kind: "nodes", ids: ["A"] });
		inspector.render();
		expect(headings(host)).toEqual(["节点", "图表外观"]);
		const firstHead = host.querySelector(".pg-inspector-head");
		expect(firstHead?.textContent).toContain("节点");
		const appearance = host.querySelector(".pg-appearance-head");
		expect(appearance).toBeTruthy();
		expect(firstHead!.compareDocumentPosition(appearance! as Node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(host.textContent).toContain("笔记链接（原生）");
	});

	it("multiple nodes: selection actions first, chart appearance second", () => {
		const { store, host, inspector } = mount();
		store.select({ kind: "nodes", ids: ["A", "B"] });
		inspector.render();
		expect(headings(host)).toEqual(["已选中 2 个节点", "图表外观"]);
		expect(host.querySelectorAll(".pg-appearance-swatch")).toHaveLength(8);
		expect(host.textContent).toContain("打包为子图");
		expect(host.textContent).toContain("删除所选");
	});

	it("edge selection: only the edge panel, no unrelated node appearance", () => {
		const { store, host, inspector } = mount();
		const edge = store.doc.edges[0];
		expect(edge).toBeTruthy();
		store.select({ kind: "edge", key: edge!.key });
		inspector.render();
		expect(headings(host)).toEqual(["连线"]);
		expect(host.querySelector(".pg-appearance-head")).toBeNull();
		expect(host.querySelector(".pg-appearance-swatches")).toBeNull();
		expect(host.querySelector(".pg-edge-preview")).toBeTruthy();
	});

	it("group selection: only the subgraph panel, no chart appearance", () => {
		const { store, host, inspector } = mount(GROUP_SOURCE);
		expect(store.doc.groups).toHaveLength(1);
		store.select({ kind: "group", id: store.doc.groups[0].id });
		inspector.render();
		expect(headings(host)).toEqual(["子图"]);
		expect(host.querySelector(".pg-appearance-head")).toBeNull();
		expect(host.textContent).toContain("取消子图");
		expect(host.textContent).toContain("个成员");
	});

	it("packs a single selected node into a source-preserving subgraph", () => {
		const { store, host, inspector } = mount(GROUP_SOURCE);
		store.select({ kind: "nodes", ids: ["A"] });
		inspector.render();
		Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find((button) => button.textContent === "打包为子图")!.click();
		expect(store.doc.groups).toHaveLength(2);
		expect(store.doc.groups[1]).toMatchObject({ parent: "s1", members: ["A"] });
		expect(store.source).toContain('subgraph sg2["子图"]');
		expect(store.source).toContain("A[甲]");
		expect(store.source).toContain("A[甲] --> B[乙]");
	});

	it("edits a nested group's direction and parent from the inspector", () => {
		const source = [
			"flowchart TB",
			"    subgraph outer [Outer]",
			"        subgraph inner [Inner]",
			"            A",
			"        end",
			"    end",
			"    subgraph destination [Destination]",
			"        B",
			"    end",
		].join(String.fromCharCode(10));
		const { store, host, inspector } = mount(source);
		store.select({ kind: "group", id: "inner" });
		inspector.render();
		const selects = host.querySelectorAll<HTMLSelectElement>("select.pg-input");
		expect(selects).toHaveLength(2);
		selects[0].value = "LR";
		selects[0].dispatchEvent(new Event("change", { bubbles: true }));
		expect(store.doc.groups.find((group) => group.id === "inner")?.direction).toBe("LR");
		selects[1].value = "destination";
		selects[1].dispatchEvent(new Event("change", { bubbles: true }));
		expect(store.doc.groups.find((group) => group.id === "inner")?.parent).toBe("destination");
		expect(store.source).toContain("subgraph inner [Inner]");
		expect(store.source).toContain("direction LR");
		expect(store.source).toContain("subgraph destination [Destination]");
	});

	it("selected node: source style is reported collapsed, not as an editable palette", () => {
		const { store, host, inspector } = mount();
		store.select({ kind: "nodes", ids: ["A"] });
		inspector.render();
		const details = host.querySelector("details.pg-source-overrides") as HTMLDetailsElement | null;
		expect(details).toBeTruthy();
		expect(details?.open).toBe(false);
		const summary = details?.querySelector("summary")?.textContent ?? "";
		expect(summary).toContain("源码覆盖");
		expect(summary).toContain("1 个节点");
		expect(summary).toContain("源码样式优先");
		expect(details?.querySelector(".pg-source-override-value")?.textContent).toBe("fill: #ff0000");
	});

	it("switching the appearance range to all nodes keeps one appearance section and lists every node", () => {
		const { host, inspector } = mount();
		inspector.render();
		const all = Array.from(host.querySelectorAll("button")).find((b) => b.textContent === "全部节点") as HTMLButtonElement;
		all.click();
		expect(headings(host)).toEqual(["图表外观", "属性"]);
		expect(host.querySelectorAll(".pg-appearance-swatch")).toHaveLength(8);
		expect(host.textContent).toContain("源码覆盖");
	});

	it.each([
		{
			name: "no selection",
			source: SOURCE,
			select: () => undefined,
			cards: 2,
		},
		{
			name: "single node",
			source: SOURCE,
			select: (store: EditorStore) => store.select({ kind: "nodes", ids: ["A"] }),
			cards: 2,
		},
		{
			name: "multiple nodes",
			source: SOURCE,
			select: (store: EditorStore) => store.select({ kind: "nodes", ids: ["A", "B"] }),
			cards: 2,
		},
		{
			name: "edge",
			source: SOURCE,
			select: (store: EditorStore) => store.select({ kind: "edge", key: store.doc.edges[0].key }),
			cards: 1,
		},
		{
			name: "group",
			source: GROUP_SOURCE,
			select: (store: EditorStore) => store.select({ kind: "group", id: store.doc.groups[0].id }),
			cards: 1,
		},
	])("wraps the $name panel in $cards top-level card(s)", ({ source, select, cards }) => {
		const { store, host, inspector } = mount(source);
		select(store);
		inspector.render();
		const sections = Array.from(host.querySelectorAll(".pg-inspector-section"));
		expect(sections).toHaveLength(cards);
		for (const section of sections) {
			const directHeads = Array.from(section.children).filter((child) => child.classList.contains("pg-inspector-head"));
			expect(directHeads).toHaveLength(1);
			expect(section.textContent?.trim().length).toBeGreaterThan(0);
		}
	});
});
