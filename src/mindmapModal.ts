import { NEWLINE } from "./text";
import { mountSvg } from "./mountSvg";
import { Modal, Notice, setIcon, type App } from "obsidian";
import { saveFailureMessage, type SaveOutcome } from "./editSession";
import { AutoExpander } from "./mindmapAutoExpand";
import type { Pele } from "./pele";
import { consumeEditorEscape } from "./editor/escape";
import { EditorModalHost, type EditorModalOptions } from "./editor/modalHost";
import type { EditorRuntime } from "./editor/runtime";
import { multilineLabelAction } from "./editor/mindmapLabelShortcuts";
import { historyShortcut, siblingMoveDirection, verticalNavigationDirection } from "./editor/mindmapShortcuts";
import { createFooter, createPreviewPanel, createStatusBar, setEditorTitle, updateEditorTitle, withSaving, type StatusBar } from "./editor/shell";
import { t } from "./i18n";
import { showToast } from "./toast";
import type { ExportBackground } from "./exportTypes";
import { friendlyRendererError } from "./validate";
import {
	MIND_SHAPES,
	addChild,
	addSibling,
	branchIds,
	canConvertToRoot,
	canDuplicateBranch,
	canMoveNode,
	canSetNodeShape,
	canMoveNodeRelative,
	canMoveSibling,
	canPromoteToRoot,
	countNodes,
	duplicateBranch,
	findNode,
	indentNode,
	isMindmapSource,
	lastVisibleInSubtree,
	markdownLabelContent,
	mindmapNotation,
	nodeLabelText,
	moveNode,
	moveNodeRelative,
	moveSibling,
	nodeShape,
	outdentNode,
	parseMindmap,
	pasteOutline,
	previewTarget,
	promoteToRoot,
	removeNode,
	selectionAfterCollapse,
	serializeMindmap,
	setNodeLabelText,
	setNodeShape,
	toIdNotation,
	toRootNotation,
	type MindDoc,
	type MindNode,
	type MindShape,
	type MindShapeKey,
} from "./mindmapModel";

export interface MindmapOptions extends EditorModalOptions {
	initial?: MindDoc;
	source: string;
	onSave(source: string): Promise<SaveOutcome> | SaveOutcome;
}


type DropZone = "before" | "inside" | "after";

function shapeLabel(shape: MindShape): string {
	switch (shape) {
		case "none":
			return t("默认");
		case "rect":
			return t("矩形");
		case "rounded":
			return t("圆角");
		case "circle":
			return t("圆形");
		case "cloud":
			return t("云形");
		case "bang":
			return t("爆炸");
		case "hex":
			return t("六边形");
	}
}

export class MindmapModal extends Modal {
	private host: EditorModalHost | null = null;
	private tree: MindDoc;
	private dragId: string | null = null;
	private readonly autoExpand: AutoExpander;
	private readonly original: string;
	private readonly opts: MindmapOptions;
	private status!: StatusBar;
	private previewEl!: HTMLElement;
	private treeEl!: HTMLElement;
	private saveBtn: HTMLButtonElement | null = null;
	private undoBtn: HTMLButtonElement | null = null;
	private redoBtn: HTMLButtonElement | null = null;
	private copyBtn: HTMLButtonElement | null = null;
	private moveUpBtn: HTMLButtonElement | null = null;
	private moveDownBtn: HTMLButtonElement | null = null;
	private rootBtn: HTMLButtonElement | null = null;
	private rootNotationBtn: HTMLButtonElement | null = null;
	private idNotationBtn: HTMLButtonElement | null = null;
	private chip = "";
	private dirty = false;
	private selected = "";
	private readonly collapsed = new Set<string>();
	private history: string[] = [];
	private index = -1;
	private editSnapshot: string | null = null;
	private runtime: EditorRuntime | null = null;

	constructor(opts: MindmapOptions) {
		super(opts.app);
		this.opts = opts;
		this.original = opts.source;
		this.tree = opts.initial ?? parseMindmap(opts.source);
		this.selected = this.tree.root.id;
		this.pushHistory();
		this.autoExpand = new AutoExpander({
			setTimeoutFn: (callback, ms) => (this.runtime?.win ?? window).setTimeout(callback, ms),
			clearTimeoutFn: (handle) => (this.runtime?.win ?? window).clearTimeout(handle),
			isCollapsed: (id) => this.collapsed.has(id),
			isAllowed: (id) => {
				const src = this.dragId;
				if (!src || src === id) return false;
				return canMoveNode(this.tree, src, id);
			},
			expand: (id) => {
				this.collapsed.delete(id);
				this.applyCollapseVisibility();
			},
		});
	}

	close(): void {
		if (this.runtime) this.runtime.requestClose();
		else super.close();
	}

