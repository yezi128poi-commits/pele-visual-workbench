import { Modal, Notice, setIcon } from "obsidian";
import { bindDrawerSplitter } from "./editor/drawerSplitter";
import { consumeEditorEscape } from "./editor/escape";
import { openAnchoredEditor, type AnchoredEditor } from "./editor/floating";
import { EditorModalHost, type EditorModalOptions } from "./editor/modalHost";
import { renderPartialSafetyBanner } from "./editor/partialBanner";
import { createFooter, setEditorTitle, updateEditorTitle } from "./editor/shell";
import { createSmartCodeEditor, type SmartCodeEditor } from "./editor/smartCodeEditor";
import { SnapshotHistory } from "./editor/snapshotHistory";
import { SvgStage } from "./editor/svgStage";
import { TreeOutline } from "./editor/treeOutline";
import { treeViewSvgAdapter } from "./editor/treeViewSvgAdapter";
import { saveFailureMessage, type SaveOutcome } from "./editSession";
import { t } from "./i18n";
import { guideFor } from "./syntaxGuides";
import { showToast } from "./toast";
import {
	applyTreeAction, locateNode, parseTreeView, serializeTreeView,
	type TreeAction, type TreeFields, type TreeViewDoc, type TreeViewNode,
} from "./treeViewModel";

interface Options extends EditorModalOptions {
	source: string;
	initial?: TreeViewDoc;
	onSave(source: string): Promise<SaveOutcome>;
}

export class TreeViewWorkbenchModal extends Modal {
	private host?: EditorModalHost;
	private model: TreeViewDoc;
	private selected: string | null;
	private readonly history = new SnapshotHistory();
	private baseline: string;
	private outline!: TreeOutline<TreeViewNode>;
	private stage!: SvgStage;
	private bindings: ReturnType<typeof treeViewSvgAdapter> = null;
	private popup: AnchoredEditor | null = null;
	private inspector!: HTMLElement;
	private banner!: HTMLElement;
	private body!: HTMLElement;
	private drawer!: HTMLElement;
	private editor!: SmartCodeEditor;
	private status!: HTMLElement;
	private undoButton!: HTMLButtonElement;
	private redoButton!: HTMLButtonElement;
	private saving = false;

	constructor(private readonly options: Options) {
		super(options.app);
		this.model = options.initial ?? parseTreeView(options.source);
		this.selected = this.model.roots[0]?.id ?? null;
		this.baseline = options.source;
		this.history.reset(options.source);
	}

	close(): void {
		if (this.host) this.host.runtime.requestClose();
		else super.close();
	}

