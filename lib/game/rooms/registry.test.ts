import { describe, expect, it } from "vitest";
import { listRooms, getRoom, START_ROOM_KEY } from "./registry";
import { getFurniture } from "../furniture/catalog";

describe("room registry", () => {
  it("has a valid start room", () => {
    const room = getRoom(START_ROOM_KEY);
    expect(room.key).toBe(START_ROOM_KEY);
    expect(room.size.width).toBeGreaterThan(0);
  });

  it("every room's exits resolve to existing rooms", () => {
    for (const room of listRooms()) {
      for (const exit of room.exits) {
        expect(() => getRoom(exit.targetRoomKey)).not.toThrow();
      }
    }
  });

  it("every furniture placement references a catalog entry", () => {
    for (const room of listRooms()) {
      for (const placement of room.furniture) {
        expect(getFurniture(placement.catalogKey), `${room.key} → ${placement.catalogKey}`).toBeDefined();
      }
    }
  });

  it("spawn points sit inside walk bounds", () => {
    for (const room of listRooms()) {
      const { spawn, walkBounds, size } = room;
      expect(spawn.x).toBeGreaterThanOrEqual(walkBounds.left);
      expect(spawn.x).toBeLessThanOrEqual(size.width - walkBounds.right);
      expect(spawn.y).toBeGreaterThanOrEqual(walkBounds.top);
      expect(spawn.y).toBeLessThanOrEqual(size.height - walkBounds.bottom);
    }
  });

  it("interaction zones and exits are inside the room", () => {
    for (const room of listRooms()) {
      for (const zone of [...room.interactionZones, ...room.exits]) {
        expect(zone.at.x).toBeGreaterThan(0);
        expect(zone.at.x).toBeLessThan(room.size.width);
        expect(zone.at.y).toBeGreaterThan(0);
        expect(zone.at.y).toBeLessThan(room.size.height);
      }
    }
  });
});