	onOpen(): void {
		this.modalEl.addClass("pg-modal", "pg-mindmap");
		const host = new EditorModalHost(this.opts, {
			modalEl: this.modalEl,
			closeNative: () => super.close(),
			isDirty: () => this.dirty,
			save: () => this.save(),
			skin: { decorateOnOpen: true, clearOnClose: true },
			size: { width: "min(1100px, 94vw)", height: "min(760px, 88vh)" },
			getExport: () => ({ source: serializeMindmap(this.tree), svgEl: this.previewEl.querySelector<SVGSVGElement>("svg.pele") }),
		});
		this.host = host;
		const runtime = host.runtime;
		this.runtime = runtime;
		this.runtime.onDispose(() => this.autoExpand.cancel());
		this.registerKeys(runtime);
		this.chip = t("思维导图");
		this.dirty = false;
		updateEditorTitle(this, this.chip, false);
		this.buildBody();
	}

	onClose(): void {
		this.runtime?.dispose();
		this.runtime = null;
		this.host = null;
		this.dragId = null;
		this.contentEl.empty();
	}

	onEscapeKey(event: KeyboardEvent): void {
		const consumed = consumeEditorEscape(event, [
			() => {
				const active = this.modalEl.ownerDocument.activeElement;
				if (!active || !this.modalEl.contains(active) || !active.matches("input, textarea, select, [contenteditable=true]")) return false;
				(active as HTMLElement).blur();
				return true;
			},
			() => {
				if (!this.selected) return false;
				this.select("", false);
				return true;
			},
		]);
		event.preventDefault();
		if (!consumed) this.close();
	}

	/* ------------------------------- 骨架 ------------------------------- */

	private buildBody(): void {
		const body = this.contentEl;
		body.empty();
		this.status = createStatusBar(body);

		const toolbar = body.createDiv({ cls: "pg-mm-toolbar" });
		const action = (label: string, aria: string, run: () => void): HTMLButtonElement => {
			const btn = toolbar.createEl("button", { cls: "pg-mm-action", text: label, attr: { "aria-label": aria } });
			btn.addEventListener("click", run);
			return btn;
		};
		this.undoBtn = toolbar.createEl("button", {
			cls: "clickable-icon pg-mm-action",
			attr: { type: "button", "aria-label": t("撤销"), title: t("撤销") },
		});
		setIcon(this.undoBtn, "undo-2");
		this.undoBtn.addEventListener("click", () => this.undo());
		this.redoBtn = toolbar.createEl("button", {
			cls: "clickable-icon pg-mm-action",
			attr: { type: "button", "aria-label": t("重做"), title: t("重做") },
		});
		setIcon(this.redoBtn, "redo-2");
		this.redoBtn.addEventListener("click", () => this.redo());
		toolbar.createDiv({ cls: "pg-mm-sep" });
		action(t("添加子级"), t("添加子级"), () => this.addChildToSelection());
		action(t("添加同级"), t("添加同级"), () => this.addSiblingToSelection());
		this.copyBtn = action(t("复制分支"), t("复制这个分支及其子级"), () => this.duplicateSelected());
		action(t("提升"), t("提升一级"), () => this.outdent());
		action(t("降级"), t("降为上一个同级的子级"), () => this.indent());
		this.rootBtn = action(t("设为根"), t("把选中节点设为根，原根节点成为它的子级，可撤销"), () => this.makeRoot());
		this.rootNotationBtn = action(t("root 写法"), t("把整张图改成 root 写法：根节点用 root((…)) 圆形，其余节点去掉 id 前缀并改成裸标签"), () => this.switchNotation("root"));
		this.rootNotationBtn.addClass("pg-mm-notation");
		this.idNotationBtn = action(t("id 写法"), t("把整张图改成 id 写法：每个节点（含根）补 id1、id2… 并改成 [方框]；已有 id 保留"), () => this.switchNotation("id"));
		this.idNotationBtn.addClass("pg-mm-notation");
		action(t("删除分支"), t("删除分支"), () => this.remove());
		toolbar.createDiv({ cls: "pg-mm-sep" });
		this.moveUpBtn = action(t("上移"), t("上移一个同级节点"), () => this.moveSelected(-1));
		this.moveDownBtn = action(t("下移"), t("下移一个同级节点"), () => this.moveSelected(1));
		toolbar.createDiv({ cls: "pg-mm-sep" });
		action(t("折叠全部"), t("折叠全部有子级的节点"), () => this.collapseAll());
		action(t("展开全部"), t("展开全部节点"), () => this.expandAll());

		const help = body.createEl("details", { cls: "pg-mm-help" });
		help.createEl("summary", { text: t("快捷键与帮助") });
		help.createDiv({
			cls: "pg-mm-paste-hint",
			text: t("多行粘贴：按缩进建层级；空行忽略，%% 注释跟随下一个节点；粘贴到所选节点的子级。"),
		});
		help.createDiv({
			cls: "pg-mm-paste-hint",
			text: t("Alt+↑/↓ 移动同级；单独方向键仍在输入框内移动光标。"),
		});
		help.createDiv({
			cls: "pg-mm-paste-hint",
			text: t("多行 Markdown 标签显示为多行编辑框：Enter 换行，Ctrl/Cmd+Enter 或失焦提交；输入法组词时不触发结构快捷键。"),
		});
		help.createDiv({
			cls: "pg-mm-paste-hint",
			text: t("行尾下拉改节点形状：只改源码开闭符号，不改标签和层级；多行标签固定矩形。根节点在窄布局下只有矩形/圆角会保持。"),
		});
		help.createDiv({
			cls: "pg-mm-paste-hint",
			text: t("选中节点点「设为根」可把子级与根互换：新根保留自己的子树，原根成为它的子级；可撤销。"),
		});
		help.createDiv({
			cls: "pg-mm-paste-hint",
			text: t("「root 写法」= 圆形根 + 裸标签子级；「id 写法」= 每个节点 idN + [方框]。切换会按写法改形状，多行 Markdown 标签保持矩形；整图切换，不分选中分支；可撤销。"),
		});

		const split = body.createDiv({ cls: "pg-mm-split" });
		this.treeEl = split.createDiv({ cls: "pg-mm-tree" });
		const aside = split.createDiv({ cls: "pg-mm-preview" });
		this.previewEl = createPreviewPanel(aside, undefined, this.runtime ?? undefined).body;

		const foot = createFooter(body, [
			{ label: t("导出"), cls: "pg-export", onClick: (event) => this.openExportMenu(event) },
			{ label: t("还原"), onClick: () => this.revertAll() },
			{
				label: t("保存"),
				primary: true,
				onClick: () => {
					const runtime = this.runtime;
					void this.save().then((ok) => {
						if (ok) runtime?.closeAfterSave();
					});
				},
			},
		]);
		this.saveBtn = foot.querySelector<HTMLButtonElement>("button.mod-cta");

		this.renderTree();
		this.renderPreviewNow();
	}

