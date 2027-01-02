import { Modal, Notice, setIcon } from "obsidian";
import { saveFailureMessage, type SaveOutcome } from "../editSession";
import { t } from "../i18n";
import { guideFor } from "../syntaxGuides";
import { showToast } from "../toast";
import { bindDrawerSplitter } from "./drawerSplitter";
import { consumeEditorEscape } from "./escape";
import { openAnchoredEditor, type AnchoredEditor } from "./floating";
import { EditorModalHost, type EditorModalOptions } from "./modalHost";
import { renderPartialSafetyBanner, type PreservedSyntax } from "./partialBanner";
import { createFooter, updateEditorTitle } from "./shell";
import { createSmartCodeEditor, type SmartCodeEditor } from "./smartCodeEditor";
import { SnapshotHistory } from "./snapshotHistory";
import { SvgStage } from "./svgStage";
import { type OutlineAction, TreeOutline } from "./treeOutline";

export interface OutlineOptions<D> extends EditorModalOptions {
	source: string;
	initial?: D;
	onSave(source: string): Promise<SaveOutcome>;
}

interface Bindings {
	hit(target: Element): string | null;
	elementOf(id: string): SVGElement | null;
}

interface OutlineDiagram<D, N> {
	title: string;
	parse(source: string): D;
	serialize(doc: D): string;
	label(node: N): string;
	editValue?(node: N): string;
	claimNodePress?: boolean;
	badge?(node: N): string | null;
	find(doc: D, id: string): N | null;
	validRename?(node: N, text: string): boolean;
	rename(node: N, text: string): void;
	canAction(doc: D, id: string | null, action: OutlineAction): boolean;
	action(doc: D, id: string | null, action: OutlineAction): string | null | undefined;
	bind(svg: SVGSVGElement, roots: readonly N[]): Bindings | null;
	inspect(
		panel: HTMLElement, doc: D, node: N, rename: (text: string) => boolean,
		mutate: (change: () => string | null | undefined, options?: { keepInspector?: boolean }) => boolean,
	): void;
}

const editable = "input, textarea, select, .cm-editor, [contenteditable=true]";

export class OutlineWorkbench<
	D extends { roots: N[]; issues: readonly PreservedSyntax[] },
	N extends { id: string; children: readonly N[] },
