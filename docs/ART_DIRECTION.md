# LUVIA — Art Direction

## North star

A **hand-drawn illustrated dollhouse** — think paper-craft diorama, warm gouache, soft edges. The world should feel painted, not rendered. Characters are simple, rounded, and expressive (dot eyes, stubby limbs implied by silhouette).

## References (inspiration only — never copy)

- Toca Boca World — chunky readable shapes, saturated-but-soft palettes
- Play Together — cozy social spaces, isometric-ish depth
- Japanese indie (e.g. Kotodama Days, A Short Hike adjacent coziness)
- Storybook illustration: visible brush texture, imperfect outlines

## Palette application in-world

| Environment | Walls/sky | Light | Mood |
|---|---|---|---|
| `day` | cream walls, warm wood floor | soft gold overlay 6% | morning comfort |
| `dusk` | rose-lavender wash | multiply overlay ~22% | winding down |
| `night` | deep indigo, star lamp glow | cool multiply | dreams |

Rooms pick `environment` in RoomConfig; `AmbientSystem` applies the tint + drifting motes automatically.

## Character design

- ~2.5 heads tall, rounded capsule body, oversized head.
- 6 skin tones, 6 hair styles, 9 hair colors, 7 outfit colors (see `lib/schemas/character.ts`) — all mapping to brand palette entries.
- Face: two dot eyes + tiny smile; expression variants come later (blink, happy, love).
- **No emoji anywhere as final art.** Emotes, if added, are drawn sprite frames.

## Room composition rules

- Rooms are authored at 1280×720 logical px minimum; camera viewport is 960×640, so composition must read at both full-room and scrolled views.
- Wall band occupies the top ~20%; walkable floor below. Exits live at edges.
- Furniture anchors: `base-center` (depth-sorted), `center` (wall decor), `base-left`.
- Every room needs: 1 rug or soft focal point, 1 light source (window/lamp/star), 1 personal object hinting at the couple.

## UI art direction

- Rounded-2xl/3xl cards, soft shadows (`shadow-luvia`), cream surfaces.
- Buttons: blush primary, lavender secondary, peach accent — never harsh contrasts.
- Icons: line-style, 2px stroke, cocoa colorway on light surfaces.

## Placeholder art policy (Phase 00)

Current textures are **procedurally generated soft shapes** in BootScene — deliberately simple, clearly placeholder, and swappable. They exist to prove the pipeline, not to ship. Phase 01 replaces them per ASSET_PIPELINE.md.
