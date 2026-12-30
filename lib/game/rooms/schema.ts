import { z } from "zod";
import type { GameEnvironment } from "../palette";

/**
 * Data-driven room definition. Rooms are pure data — the engine never
 * hardcodes room layouts. See docs/GAME_ENGINE_ARCHITECTURE.md.
 */

export const roomEnvironmentSchema = z.enum(["day", "dusk", "night"]);

export const vec2Schema = z.object({
  x: z.number(),
  y: z.number(),
});

export const interactionZoneSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  /** Circle around `at` in room-local coordinates. */
  at: vec2Schema,
  radius: z.number().positive().default(56),
  /** Free-form action id handled by the interaction system (e.g. "sit", "read"). */
  action: z.string().min(1),
});

export const exitSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  at: vec2Schema,
  radius: z.number().positive().default(48),
  /** Registry key of the destination room. */
  targetRoomKey: z.string().min(1),
  /** Spawn point inside the destination room. */
  targetSpawn: vec2Schema.optional(),
});

export const furniturePlacementSchema = z.object({
  catalogKey: z.string().min(1),
  x: z.number(),
  y: z.number(),
  flipX: z.boolean().default(false),
  /**
   * Render layer: "wall" items sort behind characters, "floor" items
   * sort by y with characters (rug under everything), "tall" items
   * always render in front.
   */
  layer: z.enum(["wall", "floor", "tall"]).default("floor"),
});

export const roomConfigSchema = z.object({
  /**
   * Version of this config's shape. v1 = current. DB-persisted configs
   * carry `rooms.config_version`; the loader migrates forward when a
   * newer engine meets an older config.
   */
  configVersion: z.number().int().min(1).default(1),
  /** Stable registry key, e.g. "cottage.living-room". */
  key: z
    .string()
    .min(1)
    .regex(/^[a-z0-9]+(\.[a-z0-9-]+)*$/, "room keys are dot-separated slugs"),
  name: z.string().min(1),
  description: z.string().default(""),
  /** Logical pixel size of the room; camera scrolls when larger than viewport. */
  size: z.object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
  environment: roomEnvironmentSchema,
  spawn: vec2Schema,
  /** Walkable inset from room edges (walls). */
  walkBounds: z
    .object({
      left: z.number().default(48),
      right: z.number().default(48),
      top: z.number().default(40),
      bottom: z.number().default(56),
    })
    .default({ left: 48, right: 48, top: 40, bottom: 56 }),
  exits: z.array(exitSchema).default([]),
  interactionZones: z.array(interactionZoneSchema).default([]),
  furniture: z.array(furniturePlacementSchema).default([]),
});

export type RoomConfig = z.infer<typeof roomConfigSchema>;
export type { GameEnvironment };
