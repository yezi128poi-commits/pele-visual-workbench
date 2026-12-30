// @vitest-environment jsdom
import type { App, Plugin } from "obsidian";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { disposeAppearance } from "../src/appearance";
import { DEFAULT_SETTINGS, PeleSettingTab } from "../src/settings";
import { installDomHelpers } from "./domHelpers";

interface ValueControl<T> {
	setValue(value: T): this;
	onChange(change: (value: T) => void): this;
}

interface DropdownControl extends ValueControl<string> {
	addOption(value: string, label: string): this;
}

interface TextControl extends ValueControl<string> {
	setPlaceholder(value: string): this;
}

interface ButtonControl {
	setButtonText(text: string): this;
	onClick(click: () => void): this;
}

vi.mock("obsidian", async (importOriginal) => {
	const stub = await importOriginal<typeof import("./stubs/obsidian")>();
	return {
		...stub,
		PluginSettingTab: class {
			readonly containerEl = document.body.createDiv();
		},
		Setting: class {
			private readonly row: HTMLDivElement;
			constructor(container: HTMLElement) { this.row = container.createDiv(); }
			setName(name: string): this { this.row.dataset.setting = name; return this; }
			setDesc(): this { return this; }
			addDropdown(build: (control: DropdownControl) => void): this {
				const select = this.row.createEl("select");
				const dropdown = {
					addOption(value: string, label: string) { select.add(new Option(label, value)); return this; },
					setValue(value: string) { select.value = value; return this; },
					onChange(change: (value: string) => void) { select.onchange = () => change(select.value); return this; },
				};
				build(dropdown);
				return this;
			}
			addText(build: (control: TextControl) => void): this {
				const input = this.row.createEl("input");
				const text = {
					setPlaceholder(value: string) { input.placeholder = value; return this; },
					setValue(value: string) { input.value = value; return this; },
					onChange(change: (value: string) => void) { input.oninput = () => change(input.value); return this; },
				};
				build(text);
				return this;
			}
			addToggle(build: (control: ValueControl<boolean>) => void): this {
				const input = this.row.createEl("input", { type: "checkbox" });
				const toggle = {
					setValue(value: boolean) { input.checked = value; return this; },
					onChange(change: (value: boolean) => void) { input.onchange = () => change(input.checked); return this; },
				};
				build(toggle);
				return this;
			}
			addButton(build: (control: ButtonControl) => void): this {
				const el = this.row.createEl("button");
				const button = {
					setButtonText(text: string) { el.textContent = text; return this; },
					onClick(click: () => void) { el.onclick = () => click(); return this; },
				};
				build(button);
				return this;
			}
		},
	};
});

beforeAll(installDomHelpers);
afterEach(() => {
	disposeAppearance();
	document.body.replaceChildren();
});

function setup() {
	const settings = structuredClone(DEFAULT_SETTINGS);
	const saveSettings = vi.fn(async () => {});
	const changeLanguage = vi.fn(async () => {});
	const plugin = { settings, saveSettings, changeLanguage };
	const tab = new PeleSettingTab({} as App, plugin as unknown as Plugin & typeof plugin);
	tab.display();
	const row = (name: string) => tab.containerEl.querySelector<HTMLElement>(`[data-setting="${name}"]`)!;
	const select = (name: string) => row(name).querySelector("select")!;
	const choose = (name: string, value: string) => {
		const control = select(name);
		if (!Array.from(control.options).some((option) => option.value === value)) control.add(new Option(value, value));
		control.value = value;
		control.dispatchEvent(new Event("change"));
	};
	const type = (input: HTMLInputElement, value: string) => {
		input.value = value;
		input.dispatchEvent(new Event("input"));
	};
	return { tab, settings, saveSettings, changeLanguage, row, select, choose, type };
}

describe("PeleSettingTab", () => {
	it("renders default selections without persisting or exposing realtime writeback", () => {
		const { tab, row, select, saveSettings } = setup();
		expect(select("语言").value).toBe("zh");
		expect(row("导出目录").querySelector("input")?.value).toBe("");
		expect(select("皮肤").value).toBe("obsidian");
		expect(Array.from(select("皮肤").options, (option) => option.value)).toEqual(["obsidian", "mist", "wisteria", "matcha", "coral"]);
		expect(select("应用范围").value).toBe("app");
		expect(row("编辑器同步皮肤").querySelector("input")?.checked).toBe(false);
		expect(select("PNG / 剪贴板倍率").value).toBe("3");
		expect(select("导出背景").value).toBe("skin");
		expect(tab.containerEl.textContent).not.toContain("实时写回");
		expect(saveSettings).not.toHaveBeenCalled();
	});

	it("persists supported values and normalizes invalid option values to defaults", () => {
		const { choose, type, row, settings, saveSettings, changeLanguage } = setup();
		choose("语言", "en");
		choose("语言", "unsupported");
		expect(changeLanguage.mock.calls).toEqual([["en"], ["zh"]]);
		type(row("导出目录").querySelector("input")!, "  charts/exports  ");
		choose("皮肤", "mist");
		choose("应用范围", "editor");
		row("编辑器同步皮肤").querySelector("input")!.click();
		choose("PNG / 剪贴板倍率", "4");
		choose("导出背景", "transparent");
		expect(settings).toMatchObject({ exportFolder: "charts/exports", exportScale: 4, exportBackground: "transparent",
		appearance: { skin: "mist", scope: "editor", syncEditor: true } });
		expect(saveSettings).toHaveBeenCalledTimes(6);

		choose("皮肤", "unknown");
		choose("应用范围", "unknown");
		choose("PNG / 剪贴板倍率", "5");
		choose("导出背景", "unknown");
		expect(settings).toMatchObject({ exportScale: 3, exportBackground: "skin", appearance: { skin: "obsidian", scope: "app" } });
		expect(saveSettings).toHaveBeenCalledTimes(10);
	});

	it("rejects blank names and invalid colors before persisting presets", () => {
		const { row, type, settings, saveSettings } = setup();
		const color = row("添加颜色预设");
		const [name, value] = Array.from(color.querySelectorAll("input"));
		color.querySelector("button")!.click();
		type(name, "  Status  ");
		type(value, "not-a-color");
		color.querySelector("button")!.click();
		expect(settings.colorPresets).toEqual([]);
		expect(saveSettings).not.toHaveBeenCalled();
		type(value, "#0A2B5C");
		color.querySelector("button")!.click();
		expect(settings.colorPresets).toEqual([{ id: expect.any(String), name: "Status", color: "#0a2b5c" }]);
		expect(saveSettings).toHaveBeenCalledTimes(1);
	});
});
