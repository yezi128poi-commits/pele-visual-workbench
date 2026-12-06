// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { App } from "obsidian";
import { sendToTarget } from "../src/excalidrawBridge";
import { collectExcalidrawTargets, type ExcalidrawLeafLike } from "../src/excalidrawTargets";
import type { ExportContext } from "../src/export";
import type { Pele } from "../src/editor/canvas";

class FakeView {
	writes = 0;
	beforePublish?: (view: FakeView) => void;
	viewModeEnabled = false;
	readonly file: { path: string; basename: string };

	constructor(path: string) {
		this.file = { path, basename: path.split("/").pop()?.replace(/\.excalidraw\.md$/, "") ?? path };
	}

	getViewType(): string {
		return "excalidraw";
	}

	async addElements(options: { validateBeforePublish?: () => void }): Promise<boolean> {
		this.beforePublish?.(this);
		options.validateBeforePublish?.();
		this.writes += 1;
		return true;
	}
}

function leaf(path: string): ExcalidrawLeafLike {
	return { view: new FakeView(path) } as unknown as ExcalidrawLeafLike;
}

function appWith(leaves: ExcalidrawLeafLike[]): App {
	return {
		workspace: {
			getLeavesOfType: () => leaves,
			activeLeaf: leaves[0] ?? null,
		},
		plugins: {
			manifests: { "obsidian-excalidraw-plugin": {} },
			plugins: {
				"excalidraw-extras": {
					api: {
						versions: { mermaid: "3.6.0" },
						features: { isActive: () => true },
					},
				},
			},
		},
	} as unknown as App;
}

function context(app: App, source: string): ExportContext {
	return { app, pele: {} as Pele, source, name: "test", folder: "" };
}

class FakeEA {
	source = "";
	elements: Array<{ type?: string }> = [];
	imagesDict: Record<string, unknown> = {};
	destroyed = false;
	active = 0;
	constructor(
		readonly view: FakeView,
		private readonly gate: (source: string) => Promise<void>,
		private readonly stats: { active: number; max: number; started: string[] },
	) {}

	setView(view: FakeView): void {
		// view 由 getAPI(view) 绑定；这里只记录调用，不改变实例目标。
		expect(view).toBe(this.view);
	}
	clear(): void {
		this.elements = [];
	}
	async addMermaid(source: string): Promise<unknown> {
		this.source = source;
		this.stats.active += 1;
		this.stats.max = Math.max(this.stats.max, this.stats.active);
		this.stats.started.push(source);
		try {
			await this.gate(source);
		} finally {
			this.stats.active -= 1;
		}
		this.elements = [{ type: "rectangle" }];
		return ["element-1"];
	}
	getElements(): Array<{ type?: string }> {
		return this.elements;
	}
	importSVG(): boolean {
		return true;
	}
	async addElementsToView(): Promise<boolean> {
		return true;
	}
	destroy(): void {
		this.destroyed = true;
	}
}

function installRoot(gate: (source: string) => Promise<void>) {
	const stats = { active: 0, max: 0, started: [] as string[] };
	const instances: FakeEA[] = [];
	const root = {
		getAPI(view: FakeView) {
			const ea = new FakeEA(view, gate, stats);
			instances.push(ea);
			return ea;
		},
		setView: () => {},
		clear: () => {},
		addMermaid: async () => [],
		getElements: () => [],
		importSVG: () => true,
		addElementsToView: async () => true,
	};
	(window as unknown as { ExcalidrawAutomate: unknown }).ExcalidrawAutomate = root;
	return { stats, instances };
}

afterEach(() => {
	delete (window as unknown as { ExcalidrawAutomate?: unknown }).ExcalidrawAutomate;
});

