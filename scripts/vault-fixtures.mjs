/**
 * 把仓库里的测试夹具同步到 Obsidian vault，方便手动验收。
 *
 *   node scripts/vault-fixtures.mjs --vault "D:\NoteALL\笔记"
 *   node scripts/vault-fixtures.mjs --vault "D:\NoteALL\笔记" --clean
 *
 * 目标目录固定为 <vault>/_pele-editor-test/ ，只包含 fixtures/vault 下的 .md。
 * 这些笔记随时可删；不要把真实笔记放进这个目录。
 */
import { copyFileSync, mkdirSync, readdirSync, rmSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = join(root, "tests/fixtures/vault");
const args = process.argv.slice(2);
const vaultArg = args.indexOf("--vault");
const clean = args.includes("--clean");

if (vaultArg === -1 || !args[vaultArg + 1]) {
	console.error('用法: node scripts/vault-fixtures.mjs --vault "<vault 路径>" [--clean]');
	process.exit(1);
}

const vault = args[vaultArg + 1];
const destDir = join(vault, "_pele-editor-test");

if (!existsSync(vault)) {
	console.error(`vault 不存在: ${vault}`);
	process.exit(1);
}
if (clean) {
	rmSync(destDir, { recursive: true, force: true });
	process.stdout.write(`removed ${destDir}\n`);
	process.exit(0);
}

mkdirSync(destDir, { recursive: true });
const files = readdirSync(srcDir).filter((f) => f.endsWith(".md") && f !== "README.md");
for (const f of files) copyFileSync(join(srcDir, f), join(destDir, f));
process.stdout.write(`synced ${files.length} fixture(s) -> ${destDir}\n`);

