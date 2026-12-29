import * as Phaser from "phaser";
import { GAME_VIEWPORT } from "../config";
import { BootScene } from "./scenes/BootScene";
import { RoomScene } from "./scenes/RoomScene";
import type { CharacterDraft } from "../../schemas/character";
import type { SceneServices } from "./types";

export interface LuviaGameHandle {
  /** Switch the active room (e.g. via exits or the map UI). */
  gotoRoom: (roomKey: string) => void;
  destroy: () => void;
  /** Phaser game instance — exposed for debugging/devtools. */
  game: Phaser.Game;
}

export interface LuviaGameOptions {
  parent: HTMLElement;
  appearance?: CharacterDraft;
  startRoomKey?: string;
  services?: SceneServices;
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
    services,
  });

  const handle: LuviaGameHandle = {
    game,
    gotoRoom(roomKey: string) {
      const roomScene = game.scene.getScene("Room") as RoomScene;
      roomScene?.scene.restart({ roomKey, appearance, services });
    },
    destroy() {
      game.destroy(true);
    },
  };

  return handle;
}
