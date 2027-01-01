import { setIcon } from "obsidian";
import { t } from "../i18n";

export type OutlineAction = "child" | "sibling" | "up" | "down" | "indent" | "outdent" | "delete";

export interface OutlineAdapter<T extends { id: string; children: readonly T[] }> {
	roots(): readonly T[];
	label(node: T): string;
	selected(): string | null;
	select(id: string): void;
	rename(id: string, value: string): void;
	action(action: OutlineAction): void;
}

function commands(): Array<[OutlineAction, string, string, string]> {
	return [
		["child", "list-plus", t("添加子级"), ""],
		["sibling", "plus", t("添加同级"), "Enter"],
		["up", "arrow-up", t("上移"), "Alt+↑"],
		["down", "arrow-down", t("下移"), "Alt+↓"],
		["indent", "indent-increase", t("降级"), "Tab"],
		["outdent", "indent-decrease", t("提升"), "Shift+Tab"],
		["delete", "trash-2", t("删除分支"), "Delete"],
	];
}

export class TreeOutline<T extends { id: string; children: readonly T[] }> {
	private readonly list: HTMLElement;
	private readonly collapsed = new Set<string>();
	private readonly rows = new Map<string, HTMLElement>();

	constructor(parent: HTMLElement, private readonly adapter: OutlineAdapter<T>) {
		const toolbar = parent.createDiv({ cls: "pg-tree-actions" });
		for (const [action, icon, label, shortcut] of commands()) {
			const button = toolbar.createEl("button", {
				cls: "clickable-icon", attr: { type: "button", title: [label, shortcut].join(" ").trim(), "aria-label": label },
			});
			setIcon(button, icon);
			button.dataset.action = action;
			button.addEventListener("click", () => this.act(action));
		}
		this.list = parent.createDiv({ cls: "pg-tree-list", attr: { role: "tree", tabindex: "0" } });
		this.list.addEventListener("keydown", event => this.onKey(event));
		this.render();
	}

	private act(action: OutlineAction): void {
		this.list.focus({ preventScroll: true });
		this.adapter.action(action);
	}

	private onKey(event: KeyboardEvent): void {
		if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey ||
			(event.target as Element).closest("input, textarea, select, .cm-editor, [contenteditable=true]")) return;
		const id = this.adapter.selected();
		let action: OutlineAction | undefined;
		if (event.altKey) {
			if (event.key === "ArrowUp") action = "up";
			if (event.key === "ArrowDown") action = "down";
			if (!action) return;
		} else if (event.key === "Tab") action = event.shiftKey ? "outdent" : "indent";
		else if (event.key === "Enter") action = "sibling";
		else if (event.key === "Delete") action = "delete";
		else if (event.key === "F2" && id) this.startRename(id);
		else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
			const ids = Array.from(this.rows.keys());
			const next = ids[ids.indexOf(id ?? "") + (event.key === "ArrowUp" ? -1 : 1)];
			if (next) this.adapter.select(next);
		} else return;
		event.preventDefault();
		event.stopPropagation();
		if (action) this.act(action);
	}

	render(): void {
		this.rows.clear();
		this.list.empty();
		const append = (nodes: readonly T[], depth: number) => {
			for (const node of nodes) {
				const row = this.list.createDiv({ cls: "pg-tree-row", attr: { role: "treeitem", "aria-level": String(depth + 1) } });
				row.dataset.id = node.id;
				row.style.paddingInlineStart = depth * 16 + "px";
				this.rows.set(node.id, row);
				const folded = this.collapsed.has(node.id);
				const toggle = row.createSpan({ cls: "pg-tree-toggle" });
				if (node.children.length) {
					row.setAttribute("aria-expanded", String(!folded));
					toggle.title = t("折叠或展开");
					setIcon(toggle, folded ? "chevron-right" : "chevron-down");
					toggle.addEventListener("click", event => {
						event.stopPropagation();
						if (folded) this.collapsed.delete(node.id);
						else this.collapsed.add(node.id);
						this.adapter.select(node.id);
						this.render();
						this.list.focus();
					});
				}
				row.createSpan({ cls: "pg-tree-name", text: this.adapter.label(node) });
				row.addEventListener("click", event => {
					if ((event.target as Element).closest("input")) return;
					this.adapter.select(node.id);
					this.list.focus({ preventScroll: true });
				});
				row.addEventListener("dblclick", () => this.startRename(node.id));
				if (!folded) append(node.children, depth + 1);
			}
		};
		append(this.adapter.roots(), 0);
		this.highlight();
	}

	highlight(): void {
		const id = this.adapter.selected();
		if (id && !this.rows.has(id)) {
			const reveal = (nodes: readonly T[]): boolean => nodes.some(node => {
				if (node.id === id) return true;
				if (!reveal(node.children)) return false;
				this.collapsed.delete(node.id);
				return true;
			});
			if (reveal(this.adapter.roots())) return this.render();
		}
		for (const [key, row] of this.rows) {
			row.classList.toggle("is-selected", key === id);
			row.setAttribute("aria-selected", String(key === id));
		}
		if (id) this.rows.get(id)?.scrollIntoView?.({ block: "nearest" });
	}

	startRename(id: string): void {
		const label = this.rows.get(id)?.querySelector<HTMLElement>(".pg-tree-name");
		if (!label || label.hidden) return;
		const initial = (label.textContent ?? "").replace(/\/$/, "");
		label.hidden = true;
		const input = label.parentElement!.createEl("input", { cls: "pg-input", type: "text" });
		input.value = initial;
		input.addEventListener("blur", () => {
			const value = input.value.trim();
			label.hidden = false;
			input.remove();
			if (value && value !== initial) this.adapter.rename(id, value);
		}, { once: true });
		input.addEventListener("keydown", event => {
			if (event.isComposing || !["Enter", "Escape"].includes(event.key)) return;
			event.preventDefault();
			event.stopPropagation();
			if (event.key === "Escape") input.value = initial;
			input.blur();
			this.list.focus();
		});
		input.focus();
		input.select();
	}
}
