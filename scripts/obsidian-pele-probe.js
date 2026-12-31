/*
 * 在真实 Obsidian 宿主里验收 Pele SVG 与 CM6 导出契约。
 *
 * 用法是在 Obsidian 开发者控制台粘贴本文件内容。脚本只创建临时 DOM，
 * 返回 JSON 字符串，不改笔记或写入文件。
 */
(async () => {
	const charts = {
		quadrantChart: `quadrantChart
    title Priority
    x-axis Low --> High
    y-axis Low --> High
    quadrant-1 High
    quadrant-2 Plan
    quadrant-3 Optional
    quadrant-4 Drop
    Offline: [0.2, 0.85]
    Sync: [0.7, 0.6]`,
		"wardley-beta": `wardley-beta
component User [0.95, 0.4]
component Service [0.5, 0.6]
User -> Service`,
		pie: `pie
    "Alpha": 2
    "Beta": 3`,
		gantt: `gantt
    title Release
    dateFormat YYYY-MM-DD
    section Plan
    Design :a1, 2026-01-01, 3d
    Build :a2, after a1, 4d`,
		timeline: `timeline
    title Delivery
    section 2026
    Q1 : Plan
    Q2 : Ship`,
		journey: `journey
    title Onboarding
    section Start
    Sign up: 4: User
    Explore: 5: User`,
		xychart: `xychart
    title "Monthly Output"
    x-axis [Jan, Feb, Mar]
    y-axis "Output" 0 --> 100
    bar [12, 45, 78]`,
		mindmap: `mindmap
  Project
    Plan
    Ship`,
		"swimlane-beta": `swimlane-beta LR
    subgraph Customer
        request["Request"]
    end
    subgraph Support
        triage["Triage"]
    end
    request --> triage`,
		"stateDiagram-v2": `stateDiagram-v2
    [*] --> Draft
    Draft --> Review
    Review --> [*]`,
		"treeView-beta": `treeView-beta
src/
├── main.ts
└── model.ts`,
		sequenceDiagram: `sequenceDiagram
    participant A as Client
    participant B as Server
    A->>B: Request
    B-->>A: Response`,
	};
	const geometrySelectors = {
		quadrantChart: {
			plotContainer: ["g.pele-quadrants"],
			plotGroups: ["g.pele-quadrant"],
			points: ["circle.pele-point"],
		},
		"wardley-beta": {
			plotContainer: ["g.pele-wardley-frame"],
			coordinateAxes: ["path.pele-wardley-axis"],
			components: ["g.pele-wardley-component"],
		},
		gantt: {
			plotContainer: ["g.pele-grid"],
			sections: ["rect.pele-section"],
			tasks: ["g.pele-task"],
			coordinateAxes: ["g.pele-axis"],
		},
		xychart: {
			plotContainer: ["g.pele-plot"],
			coordinateAxes: ["path.pele-axis"],
			bars: ["g.pele-bars rect"],
		},
	};
	const boxOf = (element) => {
		try {
			const box = element.getBBox();
			return { x: box.x, y: box.y, width: box.width, height: box.height };
		} catch (error) {
			return { error: String((error && error.message) || error) };
		}
	};
	const summarizeElements = (root, selectors) => Object.fromEntries(selectors.map((selector) => {
		const elements = Array.from(root.querySelectorAll(selector)).slice(0, 12);
		return [selector, {
			count: root.querySelectorAll(selector).length,
			boxes: elements.map(boxOf),
		}];
	}));
	const out = { ok: true, pluginVersion: null, obsidianVersion: null, charts: {}, cm6: {}, errors: [] };
	const fail = (name, error) => {
		out.ok = false;
		out.errors.push(name + ": " + String((error && error.message) || error));
	};
	try {
		const plugin = globalThis.app && globalThis.app.plugins && globalThis.app.plugins.plugins["pele-visual-workbench"];
		out.pluginVersion = plugin && plugin.manifest ? plugin.manifest.version : null;
		try {
			out.obsidianVersion = globalThis.app && globalThis.app.appVersion
				? globalThis.app.appVersion
				: (globalThis.window.electron?.ipcRenderer?.sendSync?.("version") || globalThis.window.apiVersion || null);
		} catch {
			out.obsidianVersion = globalThis.window.apiVersion || null;
		}
		const pele = globalThis.window.pele || (plugin && plugin.loadPele ? await plugin.loadPele() : null);
		if (!pele) throw new Error("window.pele 不可用，且插件无法加载 Pele");
		out.peleMethods = ["render", "parse", "supports"].filter((method) => typeof pele[method] === "function");
		const geometryKeys = Object.keys(geometrySelectors);
		for (const [kind, source] of Object.entries(charts)) {
			const report = { source, parse: null, render: null };
			let measurementHost = null;
			try {
				const parsed = typeof pele.parse === "function" ? pele.parse(source) : null;
				report.parse = parsed ? {
					type: parsed.type ?? null,
					keys: Object.keys(parsed).sort(),
					constructor: parsed.constructor && parsed.constructor.name ? parsed.constructor.name : null,
				} : null;
				const rendered = pele.render(source);
				const parser = new DOMParser();
				const svgDoc = parser.parseFromString(rendered.svg, "image/svg+xml");
				const parsedSvg = svgDoc.documentElement;
				if (parsedSvg.localName !== "svg" || parsedSvg.namespaceURI !== "http://www.w3.org/2000/svg") throw new Error("render 未返回 SVG 根节点");
				measurementHost = document.createElement("div");
				Object.assign(measurementHost.style, {
					position: "fixed",
					left: "-99999px",
					top: "-99999px",
					visibility: "hidden",
					pointerEvents: "none",
					width: "1200px",
					height: "900px",
				});
				document.body.appendChild(measurementHost);
				const svg = document.importNode(parsedSvg, true);
				measurementHost.appendChild(svg);
				report.render = {
					rootClass: svg.getAttribute("class"),
					viewBox: svg.getAttribute("viewBox"),
					dataIdCount: svg.querySelectorAll("[data-id]").length,
					dataIdByTag: Array.from(svg.querySelectorAll("[data-id]")).reduce((counts, element) => {
						counts[element.tagName] = (counts[element.tagName] || 0) + 1;
						return counts;
					}, {}),
					visuals: summarizeElements(svg, ["g", "rect", "circle", "path", "line", "text", "g.pele-node", "g.pele-edge", "text.pele-label"]),
				};
				if (geometryKeys.includes(kind)) {
					report.render.plotGeometry = Object.fromEntries(
						Object.entries(geometrySelectors[kind]).map(([role, selectors]) => [role, summarizeElements(svg, selectors)]),
					);
				}
			} catch (error) {
				report.error = String((error && error.message) || error);
				fail(kind, error);
			} finally {
				measurementHost?.remove();
			}
			out.charts[kind] = report;
		}
		if (plugin && typeof plugin.probeCm6Exports === "function") {
			out.cm6 = plugin.probeCm6Exports();
		} else {
			out.cm6 = { status: "plugin-not-loaded", message: "加载 Pele 插件后重新运行探针以读取插件作用域 CM6 导出。" };
		}
	} catch (error) {
		fail("probe", error);
	}
	return JSON.stringify(out, null, 2);
})()