	onOpen(): void {
		this.modalEl.classList.add("pg-modal", "pg-workbench", "pg-tree-workbench");
		this.host = new EditorModalHost(this.options, {
			modalEl: this.modalEl, closeNative: () => super.close(),
			isDirty: () => this.editor.getValue() !== this.baseline,
			save: () => this.save(),
			skin: { decorateOnOpen: true, clearOnClose: true },
			size: { width: "min(1320px, 96vw)", height: "min(900px, 94vh)" },
			getExport: () => ({
				source: this.editor.getValue(),
				svgEl: this.history.current === this.editor.getValue() ? this.stage.currentSvg : null,
			}),
		});
		const runtime = this.host.runtime;
		setEditorTitle(this, t("目录树"));
		this.buildToolbar();
		this.banner = this.contentEl.createDiv({ cls: "pg-tree-banner" });
		this.body = this.contentEl.createDiv({ cls: "pg-tree-body" });
		const left = this.body.createDiv({ cls: "pg-tree-outline" });
		this.splitter(left, "left");
		const center = this.body.createDiv({ cls: "pg-tree-stage" });
		this.inspector = this.body.createDiv({ cls: "pg-tree-inspector" });
		this.splitter(this.inspector, "right");
		this.outline = new TreeOutline<TreeViewNode>(left, {
			roots: () => this.model.roots,
			label: node => node.name + (node.isDir ? "/" : ""),
			selected: () => this.selected,
			select: id => this.select(id),
			rename: (id, name) => this.patch(id, { name }),
			action: action => this.act(action),
		});
		this.stage = new SvgStage({ container: center, runtime, pele: this.options.pele, source: this.baseline });
		this.stage.root.tabIndex = -1;
		this.stage.root.addEventListener("pointerdown", event => {
			if (this.bindings?.hit(event.target)) event.stopPropagation();
		}, true);
		this.stage.svgSlot.addEventListener("click", event => {
			const id = this.bindings?.hit(event.target);
			if (id) this.select(id);
		});
		this.stage.svgSlot.addEventListener("dblclick", event => {
			const id = this.bindings?.hit(event.target);
			if (id) this.renameOnStage(id);
		});
		this.status = this.contentEl.createDiv({ cls: "pg-tree-status", attr: { role: "status" } });
		this.drawer = this.contentEl.createDiv({ cls: "pg-tree-drawer" });
		this.drawer.hidden = true;
		this.editor = createSmartCodeEditor(this.drawer, {
			value: this.baseline, guide: guideFor(this.baseline),
			onChange: () => {
				this.updateTitle();
				runtime.schedulePreview(240, () => this.flushCode());
			},
		});
		this.drawer.addEventListener("focusout", () => this.flushCode());
		createFooter(this.contentEl, [
			...this.host.sourceActions(),
			{ label: t("放弃"), onClick: () => this.close() },
			this.host.exportAction(), this.host.saveAction("pg-tree-save"),
		]);
		this.installKeys();
		this.refresh();
		runtime.onDispose(() => {
			this.popup?.dismiss();
			this.editor.dispose();
		});
	}

	onClose(): void {
		this.host?.dispose();
		this.host = undefined;
		this.contentEl.empty();
	}

	private splitter(panel: HTMLElement, side: "left" | "right"): void {
		const handle = this.body.createDiv({ cls: "pg-tree-splitter" });
		if (side === "right") panel.before(handle);
		let start = 0;
		bindDrawerSplitter(handle, this.host!.runtime, (dx, _dy, phase) => {
			if (phase === "start") start = panel.offsetWidth;
			const width = start + (side === "left" ? dx : -dx);
			const clamped = Math.max(150, Math.min(width, this.body.clientWidth * 0.36));
			this.body.style.setProperty("--tree-" + side, clamped + "px");
			this.stage.adjustToViewport();
		});
	}

	private buildToolbar(): void {
		const bar = this.contentEl.createDiv({ cls: "pg-tree-toolbar" });
		const button = (icon: string, label: string, onClick: () => void) => {
			const el = bar.createEl("button", { cls: "clickable-icon", attr: { title: label, "aria-label": label } });
			setIcon(el, icon);
			el.addEventListener("click", onClick);
			return el;
		};
		this.undoButton = button("undo-2", t("撤销"), () => this.step(false));
		this.redoButton = button("redo-2", t("重做"), () => this.step(true));
		button("zoom-out", t("缩小"), () => this.stage.zoomBy(0.8));
		button("zoom-in", t("放大"), () => this.stage.zoomBy(1.25));
		button("maximize", t("适配"), () => this.stage.zoomFit());
		button("code-xml", t("源码抽屉") + " (Ctrl+/)", () => this.toggleDrawer());
	}

	private toggleDrawer(): void {
		if (!this.drawer.hidden) {
			this.editor.blur();
			this.flushCode();
		}
		this.drawer.hidden = !this.drawer.hidden;
		this.stage.adjustToViewport();
		if (!this.drawer.hidden) this.editor.focus();
		else this.stage.root.focus();
	}

	private typing(): boolean {
		const active = this.modalEl.ownerDocument.activeElement;
		return this.editor.hasFocus() || !!active?.closest("input, textarea, select, .cm-editor, [contenteditable=true]");
	}

