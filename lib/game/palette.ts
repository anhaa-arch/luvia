/**
 * Game-side mirror of the CSS design tokens in app/globals.css.
 * Phaser needs numeric colors; CSS vars can't be read reliably inside
 * canvas textures, so keep these in sync (docs/BRAND_GUIDELINES.md).
 */
export type GameEnvironment = "day" | "dusk" | "night";

export interface EnvironmentPalette {
  /** Ambient light overlay color multiplied over the room. */
  light: number;
  /** Wall / sky tint behind room art. */
  tint: number;
  /** Shadow / depth tint for depth-sorted objects. */
  shadow: number;
  /** UI accent inside the game (zone prompts, toasts). */
  accent: number;
  particleColor: number;
}

export const GAME_PALETTES: Record<GameEnvironment, EnvironmentPalette> = {
  day: {
    light: 0xfff3dd,
    tint: 0xffffff,
    shadow: 0xcbb7c9,
    accent: 0xf08a4b,
    particleColor: 0xf6dfa8,
  },
  dusk: {
    light: 0xf3c9a8,
    tint: 0xf6d9c4,
    shadow: 0x8d7590,
    accent: 0xf2a7bb,
    particleColor: 0xf2a7bb,
  },
  night: {
    light: 0x8f86c9,
    tint: 0x6f63a8,
    shadow: 0x141126,
    accent: 0xf2b8cf,
    particleColor: 0xc9b6e4,
  },
};

/** Brand colors reused for characters, UI chips and zone markers. */
export const BRAND = {
  blush: 0xf2a7bb,
  blushDeep: 0xdd7f9c,
  lavender: 0xc9b6e4,
  lavenderDeep: 0x9d84c9,
  cream: 0xfff6ec,
  peach: 0xffb37a,
  peachDeep: 0xf08a4b,
  blue: 0xa9cdec,
  sage: 0xa8c3a0,
  butter: 0xf6dfa8,
  cocoa: 0x7a5c50,
} as const;

export type BrandColorName = keyof typeof BRAND;

/** Maps character-creation option keys to brand palette entries. */
export const CHARACTER_COLORS: Record<string, number> = {
  porcelain: 0xf6e3d4,
  peach: 0xf2c4a8,
  honey: 0xd9a066,
  amber: 0xa86b3f,
  cocoa: 0x6f4a33,
  umber: 0x4e3428,
  espresso: 0x3a2a22,
  chestnut: 0x7a4a2b,
  strawberry: 0xd96a7e,
  "powder-blue": BRAND.blue,
  rose: 0xe58aa5,
  silver: 0xcfc6d8,
  lavender: BRAND.lavender,
  blush: BRAND.blush,
  sage: BRAND.sage,
  butter: BRAND.butter,
};
