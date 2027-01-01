import type { App } from "obsidian";
import type { ExportBackground, ExportContext } from "../exportTypes";
import { t } from "../i18n";
import type { Pele } from "../pele";
import { applyModalSize, bindModalResizer, type ModalSizePolicy, type ModalSizing } from "./modalResize";
import { EditorRuntime } from "./runtime";
import type { FooterAction } from "./shell";

export interface EditorModalOptions extends ModalSizing {
	app: App;
	pele: Pele;
	exportFolder?: string;
	exportName?: string;
	exportScale?: 1 | 2 | 3 | 4;
	exportBackground?: ExportBackground;
	onOpenSource?(draft: string): void;
}

interface EditorModalHostOptions {
	modalEl: HTMLElement;
	closeNative(): void;
	isDirty(): boolean;
	save(): Promise<boolean>;
	skin: { decorateOnOpen: boolean; clearOnClose: boolean };
	size: ModalSizePolicy;
	getExport(): Pick<ExportContext, "source" | "svgEl">;
}

interface TitleSlotOptions {
	value: string;
	placeholder?: string;
	onInput?(value: string): void;
	onChange(value: string): boolean | void;
}

/** Shared resources for one opening. Each editor owns its draft, layout and Escape layers. */
export class EditorModalHost {
	readonly runtime: EditorRuntime;

	constructor(private readonly options: EditorModalOptions, private readonly host: EditorModalHostOptions) {
		const { modalEl } = host;
		this.runtime = new EditorRuntime({ ...host, app: options.app });
		applyModalSize(modalEl, this.runtime.win, options.sizeRatio, host.size);
		const label = t("拖动调整大小");
		const grip = modalEl.createDiv({ cls: "pg-resizer", attr: { "aria-label": label, title: label } });
		bindModalResizer(modalEl, grip, this.runtime, options.onResize);
	}

	createTitleSlot(parent: HTMLElement, options: TitleSlotOptions): HTMLInputElement {
		const label = parent.createEl("label", { cls: "pg-title-slot" });
		label.createSpan({ cls: "pg-label", text: t("图表标题") });
		const input = label.createEl("input", { cls: "pg-input", type: "text" });
		input.value = input.defaultValue = options.value;
		input.placeholder = options.placeholder ?? "";
		if (options.onInput) {
			input.addEventListener("input", () => options.onInput?.(input.value));
			input.addEventListener("change", () => options.onChange(input.value));
		} else {
			input.addEventListener("keydown", (event) => {
				if (event.isComposing) return;
				if (event.key === "Escape") {
					input.value = input.defaultValue;
					event.stopPropagation();
				} else if (event.key !== "Enter") return;
				event.preventDefault();
				input.blur();
			});
			input.addEventListener("blur", () => {
				if (input.dataset.pgCancelEdit === "true") {
					delete input.dataset.pgCancelEdit;
					input.value = input.defaultValue;
					return;
				}
				if (input.value === input.defaultValue) return;
				if (options.onChange(input.value) === false) input.value = input.defaultValue;
				else input.defaultValue = input.value;
			});
		}
		return input;
	}

	openExportMenu(event: MouseEvent): void {
		this.runtime.openExportMenu(event, () => ({
			...this.host.getExport(),
			pele: this.options.pele,
			name: this.options.exportName ?? "diagram",
			folder: this.options.exportFolder || t("Pele 导出"),
		}), { scale: this.options.exportScale ?? 3, background: this.options.exportBackground ?? "skin" });
	}

	sourceActions(): FooterAction[] {
		const openSource = this.options.onOpenSource;
		if (!openSource) return [];
		return [{
			label: t("源码"),
			title: t("编辑 Mermaid 源码"),
			cls: "pg-source-action",
			onClick: () => {
				this.openSource(() => this.host.getExport().source);
			},
		}];
	}

	openSource(draft: string | (() => string)): void {
		if (!this.options.onOpenSource) return;
		this.flushFocusedField();
		const source = typeof draft === "function" ? draft() : draft;
		this.runtime.closeAfterSave();
		this.options.onOpenSource(source);
	}

	private flushFocusedField(): void {
		const active = this.host.modalEl.ownerDocument.activeElement as HTMLElement | null;
		if (active && this.host.modalEl.contains(active) && active.closest("input, textarea, select, .cm-editor, [contenteditable=true]")) active.blur();
	}

	dispose(): void {
		this.runtime.dispose();
	}

	exportAction(): FooterAction {
		return { label: t("导出"), cls: "pg-export", onClick: (event) => this.openExportMenu(event) };
	}

	saveAction(cls?: string): FooterAction {
		return {
			label: t("保存"), primary: true, cls,
			onClick: () => { void this.host.save().then((ok) => { if (ok) this.runtime.closeAfterSave(); }); },
		};
	}
}
