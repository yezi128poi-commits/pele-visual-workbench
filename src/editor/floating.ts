import { t } from "../i18n";

/** Helpers for menus/inputs that are `position: fixed` but live inside the modal.
 *
 *  A `position: fixed` element normally positions against the viewport — but any
 *  ancestor that creates a containing block (transform, filter, backdrop-filter,
 *  contain: paint, will-change…) re-anchors it. Obsidian's modal does that, so
 *  `left: clientX` lands offset by the modal's own position: the classic
 *  "popup drifts away from the node" bug.
 *
 *  Guessing at CSS properties is fragile (the modal uses `contain`, not
 *  `transform`), so measure it: put a 1×1 fixed probe at 0,0 inside the same
 *  parent and read where it actually lands. That offset is the origin everything
 *  in this parent is positioned against.
 */

export interface Origin {
	dx: number;
	dy: number;
}

export function fixedOrigin(el: HTMLElement): Origin {
	const doc = el.ownerDocument;
	const host = el.parentElement ?? doc.body;
	const probe = doc.createElement("div");
	probe.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
	host.appendChild(probe);
	const rect = probe.getBoundingClientRect();
	probe.remove();
	return { dx: rect.left, dy: rect.top };
}

/** Place a fixed-position element at viewport coordinates, clamped to the window. */
export function placeFixed(el: HTMLElement, x: number, y: number, margin = 8): void {
	const origin = fixedOrigin(el);
	const doc = el.ownerDocument;
	const win = doc.defaultView;
	const width = el.offsetWidth || 160;
	const height = el.offsetHeight || 40;
	const maxX = (win?.innerWidth ?? doc.documentElement.clientWidth) - width - margin;
	const maxY = (win?.innerHeight ?? doc.documentElement.clientHeight) - height - margin;
	const left = Math.max(margin, Math.min(x, maxX)) - origin.dx;
	const top = Math.max(margin, Math.min(y, maxY)) - origin.dy;
	el.style.left = `${Math.round(left)}px`;
	el.style.top = `${Math.round(top)}px`;
}

export interface AnchoredEditor {
	commit(): boolean;
	dismiss(restoreFocus?: boolean): boolean;
}

/** One local form draft, with lifetime confined to its modal and owner window. */
export function openAnchoredEditor(
	parent: HTMLElement,
	anchor: HTMLElement,
	label: string,
	build: (form: HTMLFormElement) => () => string | null,
	onDismiss: () => void,
	focusTarget: () => HTMLElement | null = () => anchor,
): AnchoredEditor {
	const win = parent.ownerDocument.defaultView;
	const form = parent.createEl("form", {
		cls: "pg-anchored-editor",
		attr: { role: "dialog", "aria-label": label },
	});
	form.noValidate = true;
	const apply = build(form);
	const feedback = form.createDiv({ cls: "pg-anchored-error", attr: { role: "alert" } });
	const actions = form.createDiv({ cls: "pg-anchored-actions" });
	const cancel = actions.createEl("button", { type: "button", text: t("取消") });
	actions.createEl("button", { type: "submit", cls: "mod-cta", text: t("确定") });
	let closed = false;

	const position = (): void => {
		if (!anchor.isConnected) {
			dismiss();
			return;
		}
		const rect = anchor.getBoundingClientRect();
		placeFixed(form, rect.left, rect.bottom + 6);
	};
	const outside = (event: PointerEvent): void => {
		const path = event.composedPath();
		const save = parent.querySelector(".pg-footer .mod-cta");
		if (path.includes(form) || (save && path.includes(save))) return;
		dismiss();
	};
	function dismiss(restoreFocus = false): boolean {
		if (closed) return false;
		closed = true;
		win?.removeEventListener("pointerdown", outside, true);
		win?.removeEventListener("scroll", position, true);
		win?.removeEventListener("resize", position);
		form.remove();
		onDismiss();
		if (restoreFocus) focusTarget()?.focus({ preventScroll: true });
		return true;
	}
	const commit = (): boolean => {
		if (closed) return true;
		const error = apply();
		if (error !== null) {
			feedback.textContent = error;
			position();
			const first = form.querySelector<HTMLElement>("input, select, textarea");
			if (!form.contains(form.ownerDocument.activeElement)) first?.focus({ preventScroll: true });
			return false;
		}
		dismiss(true);
		return true;
	};
	form.addEventListener("submit", (event) => {
		event.preventDefault();
		commit();
	});
	form.addEventListener("keydown", (event) => {
		if (event.isComposing) return;
		if (event.key === "Escape") dismiss(true);
		else if (event.key === "Enter" && (event.target as Element | null)?.localName === "input" &&
			(event.target as HTMLInputElement).type !== "checkbox" && !(event.ctrlKey || event.metaKey || event.altKey)) commit();
		else return;
		event.preventDefault();
		event.stopPropagation();
	});
	cancel.addEventListener("click", () => dismiss(true));
	win?.addEventListener("pointerdown", outside, true);
	win?.addEventListener("scroll", position, true);
	win?.addEventListener("resize", position);
	position();
	form.querySelector<HTMLElement>("input, select, textarea")?.focus({ preventScroll: true });
	return { commit, dismiss };
}
