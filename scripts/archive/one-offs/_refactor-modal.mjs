import { readFileSync, writeFileSync } from "node:fs";
const p = "src/editor/modal.ts";
let s = readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const NL = String.fromCharCode(10);

s = s.replace(
	'import { edit, type EditorContext } from "./context";',
	'import { edit, type EditorContext } from "./context";' + NL + 'import { createFooter, setEditorTitle } from "./shell";'
);
s = s.replace('\t\tthis.titleEl.setText(t("Pele 结构编辑器"));', '\t\tsetEditorTitle(this, t("流程图"));');

const start = s.indexOf('\t\tbar.createSpan({ cls: "pg-sep" });' + NL + '\t\tconst revert = bar.createEl("button"');
const endMarker = '\t\tthis.saveBtn.addEventListener("click", () => void this.save());';
const end = s.indexOf(endMarker);
if (start < 0 || end < 0) throw new Error("toolbar footer block not found");
s = s.slice(0, start) + s.slice(end + endMarker.length + 1);

s = s.replace(
	'\t\tthis.applyLayout();' + NL + '\t\twindow.addEventListener("resize", this.onWindowResize);',
	'\t\tthis.applyLayout();' + NL +
	'\t\tconst foot = createFooter(this.contentEl, [' + NL +
	'\t\t\t{ label: t("还原"), onClick: () => this.revertToOriginal() },' + NL +
	'\t\t\t{ label: t("保存"), primary: true, onClick: () => void this.save() },' + NL +
	'\t\t]);' + NL +
	'\t\tconst footButtons = foot.querySelectorAll("button");' + NL +
	'\t\tthis.saveBtn = footButtons[1] as HTMLButtonElement;' + NL +
	'\t\twindow.addEventListener("resize", this.onWindowResize);'
);

s = s.replace(
	'\tprivate buildZoomBar(parent: HTMLElement): void {',
	'\tprivate revertToOriginal(): void {' + NL +
	'\t\tif (!this.store.dirty) return;' + NL +
	'\t\tthis.store.loadSource(this.store.original);' + NL +
	'\t\tnew Notice(t("已还原到打开时的内容"));' + NL +
	'\t}' + NL + NL +
	'\tprivate buildZoomBar(parent: HTMLElement): void {'
);
writeFileSync(p, s, "utf8");
console.log("ok");
