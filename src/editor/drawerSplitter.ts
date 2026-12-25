import type { EditorRuntime } from "./runtime";

/** Binds a splitter gesture to its modal window and releases every listener with the editor runtime. */
export function bindDrawerSplitter(
	handle: HTMLElement,
	runtime: EditorRuntime,
	onResize: (deltaX: number, deltaY: number, phase: "start" | "move") => void,
): void {
	const { win } = runtime;
	let active: (() => void) | null = null;
	const onPointerDown = (event: PointerEvent): void => {
		if (event.button !== 0) return;
		event.preventDefault();
		active?.();
		const startX = event.clientX;
		const startY = event.clientY;
		const pointerId = event.pointerId;
		const onMove = (next: PointerEvent): void => {
			if (next.pointerId === pointerId) onResize(next.clientX - startX, next.clientY - startY, "move");
		};
		const finish = (): void => {
			win.removeEventListener("pointermove", onMove);
			win.removeEventListener("pointerup", onPointerUp);
			win.removeEventListener("pointercancel", onPointerUp);
			win.removeEventListener("blur", finish);
			active = null;
		};
		const onPointerUp = (next: PointerEvent): void => {
			if (next.pointerId === pointerId) finish();
		};
		active = finish;
		onResize(0, 0, "start");
		win.addEventListener("pointermove", onMove);
		win.addEventListener("pointerup", onPointerUp);
		win.addEventListener("pointercancel", onPointerUp);
		win.addEventListener("blur", finish);
	};
	const release = (): void => {
		handle.removeEventListener("pointerdown", onPointerDown);
		active?.();
	};
	runtime.onDispose(release);
	handle.addEventListener("pointerdown", onPointerDown);
}

/** Shared row sizing for drawers below a canvas, with the preview beside or below it. */
export function bindVerticalDrawerSplitter(
	layout: HTMLElement,
	drawer: HTMLElement,
	handle: HTMLElement,
	runtime: EditorRuntime,
): () => void {
	const { win } = runtime;
	let height = Math.round(win.innerHeight * 0.24);
	let startHeight = height;
	const apply = (): void => {
		handle.hidden = drawer.hidden;
		if (drawer.hidden) {
			layout.style.gridTemplateRows = "";
			return;
		}
		const stacked = win.innerWidth <= 900;
		const minimumOtherRows = stacked ? 344 : 192;
		height = Math.max(150, Math.min(layout.clientHeight - minimumOtherRows, height));
		layout.style.gridTemplateRows = stacked
			? `minmax(180px, 1.4fr) ${height}px minmax(140px, 1fr)`
			: `minmax(180px, 1fr) ${height}px`;
	};
	win.addEventListener("resize", apply);
	runtime.onDispose(() => win.removeEventListener("resize", apply));
	bindDrawerSplitter(handle, runtime, (_dx, dy, phase) => {
		if (phase === "start") {
			startHeight = height;
			return;
		}
		height = startHeight - dy;
		apply();
	});
	return apply;
}
