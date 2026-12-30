import { t } from "./i18n";
/**
 * 源码辅助操作（tier 1）：不改模型，只往源码里插入标准片段。
 *
 * 首版只做 sequenceDiagram 的四类高频结构：参与者、参与者别名、消息、Note。
 * alt / par / loop / critical / box 等嵌套块**原样保留**——我们只追加行，从不重写已有内容，
 * 所以“支持哪些结构、哪些源码原样保留”这条边界是清晰的：
 * 支持 = 追加参与者/消息/Note；原样保留 = 其它一切。
 */

export type AssistFieldKind = "text" | "select";

export interface AssistField {
	key: string;
	label: string;
	kind: AssistFieldKind;
	placeholder?: string;
	options?: Array<{ value: string; label: string }>;
}

export interface AssistAction {
	id: string;
	label: string;
	/** 简短说明，显示在按钮 title 与弹窗顶部 */
	hint: string;
	fields: AssistField[];
}

export type AssistKind = "sequence" | "none";

/** first non-empty, non-comment line */
export function detectKind(source: string): AssistKind {
	for (const raw of source.split(/\r?\n/)) {
		const line = raw.trim();
		if (!line || line.startsWith("%%")) continue;
		if (/^sequenceDiagram\b/i.test(line)) return "sequence";
		return "none";
	}
	return "none";
}

export function sequenceActions(): AssistAction[] {
	return [
		{
			id: "participant",
			label: t("参与者"),
			hint: t("插入一行 participant；别名可选（显示名与 id 不同时用）"),
			fields: [
				{ key: "name", label: t("名称 / id"), kind: "text", placeholder: t("如 主人") },
				{ key: "alias", label: t("显示名（可选）"), kind: "text", placeholder: t("如 宠物主人") },
			],
		},
		{
			id: "message",
			label: t("消息"),
			hint: t("插入一条消息；实线=->>，虚线=-->>，单向=-> / -->"),
			fields: [
				{ key: "from", label: t("发送方"), kind: "text", placeholder: t("参与者 id") },
				{ key: "to", label: t("接收方"), kind: "text", placeholder: t("参与者 id") },
				{ key: "text", label: t("内容"), kind: "text", placeholder: t("如 挂号") },
				{
					key: "style",
					label: t("线型"),
					kind: "select",
					options: [
						{ value: "solid", label: t("实线箭头 ->>") },
						{ value: "dashed", label: t("虚线箭头 -->>") },
						{ value: "open", label: t("实线单向 ->") },
						{ value: "openDashed", label: t("虚线单向 -->") },
					],
				},
			],
		},
		{
			id: "note",
			label: "Note",
			hint: t("插入一条单行 Note；位置 over / left of / right of"),
			fields: [
				{
					key: "position",
					label: t("位置"),
					kind: "select",
					options: [
						{ value: "over", label: t("over（跨参与者）") },
						{ value: "left", label: "left of" },
						{ value: "right", label: "right of" },
					],
				},
				{ key: "targets", label: t("目标"), kind: "text", placeholder: t("多个用逗号分隔，如 医生,检验科") },
				{ key: "text", label: t("内容"), kind: "text", placeholder: t("如 报告异常时电话通知") },
			],
		},
	];
}

const ARROWS: Record<string, string> = {
	solid: "->>",
	dashed: "-->>",
	open: "->",
	openDashed: "-->",
};

/** 现有代码常用的缩进；没有可参考行时用 4 空格。 */
export function detectIndent(source: string): string {
	for (const raw of source.split(/\r?\n/)) {
		const m = /^(\s+)(participant|actor|note|activate|deactivate|autonumber)\b/i.exec(raw);
		if (m) return m[1];
	}
	return "    ";
}

function quoteName(name: string): string {
	return /[\s"|;:]/.test(name) ? `"${name.replace(/"/g, '\\"')}"` : name;
}

function appendLines(source: string, lines: string[]): string {
	const eol = source.includes("\r\n") ? "\r\n" : "\n";
	const trailing = source.endsWith(eol);
	const body = trailing ? source.slice(0, -eol.length) : source;
	return body + eol + lines.join(eol) + (trailing ? eol : "");
}

export interface AssistResult {
	ok: boolean;
	source?: string;
	error?: string;
}

/** 只追加、不重写：其它行（含 alt/par/critical/box、注释、空行）保持逐字节不变。 */
export function applySequenceAction(
	source: string,
	actionId: string,
	values: Record<string, string>
): AssistResult {
	const indent = detectIndent(source);
	const clean = (v: string | undefined) => (v ?? "").trim();

	if (actionId === "participant") {
		const name = clean(values.name);
		if (!name) return { ok: false, error: t("名称不能为空") };
		const alias = clean(values.alias);
		const line = alias
			? `${indent}participant ${quoteName(name)} as ${quoteName(alias)}`
			: `${indent}participant ${quoteName(name)}`;
		return { ok: true, source: appendLines(source, [line]) };
	}

	if (actionId === "message") {
		const from = clean(values.from);
		const to = clean(values.to);
		const text = clean(values.text);
		if (!from || !to) return { ok: false, error: t("发送方与接收方都不能为空") };
		if (!text) return { ok: false, error: t("消息内容不能为空") };
		if (/[\r\n]/.test(text)) return { ok: false, error: t("消息内容不能包含换行") };
		const arrow = ARROWS[values.style] ?? ARROWS.solid;
		return { ok: true, source: appendLines(source, [`${indent}${from}${arrow}${to}: ${text}`]) };
	}

	if (actionId === "note") {
		const targets = clean(values.targets)
			.split(",")
			.map((s) => s.trim())
			.filter(Boolean);
		const text = clean(values.text);
		if (!targets.length) return { ok: false, error: t("至少填一个目标参与者") };
		if (!text) return { ok: false, error: t("Note 内容不能为空") };
		const pos = values.position ?? "over";
		const head =
			pos === "left" ? "Note left of" : pos === "right" ? "Note right of" : "Note over";
		return {
			ok: true,
			source: appendLines(source, [`${indent}${head} ${targets.join(",")}: ${text}`]),
		};
	}

	return { ok: false, error: t("未知的插入类型") };
}
