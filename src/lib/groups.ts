import type {
  BoardElement,
  ElementPatchEntry,
  StrokePoint,
} from "@/types/board";
import {
  getGroupBounds,
  getNextElementName,
  getNextZIndex,
  normalizeStrokePoints,
} from "./geometry.ts";
import { roundCents } from "./transform.ts";

/** One line of the layers panel. `key` is the element id or the group id. */
export type LayerRow =
  | { kind: "element"; key: string; element: BoardElement }
  | { kind: "group"; key: string; name: string; members: BoardElement[] };

const DUPLICATE_OFFSET = 36;

/** With equal heights, the later element is painted on top. */
function topFirst(elements: BoardElement[]): BoardElement[] {
  return [...elements].reverse().sort((a, b) => b.zIndex - a.zIndex);
}

/** Members from top to bottom. An id left on a single element is not a group. */
export function getGroups(
  elements: BoardElement[]
): Map<string, BoardElement[]> {
  const groups = new Map<string, BoardElement[]>();
  for (const el of topFirst(elements)) {
    if (!el.groupId) continue;
    const members = groups.get(el.groupId);
    if (members) members.push(el);
    else groups.set(el.groupId, [el]);
  }
  for (const [id, members] of groups) {
    if (members.length < 2) groups.delete(id);
  }
  return groups;
}

function groupOf(id: string, elements: BoardElement[]): BoardElement[] | null {
  for (const members of getGroups(elements).values()) {
    if (members.some((el) => el.id === id)) return members;
  }
  return null;
}

export function expandToGroups(
  ids: string[],
  elements: BoardElement[]
): string[] {
  const expanded = new Set(ids);
  for (const members of getGroups(elements).values()) {
    if (members.some((el) => expanded.has(el.id))) {
      members.forEach((el) => expanded.add(el.id));
    }
  }
  return Array.from(expanded);
}

/** Selection after a click. Selecting only part of a group means working inside it. */
export function selectOnClick(
  selected: string[],
  clickedId: string,
  elements: BoardElement[],
  additive: boolean
): string[] {
  const group = groupOf(clickedId, elements)?.map((el) => el.id);
  const inside =
    group !== undefined &&
    selected.length > 0 &&
    selected.length < group.length &&
    selected.every((id) => group.includes(id));
  const target = group && !inside ? group : [clickedId];
  const isSelected = selected.includes(clickedId);
  if (!additive) return isSelected ? selected : target;
  return isSelected
    ? selected.filter((id) => !target.includes(id))
    : Array.from(new Set([...selected, ...target]));
}

/** The group that is selected, if the selection is exactly one whole group. */
export function selectedGroupId(
  selected: string[],
  elements: BoardElement[]
): string | null {
  for (const [id, members] of getGroups(elements)) {
    if (
      members.length === selected.length &&
      members.every((el) => selected.includes(el.id))
    ) {
      return id;
    }
  }
  return null;
}

/** Elements that must stay still: one locked element holds its whole group. */
export function getLockedIds(elements: BoardElement[]): Set<string> {
  return new Set(
    expandToGroups(
      elements.filter((el) => el.locked).map((el) => el.id),
      elements
    )
  );
}

/** Layers from top to bottom, with each group where its highest member is. */
export function layerRows(elements: BoardElement[]): LayerRow[] {
  const groups = getGroups(elements);
  const rows: LayerRow[] = [];
  for (const el of topFirst(elements)) {
    const members = el.groupId ? groups.get(el.groupId) : undefined;
    if (!members) rows.push({ kind: "element", key: el.id, element: el });
    else if (members[0] === el) {
      rows.push({
        kind: "group",
        key: el.groupId!,
        name: el.groupName || "Grupo",
        members,
      });
    }
  }
  return rows;
}

function restack(rows: LayerRow[]): BoardElement[] {
  const stack = rows.flatMap((row) =>
    row.kind === "group" ? row.members : [row.element]
  );
  return stack
    .map((el, i) => ({ ...el, zIndex: stack.length - i }))
    .reverse();
}

