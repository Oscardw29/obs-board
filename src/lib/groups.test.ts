import assert from "node:assert/strict";
import test from "node:test";
import type { BoardElement } from "@/types/board";
import {
  alignElements,
  duplicateElements,
  expandToGroups,
  getGroups,
  getLockedIds,
  groupElements,
  layerRows,
  reorderLayer,
  selectedGroupId,
  selectOnClick,
  stepLayer,
  strokeFragments,
  ungroupElements,
  visibilityPatches,
} from "./groups.ts";
import { el } from "./test-element.ts";

/** Elements stacked from bottom to top; "g:a" puts `a` in group `g`. */
function board(...specs: string[]): BoardElement[] {
  return specs.map((spec, i) => {
    const [id, groupId] = spec.split(":").reverse();
    return el(id, {
      zIndex: i + 1,
      ...(groupId ? { groupId, groupName: groupId } : {}),
    });
  });
}

const order = (elements: BoardElement[]) =>
  [...elements].sort((a, b) => a.zIndex - b.zIndex).map((e) => e.id).join(" ");

test("agrupar junta los elementos a la altura del que estaba más arriba", () => {
  const next = groupElements(board("a", "b", "c", "d"), ["a", "c"], "g1");
  assert.equal(order(next), "b a c d");
  assert.deepEqual(next.map((e) => e.zIndex).sort(), [1, 2, 3, 4]);
  assert.deepEqual(getGroups(next).get("g1")?.map((e) => e.id), ["c", "a"]);
  assert.equal(next.find((e) => e.id === "a")?.groupName, "Grupo");
  assert.equal(next.find((e) => e.id === "b")?.groupId, undefined);
});

test("cada grupo nuevo recibe un nombre distinto", () => {
  const one = groupElements(board("a", "b", "c", "d"), ["a", "b"], "g1");
  const two = groupElements(one, ["c", "d"], "g2");
  assert.equal(two.find((e) => e.id === "c")?.groupName, "Grupo 2");
});

test("agrupar un grupo con otro elemento los une en uno", () => {
  const next = groupElements(board("g:a", "g:b", "c"), ["a", "b", "c"], "n");
  assert.deepEqual([...getGroups(next).keys()], ["n"]);
  assert.equal(getGroups(next).get("n")?.length, 3);
});

test("agrupar parte de un grupo no lo deja partido en capas", () => {
  const next = groupElements(board("g:a", "g:b", "g:c", "g:d"), ["b", "c"], "n");
  assert.deepEqual(
    layerRows(next).map((row) => row.key),
    ["g", "n"]
  );
  assert.equal(order(next), "b c a d");
});

test("desagrupar conserva el orden y quita los datos del grupo", () => {
  const next = ungroupElements(board("x", "g:a", "g:b"), "g");
  assert.equal(order(next), "x a b");
  assert.ok(next.every((e) => !("groupId" in e) && !("groupName" in e)));
});

test("un grupo que se queda con un solo elemento deja de serlo", () => {
  const elements = board("g:a", "b");
  assert.equal(getGroups(elements).size, 0);
  assert.deepEqual(layerRows(elements).map((row) => row.kind), ["element", "element"]);
  assert.deepEqual(expandToGroups(["a"], elements), ["a"]);
});

test("un clic selecciona el grupo entero, salvo si ya estás dentro", () => {
  const elements = board("g:a", "g:b", "g:c", "d");
  const click = (selected: string[], id: string, additive = false) =>
    selectOnClick(selected, id, elements, additive).sort();
  assert.deepEqual(click([], "d"), ["d"]);
  assert.deepEqual(click([], "a"), ["a", "b", "c"]);
  assert.deepEqual(click(["d"], "a"), ["a", "b", "c"]);
  assert.deepEqual(click(["a"], "b"), ["b"]);
  assert.deepEqual(click(["a", "b", "c", "d"], "a"), ["a", "b", "c", "d"]);
  // Con Mayús o Ctrl
  assert.deepEqual(click(["d"], "a", true), ["a", "b", "c", "d"]);
  assert.deepEqual(click(["a", "b", "c", "d"], "b", true), ["d"]);
  assert.deepEqual(click(["a"], "b", true), ["a", "b"]);
  assert.deepEqual(click(["a", "b"], "b", true), ["a"]);
});

