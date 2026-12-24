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

/** Sends board changes one at a time, in order, keeping each one until the server answers. */
export class BoardSyncQueue {
  private queue: QueuedBoardAction[] = [];
  private inFlight: QueuedBoardAction | null = null;
  private delayTimer: ReturnType<typeof setTimeout> | null = null;
  private idleWaiters = new Set<() => void>();
  private detached = false;
  private readonly boardId: string;
  private readonly onError?: (msg: string | null) => void;
  private readonly onRejected?: () => void;
  private readonly beforeSend?: () => Promise<void>;
  private readonly retryDelaysMs: number[];

  constructor(options: {
    boardId: string;
    onError?: (msg: string | null) => void;
    /** A change was refused for good; called once nothing else is pending. */
    onRejected?: () => void;
    beforeSend?: () => Promise<void>;
    retryDelaysMs?: number[];
  }) {
    this.boardId = options.boardId;
    this.onError = options.onError;
    this.onRejected = options.onRejected;
    this.beforeSend = options.beforeSend;
    this.retryDelaysMs = options.retryDelaysMs ?? RETRY_DELAYS_MS;
  }

  enqueue(action: QueuedBoardAction, opts?: { delayMs?: number }): void {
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

  /** Last attempt while the page closes. Every action is safe to receive twice. */
  sendRemainingOnUnload(): void {
    const remaining = this.inFlight
      ? [this.inFlight, ...this.queue]
      : this.queue;
    for (const action of remaining) {
      this.post(action, { keepalive: true }).catch(() => {});
    }
  }

  /** Stops reporting to the editor but still sends whatever is pending. */
  detach(): void {
    this.detached = true;
  }

  private report(msg: string | null): void {
    if (!this.detached) this.onError?.(msg);
  }

  private post(
    action: QueuedBoardAction,
    init: RequestInit
  ): Promise<Response> {
    return fetch(`/api/boards/${encodeURIComponent(this.boardId)}/elements`, {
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

    if (rejected && !this.detached) this.onRejected?.();
    for (const resolve of Array.from(this.idleWaiters)) resolve();
  }

  /** Returns false only when the server refuses the change for good. */
  private async sendUntilAnswered(action: QueuedBoardAction): Promise<boolean> {
    for (let attempt = 0; ; attempt++) {
      try {
        await this.beforeSend?.();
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
      const delay =
        this.retryDelaysMs[Math.min(attempt, this.retryDelaysMs.length - 1)];
      await new Promise((r) => setTimeout(r, delay));
    }
  }
}
