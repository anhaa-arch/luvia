# LUVIA — Game Design Document

## Fantasy

You and your person share a small cottage at the edge of a daydream. You come and go as you please; the house remembers. Water the garden, write letters, argue playfully over sofa cushions, and collect the ordinary moments that add up to a life together.

## Tone & aesthetics

Hand-drawn illustrated dollhouse. Soft pastel palette (see BRAND_GUIDELINES). Rounded characters with simple dot-eyes. No violence, no fail states, no timers that punish absence — absence is the point.

## Core loop

```
open LUVIA → arrive home → see partner (if online) →
do something together (or alone) → leave a trace
(letter / moved furniture / picked flower / photo) → sign off
```

The loop is deliberately low-pressure: 5–20 minutes per visit.

## World structure

- **One world per couple** (`worlds.couple_id` unique) containing multiple `rooms`.
- Rooms are **data-driven** (`RoomConfig`, zod-validated): size, environment lighting, spawn, exits, interaction zones, furniture placements.
- Phase 00 ships two rooms: `cottage.living-room` and `cottage.garden` — placeholders proving multi-room traversal.
- Future environments (beach, snow village) are new `RoomConfig` sets + palette variants, not engine changes.

## Characters

- Each member customizes a character: name, skin tone, hair style/color, outfit color (see `lib/schemas/character.ts`).
- Appearance is data (option keys), never raw art — the engine maps keys to palette colors and texture variants.
- Phase 01: both characters render simultaneously; remote players interpolate toward broadcast positions.

## Interaction model

- **Movement:** WASD/arrows + click/tap-to-move. Walk bounds per room.
- **Depth sorting:** characters and furniture sort by base-y (fake-3D dollhouse perspective).
- **Interaction zones:** proximity + `E`/tap opens contextual actions (sit, read, light lamp, pick flower). Actions emit events the UI layer toasts.
- **Exits:** doorway zones transition rooms with a short dwell to prevent flicker.

## Social systems (schema ready, gameplay Phase 02+)

- **Gifts:** small items with optional 280-char notes.
- **Letters:** the mailbox — async, intimate, persistent. The emotional core.
- **Shared activities:** co-op verbs (cook together, garden together, stargaze).
- **Memories:** auto/manual snapshots of shared moments → timeline.
- **Mini-games:** asynchronous scores in `game_scores` (Phase 03).

## Economy

None in Phase 00–02. Later: a soft "hearts/stardust" currency earned by shared activities — never purchasable, never pay-to-win between the couple.

## Anti-goals

- Not an open-world MMO. The world is small on purpose.
- Not a chat app. Communication is letters, emotes, and proximity.
- Not competitive. Scores are shared memories, not ladders.