test("solo se puede desagrupar cuando la selección es justo un grupo", () => {
  const elements = board("g:a", "g:b", "c");
  assert.equal(selectedGroupId(["b", "a"], elements), "g");
  assert.equal(selectedGroupId(["a"], elements), null);
  assert.equal(selectedGroupId(["a", "b", "c"], elements), null);
  assert.equal(selectedGroupId([], elements), null);
});

test("un elemento bloqueado bloquea a todo su grupo", () => {
  const elements = board("g:a", "g:b", "c", "d");
  elements[0].locked = true;
  elements[3].locked = true;
  assert.deepEqual([...getLockedIds(elements)].sort(), ["a", "b", "d"]);
});

test("una capa ajena en medio no parte la tarjeta y se aparta al reordenar", () => {
  const elements = board("g:a", "x", "g:b", "y");
  assert.deepEqual(layerRows(elements).map((row) => row.key), ["y", "g", "x"]);
  assert.equal(order(stepLayer(elements, "g", "up")), "x y a b");
});

test("arrastrar en capas mueve bloques y no mete ni saca elementos", () => {
  const elements = board("x", "g:a", "g:b", "y");
  assert.equal(order(reorderLayer(elements, "g", "y")), "x y a b");
  assert.equal(order(reorderLayer(elements, "y", "a")), "x y a b");
  assert.equal(order(reorderLayer(elements, "x", "b")), "a b x y");
  assert.equal(order(reorderLayer(elements, "a", "b")), "x b a y");
  assert.equal(reorderLayer(elements, "a", "y"), elements);
  assert.equal(reorderLayer(elements, "g", "a"), elements);
  assert.equal(reorderLayer(elements, "nada", "a"), elements);
});

test("subir y bajar capas respeta los grupos", () => {
  const elements = board("x", "g:a", "g:b", "y");
  assert.equal(order(stepLayer(elements, "y", "down")), "x y a b");
  assert.equal(order(stepLayer(elements, "a", "up")), "x b a y");
  assert.equal(stepLayer(elements, "b", "up"), elements);
  assert.equal(stepLayer(elements, "y", "up"), elements);
});

test("duplicar un grupo crea otro grupo igual, encima de todo", () => {
  const elements = groupElements(board("a", "b", "x"), ["a", "b"], "g");
  let n = 0;
  const copies = duplicateElements(elements, ["b", "a"], () => `n${++n}`, {
    createdByName: "Ana",
  });
  assert.equal(copies.length, 2);
  assert.ok(copies.every((c) => c.x === 36 && c.y === 36 && c.createdByName === "Ana"));
  assert.ok(copies.every((c) => c.groupId === copies[0].groupId && c.groupId !== "g"));
  assert.ok(copies.every((c) => c.groupName === "Grupo 2"));
  assert.deepEqual(copies.map((c) => c.zIndex), [4, 5]);
  assert.equal(new Set([...copies.map((c) => c.id), copies[0].groupId]).size, 3);
  assert.equal(new Set(copies.map((c) => c.name)).size, 2);
});

test("duplicar un solo elemento de un grupo crea una copia suelta", () => {
  const [copy] = duplicateElements(board("g:a", "g:b"), ["a"], () => "n", {});
  assert.ok(!("groupId" in copy) && !("groupName" in copy));
});

test("ocultar afecta a todos; mostrar, solo si estaban todos ocultos", () => {
  const elements = board("a", "b");
  elements[0].visible = false;
  const values = () =>
    visibilityPatches(["a", "b"], elements).map((p) => p.patch.visible);
  assert.deepEqual(values(), [false, false]);
  elements[1].visible = false;
  assert.deepEqual(values(), [true, true]);
});