> extends Modal {
	private host?: EditorModalHost;
	private model: D;
	private selected: string | null;
	private baseline: string;
	private readonly history = new SnapshotHistory();
	private saving = false;
	private outline!: TreeOutline<N>;
	private stage!: SvgStage;
	private editor!: SmartCodeEditor;
	private bindings: Bindings | null = null;
	private popup: AnchoredEditor | null = null;
	private body!: HTMLElement;
	private banner!: HTMLElement;
	private status!: HTMLElement;
	private drawer!: HTMLElement;
	private inspector!: HTMLElement;
	private undoButton!: HTMLButtonElement;
	private redoButton!: HTMLButtonElement;

	constructor(private readonly options: OutlineOptions<D>, private readonly diagram: OutlineDiagram<D, N>) {
		super(options.app);
		this.baseline = options.source;
		this.model = options.initial ?? diagram.parse(this.baseline);
		this.selected = this.model.roots[0]?.id ?? null;
		this.history.reset(this.baseline);
	}

	onOpen(): void {
		this.modalEl.classList.add("pg-modal", "pg-workbench", "pg-tree-workbench", "pg-outline-workbench");
		this.host = new EditorModalHost(this.options, {
			modalEl: this.modalEl, closeNative: () => super.close(),
			isDirty: () => this.editor.getValue() !== this.baseline,
			save: () => this.save(),
			skin: { decorateOnOpen: true, clearOnClose: true },
			size: { width: "min(1320px, 96vw)", height: "min(900px, 94vh)" },
			getExport: () => {
				const source = this.editor.getValue();
				return { source, svgEl: this.history.current === source ? this.stage.currentSvg : null };
			},
		});
		const runtime = this.host.runtime;
		this.toolbar();
		this.banner = this.contentEl.createDiv({ cls: "pg-tree-banner" });
		this.body = this.contentEl.createDiv({ cls: "pg-tree-body" });
		const left = this.body.createDiv({ cls: "pg-tree-outline" });
		this.splitter(left, "left");
		const center = this.body.createDiv({ cls: "pg-tree-stage" });
		this.inspector = this.body.createDiv({ cls: "pg-tree-inspector" });
		this.splitter(this.inspector, "right");
		this.outline = new TreeOutline<N>(left, {
			roots: () => this.model.roots,
			label: node => this.diagram.label(node),
			editValue: node => this.editValue(node),
			badge: node => this.diagram.badge?.(node) ?? null,
			selected: () => this.selected,
			select: id => this.select(id),
			validateEmptyRename: !!this.diagram.validRename,
			rename: (id, text) => this.rename(id, text),
			canAction: (action, node) => this.diagram.canAction(this.model, node?.id ?? null, action),
			action: action => this.act(action),
		});
		this.stage = new SvgStage({ container: center, runtime, pele: this.options.pele });
		this.stage.root.tabIndex = -1;
		this.stage.interactions = {
			pointerDown: (_event, target) => !!this.diagram.claimNodePress && !!this.bindings?.hit(target),
			click: target => {
				const id = this.bindings?.hit(target);
				if (id) this.select(id);
			},
			doubleClick: target => {
				const id = this.bindings?.hit(target);
				if (id) this.renameAt(id);
			},
		};
		this.status = this.contentEl.createDiv({ cls: "pg-tree-status", attr: { role: "status" } });
		this.drawer = this.contentEl.createDiv({ cls: "pg-tree-drawer" });
		this.drawer.hidden = true;
		this.editor = createSmartCodeEditor(this.drawer, {
			value: this.baseline, guide: guideFor(this.baseline),
			onChange: () => {
				this.body.inert = this.editor.getValue() !== this.history.current || this.stage.renderError !== null;
				this.updateTitle();
				runtime.schedulePreview(240, () => this.flushCode());
			},
		});
		this.drawer.addEventListener("focusout", () => this.flushCode());
		createFooter(this.contentEl, [
			...this.host.sourceActions(), { label: t("放弃"), onClick: () => this.close() },
			this.host.exportAction(), this.host.saveAction("pg-tree-save"),
		]);
		this.installKeys();
		runtime.onDispose(() => {
			this.popup?.dismiss();
			this.editor.dispose();
		});
		this.preview(this.baseline);
	}

	close(): void {
		if (!this.host) return super.close();
		this.blurField();
		this.host.runtime.requestClose();
	}

	private blurField(): void {
		const active = this.modalEl.ownerDocument.activeElement as HTMLElement | null;
		if (active && this.body.contains(active)) active.blur();
	}

	onClose(): void {
		const host = this.host;
		this.host = undefined;
		host?.dispose();
		this.contentEl.empty();
	}

	private toolbar(): void {
		const bar = this.contentEl.createDiv({ cls: "pg-tree-toolbar" });
		const button = (icon: string, label: string, run: () => void) => {
			const el = bar.createEl("button", { cls: "clickable-icon", attr: { title: label, "aria-label": label } });
			setIcon(el, icon);
			el.addEventListener("click", run);
			return el;
		};
		this.undoButton = button("undo-2", t("撤销"), () => this.step(false));
		this.redoButton = button("redo-2", t("重做"), () => this.step(true));
		button("zoom-out", t("缩小"), () => this.stage.zoomBy(0.8));
		button("zoom-in", t("放大"), () => this.stage.zoomBy(1.25));
		button("maximize", t("适配"), () => this.stage.zoomFit());
		button("code-xml", t("源码抽屉") + " (Ctrl+/)", () => this.toggleDrawer());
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

	private toggleDrawer(): void {
		this.drawer.hidden = !this.drawer.hidden;
		if (this.drawer.hidden) {
			this.editor.blur();
			this.flushCode();
			this.stage.root.focus();
		} else this.editor.focus();
		this.stage.adjustToViewport();
	}

	private installKeys(): void {
		const runtime = this.host!.runtime;
		const keydown = (event: KeyboardEvent) => {
			if (event.isComposing || event.defaultPrevented || event.altKey || !(event.metaKey || event.ctrlKey)) return;
			const key = event.key.toLowerCase();
			if (key === "/") this.toggleDrawer();
			else if ((key === "z" || key === "y") && !this.editor.hasFocus() &&
				!runtime.doc.activeElement?.closest(editable) && !(event.target as Element).closest(editable)) {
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
				if (!active?.closest(editable) || !this.modalEl.contains(active)) return false;
				active.blur();
				return true;
			},
		]);
		event.preventDefault();
		if (!consumed) this.close();
	}

	private select(id: string | null, retained?: N): void {
		if (this.body.inert) return;
		this.selected = id;
		this.outline.highlight();
		this.stage.overlay.replaceChildren();
		const node = id && this.diagram.find(this.model, id);
		if (!node || node !== retained) this.inspector.empty();
		if (!node) return;
		const target = this.bindings?.elementOf(node.id);
		const rect = target && this.stage.userRect(target);
		if (rect && rect.width > 0 && rect.height > 0) {
			const box = this.stage.overlay.ownerDocument.createElementNS("http://www.w3.org/2000/svg", "rect");
			box.classList.add("pg-outline-selection");
			for (const [key, value] of Object.entries(rect)) box.setAttribute(key, String(value));
			this.stage.overlay.append(box);
		}
		if (node === retained) return;
		this.diagram.inspect(this.inspector, this.model, node, text => this.rename(node.id, text),
			(change, options) => !this.body.inert && this.commit(change, options?.keepInspector ? node : undefined));
	}

	private editValue(node: N): string {
		return this.diagram.editValue?.(node) ?? this.diagram.label(node);
	}

	private renameAt(id: string): void {
		const anchor = this.bindings?.elementOf(id);
		const node = this.diagram.find(this.model, id);
		if (!anchor || !node || this.body.inert) return;
		this.select(id);
		this.popup?.dismiss();
		this.popup = openAnchoredEditor(this.modalEl, anchor, t("重命名"), form => {
			const input = form.createEl("input", { cls: "pg-input", type: "text" });
			input.value = this.editValue(node);
			input.select();
			return () => {
				if (this.rename(id, input.value.trim(), "inline")) return null;
				if (input.isConnected) {
					input.value = this.editValue(node);
					input.select();
				}
				return t("请检查节点文本。");
			};
		}, () => { this.popup = null; }, () => this.stage.root);
	}

	private rename(id: string, text: string, feedback: "notice" | "inline" = "notice"): boolean {
		if (this.body.inert) return false;
		const node = this.diagram.find(this.model, id);
		if (!node) return false;
		if (text === this.editValue(node)) return true;
		if (this.diagram.validRename && !this.diagram.validRename(node, text)) {
			if (feedback === "notice") new Notice(t("请检查节点文本。"));
			return false;
		}
		return this.commit(() => {
			this.diagram.rename(node, text);
			return id;
		});
	}

	private act(action: OutlineAction): void {
		if (this.body.inert) return;
		const ok = this.commit(() => this.diagram.action(this.model, this.selected, action));
		if (ok && this.selected && (action === "child" || action === "sibling")) this.outline.startRename(this.selected);
	}

	private commit(change: () => string | null | undefined, retained?: N): boolean {
		const previous = this.editor.getValue();
		let text: string;
		let next: string | null | undefined;
		try {
			next = change();
			if (next === undefined) return false;
			text = this.diagram.serialize(this.model);
		} catch (error) {
			this.popup?.dismiss();
			this.model = this.diagram.parse(previous);
			this.selected = this.model.roots[0]?.id ?? null;
			this.refresh();
			new Notice(error instanceof Error ? error.message : String(error));
			return false;
		}
		this.selected = next;
		if (this.history.push(text)) {
			this.editor.setValue(text);
			this.preview(text, retained);
		} else this.refresh(retained);
		return true;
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

	private restore(text: string, render = true): boolean {
		this.popup?.dismiss();
		try {
			this.model = this.diagram.parse(text);
			this.selected = this.model.roots[0]?.id ?? null;
			this.editor.setGuide(guideFor(text));
		} catch (error) {
			this.lock(error);
			return false;
		}
		if (render) this.preview(text);
		return true;
	}

	private preview(text: string, retained?: N): void {
		if (!this.stage.render(text)) {
			// Keep creation available for diagrams that require a first root to render.
			if (!this.model.roots.length) this.stage.markStale(null);
			else {
				this.lock(this.stage.renderError);
				return;
			}
		}
		this.body.inert = false;
		this.refresh(retained);
	}

	private lock(error: unknown): void {
		this.body.inert = true;
		this.bindings = null;
		this.stage.markStale(error);
		this.status.textContent = t("请在源码抽屉中修复图表。") + " " + String(error);
		this.updateTitle();
	}

	private refresh(retained?: N): void {
		const svg = this.stage.currentSvg;
		this.bindings = svg && this.diagram.bind(svg, this.model.roots);
		this.status.textContent = this.bindings ? "" : this.model.roots.length
			? t("预览无法定位节点，请使用大纲或源码抽屉。") : t("请在大纲中添加根节点。");
		this.banner.empty();
		if (this.model.issues.length) renderPartialSafetyBanner(this.banner, {
			unknown: this.model.issues, onOpenSource: () => this.host?.openSource(() => this.editor.getValue()),
		});
		this.outline.render();
		this.select(this.selected, retained);
		this.updateTitle();
	}

	private updateTitle(): void {
		updateEditorTitle(this, this.diagram.title, this.editor.getValue() !== this.baseline);
		this.undoButton.disabled = !this.history.canUndo;
		this.redoButton.disabled = !this.history.canRedo;
	}

	private async save(): Promise<boolean> {
		const host = this.host;
		if (!host || this.saving || (this.popup && !this.popup.commit())) return false;
		this.blurField();
		host.runtime.cancelPreview();
		const text = this.editor.getValue();
		if (text === this.baseline) {
			this.flushCode();
			return true;
		}
		if ((this.history.push(text) || this.body.inert) && !this.restore(text, false)) return false;
		try {
			if (!this.options.pele.parse) throw new Error(t("Pele 缺少源码解析能力，无法安全保存。"));
			this.options.pele.parse(text);
			if (!this.stage.render(text)) throw this.stage.renderError;
			this.body.inert = false;
			this.refresh();
		} catch (error) {
			if (this.model.roots.length) this.lock(error);
			else this.preview(text);
			new Notice(t("保存前校验未通过，源码仍保留在编辑器中。"));
			return false;
		}
		this.saving = true;
		try {
			const result = await this.options.onSave(text);
			if (this.host !== host) return false;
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
