"use client";

import { getSupabaseBrowser, SUPABASE_SCHEMA } from "@/lib/supabase/client";
import type { PositionUpdate } from "../engine/systems/NetSyncSystem";

/**
 * Supabase Realtime presence + position broadcast for a room.
 *
 * Phase 00 status: the channel plumbing is implemented but inert unless
 * Supabase env vars are configured AND the user is authenticated.
 * Remote actors are received here; rendering them is Phase 01 work.
 */
export interface PresenceHooks {
  onRemotePosition?: (update: PositionUpdate) => void;
  onPresence?: (metas: Record<string, unknown>[]) => void;
}

const channels = new Map<string, ReturnType<ReturnType<typeof getSupabaseBrowser>["channel"]>>();

export function joinRoomChannel(
  roomKey: string,
  actorId: string,
  appearance: Record<string, string>,
  hooks: PresenceHooks,
): () => void {
  let supabase;
  try {
    supabase = getSupabaseBrowser();
  } catch {
    return () => {};
  }

  const channelName = `luvia:room:${roomKey}`;
  const channel = supabase.channel(channelName, {
    config: { presence: { key: actorId } },
  });

  channel
    .on("presence", { event: "sync" }, () => {
      hooks.onPresence?.(channel.presenceState());
    })
    .on("broadcast", { event: "position" }, ({ payload }: { payload: unknown }) => {
      const update = payload as PositionUpdate;
      if (update.actorId !== actorId) {
        hooks.onRemotePosition?.(update);
      }
    })
    .subscribe(async (status: string) => {
      if (status === "SUBSCRIBED") {
        await channel.track({ actorId, appearance, at: Date.now() });
      }
    });

  channels.set(channelName, channel);

  return () => {
    channels.delete(channelName);
    void supabase.removeChannel(channel);
  };
}

export function broadcastPosition(
  roomKey: string,
  update: PositionUpdate,
): void {
  const channel = channels.get(`luvia:room:${roomKey}`);
  if (!channel) return;
  void channel.send({
    type: "broadcast",
    event: "position",
    payload: update,
  });
}

export { SUPABASE_SCHEMA };
