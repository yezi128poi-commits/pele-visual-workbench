// @vitest-environment jsdom
import { relative } from "node:path";
import ts from "typescript";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { PALETTES } from "../src/editor/context";
import { createPreviewPanel } from "../src/editor/shell";
import { QUADRANT_SPEC, XYCHART_SPEC } from "../src/formSpec";
import { GALLERY2 } from "../src/gallery2";
import { GANTT_DATE_FORMAT_OPTIONS } from "../src/ganttFormats";
import { HelpModal } from "../src/helpModal";
import { EN, setLang, t } from "../src/i18n";
import { SHAPES } from "../src/model";
import { installDomHelpers } from "./domHelpers";

beforeAll(installDomHelpers);
afterEach(() => {
	setLang("zh");
	document.body.replaceChildren();
});

interface TranslationCall {
	location: string;
	key: string | undefined;
	deferred: boolean;
}

function translationCalls(source: ts.SourceFile): TranslationCall[] {
	const named = new Set<string>();
	const namespaces = new Set<string>();
	for (const statement of source.statements) {
		if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
		if (!/(?:^|\/)i18n(?:\.[jt]s)?$/.test(statement.moduleSpecifier.text)) continue;
		const bindings = statement.importClause?.namedBindings;
		if (bindings && ts.isNamespaceImport(bindings)) namespaces.add(bindings.name.text);
		if (bindings && ts.isNamedImports(bindings)) {
			for (const entry of bindings.elements) {
				if ((entry.propertyName ?? entry.name).text === "t") named.add(entry.name.text);
			}
		}
	}

	const calls: TranslationCall[] = [];
	function visit(node: ts.Node, deferred: boolean): void {
		if (ts.isCallExpression(node)) {
			const callee = node.expression;
			const translated = (ts.isIdentifier(callee) && named.has(callee.text)) ||
				(ts.isPropertyAccessExpression(callee) && callee.name.text === "t" &&
					ts.isIdentifier(callee.expression) && namespaces.has(callee.expression.text));
			if (translated) {
				const [arg] = node.arguments;
				const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
				calls.push({
					location: `${relative(process.cwd(), source.fileName)}:${line + 1}`,
					key: arg && ts.isStringLiteralLike(arg) ? arg.text : undefined,
					deferred,
				});
			}
		}
		ts.forEachChild(node, (child) => visit(child, deferred || ts.isFunctionLike(node)));
	}
	visit(source, false);
	return calls;
}

describe("translation catalog", () => {
	const calls = ts.sys.readDirectory("src", [".ts"]).flatMap((file) => {
		const source = ts.sys.readFile(file);
		if (source === undefined) throw new Error(`Cannot read ${file}`);
		return translationCalls(ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true));
	});

	it("uses literal keys and defers translation until runtime", () => {
		expect(calls.length).toBeGreaterThan(0);
		const dynamic = calls.filter(({ key }) => key === undefined).map(({ location }) => location);
		const eager = calls.filter(({ deferred }) => !deferred).map(({ location }) => location);
		expect(dynamic, "Pass dynamic values as arguments after a literal key").toEqual([]);
		expect(eager, "Translate when rendering the UI").toEqual([]);
	});

	it("has an English translation for every used key and removes unused entries", () => {
		const catalog = new Set(Object.keys(EN));
		const missing = calls
			.filter(({ key }) => key !== undefined && !catalog.has(key))
			.map(({ location, key }) => `${location} ${key}`);
		const used = new Set(calls.map(({ key }) => key));
		expect(missing).toEqual([]);
		expect(Object.keys(EN).filter((key) => !used.has(key))).toEqual([]);
	});

	it("preserves placeholders in translated messages", () => {
		const placeholders = (message: string) => (message.match(/\{(?:\d+|[a-zA-Z]+)\}|%s/g) ?? []).sort().join(" ");
		const invalid = Object.entries(EN)
			.filter(([zh, en]) => !en.trim() || placeholders(zh) !== placeholders(en))
			.map(([zh]) => zh);
		expect(invalid).toEqual([]);
	});
});

it("uses the current language for previously loaded forms, palettes, shapes, and templates", () => {
	const labels = () => [
		QUADRANT_SPEC.title,
		XYCHART_SPEC.fields[0]?.label,
		PALETTES[0]?.name,
		SHAPES[0]?.label,
		GANTT_DATE_FORMAT_OPTIONS[0]?.description,
		GALLERY2[0]?.name,
	];
	const original = labels();
	setLang("en");
	expect(labels()).toEqual(["Quadrant Chart", "Diagram title", "Blue", "Rectangle", "Year-month-day", "Approval & Release Branching"]);
	setLang("zh");
	expect(labels()).toEqual(original);
});

it("opens help and preview with the current language without a module reload", () => {
	const host = document.body.createDiv();
	const modal = new HelpModal({} as never);
	Object.assign(modal, { modalEl: host, contentEl: host.createDiv() });
	setLang("en");
	modal.onOpen();
	expect(modal.contentEl.textContent).toContain("Select all nodes");
	expect(createPreviewPanel(host).panel.textContent).toBe("Preview");
	modal.onClose();
	setLang("zh");
	modal.onOpen();
	expect(modal.contentEl.textContent).toContain("全选节点");
	expect(createPreviewPanel(host).panel.textContent).toBe("预览");
	modal.onClose();
});

it("inserts dynamic values literally, without interpreting replacement tokens", () => {
	const key = "当前 Pele 缺少 {0}()：校验或支持判定会降级。";
	setLang("en");
	expect(t(key, "parse / supports")).toBe("This version of Pele lacks parse / supports(). Validation or support detection will be limited.");
	expect(t("已导出 {0}：{1}", "SVG", "Folder/$&/{0}.svg")).toBe("Exported SVG: Folder/$&/{0}.svg");
});