	/** 导出当前树；未保存的修改也会体现在文件里。 */
	private openExportMenu(event: MouseEvent): void {
		this.host?.openExportMenu(event);
	}

	/* ------------------------------- 树 UI ------------------------------ */

	private renderTree(): void {
		this.treeEl.empty();
		const walk = (node: MindNode, depth: number, hidden = false): void => {
			const row = this.treeEl.createDiv({ cls: "pg-mm-row" });
			row.dataset.id = node.id;
			row.dataset.depth = String(depth);
			row.style.paddingLeft = `${depth * 18}px`;
			if (hidden) row.addClass("is-hidden");
			if (node.id === this.selected) row.addClass("is-selected");

			const grip = row.createEl("span", {
				cls: "pg-mm-grip",
				text: "⠿",
				attr: { draggable: "true", "aria-label": t("拖动换父级") },
			});
			grip.addEventListener("dragstart", (event) => {
				this.dragId = node.id;
				row.addClass("is-dragging");
				const dt = (event as DragEvent).dataTransfer;
				if (dt) {
					dt.effectAllowed = "move";
					dt.setData("text/plain", node.id);
				}
			});
			grip.addEventListener("dragend", () => {
				this.dragId = null;
				this.autoExpand.cancel();
				row.removeClass("is-dragging");
				this.clearDropMarks();
			});
			row.addEventListener("dragover", (event) => {
				if (!this.dragId) return;
				event.preventDefault();
				const rect = row.getBoundingClientRect();
				const ratio = (event.clientY - rect.top) / Math.max(1, rect.height);
				const zone: DropZone = ratio < 0.28 ? "before" : ratio > 0.72 ? "after" : "inside";
				const allowed =
					zone === "inside"
						? canMoveNode(this.tree, this.dragId, node.id)
						: canMoveNodeRelative(this.tree, this.dragId, node.id);
				const dt = (event as DragEvent).dataTransfer;
				if (dt) dt.dropEffect = allowed ? "move" : "none";
				this.markDropZone(row, node.id, allowed, zone);
				if (allowed && zone === "inside") this.autoExpand.hover(node.id);
				else this.autoExpand.cancel();
			});
			row.addEventListener("dragleave", () => {
				this.autoExpand.cancel();
				this.clearDropMarks();
			});
			row.addEventListener("drop", (event) => {
				event.preventDefault();
				this.autoExpand.cancel();
				this.clearDropMarks();
				const src = this.dragId || (event as DragEvent).dataTransfer?.getData("text/plain") || "";
				this.dragId = null;
				if (!src) return;
				const rect = row.getBoundingClientRect();
				const ratio = (event.clientY - rect.top) / Math.max(1, rect.height);
				const zone: DropZone = ratio < 0.28 ? "before" : ratio > 0.72 ? "after" : "inside";
				this.commitTextEdit();
				const moved =
					zone === "inside"
						? moveNode(this.tree, src, node.id)
						: moveNodeRelative(this.tree, src, node.id, zone);
				if (!moved) {
					new Notice(t("不能把节点拖到自身、它的子级或根上"));
					return;
				}
				this.select(src, false);
				this.afterEdit(src);
			});

			const fold = row.createEl("button", {
				cls: "pg-mm-fold",
				text: node.children.length ? (this.collapsed.has(node.id) ? "▸" : "▾") : "",
				attr: { "aria-label": t("折叠或展开") },
			});
			if (!node.children.length) fold.addClass("is-empty");
			fold.addEventListener("click", (event) => {
				event.stopPropagation();
				if (!node.children.length) return;
				if (this.collapsed.has(node.id)) this.collapsed.delete(node.id);
				else this.collapsed.add(node.id);
				this.selected = selectionAfterCollapse(this.tree, this.selected, this.collapsed);
				this.applyCollapseVisibility();
				this.select(this.selected, true);
			});

			let shapeSelect: HTMLSelectElement | null = null;
			const multiline = markdownLabelContent(node) !== null;
			const input: HTMLInputElement | HTMLTextAreaElement = multiline
				? row.createEl("textarea", { cls: "pg-mm-input pg-mm-label-area" })
				: row.createEl("input", { cls: "pg-mm-input" });
			if (multiline) {
				row.addClass("is-multiline");
				(input as HTMLTextAreaElement).rows = 2;
			}
			input.value = nodeLabelText(node);
			input.addEventListener("focus", () => this.select(node.id, false));
			input.addEventListener("input", () => {
				const current = findNode(this.tree, node.id);
				if (!current) return;
				if (input.value === nodeLabelText(current)) return;
				const snapshot = JSON.stringify(this.tree);
				if (!setNodeLabelText(current, input.value)) {
					new Notice(t("标签内容里不能出现会提前结束多行标签的 `\"` 序列。"));
					input.value = nodeLabelText(current);
					return;
				}
				if (this.editSnapshot === null) this.editSnapshot = snapshot;
				this.markDirty();
				this.schedulePreview();
				if (shapeSelect) this.refreshShapeSelect(shapeSelect, current);
			});
			input.addEventListener("blur", () => this.commitTextEdit());
			input.addEventListener("keydown", (event) => this.onKey(event as KeyboardEvent, node.id, multiline));
			input.addEventListener("paste", (event) => this.onPaste(event as ClipboardEvent, node.id));
			row.addEventListener("pointerdown", () => this.select(node.id, true));

			shapeSelect = row.createEl("select", {
				cls: "pg-mm-shape",
				attr: { "aria-label": t("节点形状") },
			});
			this.setupShapeSelect(shapeSelect, node);

			const childHidden = hidden || this.collapsed.has(node.id);
			for (const child of node.children) walk(child, depth + 1, childHidden);
		};
		walk(this.tree.root, 0);
		if (this.selected) {
			const active = this.treeEl.querySelector<HTMLElement>(`.pg-mm-row[data-id="${this.selected}"]`);
			active?.addClass("is-selected");
		}
		this.updateMoveButtons();
	}

