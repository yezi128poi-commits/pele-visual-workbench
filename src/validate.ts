import { getLang } from "./i18n";
/**
 * 用 Pele 自己的解析器做校验。
 *
 * 之前靠正则猜"这一行我们没覆盖"，结果只认得出陌生单词，认不出真正的语法错误
 * （比如 `A[[[`）。`window.pele.parse()` 是 Pele 渲染前的那一步，报错带行号，
 * 用它做守卫就等于"用巨人的尺子量巨人的布"。
 */

export interface ParseIssue {
	message: string;
	/** 1 起算的行号；解析器没给就为 null */
	line: number | null;
}

export interface ParseOk {
	ok: true;
	/** Pele 解析出的图类型，比如 flowchart / pie */
	type: string | null;
}

export interface ParseFail {
	ok: false;
	issue: ParseIssue;
}

export type ParseResult = ParseOk | ParseFail;

interface PeleParser {
	parse?(source: string): unknown;
	supports?(type: string): boolean;
}

function parser(): PeleParser | null {
	const win = window as unknown as { pele?: PeleParser };
	return win.pele ?? null;
}

/** 从 "Parse error on line 2:\n ..." 里抠出行号。 */
function lineOf(message: string): number | null {
	const m = message.match(/line (\d+)/i);
	return m ? Number(m[1]) : null;
}

const TOKEN_CN: Array<[RegExp, string]> = [
	[/Parse error on line (\d+):/i, "第 $1 行解析错误："],
	[/Lexical error/i, "词法错误"],
	[/Unrecognized text/i, "无法识别的文本"],
	[/Invalid date:\s*/gi, "日期无效："],
	[/Invalid time:\s*/gi, "时间无效："],
	[/Expecting/gi, "期望"],
	[/got/gi, "却遇到"],
	[/\$end/g, "结尾"],
	[/newline/gi, "换行"],
	[/EOF/g, "文件结尾"],
];

/** 把 Pele 的英文报错换成能看懂的中文；没匹配上的部分原样保留。 */
export function friendlyError(message: string): string {
	let out = message;
	if (getLang() === "zh") {
		for (const [re, zh] of TOKEN_CN) out = out.replace(re, zh);
	}
	return out
		.split(String.fromCharCode(10))
		.filter((line) => !/^-+\^\s*$/.test(line.trim()))
		.map((line) => line.trim())
		.filter(Boolean)
		.join(" ")
		.trim();
}

/** Format renderer failures for the editor status bar and save notices. */
export function friendlyRendererError(error: unknown): string {
	const message = error && typeof error === "object" && "message" in error ? error.message : error;
	return friendlyError(String(message ?? error));
}

export function validateSource(source: string, pele: PeleParser | null = parser()): ParseResult {
	if (!pele?.parse) return { ok: true, type: null };
	let parsed: unknown;
	try {
		parsed = pele.parse(source);
	} catch (e) {
		const message = String((e as Error)?.message ?? e).trim();
		return { ok: false, issue: { message, line: lineOf(message) } };
	}
	const type =
		parsed && typeof parsed === "object" && "type" in parsed
			? String((parsed as { type?: unknown }).type ?? "") || null
			: null;
	return { ok: true, type };
}

/**
 * 当前 Obsidian 里的 Pele 能不能渲染这段源码；拿不到解析器时返回 null（未知）。
 * 注意 `pele.supports()` 接收的是**源码**（内部先 detectType），不是类型名。
 */
export function supportsSource(source: string): boolean | null {
	const pele = parser();
	if (!pele?.supports) return null;
	try {
		return pele.supports(source);
	} catch {
		return null;
	}
}

/** 一分钟内不用就能背下来的耗时统计，写报告时用。 */
export function timeParse(source: string, runs = 20): { totalMs: number; avgMs: number } {
	const started = performance.now();
	for (let i = 0; i < runs; i++) {
		try {
			parser()?.parse?.(source);
		} catch {
			/* 错误也计时 */
		}
	}
	const totalMs = performance.now() - started;
	return { totalMs, avgMs: totalMs / runs };
}
