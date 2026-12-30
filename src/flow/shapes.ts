import { t } from "../i18n";
import { delimsOf, type Shape } from "./syntax";

export const SHAPES: Array<{ shape: Shape; label: string; open: string; close: string }> = (
	[
		["rect", () => t("矩形")],
		["round", () => t("圆角")],
		["stadium", () => t("胶囊")],
		["subroutine", () => t("子程序")],
		["cylinder", () => t("数据库")],
		["circle", () => t("圆形")],
		["doublecircle", () => t("双圆")],
		["asymmetric", () => t("旗帜")],
		["diamond", () => t("菱形")],
		["hexagon", () => t("六边形")],
		["parallelogram", () => t("平行四边形")],
		["parallelogram-alt", () => t("反平行四边形")],
		["trapezoid", () => t("梯形")],
		["trapezoid-alt", () => t("反梯形")],
	] as Array<[Shape, () => string]>
).map(([shape, label]) => ({ ...delimsOf(shape), shape, get label() { return label(); } }));

export function shapeDelims(shape: Shape): { open: string; close: string } {
	const d = delimsOf(shape);
	return { open: d.open, close: d.close };
}
