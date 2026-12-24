import assert from "node:assert/strict";
import test from "node:test";
import {
  appendHistory,
  applyOps,
  applyPatch,
  changeFromFields,
  changeToOps,
  diffElements,
  invertChange,
  mergePatches,
  planChange,
  toWirePatch,
} from "./element-changes.ts";
import { el } from "./test-element.ts";

test("undefined viaja como null y null quita el campo", () => {
  const wire = toWirePatch({ customFontName: undefined, x: 5 });
  assert.deepEqual(wire, { customFontName: null, x: 5 });
  assert.deepEqual(JSON.parse(JSON.stringify(wire)), wire);
  const out = applyPatch(el("a", { customFontName: "Mi fuente" }), wire);
  assert.equal("customFontName" in out, false);
  assert.equal(out.x, 5);
});

test("un cambio no altera id ni boardId", () => {
  const out = applyPatch(el("a"), { id: "z", boardId: "z" });
  assert.deepEqual([out.id, out.boardId], ["a", "board"]);
});

test("diffElements envía solo lo que cambió e ignora updatedAt", () => {
  const c = diffElements(
    [el("a"), el("b"), el("c")],
    [el("a", { zIndex: 2, updatedAt: 9 }), el("b", { updatedAt: 9 }), el("d")]
  );
  assert.deepEqual(c.patches, [
    { elementId: "a", before: { zIndex: 1 }, after: { zIndex: 2 } },
  ]);
  assert.deepEqual(
    [c.created.map((e) => e.id), c.deleted.map((e) => e.id)],
    [["d"], ["c"]]
  );
  assert.deepEqual(changeToOps(c), {
    created: [el("d")],
    patches: [{ elementId: "a", patch: { zIndex: 2 } }],
    deletedIds: ["c"],
  });
});

test("un campo que no existía se deshace quitándolo", () => {
  const c = diffElements([el("a")], [el("a", { animation: { loop: "float" } })]);
  assert.deepEqual(c.patches[0].before, { animation: null });
});

test("una propiedad undefined equivale a un campo ausente", () => {
  assert.deepEqual(
    diffElements([el("a")], [el("a", { customFontName: undefined })]).patches,
    []
  );
});

test("deshacer respeta el campo que otra persona cambió después", () => {
  const c = diffElements(
    [el("a", { strokeColor: "red" })],
    [el("a", { x: 10, strokeColor: "blue" })]
  );
  const ops = planChange(invertChange(c), [
    el("a", { x: 10, strokeColor: "green" }),
  ]);
  assert.deepEqual(ops.patches, [{ elementId: "a", patch: { x: 0 } }]);
});

test("un valor igual con claves en otro orden se puede deshacer", () => {
  const c = diffElements(
    [el("a")],
    [el("a", { animation: { loop: "float", intensity: 1 } })]
  );
  const ops = planChange(invertChange(c), [
    el("a", { animation: { intensity: 1, loop: "float" } }),
  ]);
  assert.deepEqual(ops.patches, [{ elementId: "a", patch: { animation: null } }]);
});

test("deshacer omite elementos que otra persona borró", () => {
  const c = diffElements([el("a")], [el("a", { x: 10 })]);
  assert.deepEqual(planChange(invertChange(c), []), {
    created: [],
    patches: [],
    deletedIds: [],
  });
});

test("deshacer un borrado recrea y deshacer una creación borra", () => {
  assert.deepEqual(
    planChange(invertChange(diffElements([el("a")], [])), []).created.map(
      (e) => e.id
    ),
    ["a"]
  );
  const created = invertChange(diffElements([], [el("a")]));
  assert.deepEqual(planChange(created, [el("a")]).deletedIds, ["a"]);
  assert.deepEqual(planChange(created, []).deletedIds, []);
});

test("rehacer tras deshacer vuelve al mismo estado", () => {
  const c = diffElements([el("a")], [el("a", { x: 10 })]);
  const moved = [el("a", { x: 10 })];
  const undone = applyOps(moved, planChange(invertChange(c), moved));
  assert.equal(undone[0].x, 0);
  assert.equal(applyOps(undone, planChange(c, undone))[0].x, 10);
});

test("applyOps crea, cambia y borra", () => {
  const out = applyOps([el("a"), el("b")], {
    created: [el("c")],
    patches: [{ elementId: "a", patch: { x: 3 } }],
    deletedIds: ["b"],
  });
  assert.deepEqual(
    out.map((e) => [e.id, e.x]),
    [
      ["a", 3],
      ["c", 0],
    ]
  );
});

test("mergePatches conserva todos los campos y gana el último", () => {
  assert.deepEqual(
    mergePatches(
      [{ elementId: "a", patch: { text: "hola", x: 1 } }],
      [{ elementId: "a", patch: { height: 90, x: 2 } }]
    ),
    [{ elementId: "a", patch: { text: "hola", height: 90, x: 2 } }]
  );
});

test("el historial une ajustes seguidos del mismo control y se limita a 40", () => {
  const step = (from: number, to: number) =>
    diffElements([el("a", { x: from })], [el("a", { x: to })]);
  let s = appendHistory([], { change: step(0, 1), at: 0, coalesce: true });
  s = appendHistory(s, { change: step(1, 2), at: 500, coalesce: true });
  assert.equal(s.length, 1);
  assert.deepEqual(s[0].change.patches[0], {
    elementId: "a",
    before: { x: 0 },
    after: { x: 2 },
  });
  const later = (at: number, coalesce: boolean) =>
    appendHistory(s, { change: step(2, 3), at, coalesce }).length;
  assert.equal(later(600, false), 2);
  assert.equal(later(2000, true), 2);
  const other = diffElements([el("a")], [el("a", { y: 4 })]);
  assert.equal(
    appendHistory(s, { change: other, at: 600, coalesce: true }).length,
    2
  );
  assert.equal(
    appendHistory(s, { change: step(2, 2), at: 600, coalesce: false }).length,
    1
  );
  for (let i = 0; i < 60; i++) {
    s = appendHistory(s, { change: step(i, i + 1), at: 0, coalesce: false });
  }
  assert.equal(s.length, 40);
});

test("changeFromFields registra solo los campos del arrastre", () => {
  const before = [
    { elementId: "a", patch: { x: 0, y: 0 } },
    { elementId: "b", patch: { x: 5, y: 0 } },
    { elementId: "borrado", patch: { x: 1 } },
  ];
  const current = [
    el("a", { x: 10, strokeColor: "green" }),
    el("b", { x: 5 }),
  ];
  assert.deepEqual(changeFromFields(before, current), {
    created: [],
    patches: [{ elementId: "a", before: { x: 0 }, after: { x: 10 } }],
    deleted: [],
  });
});
