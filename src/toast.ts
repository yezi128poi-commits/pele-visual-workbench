/**
 * Lightweight app-level toast for short success feedback.
 *
 * Deliberately independent of Obsidian's Notice: the editor closes right after a
 * successful save, so the confirmation must outlive the modal and animate on its
 * own. Errors still use Notice because they need the host's longer, selectable
 * presentation.
 */

export type ToastKind = "success" | "info";

const HOST_CLASS = "pg-toast-host";
const TOAST_CLASS = "pg-toast";
const ENTER_MS = 160;
const EXIT_MS = 180;
const DEFAULT_MS = 2200;

let host: HTMLElement | null = null;
const timers = new Set<number>();

function removeTimer(id: number): void {
	timers.delete(id);
	window.clearTimeout(id);
}

/** Drop every toast and its host; used by tests and plugin unload. */
export function clearToasts(): void {
	for (const id of Array.from(timers)) removeTimer(id);
	host?.remove();
	host = null;
}

function ensureHost(): HTMLElement {
	if (host?.isConnected) return host;
	host = document.createElement("div");
	host.className = HOST_CLASS;
	host.setAttribute("aria-live", "polite");
	host.setAttribute("aria-atomic", "false");
	document.body.appendChild(host);
	return host;
}

function nextFrame(callback: () => void): void {
	if (typeof window.requestAnimationFrame === "function") window.requestAnimationFrame(() => callback());
	else window.setTimeout(callback, 0);
}

/**
 * Show one toast. Multiple calls stack vertically; each disappears on its own.
 * The text is plain text (never HTML) so callers can pass translated strings.
 */
export function showToast(message: string, kind: ToastKind = "success", duration = DEFAULT_MS): HTMLElement | null {
	if (typeof document === "undefined" || !document.body) return null;
	const root = ensureHost();
	const el = document.createElement("div");
	el.className = `${TOAST_CLASS} is-${kind}`;
	el.setAttribute("role", "status");

	const icon = document.createElement("span");
	icon.className = "pg-toast-icon";
	icon.textContent = kind === "success" ? "✓" : "i";
	icon.setAttribute("aria-hidden", "true");

	const text = document.createElement("span");
	text.className = "pg-toast-text";
	text.textContent = message;

	el.append(icon, text);
	root.appendChild(el);

	nextFrame(() => el.classList.add("is-in"));

	const exit = window.setTimeout(() => {
		timers.delete(exit);
		if (!el.isConnected) return;
		el.classList.remove("is-in");
		el.classList.add("is-out");
		const id = window.setTimeout(() => {
			timers.delete(id);
			el.remove();
			if (host && host.childElementCount === 0) {
				host.remove();
				host = null;
			}
		}, EXIT_MS);
		timers.add(id);
	}, Math.max(ENTER_MS, duration));
	timers.add(exit);
	return el;
}
