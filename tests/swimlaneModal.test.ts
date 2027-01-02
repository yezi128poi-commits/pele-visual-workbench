// @vitest-environment jsdom
import type { App } from "obsidian";
import { render } from "pele";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { capabilityFor } from "../src/editCapability";
import { FlowEditorModal } from "../src/editor/modal";
import { openBlockEditor } from "../src/editorRegistry";
import { setLang } from "../src/i18n";
import { SourceModal } from "../src/sourceModal";
import { installDomHelpers } from "./domHelpers";

const actions = vi.hoisted(() => new Map<string, () => void>());
vi.mock("obsidian", async original => ({
	...await original<typeof import("obsidian")>(),
	Menu: class {
		addItem(build: (item: object) => void) {
			let label = "";
			build({
				setTitle(title: string) { label = title; return this; },
				setIcon() { return this; },
				setWarning() { return this; },
				onClick(action: () => void) { actions.set(label, action); },
			});
		}
		addSeparator() {}
		showAtPosition() {}
	},
}));

const dom = document;
const source = "swimlane-beta LR\n  subgraph sales[Sales]\n    A[Start]\n  end\n  B[Finish]\n  A --> B";
let modal: FlowEditorModal;

beforeAll(() => {
	installDomHelpers();
	Object.assign(SVGElement.prototype, {
		addClass: HTMLElement.prototype.addClass,
		removeClass: HTMLElement.prototype.removeClass,
		setCssStyles: HTMLElement.prototype.setCssStyles,
		getScreenCTM: () => null,
	});
});
afterEach(() => {
	modal.onClose();
	dom.body.replaceChildren();
	actions.clear();
	setLang("zh");
	vi.restoreAllMocks();
});

function graphOptions(text: string) {
	const pele = {
		render: vi.fn((draft: string, options?: Record<string, unknown>) =>
			render(draft, { ...options, measurer: { width: (s, size) => s.length * size * 0.6 } })),
	};
	const app = {} as App;
	Object.assign(app, { metadataCache: { getFirstLinkpathDest: () => null } });
	return { source: text, app, pele, onSave: async () => ({ ok: true as const }) };
}

function mount(editor: FlowEditorModal) {
	modal = editor;
	const root = dom.body.createDiv();
	Object.assign(modal, {
		modalEl: root, contentEl: root.createDiv(), titleEl: root.createDiv(),
		scope: { register: vi.fn(), unregister: vi.fn() },
	});
	modal.onOpen();
	return root;
}

function setup(text = source) {
	const cap = capabilityFor(text);
	if (cap.editor !== "swimlane" && cap.editor !== "flowchart") throw new Error("Expected graph");
	const options = graphOptions(text);
	const onOpenSource = vi.fn();
	const root = mount(new FlowEditorModal({ ...cap, ...options, onOpenSource }));
	const toolbar = (title: string) => root.querySelector<HTMLButtonElement>('.pg-toolbar button[title="' + title + '"]')!;
	const inspector = (label: string) => Array.from(root.querySelectorAll<HTMLButtonElement>(".pg-inspector button"))
		.find(button => button.textContent === label)!;
	const lane = (id: string) => root.querySelector('.pele-lane[data-id="' + id + '"]')!;
	const inline = () => root.querySelector<HTMLInputElement>(".pg-inline-edit")!;
	return { root, toolbar, inspector, lane, inline, store: modal["store"], pele: options.pele, onOpenSource };
}

function pointer(target: Element, type: string, x = 16) {
	target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: 40 }));
}

function select(target: Element) {
	pointer(target, "pointerdown");
	pointer(target, "pointerup");
}

it.each([["zh", "泳道图", "新建泳道"], ["en", "Swimlane", "Create lane"]] as const)(
	"opens the native swimlane canvas in %s", (lang, title, action) => {
		setLang(lang);
		const { root, toolbar, pele } = setup();
		expect(root.querySelector(".pg-chip")?.textContent).toBe(title);
		expect(toolbar(action)).toBeTruthy();
		expect(pele.render).toHaveBeenCalledWith(source, { idPrefix: "pg", autoDirection: false });
		expect(root.querySelector("svg.pele-swimlane")).toBeTruthy();
	},
);

