import type { BoardElement } from "@/types/board";
import { readAnimation, type ReadAnimation } from "./animations.ts";
import { getGroupBounds } from "./geometry.ts";
import { getGroups } from "./groups.ts";

export interface GroupStage {
  id: string;
  /** All members animate around the center of this box. */
  frame: { left: number; top: number; width: number; height: number };
  animation: ReadAnimation;
  /** Some member can be seen. Audio never shows in OBS, so it does not count. */
  visible: boolean;
  /** When it appeared, hid or was replayed. -Infinity: nothing to play. */
  changedAt: number;
  /** How long its members stay after it hides. 0: each one plays its own exit. */
  exitMs: number;
}

export interface GroupTrack {
  groups: Map<string, GroupStage>;
  visibleIds: Set<string>;
}

function exitMs(animation: ReadAnimation): number {
  return animation.exit === "none" ? 0 : animation.exitDurationMs;
}

/** Follows every group from one version of the board to the next. */
export function trackGroups(
  prev: GroupTrack | null,
  elements: BoardElement[],
  now: number
): GroupTrack {
  const groups = new Map<string, GroupStage>();
  for (const [id, members] of getGroups(elements)) {
    const drawn = members.filter((el) => el.type !== "audio");
    const bounds = getGroupBounds(drawn.length > 0 ? drawn : members)!;
    const animation = readAnimation(members[0].groupAnimation);
    const visible = drawn.some((el) => el.visible);
    const before = prev?.groups.get(id);
    const changed =
      before?.visible !== visible ||
      before.animation.triggerKey !== animation.triggerKey;
    const alreadyOnStage =
      !before && members.some((el) => prev?.visibleIds.has(el.id));

    const stage: GroupStage = {
      id,
      frame: {
        left: bounds.left,
        top: bounds.top,
        width: bounds.width,
        height: bounds.height,
      },
      animation,
      visible,
      changedAt: alreadyOnStage ? -Infinity : changed ? now : before!.changedAt,
      exitMs:
        animation.exit === "none"
          ? 0
          : Math.max(
              exitMs(animation),
              ...members.map((el) => exitMs(readAnimation(el.animation)))
            ),
    };
    // The same object while nothing changes, so that its members do not render again
    const same =
      before?.changedAt === stage.changedAt &&
      JSON.stringify(before) === JSON.stringify(stage);
    groups.set(id, same ? before : stage);
  }
  return {
    groups,
    visibleIds: new Set(elements.filter((el) => el.visible).map((el) => el.id)),
  };
}

/** How long an element that was just hidden stays on stage. */
export function exitHoldMs(
  own: ReadAnimation,
  group: GroupStage | undefined
): number {
  return (group && !group.visible && group.exitMs) || exitMs(own);
}
