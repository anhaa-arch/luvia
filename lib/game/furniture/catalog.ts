import { z } from "zod";

/**
 * Furniture catalog — the shared vocabulary rooms place from.
 * Phase 00 ships placeholder textures generated at boot; final art
 * replaces the `textureKey` mapping (docs/ASSET_PIPELINE.md).
 */
export const furnitureCatalogEntrySchema = z.object({
  key: z.string().min(1),
  name: z.string().min(1),
  /** Footprint in logical px, used for placement validation. */
  footprint: z.object({ width: z.number().positive(), height: z.number().positive() }),
  /**
   * Which point of the sprite aligns to the placement (x,y):
   * "base-center" = bottom-center (standard for depth sorting),
   * "center" = middle (wall hangings), "base-left" etc.
   */
  anchor: z.enum(["base-center", "center", "base-left"]).default("base-center"),
  /** Default render layer; room placements may override. */
  defaultLayer: z.enum(["wall", "floor", "tall"]).default("floor"),
  /** Walkable-blocking for collision (Phase 01+; declared now). */
  blocking: z.boolean().default(true),
  textureKey: z.string().min(1),
});

export type FurnitureCatalogEntry = z.infer<typeof furnitureCatalogEntrySchema>;

export const FURNITURE_CATALOG: Record<string, FurnitureCatalogEntry> = {
  "rug.round": {
    key: "rug.round",
    name: "Round braided rug",
    footprint: { width: 220, height: 120 },
    anchor: "center",
    defaultLayer: "floor",
    blocking: false,
    textureKey: "furn-rug-round",
  },
  "furniture.sofa": {
    key: "furniture.sofa",
    name: "Cloud sofa",
    footprint: { width: 200, height: 90 },
    anchor: "base-center",
    defaultLayer: "floor",
    blocking: true,
    textureKey: "furn-sofa",
  },
  "furniture.armchair": {
    key: "furniture.armchair",
    name: "Reading armchair",
    footprint: { width: 90, height: 100 },
    anchor: "base-center",
    defaultLayer: "floor",
    blocking: true,
    textureKey: "furn-armchair",
  },
  "furniture.coffee-table": {
    key: "furniture.coffee-table",
    name: "Low coffee table",
    footprint: { width: 110, height: 60 },
    anchor: "base-center",
    defaultLayer: "floor",
    blocking: true,
    textureKey: "furn-coffee-table",
  },
  "furniture.bookshelf": {
    key: "furniture.bookshelf",
    name: "Story bookshelf",
    footprint: { width: 110, height: 160 },
    anchor: "base-center",
    defaultLayer: "tall",
    blocking: true,
    textureKey: "furn-bookshelf",
  },
  "furniture.floor-lamp": {
    key: "furniture.floor-lamp",
    name: "Glow floor lamp",
    footprint: { width: 50, height: 140 },
    anchor: "base-center",
    defaultLayer: "tall",
    blocking: false,
    textureKey: "furn-floor-lamp",
  },
  "furniture.potted-plant": {
    key: "furniture.potted-plant",
    name: "Potted friend",
    footprint: { width: 60, height: 90 },
    anchor: "base-center",
    defaultLayer: "floor",
    blocking: true,
    textureKey: "furn-plant",
  },
  "furniture.bed": {
    key: "furniture.bed",
    name: "Dream bed",
    footprint: { width: 150, height: 110 },
    anchor: "base-center",
    defaultLayer: "floor",
    blocking: true,
    textureKey: "furn-bed",
  },
  "decor.window": {
    key: "decor.window",
    name: "Round window",
    footprint: { width: 120, height: 120 },
    anchor: "center",
    defaultLayer: "wall",
    blocking: false,
    textureKey: "decor-window",
  },
  "decor.painting": {
    key: "decor.painting",
    name: "Couple portrait",
    footprint: { width: 90, height: 70 },
    anchor: "center",
    defaultLayer: "wall",
    blocking: false,
    textureKey: "decor-painting",
  },
  "decor.star-lamp": {
    key: "decor.star-lamp",
    name: "Star lamp",
    footprint: { width: 40, height: 40 },
    anchor: "center",
    defaultLayer: "wall",
    blocking: false,
    textureKey: "decor-star-lamp",
  },
};

export function getFurniture(key: string): FurnitureCatalogEntry | undefined {
  return FURNITURE_CATALOG[key];
}
