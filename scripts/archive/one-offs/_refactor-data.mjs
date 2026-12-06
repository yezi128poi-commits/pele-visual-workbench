import { readFileSync, writeFileSync } from "node:fs";

const p = "src/dataEditors.ts";
let s = readFileSync(p, "utf8");
const NL = String.fromCharCode(10);
if (s.includes("\r\n")) throw new Error("CRLF unexpected");

const anchor = 'from "./dataModel";';
if (!s.includes(anchor)) throw new Error("dataModel import missing");
s = s.replace(anchor, anchor + NL + 'import { createFooter, createPreviewPanel, createStatusBar, setEditorTitle, type StatusBar } from "./editor/shell";');

s = s.replace(
	'\t\tthis.modalEl.addClass("pg-data-modal");',
	'\t\tthis.modalEl.addClass("pg-data-modal");' + NL +
	'\t\tsetEditorTitle(this, this.kind === "pie" ? t("饼图") : t("甘特图"));'
);

s = s.replace(
	'\t\tbody.createEl("h2", { cls: "pg-data-title", text: this.kind === "pie" ? "编辑饼图" : "编辑甘特图" });',
	'\t\tthis.status = createStatusBar(body);'
);

s = s.replace(
	'\t\tthis.previewEl = body.createDiv({ cls: "pg-data-preview" });' + NL + '\t\tthis.renderPreview();',
	'\t\tthis.previewEl = createPreviewPanel(body).body;' + NL + '\t\tthis.renderPreview();'
);

const footStart = s.indexOf('\t\tconst footer = body.createDiv({ cls: "pg-data-footer" });');
const footEndMarker = '\t\tsave.addEventListener("click", () => void this.commit());' + NL + '\t\t}';
const footEnd = s.indexOf(footEndMarker);
if (footStart < 0 || footEnd < 0) throw new Error("footer block not found");
const footBlock = [
	'\t\tconst actions = [{ label: t("还原"), onClick: () => this.revertAll() }];',
	'\t\tif (this.opts.realtime) {',
	'\t\t\tactions.push({ label: t("关闭"), primary: true, onClick: () => this.close() });',
	'\t\t} else {',
	'\t\t\tactions.push({ label: t("放弃"), onClick: () => this.close() } as never);',
	'\t\t\tactions.push({ label: t("保存"), primary: true, onClick: () => void this.commit() } as never);',
	'\t\t}',
	'\t\tcreateFooter(body, actions as never);',
].join(NL);
s = s.slice(0, footStart) + footBlock + s.slice(footEnd + footEndMarker.length);

s = s.replace(
	'\t/** 草稿模式：先试渲染，再等写回结果；写回失败保留窗口与修改。 */',
	'\tprivate revertAll(): void {' + NL +
	'\t\tthis.pie = parsePie(this.original);' + NL +
	'\t\tthis.gantt = parseGantt(this.original);' + NL +
	'\t\tthis.renderTable();' + NL +
	'\t\tthis.renderPreview();' + NL +
	'\t\tif (this.opts.realtime) this.flush(this.original);' + NL +
	'\t}' + NL + NL +
	'\t/** 草稿模式：先试渲染，再等写回结果；写回失败保留窗口与修改。 */'
);

s = s.replace('\tprivate previewEl!: HTMLElement;', '\tprivate previewEl!: HTMLElement;' + NL + '\tprivate status!: StatusBar;');

const oldPreview = [
	'\tprivate renderPreview(): void {',
	'\t\tconst source = this.currentSource();',
	'\t\tthis.previewEl.empty();',
	'\t\ttry {',
	'\t\t\tthis.previewEl.innerHTML = this.opts.pele.render(source, { idPrefix: "pg-data" }).svg;',
	'\t\t} catch (err) {',
	'\t\t\tthis.previewEl.createEl("p", { cls: "pg-data-error", text: friendly(err) });',
	'\t\t}',
	'\t}',
].join(NL);
const newPreview = [
	'\tprivate renderPreview(): void {',
	'\t\tconst source = this.currentSource();',
	'\t\tthis.previewEl.empty();',
	'\t\ttry {',
	'\t\t\tthis.previewEl.innerHTML = this.opts.pele.render(source, { idPrefix: "pg-data" }).svg;',
	'\t\t\tthis.status.set("ok", `语法有效 · ${source.split(String.fromCharCode(10)).length} 行`);',
	'\t\t} catch (err) {',
	'\t\t\tconst message = friendly(err);',
	'\t\t\tthis.previewEl.createEl("p", { cls: "pg-preview-error", text: message });',
	'\t\t\tthis.status.set("error", message);',
	'\t\t}',
	'\t}',
].join(NL);
if (!s.includes(oldPreview)) throw new Error("renderPreview block not found");
s = s.replace(oldPreview, newPreview);

writeFileSync(p, s, "utf8");
console.log("ok");
