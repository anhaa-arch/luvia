# LUVIA — Technical Architecture

## Stack

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js 16** (App Router, Turbopack) | RSC + client islands, static shell, fast iteration |
| Language | **TypeScript strict** | `tsc --noEmit` gate |
| Game engine | **Phaser 3.90** | mature 2D, sprite/scene/particle model, isolated from React |
| UI | **React 19** + **Tailwind CSS 4** | HUD/menus over the canvas |
| State (UI) | **Zustand** (persisted) | theme, onboarding draft |
| Validation | **Zod 4** | env, room configs, character drafts, API payloads |
| Backend | **Supabase**: Auth, Postgres, Realtime, Storage | managed, realtime-native |
| Tests | **Vitest** (unit) + **Playwright** (e2e) | fast unit, real-browser smoke |

## Repository layout

```
app/                  routes: / /login /signup /onboarding /play /settings
components/           React UI (brand, auth, game viewport)
lib/
  env.ts              zod-validated environment
  schemas/            domain schemas (character, …)
  stores/             zustand stores
  supabase/           browser client (schema: luvia)
  game/
    palette.ts        brand colors for canvas
    config.ts         viewport, speeds, net timing
    rooms/            RoomConfig schema + registry (data-driven)
    furniture/        catalog schema + entries
    engine/           Phaser bootstrap, scenes, systems
    net/              Supabase Realtime presence/positions
supabase/migrations/  SQL foundation (schema luvia, RLS, realtime)
docs/                 this documentation set
tests/e2e/            Playwright specs
scripts/              capture-game.mjs (screenshots)
```

## Key decisions

### 1. Schema-per-app isolation (`luvia` Postgres schema)

The Supabase project is shared with another product. All LUVIA tables live in a dedicated `luvia` schema; the browser client sets `db.schema = "luvia"`. **Requirement:** add `luvia` to the project's exposed PostgREST schemas (Dashboard → Settings → API). Documented in DATABASE_DESIGN.md. Alternative considered: table prefixes — rejected as noisier and error-prone in policies.

### 2. Phaser fully isolated from React

- `lib/game/engine/Game.ts` is the only module that constructs `Phaser.Game`.
- `components/game/GameViewport.tsx` loads it via `import()` inside `useEffect` — **Phaser never executes during SSR** (verified: build passes, no window references at module top level).
- React ↔ engine communication is one-directional callbacks (`SceneServices`): prompt/toast/room-change/position events flow up; `gotoRoom()` flows down.

### 3. Data-driven rooms

Rooms are `RoomConfig` objects validated by zod at registry load. The engine contains zero room-specific geometry. Adding a room = registry entry + art. Furniture comes from `FURNITURE_CATALOG`; placements reference catalog keys.

### 4. Client-side auth (Phase 00)

Email/password via `@supabase/ssr` browser client. Session state lives in React (`/play` guards on it). Route-level protection via middleware/proxy is deferred — Phase 01 will add `proxy.ts` session refresh once the route map stabilizes.

### 5. No server state yet

Phase 00 has no server actions/API routes — the app is a static shell + client game. All persistence lands in Phase 01 against the migrated schema.

### 6. Environment strategy

`lib/env.ts` validates `NEXT_PUBLIC_*` vars with zod. In development, missing Supabase config degrades gracefully (game still runs as guest) instead of crashing — deliberate for foundation work.

## Performance notes

- Phaser bundle is code-split: it only loads on `/play` (dynamic import).
- `Phaser.Scale.FIT` + fixed 960×640 logical resolution; `roundPixels` for crisp pixel-art-adjacent rendering.
- Particles capped (1 mote / 350 ms) to protect low-end devices.

## Known limitations (Phase 00)

- Placeholder textures are procedurally generated shapes — final art pipeline pending.
- No remote-player rendering yet (position broadcast contract exists).
- Furniture collision declared in catalog but not enforced.
- Single active character per profile.
