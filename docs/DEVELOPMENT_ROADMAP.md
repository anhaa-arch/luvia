# LUVIA — Development Roadmap

## Phase 00 — Foundation ✅ (this delivery)

Brand identity, design tokens, logo SVGs, Next.js 16 + TS strict shell,
Phaser engine skeleton (movement, rooms, depth sort, interactions,
ambient), Supabase schema + RLS + realtime publication, zod-validated
data-driven rooms, Vitest + Playwright, full docs.

**Gate:** typecheck ✓ · lint ✓ · unit tests ✓ · e2e ✓ · build ✓ · app runs ✓

## Phase 01 — The couple, live

- Couple invite flow (`couple_invites`, join-by-code)
- Character creation → `characters` + `character_appearance` persistence
- World bootstrap: create `worlds` + seed `rooms` from registry on couple creation
- Remote player rendering: presence + interpolated remote actors
- `character_positions` upserts on room change
- Route protection (`proxy.ts` session refresh), onboarding gating by DB state
- Replace placeholder textures with first commissioned/placeholder-pack art

**Exit criteria:** two browsers see each other's characters walking the cottage in real time; refresh keeps you where you were.

## Phase 02 — Home & heart

- Furniture placement mode (drag from catalog, validate footprint, persist `furniture_placements`)
- Shared inventory UI + item tooltips
- Gifts flow (send → deliver → open) with confetti moment
- Letters + mailbox UI (compose, delivered_at scheduling, read receipts)
- Interaction action implementations (sit on sofa, read book, pick flower → inventory)

## Phase 03 — Play together

- Mini-game framework (`game_definitions`, `game_scores`) — first game: "Memory match under the stars"
- Shared activities co-op verbs (cook, garden, stargaze) → `shared_activities`
- Memories timeline auto-capture (first room visit, first letter, etc.)
- Daily gentle prompts ("water the garden together?")

## Phase 04 — More world

- Additional environments: beach, snow village (new palettes + RoomConfigs)
- Room expansion/unlock system
- Weather & day/night cycle synced to real time
- Supabase Storage: memory photos, avatar uploads

## Phase 05+ — Polish & reach

- Sound design (ambience per environment, interaction SFX, UI chimes)
- Accessibility pass (reduced motion, color-blind-safe markers, keyboard-only play)
- Mobile touch controls refinement
- Localization: English + Mongolian (Cyrillic) — fonts already support it
- Optional accounts linking (OAuth providers)
- Analytics (privacy-first, couple-opt-in)

## Technical debt ledger

| Item | Phase |
|---|---|
| Furniture collision (catalog declares `blocking`, engine ignores it) | 01 |
| Remote actor interpolation + name tags | 01 |
| Route-level auth middleware (`proxy.ts`) | 01 |
| Server-side world bootstrap API route | 01 |
| Save versioning for `rooms.config` schema evolution | 02 |
| Realtime rate-limit/backoff on position broadcast | 02 |