it("creates and selects an empty lane, renames in place, undoes, redoes and unpacks", () => {
	const { toolbar, store, inline, lane } = setup("swimlane-beta");
	toolbar("新建泳道").click();
	expect(store.selection).toEqual({ kind: "group", id: "sg1" });
	expect(lane("sg1").classList.contains("pg-selected")).toBe(true);
	expect(inline().value).toBe("新泳道");
	const created = store.source;
	inline().value = "采购";
	inline().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
	expect(inline()).toBeNull();
	expect(store.source).toContain('subgraph sg1["采购"]');
	toolbar("撤销").click();
	expect(store.source).toBe(created);
	toolbar("撤销").click();
	expect(store.source).toBe("swimlane-beta");
	toolbar("重做").click();
	toolbar("重做").click();
	expect(store.doc.groups[0].title).toBe("采购");
	toolbar("删除 (Delete)").click();
	expect(store.source).toBe("swimlane-beta");
	expect(store.selection.kind).toBe("none");
});

it.each(["toolbar", "inspector", "menu"])("adds a node to the selected lane from the %s", via => {
	const { root, lane, store, toolbar, inspector } = setup();
	select(lane("sales"));
	expect(root.querySelector('[aria-label="子图方向"]')).toBeNull();
	expect(root.querySelector('[aria-label="移动泳道到"]')).toBeTruthy();
	if (via === "toolbar") toolbar("新建节点").click();
	if (via === "inspector") inspector("在此泳道新建节点").click();
	if (via === "menu") {
		pointer(lane("sales"), "contextmenu");
		expect(actions.has("重命名泳道")).toBe(true);
		expect(actions.has("取消泳道")).toBe(true);
		actions.get("在此泳道新建节点")!();
	}
	const id = store.selectedNodes[0];
	expect(store.doc.groups[0].members).toEqual(expect.arrayContaining(["A", id]));
	expect(store.doc.nodes.find(n => n.id === id)?.label).toBe("新节点");
	expect(root.querySelector('[aria-label="移动到泳道"]')).toBeTruthy();
	toolbar("撤销").click();
	expect(store.source).toBe(source);
});

it.each(["toolbar", "inspector", "menu"])("packs with the lane title through the %s", via => {
	const { root, toolbar, inspector, store, inline } = setup("swimlane-beta LR\n  A[Start]\n  B[Finish]");
	const node = root.querySelector('.pele-node[data-id="A"]')!;
	select(node);
	if (via === "toolbar") toolbar("打包为泳道").click();
	if (via === "inspector") inspector("打包为泳道").click();
	if (via === "menu") {
		pointer(node, "contextmenu");
		actions.get("打包为泳道")!();
	}
	expect(store.doc.groups).toMatchObject([{ title: "新泳道", members: ["A"] }]);
	expect(inline().value).toBe("新泳道");
});

it("treats default and unknown lane IDs as blank and offers lane creation there", () => {
	const { root, store, lane, inline } = setup();
	const synthetic = lane("__swimlane_default__");
	for (const id of ["__swimlane_default__", "future-generated-id"]) {
		select(lane("sales"));
		expect(store.selection.kind).toBe("group");
		synthetic.setAttribute("data-id", id);
		select(synthetic);
		expect(store.selection.kind).toBe("none");
		expect(root.querySelector(".pg-tips")?.textContent).toContain("泳道标题");
		pointer(synthetic, "dblclick");
		expect(inline()).toBeNull();
	}
	pointer(synthetic, "contextmenu");
	expect(actions.has("重命名泳道")).toBe(false);
	actions.get("新建泳道")!();
	expect(inline().value).toBe("新泳道");
});

it.each(["text", "rect"])("anchors LR rename to the lane header %s", kind => {
	const { lane, inline } = setup();
	const cluster = lane("sales");
	const label = cluster.querySelector("text.pele-cluster-label")!;
	if (kind === "rect") label.remove();
	const anchor = kind === "text" ? label : cluster.querySelectorAll("rect")[1];
	vi.spyOn(cluster, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 900, 300));
	vi.spyOn(anchor, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 60, 20, 120));
	pointer(anchor, "dblclick");
	expect(inline().style.left).toBe("40px");
	expect(inline().style.top).toBe("104px");
});

