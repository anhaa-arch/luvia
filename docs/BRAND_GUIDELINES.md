# LUVIA — Brand Guidelines

**Tagline:** *A little world for two.*
**Category:** 2D multiplayer couple life-simulation game.

## Personality

Romantic · cozy · dreamy · playful · wholesome · magical · warm · intimate.

Every surface — marketing, UI, game world — should feel like a hand-illustrated dollhouse at golden hour. Think Toca Boca warmth, Play Together coziness, and quiet Japanese-indie tenderness. Never corporate, never SaaS.

## Color system

Tokens live in `app/globals.css` (`:root` / `[data-theme]`) and are mirrored numerically in `lib/game/palette.ts` for the Phaser canvas. **Keep the two in sync.**

### Brand palette

| Token | Hex | Use |
|---|---|---|
| blush | `#F2A7BB` | primary warmth, hearts, accents |
| blush-deep | `#DD7F9C` | primary actions, emphasis |
| lavender | `#C9B6E4` | secondary surfaces, night sky |
| lavender-deep | `#9D84C9` | secondary actions |
| cream | `#FFF6EC` | paper, UI background (light) |
| peach | `#FFB37A` | highlights, rewards |
| peach-deep | `#F08A4B` | accent actions |
| powder blue | `#A9CDEC` | sky, water, calm surfaces |
| sage | `#A8C3A0` | garden, plants, growth |
| butter | `#F6DFA8` | light particles, warmth |
| cocoa | `#7A5C50` | outlines, wood, grounding |

### Semantic tokens (per theme)

`bg · surface · surface-raised · primary(+soft) · secondary(+soft) · accent(+soft) · text · text-muted · border · shadow`

Three environments: **light** (daylight cream), **dark** (dusk lavender), **night** (dreamy indigo). The player picks via Settings → World lighting; persisted in `localStorage["luvia-theme"]`.

### Game environment lighting

Each room declares `environment: "day" | "dusk" | "night"` in its RoomConfig. `GAME_PALETTES` provides `light` (ambient overlay), `tint` (wall/sky), `shadow` (depth tint) and `particleColor` (ambient motes).

## Typography

| Role | Font | Notes |
|---|---|---|
| Display / game UI | **Comfortaa** (400–700) | rounded, friendly; Cyrillic subset |
| Body / long text | **Nunito** (400–800) | highly readable; Cyrillic subset |

Both are loaded via `next/font/google` with `latin` + `cyrillic` subsets. Mongolian Cyrillic letters (Ө, Ү, and the full Mongolian inventory) live in the Cyrillic block and render correctly. UI fallback stack: `ui-rounded, "Segoe UI", sans-serif`.

In-canvas text uses `"Comfortaa, sans-serif"` — register the font in Phaser if custom styling is needed later.

## Logo

- **Symbol:** two intertwined hearts (one cream, one peach) on a blush→lavender gradient squircle — "a world for two".
- **Wordmark:** `LUVIA` in Comfortaa 700, letter-spaced, with the tagline underneath.

Assets (all original, hand-authored SVG):

| File | Use |
|---|---|
| `public/assets/brand/mark.svg` | header mark, loading, avatars |
| `public/assets/brand/logo.svg` | full horizontal wordmark |
| `public/assets/brand/app-icon.svg` | PWA icon / app stores |
| `app/icon.svg` | favicon (copy of mark) |
| `app/manifest.ts` | PWA manifest |

Rules: never recolor the hearts independently, keep ≥24px clear space, don't rotate or add effects.

## Voice & tone

Warm, gentle, second-person, a little playful. Examples: "Warming up your little world…", "A little hiccup — your world is safe." Avoid exclamation overload, jargon, and anything that sounds like a dashboard.
