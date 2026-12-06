import { Menu, Modal, Notice, type App, type MenuItem } from "obsidian";
import type { ExportContext } from "./exportTypes";
import { t } from "./i18n";
import { captureFromSource, editorScopeOf, withoutSnapshotBackground } from "./snapshot";
import { clearEditorAppearance, decorateEditorSkin } from "./appearance";
import {
	collectExcalidrawTargets,
	isTargetUsable,
	type ExcalidrawLeafLike,
	type ExcalidrawTarget,
	type ExcalidrawViewLike,
} from "./excalidrawTargets";

interface ExcalidrawAutomateLike {
	setView(view: ExcalidrawViewLike, reveal?: boolean): unknown;
	clear(): void;
	addMermaid(source: string, addToGroup?: boolean): Promise<unknown>;
	importSVG(svg: string): boolean;
	addElementsToView(reposition?: boolean, save?: boolean, onTop?: boolean, restore?: boolean): Promise<boolean>;
	getElements(): Array<{ type?: string }>;
	/** 仅供 view.addElements 转发图片资源；Mermaid 原生转换通常为空。 */
	imagesDict?: Record<string, unknown>;
	destroy?(): void;
}

/** 0.20.1 起优先用 ExcalidrawAutomate.getAPI(view) 建独立实例，避免共享实例串目标。 */
interface ExcalidrawAutomateRoot extends ExcalidrawAutomateLike {
	getAPI?(view?: ExcalidrawViewLike): ExcalidrawAutomateLike | null;
}

interface ExtrasApiLike {
	versions?: { mermaid?: string };
	features?: { isActive?(id: string): boolean };
}

interface PluginsHost {
	manifests?: Record<string, unknown>;
	plugins?: Record<string, { api?: ExtrasApiLike } | undefined>;
}

interface WindowWithExcalidraw {
	ExcalidrawAutomate?: ExcalidrawAutomateRoot;
}

function pluginHost(app: App): PluginsHost | undefined {
	return (app as unknown as { plugins?: PluginsHost }).plugins;
}

function getAutomateRoot(): ExcalidrawAutomateRoot | null {
	return (window as unknown as WindowWithExcalidraw).ExcalidrawAutomate ?? null;
}

export interface AutomateLease {
	ea: ExcalidrawAutomateLike;
	/** getAPI 创建的新实例需要本次调用负责 destroy；旧版共享实例由 Excalidraw 管理。 */
	owned: boolean;
}

/** 每次写入都取对应 view 的独立实例；旧版没有 getAPI 时才退回全局实例。 */
export function acquireAutomate(view: ExcalidrawViewLike): AutomateLease | null {
	const root = getAutomateRoot();
	if (!root) return null;
	if (typeof root.getAPI === "function") {
		try {
			const ea = root.getAPI(view);
			return ea ? { ea, owned: true } : null;
		} catch {
			return null;
		}
	}
	root.setView(view, false);
	return { ea: root, owned: false };
}

/** 兼容旧调用；需要释放独立实例时请用 acquireAutomate。 */
export function automateFor(view: ExcalidrawViewLike): ExcalidrawAutomateLike | null {
	return acquireAutomate(view)?.ea ?? null;
}

const canvasQueues = new Map<string, Promise<void>>();

/** 同一画布的写入串行；不同画布可并行，因为各自使用独立 EA 实例。 */
export function queueCanvasWrite<T>(key: string, task: () => Promise<T>): Promise<T> {
	const tail = canvasQueues.get(key) ?? Promise.resolve();
	const run = tail.then(task, task);
	const settled = run.then(
		() => undefined,
		() => undefined,
	);
	canvasQueues.set(key, settled);
	return run.finally(() => {
		if (canvasQueues.get(key) === settled) canvasQueues.delete(key);
	});
}

function extrasApi(app: App): ExtrasApiLike | undefined {
	return pluginHost(app)?.plugins?.["excalidraw-extras"]?.api;
}

export function hasExcalidrawPlugin(app: App): boolean {
	const host = pluginHost(app);
	return Boolean(host?.manifests?.["obsidian-excalidraw-plugin"] || host?.plugins?.["obsidian-excalidraw-plugin"]);
}

export function mermaidBridgeReady(app: App): boolean {
	const api = extrasApi(app);
	return Boolean(getAutomateRoot() && api?.versions?.mermaid && api.features?.isActive?.("mermaid"));
}

export function svgBridgeReady(app: App): boolean {
	return typeof getAutomateRoot()?.importSVG === "function";
}

function leavesOf(app: App): ExcalidrawLeafLike[] {
	return app.workspace.getLeavesOfType("excalidraw") as unknown as ExcalidrawLeafLike[];
}