describe("Excalidraw 并发写入隔离", () => {
	it("两个画布并行发送时各自使用 getAPI(view) 的实例，内容不串", async () => {
		const a = leaf("画布/A.excalidraw.md");
		const b = leaf("画布/B.excalidraw.md");
		const leaves = [a, b];
		let releaseA: () => void = () => {};
		const gateA = new Promise<void>((resolve) => (releaseA = resolve));
		const { instances, stats } = installRoot((source) => (source.includes("A草稿") ? gateA : Promise.resolve()));
		const app = appWith(leaves);
		const targets = collectExcalidrawTargets(leaves, a);

		const pA = sendToTarget(context(app, "flowchart LR\n A草稿 --> X"), targets[0]!, "mermaid");
		await vi.waitFor(() => expect(stats.started).toContain("flowchart LR\n A草稿 --> X"));
		const pB = sendToTarget(context(app, "flowchart LR\n B草稿 --> Y"), targets[1]!, "mermaid");
		await vi.waitFor(() => expect(stats.started).toContain("flowchart LR\n B草稿 --> Y"));
		releaseA();
		await Promise.all([pA, pB]);

		expect(instances).toHaveLength(2);
		expect(instances[0]!.view.file.path).toBe("画布/A.excalidraw.md");
		expect(instances[1]!.view.file.path).toBe("画布/B.excalidraw.md");
		expect(instances[0]!.source).toContain("A草稿");
		expect(instances[1]!.source).toContain("B草稿");
		expect(instances[0]!.view.writes).toBe(1);
		expect(instances[1]!.view.writes).toBe(1);
		expect(instances[0]!.destroyed).toBe(true);
		expect(instances[1]!.destroyed).toBe(true);
	});

	it("同一画布的两个发送串行，不会交叉持有全局 EA 状态", async () => {
		const a = leaf("画布/串行.excalidraw.md");
		const { stats } = installRoot(async () => {
			await new Promise((resolve) => window.setTimeout(resolve, 5));
		});
		const app = appWith([a]);
		const target = collectExcalidrawTargets([a], a)[0]!;
		await Promise.all([
			sendToTarget(context(app, "flowchart LR\n 一 --> X"), target, "mermaid"),
			sendToTarget(context(app, "flowchart LR\n 二 --> X"), target, "mermaid"),
		]);
		expect(stats.max).toBe(1);
	});
it("旧版没有 getAPI 时退回全局锁，不同画布也不会交叉写入", async () => {
		const a = leaf("画布/旧版A.excalidraw.md");
		const b = leaf("画布/旧版B.excalidraw.md");
		const app = appWith([a, b]);
		const targets = collectExcalidrawTargets([a, b], a);
		// 模拟没有 view.addElements 的旧版，强制走共享实例的 addElementsToView 回退。
		for (const leaf of [a, b]) {
			(leaf.view as unknown as { addElements?: unknown }).addElements = undefined;
		}
		let active = 0;
		let max = 0;
		const views: string[] = [];
		const legacy = {
			setView(view: FakeView): void {
				views.push(view.file.path);
			},
			clear(): void {},
			async addMermaid(): Promise<unknown> {
				active += 1;
				max = Math.max(max, active);
				await new Promise((resolve) => window.setTimeout(resolve, 5));
				active -= 1;
				return ["element-1"];
			},
			getElements: () => [{ type: "rectangle" }],
			importSVG: () => true,
			addElementsToView: async () => true,
			destroy: vi.fn(),
		};
		(window as unknown as { ExcalidrawAutomate: unknown }).ExcalidrawAutomate = legacy;
		await Promise.all([
			sendToTarget(context(app, "flowchart LR\n 旧一 --> X"), targets[0]!, "mermaid"),
			sendToTarget(context(app, "flowchart LR\n 旧二 --> X"), targets[1]!, "mermaid"),
		]);
		expect(max).toBe(1);
		expect(views).toEqual([
			"画布/旧版A.excalidraw.md",
			"画布/旧版A.excalidraw.md",
			"画布/旧版B.excalidraw.md",
			"画布/旧版B.excalidraw.md",
		]);
		expect(legacy.destroy).not.toHaveBeenCalled();
	});

	it("目标在文本解析后、发布前失效时，validateBeforePublish 拒绝且不写入", async () => {
		const a = leaf("画布/发布前失效.excalidraw.md");
		const { instances } = installRoot(async () => {
			await Promise.resolve();
		});
		const app = appWith([a]);
		const target = collectExcalidrawTargets([a], a)[0]!;
		const view = a.view as unknown as FakeView;
		view.beforePublish = (current) => {
			current.viewModeEnabled = true;
		};

		await expect(sendToTarget(context(app, "flowchart LR\n A --> B"), target, "mermaid")).rejects.toThrow("目标画布");
		expect(view.writes).toBe(0);
		expect(instances).toHaveLength(1);
		expect(instances[0]!.destroyed).toBe(true);
	});

	it("转换失败时也释放 getAPI 实例", async () => {
		const a = leaf("画布/转换失败.excalidraw.md");
		const { instances } = installRoot(async () => {
			throw new Error("mermaid boom");
		});
		const app = appWith([a]);
		const target = collectExcalidrawTargets([a], a)[0]!;

		await expect(sendToTarget(context(app, "flowchart LR\n A --> B"), target, "mermaid")).rejects.toThrow("mermaid boom");
		expect(instances).toHaveLength(1);
		expect(instances[0]!.destroyed).toBe(true);
	});
});
