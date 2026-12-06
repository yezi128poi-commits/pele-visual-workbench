import { JSDOM } from "jsdom";
import * as pele from "pele";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true });
const { window } = dom;
for (const key of ["window", "document", "HTMLElement", "SVGElement", "Element", "Node", "DOMParser", "XMLSerializer"]) globalThis[key] = window[key];
Object.defineProperty(globalThis, "navigator", { value: window.navigator, configurable: true });
globalThis.getComputedStyle = window.getComputedStyle.bind(window);
globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 0);
globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
window.HTMLCanvasElement.prototype.getContext = () => null;

const bases = {
	timeline: 'timeline\n    title 产品复盘\n    section 2024\n        Q1 : 立项\n        Q2 : 内测\n    section 2025\n        Q3 : 公测',
	kanban: 'kanban\n    todo[待写]\n      选题池\n      大纲\n    doing[写作中]\n      初稿',
	quadrant: 'quadrantChart\n    title 需求价值 vs 成本\n    x-axis 低成本 --> 高成本\n    y-axis 低价值 --> 高价值\n    quadrant-1 优先做\n    quadrant-2 谨慎做\n    quadrant-3 不做\n    quadrant-4 可外包\n    需求A: [0.2, 0.8]\n    需求B: [0.8, 0.6]',
};
const extras = {
	base: "",
	style: "\n    style 0 fill:#ff0000",
	classDef: "\n    classDef hot fill:#ff0000",
	linkStyle: "\n    linkStyle 0 stroke:#ff0000",
	themeCSS: "\n    %% config themeCSS test",
};

function summarize(source) {
	const out = { ok: true, error: null, parse: null, root: null, dataIds: [], classes: [], texts: [] };
	try {
		const parsed = pele.parse(source);
		out.parse = parsed ? { type: parsed.type, keys: Object.keys(parsed) } : parsed;
		const result = pele.render(source);
		const svg = new JSDOM(result.svg).window.document.querySelector("svg");
		out.root = svg?.getAttribute("class");
		out.dataIds = Array.from(svg?.querySelectorAll("[data-id]") ?? []).map((el) => ({ tag: el.tagName, cls: el.getAttribute("class"), id: el.getAttribute("data-id") }));
		out.classes = Array.from(new Set(Array.from(svg?.querySelectorAll("[class]") ?? []).flatMap((el) => (el.getAttribute("class") ?? "").split(/\s+/)).filter(Boolean))).sort();
		out.texts = Array.from(svg?.querySelectorAll("text") ?? []).map((t) => ({ cls: t.getAttribute("class"), text: t.textContent }));
	} catch (err) {
		out.ok = false;
		out.error = String(err && err.stack ? err.stack.split("\n").slice(0, 2).join(" | ") : err);
	}
	return out;
}

for (const [kind, base] of Object.entries(bases)) {
	for (const [name, extra] of Object.entries(extras)) {
		console.log("=== " + kind + " / " + name + " ===");
		console.log(JSON.stringify(summarize(base + extra), null, 2));
	}
}