export function openExcalidrawTargets(app: App): ExcalidrawTarget[] {
	return collectExcalidrawTargets(leavesOf(app), app.workspace.activeLeaf as unknown as ExcalidrawLeafLike | null);
}

class TargetPickerModal extends Modal {
	private settled = false;

	constructor(
		app: App,
		private readonly targets: ExcalidrawTarget[],
		private readonly resolve: (target: ExcalidrawTarget | null) => void,
	) {
		super(app);
	}

	onOpen(): void {
		this.modalEl.addClass("pg-modal", "pg-excalidraw-target-modal");
		decorateEditorSkin(this.modalEl);
		this.titleEl.setText(t("选择 Excalidraw 画布"));
		this.contentEl.createEl("p", {
			cls: "pg-excalidraw-target-hint",
			text: t("同一个文件在多个分屏打开时只列一次；用库内路径区分同名文件。"),
		});
		const list = this.contentEl.createDiv({ cls: "pg-excalidraw-target-list" });
		for (const target of this.targets) {
			const button = list.createEl("button", { cls: "pg-excalidraw-target" });
			button.createSpan({ cls: "pg-excalidraw-target-name", text: target.label });
			button.createSpan({ cls: "pg-excalidraw-target-path", text: target.path });
			button.addEventListener("click", () => {
				this.settle(target);
				this.close();
			});
		}
		const cancel = this.contentEl.createEl("button", { cls: "pg-excalidraw-target-cancel", text: t("取消") });
		cancel.addEventListener("click", () => this.close());
	}

	onClose(): void {
		clearEditorAppearance(this.modalEl);
		this.settle(null);
		this.contentEl.empty();
	}

	private settle(target: ExcalidrawTarget | null): void {
		if (this.settled) return;
		this.settled = true;
		this.resolve(target);
	}
}

async function chooseTarget(app: App): Promise<ExcalidrawTarget | null> {
	const targets = openExcalidrawTargets(app);
	if (targets.length === 0) {
		new Notice(t("请先打开一个 Excalidraw 画布"));
		return null;
	}
	if (targets.length === 1) return targets[0];
	return new Promise((resolve) => new TargetPickerModal(app, targets, resolve).open());
}

function assertTargetUsable(app: App, target: ExcalidrawTarget): void {
	if (!isTargetUsable(target, leavesOf(app))) {
		throw new Error(t("目标画布已关闭、切换或变为只读，本次插入已取消。"));
	}
}

async function verifyBeforeWrite(app: App, target: ExcalidrawTarget): Promise<void> {
	assertTargetUsable(app, target);
}

type AddElementsOptions = Parameters<NonNullable<ExcalidrawViewLike["addElements"]>>[0];

/**
 * 在 Excalidraw 真正发布场景前再复核目标。
 * addElements 会先异步解析文本，validateBeforePublish 是它更新画布前的最后一道门。
 */
async function publishElements(ctx: ExportContext, target: ExcalidrawTarget, ea: ExcalidrawAutomateLike): Promise<void> {
	const view = target.view;
	if (typeof view.addElements === "function") {
		const options: AddElementsOptions = {
			newElements: ea.getElements(),
			repositionToCursor: false,
			save: true,
			newElementsOnTop: false,
			shouldRestoreElements: false,
			validateBeforePublish: () => assertTargetUsable(ctx.app, target),
		};
		if (ea.imagesDict) options.images = ea.imagesDict;
		const ok = await view.addElements(options);
		if (!ok) throw new Error(t("写入 Excalidraw 画布失败"));
		return;
	}
	// 旧版没有 view.addElements，保留原来的发布路径；它不支持发布前回调。
	assertTargetUsable(ctx.app, target);
	const ok = await ea.addElementsToView(false, true, false, false);
	if (!ok) throw new Error(t("写入 Excalidraw 画布失败"));
}

function errorMessage(error: unknown): string {
	if (error && typeof error === "object" && "error" in error) {
		const value = (error as { error?: unknown }).error;
		if (typeof value === "string" && value.trim()) return value;
	}
	return String((error as Error)?.message ?? error);
}

