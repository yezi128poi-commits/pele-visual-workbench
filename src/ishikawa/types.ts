export interface IshikawaNode {
	id: string;
	text: string;
	children: IshikawaNode[];
	original?: {
		line: number;
		depth: number;
		text: string;
		prefix: string;
		suffix: string;
	};
}

export interface IshikawaDoc {
	source: string;
	roots: IshikawaNode[];
	lines: string[];
	endings: string[];
	slots: number[];
	baseLevel?: number;
	base: string;
	indent: string;
	nextId: number;
	issues: Array<{ line: number; text: string }>;
}
