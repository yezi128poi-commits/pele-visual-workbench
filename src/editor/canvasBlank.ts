import type { EditorRuntime } from "./runtime";

export interface CanvasBlankHandler {
	suppressNextClick(): void;
	destroy(): void;
}

/** Ignores controls, diagram objects, and native scrollbar gutters before reporting canvas whitespace. */
export function bindCanvasBlank(
	host: HTMLElement,
	runtime: EditorRuntime,
	interactiveSelector: string,
	onBlank: () => void,
): CanvasBlankHandler {
	const { win } = runtime;
	let suppressTimer: number | null = null;
	let suppress = false;
	const onClick = (event: MouseEvent): void => {
		if (suppress) {
			suppress = false;
			if (suppressTimer !== null) win.clearTimeout(suppressTimer);
			suppressTimer = null;
			return;
		}
		const target = event.target as Element | null;
		if (typeof target?.closest === "function" && target.closest(interactiveSelector)) return;
		const bounds = host.getBoundingClientRect();
		const x = event.clientX - bounds.left;
		const y = event.clientY - bounds.top;
		if (x < host.clientLeft || y < host.clientTop
			|| x >= host.clientLeft + host.clientWidth
			|| y >= host.clientTop + host.clientHeight) return;
		onBlank();
	};
	host.addEventListener("click", onClick, true);
	const cleanup = (): void => {
		host.removeEventListener("click", onClick, true);
		if (suppressTimer !== null) win.clearTimeout(suppressTimer);
		suppressTimer = null;
		suppress = false;
	};
	let cleaned = false;
	const dispose = (): void => {
		if (cleaned) return;
		cleaned = true;
		cleanup();
	};
	const release = runtime.onDispose(dispose);
	return {
		suppressNextClick(): void {
			suppress = true;
			if (suppressTimer !== null) win.clearTimeout(suppressTimer);
			suppressTimer = win.setTimeout(() => {
				suppress = false;
				suppressTimer = null;
			}, 250);
		},
		destroy(): void {
			release();
			dispose();
		},
	};
}
