import { readFileSync, writeFileSync } from "node:fs";
const NL = String.fromCharCode(10);

let sh = readFileSync("src/editor/shell.ts", "utf8");
sh = sh.replace(
	"\tlabel: string;" + NL + "\tprimary?: boolean;" + NL + "\tonClick: () => void;",
	"\tlabel: string;" + NL + "\tprimary?: boolean;" + NL + "\tcls?: string;" + NL + "\tonClick: () => void;"
);
sh = sh.replace(
	"\t\tif (action.primary) btn.addClass(\"mod-cta\");",
	"\t\tif (action.primary) btn.addClass(\"mod-cta\");" + NL + "\t\tif (action.cls) btn.addClass(action.cls);"
);
writeFileSync("src/editor/shell.ts", sh, "utf8");

let m = readFileSync("src/editor/modal.ts", "utf8");
m = m.replace(
	'{ label: t("还原"), onClick: () => this.revertToOriginal() },',
	'{ label: t("还原"), cls: "pg-cancel", onClick: () => this.revertToOriginal() },'
);
m = m.replace(
	'{ label: t("保存"), primary: true, onClick: () => void this.save() },',
	'{ label: t("保存"), primary: true, cls: "pg-save", onClick: () => void this.save() },'
);
writeFileSync("src/editor/modal.ts", m, "utf8");

let c = readFileSync("styles.css", "utf8");
c = c.replace(
	".pg-modal.is-narrow .pg-toolbar .pg-cancel," + NL + ".pg-modal.is-narrow .pg-toolbar .pg-save { height: 28px; padding: 0 10px; }",
	".pg-modal.is-narrow .pg-footer button { height: 28px; padding: 0 12px; }"
);
writeFileSync("styles.css", c, "utf8");
console.log("ok");
