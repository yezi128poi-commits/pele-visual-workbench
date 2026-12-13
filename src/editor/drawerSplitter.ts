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
