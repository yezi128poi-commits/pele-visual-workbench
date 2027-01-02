export interface TreemapNode {
	id: string;
	kind: "section" | "leaf";
	name: string;
	value?: number;
	rawValue?: string;
	className?: string;
	children: TreemapNode[];
	original?: {
		line: number;
		depth: number;
		prefix: string;
		quote: string;
		separator?: string;
		raw: string;
		rawValue?: string;
	};
}

export interface TreemapDoc {
	source: string;
	lines: string[];
	endings: string[];
	slots: number[];
	roots: TreemapNode[];
	base: string;
	indent: string;
	nextId: number;
	issues: Array<{ line: number; text: string }>;
	definedClasses: string[];
}
