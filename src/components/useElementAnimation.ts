"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  entranceTrack,
  exitTrack,
  lightTrack,
  loopTrack,
  readAnimation,
  readGlow,
  type AnimationTrack,
  type Glow,
} from "@/lib/animations";
import {
  exitHoldMs,
  trackGroups,
  type GroupStage,
  type GroupTrack,
} from "@/lib/group-stage";
import type { BoardElement } from "@/types/board";

export interface PreviewExit {
  scope: "own" | "group";
  key: number;
}

/** The page clock that every animation on the stage follows. */
function stageTime(): number {
  return typeof document === "undefined"
    ? 0
    : Number(document.timeline.currentTime ?? 0);
}

/** Groups of the stage by id, remembering when each one appeared or hid. */
export function useGroupStages(
  elements: BoardElement[]
): Map<string, GroupStage> {
  const track = useRef<GroupTrack | null>(null);
  return useMemo(() => {
    track.current = trackGroups(track.current, elements, stageTime());
    return track.current.groups;
  }, [elements]);
}

/** Returns the function that stops it. */
function play(
  target: Element | null,
  track: AnimationTrack | null,
  start: number
): (() => void) | undefined {
  if (!target || !track) return undefined;
  const { duration, delay } = track.timing;
  const now = stageTime();
  // An entrance that is already over has nothing left to show
  if (track.timing.fill === "backwards" && now - start > delay + duration) {
    return undefined;
  }
  const animation = target.animate(track.keyframes, track.timing);
  // Without a start time it begins on the next frame, so a slow load skips nothing
  if (start !== now) animation.startTime = start;
  return () => animation.cancel();
}

/** Loops of a group follow the page clock, so that late members fit in. */
function onPageClock(track: AnimationTrack | null): AnimationTrack | null {
  return track && { ...track, timing: { ...track.timing, delay: 0 } };
}

export function useElementAnimation({
  element,
  group,
  mode,
  previewExit,
}: {
  element: BoardElement;
  group?: GroupStage;
  mode: "editor" | "obs" | "thumbnail";
  previewExit?: PreviewExit;
}) {
  const groupPhase = useRef<HTMLDivElement | null>(null);
  const groupLoop = useRef<HTMLDivElement | null>(null);
  const phase = useRef<HTMLDivElement | null>(null);
  const loop = useRef<HTMLDivElement | null>(null);
  const flood = useRef<SVGFEFloodElement | null>(null);

  const { visible } = element;
  const inObs = mode === "obs";
  const animates = mode !== "thumbnail" && !(inObs && element.type === "audio");
  const own = useMemo(() => readAnimation(element.animation), [element.animation]);
  const box = { width: element.width, height: element.height };

  // In OBS, a hidden element stays mounted until its exit ends
  const [held, setHeld] = useState(visible);
  const shown = !inObs || visible || held;
  useLayoutEffect(() => {
    if (!inObs) return;
    if (visible) {
      setHeld(true);
      return;
    }
    const ms = exitHoldMs(own, group);
    if (ms === 0) {
      setHeld(false);
      return;
    }
    const timer = setTimeout(() => setHeld(false), ms + 20);
    return () => clearTimeout(timer);
    // Only hiding starts the exit, not editing it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inObs, visible, group?.visible]);

  // Own entrance and exit. Changing their settings does not replay them.
  const enteredAt = useRef(0);
  useLayoutEffect(() => {
    if (!animates) return;
    if (visible) {
      enteredAt.current = stageTime();
      return play(phase.current, entranceTrack(own, box), enteredAt.current);
    }
    if (inObs && held) {
      return play(phase.current, exitTrack(own, box), stageTime());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animates, inObs, visible, !visible && held, own.triggerKey]);

  // Own loops go on from the last entrance, whatever setting changes
  const ownLoop = loopTrack(own, box);
  useLayoutEffect(() => {
    if (animates) return play(loop.current, ownLoop, enteredAt.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animates, shown, visible, own.triggerKey, JSON.stringify(ownLoop)]);

  // One light per element: its own, or else the one of its group
  const sharesLight = own.light === "none" && group !== undefined;
  const lit = sharesLight ? group.animation : own;
  const light = sharesLight ? onPageClock(lightTrack(lit)) : lightTrack(lit);
  const glow: Glow | null = animates ? readGlow(lit) : null;
  useLayoutEffect(() => {
    if (!animates) return;
    return play(
      light?.target === "flood" ? flood.current : loop.current,
      light,
      sharesLight ? 0 : enteredAt.current
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animates, shown, visible, own.triggerKey, sharesLight, JSON.stringify(light)]);

  // The group moves every member around the same center
  const groupBox = group?.frame ?? { width: 0, height: 0 };
  const sharedLoop = group ? onPageClock(loopTrack(group.animation, groupBox)) : null;
  useLayoutEffect(() => {
    if (animates) return play(groupLoop.current, sharedLoop, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animates, shown, JSON.stringify(sharedLoop)]);

  useLayoutEffect(() => {
    if (!animates || !group || group.changedAt === -Infinity) return;
    const track = group.visible
      ? entranceTrack(group.animation, groupBox)
      : inObs
        ? exitTrack(group.animation, groupBox)
        : null;
    return play(groupPhase.current, track, group.changedAt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animates, inObs, shown, group?.id, group?.visible, group?.changedAt]);

  const lastPreview = useRef(previewExit?.key);
  useLayoutEffect(() => {
    if (!previewExit || previewExit.key === lastPreview.current) return;
    lastPreview.current = previewExit.key;
    const ofGroup = previewExit.scope === "group";
    const track =
      ofGroup && group
        ? exitTrack(group.animation, groupBox)
        : exitTrack(own, box);
    return play(
      ofGroup ? groupPhase.current : phase.current,
      track && { ...track, timing: { ...track.timing, fill: "none" } },
      stageTime()
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewExit?.key]);

  return { shown, glow, refs: { groupPhase, groupLoop, phase, loop, flood } };
}
