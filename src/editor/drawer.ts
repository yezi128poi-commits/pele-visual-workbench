/**
 * Code drawer (editable Mermaid source) and the status strip above it.
 * The strip asks Pele's own parser — line-numbered, real errors — and the
 * window refuses to save while it reports one.
 */

import { setIcon } from "obsidian";
import { t } from "../i18n";
import { friendlyError, validateSource } from "../validate";
import type { EditorContext } from "./context";
import { focusLineScrollTop } from "./focusLineScroll";
import { ScrollIntent } from "./scrollIntent";

const NL = String.fromCharCode(10);
const HEIGHT_KEY = "pele-editor:drawer-height";

/** 无 localStorage 的测试/受限宿主里返回 NaN；高度只是偏好，不应阻塞编辑器。 */
function readStoredHeight(): number {
	try {
		const value = window.localStorage?.getItem(HEIGHT_KEY);
		return Number(value);
	} catch {
		return Number.NaN;
	}
}

function writeStoredHeight(value: number): void {
	try {
		window.localStorage?.setItem(HEIGHT_KEY, String(value));
	} catch {
		/* localStorage 不可用时只丢偏好，不影响编辑 */
	}
}

export class CodeDrawer {
	readonly el: HTMLElement;
	private status: HTMLElement;
	private area: HTMLTextAreaElement;
	private focusLine: HTMLElement;
	private focusSource = "";
	private readonly win: Window;
	private typingTimer = 0;
	private layoutTimer = 0;
	private positionTimer = 0;
	private releaseResize: (() => void) | null = null;
	private resizingDrawer = false;
	private readonly scrollIntent = new ScrollIntent();
	private readonly onWindowResize = (): void => {
		this.win.clearTimeout(this.positionTimer);
		this.positionTimer = this.win.setTimeout(() => this.positionFocusLine(), 0);
		this.win.clearTimeout(this.layoutTimer);
		this.layoutTimer = this.win.setTimeout(() => this.settleFocusLine(), 160);
	};
	/** Current Pele verdict; `null` = valid. */
	error: { line: number | null; message: string } | null = null;

	constructor(
		parent: HTMLElement,
		statusParent: HTMLElement,
		private readonly ctx: EditorContext,
	) {
		this.win = parent.ownerDocument.defaultView ?? window;
		this.el = parent.createDiv({ cls: "pg-code-drawer" });
		const handle = this.el.createDiv({ cls: "pg-drawer-resize" });
		const stored = readStoredHeight();
		if (Number.isFinite(stored) && stored >= 18 && stored <= 88) this.el.setCssStyles({ height: `${stored}%` });
		handle.addEventListener("pointerdown", (event) => this.startResize(event, parent));

		this.status = statusParent.createDiv({ cls: "pg-syntax-warn" });
		this.focusLine = this.el.createDiv({ cls: "pg-code-focus-line" });
		this.area = this.el.createEl("textarea", { cls: "pg-code", attr: { spellcheck: "false" } });
		this.area.addEventListener("scroll", () => this.positionFocusLine());
		// 只把明确的用户输入记为滚动意图；scroll 事件可能来自程序化滚动或布局变化。
		const markUserScroll = (): void => this.scrollIntent.markUser();
		this.area.addEventListener("wheel", markUserScroll, { passive: true });
		this.area.addEventListener("touchstart", markUserScroll, { passive: true });
		this.area.addEventListener("pointerdown", markUserScroll);
		this.area.addEventListener("keydown", markUserScroll);
		this.win.addEventListener("resize", this.onWindowResize);
		this.area.addEventListener("input", () => {
			this.hideFocusLine();
			this.win.clearTimeout(this.typingTimer);
			this.typingTimer = this.win.setTimeout(() => {
				this.typingTimer = 0;
				ctx.store.loadSource(this.area.value);
			}, 250);
		});
		// Leaving the drawer applies whatever is pending immediately.
		this.area.addEventListener("blur", () => {
			if (this.typingTimer) {
				this.win.clearTimeout(this.typingTimer);
				this.typingTimer = 0;
				if (this.area.value !== ctx.store.source) ctx.store.loadSource(this.area.value);
			}
			// Debounced edits may have pruned managed fills while sync() protected the active caret.
			if (this.open && !ctx.store.appearanceIssue && this.area.value !== ctx.store.source) {
				this.area.value = ctx.store.source;
			}
		});
	}

