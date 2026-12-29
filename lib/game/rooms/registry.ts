import { z } from "zod";
import { roomConfigSchema, type RoomConfig } from "./schema";

/**
 * Room registry. Adding a room = adding an entry here (plus its art).
 * All entries are validated through the zod schema at module load so a
 * malformed config fails fast in dev and tests.
 */

const rawRooms: z.input<typeof roomConfigSchema>[] = [
  {
    key: "cottage.living-room",
    name: "Living Room",
    description: "The heart of your cottage — soft light and good company.",
    size: { width: 1280, height: 720 },
    environment: "day",
    spawn: { x: 640, y: 480 },
    walkBounds: { left: 60, right: 60, top: 150, bottom: 60 },
    exits: [
      {
        id: "exit-garden",
        label: "Garden door",
        at: { x: 1180, y: 420 },
        radius: 60,
        targetRoomKey: "cottage.garden",
        targetSpawn: { x: 120, y: 500 },
      },
    ],
    interactionZones: [
      { id: "zone-sofa", label: "Curl up on the sofa", at: { x: 420, y: 430 }, radius: 70, action: "sit" },
      { id: "zone-bookshelf", label: "Browse storybooks", at: { x: 200, y: 330 }, radius: 60, action: "read" },
      { id: "zone-lamp", label: "Light the lamp", at: { x: 760, y: 350 }, radius: 55, action: "toggle-lamp" },
    ],
    furniture: [
      { catalogKey: "decor.window", x: 640, y: 120 },
      { catalogKey: "decor.painting", x: 980, y: 150 },
      { catalogKey: "rug.round", x: 560, y: 540 },
      { catalogKey: "furniture.sofa", x: 420, y: 470 },
      { catalogKey: "furniture.armchair", x: 700, y: 520, flipX: true },
      { catalogKey: "furniture.coffee-table", x: 540, y: 560 },
      { catalogKey: "furniture.bookshelf", x: 140, y: 420 },
      { catalogKey: "furniture.floor-lamp", x: 800, y: 420 },
      { catalogKey: "furniture.potted-plant", x: 1120, y: 620 },
    ],
  },
  {
    key: "cottage.garden",
    name: "Garden",
    description: "Petals on the breeze and room to dream.",
    size: { width: 1280, height: 720 },
    environment: "day",
    spawn: { x: 120, y: 500 },
    walkBounds: { left: 60, right: 60, top: 170, bottom: 70 },
    exits: [
      {
        id: "exit-house",
        label: "Back inside",
        at: { x: 60, y: 460 },
        radius: 60,
        targetRoomKey: "cottage.living-room",
        targetSpawn: { x: 1120, y: 430 },
      },
    ],
    interactionZones: [
      { id: "zone-bench", label: "Sit under the blossom tree", at: { x: 640, y: 430 }, radius: 70, action: "sit" },
      { id: "zone-flowers", label: "Pick a wildflower", at: { x: 980, y: 600 }, radius: 60, action: "pick-flower" },
    ],
    furniture: [
      { catalogKey: "decor.star-lamp", x: 640, y: 120 },
      { catalogKey: "furniture.potted-plant", x: 160, y: 600 },
      { catalogKey: "furniture.potted-plant", x: 1120, y: 600 },
      { catalogKey: "furniture.armchair", x: 700, y: 500, flipX: false },
    ],
  },
];

export const ROOMS: Record<string, RoomConfig> = Object.fromEntries(
  rawRooms.map((room) => {
    const parsed = roomConfigSchema.parse(room);
    // Validate exit targets exist at parse time (forward refs allowed —
    // second pass below).
    return [parsed.key, parsed];
  }),
);

for (const room of Object.values(ROOMS)) {
  for (const exit of room.exits) {
    if (!ROOMS[exit.targetRoomKey]) {
      throw new Error(`Room "${room.key}" exits to unknown room "${exit.targetRoomKey}"`);
    }
  }
}

export function getRoom(key: string): RoomConfig {
  const room = ROOMS[key];
  if (!room) throw new Error(`Unknown room "${key}"`);
  return room;
}

export function listRooms(): RoomConfig[] {
  return Object.values(ROOMS);
}

export const START_ROOM_KEY = "cottage.living-room";
