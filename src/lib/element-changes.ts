import type {
  BoardElement,
  ElementPatch,
  ElementPatchEntry,
} from "@/types/board";

export interface BoardOps {
  created: BoardElement[];
  patches: ElementPatchEntry[];
  deletedIds: string[];
}

export interface BoardChange {
  created: BoardElement[];
  patches: Array<{
    elementId: string;
    before: ElementPatch;
    after: ElementPatch;
  }>;
  deleted: BoardElement[];
}

export interface HistoryEntry {
  change: BoardChange;
  at: number;
  coalesce: boolean;
}

const HISTORY_LIMIT = 40;
const COALESCE_MS = 800;

/** JSON drops `undefined`, so a cleared field must travel as `null`. */
export function toWirePatch(
  patch: Partial<BoardElement> | ElementPatch
): ElementPatch {
  return Object.fromEntries(
    Object.entries(patch).map(([key, value]) => [key, value ?? null])
  );
}

export function applyPatch(el: BoardElement, patch: ElementPatch): BoardElement {
  const next: Record<string, unknown> = { ...el };
  for (const [key, value] of Object.entries(patch)) {
    if (key === "id" || key === "boardId") continue;
    if (value === null || value === undefined) delete next[key];
    else next[key] = value;
  }
  return next as unknown as BoardElement;
}

export function applyOps(
  elements: BoardElement[],
  ops: BoardOps
): BoardElement[] {
  const deleted = new Set(ops.deletedIds);
  const patches = new Map(ops.patches.map((p) => [p.elementId, p.patch]));
  return [
    ...elements
      .filter((el) => !deleted.has(el.id))
      .map((el) => {
        const patch = patches.get(el.id);
        return patch ? applyPatch(el, patch) : el;
      }),
    ...ops.created,
  ];
}

export function mergePatches(
  a: ElementPatchEntry[],
  b: ElementPatchEntry[]
): ElementPatchEntry[] {
  const merged = new Map<string, ElementPatch>();
  for (const { elementId, patch } of [...a, ...b]) {
    merged.set(elementId, { ...merged.get(elementId), ...patch });
  }
  return Array.from(merged, ([elementId, patch]) => ({ elementId, patch }));
}

/** Deep equality that ignores key order (jsonb reorders keys) and treats a missing field as null. */
function sameValue(a: unknown, b: unknown): boolean {
  const left = a ?? null;
  const right = b ?? null;
  if (left === right) return true;
  if (typeof left !== "object" || typeof right !== "object") return false;
  if (!left || !right || Array.isArray(left) !== Array.isArray(right)) {
    return false;
  }
  const l = left as Record<string, unknown>;
  const r = right as Record<string, unknown>;
  return Array.from(new Set([...Object.keys(l), ...Object.keys(r)])).every(
    (key) => sameValue(l[key], r[key])
  );
}

export function diffElements(
  before: BoardElement[],
  after: BoardElement[]
): BoardChange {
  const previous = new Map(before.map((el) => [el.id, el]));
  const kept = new Set(after.map((el) => el.id));
  const change: BoardChange = {
    created: [],
    patches: [],
    deleted: before.filter((el) => !kept.has(el.id)),
  };

  for (const next of after) {
    const prev = previous.get(next.id);
    if (!prev) {
      change.created.push(next);
      continue;
    }
    if (prev === next) continue;
    const from = prev as unknown as Record<string, unknown>;
    const to = next as unknown as Record<string, unknown>;
    const fields = Array.from(
      new Set([...Object.keys(from), ...Object.keys(to)])
    ).filter((key) => key !== "updatedAt" && !sameValue(from[key], to[key]));
    if (fields.length === 0) continue;
    const pick = (source: Record<string, unknown>): ElementPatch =>
      Object.fromEntries(fields.map((key) => [key, source[key] ?? null]));
    change.patches.push({
      elementId: next.id,
      before: pick(from),
      after: pick(to),
    });
  }
  return change;
}

export function changeToOps(change: BoardChange): BoardOps {
  return {
    created: change.created,
    patches: change.patches.map(({ elementId, after }) => ({
      elementId,
      patch: after,
    })),
    deletedIds: change.deleted.map((el) => el.id),
  };
}

export function invertChange(change: BoardChange): BoardChange {
  return {
    created: change.deleted,
    patches: change.patches.map(({ elementId, before, after }) => ({
      elementId,
      before: after,
      after: before,
    })),
    deleted: change.created,
  };
}

/** Keeps only the parts of `change` that do not overwrite what someone else did since. */
export function planChange(
  change: BoardChange,
  current: BoardElement[]
): BoardOps {
  const byId = new Map(current.map((el) => [el.id, el]));
  const patches: ElementPatchEntry[] = [];
  for (const { elementId, before, after } of change.patches) {
    const el = byId.get(elementId) as unknown as
      | Record<string, unknown>
      | undefined;
    if (!el) continue;
    const expected = before as Record<string, unknown>;
    const fields = Object.entries(after).filter(([key]) =>
      sameValue(el[key], expected[key])
    );
    if (fields.length > 0) {
      patches.push({ elementId, patch: Object.fromEntries(fields) });
    }
  }
  return {
    created: change.created.filter((el) => !byId.has(el.id)),
    patches,
    deletedIds: change.deleted
      .filter((el) => byId.has(el.id))
      .map((el) => el.id),
  };
}

/** Which elements and fields a change touches, or null when it cannot be merged with another. */
function touchedFields(change: BoardChange): string | null {
  if (change.created.length > 0 || change.deleted.length > 0) return null;
  return JSON.stringify(
    change.patches
      .map((p) => [p.elementId, Object.keys(p.after).sort()])
      .sort()
  );
}

export function appendHistory(
  stack: HistoryEntry[],
  entry: HistoryEntry
): HistoryEntry[] {
  const { created, patches, deleted } = entry.change;
  if (created.length + patches.length + deleted.length === 0) return stack;

  const last = stack[stack.length - 1];
  const fields = touchedFields(entry.change);
  if (
    last?.coalesce &&
    entry.coalesce &&
    entry.at - last.at <= COALESCE_MS &&
    fields !== null &&
    fields === touchedFields(last.change)
  ) {
    const firstValues = new Map(
      last.change.patches.map((p) => [p.elementId, p.before])
    );
    const merged = patches.map((p) => ({
      ...p,
      before: firstValues.get(p.elementId) ?? p.before,
    }));
    return [
      ...stack.slice(0, -1),
      { ...entry, change: { created, deleted, patches: merged } },
    ];
  }
  return [...stack, entry].slice(-HISTORY_LIMIT);
}

/** The change made by a gesture, given the values its fields had when it started. */
export function changeFromFields(
  before: ElementPatchEntry[],
  current: BoardElement[]
): BoardChange {
  const start = new Map(before.map((p) => [p.elementId, p.patch]));
  const touched = current.filter((el) => start.has(el.id));
  return diffElements(
    touched.map((el) => applyPatch(el, start.get(el.id)!)),
    touched
  );
}
