export const DIRECTIONS = ["TB", "LR", "BT", "RL"] as const;

export type Direction = (typeof DIRECTIONS)[number];

export function normalizeDirection(value: string): string {
	const up = (value || "").toUpperCase();
	if (up === "TD") return "TB";
	return up === "TB" || up === "LR" || up === "BT" || up === "RL" ? up : "TB";
}
