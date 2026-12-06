const SVG_NS = "http://www.w3.org/2000/svg";

/** Mount SVG output from Pele in the container's own document. */
export function mountSvg(container: Element, svg: string): SVGSVGElement {
	const parser = new DOMParser();
	let root: Element = parser.parseFromString(svg, "image/svg+xml").documentElement;
	// HTML parsing supplied the namespace for bare SVG roots.
	if (root.localName === "svg" && root.namespaceURI === null) {
		const withNamespace = svg.replace(
			/^(\s*(?:<\?xml\s[^?]*\?>\s*)?<svg)(?=[\s/>])/,
			'$1 xmlns="' + SVG_NS + '"',
		);
		root = parser.parseFromString(withNamespace, "image/svg+xml").documentElement;
	}
	if (root.localName !== "svg" || root.namespaceURI !== SVG_NS || root.querySelector("parsererror")) {
		throw new Error("SVG 渲染失败");
	}
	// Keep renderer output declarative when moving it into the live DOM.
	root.querySelectorAll("script").forEach((script) => script.remove());
	const next = container.ownerDocument.importNode(root, true) as SVGSVGElement;
	container.replaceChildren(next);
	return next;
}
