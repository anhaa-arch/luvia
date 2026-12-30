import * as Phaser from "phaser";
import type { CharacterDraft } from "@/lib/schemas/character";
import type { RoomConfig } from "../rooms/schema";
import type { FurnitureCatalogEntry } from "../furniture/catalog";

/** Shared types for engine systems and scenes. */

export interface Vec2 {
  x: number;
  y: number;
}

export interface AppearanceParts {
  skin: Phaser.GameObjects.Sprite;
  hair: Phaser.GameObjects.Sprite;
  body: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
}

export interface PlayerActor {
  container: Phaser.GameObjects.Container;
  parts: AppearanceParts;
  /** World position of the feet — used for depth sorting and net sync. */
  pos: Vec2;
  facing: 1 | -1;
  moving: boolean;
  /** Pending click-to-move target, if any. */
  moveTarget: Vec2 | null;
  appearance: CharacterDraft;
}

export interface InteractionPrompt {
  zoneId: string;
  label: string;
  action: string;
}

export interface SceneServices {
  /** Called when the player enters/leaves an interaction zone radius. */
  onPrompt?: (prompt: InteractionPrompt | null) => void;
  /** Called when an interaction action fires. */
  onInteract?: (action: string, zoneId: string) => void;
  /** Called when the local player changes rooms. */
  onRoomChange?: (roomKey: string) => void;
  /** Called ~10x/sec with the local player's room + position for net sync. */
  onPosition?: (roomKey: string, pos: Vec2) => void;
}

export interface FurnitureSprite extends Phaser.GameObjects.Container {
  catalogKey: string;
  blocking: boolean;
  layer: "wall" | "floor" | "tall";
  footprint: { width: number; height: number };
  anchor: FurnitureCatalogEntry["anchor"];
}

export type { RoomConfig, FurnitureCatalogEntry, CharacterDraft };
