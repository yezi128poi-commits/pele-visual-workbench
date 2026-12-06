import { JSDOM } from "jsdom";
import * as pele from "pele";

const dom = new JSDOM("<!doctype html><html><body><div id='host'></div></body></html>", { pretendToBeVisual: true });
const { window } = dom;
for (const key of ["window", "document", "HTMLElement", "SVGElement", "Element", "Node", "DOMParser", "XMLSerializer"]) {
	globalThis[key] = window[key];
}
Object.defineProperty(globalThis, "navigator", { value: window.navigator, configurable: true });
globalThis.getComputedStyle = window.getComputedStyle.bind(window);
globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 0);
globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
window.HTMLCanvasElement.prototype.getContext = () => null;

const sources = {
	base: 'pie title 占比\n    "甲" : 40\n    "乙" : 60',
	showData: 'pie showData title 占比\n    "甲" : 40\n    "乙" : 60',
	showDataLine: 'pie\n    showData\n    title 占比\n    "甲" : 40\n    "乙" : 60',
	comments: '%% before\npie title 占比\n    %% inner\n    "甲" : 40\n    "乙" : 60',
	style: 'pie title 占比\n    "甲" : 40\n    "乙" : 60\n    style 0 fill:#ff0000',
	classDef: 'pie title 占比\n    "甲" : 40\n    "乙" : 60\n    classDef hot fill:#ff0000\n    class 0 hot',
	linkStyle: 'pie title 占比\n    "甲" : 40\n    "乙" : 60\n    linkStyle 0 stroke:#ff0000',
	themeCSS: '---\nconfig:\n  themeCSS: |\n    .pele-slice[data-id="0"] { fill: #ff0000 !important; }\n---\npie title 占比\n    "甲" : 40\n    "乙" : 60',
	configPie: '---\nconfig:\n  pie:\n    textPosition: 0.75\n---\npie title 占比\n    "甲" : 40\n    "乙" : 60',
	quotedTitle: 'pie title "占比"\n    "甲" : 40\n    "乙" : 60',
};

function summarize(source) {
	const out = { ok: true, error: null, parse: null, root: null, slices: [], texts: [], classes: [] };
	try {
		const parsed = pele.parse(source);
		out.parse = parsed ? { type: parsed.type, keys: Object.keys(parsed) } : parsed;
		const result = pele.render(source);
		const svg = new JSDOM(result.svg).window.document.querySelector("svg");
		out.root = svg?.getAttribute("class");
		const paths = Array.from(svg?.querySelectorAll("path") ?? []);
		out.slices = paths.map((p) => ({
			cls: p.getAttribute("class"),
			id: p.getAttribute("data-id"),
			fill: p.getAttribute("fill") ?? p.style.fill,
			d: (p.getAttribute("d") ?? "").length,
		}));
		out.texts = Array.from(svg?.querySelectorAll("text") ?? []).map((t) => ({ cls: t.getAttribute("class"), text: t.textContent, fill: t.getAttribute("fill") ?? t.style.fill }));
		out.classes = Array.from(new Set(Array.from(svg?.querySelectorAll("[class]") ?? []).flatMap((el) => (el.getAttribute("class") ?? "").split(/\s+/)).filter(Boolean))).sort();
	} catch (err) {
		out.ok = false;
		out.error = String(err && err.stack ? err.stack.split("\n").slice(0, 3).join(" | ") : err);
	}
	return out;
}

for (const [name, source] of Object.entries(sources)) {
	const summary = summarize(source);
	console.log("=== " + name + " ===");
	console.log(JSON.stringify(summary, null, 2));
}
