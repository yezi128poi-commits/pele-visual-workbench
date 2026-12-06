/**
 * Minimal Obsidian-style DOM helpers for jsdom panel tests.
 *
 * The plugin calls Obsidian's HTMLElement.createEl/createDiv/... extensions,
 * which only exist inside the app. Keep the shim here rather than in src/ so
 * production code never depends on test scaffolding.
 */

interface ElOptions {
	cls?: string | string[];
	text?: string;
	attr?: Record<string, string>;
	type?: string;
	value?: string;
}

function addClasses(el: HTMLElement, cls?: string | string[]): void {
	if (!cls) return;
	for (const name of Array.isArray(cls) ? cls : cls.split(/\s+/)) {
		if (name) el.classList.add(name);
	}
}

function applyOptions(el: HTMLElement, options: ElOptions = {}): void {
	addClasses(el, options.cls);
	for (const [name, value] of Object.entries(options.attr ?? {})) el.setAttribute(name, value);
	if (options.type && el instanceof HTMLInputElement) el.type = options.type;
	if (options.value !== undefined && (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)) {
		el.value = options.value;
	}
	if (options.text !== undefined) el.textContent = options.text;
}

export function installDomHelpers(): void {
	const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
	if (typeof proto.createEl === "function") return;

	proto.empty = function empty(this: HTMLElement): void {
		this.replaceChildren();
	};

	proto.createEl = function createEl(this: HTMLElement, tag: string, options: ElOptions = {}): HTMLElement {
		const el = document.createElement(tag);
		applyOptions(el, options);
		this.appendChild(el);
		return el;
	};

	proto.createDiv = function createDiv(this: HTMLElement, options: ElOptions = {}): HTMLElement {
		return (this as unknown as HTMLElement & { createEl(tag: string, options?: ElOptions): HTMLElement }).createEl("div", options);
	};

	proto.createSpan = function createSpan(this: HTMLElement, options: ElOptions = {}): HTMLElement {
		return (this as unknown as HTMLElement & { createEl(tag: string, options?: ElOptions): HTMLElement }).createEl("span", options);
	};

	proto.addClass = function addClass(this: HTMLElement, ...names: string[]): void {
		for (const name of names) {
			for (const item of name.split(/\s+/)) if (item) this.classList.add(item);
		}
	};

	proto.removeClass = function removeClass(this: HTMLElement, ...names: string[]): void {
		for (const name of names) this.classList.remove(name);
	};

	proto.hasClass = function hasClass(this: HTMLElement, name: string): boolean {
		return this.classList.contains(name);
	};

	proto.toggleClass = function toggleClass(this: HTMLElement, name: string, force?: boolean): void {
		this.classList.toggle(name, force);
	};

	proto.setText = function setText(this: HTMLElement, text: string): void {
		this.textContent = text;
	};

	proto.setCssStyles = function setCssStyles(this: HTMLElement, styles: Record<string, string>): void {
		for (const [name, value] of Object.entries(styles)) {
			if (name.startsWith("--")) this.style.setProperty(name, value);
			else (this.style as unknown as Record<string, string>)[name] = value;
		}
	};

	proto.hide = function hide(this: HTMLElement): void {
		this.style.display = "none";
	};

	proto.show = function show(this: HTMLElement): void {
		this.style.display = "";
	};

	proto.setAttr = function setAttr(this: HTMLElement, name: string, value: string): void {
		this.setAttribute(name, value);
	};
}