test("alinear mueve cada grupo como una pieza y deja quieto lo bloqueado", () => {
  const scene = (locked: boolean) => [
    el("a", { x: 100, zIndex: 1, groupId: "g", locked }),
    el("b", { x: 130.25, zIndex: 2, groupId: "g" }),
    el("logo", { x: 20, zIndex: 3 }),
  ];
  const all = ["a", "b", "logo"];
  assert.deepEqual(alignElements(scene(false), all, "left"), [
    { elementId: "a", patch: { x: 20 } },
    { elementId: "b", patch: { x: 50.25 } },
  ]);
  assert.deepEqual(alignElements(scene(true), all, "left"), []);
  assert.deepEqual(alignElements(scene(true), all, "right"), [
    { elementId: "logo", patch: { x: 130.25 } },
  ]);
  // A whole group on its own has nothing to align with; part of one does
  assert.deepEqual(alignElements(scene(false), ["a", "b"], "left"), []);
  const three = [...scene(false), el("c", { x: 0, zIndex: 4, groupId: "g" })];
  assert.deepEqual(alignElements(three, ["a", "b"], "left"), [
    { elementId: "b", patch: { x: 100 } },
  ]);
});

test("los trozos de un trazo borrado siguen en su sitio de las capas", () => {
  const runs = [0, 50].map((x) => [
    { x, y: 0, p: 0.5 },
    { x: x + 20, y: 10, p: 0.5 },
  ]);
  let n = 0;
  const erase = (elements: BoardElement[]) => {
    const stroke = elements.find((e) => e.id === "trazo")!;
    return [
      ...elements.filter((e) => e !== stroke),
      ...strokeFragments(stroke, runs, elements, () => `t${++n}`),
    ];
  };

  const grouped = erase(board("g:fondo", "g:trazo", "logo", "otra"));
  assert.deepEqual(getGroups(grouped).get("g")?.map((e) => e.id), ["t2", "t1", "fondo"]);
  assert.equal(order(stepLayer(grouped, "otra", "down")), "fondo t1 t2 otra logo");

  // The id left over from a group that no longer exists doesn't make a new one
  const leftover = erase(board("g:trazo", "logo"));
  assert.equal(getGroups(leftover).size, 0);
});

test("con la misma altura se conserva quién se ve encima", () => {
  const tied = [
    el("abajo", { zIndex: 1 }),
    el("encima", { zIndex: 1 }),
    el("x", { zIndex: 2 }),
    el("y", { zIndex: 3 }),
  ];
  assert.equal(order(groupElements(tied, ["x", "y"], "g")), "abajo encima x y");
});

test("la animación del grupo se hereda, se quita y se copia", () => {
  const top = { loop: "float" } as const;
  const low = { loop: "pulse" } as const;
  let s = groupElements(board("a", "b", "c", "d", "x"), ["a", "b"], "g1");
  assert.ok(s.every((e) => !e.groupAnimation));
  s = groupElements(s, ["c", "d"], "g2").map((e) =>
    e.groupId ? { ...e, groupAnimation: e.groupId === "g2" ? top : low } : e
  );
  const joined = groupElements(s, ["a", "b", "c", "d", "x"], "g3");
  assert.ok(joined.every((e) => e.groupAnimation?.loop === "float"));
  let n = 0;
  const copies = duplicateElements(joined, joined.map((e) => e.id), () => `n${++n}`, {});
  assert.ok(copies.every((e) => e.groupAnimation?.loop === "float"));
  assert.ok(ungroupElements(joined, "g3").every((e) => !("groupAnimation" in e)));
});

test("sacar piezas de un grupo animado no se lleva su animación", () => {
  const s = groupElements(board("a", "b", "c", "x"), ["a", "b", "c"], "g").map((e) =>
    e.groupId ? { ...e, groupAnimation: { loop: "float" as const } } : e
  );
  const next = groupElements(s, ["a", "x"], "h").filter((e) => e.groupId === "h");
  assert.ok(next.length === 2 && next.every((e) => !("groupAnimation" in e)));
});
