"use client";

import { useCallback, useRef, useState } from "react";
import {
  appendHistory,
  applyOps,
  applyPatch,
  changeFromFields,
  changeToOps,
  diffElements,
  invertChange,
  planChange,
  type BoardChange,
  type BoardOps,
  type HistoryEntry,
} from "@/lib/element-changes";
import type { BoardElement, ElementPatchEntry } from "@/types/board";

type ElementsUpdate =
  | BoardElement[]
  | ((prev: BoardElement[]) => BoardElement[]);

function isEmpty(ops: BoardOps): boolean {
  return (
    ops.created.length + ops.patches.length + ops.deletedIds.length === 0
  );
}

/**
 * Board elements plus undo history. `elementsRef` is updated together with every
 * change, so code running before React re-renders never reads an old value.
 */
export function useBoardElements(options: {
  initial: BoardElement[];
  send: (ops: BoardOps, opts?: { delayMs?: number }) => void;
}) {
  const [elements, setElements] = useState(options.initial);
  const elementsRef = useRef(options.initial);
  const sendRef = useRef(options.send);
  sendRef.current = options.send;

  const undoRef = useRef<HistoryEntry[]>([]);
  const redoRef = useRef<HistoryEntry[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  /** Updates the screen without saving: remote events, reloads and live dragging. */
  const applyElements = useCallback((update: ElementsUpdate) => {
    elementsRef.current =
      typeof update === "function" ? update(elementsRef.current) : update;
    setElements(elementsRef.current);
  }, []);

  const setHistory = useCallback(
    (undo: HistoryEntry[], redo: HistoryEntry[]) => {
      undoRef.current = undo;
      redoRef.current = redo;
      setCanUndo(undo.length > 0);
      setCanRedo(redo.length > 0);
    },
    []
  );

  const record = useCallback(
    (
      change: BoardChange,
      opts?: { coalesce?: boolean; delayMs?: number }
    ): boolean => {
      const ops = changeToOps(change);
      if (isEmpty(ops)) return false;
      setHistory(
        appendHistory(undoRef.current, {
          change,
          at: Date.now(),
          coalesce: Boolean(opts?.coalesce),
        }),
        []
      );
      sendRef.current(ops, { delayMs: opts?.delayMs });
      return true;
    },
    [setHistory]
  );

  /** Applies, saves and records one of the user's own actions. */
  const commit = useCallback(
    (
      update: ElementsUpdate,
      opts?: { coalesce?: boolean; delayMs?: number }
    ) => {
      const before = elementsRef.current;
      applyElements(update);
      record(diffElements(before, elementsRef.current), opts);
    },
    [applyElements, record]
  );

  /** Saves a finished gesture. Returns false if nothing ended up different. */
  const commitFields = useCallback(
    (before: ElementPatchEntry[]) =>
      record(changeFromFields(before, elementsRef.current)),
    [record]
  );

  const revertFields = useCallback(
    (before: ElementPatchEntry[]) => {
      const start = new Map(before.map((p) => [p.elementId, p.patch]));
      applyElements((prev) =>
        prev.map((el) => {
          const patch = start.get(el.id);
          return patch ? applyPatch(el, patch) : el;
        })
      );
    },
    [applyElements]
  );

  const step = useCallback(
    (direction: "undo" | "redo") => {
      const from = [
        ...(direction === "undo" ? undoRef.current : redoRef.current),
      ];
      const to = [
        ...(direction === "undo" ? redoRef.current : undoRef.current),
      ];
      // Skip actions that other people have since replaced entirely
      while (from.length > 0) {
        const entry = from.pop()!;
        const ops = planChange(
          direction === "undo" ? invertChange(entry.change) : entry.change,
          elementsRef.current
        );
        if (isEmpty(ops)) continue;
        applyElements((prev) => applyOps(prev, ops));
        to.push({ ...entry, coalesce: false });
        sendRef.current(ops);
        break;
      }
      if (direction === "undo") setHistory(from, to);
      else setHistory(to, from);
    },
    [applyElements, setHistory]
  );

  const undo = useCallback(() => step("undo"), [step]);
  const redo = useCallback(() => step("redo"), [step]);

  return {
    elements,
    elementsRef,
    applyElements,
    commit,
    commitFields,
    revertFields,
    undo,
    redo,
    canUndo,
    canRedo,
  };
}
