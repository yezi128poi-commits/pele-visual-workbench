// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { renderPartialSafetyBanner, scanPreservedReferences } from "../src/editor/partialBanner";

it("renders the preserved-syntax warning and opens source on request", () => {
	const parent = document.createElement("div");
	const onOpenSource = vi.fn();
	const banner = renderPartialSafetyBanner(parent, {
		unknown: [{ text: "classDef hot fill:red", line: 8 }],
		onOpenSource,
	});
	banner.querySelector("button")?.click();
	expect(parent.querySelector(".pg-safety-banner")).toBe(banner);
	expect(banner.textContent).toContain("8");
	expect(onOpenSource).toHaveBeenCalledOnce();
});

it("returns unique tokens referenced by preserved lines", () => {
	expect(scanPreservedReferences(["classDef hot", "A:::hot", "unrelated"], ["hot", "A", "missing"])).toEqual(["hot", "A"]);
});
