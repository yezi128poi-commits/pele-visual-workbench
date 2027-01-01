import { t } from "../i18n";

export interface PreservedSyntax {
	text: string;
	line?: number | null;
}

export interface PartialBannerOptions {
	unknown: readonly PreservedSyntax[];
	onOpenSource(): void;
}

export function renderPartialSafetyBanner(parent: HTMLElement, options: PartialBannerOptions): HTMLElement {
	const doc = parent.ownerDocument;
	const banner = doc.createElement("section");
	banner.className = "pg-safety-banner";
	banner.setAttribute("role", "status");
	const text = doc.createElement("div");
	text.className = "pg-safety-text";
	const heading = doc.createElement("strong");
	heading.textContent = t("部分语法保留");
	const detail = doc.createElement("p");
	detail.className = "pg-safety-sample";
	const numbered = options.unknown.filter((item) => item.line !== null && item.line !== undefined);
	detail.textContent = numbered.length
		? t("有 {0} 行高级语法将原样保留，例如第 {1} 行：{2}", options.unknown.length, numbered[0].line ?? 0, numbered[0].text)
		: t("有 {0} 处高级语法将原样保留。", options.unknown.length);
	const source = doc.createElement("button");
	source.type = "button";
	source.className = "pg-mini";
	source.textContent = t("源码");
	source.addEventListener("click", options.onOpenSource);
	text.append(heading, detail);
	banner.append(text, source);
	parent.append(banner);
	return banner;
}

export function scanPreservedReferences(preservedLines: readonly string[], tokens: readonly string[]): string[] {
	const found = new Set<string>();
	for (const line of preservedLines) {
		for (const token of tokens) {
			if (token && line.includes(token)) found.add(token);
		}
	}
	return [...found];
}
