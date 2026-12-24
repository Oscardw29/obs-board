import type { BoardElement, ElementPatchEntry } from "@/types/board";
import type { WorldRect } from "./geometry.ts";

export type Corner = "nw" | "ne" | "se" | "sw";

const MIN_SIZE = 20;

/** Every field `scaleElements` can change. */
export const SCALED_FIELDS: Array<keyof BoardElement> = [
  "x",
  "y",
  "width",
  "height",
  "x1",
  "y1",
  "x2",
  "y2",
  "strokeWidth",
  "borderRadius",
  "fontSize",
  "letterSpacing",
  "textStrokeWidth",
  "textBorderRadius",
  "textPaddingScale",
];

export const roundCents = (value: number) => Math.round(value * 100) / 100;

/** Sizes that grow with the element, with the values StageElement draws when they are missing. */
function drawnSizes(el: BoardElement): Partial<BoardElement> {
  switch (el.type) {
    case "rectangle":
      return {
        strokeWidth: el.strokeWidth ?? 4,
        borderRadius: el.borderRadius ?? 12,
      };
    case "ellipse":
      return { strokeWidth: el.strokeWidth ?? 4 };
    case "line":
    case "arrow":
      return {
        x1: el.x1 ?? 0,
        y1: el.y1 ?? 0,
        x2: el.x2 ?? el.width,
        y2: el.y2 ?? el.height,
        strokeWidth: el.strokeWidth ?? 4,
      };
    case "text":
      return {
        fontSize: el.fontSize ?? 36,
        letterSpacing: el.letterSpacing,
        textStrokeWidth: el.textStrokeWidth,
        textBorderRadius: el.textBorderRadius ?? 12,
        textPaddingScale: el.textPaddingScale ?? 1,
      };
    default:
      // Freehand strokes already stretch with their box
      return {};
  }
}

/** Follows the pointer along the diagonal. The longest side never drops below 20 px. */
export function scaleFromCorner(
  bounds: WorldRect,
  corner: Corner,
  dx: number,
  dy: number
): number {
  const { width, height } = bounds;
  const growX = corner.includes("e") ? dx : -dx;
  const growY = corner.includes("s") ? dy : -dy;
  const scale =
    1 + (growX * width + growY * height) / (width * width + height * height);
  return Math.max(Math.min(1, MIN_SIZE / Math.max(width, height)), scale);
}

export function scaleElements(
  elements: BoardElement[],
  bounds: WorldRect,
  corner: Corner,
  scale: number
): ElementPatchEntry[] {
  const anchorX = corner.includes("e") ? bounds.left : bounds.right;
  const anchorY = corner.includes("s") ? bounds.top : bounds.bottom;
  return elements.map((el) => {
    // Scaling the center keeps rotated elements in place too
    const cx = anchorX + (el.x + el.width / 2 - anchorX) * scale;
    const cy = anchorY + (el.y + el.height / 2 - anchorY) * scale;
    const width = el.width * scale;
    const height = el.height * scale;
    const sizes = Object.entries(drawnSizes(el))
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [key, roundCents((value as number) * scale)]);
    return {
      elementId: el.id,
      patch: {
        x: roundCents(cx - width / 2),
        y: roundCents(cy - height / 2),
        width: roundCents(width),
        height: roundCents(height),
        ...Object.fromEntries(sizes),
      },
    };
  });
}

export function rotateElements(
  elements: BoardElement[],
  bounds: WorldRect,
  degrees: number
): ElementPatchEntry[] {
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return elements.map((el) => {
    const dx = el.x + el.width / 2 - bounds.cx;
    const dy = el.y + el.height / 2 - bounds.cy;
    return {
      elementId: el.id,
      patch: {
        x: roundCents(bounds.cx + dx * cos - dy * sin - el.width / 2),
        y: roundCents(bounds.cy + dx * sin + dy * cos - el.height / 2),
        rotation: roundCents((el.rotation ?? 0) + degrees),
      },
    };
  });
}
