import type { FurnitureCatalogEntry } from "../furniture/catalog";

/**
 * Pure collision math for M0 — no Phaser dependency so it unit-tests
 * in plain node. All rects are in room-local logical pixels.
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * World-space collider for a furniture placement. The catalog `anchor`
 * describes which point of the footprint sits at (x, y) — mirrors the
 * sprite offset logic in RoomScene.makeFurnitureSprite.
 */
export function rectFromAnchor(
  x: number,
  y: number,
  footprint: { width: number; height: number },
  anchor: FurnitureCatalogEntry["anchor"],
): Rect {
  switch (anchor) {
    case "base-center":
      return { x: x - footprint.width / 2, y: y - footprint.height, width: footprint.width, height: footprint.height };
    case "base-left":
      return { x, y: y - footprint.height, width: footprint.width, height: footprint.height };
    case "center":
      return { x: x - footprint.width / 2, y: y - footprint.height / 2, width: footprint.width, height: footprint.height };
  }
}

/** Circle-vs-AABB overlap (player radius vs. furniture footprint). */
export function circleHitsRect(cx: number, cy: number, r: number, rect: Rect): boolean {
  const nx = Math.max(rect.x, Math.min(cx, rect.x + rect.width));
  const ny = Math.max(rect.y, Math.min(cy, rect.y + rect.height));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

/** True when a point (treated as a circle of `r`) overlaps any rect. */
export function hitsAnyRect(
  x: number,
  y: number,
  r: number,
  rects: readonly Rect[],
): boolean {
  return rects.some((rect) => circleHitsRect(x, y, r, rect));
}