	get open(): boolean {
		return this.el.hasClass("is-open");
	}

	toggle(force?: boolean): void {
		this.el.toggleClass("is-open", force ?? !this.open);
		if (this.open) this.sync(true);
		else this.hideFocusLine();
	}

	dispose(): void {
		this.win.clearTimeout(this.typingTimer);
		this.typingTimer = 0;
		this.win.clearTimeout(this.layoutTimer);
		this.win.clearTimeout(this.positionTimer);
		this.win.removeEventListener("resize", this.onWindowResize);
		this.releaseResize?.();
	}

	/** Refresh text (unless the user is typing in it), selection highlight and status. */
	sync(focusSelection = false): void {
		const { source, anchors } = this.ctx.store.output;
		const typing = this.area.ownerDocument.activeElement === this.area;
		if (this.open && !typing && this.area.value !== source) this.area.value = source;
		this.validate(source);
		if (!this.open || typing) {
			this.hideFocusLine();
			return;
		}
		const key = this.anchorKey();
		const anchor = key ? anchors[key] : undefined;
		if (!anchor) {
			this.hideFocusLine();
			return;
		}
		this.area.setSelectionRange(anchor.start, anchor.end);
		this.showFocusLine(source, anchor.start, anchor.end);
		if (focusSelection) {
			// Center the measured wrapped line, not logical line × line height.
			const top = Number(this.focusLine.dataset.top) || 0;
			const height = Number(this.focusLine.dataset.height) || 18;
			const style = getComputedStyle(this.area);
			const viewport = Math.max(
				0,
				this.area.clientHeight - (parseFloat(style.paddingTop) || 0) - (parseFloat(style.paddingBottom) || 0),
			);
			// 范围高于可视区时无法完整展示，固定到起始处，避免居中后上下都露不齐。
			this.applyScrollTop(height >= viewport ? top : top - (viewport - height) / 2);
			this.positionFocusLine();
		}
	}

	/**
	 * textarea 失焦后原生选区不画高亮；源码定位看起来“滚过去了但没选中”。
	 * 这层淡色带只做位置提示，不参与命中，也不替代原生选区。
	 */
	private showFocusLine(source: string, start: number, end: number): void {
		const style = getComputedStyle(this.area);
		const paddingTop = parseFloat(style.paddingTop) || 8;
		const paddingLeft = parseFloat(style.paddingLeft) || 12;
		const paddingRight = parseFloat(style.paddingRight) || 12;
		const startLine = source.slice(0, start).split(NL).length - 1;
		const endLine = source.slice(0, Math.max(start, end - 1)).split(NL).length - 1;
		this.focusLine.dataset.startLine = String(startLine);
		this.focusLine.dataset.endLine = String(endLine);
		this.focusLine.dataset.paddingTop = String(paddingTop);
		this.focusLine.dataset.lineHeight = String(parseFloat(style.lineHeight) || 18);
		this.focusSource = source;
		this.measureFocusLine(source, startLine, endLine);
		this.focusLine.style.left = `${this.area.offsetLeft + paddingLeft}px`;
		this.focusLine.style.width = `${Math.max(0, this.area.clientWidth - paddingLeft - paddingRight)}px`;
		// Re-add the class so a new selection replays the short fade-in, while scrolling does not.
		this.focusLine.removeClass("is-visible");
		void this.focusLine.offsetWidth;
		this.focusLine.addClass("is-visible");
		this.positionFocusLine();
	}