it("keeps selection and pan gestures render-free", () => {
	const { root, store, lane, pele } = setup();
	pele.render.mockClear();
	select(lane("sales"));
	select(root.querySelector(".pele-node")!);
	pointer(lane("sales"), "pointerdown");
	for (let i = 20; i < 80; i++) pointer(lane("sales"), "pointermove", i);
	pointer(lane("sales"), "pointerup", 80);
	expect(pele.render).not.toHaveBeenCalled();
	expect(store.dirty).toBe(false);
});

it("drags a live connector across lanes without a render or source edit", () => {
	const { root, store, pele } = setup("swimlane-beta LR\n  subgraph sales\n    A\n  end\n  subgraph ops\n    B\n  end");
	const svg = root.querySelector("svg.pele")!;
	const from = svg.querySelector('[data-id="A"]')!;
	const to = svg.querySelector('[data-id="B"]')!;
	vi.stubGlobal("DOMPoint", class {
		constructor(readonly x: number, readonly y: number) {}
		matrixTransform() { return this; }
	});
	Object.defineProperty(svg, "getScreenCTM", { value: () => ({ inverse: () => ({}) }) });
	vi.spyOn(from, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 20, 40, 40));
	Object.defineProperty(dom, "elementFromPoint", { configurable: true, value: () => to });
	try {
		pele.render.mockClear();
		pointer(from, "pointerdown");
		for (let x = 25; x < 200; x += 5) pointer(svg, "pointermove", x);
		expect(to.classList.contains("pg-connect-target")).toBe(true);
		pointer(svg, "pointercancel");
		expect(to.classList.contains("pg-connect-target")).toBe(false);
		expect(pele.render).not.toHaveBeenCalled();
		expect(store.dirty).toBe(false);
	} finally {
		Reflect.deleteProperty(dom, "elementFromPoint");
		vi.unstubAllGlobals();
	}
});

it("keeps the original source and selection if Pele rejects unpacking a lane", () => {
	const { lane, toolbar, store, pele } = setup();
	select(lane("sales"));
	pele.render.mockImplementationOnce(() => { throw new Error("Invalid draft"); });
	toolbar("删除 (Delete)").click();
	expect(store.source).toBe(source);
	expect(store.selection).toEqual({ kind: "group", id: "sales" });
	expect(store.canUndo).toBe(false);
});

it("switches controls and group direction with the code drawer and undo", () => {
	const { root, toolbar, store } = setup("flowchart LR\n  subgraph sales\n    A\n  end");
	select(root.querySelector(".pele-cluster")!);
	expect(root.querySelector('[aria-label="子图方向"]')).toBeTruthy();
	expect(toolbar("新建泳道")).toBeNull();
	const area = root.querySelector<HTMLTextAreaElement>("textarea.pg-code")!;
	area.value = store.source.replace("flowchart", "swimlane-beta");
	area.dispatchEvent(new Event("input"));
	area.dispatchEvent(new Event("blur"));
	expect(root.querySelector(".pg-chip")?.textContent).toBe("泳道图");
	expect(toolbar("新建泳道")).toBeTruthy();
	expect(toolbar("打包为泳道")).toBeTruthy();
	expect(root.querySelector('[aria-label="子图方向"]')).toBeNull();
	toolbar("撤销").click();
	expect(root.querySelector(".pg-chip")?.textContent).toBe("流程图");
	expect(toolbar("新建泳道")).toBeNull();
	expect(toolbar("打包为子图")).toBeTruthy();
});

it("writes the header even if the body already says direction LR", () => {
	const { root, store } = setup("swimlane-beta\ndirection LR\nA --> B");
	const direction = root.querySelector<HTMLSelectElement>(".pg-dir-select")!;
	expect(direction.value).toBe("TB");
	direction.value = "LR";
	direction.dispatchEvent(new Event("change"));
	expect(store.source).toBe("swimlane-beta LR\ndirection LR\nA --> B");
	expect(root.querySelector(".pg-save.is-dirty")).toBeTruthy();
});

