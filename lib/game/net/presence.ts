"use client";

import { getSupabaseBrowser } from "@/lib/supabase/client";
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

  const channel = supabase.channel(`luvia:${coupleId}:presence`, {
    config: { presence: { key: actorId } },
  }) as unknown as RealtimeChannelLike;

  channel
    .on("presence", { event: "sync" }, () => {
      const state = channel.presenceState() as Record<string, PresenceMeta[]>;
      hooks.onPresenceSync?.(state);
    })
    .subscribe((status: string) => {
      if (status === "SUBSCRIBED") {
        void channel.track({ actorId, displayName, at: Date.now() });
      }
    });

  presenceChannel = channel;

  return () => {
    if (presenceChannel === channel) presenceChannel = null;
    void supabase.removeChannel(channel as never);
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

  leaveRoomChannel(roomKey);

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
    .subscribe(async (status: string) => {
      if (status === "SUBSCRIBED") {
        await channel.track({ actorId, roomKey, appearance, at: Date.now() });
      }
    });

  roomChannels.set(roomKey, channel);

  return () => leaveRoomChannel(roomKey);
}

export function leaveRoomChannel(roomKey: string) {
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
  for (const key of [...roomChannels.keys()]) leaveRoomChannel(key);
  if (presenceChannel) {
    void client().removeChannel(presenceChannel as never);
    presenceChannel = null;
  }
}

export { };
