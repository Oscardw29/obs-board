import type { BoardSummary } from "@/types/board";

export type PreviewState = "error" | "empty" | "hidden" | "content";

export function getPreviewState(
  board: Pick<
    BoardSummary,
    "elementCount" | "previewElements" | "background" | "previewError"
  >
): PreviewState {
  if (board.previewError) return "error";
  if (board.previewElements.length > 0 || board.background?.imageUrl) {
    return "content";
  }
  return board.elementCount > 0 ? "hidden" : "empty";
}