function editDrawer(root: HTMLElement, draft: string) {
	const area = root.querySelector<HTMLTextAreaElement>("textarea.pg-code")!;
	area.value = draft;
	area.dispatchEvent(new Event("input"));
	area.dispatchEvent(new Event("blur"));
}

it("previews and applies a series only to the eligible portion of a mixed selection", () => {
	const { root, store, pele } = setup(source + "\n  classDef attention fill:#fff2cc;\n  class A attention;");
	store.select({ kind: "nodes", ids: ["A"] });
	pele.render.mockClear();
	const swatch = root.querySelector<HTMLButtonElement>(".pg-appearance-swatch")!;
	expect(swatch.disabled).toBe(true);
	swatch.click();
	expect(store.dirty).toBe(false);
	expect(pele.render).not.toHaveBeenCalled();
	store.select({ kind: "nodes", ids: ["A", "B"] });
	const preview = root.querySelectorAll<HTMLElement>(".pg-series-cell");
	expect(preview).toHaveLength(1);
	const apply = root.querySelector<HTMLButtonElement>(".pg-series button.is-accent")!;
	expect(apply.textContent).toContain("1 个节点");
	apply.click();
	expect(store.appearance?.series?.ids).toEqual(["B"]);
	expect(store.appearance?.entries.B.fill).toBe(preview[0].title);
	expect(root.querySelector('.pele-node[data-id="A"] rect')?.getAttribute("style")).toContain("fill:#fff2cc");
	expect(root.querySelector('.pele-node[data-id="B"] rect')?.getAttribute("style")).toContain("fill:" + preview[0].title);
	expect(pele.render).toHaveBeenCalledOnce();
});

it("prunes the last managed fill after a debounced class assignment and syncs the drawer on blur", () => {
	vi.useFakeTimers();
	try {
		const graph = "swimlane-beta LR\n  A[Review] --> B[Ship]";
		const { root, store } = setup(graph);
		store.applySeries(["A"], "#123456", "#abcdef");
		modal["drawer"].toggle(true);
		const area = root.querySelector<HTMLTextAreaElement>("textarea.pg-code")!;
		const addition = "\n  classDef attention fill:#fff2cc;\n  class A attention;\n  C@{ shape: rect }";
		area.focus();
		area.value += addition;
		area.dispatchEvent(new Event("input"));
		vi.advanceTimersByTime(260);
		expect(store.source).toBe(graph + addition);
		expect(root.querySelector(".pg-safety-sample")?.textContent).toContain("第 5 行");
		expect(root.querySelector('.pele-node[data-id="A"] rect')?.getAttribute("style")).toContain("fill:#fff2cc");
		area.blur();
		expect(area.value).toBe(store.source);
		expect(root.querySelector<HTMLButtonElement>(".pg-save")!.disabled).toBe(false);
		store.undo();
		expect(store.appearance?.entries.A.fill).toBe("#123456");
		expect(root.querySelector(".pg-safety-banner")).toBeNull();
	} finally {
		vi.useRealTimers();
	}
});

it("synchronizes partial warnings across diagram changes, deletion and history without rebuilding on selection", () => {
	const { root, toolbar, store, onOpenSource } = setup("flowchart LR\n  A --> B");
	const advanced = '  C@{ shape: rect, label: "Review" }';
	const draft = ["swimlane-beta LR", "  A --> B", advanced, "  D@{ shape: rect }"].join("\n");
	const banner = () => root.querySelector(".pg-safety-banner");
	expect(banner()).toBeNull();
	editDrawer(root, draft);
	const first = banner();
	expect(first?.textContent).toContain("2 行");
	expect(first?.textContent).toContain("第 3 行：C@");
	expect(first?.textContent).toContain("第 4 行：D@");
	store.select({ kind: "nodes", ids: ["A"] });
	expect(banner()).toBe(first);
	toolbar("撤销").click();
	expect(banner()).toBeNull();
	toolbar("重做").click();
	expect(banner()?.textContent).toContain("第 4 行：D@");
	editDrawer(root, "swimlane-beta LR\n  A --> B");
	expect(banner()).toBeNull();
	toolbar("撤销").click();
	expect(root.querySelectorAll(".pg-safety-banner")).toHaveLength(1);
	root.querySelector<HTMLButtonElement>(".pg-safety-action")!.click();
	expect(onOpenSource).toHaveBeenCalledWith(draft);
});