async function insertMermaid(ctx: ExportContext, target: ExcalidrawTarget, ea: ExcalidrawAutomateLike): Promise<void> {
	if (!mermaidBridgeReady(ctx.app)) {
		throw new Error(t("需要 Excalidraw Extras 的 Mermaid 能力；请先安装并启用 Excalidraw Extras。"));
	}
	ea.setView(target.view, false);
	ea.clear();
	const created = await ea.addMermaid(ctx.source, true);
	if (!Array.isArray(created)) throw new Error(errorMessage(created) || t("Mermaid 转换失败"));
	if (created.length === 0) throw new Error(t("Mermaid 转换没有产生可插入的元素"));
	const elements = ea.getElements();
	if (elements.length === 0) throw new Error(t("Mermaid 转换没有产生可插入的元素"));
	await publishElements(ctx, target, ea);
	const asImage = elements.every((element) => element.type === "image");
	new Notice(
		asImage
			? t("已作为图像插入到") + "〈" + target.label + "〉"
			: t("已插入到") + "〈" + target.label + "〉",
	);
}

async function insertSvg(ctx: ExportContext, target: ExcalidrawTarget, ea: ExcalidrawAutomateLike): Promise<void> {
	if (typeof ea.importSVG !== "function") throw new Error(t("当前 Excalidraw 版本没有 importSVG()"));
	// 直接按当前草稿渲染，避免预览防抖/上次失败时把旧 SVG 送进画布。
	const snapshot = withoutSnapshotBackground(
		captureFromSource(ctx.pele, ctx.source, ctx.scopeEl ?? editorScopeOf(ctx.svgEl)),
	);
	ea.setView(target.view, false);
	ea.clear();
	if (!ea.importSVG(snapshot.svg)) throw new Error(t("Excalidraw 无法解析这份 SVG"));
	await publishElements(ctx, target, ea);
	new Notice(t("已作为 SVG 元素插入到") + "〈" + target.label + "〉" + t("；如外观有差异，属于 Excalidraw 的近似处理。"));
}

/**
 * 写入一个已选目标。先复核，再取该 view 的独立 EA 实例，最后按画布串行。
 * 测试直接调用这个入口，避免弹窗选择流程。
 */
export async function sendToTarget(ctx: ExportContext, target: ExcalidrawTarget, mode: "mermaid" | "svg"): Promise<void> {
	const root = getAutomateRoot();
	if (!root) throw new Error(t("Excalidraw Automate 不可用；请先启用 Excalidraw 插件。"));
	// 旧版没有 getAPI(view) 时只能共享全局实例，此时用全局锁避免跨画布串写。
	const key = typeof root.getAPI === "function" ? target.path : "__pele_excalidraw_global__";
	await queueCanvasWrite(key, async () => {
		await verifyBeforeWrite(ctx.app, target);
		const lease = acquireAutomate(target.view);
		if (!lease) throw new Error(t("Excalidraw Automate 不可用；请先启用 Excalidraw 插件。"));
		try {
			if (mode === "mermaid") await insertMermaid(ctx, target, lease.ea);
			else await insertSvg(ctx, target, lease.ea);
		} finally {
			// getAPI 创建的实例会持有转换后的元素和图片；本次写入结束后释放，避免长期累积。
			if (lease.owned) {
				try {
					lease.ea.destroy?.();
				} catch {
					/* 释放失败不影响本次写入结果 */
				}
			}
		}
	});
}

/** 菜单点击后调用；失败时统一 Notice，不关闭 Pele 弹窗或草稿。 */
export async function sendToExcalidraw(ctx: ExportContext, mode: "mermaid" | "svg"): Promise<void> {
	const target = await chooseTarget(ctx.app);
	if (!target) return;
	await sendToTarget(ctx, target, mode);
}

export function showExcalidrawMenuItems(menu: Menu, ctx: ExportContext): void {
	if (!hasExcalidrawPlugin(ctx.app)) return;
	const mermaidReady = mermaidBridgeReady(ctx.app);
	const svgReady = svgBridgeReady(ctx.app);
	menu.addSeparator();
	menu.addItem((item: MenuItem) => item.setTitle(t("发送到 Excalidraw")).setDisabled(true));
	menu.addItem((item: MenuItem) =>
		item
			.setTitle(
				mermaidReady
					? t("发送到 Excalidraw（Mermaid 原生元素）")
					: t("发送到 Excalidraw（需 Excalidraw Extras 的 Mermaid 能力）"),
			)
			.setDisabled(!mermaidReady)
			.onClick(() => {
				void sendToExcalidraw(ctx, "mermaid").catch((error) => new Notice(t("发送失败") + "：" + errorMessage(error)));
			}),
	);
	menu.addItem((item: MenuItem) =>
		item
			.setTitle(
				svgReady
					? t("以 SVG 元素插入 Excalidraw")
					: t("以 SVG 元素插入 Excalidraw（需要 importSVG）"),
			)
			.setDisabled(!svgReady)
			.onClick(() => {
				void sendToExcalidraw(ctx, "svg").catch((error) => new Notice(t("插入失败") + "：" + errorMessage(error)));
			}),
	);
}
