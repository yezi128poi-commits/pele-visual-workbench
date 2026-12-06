import { readFileSync, writeFileSync } from "node:fs";
const p = "src/editor/modal.ts";
let s = readFileSync(p, "utf8");
const NL = String.fromCharCode(10);

s = s.replace(
	'import { createFooter, setEditorTitle, updateEditorTitle } from "./shell";',
	'import { createFooter, createStatusBar, setEditorTitle, updateEditorTitle, type StatusBar } from "./shell";'
);
s = s.replace('\tprivate saveBtn!: HTMLButtonElement;', '\tprivate saveBtn!: HTMLButtonElement;' + NL + '\tprivate status!: StatusBar;');
s = s.replace(
	'\t\tthis.installResizer();' + NL + '\t\tthis.buildToolbar();',
	'\t\tthis.installResizer();' + NL + '\t\tthis.buildToolbar();' + NL + '\t\tthis.status = createStatusBar(this.contentEl);'
);
s = s.replace(
	'\t\tupdateEditorTitle(this, t("流程图"), this.store.dirty);',
	'\t\tupdateEditorTitle(this, t("流程图"), this.store.dirty);' + NL +
	'\t\tif (this.drawer.error) {' + NL +
	'\t\t\tthis.status.set("error", this.drawer.error.message.split(String.fromCharCode(10))[0]);' + NL +
	'\t\t} else {' + NL +
	'\t\t\tthis.status.set("ok", `${t("结构有效")} · ${this.store.doc.nodes.length} ${t("节点")} · ${this.store.doc.edges.length} ${t("连线")}`);' + NL +
	'\t\t}'
);
writeFileSync(p, s, "utf8");
console.log("ok");
