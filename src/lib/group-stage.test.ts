import assert from "node:assert/strict";
import test from "node:test";
import type { BoardElement } from "@/types/board";
import { readAnimation } from "./animations.ts";
import { exitHoldMs, trackGroups, type GroupTrack } from "./group-stage.ts";

const el = (id: string, extra: Partial<BoardElement> = {}) =>
  ({
    id,
    type: "rectangle",
    name: id,
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    rotation: 0,
    opacity: 1,
    zIndex: 1,
    visible: true,
    ...extra,
  }) as BoardElement;

const groupAnimation = {
  entrance: "fadeIn",
  exit: "popOut",
  exitDurationMs: 300,
} as const;
const g = [
  el("a", { groupId: "g", groupAnimation }),
  el("b", { groupId: "g", groupAnimation, x: 200, zIndex: 2 }),
];
const hide = (elements: BoardElement[], ...ids: string[]) =>
  elements.map((e) => (ids.includes(e.id) ? { ...e, visible: false } : e));
const stage = (t: GroupTrack) => t.groups.get("g")!;

test("el centro no cuenta los audios y sí lo oculto", () => {
  const song = el("s", { type: "audio", x: 5000, groupId: "g" });
  const frame = { left: 0, top: 0, width: 300, height: 100 };
  assert.deepEqual(stage(trackGroups(null, [...g, song], 0)).frame, frame);
  assert.deepEqual(stage(trackGroups(null, hide(g, "a"), 0)).frame, frame);
});

test("solo cuenta aparecer u ocultarse del todo", () => {
  const song = el("s", { type: "audio", groupId: "g" });
  const all = trackGroups(null, [...g, song], 10);
  const half = trackGroups(all, [...hide(g, "a"), song], 20);
  const none = trackGroups(half, [...hide(g, "a", "b"), song], 30);
  const back = trackGroups(none, [...g, song], 40);
  assert.deepEqual(
    [all, half, none, back].map((t) => stage(t).changedAt),
    [10, 10, 30, 40]
  );
  assert.equal(stage(none).visible, false);
});

test("agrupar lo que ya se ve o recargar el tablero no repite la entrada", () => {
  const loose = trackGroups(null, g.map((e) => ({ ...e, groupId: undefined })), 10);
  assert.equal(stage(trackGroups(loose, g, 20)).changedAt, -Infinity);
  const first = trackGroups(null, g, 10);
  assert.equal(stage(trackGroups(first, structuredClone(g), 20)).changedAt, 10);
  const late = [...g, el("late", { groupId: "g" })];
  assert.equal(stage(trackGroups(first, late, 20)).changedAt, 10);
});

test("probar repite la entrada del grupo", () => {
  const first = trackGroups(null, g, 10);
  const tried = g.map((e) => ({
    ...e,
    groupAnimation: { ...groupAnimation, triggerKey: 5 },
  }));
  const second = trackGroups(first, tried, 20);
  assert.equal(stage(second).changedAt, 20);
  assert.equal(stage(trackGroups(second, tried, 30)).changedAt, 20);
});

test("al ocultar el grupo todas esperan a la salida más larga", () => {
  const slow = { ...g[0], animation: { exit: "fadeOut", exitDurationMs: 900 } } as BoardElement;
  const shown = trackGroups(null, [slow, g[1]], 0);
  const hidden = trackGroups(shown, hide([slow, g[1]], "a", "b"), 1);
  const none = readAnimation(undefined);
  assert.equal(exitHoldMs(none, stage(hidden)), 900);
  assert.equal(exitHoldMs(none, stage(shown)), 0);
  assert.equal(exitHoldMs(readAnimation(slow.animation), undefined), 900);
});

test("sin salida de grupo cada pieza usa la suya", () => {
  const plain = g.map((e) => ({ ...e, groupAnimation: undefined, visible: false }));
  assert.equal(
    exitHoldMs(readAnimation(undefined), stage(trackGroups(null, plain, 0))),
    0
  );
});

test("si las piezas no coinciden vale la animación de la de arriba", () => {
  const mixed = [{ ...g[0], groupAnimation: { loop: "pulse" } } as BoardElement, g[1]];
  assert.equal(stage(trackGroups(null, mixed, 0)).animation.entrance, "fadeIn");
});

test("un cambio ajeno al grupo conserva el mismo objeto", () => {
  const other = el("z", { x: 900 });
  const first = trackGroups(null, [...g, other], 10);
  const moved = trackGroups(first, [...structuredClone(g), { ...other, x: 950 }], 20);
  assert.equal(stage(moved), stage(first));
  const grown = trackGroups(moved, [g[0], { ...g[1], x: 300 }, other], 30);
  assert.notEqual(stage(grown), stage(first));
});
