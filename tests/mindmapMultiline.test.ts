import { describe, expect, it } from "vitest";
import {
	duplicateBranch,
	MindmapUnsupportedError,
	UNCLOSED_MULTILINE_LABEL,
	markdownLabelContent,
	nodeLabelText,
	parseMindmap,
	previewTarget,
	serializeMindmap,
	setNodeLabelText,
} from "../src/mindmapModel";

const NL = String.fromCharCode(10);

const SAMPLE = [
	"mindmap",
	"    id1[\"\`**Root** with",
	"a second line",
	"Unicode works too: 🤓\`\"]",
	"      id2[\"\`The dog in **the** hog... a *very long text* that wraps to a new line\`\"]",
].join(NL);

const WITH_CHILD = [
	"mindmap",
	"  root[\"\`第一行",
	"第二行 **粗体** 与 *斜体*",
	"第三行 🤓\`\"]",
	"    child[普通子节点]",
	"      ::icon(fa fa-star)",
].join(NL);

describe("mindmap multiline markdown labels", () => {
	it("parses the provided root and child labels as two nodes", () => {
		const doc = parseMindmap(SAMPLE);
		expect(doc.root.prefix).toBe("id1");
		expect(markdownLabelContent(doc.root)).toBe("**Root** with" + NL + "a second line" + NL + "Unicode works too: 🤓");
		expect(doc.root.children).toHaveLength(1);
		expect(doc.root.children[0].prefix).toBe("id2");
		expect(markdownLabelContent(doc.root.children[0])).toBe(
			"The dog in **the** hog... a *very long text* that wraps to a new line",
		);
	});

	it("round-trips unchanged multiline labels byte for byte", () => {
		expect(serializeMindmap(parseMindmap(SAMPLE))).toBe(SAMPLE);
	});

	it("keeps CRLF round-trip byte for byte", () => {
		const source = SAMPLE.split(NL).join("\r\n");
		expect(serializeMindmap(parseMindmap(source))).toBe(source);
	});

	it("does not treat continuation lines as children or new roots", () => {
		const doc = parseMindmap(WITH_CHILD);
		expect(doc.root.children).toHaveLength(1);
		expect(doc.root.children[0].label).toBe("普通子节点");
		expect(doc.root.children[0].directives).toEqual(["      ::icon(fa fa-star)"]);
	});

	it("only changes the edited label, preserving hierarchy and siblings", () => {
		const source = [
			"mindmap",
			"  root[\"\`Root\`\"]",
			"    first[\"\`First line",
			"second line\`\"]",
			"    second[普通]",
			"      grand[孙级]",
		].join(NL);
		const doc = parseMindmap(source);
		const first = doc.root.children[0];
		expect(setNodeLabelText(first, "First line" + NL + "changed")).toBe(true);
		expect(markdownLabelContent(first)).toBe("First line" + NL + "changed");
		expect(doc.root.children.map((node) => node.label)).toEqual([
			'"`First line' + NL + 'changed`"',
			"普通",
		]);
		expect(doc.root.children[1].children[0].label).toBe("孙级");
		expect(serializeMindmap(doc)).toBe(
			[
				"mindmap",
				"  root[\"\`Root\`\"]",
				"    first[\"\`First line",
				"changed\`\"]",
				"    second[普通]",
				"      grand[孙级]",
			].join(NL),
		);
	});

	it("renders editable text without the markdown wrapper", () => {
		const doc = parseMindmap(SAMPLE);
		expect(nodeLabelText(doc.root)).toBe(markdownLabelContent(doc.root));
		expect(doc.root.label.startsWith('"`')).toBe(true);
		expect(doc.root.label.endsWith('`"')).toBe(true);
	});

	it("uses markdown content as preview data-id when there is no prefix", () => {
		const source = ["mindmap", "  [\"\`Root\`\"]", "    [\"\`Child\`\"]"].join(NL);
		const doc = parseMindmap(source);
		expect(previewTarget(doc, doc.root.id)?.key).toBe("Root");
		expect(previewTarget(doc, doc.root.children[0].id)?.key).toBe("Child");
	});

	it("keeps the markdown wrapper when duplicating a labelled branch", () => {
		const source = [
			"mindmap",
			"  root[普通根]",
			"    child[\"\`第一行",
			"第二行\`\"]",
			"    next[下一个]",
		].join(NL);
		const doc = parseMindmap(source);
		const copy = duplicateBranch(doc, doc.root.children[0].id);
		expect(copy).not.toBeNull();
		expect(markdownLabelContent(copy!)).toBe("第一行" + NL + "第二行 副本");
		expect(parseMindmap(serializeMindmap(doc))).toBeTruthy();
	});

	it("throws a typed unsupported error for an unclosed multiline label", () => {
		const source = ["mindmap", "  root[\"\`still open", "    child"].join(NL);
		expect(() => parseMindmap(source)).toThrow(MindmapUnsupportedError);
		try {
			parseMindmap(source);
		} catch (error) {
			expect((error as Error).message).toBe(UNCLOSED_MULTILINE_LABEL);
		}
	});

	it("throws when the closing bracket after the markdown label is missing", () => {
		const source = ["mindmap", "  root[\"\`closed\`\""].join(NL);
		expect(() => parseMindmap(source)).toThrow(MindmapUnsupportedError);
	});
});
