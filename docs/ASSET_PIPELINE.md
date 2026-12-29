# LUVIA — Asset Pipeline

Professional 2D workflow for all game art. Phase 00 defines the contract; production art lands Phase 01+.

## Sources

Priority order:
1. **Original art** commissioned/created for LUVIA (preferred).
2. **Properly licensed** asset packs (check license allows commercial game use + modification; record license in `assets/licenses/`).
3. Never: ripped game assets, unlicensed freebies, AI output without review, emoji as sprites.

## Naming conventions

```
{category}/{subcategory}/{name}_{variant}_{state}.png

characters/hero/{skin}/{hairstyle}_{haircolor}/idle_s.png
characters/partner/...same scheme...
furniture/{catalog_key}/base.png            e.g. furniture/furniture.sofa/base.png
rooms/{environment}/{room_key}/bg_day.png   e.g. rooms/cottage/cottage.living-room/bg_day.png
ui/{component}/{name}.svg
vfx/{name}.png
```

Lowercase, kebab-case folders, snake_case frames. Catalog keys (`furniture.sofa`) map 1:1 to `furniture_catalog.key` / `FURNITURE_CATALOG`.

## Sprite sheet spec

- Character frames: **64×96 px** per frame (head+body), exported at 1× and 2×.
- Animation sheet layout: uniform grid, JSON atlas (TexturePacker or free `free-tex-packer`) with `frames`, `animations` metadata.
- Required clips per character: `idle` (4f), `walk_down/up/left/right` (6f each), `sit`, `wave`, `love`, `sleep`. Frame rate 8–12 fps.
- Furniture: single PNG per catalog key, transparent background, bottom-center anchor, max 240×240 px canvas (engine scales to footprint).
- Room backgrounds: 1280×720 (or larger for scroll rooms), painted as a single layer + optional overlay layers (window-light, night variant).

## Engine integration contract

- BootScene generates textures keyed `furn-*`, `decor-*`, `char-*`, `particle-soft`. Production art replaces these **keys**, not scene code — `FURNITURE_CATALOG[].textureKey` and the BootScene generator are the only touch points.
- Room backgrounds load via `this.load.image(\`room-${key}-${environment}\`)` in a future `PreloadScene`; RoomConfig.environment selects the variant.

## Animation metadata

Atlas JSON per character:

```json
{ "frames": {...}, "animations": {
    "walk_down": { "frames": [0,1,2,3,4,5], "frameRate": 10, "loop": true } } }
```

Validated by a zod schema (`lib/game/animation/schema.ts`, Phase 01) before registration.

## Image optimization

- PNG-8 or WebP for UI/furniture; lossless WebP preferred where alpha needed.
- Texture atlases per room to minimize draw calls; max 2048×2048 per atlas.
- `next/image` for all web UI imagery; raw `<img>` only for SVG wordmarks.
- Budget: initial room load < 1.5 MB compressed.

## Directory layout (target)

```
assets-src/           raw masters (psd/aseprite), gitignored except exports
public/assets/game/   optimized runtime art (committed, sized for web)
assets/licenses/      license texts for third-party assets
```

Phase 00 ships only `public/assets/brand/*.svg` (logo system).