	private setupShapeSelect(select: HTMLSelectElement, node: MindNode): void {
		select.empty();
		for (const def of MIND_SHAPES) {
			const option = select.createEl("option", { text: shapeLabel(def.shape) });
			option.value = def.shape;
		}
		const currentShape = nodeShape(node);
		if (currentShape === "custom") {
			const option = select.createEl("option", { text: t("自定义（保持）") });
			option.value = "custom";
		}
		select.value = currentShape;
		this.refreshShapeSelect(select, node);
		select.addEventListener("change", () => {
			const next = select.value as MindShapeKey;
			if (next === "custom") {
				this.refreshShapeSelect(select, node);
				return;
			}
			this.commitTextEdit();
			const current = findNode(this.tree, node.id);
			if (!current) return;
			const check = canSetNodeShape(current, next);
			if (!check.ok) {
				new Notice(check.reason ?? t("这个标签不能套形状。"));
				this.refreshShapeSelect(select, current);
				return;
			}
			if (!setNodeShape(current, next)) {
				new Notice(t("这个标签不能套形状。"));
				this.refreshShapeSelect(select, current);
				return;
			}
			this.markDirty();
			this.pushHistory();
			this.schedulePreview();
			this.select(current.id, true);
			this.refreshShapeSelect(select, current);
		});
	}

