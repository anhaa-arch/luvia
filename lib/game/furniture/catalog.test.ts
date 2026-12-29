import { describe, expect, it } from "vitest";
import { FURNITURE_CATALOG, furnitureCatalogEntrySchema } from "./catalog";

describe("furniture catalog", () => {
  it("every entry validates against the schema", () => {
    for (const entry of Object.values(FURNITURE_CATALOG)) {
      expect(furnitureCatalogEntrySchema.safeParse(entry).success, entry.key).toBe(true);
    }
  });

  it("keys are unique dot-separated slugs", () => {
    const keys = Object.keys(FURNITURE_CATALOG);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) {
      expect(key).toMatch(/^[a-z0-9]+(\.[a-z0-9-]+)+$/);
    }
  });
});
