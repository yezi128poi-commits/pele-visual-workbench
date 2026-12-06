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
	const host = el.parentElement ?? document.body;
	const probe = document.createElement("div");
	probe.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
	host.appendChild(probe);
	const rect = probe.getBoundingClientRect();
	probe.remove();
	return { dx: rect.left, dy: rect.top };
}

/** Place a fixed-position element at viewport coordinates, clamped to the window. */
export function placeFixed(el: HTMLElement, x: number, y: number, margin = 8): void {
	const origin = fixedOrigin(el);
	const width = el.offsetWidth || 160;
	const height = el.offsetHeight || 40;
	const left = Math.min(Math.max(margin, x - origin.dx), window.innerWidth - width - margin);
	const top = Math.min(Math.max(margin, y - origin.dy), window.innerHeight - height - margin);
	el.setCssStyles({ left: `${Math.round(left)}px`, top: `${Math.round(top)}px` });
}
