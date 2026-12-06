import { readFileSync, writeFileSync } from "node:fs";
const p = "src/dataEditors.ts";
let s = readFileSync(p, "utf8");
const NL = String.fromCharCode(10);
s = s.replace(
	'import { createFooter, createPreviewPanel, createStatusBar, setEditorTitle, type StatusBar } from "./editor/shell";',
	'import { createFooter, createPreviewPanel, createStatusBar, setEditorTitle, type FooterAction, type StatusBar } from "./editor/shell";'
);
const start = s.indexOf('\t\tconst actions = [{ label: t("还原"), onClick: () => this.revertAll() }];');
const endMarker = '\t\tcreateFooter(body, actions as never);';
const end = s.indexOf(endMarker);
if (start < 0 || end < 0) throw new Error("actions block missing");
const block = [
	'\t\tconst actions: FooterAction[] = [{ label: t("还原"), onClick: () => this.revertAll() }];',
	'\t\tif (this.opts.realtime) {',
	'\t\t\tactions.push({ label: t("关闭"), primary: true, onClick: () => this.close() });',
	'\t\t} else {',
	'\t\t\tactions.push({ label: t("放弃"), onClick: () => this.close() });',
	'\t\t\tactions.push({ label: t("保存"), primary: true, onClick: () => void this.commit() });',
	'\t\t}',
	'\t\tcreateFooter(body, actions);',
].join(NL);
s = s.slice(0, start) + block + s.slice(end + endMarker.length);
writeFileSync(p, s, "utf8");
console.log("ok");
