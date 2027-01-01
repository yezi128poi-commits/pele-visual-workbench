import { t } from "../i18n";
import type { WardleyDoc, WardleyDraft, WardleyDraftStage, WardleyIssue, WardleyStage } from "./types";

export function wardleyDraft(doc: WardleyDoc): WardleyDraft {
	return {
		title: doc.title,
		accTitle: doc.accTitle,
		accDescr: doc.accDescr,
		stages: doc.stages.map((stage, index) => ({
			id: "stage-" + index,
			name: stage.name,
			secondName: stage.secondName ?? "",
			boundary: stage.boundary,
		})),
		nodes: doc.nodes.map((node) => ({
			readOnly: node.readOnly,
			nameLocked: node.nameLocked,
			id: node.id,
			kind: node.kind,
			name: node.name,
			visibility: node.visibility,
			evolution: node.evolution,
			visibilityStyle: node.visibilityStyle,
			evolutionStyle: node.evolutionStyle,
			strategy: node.strategy,
			inertia: node.inertia,
		})),
		links: doc.links.map((link) => ({
			id: link.id,
			from: link.from,
			to: link.to,
			dashed: link.dashed,
			flow: link.flow,
			label: link.label ?? "",
		})),
		evolves: doc.evolves.map((evolve) => ({
			id: evolve.id,
			component: evolve.component,
			target: evolve.target,
			targetStyle: evolve.targetStyle,
		})),
		notes: doc.notes.map((note) => ({
			id: note.id,
			text: note.text,
			visibility: note.visibility,
			evolution: note.evolution,
			visibilityStyle: note.visibilityStyle,
			evolutionStyle: note.evolutionStyle,
		})),
	};
}

export function cloneWardleyDraft(draft: WardleyDraft): WardleyDraft {
	return {
		...draft,
		stages: draft.stages.map((stage) => ({ ...stage })),
		nodes: draft.nodes.map((node) => ({ ...node })),
		links: draft.links.map((link) => ({ ...link })),
		evolves: draft.evolves.map((evolve) => ({ ...evolve })),
		notes: draft.notes.map((note) => ({ ...note })),
	};
}

export function wardleyDraftEqual(a: WardleyDraft, b: WardleyDraft): boolean {
	return JSON.stringify(a) === JSON.stringify(b);
}

export function sameStage(a: WardleyStage, b: WardleyDraftStage): boolean {
	return a.name === b.name && (a.secondName ?? "") === b.secondName && a.boundary === b.boundary;
}

function checkStages(stages: WardleyDraftStage[], issues: WardleyIssue[]): void {
	const withBoundary = stages.filter((stage) => stage.boundary !== undefined).length;
	if (withBoundary > 0 && withBoundary !== stages.length) {
		issues.push({ message: t("阶段边界必须全部提供或全部省略。") });
		return;
	}
	if (withBoundary === stages.length && stages.length > 0) {
		let previous = 0;
		for (const stage of stages) {
			if (stage.boundary === undefined || stage.boundary <= previous || stage.boundary > 1) {
				issues.push({ message: t("阶段边界必须严格递增且不超过 1.0。") });
				return;
			}
			previous = stage.boundary;
		}
		if (Math.abs(previous - 1) > 1e-9) issues.push({ message: t("阶段边界最后一项必须是 1.0。") });
	}
}

export function validateWardleyDraft(draft: WardleyDraft): WardleyIssue[] {
	const issues: WardleyIssue[] = [];
	const names = new Set<string>();
	for (const node of draft.nodes) {
		if (!node.name.trim()) issues.push({ nodeId: node.id, message: t("节点名不能为空。") });
		if (node.kind === "anchor" && (node.strategy || node.inertia)) {
			issues.push({ nodeId: node.id, message: t("anchor 不支持 strategy / inertia。") });
		}
		if (names.has(node.name)) issues.push({ nodeId: node.id, message: t("节点名不能重复。") });
		names.add(node.name);
		if (!Number.isFinite(node.visibility) || node.visibility < 0 || node.visibility > 100) {
			issues.push({ nodeId: node.id, message: t("visibility 必须在 0–100 之间。") });
		}
		if (!Number.isFinite(node.evolution) || node.evolution < 0 || node.evolution > 100) {
			issues.push({ nodeId: node.id, message: t("evolution 必须在 0–100 之间。") });
		}
	}
	for (const link of draft.links) {
		if (!names.has(link.from) || !names.has(link.to)) issues.push({ linkId: link.id, message: t("连线端点不存在。") });
		if (link.label.includes("\n") || link.label.includes("\r")) issues.push({ linkId: link.id, message: t("连线标签不能换行。") });
		if (link.label.includes("%%")) issues.push({ linkId: link.id, message: t("连线标签不能包含 %% 注释起始符。") });
	}
	for (const evolve of draft.evolves) {
		if (!names.has(evolve.component)) issues.push({ evolveId: evolve.id, message: t("evolve 引用的组件不存在。") });
		if (!Number.isFinite(evolve.target) || evolve.target < 0 || evolve.target > 100) {
			issues.push({ evolveId: evolve.id, message: t("evolve 目标必须在 0–100 之间。") });
		}
	}
	for (const note of draft.notes) {
			if (note.text.includes("\n") || note.text.includes("\r")) issues.push({ noteId: note.id, message: t("note 文本不能换行。") });
		if (!Number.isFinite(note.visibility) || note.visibility < 0 || note.visibility > 100) {
			issues.push({ noteId: note.id, message: t("note visibility 必须在 0–100 之间。") });
		}
		if (!Number.isFinite(note.evolution) || note.evolution < 0 || note.evolution > 100) {
			issues.push({ noteId: note.id, message: t("note evolution 必须在 0–100 之间。") });
		}
	}
	checkStages(draft.stages, issues);
	return issues;
}
