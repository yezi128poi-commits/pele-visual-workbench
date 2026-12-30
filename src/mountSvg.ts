import { t } from "./i18n";
const SVG_NS = "http://www.w3.org/2000/svg";

/** Mount SVG output from Pele in the container's own document. */
export function mountSvg(container: Element, svg: string): SVGSVGElement {
	const Parser = container.ownerDocument.defaultView?.DOMParser ?? DOMParser;
	const parser = new Parser();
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
		throw new Error(t("SVG 渲染失败"));
	}
	// Keep renderer output declarative when moving it into the live DOM.
	for (const element of [root, ...Array.from(root.querySelectorAll("*"))]) {
		if (element.localName.toLowerCase() === "script") {
			element.remove();
			continue;
		}
		for (const attr of Array.from(element.attributes)) {
			const name = attr.localName.toLowerCase();
			if (name.startsWith("on") || (name === "href" && /^javascript:/i.test(attr.value.replace(/[\t\n\r]/g, "").trimStart()))) {
				element.removeAttributeNode(attr);
			}
		}
	}
	const next = container.ownerDocument.importNode(root, true) as SVGSVGElement;
	container.replaceChildren(next);
	return next;
}
