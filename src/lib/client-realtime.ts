"use client";

import type { OnlineMember, RealtimeEvent } from "@/types/board";
import { getSupabaseBrowserClient } from "./supabase/client";

export interface RealtimeConnection {
  /** `afterPending`: wait for the messages on their way, so an older one can't win. */
  sendEphemeral: (
    event: RealtimeEvent,
    opts?: { afterPending?: boolean }
  ) => void;
  sendPersistedBroadcast: (event: RealtimeEvent) => void;
  updatePresence: (patch: Partial<OnlineMember>) => void;
  /** Resolves when live messages already sent can no longer arrive after a saved change. */
  settled: () => Promise<void>;
  close: () => void;
}

const OBS_IGNORED_EVENTS = new Set<RealtimeEvent["type"]>([
  "cursor:move",
  "cursor:leave",
  "presence:sync",
  "member:updated",
  "member:kicked",
  "library:updated",
]);

export function connectBoardRealtime(options: {
  boardId: string;
  clientId: string;
  obsToken?: string;
  presenceUser?: OnlineMember;
  onEvent: (event: RealtimeEvent) => void;
  onPresenceChange?: (members: OnlineMember[]) => void;
  onStatusChange?: (status: "connecting" | "connected" | "disconnected") => void;
}): RealtimeConnection {
  const {
    boardId,
    clientId,
    obsToken,
    presenceUser,
    onEvent,
    onPresenceChange,
    onStatusChange,
  } = options;
  const supabase = getSupabaseBrowserClient();

  if (supabase) {
    onStatusChange?.("connecting");
    let currentPresence = presenceUser;

    const channel = supabase.channel(`obs-board:${boardId}`, {
      config: {
        broadcast: { self: false },
        presence: { key: clientId },
      },
    });

    channel.on("broadcast", { event: "board-event" }, ({ payload }) => {
      const evt = payload as RealtimeEvent | undefined;
      if (!evt) return;
      if (evt.senderId === clientId) return;
      if (obsToken && OBS_IGNORED_EVENTS.has(evt.type)) {
        return;
      }
      onEvent(evt);
    });

    if (!obsToken && onPresenceChange) {
      channel.on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<OnlineMember>();
        const list: OnlineMember[] = [];
        for (const entries of Object.values(state)) {
          for (const item of entries) {
            if (item && item.userId) {
              list.push(item);
            }
          }
        }
        onPresenceChange(list);
      });
    }

    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        onStatusChange?.("connected");
        if (!obsToken && currentPresence) {
          void channel.track(currentPresence);
        }
      } else if (status === "CLOSED" || status === "CHANNEL_ERROR") {
        onStatusChange?.("disconnected");
      }
    });

    return {
      sendEphemeral: (event: RealtimeEvent) => {
        void channel.send({
          type: "broadcast",
          event: "board-event",
          payload: event,
        });
      },
      sendPersistedBroadcast: (event: RealtimeEvent) => {
        void channel.send({
          type: "broadcast",
          event: "board-event",
          payload: event,
        });
      },
      updatePresence: (patch: Partial<OnlineMember>) => {
        if (!obsToken && currentPresence) {
          currentPresence = { ...currentPresence, ...patch };
          void channel.track(currentPresence);
        }
      },
      // One websocket carries everything, already in order
      settled: () => Promise.resolve(),
      close: () => {
        void supabase.removeChannel(channel);
      },
    };
  }

  // Local mode: Native SSE stream
  const params = new URLSearchParams({ clientId });
  if (obsToken) params.set("token", obsToken);
  const url = `/api/boards/${encodeURIComponent(boardId)}/stream?${params.toString()}`;

  onStatusChange?.("connecting");
  const es = new EventSource(url);

  es.addEventListener("connected", () => {
    onStatusChange?.("connected");
  });

  es.onopen = () => {
    onStatusChange?.("connected");
  };

  es.onerror = () => {
    onStatusChange?.("disconnected");
  };

  es.onmessage = (msg) => {
    try {
      const evt = JSON.parse(msg.data) as RealtimeEvent;
      if (evt.senderId === clientId) return;
      if (evt.type === "presence:sync") {
        onPresenceChange?.(evt.onlineMembers);
        return;
      }
      onEvent(evt);
    } catch {
      // Ignore malformed heartbeat
    }
  };

  const inFlight = new Set<Promise<unknown>>();

  return {
    sendEphemeral: (event, opts) => {
      if (obsToken) return;
      const send = () =>
        fetch(`/api/boards/${encodeURIComponent(boardId)}/stream`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(event),
        });
      const request: Promise<unknown> = (
        opts?.afterPending ? Promise.all(inFlight).then(send) : send()
      )
        .catch(() => {})
        .finally(() => inFlight.delete(request));
      inFlight.add(request);
    },
    sendPersistedBroadcast: () => {
      // In local mode, API routes already broadcast via realtimeHub
    },
    updatePresence: () => {
      // Handled server-side in local SSE hub
    },
    settled: async () => {
      await Promise.all(inFlight);
    },
    close: () => {
      es.close();
    },
  };
}
