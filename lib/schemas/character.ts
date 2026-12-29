import { z } from "zod";

/**
 * Appearance options offered during character creation.
 * Values are keys into the character texture atlas — never emoji,
 * never raw URLs from the client (docs/ART_DIRECTION.md).
 */
export const skinTones = [
  "porcelain",
  "peach",
  "honey",
  "amber",
  "cocoa",
  "umber",
] as const;

export const hairStyles = [
  "bob",
  "long",
  "puffs",
  "bun",
  "curly",
  "short",
] as const;

export const hairColors = [
  "espresso",
  "cocoa",
  "chestnut",
  "honey",
  "strawberry",
  "lavender",
  "powder-blue",
  "rose",
  "silver",
] as const;

export const outfitColors = [
  "blush",
  "lavender",
  "powder-blue",
  "sage",
  "butter",
  "peach",
  "cocoa",
] as const;

export const characterDraftSchema = z.object({
  name: z.string().trim().min(1).max(20),
  skinTone: z.enum(skinTones),
  hairStyle: z.enum(hairStyles),
  hairColor: z.enum(hairColors),
  outfitColor: z.enum(outfitColors),
});

export type CharacterDraft = z.infer<typeof characterDraftSchema>;
