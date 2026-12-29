"use client";

import { useEffect, useRef, useState } from "react";
import type { LuviaGameHandle } from "@/lib/game/engine/Game";
import type { CharacterDraft } from "@/lib/schemas/character";
import type { InteractionPrompt } from "@/lib/game/engine/types";
import { listRooms } from "@/lib/game/rooms/registry";

interface GameViewportProps {
  appearance: CharacterDraft;
}

interface HudState {
  roomName: string;
  prompt: InteractionPrompt | null;
  toast: string | null;
}

/**
 * Mounts the Phaser game client-side only. The engine module is
 * dynamic-imported so Phaser never runs during SSR.
 */
export function GameViewport({ appearance }: GameViewportProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<LuviaGameHandle | null>(null);
  const [hud, setHud] = useState<HudState>({
    roomName: "Living Room",
    prompt: null,
    toast: null,
  });
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;
    let handle: LuviaGameHandle | null = null;

    void import("@/lib/game/engine/Game").then(({ createLuviaGame }) => {
      if (cancelled || !hostRef.current) return;
      handle = createLuviaGame({
        parent: host,
        appearance,
        services: {
          onPrompt: (prompt) =>
            setHud((h) => ({ ...h, prompt })),
          onInteract: (action) => {
            const messages: Record<string, string> = {
              sit: "You settle in. So cozy.",
              read: "You lose yourself in a storybook.",
              "toggle-lamp": "The lamp glows warmly.",
              "pick-flower": "A wildflower for your pocket.",
              "enter-room": "",
            };
            const msg = messages[action];
            if (!msg) return;
            setHud((h) => ({ ...h, toast: msg }));
            if (toastTimer.current) clearTimeout(toastTimer.current);
            toastTimer.current = setTimeout(
              () => setHud((h) => ({ ...h, toast: null })),
              2600,
            );
          },
          onRoomChange: (roomKey) => {
            const room = listRooms().find((r) => r.key === roomKey);
            setHud((h) => ({ ...h, roomName: room?.name ?? roomKey, prompt: null }));
          },
        },
      });
      gameRef.current = handle;
    });

    return () => {
      cancelled = true;
      handle?.destroy();
      gameRef.current = null;
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
    // Appearance is captured at mount; character edits apply next session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="relative w-full overflow-hidden rounded-3xl border border-border bg-bg shadow-luvia">
      <div
        ref={hostRef}
        className="aspect-[3/2] w-full"
        aria-label="LUVIA game world"
      />

      {/* Top-left room chip */}
      <div className="pointer-events-none absolute left-4 top-4">
        <div className="rounded-full bg-surface/90 px-4 py-1.5 font-display text-sm font-semibold text-text shadow-luvia-sm backdrop-blur">
          {hud.roomName}
        </div>
      </div>

      {/* Interaction prompt is rendered inside the canvas near the player;
          this chip mirrors it for accessibility. */}
      {hud.prompt && (
        <div className="pointer-events-none absolute bottom-16 left-1/2 -translate-x-1/2">
          <div className="rounded-full bg-surface/95 px-5 py-2 font-display text-sm font-semibold text-text shadow-luvia-sm">
            Press <kbd className="rounded bg-primary-soft px-1.5 py-0.5">E</kbd> — {hud.prompt.label}
          </div>
        </div>
      )}

      {/* Toast */}
      {hud.toast && (
        <div className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2">
          <div className="animate-luvia-float rounded-2xl bg-surface/95 px-5 py-2.5 font-body text-sm text-text shadow-luvia-sm">
            {hud.toast}
          </div>
        </div>
      )}

      {/* Controls hint */}
      <div className="pointer-events-none absolute bottom-4 right-4 hidden text-xs text-muted sm:block">
        WASD / arrows to wander · click to stroll · E to interact
      </div>
    </div>
  );
}