	private refreshShapeSelect(select: HTMLSelectElement, node: MindNode): void {
		const currentShape = nodeShape(node);
		if (currentShape === "custom" && !select.querySelector('option[value="custom"]')) {
			const option = select.createEl("option", { text: t("自定义（保持）") });
			option.value = "custom";
		}
		select.value = currentShape;
		const multiline = markdownLabelContent(node) !== null;
		select.disabled = multiline;
		if (multiline) {
			select.title = t("多行 Markdown 标签固定为矩形。");
			return;
		}
		const text = nodeLabelText(node);
		if (/[)\]}"`]/.test(text)) {
			select.title = t("标签里含有 ) ] } 或引号，套形状后会提前结束；请先改标签。");
			return;
		}
		const noneOption = select.querySelector<HTMLOptionElement>('option[value="none"]');
		if (noneOption) noneOption.disabled = !!node.prefix;
		if (node.prefix) {
			select.title = node === this.tree.root
				? t("带 id 前缀的节点不能选“默认”（会丢失 id）；根节点在窄布局下只有矩形/圆角会保持。")
				: t("带 id 前缀的节点不能选“默认”（会丢失 id）；需要无形状请直接改源码。");
			return;
		}
		if (node === this.tree.root) {
			select.title = t("根节点在纵向或窄布局下只有矩形和圆角会保持，其它形状会被 Pele 强制成胶囊。");
			return;
		}
		select.title = t("行尾下拉改节点形状：只改源码开闭符号，不改标签和层级。");
	}

	private clearDropMarks(): void {
		this.treeEl.querySelectorAll(".is-drop-target, .is-drop-before, .is-drop-after, .is-drop-forbidden").forEach((el) => {
			el.removeClass("is-drop-target");
			el.removeClass("is-drop-before");
			el.removeClass("is-drop-after");
			el.removeClass("is-drop-forbidden");
			el.classList.remove("pg-mm-drop-line");
		});
	}

	/**
	 * 把落点标记放到“最终会插入的位置”。
	 * after 的语义是目标整棵子树之后；只画在目标行的下沿会让用户以为
	 * 会落在目标和第一个子节点之间，所以标记要移到子树最后一个可见行，
	 * 同时把线缩进到目标文字所在的层级。
	 */
	private markDropZone(row: HTMLElement, targetId: string, allowed: boolean, zone: DropZone): void {
		this.clearDropMarks();
		const markerId = allowed && zone === "after" ? lastVisibleInSubtree(this.tree, targetId, this.collapsed) : targetId;
		const marker = this.treeEl.querySelector<HTMLElement>(`.pg-mm-row[data-id="${markerId}"]`) ?? row;
		marker.toggleClass("is-drop-target", allowed && zone === "inside");
		marker.toggleClass("is-drop-before", allowed && zone === "before");
		marker.toggleClass("is-drop-after", allowed && zone === "after");
		marker.toggleClass("is-drop-forbidden", !allowed);
		if (allowed) {
			const input = row.querySelector<HTMLElement>(".pg-mm-input");
			if (input) {
				const left = input.getBoundingClientRect().left - marker.getBoundingClientRect().left;
				marker.style.setProperty("--pg-drop-left", `${Math.max(6, left)}px`);
				marker.addClass("pg-mm-drop-line");
			}
		}
	}

	/** 只改隐藏状态，不重建 DOM —— 拖拽过程中重建会把拖拽源节点删掉，导致 HTML5 拖拽中断。 */
	private applyCollapseVisibility(): void {
		const rows = Array.from(this.treeEl.querySelectorAll<HTMLElement>(".pg-mm-row"));
		const stack: Array<{ depth: number; collapsed: boolean }> = [];
		for (const row of rows) {
			const depth = Number(row.dataset.depth ?? "0");
			while (stack.length && stack[stack.length - 1].depth >= depth) stack.pop();
			row.toggleClass("is-hidden", stack.some((entry) => entry.collapsed));
			const id = row.dataset.id ?? "";
			const node = id ? findNode(this.tree, id) : null;
			const fold = row.querySelector<HTMLElement>(".pg-mm-fold");
			if (fold && node && node.children.length) fold.setText(this.collapsed.has(id) ? "▸" : "▾");
			stack.push({ depth, collapsed: this.collapsed.has(id) });
		}
	}

	private onPaste(event: ClipboardEvent, id: string): void {
		// 多行标签编辑框里的粘贴是标签内容，不按大纲建树。
		if (event.target instanceof HTMLTextAreaElement) return;
		const text = event.clipboardData?.getData("text/plain") ?? "";
		if (text.split(/\r?\n/).filter((line) => line.trim()).length < 2) return;
		event.preventDefault();
		this.commitTextEdit();
		const result = pasteOutline(this.tree, id, text);
		if (!result) {
			new Notice(t("粘贴内容里没有可用的节点。"));
			return;
		}
		this.collapsed.delete(id);
		this.afterEdit(result.first.id);
	}

	private onKey(event: KeyboardEvent, id: string, multiline = false): void {
		// 中文输入法组词期间不触发结构快捷键
		if (event.isComposing || event.keyCode === 229) return;
		if (multiline) {
			// 多行标签：Enter 只换行；Ctrl/Cmd+Enter 或失焦提交；Tab 交给浏览器移动焦点。
			const action = multilineLabelAction(event.key, event, false);
			if (action === "commit") {
				event.preventDefault();
				this.commitTextEdit();
				(event.currentTarget as HTMLTextAreaElement | null)?.blur();
			} else if (action === "move") {
				const direction = siblingMoveDirection(event.key, event);
				if (direction !== null) {
					event.preventDefault();
					this.moveSelected(direction, id);
				}
			}
			if (action === "none" && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
				const input = event.currentTarget as HTMLTextAreaElement;
				const direction = verticalNavigationDirection(event.key, input.value, input.selectionStart, input.selectionEnd);
				if (direction !== null) {
					event.preventDefault();
					this.commitTextEdit();
					this.navigateVisibleNode(id, direction);
				}
			}
			return;
		}
		if (event.key === "ArrowUp" || event.key === "ArrowDown") {
			event.preventDefault();
			this.commitTextEdit();
			this.navigateVisibleNode(id, event.key === "ArrowUp" ? -1 : 1);
			return;
		}
		if (event.key === "Enter") {
			event.preventDefault();
			this.commitTextEdit();
			this.addSiblingToSelection(id);
		} else if (event.key === "Tab") {
			event.preventDefault();
			this.commitTextEdit();
			if (event.shiftKey) this.outdent(id);
			else this.addChildToSelection(id);
		} else if (event.key === "Backspace") {
			// 保留文字编辑语义：只有输入框已空时才删除分支
			const node = findNode(this.tree, id);
			const input = event.target as HTMLInputElement;
			if (node && input.value === "" && node.children.length === 0) {
				event.preventDefault();
				this.commitTextEdit();
				this.remove(id);
			}
		} else {
			const direction = siblingMoveDirection(event.key, event);
			if (direction !== null) {
				event.preventDefault();
				this.moveSelected(direction, id);
			}
		}
	}

	private navigateVisibleNode(id: string, direction: -1 | 1): void {
		const rows = Array.from(this.treeEl.querySelectorAll<HTMLElement>(".pg-mm-row"));
		const index = rows.findIndex((row) => row.dataset.id === id);
		const next = rows[index + direction];
		if (!next?.dataset.id) return;
		this.select(next.dataset.id, true);
		this.focusRow(next.dataset.id);
	}

	private registerKeys(runtime: EditorRuntime): void {
		const register: typeof this.scope.register = (modifiers, key, callback) => {
			const binding = this.scope.register(modifiers, key, callback);
			runtime.onDispose(() => {
				if (typeof (this.scope as unknown as { unregister?: (value: unknown) => void }).unregister === "function") {
					(this.scope as unknown as { unregister(value: unknown): void }).unregister(binding);
				}
			});
			return binding;
		};
		const history = (eventKey: string, event: KeyboardEvent): boolean => {
			const action = historyShortcut(
				eventKey,
				event,
				this.editSnapshot !== null && this.editSnapshot !== JSON.stringify(this.tree),
			);
			if (action === "native") return true;
			if (action === "undo") { this.commitTextEdit(); this.undo(); return false; }
			if (action === "redo") { this.commitTextEdit(); this.redo(); return false; }
			return true;
		};
		register(["Mod"], "z", (_event) => history("z", _event as unknown as KeyboardEvent));
		register(["Mod", "Shift"], "z", (_event) => history("z", _event as unknown as KeyboardEvent));
		register(["Mod"], "y", (_event) => history("y", _event as unknown as KeyboardEvent));
	}

	private select(id: string, rerender: boolean): void {
		this.selected = id;
		for (const row of Array.from(this.treeEl.querySelectorAll<HTMLElement>(".pg-mm-row"))) {
			row.toggleClass("is-selected", row.dataset.id === id);
		}
		if (rerender) this.syncPreviewSelection();
		this.updateMoveButtons();
	}

	/* ------------------------------- 操作 ------------------------------- */

	private addChildToSelection(id = this.selected): void {
		this.commitTextEdit();
		const parent = findNode(this.tree, id);
		const node = addChild(this.tree, id);
		if (!parent || !node) return;
		this.collapsed.delete(parent.id);
		this.afterEdit(node.id);
	}

	private addSiblingToSelection(id = this.selected): void {
		this.commitTextEdit();
		const node = addSibling(this.tree, id);
		if (!node) return;
		this.afterEdit(node.id);
	}

	private duplicateSelected(): void {
		this.commitTextEdit();
		const copy = duplicateBranch(this.tree, this.selected, t("副本"));
		if (!copy) return;
		this.afterEdit(copy.id);
	}

	private indent(id = this.selected): void {
		this.commitTextEdit();
		if (indentNode(this.tree, id)) this.afterEdit(id);
	}

	private outdent(id = this.selected): void {
		this.commitTextEdit();
		if (outdentNode(this.tree, id)) this.afterEdit(id);
	}

	private remove(id = this.selected): void {
		this.commitTextEdit();
		if (!removeNode(this.tree, id)) {
			new Notice(t("根节点不能删除。"));
			return;
		}
		this.selected = this.tree.root.id;
		this.afterEdit(this.selected);
	}

	private makeRoot(): void {
		this.commitTextEdit();
		const id = this.selected;
		if (!canPromoteToRoot(this.tree, id)) return;
		if (!promoteToRoot(this.tree, id)) {
			new Notice(t("这个节点不能设为根。"));
			return;
		}
		this.collapsed.clear();
		this.afterEdit(id);
	}

	private switchNotation(mode: "root" | "id"): void {
		this.commitTextEdit();
		if (mindmapNotation(this.tree) === mode) return;
		const result = mode === "root" ? toRootNotation(this.tree) : toIdNotation(this.tree);
		if (!result.ok) {
			new Notice(result.reason);
			return;
		}
		if (!result.changed) return;
		this.afterEdit(this.selected);
	}

	private moveSelected(direction: -1 | 1, id = this.selected): void {
		this.commitTextEdit();
		if (!moveSibling(this.tree, id, direction)) return;
		this.afterEdit(id);
	}

	private collapseAll(): void {
		this.collapsed.clear();
		for (const id of branchIds(this.tree)) this.collapsed.add(id);
		this.selected = selectionAfterCollapse(this.tree, this.selected, this.collapsed);
		this.applyCollapseVisibility();
		this.select(this.selected, true);
	}

	private expandAll(): void {
		if (!this.collapsed.size) return;
		this.collapsed.clear();
		this.applyCollapseVisibility();
		this.select(this.selected, true);
	}

	private updateMoveButtons(): void {
		if (this.undoBtn) this.undoBtn.disabled = this.index <= 0;
		if (this.redoBtn) this.redoBtn.disabled = this.index >= this.history.length - 1;
		if (this.copyBtn) this.copyBtn.disabled = !canDuplicateBranch(this.tree, this.selected);
		if (this.moveUpBtn) this.moveUpBtn.disabled = !canMoveSibling(this.tree, this.selected, -1);
		if (this.moveDownBtn) this.moveDownBtn.disabled = !canMoveSibling(this.tree, this.selected, 1);
		if (this.rootBtn) this.rootBtn.disabled = !canPromoteToRoot(this.tree, this.selected);
		const notation = mindmapNotation(this.tree);
		if (this.rootNotationBtn) {
			this.rootNotationBtn.disabled = notation === "root";
			this.rootNotationBtn.toggleClass("is-active", notation === "root");
			this.rootNotationBtn.setAttribute("aria-pressed", notation === "root" ? "true" : "false");
		}
		if (this.idNotationBtn) {
			this.idNotationBtn.disabled = notation === "id";
			this.idNotationBtn.toggleClass("is-active", notation === "id");
			this.idNotationBtn.setAttribute("aria-pressed", notation === "id" ? "true" : "false");
		}
	}

	private afterEdit(selectId: string | null): void {
		this.selected = selectId ?? this.selected;
		this.markDirty();
		this.renderTree();
		this.schedulePreview();
		this.pushHistory();
		this.focusRow(this.selected);
	}

	private commitTextEdit(): void {
		const snapshot = this.editSnapshot;
		this.editSnapshot = null;
		if (!snapshot) return;
		if (snapshot === JSON.stringify(this.tree)) return;
		this.pushHistory();
	}

	private focusRow(id: string): void {
		const runtime = this.runtime;
		if (!id || !runtime) return;
		const timer = runtime.win.setTimeout(() => {
			release();
			if (this.runtime !== runtime) return;
			const input = this.treeEl.querySelector<HTMLInputElement | HTMLTextAreaElement>(
				`.pg-mm-row[data-id="${id}"] .pg-mm-input`,
			);
			if (!input) return;
			input.focus();
			input.select();
		}, 0);
		const release = runtime.onDispose(() => runtime.win.clearTimeout(timer));
	}

	private revertAll(): void {
		this.tree = parseMindmap(this.original);
		this.selected = this.tree.root.id;
		this.collapsed.clear();
		this.history = [];
		this.index = -1;
		this.pushHistory();
		this.dirty = false;
		updateEditorTitle(this, this.chip, false);
		this.buildBody();
	}

	/* ------------------------------ 历史 ------------------------------- */

	private pushHistory(): void {
		const snapshot = JSON.stringify(this.tree);
		if (this.index >= 0 && this.history[this.index] === snapshot) return;
		this.history = this.history.slice(0, this.index + 1);
		this.history.push(snapshot);
		if (this.history.length > 60) this.history.shift();
		this.index = this.history.length - 1;
		if (this.undoBtn) this.undoBtn.disabled = this.index <= 0;
		if (this.redoBtn) this.redoBtn.disabled = this.index >= this.history.length - 1;
	}

	private undo(): void {
		if (this.index <= 0) return;
		this.index -= 1;
		this.tree = JSON.parse(this.history[this.index]) as MindDoc;
		this.afterHistory();
	}

	private redo(): void {
		if (this.index >= this.history.length - 1) return;
		this.index += 1;
		this.tree = JSON.parse(this.history[this.index]) as MindDoc;
		this.afterHistory();
	}

	private afterHistory(): void {
		this.selected = this.tree.root.id;
		this.markDirty();
		this.renderTree();
		this.schedulePreview();
		this.focusRow(this.selected);
	}

	/* ------------------------------ 预览/保存 ---------------------------- */

	private markDirty(): void {
		if (this.dirty) return;
		this.dirty = true;
		updateEditorTitle(this, this.chip, true);
	}

	private schedulePreview(): void {
		this.runtime?.schedulePreview(200, () => this.renderPreviewNow());
	}

	private renderPreviewNow(): void {
		const source = serializeMindmap(this.tree);
		this.previewEl.empty();
		try {
			mountSvg(this.previewEl, this.opts.pele.render(source, { idPrefix: "pg-mm" }).svg);
			this.status.set("ok", t("结构有效 · {0} 个节点", countNodes(this.tree)));
			this.setSaveEnabled(true);
			this.syncPreviewSelection();
		} catch (error) {
			const message = friendlyRendererError(error);
			this.previewEl.createEl("p", { cls: "pg-preview-error", text: message.split(NEWLINE)[0] });
			this.status.set("error", message.split(NEWLINE)[0]);
			this.setSaveEnabled(false);
		}
	}

	private syncPreviewSelection(): void {
		const svg = this.previewEl.querySelector("svg");
		if (!svg) return;
		svg.querySelectorAll(".is-mm-selected").forEach((el) => el.removeClass("is-mm-selected"));
		if (!this.selected) return;
		const node = findNode(this.tree, this.selected);
		if (!node) return;
		// 复制分支会保留 Mermaid prefix，原节点和副本可能同标签、同 data-id。
		// 用 data-id + 同名序号定位；根节点单独用 .pele-root，不按标签猜。
		const target = previewTarget(this.tree, node.id);
		if (!target) return;
		const groups = Array.from(svg.querySelectorAll("g.pele-node"));
		const hit = target.isRoot
			? groups.find((el) => el.hasClass("pele-root"))
			: groups.filter((el) => el.getAttribute("data-id") === target.key)[target.occurrence];
		hit?.addClass("is-mm-selected");
	}

	private setSaveEnabled(enabled: boolean): void {
		if (!this.saveBtn) return;
		this.saveBtn.disabled = !enabled;
		this.saveBtn.toggleClass("is-disabled", !enabled);
	}

	private async save(): Promise<boolean> {
		if (!this.dirty) return true;
		const source = serializeMindmap(this.tree);
		try {
			this.opts.pele.render(source, { idPrefix: "pg-mm" });
		} catch (error) {
			const message = friendlyRendererError(error);
			new Notice(t("这一版还渲染不了，先没写回：{0}", message.split(NEWLINE)[0]));
			return false;
		}
		const outcome = await withSaving(this.saveBtn, () => this.opts.onSave(source));
		if (!outcome.ok) {
			new Notice(saveFailureMessage(outcome) ?? t("写回失败，这次修改没有写入。"));
			return false;
		}
		this.dirty = false;
		updateEditorTitle(this, this.chip, false);
		showToast(t("已保存到笔记"));
		return true;
	}
}

export { isMindmapSource };