it("tracks physical lines across YAML, repeated content, managed blocks and local structural edits", () => {
	const advanced = "  C@{ shape: rect }";
	const text = ["---", "description: |", advanced, "---", "swimlane-beta", "  A --> B", advanced].join("\n");
	const { root, store, toolbar } = setup(text);
	const sample = () => root.querySelector(".pg-safety-sample")?.textContent;
	expect(sample()).toContain("第 7 行");
	store.applyManagedStyle(["A"], { fill: "#123456" });
	expect(sample()).toContain("第 11 行");
	toolbar("新建节点").click();
	expect(sample()).toContain("第 12 行");
	toolbar("撤销").click();
	expect(sample()).toContain("第 11 行");
	store.clearManaged();
	expect(sample()).toContain("第 7 行");
	editDrawer(root, "flowchart TB\n  A --> B");
	expect(root.querySelector(".pg-safety-banner")).toBeNull();
});

it("opens SourceModal once with the pending drawer fix for the last unknown line", () => {
	vi.useFakeTimers();
	try {
		const original = "swimlane-beta\n  A --> B\n  C@{ shape: rect }";
		const fixed = "swimlane-beta\n  A --> B\n  C[Review]\n";
		const open = vi.spyOn(SourceModal.prototype, "open");
		vi.spyOn(FlowEditorModal.prototype, "open").mockImplementation(function (this: FlowEditorModal) {
			mount(this);
		});
		openBlockEditor(graphOptions(original));
		modal["drawer"].toggle(true);
		const root = modal.contentEl;
		const area = root.querySelector<HTMLTextAreaElement>("textarea.pg-code")!;
		const fix = () => {
			area.focus();
			area.value = fixed;
			area.dispatchEvent(new Event("input"));
		};
		fix();
		pointer(root.querySelector(".pg-safety-action")!, "mousedown");
		pointer(root, "mouseup");
		expect(open).not.toHaveBeenCalled();
		area.blur();
		expect(root.querySelector(".pg-safety-banner")).toBeNull();
		modal["store"].undo();

		fix();
		const button = root.querySelector<HTMLButtonElement>(".pg-safety-action")!;
		const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
		// jsdom needs the browser's default focus transfer simulated explicitly.
		if (button.dispatchEvent(down)) button.focus();
		expect(down.defaultPrevented).toBe(true);
		expect(button.isConnected).toBe(true);
		expect(dom.activeElement).toBe(area);
		expect(open).not.toHaveBeenCalled();
		pointer(button, "mouseup");
		button.click();
		expect(open).toHaveBeenCalledOnce();
		expect(open.mock.instances[0]).toMatchObject({ session: { text: fixed, originalText: original } });
		expect(root.querySelector(".pg-safety-banner")).toBeNull();
		vi.advanceTimersByTime(260);
		expect(open).toHaveBeenCalledOnce();
	} finally {
		vi.useRealTimers();
	}
});

it("warns about the original physical line and forwards a partial draft intact", () => {
	const advanced = '  C@{ shape: rect, label: "Review" }';
	const { root, toolbar, onOpenSource, store } = setup("swimlane-beta\n  A --> B\n" + advanced);
	expect(root.querySelector(".pg-safety-sample")?.textContent).toContain("第 3 行");
	const button = root.querySelector(".pg-safety-action");
	toolbar("新建节点").click();
	expect(root.querySelector(".pg-safety-action")).toBe(button);
	expect(store.source).toContain("\n" + advanced);
	root.querySelector<HTMLButtonElement>(".pg-safety-action")!.click();
	expect(onOpenSource).toHaveBeenCalledWith(store.source);
});
