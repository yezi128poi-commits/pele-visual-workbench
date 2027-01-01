export type WardleyKind = "anchor" | "component";

export type WardleyCoordStyle = "fraction" | "percent";

export type WardleyFlow = "none" | "forward" | "backward" | "both";

export type WardleyStrategy = "build" | "buy" | "outsource" | "market";

export interface Span {
	start: number;
	end: number;
}

export interface WardleyStage {
	name: string;
	secondName?: string;
	boundary?: number;
}

export interface WardleyNode {
	readonly readOnly?: boolean;
	readonly nameLocked?: boolean;
	id: string;
	kind: WardleyKind;
	name: string;
	visibility: number;
	evolution: number;
	visibilityStyle: WardleyCoordStyle;
	evolutionStyle: WardleyCoordStyle;
	strategy?: WardleyStrategy;
	inertia: boolean;
	line: number;
	bodyIndex: number;
	indent: string;
	suffix: string;
	gap: string;
	nameToken: string;
	visibilityToken: string;
	evolutionToken: string;
	visibilitySpan: Span;
	evolutionSpan: Span;
	/** ] 之后、行尾注释之前的原文，包含 label / strategy / inertia */
	tail: string;
	labelRaw: string;
	raw: string;
	attachedStart: number;
}

export interface WardleyLink {
	id: string;
	from: string;
	to: string;
	dashed: boolean;
	flow: WardleyFlow;
	label?: string;
	labelStyle: "arrow" | "tail" | "none";
	line: number;
	bodyIndex: number;
	indent: string;
	suffix: string;
	fromToken: string;
	toToken: string;
	fromSpan: Span;
	toSpan: Span;
	raw: string;
	attachedStart: number;
}

export interface WardleyEvolve {
	id: string;
	component: string;
	target: number;
	targetStyle: WardleyCoordStyle;
	line: number;
	bodyIndex: number;
	indent: string;
	suffix: string;
	componentToken: string;
	componentSpan: Span;
	targetToken: string;
	targetSpan: Span;
	raw: string;
	attachedStart: number;
}

export interface WardleyNote {
	id: string;
	text: string;
	visibility: number;
	evolution: number;
	visibilityStyle: WardleyCoordStyle;
	evolutionStyle: WardleyCoordStyle;
	line: number;
	bodyIndex: number;
	indent: string;
	suffix: string;
	textToken: string;
	textSpan: Span;
	visibilityToken: string;
	evolutionToken: string;
	visibilitySpan: Span;
	evolutionSpan: Span;
	raw: string;
	attachedStart: number;
}

export interface WardleyReadOnlyBlock {
	readonly readOnly: true;
	readonly kind: string;
	readonly line: number;
	readonly endLine: number;
	readonly raw: string;
	readonly parent?: string;
}

export interface WardleyDoc {
	readonly readOnlyBlocks: WardleyReadOnlyBlock[];
	source: string;
	eol: string;
	finalNewline: boolean;
	leading: string[];
	keywordRaw: string;
	title: string;
	accTitle: string;
	accDescr: string;
	sizeRaw: string;
	stages: WardleyStage[];
	nodes: WardleyNode[];
	links: WardleyLink[];
	evolves: WardleyEvolve[];
	notes: WardleyNote[];
}

export interface WardleyDraftStage {
	id: string;
	name: string;
	secondName: string;
	boundary?: number;
}

export interface WardleyDraftNode {
	readonly readOnly?: boolean;
	readonly nameLocked?: boolean;
	id: string;
	kind: WardleyKind;
	name: string;
	visibility: number;
	evolution: number;
	visibilityStyle: WardleyCoordStyle;
	evolutionStyle: WardleyCoordStyle;
	strategy?: WardleyStrategy;
	inertia: boolean;
}

export interface WardleyDraftLink {
	id: string;
	from: string;
	to: string;
	dashed: boolean;
	flow: WardleyFlow;
	label: string;
}

export interface WardleyDraftEvolve {
	id: string;
	component: string;
	target: number;
	targetStyle: WardleyCoordStyle;
}

export interface WardleyDraftNote {
	id: string;
	text: string;
	visibility: number;
	evolution: number;
	visibilityStyle: WardleyCoordStyle;
	evolutionStyle: WardleyCoordStyle;
}

export interface WardleyDraft {
	title: string;
	accTitle: string;
	accDescr: string;
	stages: WardleyDraftStage[];
	nodes: WardleyDraftNode[];
	links: WardleyDraftLink[];
	evolves: WardleyDraftEvolve[];
	notes: WardleyDraftNote[];
}

export interface WardleyIssue {
	message: string;
	nodeId?: string;
	linkId?: string;
	evolveId?: string;
	noteId?: string;
}
