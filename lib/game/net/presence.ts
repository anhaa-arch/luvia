"use client";

import { getSupabaseBrowser } from "@/lib/supabase/client";
import { Backoff } from "./backoff";
import type { PositionUpdate } from "../engine/systems/NetSyncSystem";
import { upsertRemoteActor, markRemoteInteract } from "./remoteStore";

/**
 * Supabase Realtime wiring for LUVIA multiplayer.
 *
 * Channel naming is couple-scoped (`luvia:{coupleId}:…`) so room
 * broadcasts aren't subscribable by guessing a room key. Payloads carry
 * `coupleId` and are verified client-side — Supabase Realtime broadcast
 * has no per-channel RLS, so this is defense-in-depth, not authorization.
 * The authoritative boundary remains Postgres RLS.
 *
 * Two channels per session:
 *  - `luvia:{coupleId}:presence` — always-on partner online/offline.
 *  - `luvia:{coupleId}:room:{roomKey}` — positions + interact events,
 *    re-joined on every room change.
 */

export interface RemotePositionPayload extends PositionUpdate {
  coupleId: string;
}

export interface PresenceMeta {
  actorId: string;
  displayName?: string;
  roomKey?: string;
  at: number;
}

export interface PresenceHooks {
  /** partner presence sync — map of presence key → metas */
  onPresenceSync?: (state: Record<string, PresenceMeta[]>) => void;
}

export interface RoomChannelHooks {
  onRemotePosition?: (update: RemotePositionPayload) => void;
  onRemoteInteract?: (actorId: string, action: string) => void;
}

const roomChannels = new Map<string, RealtimeChannelLike>();
let presenceChannel: RealtimeChannelLike | null = null;
const reconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();

function clearReconnect(key: string) {
  const t = reconnectTimers.get(key);
  if (t) clearTimeout(t);
  reconnectTimers.delete(key);
}

/** Exponential backoff + jitter before re-subscribing a failed channel. */
function scheduleReconnect(key: string, backoff: Backoff, reconnect: () => void) {
  clearReconnect(key);
  reconnectTimers.set(
    key,
    setTimeout(() => {
      reconnectTimers.delete(key);
      reconnect();
    }, backoff.next()),
  );
}

const ERROR_STATUSES = new Set(["CHANNEL_ERROR", "TIMED_OUT"]);

// Minimal structural type so we don't fight supabase-js generics.
interface RealtimeChannelLike {
  on: (...args: unknown[]) => RealtimeChannelLike;
  subscribe: (cb?: (status: string) => void) => RealtimeChannelLike;
  send: (msg: { type: string; event: string; payload: unknown }) => unknown;
  track: (meta: unknown) => Promise<unknown>;
  presenceState: () => unknown;
}

function client() {
  return getSupabaseBrowser();
}

/** Couple-wide presence: who is online right now. */
export function joinCouplePresence(
  coupleId: string,
  actorId: string,
  displayName: string,
  hooks: PresenceHooks,
): () => void {
  const supabase = client();
  const name = `luvia:${coupleId}:presence`;
  const timerKey = `presence:${coupleId}`;
  const backoff = new Backoff();
  let disposed = false;

  const connect = () => {
    if (disposed) return;
    // Drop the previous failed channel before re-creating.
    if (presenceChannel) {
      void supabase.removeChannel(presenceChannel as never);
      presenceChannel = null;
    }
    const channel = supabase.channel(name, {
      config: { presence: { key: actorId } },
    }) as unknown as RealtimeChannelLike;

    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState() as Record<string, PresenceMeta[]>;
        hooks.onPresenceSync?.(state);
      })
      .subscribe((status: string) => {
        if (disposed) return;
        if (status === "SUBSCRIBED") {
          backoff.reset();
          void channel.track({ actorId, displayName, at: Date.now() });
        } else if (ERROR_STATUSES.has(status)) {
          scheduleReconnect(timerKey, backoff, connect);
        }
      });

    presenceChannel = channel;
  };

  connect();

  return () => {
    disposed = true;
    clearReconnect(timerKey);
    if (presenceChannel) {
      void supabase.removeChannel(presenceChannel as never);
      presenceChannel = null;
    }
  };
}

/** Join (or re-join) the broadcast channel for a room. */
export function joinRoomChannel(
  coupleId: string,
  roomKey: string,
  actorId: string,
  appearance: Record<string, string>,
  hooks: RoomChannelHooks,
): () => void {
  const supabase = client();
  const name = `luvia:${coupleId}:room:${roomKey}`;
  const timerKey = `room:${roomKey}`;
  const backoff = new Backoff();
  let disposed = false;

  leaveRoomChannel(roomKey);

  const connect = () => {
    if (disposed) return;
    // Drop any stale channel for this room before re-creating.
    const stale = roomChannels.get(roomKey);
    if (stale) {
      roomChannels.delete(roomKey);
      void supabase.removeChannel(stale as never);
    }

    const channel = supabase.channel(name, {
      config: { presence: { key: actorId } },
    }) as unknown as RealtimeChannelLike;

    channel
      .on("broadcast", { event: "position" }, ({ payload }: { payload: unknown }) => {
        const update = payload as RemotePositionPayload;
        if (
          update.actorId !== actorId &&
          update.coupleId === coupleId
        ) {
          upsertRemoteActor(update);
          hooks.onRemotePosition?.(update);
        }
      })
      .on("broadcast", { event: "interact" }, ({ payload }: { payload: unknown }) => {
        const p = payload as { actorId: string; coupleId: string; action: string };
        if (p.actorId !== actorId && p.coupleId === coupleId) {
          markRemoteInteract(p.actorId);
          hooks.onRemoteInteract?.(p.actorId, p.action);
        }
      })
      .subscribe((status: string) => {
        if (disposed) return;
        if (status === "SUBSCRIBED") {
          backoff.reset();
          void channel.track({ actorId, roomKey, appearance, at: Date.now() });
        } else if (ERROR_STATUSES.has(status)) {
          scheduleReconnect(timerKey, backoff, connect);
        }
      });

    roomChannels.set(roomKey, channel);
  };

  connect();

  return () => {
    disposed = true;
    clearReconnect(timerKey);
    leaveRoomChannel(roomKey);
  };
}

export function leaveRoomChannel(roomKey: string) {
  clearReconnect(`room:${roomKey}`);
  const channel = roomChannels.get(roomKey);
  if (!channel) return;
  roomChannels.delete(roomKey);
  void client().removeChannel(channel as never);
}

export function broadcastPosition(roomKey: string, update: RemotePositionPayload) {
  const channel = roomChannels.get(roomKey);
  if (!channel) return;
  void channel.send({ type: "broadcast", event: "position", payload: update });
}

export function broadcastInteract(roomKey: string, action: string, actorId: string, coupleId: string) {
  const channel = roomChannels.get(roomKey);
  if (!channel) return;
  void channel.send({
    type: "broadcast",
    event: "interact",
    payload: { actorId, coupleId, action, at: Date.now() },
  });
}

export function leaveAllChannels() {
  for (const key of [...reconnectTimers.keys()]) clearReconnect(key);
  for (const key of [...roomChannels.keys()]) leaveRoomChannel(key);
  if (presenceChannel) {
    void client().removeChannel(presenceChannel as never);
    presenceChannel = null;
  }
}

export { };
