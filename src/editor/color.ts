/**
 * CSS colour → #rrggbb for <input type="color">.
 *
 * The colour input only accepts hex, but hand-written linkStyle / style values
 * accept named colours, rgb(), rgba(), hsl() and var(). The panel shows the real
 * colour in its own swatch, so this helper only supplies a usable picker value.
 * Alpha colours have no exact hex form and deliberately return null.
 */

const NAMED: Record<string, string> = {
	black: "#000000",
	silver: "#c0c0c0",
	gray: "#808080",
	grey: "#808080",
	white: "#ffffff",
	maroon: "#800000",
	red: "#ff0000",
	purple: "#800080",
	fuchsia: "#ff00ff",
	magenta: "#ff00ff",
	green: "#008000",
	lime: "#00ff00",
	olive: "#808000",
	yellow: "#ffff00",
	navy: "#000080",
	blue: "#0000ff",
	teal: "#008080",
	aqua: "#00ffff",
	cyan: "#00ffff",
	orange: "#ffa500",
	gold: "#ffd700",
	pink: "#ffc0cb",
	brown: "#a52a2a",
	rebeccapurple: "#663399",
};

const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));

function channel(value: string): number | null {
	const pct = value.endsWith("%");
	const n = Number.parseFloat(value);
	if (!Number.isFinite(n)) return null;
	return clamp(Math.round(pct ? (n / 100) * 255 : n), 0, 255);
}

function alpha(value: string | undefined): number | null {
	if (value === undefined) return 1;
	const pct = value.endsWith("%");
	const n = Number.parseFloat(value);
	if (!Number.isFinite(n)) return null;
	return clamp(pct ? n / 100 : n, 0, 1);
}

const hex2 = (n: number): string => clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0");

function rgbToHex(r: number, g: number, b: number): string {
	return `#${hex2(r)}${hex2(g)}${hex2(b)}`;
}

function hslToHex(h: number, s: number, l: number): string {
	const hue = ((h % 360) + 360) % 360;
	const sat = clamp(s, 0, 1);
	const light = clamp(l, 0, 1);
	const c = (1 - Math.abs(2 * light - 1)) * sat;
	const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
	const m = light - c / 2;
	let r = 0;
	let g = 0;
	let b = 0;
	if (hue < 60) [r, g, b] = [c, x, 0];
	else if (hue < 120) [r, g, b] = [x, c, 0];
	else if (hue < 180) [r, g, b] = [0, c, x];
	else if (hue < 240) [r, g, b] = [0, x, c];
	else if (hue < 300) [r, g, b] = [x, 0, c];
	else [r, g, b] = [c, 0, x];
	return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/** Convert a CSS colour literal to lowercase #rrggbb, or null when it has no exact hex form. */
export function cssColorToHex(value: string | undefined, depth = 0): string | null {
	if (!value || depth > 2) return null;
	const text = value.trim().toLowerCase();
	if (!text || text === "transparent") return null;

	if (text.startsWith("#")) {
		const body = text.slice(1);
		if (body.length === 3 || body.length === 4) {
			const rgba = body.split("");
			if (!rgba.every((c) => /[0-9a-f]/.test(c))) return null;
			if (rgba.length === 4 && rgba[3] !== "f") return null;
			return `#${rgba[0]}${rgba[0]}${rgba[1]}${rgba[1]}${rgba[2]}${rgba[2]}`;
		}
		if (body.length === 6) return /^[0-9a-f]{6}$/.test(body) ? `#${body}` : null;
		if (body.length === 8) {
			if (!/^[0-9a-f]{8}$/.test(body)) return null;
			return body.endsWith("ff") ? `#${body.slice(0, 6)}` : null;
		}
		return null;
	}

	const rgb = /^rgba?\((.*)\)$/.exec(text);
	if (rgb) {
		const [main, slash] = rgb[1].split("/");
		const parts = main.trim().split(/[\s,]+/).filter(Boolean);
		if (parts.length < 3) return null;
		const a = alpha(slash ?? parts[3]);
		if (a !== 1) return null;
		const [r, g, b] = parts.slice(0, 3).map(channel);
		if (r === null || g === null || b === null) return null;
		return rgbToHex(r, g, b);
	}

	const hsl = /^hsla?\((.*)\)$/.exec(text);
	if (hsl) {
		const [main, slash] = hsl[1].split("/");
		const parts = main.trim().split(/[\s,]+/).filter(Boolean);
		if (parts.length < 3) return null;
		const a = alpha(slash ?? parts[3]);
		if (a !== 1) return null;
		const h = Number.parseFloat(parts[0].replace(/deg$/, ""));
		const s = Number.parseFloat(parts[1]);
		const l = Number.parseFloat(parts[2]);
		if (!Number.isFinite(h) || !Number.isFinite(s) || !Number.isFinite(l)) return null;
		return hslToHex(h, parts[1].endsWith("%") ? s / 100 : s, parts[2].endsWith("%") ? l / 100 : l);
	}

	if (NAMED[text]) return NAMED[text];

	// Browsers resolve the remaining named colours. jsdom (tests) has no CSS
	// engine, so this path simply returns null there.
	if (typeof document !== "undefined" && document.body) {
		try {
			const probe = document.createElement("span");
			probe.style.color = text;
			if (probe.style.color) {
				probe.style.position = "absolute";
				probe.style.visibility = "hidden";
				document.body.appendChild(probe);
				const computed = getComputedStyle(probe).color;
				probe.remove();
				if (computed && computed !== text) return cssColorToHex(computed, depth + 1);
			}
		} catch {
			return null;
		}
	}
	return null;
}
