import type { ElementPatchEntry } from "@/types/board";
import { mergePatches } from "./element-changes.ts";

export type QueuedBoardAction = {
  kind:
    | "upsertMany"
    | "batchPatch"
    | "delete"
    | "triggerVideo"
    | "controlAudio"
    | "authorVisibility"
    | "authorDelete";
  elementId?: string;
  payload: Record<string, unknown>;
};

const RETRY_DELAYS_MS = [350, 950, 2500, 5000, 10000];
const REQUEST_TIMEOUT_MS = 20000;
/** An expired session (401) can be renewed in another tab, so those changes are kept too. */
const RETRYABLE_CLIENT_ERRORS = new Set([401, 408, 429]);

/** Folds `next` into `last` when order is preserved by doing so. */
function mergeActions(
  last: QueuedBoardAction,
  next: QueuedBoardAction
): QueuedBoardAction | null {
  if (last.kind !== next.kind) return null;
  if (next.kind === "batchPatch") {
    return {
      ...next,
      payload: {
        ...next.payload,
        patches: mergePatches(
          last.payload.patches as ElementPatchEntry[],
          next.payload.patches as ElementPatchEntry[]
        ),
      },
    };
  }
  if (next.kind === "controlAudio" && last.elementId === next.elementId) {
    return next;
  }
  return null;
}

export interface BoardSyncQueueOptions {
  boardId: string;
  onError?: (msg: string | null) => void;
  /** A change was refused for good; called once nothing else is pending. */
  onRejected?: () => void;
  beforeSend?: () => Promise<void>;
  retryDelaysMs?: number[];
}

/** Sends board changes one at a time, in order, keeping each one until the server answers. */
export class BoardSyncQueue {
  private queue: QueuedBoardAction[] = [];
  private inFlight: QueuedBoardAction | null = null;
  private delayTimer: ReturnType<typeof setTimeout> | null = null;
  private idleWaiters = new Set<() => void>();
  private detached = false;
  private options: BoardSyncQueueOptions;

  /** Queues still saving after their editor closed, by board. */
  private static unfinished = new Map<string, BoardSyncQueue>();

  /** Continues the board's unfinished queue, so an old change can't land after a newer one. */
  static open(options: BoardSyncQueueOptions): BoardSyncQueue {
    const existing = BoardSyncQueue.unfinished.get(options.boardId);
    if (!existing) return new BoardSyncQueue(options);
    BoardSyncQueue.unfinished.delete(options.boardId);
    existing.options = options;
    existing.detached = false;
    return existing;
  }

  constructor(options: BoardSyncQueueOptions) {
    this.options = options;
  }

  enqueue(action: QueuedBoardAction, opts?: { delayMs?: number }): void {
    if (!this.hasPendingWork() && typeof window !== "undefined") {
      window.addEventListener("beforeunload", this.askBeforeLeaving);
      window.addEventListener("pagehide", this.sendRemainingOnUnload);
    }
    const last = this.queue[this.queue.length - 1];
    const merged = last ? mergeActions(last, action) : null;
    if (merged) this.queue[this.queue.length - 1] = merged;
    else this.queue.push(action);

    if (opts?.delayMs) {
      this.delayTimer ??= setTimeout(() => void this.pump(), opts.delayMs);
    } else {
      void this.pump();
    }
  }

  hasPendingWork(): boolean {
    return this.inFlight !== null || this.queue.length > 0;
  }

  /** Whether any of these fields has a change of ours the server hasn't confirmed yet. */
  hasPendingField(patches: ElementPatchEntry[]): boolean {
    return [this.inFlight, ...this.queue].some(
      (action) =>
        action?.kind === "batchPatch" &&
        (action.payload.patches as ElementPatchEntry[]).some((mine) =>
          patches.some(
            (theirs) =>
              theirs.elementId === mine.elementId &&
              Object.keys(theirs.patch).some((field) => field in mine.patch)
          )
        )
    );
  }

  /** Resolves true once everything is saved, or false if that takes longer than `timeoutMs`. */
  whenIdle(timeoutMs: number): Promise<boolean> {
    if (!this.hasPendingWork()) return Promise.resolve(true);
    return new Promise((resolve) => {
      const done = (idle: boolean) => {
        clearTimeout(timer);
        this.idleWaiters.delete(onIdle);
        resolve(idle);
      };
      const onIdle = () => done(true);
      const timer = setTimeout(() => done(false), timeoutMs);
      this.idleWaiters.add(onIdle);
    });
  }

  private askBeforeLeaving = (e: Event): void => e.preventDefault();

  /** Last attempt while the page closes. */
  sendRemainingOnUnload = (): void => {
    const remaining = this.inFlight
      ? [this.inFlight, ...this.queue]
      : this.queue;
    for (const action of remaining) {
      this.post(action, { keepalive: true }).catch(() => {});
    }
  };

  /** Stops reporting to the editor but still sends whatever is pending. */
  detach(): void {
    this.detached = true;
    if (this.hasPendingWork()) {
      BoardSyncQueue.unfinished.set(this.options.boardId, this);
    }
  }

  private report(msg: string | null): void {
    if (!this.detached) this.options.onError?.(msg);
  }

  private post(
    action: QueuedBoardAction,
    init: RequestInit
  ): Promise<Response> {
    return fetch(`/api/boards/${encodeURIComponent(this.options.boardId)}/elements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(action.payload),
      ...init,
    });
  }

  private async pump(): Promise<void> {
    if (this.delayTimer) {
      clearTimeout(this.delayTimer);
      this.delayTimer = null;
    }
    if (this.inFlight) return;

    let rejected = false;
    while (this.queue.length > 0) {
      this.inFlight = this.queue.shift()!;
      const saved = await this.sendUntilAnswered(this.inFlight);
      this.inFlight = null;
      if (!saved) rejected = true;
      // Keep a rejection on screen instead of clearing it with the next success
      else if (!rejected) this.report(null);
    }

    if (typeof window !== "undefined") {
      window.removeEventListener("beforeunload", this.askBeforeLeaving);
      window.removeEventListener("pagehide", this.sendRemainingOnUnload);
    }
    if (this.detached) BoardSyncQueue.unfinished.delete(this.options.boardId);
    else if (rejected) this.options.onRejected?.();
    for (const resolve of Array.from(this.idleWaiters)) resolve();
  }

  /** Returns false only when the server refuses the change for good. */
  private async sendUntilAnswered(action: QueuedBoardAction): Promise<boolean> {
    for (let attempt = 0; ; attempt++) {
      try {
        await this.options.beforeSend?.();
        const res = await this.post(action, {
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        if (res.ok) return true;

        const data = (await res.json().catch(() => ({}))) as { error?: string };
        this.report(
          data.error || `Error guardando cambios (HTTP ${res.status})`
        );
        if (
          res.status >= 400 &&
          res.status < 500 &&
          !RETRYABLE_CLIENT_ERRORS.has(res.status)
        ) {
          return false;
        }
      } catch {
        this.report(
          "Sin conexión con el servidor. Tus cambios se guardarán cuando vuelva."
        );
      }
      const delays = this.options.retryDelaysMs ?? RETRY_DELAYS_MS;
      const delay = delays[Math.min(attempt, delays.length - 1)];
      await new Promise((r) => setTimeout(r, delay));
    }
  }
}