	/**
	 * textarea 会按宽度软换行，逻辑行号 × 行高不能代表真实位置。
	 * 用同字体/同宽度的离屏镜像量出目标行的内容坐标，避免替换整个输入控件。
	 */
	private measureFocusLine(source: string, startLine: number, endLine: number): void {
		const lines = source.split(NL);
		const measure = document.createElement("div");
		const style = getComputedStyle(this.area);
		measure.style.cssText = [
			"position:absolute", "left:-99999px", "top:0", "visibility:hidden",
			"pointer-events:none", "white-space:pre-wrap", "overflow-wrap:break-word",
			"word-break:break-word", "margin:0", "padding:0", "border:0",
			`width:${Math.max(1, this.area.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0))}px`,
			`font-family:${style.fontFamily}`, `font-size:${style.fontSize}`,
			`font-weight:${style.fontWeight}`, `font-style:${style.fontStyle}`,
			`font-variant:${style.fontVariant}`, `letter-spacing:${style.letterSpacing}`,
			`line-height:${style.lineHeight}`, `text-indent:${style.textIndent}`,
			`tab-size:${style.tabSize}`,
		].join(";");
		let startSpan: HTMLElement | null = null;
		let endSpan: HTMLElement | null = null;
		for (let index = 0; index < lines.length; index += 1) {
			if (index === startLine || index === endLine) {
				const span = document.createElement("span");
				span.textContent = lines[index];
				measure.appendChild(span);
				if (index === startLine) startSpan = span;
				if (index === endLine) endSpan = span;
			} else {
				measure.appendChild(document.createTextNode(lines[index]));
			}
			measure.appendChild(document.createTextNode(NL));
		}
		document.body.appendChild(measure);
		const lineHeight = parseFloat(style.lineHeight) || 18;
		const top = startSpan?.offsetTop ?? 0;
		const bottom = endSpan ? endSpan.offsetTop + endSpan.offsetHeight : top + lineHeight;
		this.focusLine.dataset.top = String(top);
		this.focusLine.dataset.height = String(Math.max(lineHeight, bottom - top));
		this.focusLine.dataset.measuredWidth = String(this.area.clientWidth);
		measure.remove();
	}

	private positionFocusLine(): void {
		if (!this.focusLine.classList.contains("is-visible")) return;
		const lineHeight = Number(this.focusLine.dataset.lineHeight) || 18;
		const paddingTop = Number(this.focusLine.dataset.paddingTop) || 8;
		// Width changes (resize, layout breakpoint) alter soft wrapping; remeasure once.
		if (Number(this.focusLine.dataset.measuredWidth) !== this.area.clientWidth) {
			this.measureFocusLine(
				this.focusSource,
				Number(this.focusLine.dataset.startLine) || 0,
				Number(this.focusLine.dataset.endLine) || 0,
			);
		}
		const contentTop = Number(this.focusLine.dataset.top) || 0;
		const height = Number(this.focusLine.dataset.height) || lineHeight;
		const style = getComputedStyle(this.area);
		this.focusLine.style.left = `${this.area.offsetLeft + (parseFloat(style.paddingLeft) || 0)}px`;
		this.focusLine.style.width = `${Math.max(0, this.area.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0))}px`;
		this.focusLine.style.top = `${this.area.offsetTop + paddingTop + contentTop - this.area.scrollTop}px`;
		this.focusLine.style.height = `${height}px`;
	}

	/**
	 * 宽度或抽屉高度变化后，只在定位条越出 textarea 可视区时做最小滚动修正。
	 * 用户刚滚动过、或正在拖动抽屉高度时不介入，避免抢滚动位置。
	 */
	private applyScrollTop(top: number): void {
		const target = Math.min(Math.max(top, 0), Math.max(0, this.area.scrollHeight - this.area.clientHeight));
		this.area.scrollTop = target;
	}

