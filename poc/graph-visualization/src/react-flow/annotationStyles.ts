import type { ShapeAnnotation } from "../shared/annotations";
export const ANNOTATION_COLORS = {
  gray: "#53657b", blue: "#346dcb", green: "#39785b", yellow: "#8b681d", red: "#a94753", purple: "#8051aa",
} as const;
export const ANNOTATION_TEXT_SIZE = { small: 14, medium: 20, large: 28 } as const;
// Light surface inks keep underlying lines legible. Text and outlines retain
// the higher contrast palette, including unfilled boundaries.
export const SHAPE_INKS = {
  gray: "#b7bbb3", blue: "#8db7dc", green: "#a6cbc2", yellow: "#edc47e", red: "#e4a08c", purple: "#beaeda",
} as const;
export const RECTANGLE_FILL = { none: 0, light: 0.10, medium: 0.22 } as const;
export const RECTANGLE_BORDER = { thin: 1, normal: 2, thick: 4 } as const;
export function rectangleStyle(rectangle: ShapeAnnotation) {
  return { color: ANNOTATION_COLORS[rectangle.color], opacity: RECTANGLE_FILL[rectangle.fill], border: RECTANGLE_BORDER[rectangle.border] };
}
