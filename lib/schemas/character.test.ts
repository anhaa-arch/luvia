import { describe, expect, it } from "vitest";
import { characterDraftSchema, skinTones, hairColors, outfitColors } from "./character";
import { CHARACTER_COLORS } from "@/lib/game/palette";

describe("characterDraftSchema", () => {
  const valid = {
    name: "AnkhAA",
    skinTone: "peach",
    hairStyle: "bob",
    hairColor: "espresso",
    outfitColor: "blush",
  };

  it("accepts a valid draft", () => {
    expect(characterDraftSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects empty and over-long names", () => {
    expect(characterDraftSchema.safeParse({ ...valid, name: "" }).success).toBe(false);
    expect(characterDraftSchema.safeParse({ ...valid, name: "x".repeat(21) }).success).toBe(false);
  });

  it("rejects unknown option keys", () => {
    expect(characterDraftSchema.safeParse({ ...valid, hairStyle: "mohawk" }).success).toBe(false);
    expect(characterDraftSchema.safeParse({ ...valid, outfitColor: "neon" }).success).toBe(false);
  });

  it("every offered option has a palette color", () => {
    for (const key of [...skinTones, ...hairColors, ...outfitColors]) {
      expect(CHARACTER_COLORS[key], key).toBeTypeOf("number");
    }
  });
});