	private installKeys(): void {
		const runtime = this.host!.runtime;
		const keydown = (event: KeyboardEvent) => {
			if (event.isComposing || event.defaultPrevented || event.altKey || !(event.metaKey || event.ctrlKey)) return;
			const key = event.key.toLowerCase();
			if (key === "/") this.toggleDrawer();
			else if ((key === "z" || key === "y") && !this.typing() &&
				!(event.target as Element).closest("input, textarea, select, .cm-editor, [contenteditable=true]")) {
				this.step(event.shiftKey || key === "y");
			} else return;
			event.preventDefault();
			event.stopPropagation();
		};
		this.modalEl.addEventListener("keydown", keydown, true);
		runtime.onDispose(() => this.modalEl.removeEventListener("keydown", keydown, true));
		const binding = this.scope.register(["Mod"], "/", event => {
			if (event.defaultPrevented || event.isComposing) return true;
			this.toggleDrawer();
			return false;
		});
		runtime.onDispose(() => this.scope.unregister(binding));
	}

	onEscapeKey(event: KeyboardEvent): void {
		const consumed = consumeEditorEscape(event, [
			() => event.isComposing || this.stage.cancelGesture(),
			() => this.popup?.dismiss(true) ?? false,
			() => this.editor.consumeEscape(),
			() => {
				const active = this.modalEl.ownerDocument.activeElement as HTMLElement | null;
				if (!active || !this.modalEl.contains(active) || !this.typing()) return false;
				active.blur();
				return true;
			},
		]);
		event.preventDefault();
		if (!consumed) this.close();
	}

	private select(id: string | null, keepInspector = false): void {
		this.selected = id;
		this.outline.highlight();
		this.stage.svgSlot.querySelector(".pg-tree-selected")?.classList.remove("pg-tree-selected");
		if (id) this.bindings?.elementOf(id)?.classList.add("pg-tree-selected");
		if (keepInspector) return;
		this.inspector.empty();
		const node = id && locateNode(this.model.roots, id)?.node;
		if (!node) return;
		const field = (key: keyof TreeFields, label: string) => {
			const row = this.inspector.createEl("label");
			row.createSpan({ text: label });
			const input = row.createEl("input", { type: key === "isDir" ? "checkbox" : "text", cls: "pg-input" });
			input.dataset.field = key;
			if (key === "isDir") input.checked = node.isDir;
			else input.value = node[key];
			const commit = () => {
				const value = key === "isDir" ? input.checked : input.value.trim();
				if (input.isConnected && value !== node[key]) this.patch(node.id, { [key]: value }, true);
			};
			input.addEventListener("change", commit);
			input.addEventListener("blur", commit);
			input.addEventListener("keydown", event => {
				if (!event.isComposing && event.key === "Enter") {
					event.preventDefault();
					input.blur();
				}
			});
		};
		field("name", t("名称"));
		field("isDir", t("目录"));
		field("comment", t("行内说明"));
		field("icon", t("图标"));
		field("className", t("样式类"));
	}

	private renameOnStage(id: string): void {
		const anchor = this.bindings?.elementOf(id);
		const node = locateNode(this.model.roots, id)?.node;
		if (!anchor || !node) return;
		this.select(id);
		this.popup?.dismiss();
		this.popup = openAnchoredEditor(this.modalEl, anchor as unknown as HTMLElement, t("重命名"), form => {
			const input = form.createEl("input", { cls: "pg-input", type: "text" });
			input.value = node.name;
			input.select();
			return () => this.patch(id, { name: input.value.trim() }) ? null : t("请检查目录树节点属性。");
		}, () => { this.popup = null; }, () => this.stage.root);
	}

