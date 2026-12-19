/*
 * 在真实 Obsidian 宿主里验收 Pele 契约。
 *
 * 用法（vault 为 <test-vault> 时）：
 *   obsidian "vault=test" eval "code=$(cat scripts/obsidian-pele-probe.js)"
 * 或在 Obsidian 开发者控制台粘贴本文件内容。
 *
 * 它只读取并渲染一个临时 DOM，不改笔记、不写文件。
 * 返回 JSON 字符串；任何一项失败都会写进 checks，而不是抛异常中断。
 */
(async () => {
	const mountSvg = (container, svg) => {
		const root = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
		if (root.localName !== "svg" || root.namespaceURI !== "http://www.w3.org/2000/svg") {
			throw new Error("SVG 渲染失败");
		}
		root.querySelectorAll("script").forEach((script) => script.remove());
		container.replaceChildren(container.ownerDocument.importNode(root, true));
	};
	const out = { ok: true, checks: {}, errors: [] };
	const fail = (name, error) => {
		out.ok = false;
		out.errors.push(name + ": " + String((error && error.message) || error));
	};
	try {
		const plugin = globalThis.app && globalThis.app.plugins && globalThis.app.plugins.plugins["pele-visual-workbench"];
		out.pluginVersion = plugin && plugin.manifest ? plugin.manifest.version : null;
		// Obsidian 没有稳定的 app.appVersion；window.electron.remote.app.getVersion()
		// 返回的是 Electron 安装版本（可能比 Obsidian 自身版本旧），单列出来，不冒充 Obsidian 版本。
		out.obsidianVersion = globalThis.app && globalThis.app.appVersion ? globalThis.app.appVersion : null;
		try {
			const remote = globalThis.window && globalThis.window.electron && globalThis.window.electron.remote;
			out.electronAppVersion = remote && remote.app && typeof remote.app.getVersion === "function" ? remote.app.getVersion() : null;
		} catch (error) {
			out.electronAppVersion = null;
		}
		const pele = globalThis.window.pele || (plugin && plugin.loadPele ? await plugin.loadPele() : null);
		out.peleMethods = pele ? ["render", "parse", "supports"].filter((m) => typeof pele[m] === "function") : [];
		if (!pele) {
			out.ok = false;
			out.errors.push("window.pele 不可用，且插件无法加载 Pele");
			return JSON.stringify(out, null, 2);
		}

		const flow = [
			"flowchart TB",
			'    a["甲"]',
			'    b["乙"]',
			"    a --> b",
			"    class a internal-link",
		].join("\n");
		const xy = ["xychart", '    title "月度产出"', "    x-axis [Jan, Feb, Mar]", '    y-axis "Output" 0 --> 100', "    bar [12, 45, 78]"].join("\n");

		if (typeof pele.supports === "function") {
			try {
				out.checks.supportsFlowchart = pele.supports(flow);
				out.checks.supportsXychart = pele.supports(xy);
			} catch (error) {
				fail("supports", error);
			}
		}
		if (typeof pele.parse === "function") {
			try {
				const parsed = pele.parse(flow);
				out.checks.parseType = parsed && parsed.type ? parsed.type : null;
			} catch (error) {
				fail("parse", error);
			}
		}

		const host = document.createElement("div");
		host.setCssStyles({
			position: "fixed",
			left: "0",
			top: "0",
			width: "600px",
			height: "400px",
			opacity: "0.01",
			zIndex: "99999",
			pointerEvents: "auto",
		});
		document.body.appendChild(host);
		try {
			mountSvg(host, pele.render(flow).svg);
			const root = host.querySelector("svg.pele");
			out.checks.rootClass = root ? root.getAttribute("class") : null;
			out.checks.nodes = host.querySelectorAll("g.pele-node[data-id]").length;
			out.checks.edges = host.querySelectorAll("g.pele-edge[data-id]").length;
			out.checks.labels = host.querySelectorAll("text.pele-label").length;
			out.checks.internalLinkNodes = host.querySelectorAll("g.pele-node.internal-link").length;

			const node = host.querySelector('g.pele-node[data-id="a"]');
			if (node) {
				const box = node.getBoundingClientRect();
				const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
				out.checks.nodeHit = hit && hit.closest ? Boolean(hit.closest("g.pele-node")) : false;
			}
			const edge = host.querySelector("g.pele-edge[data-id] path, g.pele-edge[data-id]");
			if (edge) {
				const box = edge.getBoundingClientRect();
				const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
				out.checks.edgeHitTarget = hit && hit.closest ? Boolean(hit.closest("g.pele-edge")) : false;
			}
		} catch (error) {
			fail("render-flowchart", error);
		} finally {
			host.remove();
		}

		const xyHost = document.createElement("div");
		document.body.appendChild(xyHost);
		try {
			mountSvg(xyHost, pele.render(xy).svg);
			const root = xyHost.querySelector("svg.pele");
			out.checks.xychartClass = root ? root.getAttribute("class") : null;
		} catch (error) {
			fail("render-xychart", error);
		} finally {
			xyHost.remove();
		}
	} catch (error) {
		fail("probe", error);
	}
	return JSON.stringify(out, null, 2);
})()
