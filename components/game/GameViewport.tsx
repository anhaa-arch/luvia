"use client";

import { useEffect, useRef, useState } from "react";
import type { LuviaGameHandle } from "@/lib/game/engine/Game";
import type { CharacterDraft } from "@/lib/schemas/character";
import type { InteractionPrompt } from "@/lib/game/engine/types";
import type { PositionUpdate } from "@/lib/game/engine/systems/NetSyncSystem";
import { listRooms, START_ROOM_KEY } from "@/lib/game/rooms/registry";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import {
  broadcastInteract,
  broadcastPosition,
  joinCouplePresence,
  joinRoomChannel,
  leaveAllChannels,
  type PresenceMeta,
} from "@/lib/game/net/presence";
import { subscribeRemoteActors, clearRemoteActors, getRemoteActors } from "@/lib/game/net/remoteStore";
import { touchLastSeen } from "@/lib/supabase/rpc";

export interface MultiplayerContext {
  coupleId: string;
  actorId: string;
  displayName: string;
}

interface GameViewportProps {
  appearance: CharacterDraft;
  multiplayer?: MultiplayerContext | null;
  onPartnerPresence?: (online: boolean) => void;
}

interface HudState {
  roomName: string;
  prompt: InteractionPrompt | null;
  toast: string | null;
}

const START_ROOM = START_ROOM_KEY;

/**
 * Mounts the Phaser game client-side only and bridges it to Supabase
 * Realtime: room channels for positions/interactions, a couple presence
 * channel for online status, and character_positions persistence.
 */
