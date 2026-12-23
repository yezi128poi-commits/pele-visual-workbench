import type { EditorRuntime } from "./runtime";

export interface ModalSizing {
	sizeRatio?: { width?: number; height?: number };
	onResize?(width: number, height: number): void;
}

export interface ModalSizePolicy {
	width: string;
	height: string | ((win: Window, ratio: number | undefined) => string);
	minWidthForRatio?: number;
	minHeightForRatio?: number;
}

export function applyModalSize(
	modal: HTMLElement, win: Window, ratio: ModalSizing["sizeRatio"], policy: ModalSizePolicy,
): void {
	const validRatio = (value: number | undefined): number | undefined => value && value > 0.25 && value <= 1 ? value : undefined;
	const widthRatio = validRatio(ratio?.width);
	const heightRatio = validRatio(ratio?.height);
	const width = widthRatio && win.innerWidth >= (policy.minWidthForRatio ?? 0)
		? Math.round(win.innerWidth * widthRatio) + "px" : policy.width;
	const height = typeof policy.height === "function" ? policy.height(win, heightRatio)
		: heightRatio && win.innerHeight >= (policy.minHeightForRatio ?? 0)
			? Math.round(win.innerHeight * heightRatio) + "px" : policy.height;
	modal.setCssStyles({ width, height });
}

/** Bind a grip to the modal's window and persist its ratio on pointerup. */
export function bindModalResizer(
	modal: HTMLElement,
	handle: HTMLElement,
	runtime: EditorRuntime,
	onResize?: (width: number, height: number) => void,
): void {
	const { doc, win } = runtime;
	runtime.onDispose(() => handle.remove());
	let releaseResize: (() => void) | undefined;
	handle.addEventListener("pointerdown", (event) => {
		event.preventDefault();
		event.stopPropagation();
		releaseResize?.();
		const rect = modal.getBoundingClientRect();
		const onMove = (move: PointerEvent): void => {
			const width = Math.min(Math.max(620, rect.width + move.clientX - event.clientX), win.innerWidth - 48);
			const height = Math.min(Math.max(420, rect.height + move.clientY - event.clientY), win.innerHeight - 48);
			modal.setCssStyles({ width: `${Math.round(width)}px`, height: `${Math.round(height)}px` });
		};
		const onUp = (): void => {
			releaseResize?.();
			const size = modal.getBoundingClientRect();
			onResize?.(size.width / win.innerWidth, size.height / win.innerHeight);
		};
		const onCancel = (): void => releaseResize?.();
		releaseResize = runtime.onDispose(() => {
			win.removeEventListener("pointermove", onMove);
			win.removeEventListener("pointerup", onUp);
			win.removeEventListener("pointercancel", onCancel);
			doc.body.removeClass("pg-resizing");
			releaseResize = undefined;
		});
		doc.body.addClass("pg-resizing");
		win.addEventListener("pointermove", onMove);
		win.addEventListener("pointerup", onUp);
		win.addEventListener("pointercancel", onCancel);
	});
}
