// @vitest-environment jsdom
import type { App } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EditorModalHost } from "../src/editor/modalHost";
import { installDomHelpers } from "./domHelpers";

installDomHelpers();

afterEach(() => {
	document.body.replaceChildren();
	vi.restoreAllMocks();
});

function setup() {
	const modalEl = document.createElement("div");
	document.body.append(modalEl);
	const closeNative = vi.fn();
	const save = vi.fn(async () => true);
	const getExport = vi.fn(() => ({ source: "pie title Example", svgEl: null }));
	const host = new EditorModalHost({ app: {} as App, pele: { render: () => ({ svg: "" }) }, exportName: "note" }, {
		modalEl,
		closeNative,
		isDirty: () => false,
		save,
		skin: { decorateOnOpen: true, clearOnClose: true },
		size: { width: "min(800px, 94vw)", height: "min(600px, 88vh)" },
		getExport,
	});
	return { modalEl, closeNative, save, getExport, host };
}

describe("EditorModalHost", () => {
	it("applies modal sizing and disposes runtime resources", () => {
		const { modalEl, host } = setup();
		expect(modalEl.style.width).toBe("min(800px, 94vw)");
		expect(modalEl.style.height).toBe("min(600px, 88vh)");
		expect(modalEl.querySelector(".pg-resizer")).not.toBeNull();
		host.dispose();
		expect(modalEl.querySelector(".pg-resizer")).toBeNull();
	});

	it("assembles export context and closes through Runtime after a successful save", async () => {
		const { host, closeNative, save, getExport } = setup();
		const openExportMenu = vi.spyOn(host.runtime, "openExportMenu");
		const event = new MouseEvent("click");
		host.openExportMenu(event);
		expect(openExportMenu).toHaveBeenCalledWith(event, expect.any(Function), {
			scale: 3,
			background: "skin",
		});
		const getContext = openExportMenu.mock.calls[0][1];
		expect(getContext()).toMatchObject({
			source: "pie title Example",
			name: "note",
			folder: "Pele 导出",
			pele: expect.any(Object),
		});
		expect(getExport).toHaveBeenCalledTimes(2);

		const saveAction = host.saveAction();
		saveAction.onClick(event);
		await vi.waitFor(() => expect(closeNative).toHaveBeenCalledOnce());
		expect(save).toHaveBeenCalledOnce();
	});
});
