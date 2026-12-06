/**
 * 生成性能夹具：120 节点 / 179 边，用于手动验证拖拽、缩放、命中与渲染耗时。
 * 用法：node scripts/gen-perf-fixture.mjs
 * 产物：tests/fixtures/vault/04-perf-120.md（可随时重生成，不要手改）
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const NL = String.fromCharCode(10);
const NODE_COUNT = 120;
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "tests/fixtures/vault/04-perf-120.md");

const lines = ["flowchart TB"];
const nodes = [];
const edges = [];

// 一棵 4 层宽树：1 根 + 4 + 16 + 32 + 67 = 120
let id = 0;
const mk = (depth, parent) => {
	const me = "n" + id++;
	nodes.push(`    ${me}["节点 ${me} · 第 ${depth} 层"]`);
	if (parent) edges.push(parent === "root" ? `    root --> ${me}` : `    ${parent} --> ${me}`);
	return me;
};
const l1 = [1, 2, 3, 4].map(() => mk(1, "root"));
const l2 = l1.flatMap((p) => [1, 2, 3, 4].map(() => mk(2, p)));
const l3 = l2.flatMap((p) => [1, 2].map(() => mk(3, p)));
while (id < NODE_COUNT - 1) mk(4, l3[id % l3.length]);

// 交叉边：让布局不是纯树
for (let i = 0; i < l2.length; i += 3) edges.push(`    ${l2[i]} -.-> ${l3[(i + 5) % l3.length]}`);

const body = [
	"---",
	"tags:",
	"  - pele-editor/fixture",
	"fixture: perf-120",
	"---",
	"",
	`# 夹具 04 · ${NODE_COUNT} 节点 / ${edges.length} 边（性能）`,
	"",
	"由 `scripts/gen-perf-fixture.mjs` 生成，不要手改。用于量拖拽帧耗时、缩放、边命中和全量重渲染。",
	"",
	"```mermaid",
	"%% fixture: perf-120",
	...lines,
	...nodes,
	...edges,
	"```",
	"",
].join(NL);

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, body, "utf8");
process.stdout.write(`wrote ${out}: ${NODE_COUNT} nodes, ${edges.length} edges, ${body.length} chars\n`);

