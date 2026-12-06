/**
 * Small snapshot undo stack used by form editors.
 *
 * The editor snapshots the whole form value map instead of recording commands:
 * FormSpec already has a lossless parser/serializer, so restoring a snapshot is
 * the same path as opening the editor again. Identical consecutive snapshots are
 * ignored, which lets callers record after a drag or a text field change without
 * worrying about duplicate steps.
 */
export class SnapshotHistory {
	private entries: string[] = [];
	private at = -1;

	constructor(private readonly limit = 60) {}

	reset(snapshot: string): void {
		this.entries = [snapshot];
		this.at = 0;
	}

	/** Returns false when the snapshot is identical to the current step. */
	push(snapshot: string): boolean {
		if (this.at < 0) {
			this.reset(snapshot);
			return true;
		}
		if (this.entries[this.at] === snapshot) return false;
		this.entries = this.entries.slice(0, this.at + 1);
		this.entries.push(snapshot);
		if (this.entries.length > this.limit) this.entries.shift();
		this.at = this.entries.length - 1;
		return true;
	}

	undo(): string | null {
		if (!this.canUndo) return null;
		this.at -= 1;
		return this.entries[this.at] ?? null;
	}

	redo(): string | null {
		if (!this.canRedo) return null;
		this.at += 1;
		return this.entries[this.at] ?? null;
	}

	get canUndo(): boolean {
		return this.at > 0;
	}

	get canRedo(): boolean {
		return this.at >= 0 && this.at < this.entries.length - 1;
	}

	get current(): string | null {
		return this.entries[this.at] ?? null;
	}
}
