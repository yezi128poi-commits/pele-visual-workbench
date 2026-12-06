interface RealtimeWriteOptions {
	win: Window;
	source: () => string;
	write: (source: string) => Promise<boolean>;
	onCurrentSaved: () => void;
}

/** Serializes writes and keeps an in-flight revision from cleaning a newer draft. */
export class RealtimeWriteQueue {
	private revision = 0;
	private savedRevision = 0;
	private timer: number | null = null;
	private flushChain = Promise.resolve(true);
	private disposed = false;

	constructor(private readonly options: RealtimeWriteOptions) {}

	changed(): void {
		this.revision += 1;
		this.cancelTimer();
	}

	schedule(): void {
		if (this.disposed) return;
		this.cancelTimer();
		const revision = this.revision;
		const source = this.options.source();
		this.timer = this.options.win.setTimeout(() => {
			this.timer = null;
			if (!this.disposed) void this.enqueue(source, revision);
		}, 260);
	}

	flushNow(source = this.options.source()): Promise<boolean> {
		this.cancelTimer();
		return this.enqueue(source, this.revision);
	}

	async flushLatest(): Promise<boolean> {
		while (!this.disposed) {
			this.cancelTimer();
			const pending = this.flushChain;
			await pending;
			if (this.disposed) return false;
			if (pending !== this.flushChain) continue;
			if (this.savedRevision === this.revision) return true;
			const revision = this.revision;
			const saved = await this.flushNow();
			if (this.revision === revision) return saved;
		}
		return false;
	}

	dispose(): void {
		this.disposed = true;
		this.cancelTimer();
	}

	private cancelTimer(): void {
		if (this.timer === null) return;
		this.options.win.clearTimeout(this.timer);
		this.timer = null;
	}

	private enqueue(source: string, revision: number): Promise<boolean> {
		const run = this.flushChain.then(async () => {
			if (revision <= this.savedRevision) return true;
			const saved = await this.options.write(source);
			if (saved) {
				this.savedRevision = revision;
				if (!this.disposed && this.revision === revision) this.options.onCurrentSaved();
			}
			return saved;
		});
		this.flushChain = run.catch(() => false);
		return this.flushChain;
	}
}
