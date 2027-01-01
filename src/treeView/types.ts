export interface TreeFields {
	name: string;
	isDir: boolean;
	icon: string;
	className: string;
	comment: string;
}

export interface TreeViewNode extends TreeFields {
	id: string;
	children: TreeViewNode[];
	original?: TreeFields & { prefix: string; body: string; depth: number };
}

export interface TreeViewDoc {
	roots: TreeViewNode[];
	style: "indent" | "box";
	boxRoots: boolean;
	issues: Array<{ text: string; line: number }>;
	/** Physical slots for nodes. All other lines, including the header, are opaque. */
	lines: string[];
	slots: number[];
	endings: string[];
	base: string;
	indent: string;
	nextId: number;
}
