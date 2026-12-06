import { TIMELINE_SPEC, KANBAN_SPEC, QUADRANT_SPEC } from "./_probe-formspec.mjs";

const cases = {
	timeline: TIMELINE_SPEC,
	kanban: KANBAN_SPEC,
	quadrant: QUADRANT_SPEC,
};
const sources = {
	timeline: 'timeline\n    title 产品复盘\n    section 2024\n        Q1 : 立项\n        Q2 : 内测\n    section 2025\n        Q3 : 公测',
	kanban: 'kanban\n    todo[待写]\n      选题池\n      大纲\n    doing[写作中]\n      初稿',
	quadrant: 'quadrantChart\n    title 需求价值 vs 成本\n    x-axis 低成本 --> 高成本\n    y-axis 低价值 --> 高价值\n    quadrant-1 优先做\n    quadrant-2 谨慎做\n    quadrant-3 不做\n    quadrant-4 可外包\n    需求A: [0.2, 0.8]\n    需求B: [0.8, 0.6]',
};
for (const [kind, spec] of Object.entries(cases)) {
	const src = sources[kind];
	const values = spec.parse(src);
	const out = spec.generate(values);
	const values2 = spec.parse(out);
	const out2 = spec.generate(values2);
	console.log("=== " + kind + " ===");
	console.log("parsed", JSON.stringify(values));
	console.log("generated\n" + out);
	console.log("stable", out === out2);
	const fm = "---\nconfig:\n  theme: base\n---\n" + src;
	const fmValues = spec.parse(fm);
	const fmOut = spec.generate(fmValues);
	console.log("frontmatter parsed", JSON.stringify(fmValues.leading));
	console.log("frontmatter generated\n" + fmOut);
	console.log("frontmatter preserved", fmOut.includes("---\nconfig:"));
}
