import { consumeEditorEscape } from "./editor/escape";
import { PieForm } from "./editor/pieForm";
import { PieStage } from "./editor/pieStage";
import { SvgStageModal, type StageEditorOptions } from "./editor/svgStageModal";
import { t } from "./i18n";
import { parsePie, type PieDoc } from "./dataModel";

// 兼容既有调用的模型导入路径。
export { detectKind, parsePie, serializePie } from "./dataModel";
export type { DataKind, PieDoc } from "./dataModel";

export interface DataEditorOptions extends StageEditorOptions {
	initial?: PieDoc;
}

export class DataEditorModal extends SvgStageModal {
	private readonly form: PieForm;
	private pieStage!: PieStage;

	constructor(opts: DataEditorOptions) {
		super(opts, "pg-data");
		this.form = new PieForm(opts.initial ?? parsePie(opts.source), {
			touch: () => this.renderStage(),
			select: label => this.pieStage.select(label),
		});
	}

	onOpen(): void {
		this.modalEl.addClass("pg-data-modal");
		this.openWorkbench(t("饼图"), { width: "min(1040px, 92vw)", height: "min(860px, 86vh)" });
		this.form.resetHistory();
		this.buildBody();
	}

	private buildBody(): void {
		const body = this.contentEl;
		body.empty();
		const title = (value: string): void => { this.form.title = value; };
		this.buildHeader(this.form.title, title, title);
		const panel = body.createDiv({ cls: "pg-preview" });
		const head = panel.createDiv({ cls: "pg-preview-head" });
		head.createSpan({ cls: "pg-preview-label", text: t("预览") });
		const stage = this.mountStage(panel.createDiv({ cls: "pg-pie-stage" }), head, () => this.pieStage.fit());
		this.pieStage = new PieStage(stage, label => this.form.focusSlice(label));
		this.form.build(body, stage);
		body.append(panel);
		this.buildFooter(t("放弃"));
		this.renderStage();
	}

	protected revertAll(): void {
		this.stage.cancelGesture();
		this.form.reset(this.opts.source);
		this.buildBody();
	}

	protected currentSource(): string {
		return this.form.source();
	}

	protected afterRender(): void {
		this.pieStage.refresh();
		this.form.updateStats(this.pieStage.colors());
	}

	onEscapeKey(event: KeyboardEvent): void {
		const consumed = consumeEditorEscape(event, [
			() => this.stage.cancelGesture(),
			() => {
				const active = this.modalEl.ownerDocument.activeElement as HTMLElement | null;
				if (!active || !this.modalEl.contains(active) || !active.matches("input, textarea, select, [contenteditable=true]")) return false;
				active.blur();
				return true;
			},
		]);
		if (consumed) event.preventDefault();
		else this.close();
	}
}
