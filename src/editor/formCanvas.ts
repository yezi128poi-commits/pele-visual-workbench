import type { FormValues, Row } from "../formValues";

/**
 * Optional direct-manipulation surface mounted above a FormSpec's fields.
 *
 * A canvas owns pointer/keyboard interaction, but never writes Mermaid itself:
 * it mutates the row objects in the form value map and asks the host to sync the
 * table, refresh the Pele preview and record one undo step. Keeping this
 * contract generic lets later diagram-specific canvases share the same modal
 * lifecycle without growing BuilderModal conditionals.
 */
export interface FormCanvasHost {
	values: FormValues;
	floatingRoot?: HTMLElement;
	rows(key: string): Row[];
	/** Append one row, repaint the table/preview and record one undo step. */
	addRow(initial?: Partial<Row>): number;
	markChanged(options?: {
		/** Record exactly one undo step (drag end, keyboard nudge, delete). */
		history?: boolean;
		/** Rebuild the row table (add/delete/reorder). */
		rebuildRows?: boolean;
		/** Refresh the canvas from the value map (table/header edits, undo). */
		refreshCanvas?: boolean;
		/** Focus this row index after a rebuild (delete keeps keyboard position). */
		focusIndex?: number;
	}): void;
	notify(message: string): void;
}

export interface FormCanvasController {
	/** Re-read values; preserves focus on the point at row index when provided. */
	refresh(focusIndex?: number): void;
	/** Cancel an in-progress drag and restore its starting coordinates. */
	cancel(): boolean;
	/** Commit an open local editor before the host saves. */
	commitEditor?(): boolean;
	/** Cancel any drag and remove window listeners. */
	destroy(): void;
}

export interface FormCanvasSpec {
	label: string;
	help?: string;
	/**
	 * Opt into a collapsible fields drawer below the canvas. The drawer starts
	 * closed so the canvas and preview own the work area; toggling it only
	 * changes layout, never values or history.
	 */
	formDrawer?: boolean;
	mount(container: HTMLElement, host: FormCanvasHost): FormCanvasController;
}