export function GameViewport({
  appearance,
  multiplayer,
  onPartnerPresence,
}: GameViewportProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<LuviaGameHandle | null>(null);
  const [hud, setHud] = useState<HudState>({
    roomName: "Living Room",
    prompt: null,
    toast: null,
  });
  const [remoteCount, setRemoteCount] = useState(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Mutable refs the net callbacks read without re-subscribing.
  const roomKeyRef = useRef(START_ROOM);
  const lastPersistRef = useRef(0);
  const mpRef = useRef(multiplayer ?? null);

  useEffect(() => {
    mpRef.current = multiplayer ?? null;
  }, [multiplayer]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;
    let handle: LuviaGameHandle | null = null;
    const mp = mpRef.current;

    // --- Realtime wiring (only for connected couples) ---
    let leavePresence: (() => void) | null = null;
    let leaveRoom: (() => void) | null = null;

    const joinCurrentRoom = (roomKey: string) => {
      if (!mp) return;
      leaveRoom?.();
      leaveRoom = joinRoomChannel(mp.coupleId, roomKey, mp.actorId, {
        name: appearance.name,
        skinTone: appearance.skinTone,
        hairStyle: appearance.hairStyle,
        hairColor: appearance.hairColor,
        outfitColor: appearance.outfitColor,
      }, {});
    };

    if (mp) {
      clearRemoteActors();
      joinCurrentRoom(START_ROOM);
      leavePresence = joinCouplePresence(mp.coupleId, mp.actorId, mp.displayName, {
        onPresenceSync: (state: Record<string, PresenceMeta[]>) => {
          const others = Object.entries(state).filter(([key]) => key !== mp.actorId);
          const online = others.some(([, metas]) => metas.length > 0);
          onPartnerPresence?.(online);
        },
      });
    }

    void import("@/lib/game/engine/Game").then(({ createLuviaGame }) => {
      if (cancelled || !hostRef.current) return;
      handle = createLuviaGame({
        parent: host,
        appearance,
        actorId: mp?.actorId,
        services: {
          onPrompt: (prompt) => setHud((h) => ({ ...h, prompt })),
          onInteract: (action) => {
            const messages: Record<string, string> = {
              sit: "You settle in. So cozy.",
              read: "You lose yourself in a storybook.",
              "toggle-lamp": "The lamp glows warmly.",
              "pick-flower": "A wildflower for your pocket.",
              "enter-room": "",
            };
            const msg = messages[action];
            if (msg) {
              setHud((h) => ({ ...h, toast: msg }));
              if (toastTimer.current) clearTimeout(toastTimer.current);
              toastTimer.current = setTimeout(
                () => setHud((h) => ({ ...h, toast: null })),
                2600,
              );
            }
            // Broadcast the interaction so the partner sees a reaction.
            const m = mpRef.current;
            if (m && action !== "enter-room") {
              broadcastInteract(roomKeyRef.current, action, m.actorId, m.coupleId);
            }
          },
          onRoomChange: (roomKey) => {
            roomKeyRef.current = roomKey;
            const room = listRooms().find((r) => r.key === roomKey);
            setHud((h) => ({ ...h, roomName: room?.name ?? roomKey, prompt: null }));
            // Re-join the room channel + persist spawn position.
            joinCurrentRoom(roomKey);
            const m = mpRef.current;
            if (m && room) void persistPosition(m, roomKey, room.spawn);
          },
          onPosition: (roomKey, pos) => {
            roomKeyRef.current = roomKey;
            const now = Date.now();
            if (now - lastPersistRef.current > 5000) {
              lastPersistRef.current = now;
              const m = mpRef.current;
              if (m) void persistPosition(m, roomKey, pos);
            }
          },
        },
        multiplayer: mp
          ? {
              actorId: mp.actorId,
              coupleId: mp.coupleId,
              broadcast: (update: PositionUpdate & { coupleId: string }) =>
                broadcastPosition(roomKeyRef.current, update),
              onRemote: () => () => {},
            }
          : undefined,
      });
      gameRef.current = handle;
      // Debug/testing hook: live remote actor count for e2e assertions.
      (window as unknown as { __luviaDebug?: object }).__luviaDebug = {
        get remoteCount() {
          const rk = roomKeyRef.current;
          return [...getRemoteActors().values()].filter((a) => a.roomKey === rk).length;
        },
      };
    });

    const unsubRemote = subscribeRemoteActors(() => {
      const rk = roomKeyRef.current;
      const n = [...getRemoteActors().values()].filter((a) => a.roomKey === rk).length;
      setRemoteCount(n);
    });

    return () => {
      cancelled = true;
      unsubRemote();
      leaveRoom?.();
      leavePresence?.();
      leaveAllChannels();
      clearRemoteActors();
      // Best-effort last-seen update on unmount.
      void touchLastSeen().catch(() => {});
      handle?.destroy();
      gameRef.current = null;
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
    // Mount once per (appearance, multiplayer) identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="relative w-full overflow-hidden rounded-3xl border border-border bg-bg shadow-luvia">
      <div
        ref={hostRef}
        className="aspect-[3/2] w-full"
        aria-label="LUVIA game world"
      />

      <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-2">
        <div className="rounded-full bg-surface/90 px-4 py-1.5 font-display text-sm font-semibold text-text shadow-luvia-sm backdrop-blur">
          {hud.roomName}
        </div>
        {remoteCount > 0 && (
          <div className="rounded-full bg-primary-soft px-3 py-1.5 font-body text-xs font-semibold text-primary">
            together here
          </div>
        )}
      </div>

      {hud.prompt && (
        <div className="pointer-events-none absolute bottom-16 left-1/2 -translate-x-1/2">
          <div className="rounded-full bg-surface/95 px-5 py-2 font-display text-sm font-semibold text-text shadow-luvia-sm">
            Press <kbd className="rounded bg-primary-soft px-1.5 py-0.5">E</kbd> — {hud.prompt.label}
          </div>
        </div>
      )}

      {hud.toast && (
        <div className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2">
          <div className="animate-luvia-float rounded-2xl bg-surface/95 px-5 py-2.5 font-body text-sm text-text shadow-luvia-sm">
            {hud.toast}
          </div>
        </div>
      )}

      <div className="pointer-events-none absolute bottom-4 right-4 hidden text-xs text-muted sm:block">
        WASD / arrows to wander · click to stroll · E to interact
      </div>
    </div>
  );
}

/** Upsert last-known position (throttled by caller). */
async function persistPosition(
  mp: MultiplayerContext,
  roomKey: string,
  pos: { x: number; y: number },
) {
  try {
    const supabase = getSupabaseBrowser();
    const { data: room } = await supabase
      .from("rooms")
      .select("id")
      .eq("room_key", roomKey)
      .limit(1)
      .maybeSingle();
    if (!room) return;
    await supabase
      .from("character_positions")
      .upsert(
        {
          room_id: room.id,
          profile_id: mp.actorId,
          x: pos.x,
          y: pos.y,
          facing: 1,
          moving: false,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "room_id,profile_id" },
      );
  } catch {
    /* persistence is best-effort */
  }
}
