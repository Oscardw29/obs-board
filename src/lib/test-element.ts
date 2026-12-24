import type { BoardElement } from "@/types/board";

/** Minimal rectangle for unit tests. */
export function el(id: string, extra: Partial<BoardElement> = {}): BoardElement {
  return {
    id,
    boardId: "board",
    type: "rectangle",
    name: id,
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    rotation: 0,
    zIndex: 1,
    visible: true,
    locked: false,
    opacity: 1,
    updatedAt: 1,
    ...extra,
  };
}
