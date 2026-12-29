import * as Phaser from "phaser";
import { GAME_VIEWPORT } from "../config";
import { BootScene } from "./scenes/BootScene";
import { RoomScene } from "./scenes/RoomScene";
import type { CharacterDraft } from "../../schemas/character";
import type { SceneServices } from "./types";
import type { PositionUpdate } from "./systems/NetSyncSystem";
import { netSync } from "./systems/NetSyncSystem";

export interface LuviaGameHandle {
  /** Switch the active room (e.g. via exits or the map UI). */
  gotoRoom: (roomKey: string) => void;
  destroy: () => void;
  /** Phaser game instance — exposed for debugging/devtools. */
  game: Phaser.Game;
}

export interface MultiplayerHooks {
  actorId: string;
  coupleId: string;
  /** Send a position update on the current room channel. */
  broadcast: (update: PositionUpdate & { coupleId: string }) => void;
  /** Subscribe to remote position updates; returns unsubscribe. */
  onRemote: (handler: (update: PositionUpdate & { coupleId: string }) => void) => () => void;
}

export interface LuviaGameOptions {
  parent: HTMLElement;
  appearance?: CharacterDraft;
  startRoomKey?: string;
  actorId?: string;
  services?: SceneServices;
  multiplayer?: MultiplayerHooks;
}

export const BOOT_DATA_KEY = "luvia.boot";

/**
 * Owns the Phaser.Game lifecycle. MUST only be called client-side —
 * the caller (components/game/GameViewport.tsx) dynamic-imports this
 * module with ssr:false.
 */
export function createLuviaGame(options: LuviaGameOptions): LuviaGameHandle {
  const appearance = options.appearance;
  const startRoom = options.startRoomKey ?? "cottage.living-room";
  const actorId = options.actorId ?? "local";

  const services: SceneServices = {
    ...options.services,
    onRoomChange: (roomKey) => {
      options.services?.onRoomChange?.(roomKey);
      handle.gotoRoom(roomKey);
    },
  };

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: options.parent,
    width: GAME_VIEWPORT.width,
    height: GAME_VIEWPORT.height,
    backgroundColor: "#241e2e",
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    render: { antialias: true, roundPixels: true },
    scene: [BootScene, RoomScene],
    fps: { target: 60 },
  });

  game.registry.set(BOOT_DATA_KEY, {
    roomKey: startRoom,
    appearance,
    actorId,
    services,
  });

  // Wire realtime sync when a couple context is provided.
  if (options.multiplayer) {
    const mp = options.multiplayer;
    netSync.attach({
      broadcast: (u) => mp.broadcast({ ...u, coupleId: mp.coupleId }),
      subscribe: (handler) => mp.onRemote(handler),
    });
  }

  const handle: LuviaGameHandle = {
    game,
    gotoRoom(roomKey: string) {
      const roomScene = game.scene.getScene("Room") as RoomScene;
      roomScene?.scene.restart({ roomKey, appearance, actorId, services });
    },
    destroy() {
      netSync.detach();
      game.destroy(true);
    },
  };

  return handle;
}
