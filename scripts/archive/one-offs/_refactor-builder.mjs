import { readFileSync, writeFileSync } from "node:fs";

const p = "src/builderModal.ts";
let s = readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const NL = String.fromCharCode(10);

s = s.replace(
	'import { App, Modal, Notice, setIcon, TextComponent } from "obsidian";',
	'import { App, Modal, Notice, setIcon, TextComponent } from "obsidian";' + NL +
	'import { createFooter, createPreviewPanel, createStatusBar, setEditorTitle, type StatusBar } from "./editor/shell";'
);

s = s.replace('\tprivate statusEl!: HTMLElement;', '\tprivate status!: StatusBar;');
s = s.replace('\tprivate errorEl!: HTMLElement;\n', '');

s = s.replace('\t\tthis.titleEl.setText(this.spec.title);', '\t\tsetEditorTitle(this, this.spec.title);');

s = s.replace(
	'\t\tconst header = this.contentEl.createDiv({ cls: "pg-builder-head" });' + NL +
	'\t\theader.createEl("h3", { text: this.spec.title });' + NL +
	'\t\tif (this.spec.description) header.createEl("p", { cls: "pg-hint", text: this.spec.description });',
	'\t\tif (this.spec.description) this.contentEl.createEl("p", { cls: "pg-hint pg-lead", text: this.spec.description });' + NL +
	'\t\tthis.status = createStatusBar(this.contentEl);'
);

s = s.replace(
	'\t\tconst aside = body.createDiv({ cls: "pg-builder-preview" });' + NL +
	'\t\tthis.statusEl = aside.createDiv({ cls: "pg-builder-status", text: "预览" });' + NL +
	'\t\tthis.previewEl = aside.createDiv({ cls: "pg-builder-canvas" });' + NL +
	'\t\tthis.errorEl = aside.createDiv({ cls: "pg-builder-error" });' + NL +
	'\t\tthis.errorEl.hide();',
	'\t\tconst aside = body.createDiv({ cls: "pg-builder-preview" });' + NL +
	'\t\tthis.previewEl = createPreviewPanel(aside).body;'
);

s = s.replace(
	'\t\tconst actions = this.contentEl.createDiv({ cls: "pg-builder-actions" });' + NL +
	'\t\tconst cancel = actions.createEl("button", { text: t("还原") });' + NL +
	'\t\tcancel.addEventListener("click", () => this.close());' + NL +
	'\t\tconst save = actions.createEl("button", { cls: "mod-cta", text: "保存" });' + NL +
	'\t\tsave.addEventListener("click", () => this.save());',
	'\t\tcreateFooter(this.contentEl, [' + NL +
	'\t\t\t{ label: t("还原"), onClick: () => this.revertAll() },' + NL +
	'\t\t\t{ label: t("关闭"), onClick: () => this.close() },' + NL +
	'\t\t\t{ label: t("保存"), primary: true, onClick: () => void this.save() },' + NL +
	'\t\t]);'
);

const oldRender = [
	'\tprivate renderPreviewNow(): void {',
	'\t\tconst source = this.spec.generate(this.values);',
	'\t\ttry {',
	'\t\t\tconst result = this.opts.pele.render(source, { idPrefix: "pg-builder" });',
	'\t\t\tthis.previewEl.innerHTML = result.svg;',
	'\t\t\tthis.errorEl.hide();',
	'\t\t\tthis.statusEl.setText("预览");',
	'\t\t\tthis.statusEl.removeClass("is-error");',
	'\t\t} catch (error) {',
	'\t\t\tconst message = error instanceof Error ? error.message : String(error);',
	'\t\t\tthis.errorEl.setText(message.split(NEWLINE)[0]);',
	'\t\t\tthis.errorEl.show();',
	'\t\t\tthis.statusEl.setText("这一版还渲染不了");',
	'\t\t\tthis.statusEl.addClass("is-error");',
	'\t\t}',
	'\t}',
].join(NL);
const newRender = [
	'\tprivate renderPreviewNow(): void {',
	'\t\tconst source = this.spec.generate(this.values);',
	'\t\tthis.previewEl.empty();',
	'\t\ttry {',
	'\t\t\tconst result = this.opts.pele.render(source, { idPrefix: "pg-builder" });',
	'\t\t\tthis.previewEl.innerHTML = result.svg;',
	'\t\t\tthis.status.set("ok", `语法有效 · ${source.split(String.fromCharCode(10)).length} 行`);',
	'\t\t} catch (error) {',
	'\t\t\tconst message = error instanceof Error ? error.message : String(error);',
	'\t\t\tconst first = message.split(NEWLINE)[0];',
	'\t\t\tthis.previewEl.createEl("p", { cls: "pg-preview-error", text: first });',
	'\t\t\tthis.status.set("error", first);',
	'\t\t}',
	'\t}',
].join(NL);
if (!s.includes(oldRender)) throw new Error("renderPreviewNow block not found");
s = s.replace(oldRender, newRender);

s = s.replace(
	'\tprivate async save(): Promise<void> {',
	'\tprivate revertAll(): void {' + NL +
	'\t\tthis.values = { ...defaultsFor(this.spec), ...(this.spec.parse?.(this.opts.source) ?? {}) };' + NL +
	'\t\tthis.contentEl.empty();' + NL +
	'\t\tthis.onOpen();' + NL +
	'\t}' + NL + NL +
	'\tprivate async save(): Promise<void> {'
);

writeFileSync(p, s, "utf8");
console.log("ok");