	private patch(id: string, fields: Partial<TreeFields>, keepInspector = false): boolean {
		const node = locateNode(this.model.roots, id)?.node;
		if (!node || this.body.inert) return false;
		const next = { ...node, ...fields };
		if (!next.name || /[\\/\r\n]|##|:::|icon\(|^%%|^classDef\b|^[├└│@{}]/i.test(next.name) ||
			/[()\s]/.test(next.icon) || /[^\w-]/.test(next.className)) {
			new Notice(t("请检查目录树节点属性。"));
			this.select(id);
			return false;
		}
		Object.assign(node, fields);
		this.commit(keepInspector);
		return true;
	}

	private act(action: TreeAction): void {
		if (this.body.inert) return;
		const next = applyTreeAction(this.model, this.selected, action, t("新建节点"));
		if (next === undefined) return;
		this.selected = next;
		this.commit();
		if (next && (action === "child" || action === "sibling")) this.outline.startRename(next);
	}

	private commit(keepInspector = false): void {
		const text = serializeTreeView(this.model);
		this.history.push(text);
		this.editor.setValue(text);
		this.editor.setGuide(guideFor(text));
		this.stage.render(text);
		this.refresh(keepInspector);
	}

	private flushCode(): void {
		if (!this.host) return;
		this.host.runtime.cancelPreview();
		const text = this.editor.getValue();
		if (this.history.push(text)) this.restore(text);
	}

	private step(redo: boolean): void {
		this.flushCode();
		const text = redo ? this.history.redo() : this.history.undo();
		if (text === null) return;
		this.editor.setValue(text);
		this.restore(text);
	}

	private restore(text: string): void {
		this.stage.render(text);
		try {
			this.model = parseTreeView(text);
			this.body.inert = false;
			this.selected = this.model.roots[0]?.id ?? null;
			this.editor.setGuide(guideFor(text));
			this.refresh();
		} catch {
			this.body.inert = true;
			this.bindings = null;
			this.status.textContent = t("请在源码抽屉中恢复 treeView-beta 图种行。");
			this.updateTitle();
		}
	}

	private updateTitle(): void {
		updateEditorTitle(this, t("目录树"), this.editor.getValue() !== this.baseline);
		this.undoButton.disabled = !this.history.canUndo;
		this.redoButton.disabled = !this.history.canRedo;
	}

	private refresh(keepInspector = false): void {
		const svg = this.stage.currentSvg;
		this.bindings = svg && treeViewSvgAdapter(svg, this.model.roots);
		this.status.textContent = this.bindings ? "" : t("预览无法定位节点，请使用大纲或源码抽屉。");
		this.banner.empty();
		if (this.model.issues.length) renderPartialSafetyBanner(this.banner, {
			unknown: this.model.issues, onOpenSource: () => this.host?.openSource(() => this.editor.getValue()),
		});
		this.outline.render();
		this.select(this.selected, keepInspector);
		this.updateTitle();
	}

	private async save(): Promise<boolean> {
		if (this.saving || (this.popup && !this.popup.commit())) return false;
		this.flushCode();
		const text = this.editor.getValue();
		if (text === this.baseline) return true;
		if (this.body.inert) return false;
		try {
			if (!this.options.pele.parse) throw new Error(t("Pele 缺少源码解析能力，无法安全保存。"));
			this.options.pele.parse(text);
			if (!this.stage.render(text)) throw new Error(t("保存前校验未通过，源码仍保留在编辑器中。"));
			this.refresh();
		} catch (error) {
			this.status.textContent = error instanceof Error ? error.message : String(error);
			new Notice(this.status.textContent);
			return false;
		}
		this.saving = true;
		try {
			const result = await this.options.onSave(text);
			if (!result.ok) {
				new Notice(saveFailureMessage(result) ?? t("写回失败，这次修改没有写入。"));
				return false;
			}
			this.baseline = text;
			this.updateTitle();
			showToast(t("已保存到笔记"));
			return this.editor.getValue() === text;
		} catch (error) {
			new Notice(String(error));
			return false;
		} finally { this.saving = false; }
	}
}
