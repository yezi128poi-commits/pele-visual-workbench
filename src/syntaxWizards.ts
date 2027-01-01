import { t } from "./i18n";
import { dataCards } from "./editor/sourceContext";

export type AssistFieldKind = "text" | "select" | "number";
export interface AssistField {
	key: string;
	label: string;
	kind: AssistFieldKind;
	placeholder?: string;
	options?: Array<{ value: string; label: string }>;
	default?: string;
	defaultValue?: (source: string, cursorLine?: number) => string;
	required?: boolean;
	validate?: (value: string) => string | null;
	encode?: (value: string) => string;
}

type Values = Record<string, string>;
export type BuildResult = { ok: true; code: string } | { ok: false; error: string };
export interface SyntaxSnippet {
	keyword: string;
	label: string;
	description: string;
	code: string;
	detail?: string;
	fields?: AssistField[];
	build?: (values: Values, source: string) => BuildResult;
}

function field(key: string, label: string, example: string, extra?: Partial<AssistField>): AssistField {
	return { key, label, kind: "text", required: true, placeholder: example, ...extra };
}

function select(key: string, label: string, options: [string, string][]): AssistField {
	return field(key, label, "", { kind: "select", options: options.map(([value, name]) => ({ value, label: name })) });
}

function id(key: string, label: string, example: string) {
	return field(key, label, example, {
		validate: value => /^[A-Za-z_]\w*$/.test(value) ? null : t("标识请用英文字母开头，后面可加数字或下划线。"),
	});
}

export function wizardExample(entry: SyntaxSnippet, source: string, cursorLine?: number): string {
	if (!entry.fields || !entry.build) return entry.code;
	const values: Values = {};
	for (const f of entry.fields) {
		values[f.key] = f.defaultValue?.(source, cursorLine) ?? f.default ?? f.options?.[0]?.value ?? f.placeholder ?? "";
	}
	const result = entry.build(values, source);
	return result.ok ? result.code : "";
}

