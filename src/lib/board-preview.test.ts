import assert from "node:assert/strict";
import test from "node:test";
import { getPreviewState } from "./board-preview.ts";
import { el } from "./test-element.ts";

const base = { elementCount: 0, previewElements: [], background: undefined };

test("estados de la tarjeta", () => {
  assert.equal(getPreviewState(base), "empty");
  assert.equal(getPreviewState({ ...base, elementCount: 3 }), "hidden");
  assert.equal(
    getPreviewState({ ...base, background: { imageUrl: "/f.png" } }),
    "content"
  );
  assert.equal(
    getPreviewState({ ...base, elementCount: 1, previewElements: [el("a")] }),
    "content"
  );
  assert.equal(getPreviewState({ ...base, previewError: true }), "error");
  assert.equal(
    getPreviewState({ ...base, background: { imageUrl: null } }),
    "empty"
  );
});
