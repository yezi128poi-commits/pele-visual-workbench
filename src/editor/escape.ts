/** Esc consumes one layer at a time; focus is the first layer, not a shortcut to close. */
export type EscapeStep = "blur-input" | "close-overlay" | "clear-selection" | "close-editor";

export interface EscapeState {
	/** A text field / textarea / contenteditable currently owns the keyboard. */
	typing: boolean;
	/** The quick-preset menu or another canvas overlay is open. */
	overlayOpen: boolean;
	/** A node, edge or subgraph is selected. */
	hasSelection: boolean;
}

/**
 * Order: input focus → overlay → selection → editor.
 *
 * The first Esc while typing only leaves the field. It never closes the editor
 * by itself, so the documented overlay/selection/close order still applies to
 * every subsequent Esc and the final close always reaches the dirty guard.
 */
export function decideEscapeStep(state: EscapeState): EscapeStep {
	if (state.typing) return "blur-input";
	if (state.overlayOpen) return "close-overlay";
	if (state.hasSelection) return "clear-selection";
	return "close-editor";
}

export type EscapeLayer = (event: KeyboardEvent) => boolean;

/** Layers own their event handling. The caller owns the final close. */
export function consumeEditorEscape(event: KeyboardEvent, layers: readonly EscapeLayer[]): boolean {
	if (event.defaultPrevented) return true;
	return layers.some((layer) => layer(event));
}
