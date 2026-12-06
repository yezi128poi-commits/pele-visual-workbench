import { describe, expect, it } from "vitest";
import {
	collectExcalidrawTargets,
	isTargetUsable,
	sameTarget,
	type ExcalidrawLeafLike,
} from "../src/excalidrawTargets";

function leaf020(path: string, options: { type?: string; readonly?: boolean; noFile?: boolean } = {}): ExcalidrawLeafLike {
	const view = {
		getViewType: () => options.type ?? "excalidraw",
		file: options.noFile ? null : { path, basename: path.split("/").pop()?.replace(/\.excalidraw\.md$/, "") },
		viewModeEnabled: options.readonly === true,
	};
	return { view };
}

describe("Excalidraw 目标枚举", () => {
	it("只保留可写的 Excalidraw 视图，并按 path 去重", () => {
		const a = leaf020("画布/A.excalidraw.md");
		const b = leaf020("画布/B.excalidraw.md");
		const dup = leaf020("画布/A.excalidraw.md");
		const markdown = leaf020("笔记.md", { type: "markdown" });
		const readOnly = leaf020("画布/只读.excalidraw.md", { readonly: true });
		const noFile = leaf020("画布/无文件.excalidraw.md", { noFile: true });
		const out = collectExcalidrawTargets([markdown, a, readOnly, b, noFile, dup]);
		expect(out.map((target) => target.path)).toEqual(["画布/A.excalidraw.md", "画布/B.excalidraw.md"]);
		expect(out[0].label).toBe("A");
	});

	it("active leaf 排第一，但其内容仍按同一规则过滤", () => {
		const a = leaf020("画布/A.excalidraw.md");
		const b = leaf020("画布/B.excalidraw.md");
		const out = collectExcalidrawTargets([a, b], b);
		expect(out.map((target) => target.path)).toEqual(["画布/B.excalidraw.md", "画布/A.excalidraw.md"]);
	});

	it("没有 basename 时用 path 末段做 label", () => {
		const a = leaf020("画布/没有扩展名");
		const out = collectExcalidrawTargets([a]);
		expect(out[0].label).toBe("没有扩展名");
	});
});

describe("Excalidraw 写入前复核", () => {
	it("目标仍在同一文件且可写时通过", () => {
		const a = leaf020("画布/A.excalidraw.md");
		const target = collectExcalidrawTargets([a])[0];
		expect(isTargetUsable(target, [a])).toBe(true);
	});

	it("关闭、换文件、换视图或变只读都拒绝", () => {
		const a = leaf020("画布/A.excalidraw.md");
		const target = collectExcalidrawTargets([a])[0];
		const other = leaf020("画布/A.excalidraw.md");
		expect(isTargetUsable(target, [])).toBe(false);
		expect(isTargetUsable(target, [other])).toBe(false);
		const changed = leaf020("画布/B.excalidraw.md");
		expect(isTargetUsable(target, [changed])).toBe(false);
		const readOnly = leaf020("画布/A.excalidraw.md", { readonly: true });
		target.leaf.view.file = readOnly.view.file;
		target.leaf.view.viewModeEnabled = true;
		expect(isTargetUsable(target, [target.leaf])).toBe(false);
	});

	it("sameTarget 同时比较 leaf 与 path", () => {
		const a = leaf020("画布/A.excalidraw.md");
		const b = leaf020("画布/A.excalidraw.md");
		const ta = collectExcalidrawTargets([a])[0];
		const tb = collectExcalidrawTargets([b])[0];
		expect(sameTarget(ta, ta)).toBe(true);
		expect(sameTarget(ta, tb)).toBe(false);
	});
});