	private settleFocusLine(): void {
		if (!this.open || this.resizingDrawer || !this.focusLine.hasClass("is-visible")) return;
		if (this.scrollIntent.isRecentUser(200)) return;
		const startLine = Number(this.focusLine.dataset.startLine) || 0;
		const endLine = Number(this.focusLine.dataset.endLine) || 0;
		if (Number(this.focusLine.dataset.measuredWidth) !== this.area.clientWidth) {
			this.measureFocusLine(this.focusSource, startLine, endLine);
		}
		const style = getComputedStyle(this.area);
		const target = focusLineScrollTop({
			scrollTop: this.area.scrollTop,
			clientHeight: this.area.clientHeight,
			paddingTop: parseFloat(style.paddingTop) || 0,
			paddingBottom: parseFloat(style.paddingBottom) || 0,
			contentTop: Number(this.focusLine.dataset.top) || 0,
			height: Number(this.focusLine.dataset.height) || 0,
			maxScroll: Math.max(0, this.area.scrollHeight - this.area.clientHeight),
		});
		if (target !== null) this.applyScrollTop(target);
		this.positionFocusLine();
	}

	private hideFocusLine(): void {
		this.focusLine.removeClass("is-visible");
	}

	private anchorKey(): string | null {
		const s = this.ctx.store.selection;
		if (s.kind === "edge") return `edge:${s.key}`;
		if (s.kind === "nodes" && s.ids.length) return `node:${s.ids[0]}`;
		return null;
	}

	private validate(source: string): void {
		const checked = validateSource(source);
		this.status.empty();
		this.status.removeClass("is-error", "is-ok", "is-info");
		if (!checked.ok) {
			this.error = checked.issue;
			this.status.addClass("is-error");
			this.icon("alert-triangle");
			this.status.createSpan({
				cls: "pg-syntax-warn-title",
				text: checked.issue.line ? `${t("第")} ${checked.issue.line} ${t("行语法错误")}` : t("语法错误"),
			});
			this.status.createEl("code", { text: friendlyError(checked.issue.message).split(NL)[0] });
			this.status.createSpan({ cls: "pg-syntax-hint", text: t("修好之前不能保存") });
			return;
		}
		this.error = null;
		const unknown = this.ctx.store.doc.unknown;
		if (unknown.length) {
			this.status.addClass("is-info");
			this.icon("info");
			this.status.createSpan({ cls: "pg-syntax-warn-title", text: `${unknown.length} ${t("行写法暂未覆盖，已原样保留")}` });
			this.status.createEl("code", { text: unknown[0] });
			return;
		}
		this.status.addClass("is-ok");
		this.icon("check-circle");
		const doc = this.ctx.store.doc;
		this.status.createSpan({ cls: "pg-syntax-warn-title", text: t("结构有效") });
		this.status.createEl("code", { text: `${doc.nodes.length} ${t("节点")} · ${doc.edges.length} ${t("连线")}` });
		if (this.ctx.store.dirty) this.status.createSpan({ cls: "pg-syntax-hint", text: t("有未保存的修改") });
	}

	private icon(name: string): void {
		setIcon(this.status.createSpan({ cls: "pg-syntax-icon" }), name);
	}

	private startResize(event: PointerEvent, parent: HTMLElement): void {
		event.preventDefault();
		this.releaseResize?.();
		this.resizingDrawer = true;
		const rect = parent.getBoundingClientRect();
		const onMove = (move: PointerEvent): void => {
			const pct = Math.min(88, Math.max(18, ((rect.bottom - move.clientY) / rect.height) * 100));
			this.el.setCssStyles({ height: `${pct}%` });
		};
		const finish = (): void => {
			this.releaseResize?.();
			writeStoredHeight(Math.round(parseFloat(this.el.style.height || "46")));
			this.settleFocusLine();
		};
		this.releaseResize = () => {
			this.win.removeEventListener("pointermove", onMove);
			this.win.removeEventListener("pointerup", finish);
			this.win.removeEventListener("pointercancel", finish);
			this.resizingDrawer = false;
			this.releaseResize = null;
		};
		this.win.addEventListener("pointermove", onMove);
		this.win.addEventListener("pointerup", finish);
		this.win.addEventListener("pointercancel", finish);
	}
}
