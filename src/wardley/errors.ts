export class WardleyUnsupportedError extends Error {
	constructor(
		readonly reason: string,
		readonly line: number,
		readonly text: string,
	) {
		super(reason);
		this.name = "WardleyUnsupportedError";
	}
}

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

export function wardleyErrorLine(error: unknown): number | undefined {
	return error instanceof WardleyUnsupportedError ? error.line : undefined;
}

export function wardleyErrorMessage(error: unknown): string {
	return messageOf(error);
}
