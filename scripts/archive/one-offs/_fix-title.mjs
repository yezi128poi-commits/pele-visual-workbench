import { readFileSync, writeFileSync } from "node:fs";
const p = "src/editor/modal.ts";
let s = readFileSync(p, "utf8");
s = s.replace('import { createFooter, setEditorTitle } from "./shell";', 'import { createFooter, setEditorTitle, updateEditorTitle } from "./shell";');
s = s.replace(
	'this.titleEl.setText(this.store.dirty ? `${t("Pele 结构编辑器")} ●` : t("Pele 结构编辑器"));',
	'updateEditorTitle(this, t("流程图"), this.store.dirty);'
);
writeFileSync(p, s, "utf8");
console.log("ok");
