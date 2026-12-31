import { describe, expect, it } from "vitest";
import { allBlocks, blockByIndex, fenceIndexAt, findBlockAt, replaceBlock } from "../src/blocks";

const NL = String.fromCharCode(10);
const doc = (...rows: string[]): string[] => rows;

describe("mermaid fences", () => {
	it("finds the block around the cursor, fences included", () => {
		const lines = doc("intro", "```mermaid", "flowchart TB", "a --> b", "```", "after");
		for (const line of [1, 2, 3, 4]) expect(findBlockAt(lines, line)?.openLine).toBe(1);
		expect(findBlockAt(lines, 0)).toBeNull();
		expect(findBlockAt(lines, 5)).toBeNull();
		expect(findBlockAt(lines, 3)?.source).toBe("flowchart TB" + NL + "a --> b");
	});

	it("counts blocks by ordinal", () => {
		const lines = doc("```mermaid", "a --> b", "```", "text", "```mermaid", "c --> d", "```");
		expect(fenceIndexAt(lines, 0)).toBe(0);
		expect(fenceIndexAt(lines, 4)).toBe(1);
		expect(blockByIndex(lines, 1)?.source).toBe("c --> d");
	});

	it("ignores other languages and understands ~~~ and longer fences", () => {
		const lines = doc("```js", "x", "```", "~~~mermaid", "pie", "~~~", "````mermaid", "```", "flowchart TB", "````");
		expect(allBlocks(lines).map((b) => b.source)).toEqual(["pie", "```" + NL + "flowchart TB"]);
	});

	it("skips Mermaid examples inside CommonMark outer fences and resumes after a matching close", () => {
		const lines = doc(
			"````markdown",
			"```mermaid",
			"not a real block",
			"```",
			"````",
			"~~~md",
			"```mermaid",
			"also not a real block",
			"~~~~",
			"```mermaid",
			"real block",
			"```",
		);
		expect(allBlocks(lines).map((block) => block.source)).toEqual(["real block"]);
	});

	it("does not treat a backtick fence with a backtick in its info string as an outer fence", () => {
		const lines = doc(
			"```foo`bar",
			"```mermaid",
			"visible block",
			"```",
	);
		expect(allBlocks(lines).map((block) => block.source)).toEqual(["visible block"]);
	});

	it("requires a CommonMark outer closer to start within three spaces", () => {
		const lines = doc(
			"```markdown",
			"    ```mermaid",
			"    hidden block",
			"    ```",
			"```",
			"```mermaid",
			"visible block",
			"```",
		);
		expect(allBlocks(lines).map((block) => block.source)).toEqual(["visible block"]);
	});

	it("stops an unclosed quoted outer fence when the quote block ends", () => {
		const lines = doc(
			"> ````markdown",
			"> ```mermaid",
			"> hidden block",
			"> ```",
			"ordinary paragraph",
			"```mermaid",
			"visible block",
			"```",
		);
		expect(allBlocks(lines).map((block) => block.source)).toEqual(["visible block"]);
	});

	it("reads blocks inside callouts and strips the quote prefix", () => {
		const lines = doc("> [!note]", "> ```mermaid", "> flowchart TB", ">   A --> B", "> ```");
		const [block] = allBlocks(lines);
		expect(block.prefix).toBe("> ");
		expect(block.source).toBe("flowchart TB" + NL + "  A --> B");
	});

	it("skips an unclosed quoted fence instead of swallowing the next block", () => {
		const lines = doc("> ```mermaid", "> a", "", "```mermaid", "b", "```");
		expect(allBlocks(lines).map((b) => b.source)).toEqual(["b"]);
	});

	it("handles CRLF input and preserves nested shorter fences inside a longer fence", () => {
		const lines = ["````mermaid\r", "flowchart TB\r", "```\r", "A --> B\r", "````\r"];
		const [block] = allBlocks(lines);
		expect(block?.source).toBe("flowchart TB" + NL + "```" + NL + "A --> B");
	});
});

describe("replaceBlock", () => {
	const text = ["# t", "```mermaid", "flowchart TB", "  A --> B", "```", "", "```mermaid", "pie", "```"].join(NL);

	it("rewrites only the target body", () => {
		const out = replaceBlock(text, 0, "flowchart TB" + NL + "  A --> B", "flowchart LR" + NL + "  A --> C" + NL + NL);
		expect(out).toBe(["# t", "```mermaid", "flowchart LR", "  A --> C", "```", "", "```mermaid", "pie", "```"].join(NL));
	});

	it("refuses when the block changed since it was opened", () => {
		expect(replaceBlock(text, 0, "something else", "flowchart LR")).toBeNull();
	});

	it("refuses a body that would close the fence early", () => {
		expect(replaceBlock(text, 0, null, "flowchart TB" + NL + "```" + NL + "```mermaid")).toBeNull();
	});

	it("keeps the callout prefix on every line", () => {
		const quoted = ["> ```mermaid", "> flowchart TB", "> ```"].join(NL);
		expect(replaceBlock(quoted, 0, "flowchart TB", "flowchart LR" + NL + NL + "  A")).toBe(
			["> ```mermaid", "> flowchart LR", ">", ">   A", "> ```"].join(NL),
		);
	});

	it("preserves CRLF when replacing a block", () => {
		const text = ["# t", "```mermaid", "flowchart TB", "A --> B", "```"].join("\r\n");
		const out = replaceBlock(text, 0, "flowchart TB\nA --> B", "flowchart LR\nA --> C");
		expect(out).toBe(["# t", "```mermaid", "flowchart LR", "A --> C", "```"].join("\r\n"));
	});
});
