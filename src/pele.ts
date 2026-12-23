/** Rendering contract provided by the Obsidian host. */
export interface Pele {
	render(source: string, options?: Record<string, unknown>): { svg: string };
	parse?(source: string): unknown;
	supports?(source: string): boolean;
}
