// @vitest-environment jsdom
import type { App, PluginManifest } from "obsidian";
import { afterEach, expect, it, vi } from "vitest";
import PeleEditorPlugin from "../src/main";
import { installDomHelpers } from "./domHelpers";

const { renderProbe, unloadProbe } = vi.hoisted(() => ({
	renderProbe: vi.fn(),
	unloadProbe: vi.fn(),
}));

vi.mock("obsidian", async (importOriginal) => ({
	...await importOriginal<typeof import("obsidian")>(),
	Plugin: class {},
	PluginSettingTab: class {},
	Component: class {
		load(): void {}
		unload(): void { unloadProbe(); }
	},
	MarkdownRenderer: { render: renderProbe },
}));

afterEach(() => {
	document.body.replaceChildren();
	vi.unstubAllGlobals();
	vi.useRealTimers();
	renderProbe.mockReset();
	unloadProbe.mockReset();
});

it("shares an in-flight Pele probe and retries after a null result or a rejected probe", async () => {
	vi.useFakeTimers();
	vi.stubGlobal("pele", undefined);
	vi.stubGlobal("loadMermaid", undefined);
	installDomHelpers();
	const plugin = new PeleEditorPlugin({} as App, {} as PluginManifest);

	renderProbe.mockResolvedValueOnce(undefined);
	const first = plugin["loadPele"]();
	expect(plugin["loadPele"]()).toBe(first);
	await vi.advanceTimersByTimeAsync(1_600);
	await expect(first).resolves.toBeNull();
	expect(renderProbe).toHaveBeenCalledTimes(1);
	expect(renderProbe.mock.calls[0]?.[4]).not.toBe(plugin);
	expect(unloadProbe).toHaveBeenCalledTimes(1);
	expect(document.body.children).toHaveLength(0);

	renderProbe.mockRejectedValueOnce(new Error("render failed"));
	unloadProbe.mockImplementationOnce(() => { throw new Error("unload failed"); });
	await expect(plugin["loadPele"]()).resolves.toBeNull();
	expect(document.body.children).toHaveLength(0);

	const pele = { render: vi.fn(), parse: vi.fn(), supports: vi.fn() };
	renderProbe.mockImplementationOnce(async () => { window.pele = pele; });
	const retry = plugin["loadPele"]();
	await expect(retry).resolves.toBe(pele);
	expect(plugin["loadPele"]()).toBe(retry);
	expect(renderProbe).toHaveBeenCalledTimes(3);
	expect(unloadProbe).toHaveBeenCalledTimes(3);
	expect(document.body.children).toHaveLength(0);
});
