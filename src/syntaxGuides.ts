import { leadingEnd } from "./dataModel";
import { getLang, t, type Lang } from "./i18n";

export interface SyntaxSnippet {
	keyword: string;
	label: string;
	description: string;
	code: string;
}

export interface SyntaxGuide {
	kind: string;
	aliases: string[];
	title: string;
	summary: string;
	lineHints: Array<{ pattern: RegExp; text: string }>;
	snippets: SyntaxSnippet[];
	commentGuide: string[];
}

type Example = [keyword: string, label: string, code: string];

// Many Mermaid statements start with a user label rather than a keyword.
const rowPatterns: Record<string, RegExp> = {
	edge: /-->|==>|-\.->/,
	message: /(?:--?|==?)>>?/,
	task: /^[^:]+:/,
	point: /:\s*\[/,
	period: /^[^:]+:/,
	slice: /^\s*"/,
	field: /^\s*\d+(?:-\d+)?\s*:/,
	directory: /\/\s*(?:##.*)?$/,
	file: /^[ \t│]*[├└]──/,
	rule: /^\s*\w+\s*=/,
	relation: /--|\.\./,
};

function guide(headers: string, summary: string, examples: Example[]): SyntaxGuide {
	const [kind, ...aliases] = headers.split(" ");
	const snippets = examples.map(([keyword, label, code]) => ({
		keyword, label, code, description: code.replace(/\$\{\d+:([^}]*)\}/g, "$1").trim(),
	}));
	const lineHints = snippets.map(({ keyword, description }) => ({
		pattern: rowPatterns[keyword] ?? new RegExp("^\\s*" + keyword + "\\b", "i"),
		text: description.split("\n")[0],
	}));
	lineHints.push({ pattern: /^\s*$/, text: snippets[0].description.split("\n")[0] });
	return { kind, aliases, title: kind, summary, snippets, lineHints, commentGuide: ["%% " + summary] };
}

const catalogs = new Map<Lang, SyntaxGuide[]>();

export function syntaxGuides(): SyntaxGuide[] {
	const cached = catalogs.get(getLang());
	if (cached) return cached;
	const guides = [
		guide("flowchart graph", t("用箭头连接节点，方括号内填写显示名称。"), [
			["edge", t("连接节点"), "    Start --> ${1:Next}[\"${2:Label}\"]"],
			["subgraph", "subgraph", "    subgraph ${1:Group}\n        A --> B\n    end"],
		]),
		guide("mindmap", t("保留一个根节点，用缩进表示子分支。"), [
			["branch", t("新分支"), "    ${1:Topic}"],
			["leaf", t("子分支"), "      ${1:Detail}"],
		]),
		guide("sequenceDiagram", t("用参与者 ID 发送消息，冒号后填写内容。"), [
			["message", t("消息行"), "    A->>B: ${1:Request}"],
			["loop", "loop", "    loop ${1:Retry}\n        A->>B: Request\n    end"],
			["alt", "alt", "    alt ${1:OK}\n        B-->>A: Success\n    else Error\n        B-->>A: Retry\n    end"],
			["actor", "actor", "    actor ${1:Client}"],
			["autonumber", "autonumber", "    autonumber"],
			["activate", "activate", "    activate A\n    A-->>B: ${1:Result}\n    deactivate A"],
		]),
		guide("stateDiagram-v2 stateDiagram", t("用箭头表示状态转换，[*] 表示起止。"), [
			["state", t("状态转换"), "    Draft --> ${1:Ready}: ${2:Submit}"],
			["note", "note", "    note right of Draft: ${1:Review}"],
		]),
		guide("gantt", t("任务名后填写唯一 ID、开始日期和工期，日期需匹配 dateFormat。"), [
			["task", t("排期任务"), "    ${1:Review} :review1, 2026-01-01, 2d"],
			["section", "section", "    section ${1:Delivery}"],
		]),
		guide("kanban", t("先写列 ID 和标题，在下一层缩进添加卡片。"), [
			["column", t("看板列"), "    backlog[${1:Backlog}]\n      ${2:Item}"],
			["card", t("看板卡片"), "      ${1:Task}"],
		]),
		guide("timeline", t("时间点与事件用冒号分隔，可继续追加事件。"), [
			["period", t("时间点与事件"), "    ${1:2027} : ${2:Launch}"],
			["section", "section", "    section ${1:Phase}"],
		]),
		guide("pie", t("双引号内写标签，冒号后写数值。showData 放在图种行。"), [
			["slice", t("扇区数值"), "    \"${1:Other}\" : ${2:10}"],
		]),
		guide("quadrantChart", t("坐标按 X、Y 排列，两个值均在 0 到 1 之间。"), [
			["point", t("坐标点"), "    ${1:Item}: [${2:0.3}, ${3:0.6}]"],
		]),
		guide("venn-beta venn", t("先声明集合，再按 ID 组合交集区域。"), [
			["set", t("集合定义"), "    set C[\"${1:Research}\"]"],
			["union", "union", "    union A,B[\"${1:Shared}\"]"],
		]),
		guide("radar-beta radar", t("每条曲线的数值顺序与各轴一致。"), [
			["curve", t("雷达曲线"), "    curve c[\"${1:Team}\"]{3, 4, 2}"],
		]),
		guide("treemap-beta treemap", t("用缩进分组，叶子名称后必须填写数值。"), [
			["leaf", t("带权叶子"), "    \"${1:Tools}\": ${2:12}"],
		]),
		guide("sankey sankey-beta", t("使用 ASCII 名称，每行按来源、去向、数值填写。"), [
			["flow", t("流量行"), "    ${1:Budget},${2:Training},${3:10}"],
		]),
		guide("journey", t("按任务、评分和参与者填写，评分为 1 到 5。"), [
			["task", t("旅程任务"), "    ${1:Checkout}: ${2:4}: ${3:User}"],
			["section", "section", "    section ${1:Feedback}"],
		]),
		guide("ishikawa-beta ishikawa", t("首行写结果，下方用缩进组织原因和细节。"), [
			["cause", t("原因分组"), "    ${1:People}\n        ${2:Training}"],
		]),
		guide("xychart xychart-beta", t("为横轴指定标签，每个标签对应一个系列数值。"), [
			["line", t("折线系列"), "    line [${1:10}, 20, 30, 40]"],
			["bar", "bar", "    bar [${1:12}, 22, 32, 42]"],
		]),
		guide("block-beta block", t("用 columns 设置列数，按顺序放入带 ID 的方块。"), [
			["block", t("布局块"), "    cache[\"${1:Cache}\"]"],
		]),
		guide("C4Context C4Container C4Component C4Dynamic C4Deployment", t("先声明参与者或系统，再用 Rel 连接 ID。"), [
			["Person", t("系统参与者"), "    Person(admin, \"${1:Admin}\")"],
			["System", "System", "    System(store, \"${1:Storage}\")"],
		]),
		guide("classDiagram classDiagram-v2", t("用 class 定义类，再通过箭头连接类名。"), [
			["class", t("类定义"), "    class ${1:Document}"],
			["relation", t("类关系"), "    Note --> ${1:Tag} : has"],
		]),
		guide("erDiagram", t("用基数符号连接实体，冒号后写关系。"), [
			["relation", t("实体关系行"), "    NOTE ||--o{ ${1:TAG} : has"],
		]),
		guide("requirementDiagram", t("为需求和实现元素指定名称，再按名称关联。"), [
			["element", t("实现元素"), "    element ${1:service} {\n        type: component\n    }"],
		]),
		guide("gitGraph", t("按时间顺序填写提交、分支、切换和合并。"), [
			["commit", t("提交记录"), "    commit id: \"${1:release}\""],
			["branch", "branch", "    branch ${1:fix}"],
		]),
		guide("swimlane-beta swimlane", t("每个 subgraph 表示一条泳道，用节点 ID 跨泳道连线。"), [
			["subgraph", t("泳道分组"), "    subgraph ${1:Operations}\n        check[\"Check\"]\n    end"],
		]),
		guide("usecase-beta usecase", t("声明角色和用例后连接它们，可用 direction LR 指定方向。"), [
			["actor", t("用例角色"), "    actor ${1:Admin}"],
			["usecase", "usecase", "    Review(\"${1:Review}\")"],
		]),
		guide("architecture-beta architecture", t("服务由 ID、图标和标签组成，连线需指定端口方向。"), [
			["service", t("服务组件"), "    service cache(server)[\"${1:Cache}\"]"],
		]),
		guide("eventmodeling", t("按时间框排列事件，ID 使用 ASCII，中文放入引号。"), [
			["timeframe", t("时间框事件"), "    timeframe 04 event ${1:Saved} [[Saved]]"],
		]),
		guide("agentflow-beta agentflow", t("用 flow 划分步骤组，用箭头连接任务节点。"), [
			["flow", t("任务流程组"), "    flow ${1:review}[\"Review\"]\n        verify[\"Verify\"]@{ shape: task }\n    end"],
		]),
		guide("cynefin-beta cynefin", t("在情境关键字下缩进填写带引号的判断项。"), [
			["item", t("情境条目"), "        \"${1:Observe}\""],
		]),
		guide("wardley-beta wardley", t("组件坐标依次为可见性和演化度，中文名称需加引号。"), [
			["component", t("地图组件"), "    component \"${1:Service}\" [0.5, 0.7]"],
			["note", "note", "    note \"${1:Review}\" [0.3, 0.4]"],
		]),
		guide("treeView-beta treeView", t("用缩进或树线表示层级，目录名以 / 结尾，说明以 ## 开头。"), [
			["directory", t("目录与文件"), "${1:lib}/\n    ${2:index.ts}"],
			["file", t("文件"), "${1:README.md} ## ${2:Guide}"],
		]),
		guide("packet packet-beta", t("连续填写起止位和带引号的字段名称。"), [
			["field", t("位段字段"), "64-71: \"${1:Flags}\""],
		]),
		guide("railroad-ebnf-beta railroad-beta", t("每行定义一条文法规则，以分号结尾。"), [
			["rule", t("文法规则"), "${1:digit} = \"0\" | \"1\" ;"],
		]),
	];
	catalogs.set(getLang(), guides);
	return guides;
}

export function guideFor(source: string): SyntaxGuide | null {
	const lines = source.split(/\r?\n/);
	const header = lines[leadingEnd(lines)]?.trim().split(/\s/)[0]?.toLowerCase();
	if (/^treeview(?:-beta)?$/.test(header ?? "") && /^[\s│]*[├└]──/m.test(source)) {
		return guide("treeView-beta treeView", t("用缩进或树线表示层级，目录名以 / 结尾，说明以 ## 开头。"), [
			["directory", t("目录与文件"), "${1:lib}/\n└── ${2:index.ts}"],
			["file", t("文件"), "${1:README.md} ## ${2:Guide}"],
		]);
	}
	if (header === "railroad-beta") {
		return guide("railroad-beta", t("每行定义一条文法规则，以分号结尾。"), [
			["rule", t("函数式文法"), '${1:digit} = choice(terminal("0"), terminal("1")) ;'],
		]);
	}
	return syntaxGuides().find(entry => [entry.kind, ...entry.aliases].some(alias => alias.toLowerCase() === header)) ?? null;
}

export function withGuideComments(source: string): string {
	const entry = guideFor(source);
	if (!entry) return source;
	const newline = source.includes("\r\n") ? "\r\n" : "\n";
	const lines = source.split(newline);
	lines.splice(leadingEnd(lines) + 1, 0, ...entry.commentGuide);
	return lines.join(newline);
}
