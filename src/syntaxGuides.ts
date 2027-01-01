import { leadingEnd } from "./dataModel";
import { getLang, t, type Lang } from "./i18n";
import { railroadWizard, syntaxWizards, type SyntaxSnippet } from "./syntaxWizards";
export type { SyntaxSnippet } from "./syntaxWizards";

export interface SyntaxGuide {
	kind: string;
	aliases: string[];
	title: string;
	summary: string;
	lineHints: Array<{ pattern: RegExp; text: string }>;
	snippets: SyntaxSnippet[];
	commentGuide: string[];
}

function line(keyword: string, label: string, code: string): SyntaxSnippet {
	return { keyword, label, code, description: code.trim() };
}

function guide(headers: string, format: string, summary: string, ...snippets: SyntaxSnippet[]): SyntaxGuide {
	const [kind, ...aliases] = headers.split(" ");
	return {
		kind, aliases, title: kind, summary, snippets,
		lineHints: [{ pattern: /^\s*$/, text: format }],
		commentGuide: ["%% " + format, "%% " + summary],
	};
}

const catalogs = new Map<Lang, SyntaxGuide[]>();

export function syntaxGuides(): SyntaxGuide[] {
	const cached = catalogs.get(getLang());
	if (cached) return cached;
	const guides = [
		guide("flowchart graph", t("格式：节点代号[\"显示名称\"] --> 下一节点"),
			t("用箭头连接节点，方括号内填写显示名称。"),
			line("edge", t("连接节点"), t("    A --> B[\"提交申请\"]")),
			line("subgraph", t("子图"), t("    subgraph 审核流程\n        A --> B\n    end"))),
		guide("mindmap", t("格式：分支名称（每深一层多缩进一级）"),
			t("保留一个根节点，用缩进表示子分支。"),
			line("branch", t("新分支"), t("    项目规划")),
			line("leaf", t("子分支"), t("      时间安排"))),
		guide("sequenceDiagram", t("格式：发送方->>接收方: 消息内容"),
			t("用参与者 ID 发送消息，冒号后填写内容。"),
			line("message", t("消息行"), t("    用户->>服务: 提交申请")),
			line("loop", t("循环"), t("    loop 重试\n        用户->>服务: 查询\n    end")),
			line("alt", t("条件分支"), t("    alt 通过\n        服务-->>用户: 成功\n    else 失败\n        服务-->>用户: 重试\n    end")),
			line("actor", t("角色"), t("    actor 客户")),
			line("autonumber", t("自动编号"), "    autonumber"),
			line("activate", t("激活参与者"), t("    activate 用户\n    用户-->>服务: 确认\n    deactivate 用户"))),
		guide("stateDiagram-v2 stateDiagram", t("格式：原状态 --> 新状态: 触发条件"),
			t("用箭头表示状态转换，[*] 表示起止。")),
		guide("gantt", t("格式：任务名 :代号, 开始日期, 工期"),
			t("任务名后填写唯一 ID、开始日期和工期，日期需匹配 dateFormat。"),
			line("task", t("排期任务"), t("    评审 :review1, 2026-01-01, 2d")),
			line("section", t("分组"), t("    section 交付"))),
		guide("kanban", t("格式：列代号[列名]，下一行缩进写卡片"),
			t("先写列 ID 和标题，在下一层缩进添加卡片。"),
			line("column", t("看板列"), t("    backlog[待办]\n      整理资料")),
			line("card", t("看板卡片"), t("      审核申请"))),
		guide("timeline", t("格式：时间点 : 事件一 : 事件二"),
			t("时间点与事件用冒号分隔，可继续追加事件。"),
			line("period", t("时间点与事件"), t("    2027 : 发布")),
			line("section", t("分组"), t("    section 准备阶段"))),
		guide("pie", t("格式：\"分类名称\" : 数值"),
			t("双引号内写标签，冒号后写数值。showData 放在图种行。"),
			line("slice", t("扇区数值"), t("    \"其他\" : 10"))),
		guide("quadrantChart", t("格式：点名: [横坐标, 纵坐标]"),
			t("坐标按 X、Y 排列，两个值均在 0 到 1 之间。"),
			line("point", t("坐标点"), t("    需求评审: [0.3, 0.6]"))),
		guide("venn-beta venn", t("格式：set 代号[\"集合名\"] 或 union 代号一,代号二[\"交集名\"]"),
			t("先声明集合，再按 ID 组合交集区域。")),
		guide("radar-beta radar", t("格式：axis 代号[\"维度\"] 或 curve 代号[\"曲线\"]{各维度数值}"),
			t("每条曲线的数值顺序与各轴一致。")),
		guide("treemap-beta treemap", t("格式：\"项目名称\": 数值"),
			t("用缩进分组，叶子名称后必须填写数值。")),
		guide("sankey sankey-beta", t("格式：来源,去向,流量数值（用英文逗号分隔）"),
			t("示例：广告,访问,100。名称含英文逗号时，用双引号括起来。")),
		guide("journey", t("格式：任务: 评分: 参与者一, 参与者二"),
			t("按任务、评分和参与者填写，评分为 1 到 5。"),
			line("task", t("旅程任务"), t("    结账: 4: 顾客")),
			line("section", t("分组"), t("    section 意见反馈"))),
		guide("ishikawa-beta ishikawa", t("格式：原因分组，下一行缩进写具体原因"),
			t("首行写结果，下方用缩进组织原因和细节。")),
		guide("xychart xychart-beta", t("格式：line [数值一, 数值二] 或 bar [数值一, 数值二]"),
			t("为横轴指定标签，每个标签对应一个系列数值。"),
			line("line", t("折线系列"), "    line [10, 20, 30, 40]"),
			line("bar", t("柱状系列"), "    bar [12, 22, 32, 42]")),
		guide("block-beta block", t("格式：方块代号[\"显示名称\"]"),
			t("用 columns 设置列数，按顺序放入带 ID 的方块。")),
		guide("C4Context C4Container C4Component C4Dynamic C4Deployment", t("格式：System(代号, \"名称\") 或 Rel(起点, 终点, \"说明\")"),
			t("先声明参与者或系统，再用 Rel 连接 ID。"),
			line("Person", t("系统参与者"), t("    Person(admin, \"管理员\")"))),
		guide("classDiagram classDiagram-v2", t("格式：class 类名 或 起始类 --> 目标类 : 关系"),
			t("用 class 定义类，再通过箭头连接类名。")),
		guide("erDiagram", t("格式：左实体 ||--o{ 右实体 : 关系说明"),
			t("用基数符号连接实体，冒号后写关系。")),
		guide("requirementDiagram", t("格式：requirement 代号 { 换行填写编号、内容、风险和验证方式 }"),
			t("每项用不同编号，中文内容加双引号。连线要填已声明的代号。")),
		guide("gitGraph", t("格式：commit id: \"说明\" 或 branch \"分支名\""),
			t("先创建分支，再切回目标分支合并。中文分支名用双引号括起来。")),
		guide("swimlane-beta swimlane", t("格式：subgraph 泳道名，换行写节点，最后用 end 收尾"),
			t("每个 subgraph 表示一条泳道，用节点 ID 跨泳道连线。")),
		guide("usecase-beta usecase", t("格式：actor \"角色\" 或 角色 --> 用例代号"),
			t("声明角色和用例后连接它们，可用 direction LR 指定方向。")),
		guide("architecture-beta architecture", t("格式：service 代号(图标)[\"名称\"] 或 起点:R --> L:终点"),
			t("服务由 ID、图标和标签组成，连线需指定端口方向。")),
		guide("eventmodeling", t("格式：timeframe <两位序号> <ui|command|event|processor> <名称>"),
			t("序号必须唯一（如 01、02、03）。名称和视图用英文代号，中文说明放在末尾双引号内。")),
		guide("agentflow-beta agentflow", t("格式：flow 代号[\"组名\"]，换行写任务，最后用 end 收尾"),
			t("用 flow 划分步骤组，用箭头连接任务节点。")),
		guide("cynefin-beta cynefin", t("格式：情境下缩进填写 \"判断项\""),
			t("在情境关键字下缩进填写带引号的判断项。")),
		guide("wardley-beta wardley", t("格式：component \"名称\" [可见性, 演化度]"),
			t("组件坐标依次为可见性和演化度，中文名称需加引号。"),
			line("component", t("地图组件"), t("    component \"支付服务\" [0.5, 0.7]")),
			line("note", t("备注"), t("    note \"需评审\" [0.3, 0.4]"))),
		guide("treeView-beta treeView", t("格式：目录名/ 或 文件名 ## 说明"),
			t("用缩进或树线表示层级，目录名以 / 结尾，说明以 ## 开头。"),
			line("directory", t("目录与文件"), t("资料/\n    计划.md")),
			line("file", t("文件"), t("说明.md ## 使用指南"))),
		guide("packet packet-beta", t("格式：起始位-结束位: \"字段名称\""),
			t("连续填写起止位和带引号的字段名称。")),
		guide("railroad-ebnf-beta railroad-beta", t("格式：规则名 = \"选项一\" | \"选项二\" ;"),
			t("规则名用英文，选项用双引号括起来，末尾加英文分号。")),
	];
	const wizards = syntaxWizards();
	for (const entry of guides) entry.snippets.push(...(wizards[entry.kind] ?? []));
	catalogs.set(getLang(), guides);
	return guides;
}

export function guideFor(source: string): SyntaxGuide | null {
	const lines = source.split(/\r?\n/);
	const header = lines[leadingEnd(lines)]?.trim().split(/\s/)[0]?.toLowerCase();
	const entry = syntaxGuides().find(item => [item.kind, ...item.aliases].some(alias => alias.toLowerCase() === header));
	if (entry?.kind === "treeView-beta" && /^[ \t│]*[├└]──/m.test(source)) {
		const [directory, file] = entry.snippets;
		return { ...entry, snippets: [line(directory.keyword, directory.label, directory.code.replace("\n    ", "\n└── ")), file] };
	}
	if (header === "railroad-beta") {
		return guide("railroad-beta", t("格式：规则名 = choice(terminal(\"选项一\"), terminal(\"选项二\")) ;"),
			t("每行定义一条文法规则，以分号结尾。"), railroadWizard(true));
	}
	return entry ?? null;
}

export function withGuideComments(source: string): string {
	const entry = guideFor(source);
	if (!entry) return source;
	const newline = source.includes("\r\n") ? "\r\n" : "\n";
	const lines = source.split(newline);
	lines.splice(leadingEnd(lines) + 1, 0, ...entry.commentGuide);
	return lines.join(newline);
}
