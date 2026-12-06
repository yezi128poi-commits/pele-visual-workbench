import { describe, expect, it, vi } from "vitest";
import { disableLegacyPlugin, isOurLegacyManifest, loadSettingsData, type SettingsAdapter, type SettingsHost } from "../src/migration";

const LOCAL_MANIFEST = JSON.stringify({
	id: "pele-editor",
	name: "Pele 结构编辑器",
	version: "0.19.6",
	author: "本地构建",
	isDesktopOnly: true,
});

const UPSTREAM_MANIFEST = JSON.stringify({
	id: "pele-editor",
	name: "Pele Editor",
	version: "1.3.0",
	author: "Alex Hallajian",
	isDesktopOnly: false,
});

function adapter(files: Record<string, string>): SettingsAdapter {
	return {
		exists: vi.fn(async (path: string) => Object.prototype.hasOwnProperty.call(files, path)),
		read: vi.fn(async (path: string) => {
			const value = files[path];
			if (value === undefined) throw new Error("missing " + path);
			return value;
		}),
	};
}

function host020(loadData: () => Promise<unknown>, files: Record<string, string> = {}): SettingsHost {
	return {
		loadData,
		app: { vault: { configDir: ".obsidian", adapter: adapter(files) } },
	};
}

function app020(files: Record<string, string>, enabled: string[] = ["pele-editor"]) {
	const enabledPlugins = new Set(enabled);
	const disablePlugin = vi.fn(async () => undefined);
	const saveConfig = vi.fn(async () => undefined);
	return {
		app: {
			vault: { configDir: ".obsidian", adapter: adapter(files) },
			plugins: { enabledPlugins, disablePlugin, saveConfig },
		} as unknown as Parameters<typeof disableLegacyPlugin>[0],
		enabledPlugins,
		disablePlugin,
		saveConfig,
	};
}

describe("旧版身份核验", () => {
	it("只认本项目旧版的作者或显示名", () => {
		expect(isOurLegacyManifest({ id: "pele-editor", author: "本地构建" })).toBe(true);
		expect(isOurLegacyManifest({ id: "pele-editor", name: "Pele 结构编辑器" })).toBe(true);
		expect(isOurLegacyManifest({ id: "pele-editor", name: "Pele Editor", author: "Alex Hallajian" })).toBe(false);
		expect(isOurLegacyManifest({ id: "other", author: "本地构建" })).toBe(false);
		expect(isOurLegacyManifest(null)).toBe(false);
	});
});

describe("旧版设置迁移", () => {
	it("新插件已有设置时不读旧目录", async () => {
		const h = host020(async () => ({ lang: "en" }));
		const loaded = await loadSettingsData(h);
		expect(loaded).toEqual({ data: { lang: "en" }, migrated: false });
		expect(h.app.vault.adapter.exists).not.toHaveBeenCalled();
	});

	it("本项目旧版存在时读旧 pele-editor/data.json", async () => {
		const h = host020(async () => null, {
			".obsidian/plugins/pele-editor/manifest.json": LOCAL_MANIFEST,
			".obsidian/plugins/pele-editor/data.json": JSON.stringify({ lang: "en", exportScale: 4 }),
		});
		const loaded = await loadSettingsData(h);
		expect(loaded.migrated).toBe(true);
		expect(loaded.data).toMatchObject({ lang: "en", exportScale: 4 });
		expect(h.app.vault.adapter.exists).toHaveBeenCalledWith(".obsidian/plugins/pele-editor/data.json");
	});

	it("同 id 的上游插件不迁移设置", async () => {
		const h = host020(async () => null, {
			".obsidian/plugins/pele-editor/manifest.json": UPSTREAM_MANIFEST,
			".obsidian/plugins/pele-editor/data.json": JSON.stringify({ lang: "en" }),
		});
		expect(await loadSettingsData(h)).toEqual({ data: null, migrated: false });
		expect(h.app.vault.adapter.read).not.toHaveBeenCalledWith(".obsidian/plugins/pele-editor/data.json");
	});

	it("旧目录不存在、manifest 缺失或 JSON 损坏时安全回退", async () => {
		expect(await loadSettingsData(host020(async () => null))).toEqual({ data: null, migrated: false });
		const broken = await loadSettingsData(host020(async () => null, {
			".obsidian/plugins/pele-editor/manifest.json": LOCAL_MANIFEST,
			".obsidian/plugins/pele-editor/data.json": "{",
		}));
		expect(broken).toEqual({ data: null, migrated: false });
	});
});

describe("停用旧版插件", () => {
	it("旧版属于本项目时停用并持久化新 id", async () => {
		const t = app020({ ".obsidian/plugins/pele-editor/manifest.json": LOCAL_MANIFEST });
		expect(await disableLegacyPlugin(t.app)).toBe(true);
		expect(t.disablePlugin).toHaveBeenCalledWith("pele-editor");
		expect(t.enabledPlugins.has("pele-visual-workbench")).toBe(true);
		expect(t.enabledPlugins.has("pele-editor")).toBe(false);
		expect(t.saveConfig).toHaveBeenCalled();
	});

	it("同 id 的上游插件不迁移也不停用", async () => {
		const t = app020({ ".obsidian/plugins/pele-editor/manifest.json": UPSTREAM_MANIFEST });
		expect(await disableLegacyPlugin(t.app)).toBe(false);
		expect(t.disablePlugin).not.toHaveBeenCalled();
		expect(t.enabledPlugins.has("pele-editor")).toBe(true);
		expect(t.enabledPlugins.has("pele-visual-workbench")).toBe(false);
	});

	it("未启用、manifest 缺失或停用失败时不抛异常", async () => {
		const idle = app020({ ".obsidian/plugins/pele-editor/manifest.json": LOCAL_MANIFEST }, []);
		expect(await disableLegacyPlugin(idle.app)).toBe(false);
		const missing = app020({});
		expect(await disableLegacyPlugin(missing.app)).toBe(false);
		const failing = app020({ ".obsidian/plugins/pele-editor/manifest.json": LOCAL_MANIFEST });
		failing.disablePlugin.mockRejectedValue(new Error("nope"));
		expect(await disableLegacyPlugin(failing.app)).toBe(false);
	});
});