function moveItem<T>(items: T[], from: number, to: number): T[] {
  const next = [...items];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

function nextGroupName(elements: BoardElement[]): string {
  return getNextElementName(
    "rectangle",
    elements
      .filter((el) => el.groupName)
      .map((el) => ({ ...el, name: el.groupName! })),
    "Grupo"
  );
}

/** Animation a new group takes from the topmost animated group that joins it whole. */
function inheritedAnimation(
  elements: BoardElement[],
  chosen: Set<string>
): Pick<BoardElement, "groupAnimation"> {
  for (const members of getGroups(elements).values()) {
    const { groupAnimation } = members[0];
    if (
      groupAnimation &&
      (["entrance", "loop", "light", "exit"] as const).some(
        (phase) => (groupAnimation[phase] ?? "none") !== "none"
      ) &&
      members.every((el) => chosen.has(el.id))
    ) {
      return { groupAnimation };
    }
  }
  return {};
}

export function groupElements(
  elements: BoardElement[],
  ids: string[],
  groupId: string
): BoardElement[] {
  const chosen = new Set(ids);
  const group = {
    groupId,
    groupName: nextGroupName(elements.filter((el) => !chosen.has(el.id))),
    ...inheritedAnimation(elements, chosen),
  };
  return restack(
    layerRows(
      elements.map((el) =>
        chosen.has(el.id) ? { ...withoutGroup(el), ...group } : el
      )
    )
  );
}

function withoutGroup(el: BoardElement): BoardElement {
  const next = { ...el };
  delete next.groupId;
  delete next.groupName;
  delete next.groupAnimation;
  return next;
}

export function ungroupElements(
  elements: BoardElement[],
  groupId: string
): BoardElement[] {
  return restack(layerRows(elements)).map((el) =>
    el.groupId === groupId ? withoutGroup(el) : el
  );
}

/** Finds a row by its own key or by the key of an element inside it. */
function findRow(rows: LayerRow[], key: string): number {
  return rows.findIndex(
    (row) =>
      row.key === key ||
      (row.kind === "group" && row.members.some((el) => el.id === key))
  );
}

function moveInside(
  rows: LayerRow[],
  rowIndex: number,
  from: number,
  to: number
): BoardElement[] {
  return restack(
    rows.map((row, i) =>
      i === rowIndex && row.kind === "group"
        ? { ...row, members: moveItem(row.members, from, to) }
        : row
    )
  );
}

export function reorderLayer(
  elements: BoardElement[],
  draggedKey: string,
  targetKey: string
): BoardElement[] {
  const rows = layerRows(elements);
  const from = findRow(rows, draggedKey);
  const to = findRow(rows, targetKey);
  if (from < 0 || to < 0) return elements;
  const row = rows[from];
  if (row.key === draggedKey) {
    return from === to ? elements : restack(moveItem(rows, from, to));
  }
  // An element inside a group only moves within it
  if (from !== to || row.kind !== "group") return elements;
  const position = (key: string) => row.members.findIndex((el) => el.id === key);
  const target = position(targetKey);
  return target < 0 || targetKey === draggedKey
    ? elements
    : moveInside(rows, from, position(draggedKey), target);
}

export function stepLayer(
  elements: BoardElement[],
  key: string,
  direction: "up" | "down"
): BoardElement[] {
  const rows = layerRows(elements);
  const index = findRow(rows, key);
  if (index < 0) return elements;
  const step = direction === "up" ? -1 : 1;
  const row = rows[index];
  if (row.key === key) {
    return rows[index + step]
      ? restack(moveItem(rows, index, index + step))
      : elements;
  }
  if (row.kind !== "group") return elements;
  const position = row.members.findIndex((el) => el.id === key);
  return row.members[position + step]
    ? moveInside(rows, index, position, position + step)
    : elements;
}

/** Copies on top of everything, in the same order. Whole groups become new groups. */
export function duplicateElements(
  elements: BoardElement[],
  ids: string[],
  newId: () => string,
  author: Partial<BoardElement>
): BoardElement[] {
  const originals = topFirst(elements.filter((el) => ids.includes(el.id)));
  const copiedGroups = new Map<string, Partial<BoardElement>>();
  const known = [...elements];
  const firstZ = getNextZIndex(elements);

  return originals.reverse().map((el, i) => {
    let group = el.groupId ? copiedGroups.get(el.groupId) : undefined;
    if (
      !group &&
      el.groupId &&
      originals.filter((o) => o.groupId === el.groupId).length > 1
    ) {
      group = {
        groupId: newId(),
        groupName: nextGroupName(known),
        ...(el.groupAnimation && { groupAnimation: el.groupAnimation }),
      };
      copiedGroups.set(el.groupId, group);
    }
    const copy: BoardElement = {
      ...withoutGroup(el),
      ...group,
      ...author,
      id: newId(),
      name: getNextElementName(el.type, known),
      x: el.x + DUPLICATE_OFFSET,
      y: el.y + DUPLICATE_OFFSET,
      zIndex: firstZ + i,
      updatedAt: Date.now(),
    };
    known.push(copy);
    return copy;
  });
}

/** Hides everything while anything is visible; otherwise shows it all. */
export function visibilityPatches(
  ids: string[],
  elements: BoardElement[]
): ElementPatchEntry[] {
  const chosen = elements.filter((el) => ids.includes(el.id));
  const visible = !chosen.some((el) => el.visible);
  return chosen.map((el) => ({ elementId: el.id, patch: { visible } }));
}

export type AlignMode = "left" | "cx" | "right" | "top" | "cy" | "bottom";

/** What aligning moves separately: each whole group counts as one piece. */
export function alignPieces(
  elements: BoardElement[],
  ids: string[]
): BoardElement[][] {
  const chosen = elements.filter((el) => ids.includes(el.id));
  const pieces: BoardElement[][] = [];
  for (const members of getGroups(elements).values()) {
    if (members.every((el) => chosen.includes(el))) pieces.push(members);
  }
  const grouped = new Set(pieces.flat());
  return [
    ...pieces,
    ...chosen.filter((el) => !grouped.has(el)).map((el) => [el]),
  ];
}

export function alignElements(
  elements: BoardElement[],
  ids: string[],
  mode: AlignMode
): ElementPatchEntry[] {
  const pieces = alignPieces(elements, ids);
  const target = getGroupBounds(pieces.flat());
  if (pieces.length < 2 || !target) return [];
  const locked = getLockedIds(elements);
  const horizontal = mode === "left" || mode === "cx" || mode === "right";

  const moved = new Map<string, Partial<BoardElement>>();
  for (const piece of pieces) {
    const delta = target[mode] - getGroupBounds(piece)![mode];
    if (Math.abs(delta) < 0.01) continue;
    for (const el of piece) {
      if (locked.has(el.id)) continue;
      moved.set(
        el.id,
        horizontal
          ? { x: roundCents(el.x + delta) }
          : { y: roundCents(el.y + delta) }
      );
    }
  }
  return elements.flatMap((el) => {
    const patch = moved.get(el.id);
    return patch ? [{ elementId: el.id, patch }] : [];
  });
}

/** What is left of a partly erased stroke, at the stroke's own height. */
export function strokeFragments(
  stroke: BoardElement,
  runs: StrokePoint[][],
  elements: BoardElement[],
  newId: () => string
): BoardElement[] {
  const known = [...elements];
  const base = groupOf(stroke.id, elements) ? stroke : withoutGroup(stroke);
  return runs.map((run) => {
    const { x, y, width, height, points } = normalizeStrokePoints(run);
    const fragment: BoardElement = {
      ...base,
      id: newId(),
      name: getNextElementName("freehand", known),
      x,
      y,
      width,
      height,
      viewBoxWidth: width,
      viewBoxHeight: height,
      points,
      rotation: 0,
      updatedAt: Date.now(),
    };
    known.push(fragment);
    return fragment;
  });
}
