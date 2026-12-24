import assert from "node:assert/strict";
import test from "node:test";
import type { BoardElement, ElementPatchEntry } from "@/types/board";
import {
  applyOps,
  applyPatch,
  changeFromFields,
  changeToOps,
  invertChange,
  toWirePatch,
} from "./element-changes.ts";
import { getGroupBounds } from "./geometry.ts";
import { el } from "./test-element.ts";
import {
  rotateElements,
  SCALED_FIELDS,
  scaleElements,
  scaleFromCorner,
} from "./transform.ts";

const apply = (elements: BoardElement[], patches: ElementPatchEntry[]) =>
  applyOps(elements, { created: [], patches, deletedIds: [] });
const box = (e: BoardElement) => [e.x, e.y, e.width, e.height];
const near = (actual: number, expected: number, tolerance = 0.05) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≈ ${expected}`);

const pair = [
  el("a", { width: 100, height: 50 }),
  el("b", { x: 100, y: 50, width: 100, height: 50 }),
];

test("al escalar, la esquina opuesta no se mueve", () => {
  const bounds = getGroupBounds(pair)!;
  const fromSe = apply(pair, scaleElements(pair, bounds, "se", 2));
  assert.deepEqual(fromSe.map(box), [[0, 0, 200, 100], [200, 100, 200, 100]]);
  const fromNw = getGroupBounds(apply(pair, scaleElements(pair, bounds, "nw", 2)))!;
  assert.deepEqual([fromNw.right, fromNw.bottom, fromNw.left, fromNw.top], [200, 100, -200, -100]);
  const fromNe = getGroupBounds(apply(pair, scaleElements(pair, bounds, "ne", 2)))!;
  assert.deepEqual([fromNe.left, fromNe.bottom], [0, 100]);
});

test("un elemento girado crece sin deformarse", () => {
  const elements = [...pair, el("c", { x: 60, y: 90, width: 80, height: 20, rotation: 45 })];
  const bounds = getGroupBounds(elements)!;
  const next = apply(elements, scaleElements(elements, bounds, "se", 2));
  assert.equal(next[2].rotation, 45);
  const after = getGroupBounds(next)!;
  near(after.width, bounds.width * 2);
  near(after.height, bounds.height * 2);
  near(after.left, bounds.left);
});

test("crece todo lo que se ve, aunque su valor no esté guardado", () => {
  const scale = (e: BoardElement) =>
    scaleElements([e], getGroupBounds([e])!, "se", 2)[0].patch;

  const text = scale(el("t", { type: "text" }));
  assert.equal(text.fontSize, 72);
  assert.equal(text.textPaddingScale, 2);
  assert.equal(text.textBorderRadius, 24);
  assert.ok(!("letterSpacing" in text) && !("strokeWidth" in text));
  assert.equal(scale(el("t", { type: "text", letterSpacing: 3 })).letterSpacing, 6);

  const rectangle = scale(el("r"));
  assert.equal(rectangle.strokeWidth, 8);
  assert.equal(rectangle.borderRadius, 24);

  const arrow = scale(el("f", { type: "arrow", width: 50, height: 30, y1: 5 }));
  assert.deepEqual(
    [arrow.x1, arrow.y1, arrow.x2, arrow.y2, arrow.strokeWidth],
    [0, 10, 100, 60, 8]
  );

  // Un trazo a mano ya se estira con su caja
  const stroke = scale(el("m", { type: "freehand", strokeWidth: 6, points: [] }));
  assert.deepEqual(Object.keys(stroke).sort(), ["height", "width", "x", "y"]);
});

test("la escala sigue la diagonal y tiene un mínimo", () => {
  const bounds = getGroupBounds(pair)!; // 200 × 100
  assert.equal(scaleFromCorner(bounds, "se", 200, 100), 2);
  assert.equal(scaleFromCorner(bounds, "nw", -200, -100), 2);
  assert.equal(scaleFromCorner(bounds, "ne", 200, -100), 2);
  assert.equal(scaleFromCorner(bounds, "sw", -200, 100), 2);
  assert.equal(scaleFromCorner(bounds, "se", -9999, -9999), 0.1);
  const tiny = getGroupBounds([el("a")])!; // 10 × 10
  assert.equal(scaleFromCorner(tiny, "se", -5, -5), 1);
});

test("girar mueve cada elemento alrededor del centro común", () => {
  const bounds = getGroupBounds(pair)!; // centro 100, 50
  const turned = apply(pair, rotateElements(pair, bounds, 90));
  assert.deepEqual(turned.map((e) => e.rotation), [90, 90]);
  // Centro de "a": 50,25 → 125,0
  near(turned[0].x + 50, 125);
  near(turned[0].y + 25, 0);

  const there = apply(pair, rotateElements(pair, bounds, 37));
  const back = apply(there, rotateElements(there, bounds, -37));
  back.forEach((e, i) => {
    near(e.x, pair[i].x, 0.02);
    near(e.y, pair[i].y, 0.02);
    assert.equal(e.rotation, 0);
  });
});

test("deshacer un cambio de tamaño quita los valores que no estaban guardados", () => {
  const start = [el("t", { type: "text" }), el("r")];
  const before = start.map((e) => ({
    elementId: e.id,
    patch: toWirePatch(Object.fromEntries(SCALED_FIELDS.map((f) => [f, e[f]]))),
  }));
  const scaled = apply(start, scaleElements(start, getGroupBounds(start)!, "se", 3));
  assert.equal(scaled[0].fontSize, 108);
  const undo = changeToOps(invertChange(changeFromFields(before, scaled)));
  assert.deepEqual(applyOps(scaled, undo), start);
  assert.deepEqual(applyPatch(scaled[1], undo.patches[1].patch), start[1]);
});
