import type { App } from "obsidian";

/** 0.20.0 起使用的新 id；内部笔记标记不跟着改。 */
export const PLUGIN_ID = "pele-visual-workbench";
export const LEGACY_PLUGIN_ID = "pele-editor";

export interface SettingsAdapter {
	exists(path: string): Promise<boolean>;
	read(path: string): Promise<string>;
}

export interface SettingsHost {
	loadData(): Promise<unknown>;
	app: { vault: { configDir: string; adapter: SettingsAdapter } };
}

export interface LoadedSettings {
	data: Record<string, unknown> | null;
	migrated: boolean;
}

interface LegacyManifest {
	id?: unknown;
	name?: unknown;
	author?: unknown;
}

/**
 * 只认本项目旧版，不认同 id 的上游插件。
 *
 * 本地旧版（0.11–0.19）的 manifest 作者一直是「本地构建」，显示名是
 * 「Pele 结构编辑器」；Alex Hallajian 的上游 Pele Editor 同 id、作者不同。
 * 只有这两个标记至少命中一个才允许迁移设置或停用旧插件。
 */
export function isOurLegacyManifest(value: unknown): boolean {
	if (!value || typeof value !== "object" || Array.isArray(value)) return false;
	const manifest = value as LegacyManifest;
	if (manifest.id !== LEGACY_PLUGIN_ID) return false;
	return manifest.author === "本地构建" || manifest.name === "Pele 结构编辑器";
}

function legacyManifestPath(host: SettingsHost): string {
	return host.app.vault.configDir + "/plugins/" + LEGACY_PLUGIN_ID + "/manifest.json";
}

function legacyDataPath(host: SettingsHost): string {
	return host.app.vault.configDir + "/plugins/" + LEGACY_PLUGIN_ID + "/data.json";
}

async function readLegacyManifest(host: SettingsHost): Promise<unknown> {
	try {
		const path = legacyManifestPath(host);
		if (!(await host.app.vault.adapter.exists(path))) return null;
		return JSON.parse(await host.app.vault.adapter.read(path)) as unknown;
	} catch {
		return null;
	}
}

/**
 * 只在新插件还没有自己的 data.json、且旧目录确实是本项目旧版时读旧设置。
 * 一旦新版保存过设置，就以新版为准，旧目录以后只作为回滚备份。
 */
export async function loadSettingsData(host: SettingsHost): Promise<LoadedSettings> {
	const own = await host.loadData();
	if (own && typeof own === "object" && !Array.isArray(own) && Object.keys(own).length > 0) {
		return { data: own as Record<string, unknown>, migrated: false };
	}
	if (!isOurLegacyManifest(await readLegacyManifest(host))) return { data: null, migrated: false };
	const path = legacyDataPath(host);
	try {
		if (!(await host.app.vault.adapter.exists(path))) return { data: null, migrated: false };
		const parsed = JSON.parse(await host.app.vault.adapter.read(path)) as unknown;
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { data: null, migrated: false };
		return { data: parsed as Record<string, unknown>, migrated: true };
	} catch {
		return { data: null, migrated: false };
	}
}

interface PluginHost {
	enabledPlugins?: Set<string>;
	disablePlugin?(id: string): Promise<void> | void;
	saveConfig?(): Promise<void> | void;
}

function settingsHostOf(app: App): SettingsHost | null {
	const vault = (app as unknown as { vault?: { configDir?: string; adapter?: SettingsAdapter } }).vault;
	if (!vault?.configDir || !vault.adapter) return null;
	return { loadData: async () => null, app: { vault: { configDir: vault.configDir, adapter: vault.adapter } } };
}

/**
 * 旧版仍启用时主动停用，避免两条命令/两个 ribbon 同时出现。
 * 先核验旧目录 manifest 属于本项目旧版；同 id 的上游插件不碰。
 * 停用发生在新插件 onload 期间，Obsidian 还没把新 id 写回 community-plugins，
 * 所以这里同时修正启用集合并持久化，否则重启后仍会加载旧版。
 */
export async function disableLegacyPlugin(app: App): Promise<boolean> {
	const host = (app as unknown as { plugins?: PluginHost }).plugins;
	if (!host?.enabledPlugins?.has?.(LEGACY_PLUGIN_ID)) return false;
	const settingsHost = settingsHostOf(app);
	if (!settingsHost || !isOurLegacyManifest(await readLegacyManifest(settingsHost))) return false;
	try {
		await host.disablePlugin?.(LEGACY_PLUGIN_ID);
		host.enabledPlugins.add(PLUGIN_ID);
		host.enabledPlugins.delete(LEGACY_PLUGIN_ID);
		await host.saveConfig?.();
		return true;
	} catch {
		return false;
	}
}