function wizard(keyword: string, label: string, fields: AssistField[], compose: (values: Values, source: string) => string | BuildResult,
	exampleSource = "", detail?: string): SyntaxSnippet {
	const entry: SyntaxSnippet = {
		keyword, label, fields, detail, code: "", description: "",
		build(values, source) {
			const clean: Values = {};
			for (const f of fields) {
				const value = (values[f.key] ?? f.defaultValue?.(source) ?? f.default ?? f.options?.[0]?.value ?? "").trim();
				if (!value && f.required) return { ok: false, error: t("{0}不能为空。", f.label) };
				if (/[\r\n]/.test(value) || (!f.encode && /"|\$\{\d|%%/.test(value)) || (f.options && !f.options.some(o => o.value === value))) {
					return { ok: false, error: t("{0}包含无法安全写入的语法。", f.label) };
				}
				const error = value && f.validate?.(value);
				if (error) return { ok: false, error };
				clean[f.key] = f.encode ? f.encode(value) : value;
			}
			const result = compose(clean, source);
			if (typeof result !== "string") return result;
			const code = result.split("\n").map(line => "    " + line).join("\n");
			return { ok: true, code };
		},
	};
	entry.code = wizardExample(entry, exampleSource);
	entry.description = entry.code.trim();
	return entry;
}

function sequenceIds(source: string, pattern: RegExp): Set<number> {
	return new Set(Array.from(source.matchAll(pattern), match => Number(match[1])));
}

function frameIds(source: string) {
	return sequenceIds(source, /^[ \t]*(?:timeframe|resetframe|tf|rf)\s+(\d+)\b/gim);
}

function nextFrame(source: string) {
	const taken = frameIds(source);
	let next = Math.max(0, ...taken) + 1;
	if (next > 99) {
		next = 1;
		while (taken.has(next)) next++;
	}
	return String(next).padStart(2, "0");
}

function frame(keyword: string, label: string, detail: string) {
	return wizard(keyword, label, [
		field("id", t("编号"), "01", { defaultValue: nextFrame }),
		select("type", t("类型"), [
			["ui", t("ui 界面")], ["command", t("command 命令")],
			["event", t("event 事件")], ["processor", t("processor 处理器")],
		]),
		field("name", t("名称（中文会附在英文代号后）"), t("订单确认")),
		field("view", t("视图标签（可选，英文代号）"), "", {
			required: false, validate: v => /^[A-Za-z]\w*$/.test(v) ? null : t("视图标签请用英文字母开头，可加数字。"),
		}),
	], ({ id, type, name, view }, source) => {
		if (!/^\d{2}$/.test(id)) return { ok: false, error: t("编号需为两位数字。") };
		if (frameIds(source).has(Number(id))) return { ok: false, error: t("这个时间框编号已用过，请换一个。") };
		const named = /^[A-Za-z]\w*(?:\.[A-Za-z]\w*)?$/.test(name);
		const entity = named ? name : "Step" + id;
		return [keyword, id, type, entity, view && "[[" + view + "]]", !named && '"' + name + '"'].filter(Boolean).join(" ");
	}, "timeframe 03 event Created", detail);
}

function dataCard() {
	return wizard("data", t("新增数据卡"), [
		field("name", t("数据卡名"), "AddItem01", {
			defaultValue: (source, cursorLine) => dataCards(source, cursorLine).next ?? "",
			validate: name => /^[A-Za-z]\w*$/.test(name) ? null : t("标识请用英文字母开头，后面可加数字或下划线。"),
		}),
		field("field", t("字段名"), "description", {
			validate: key => /[:{}]/.test(key) ? t("字段名不能包含冒号或花括号。") : null,
		}),
		field("value", t("字段值或类型"), t("'订单说明'")),
	], ({ name, field, value }, source) => {
		if (dataCards(source).defined.has(name)) return { ok: false, error: t("数据卡已存在，请换一个名称。") };
		// Pele 1.13 requires the closing brace to start at column one.
		return { ok: true, code: "data " + name + " {\n    " + field + ": " + value + "\n}" };
	}, "eventmodeling\ntimeframe 01 command AddItem [[AddItem01]]");
}

function requirementIds(source: string) {
	return sequenceIds(source, /^[ \t]*(?:(?:\w*requirement|designConstraint|element)\s+r|id\s*:\s*"?r?)(\d+)\b/gim);
}

function requirement() {
	return wizard("requirement", t("新增需求"), [
		field("id", t("编号"), "1", { defaultValue: source => String(Math.max(0, ...requirementIds(source)) + 1) }),
		field("name", t("需求名称"), t("导出图表")),
		select("risk", t("风险"), [["low", t("低")], ["medium", t("中")], ["high", t("高")]]),
		select("verify", t("验证方式"), [
			["test", t("测试")], ["inspection", t("检查")], ["analysis", t("分析")], ["demonstration", t("演示")],
		]),
	], ({ id, name, risk, verify }, source) => {
		if (!/^[1-9]\d*$/.test(id) || requirementIds(source).has(Number(id))) {
			return { ok: false, error: t("请填写未用过的正整数编号。") };
		}
		return `requirement r${id} {\n    id: ${id}\n    text: "${name}"\n    risk: ${risk}\n    verifymethod: ${verify}\n}`;
	}, "id: 1");
}

function nextBit(source: string): string {
	let next = 0;
	for (const line of source.split(/\r?\n/)) {
		const range = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*:/.exec(line);
		const relative = /^\s*\+(\d+)\s*:/.exec(line);
		if (range) next = Math.max(next, Number(range[2] ?? range[1]) + 1);
		if (relative) next += Number(relative[1]);
	}
	return String(next);
}

function packet() {
	return wizard("field", t("新增字段位段"), [
		field("start", t("起始位"), "0", { kind: "number", defaultValue: nextBit }),
		field("width", t("位宽"), "32", { kind: "number", default: "32" }),
		field("name", t("字段名称"), t("标志位")),
	], ({ start, width, name }, source) => {
		const end = Number(start) + Number(width) - 1;
		if (start !== nextBit(source) || !/^[1-9]\d*$/.test(width) || !Number.isSafeInteger(end)) {
			return { ok: false, error: t("起始位须紧接上一段，位宽请填正整数。") };
		}
		return { ok: true, code: `${start}-${end}: "${name}"` };
	}, '0-63: "Data"');
}

function sankey() {
	const encode = (name: string) => /[",]|^%%/.test(name) ? '"' + name.replace(/"/g, '""') + '"' : name;
	return wizard("flow", t("新增流向"), [
		field("from", t("来源"), t("广告"), { encode }),
		field("to", t("去向"), t("访问"), { encode }),
		field("value", t("流量数值"), "100", { kind: "number" }),
	], ({ from, to, value }) => {
		const amount = Number(value);
		if (!/^\+?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value) || amount <= 0 || !Number.isFinite(amount)) {
			return { ok: false, error: t("请输入大于 0 的数值。") };
		}
		return [from, to, value].join(",");
	});
}

export function railroadWizard(functional: boolean) {
	return wizard("rule", functional ? t("函数式文法") : t("文法规则"), [
		id("id", t("英文代号"), "action"),
		field("first", t("选项一"), t("提交")),
		field("second", t("选项二"), t("撤回")),
	], v => functional
		? `${v.id} = choice(terminal("${v.first}"), terminal("${v.second}")) ;`
		: `${v.id} = "${v.first}" | "${v.second}" ;`);
}

export function syntaxWizards(): Record<string, SyntaxSnippet[]> {
	const name = (example: string) => field("name", t("名称"), example);
	const symbol = (example: string) => id("id", t("英文代号"), example);
	const branch = () => field("name", t("分支名称"), "feature");
	const port = (key: string, label: string, first: string) =>
		select(key, label, [first, ...["L", "R", "T", "B"].filter(v => v !== first)].map(v => [v, v]));
	return {
		eventmodeling: [
			frame("timeframe", t("新增时间框"), t("时间框步骤")),
			frame("resetframe", t("重置时间框"), t("重置时间框")),
			dataCard(),
		],
		packet: [packet()],
		sankey: [sankey()],
		"stateDiagram-v2": [
			wizard("state", t("状态转换"), [
				field("from", t("原状态"), "[*]", { default: "[*]" }),
				field("to", t("目标状态"), t("待审核")),
				field("trigger", t("触发条件（可选）"), t("提交申请"), { required: false }),
			], v => v.from + " --> " + v.to + (v.trigger && ": " + v.trigger)),
			wizard("note", t("状态备注"), [
				field("state", t("状态"), t("草稿")), field("text", t("备注内容"), t("等待审核")),
			], v => `note right of ${v.state}: ${v.text}`),
		],
		erDiagram: [
			wizard("relation", t("实体关系"), [
				field("left", t("左实体"), t("订单")),
				select("cardinality", t("关系基数"), [
					["||--o{", t("一对多 ||--o{")], ["||--||", t("一对一 ||--||")],
					["}o--o{", t("多对多 }o--o{")],
				]),
				field("right", t("右实体"), t("明细")), field("label", t("关系说明"), t("包含")),
			], v => `${v.left} ${v.cardinality} ${v.right} : ${v.label}`),
			wizard("field", t("实体字段"), [
				field("entity", t("实体"), t("订单")), field("type", t("字段类型"), "string"),
				field("name", t("字段名称"), t("地址")),
			], v => `${v.entity} {\n    ${v.type} ${v.name}\n}`),
		],
		classDiagram: [
			wizard("class", t("类成员 / 方法"), [
				field("class", t("类名称"), t("文档")), field("member", t("成员或方法"), t("保存()")),
			], v => `class ${v.class} {\n    ${v.member.match(/^[+#~-]/) ? "" : "+"}${v.member}\n}`),
			wizard("relation", t("类间关系"), [
				field("from", t("起始类"), t("文档")),
				select("relation", t("关系类型"), [
					["<|--", t("继承")], ["<|..", t("实现")], ["*--", t("组合")], ["..>", t("依赖")],
				]),
				field("to", t("目标类"), t("报告")),
			], v => `${v.from} ${v.relation} ${v.to}`),
		],
		requirementDiagram: [
			requirement(),
			wizard("relation", t("需求关系"), [
				id("from", t("来源代号"), "editor"),
				select("relation", t("关系类型"), [
					["verifies", t("验证")], ["satisfies", t("满足")], ["refines", t("细化")], ["traces", t("追踪")],
				]),
				id("to", t("目标代号"), "r1"),
			], v => `${v.from} - ${v.relation} -> ${v.to}`),
			wizard("element", t("实现元素"), [symbol("client"), field("type", t("类型"), t("组件"))],
				v => `element ${v.id} {\n    type: "${v.type}"\n}`),
		],
		gitGraph: [
			wizard("commit", t("提交记录"), [name(t("发布版本"))], v => `commit id: "${v.name}"`),
			wizard("branch", t("分支"), [name(t("修复登录"))], v => `branch "${v.name}"`),
			wizard("merge", t("合并"), [branch()], v => `merge "${v.name}"`),
		],
		"venn-beta": [
			wizard("set", t("新增集合"), [symbol("C"), name(t("研发"))], v => `set ${v.id}["${v.name}"]`),
			wizard("union", t("新增交集"), [
				id("left", t("集合一代号"), "A"), id("right", t("集合二代号"), "B"), name(t("共同技能")),
			], v => `union ${v.left},${v.right}["${v.name}"]`),
		],
		"radar-beta": [
			wizard("axis", t("新增维度"), [symbol("quality"), name(t("质量"))], v => `axis ${v.id}["${v.name}"]`),
			wizard("curve", t("新增曲线"), [
				symbol("c"), name(t("对照组")), field("values", t("按维度顺序填数值，用英文逗号分隔"), "3, 4, 2"),
			], (v, source) => {
				const values = v.values.split(",").map(value => value.trim());
				const axes = Array.from(source.matchAll(/^\s*axis\s+(.+)$/gm), m => m[1].replace(/\[.*?\]/g, "").split(",").length);
				const count = axes.reduce((total, size) => total + size, 0);
				if ((count && count !== values.length) || values.some(value => !/^-?\d+(\.\d+)?$/.test(value))) {
					return { ok: false, error: t("每个维度对应一个数值，请用英文逗号分隔。") };
				}
				return `curve ${v.id}["${v.name}"]{${values.join(", ")}}`;
			}),
		],
		C4Context: [
			wizard("System", t("新增系统 / 容器"), [
				select("type", t("类型"), [["System", t("系统")], ["Container", t("容器")]]),
				symbol("store"), name(t("存储服务")),
			], v => `${v.type}(${v.id}, "${v.name}")`),
			wizard("Rel", t("新增调用关系"), [
				id("from", t("来源代号"), "user"), id("to", t("目标代号"), "sys"), field("label", t("关系说明"), t("查看笔记")),
			], v => `Rel(${v.from}, ${v.to}, "${v.label}")`),
		],
		"usecase-beta": [
			wizard("actor", t("角色与用例连线"), [
				field("actor", t("角色"), t("管理员")), symbol("Review"), field("name", t("用例名称"), t("审核申请")),
			], v => `actor "${v.actor}"\n${v.id}("${v.name}")\n"${v.actor}" --> ${v.id}`),
		],
		"architecture-beta": [
			wizard("service", t("新增服务"), [
				symbol("cache"), select("icon", t("图标"), [["server", t("服务器")], ["database", t("数据库")], ["cloud", t("云")]]),
				name(t("缓存")),
			], v => `service ${v.id}(${v.icon})["${v.name}"]`),
			wizard("edge", t("服务连线"), [
				id("from", t("来源代号"), "api"), port("out", t("出口方向"), "B"),
				id("to", t("目标代号"), "db"), port("in", t("入口方向"), "T"),
			], v => `${v.from}:${v.out} --> ${v.in}:${v.to}`),
		],
		"block-beta": [wizard("block", t("布局块"), [symbol("cache"), name(t("缓存"))], v => `${v.id}["${v.name}"]`)],
		"cynefin-beta": [wizard("item", t("情境条目"), [name(t("先观察"))], v => `    "${v.name}"`)],
		"agentflow-beta": [wizard("flow", t("任务流程组"), [symbol("review"), name(t("复核")), field("task", t("任务名称"), t("核对结果"))],
			v => `flow ${v.id}["${v.name}"]\n    ${v.id}Task["${v.task}"]@{ shape: task }\nend`)],
		"ishikawa-beta": [wizard("cause", t("原因分组"), [name(t("人员")), field("cause", t("原因"), t("培训不足"))],
			v => `${v.name}\n    ${v.cause}`)],
		"treemap-beta": [wizard("leaf", t("带权叶子"), [name(t("工具")), field("value", t("数值"), "12", { kind: "number" })],
			v => /^\d+(\.\d+)?$/.test(v.value) && Number(v.value) > 0 ? `"${v.name}": ${v.value}` : { ok: false, error: t("请输入大于 0 的数值。") })],
		"swimlane-beta": [wizard("subgraph", t("泳道分组"), [name(t("运营")), symbol("check"), field("task", t("任务名称"), t("检查"))],
			v => `subgraph ${v.name}\n    ${v.id}["${v.task}"]\nend`)],
		"railroad-ebnf-beta": [railroadWizard(false)],
	};
}
