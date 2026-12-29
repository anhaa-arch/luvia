# LUVIA — Testing Strategy

## Pyramid

```
        e2e (Playwright)      ← few, critical paths, real browser
      integration            ← Supabase RLS policies (Phase 01, pgTAP or API tests)
    unit (Vitest)            ← schemas, registries, pure logic — fast, many
```

## Unit tests (Vitest) — `npm test`

Current coverage:

| File | What it proves |
|---|---|
| `lib/game/rooms/registry.test.ts` | rooms validate, exits resolve, furniture keys exist, spawn/zone bounds sane |
| `lib/game/furniture/catalog.test.ts` | catalog entries satisfy schema, keys are unique slugs |
| `lib/schemas/character.test.ts` | character draft validation + every option has a palette color |

Phase 01 additions: zod schemas for API payloads, position interpolation math,
realtime message parsing, inventory stacking rules.

Environment: `node` (no DOM). Phaser code is excluded from unit tests —
it's verified through e2e instead.

## E2E tests (Playwright) — `npm run test:e2e`

`tests/e2e/smoke.spec.ts` — 5 specs against a dev server (auto-started on
port 3100):

- landing renders brand + CTAs
- login/signup forms render
- onboarding character creator renders
- play page offers guest peek

Phase 01 additions:

- full auth flow with a test Supabase user (env-gated)
- two-browser multiplayer test: open `/play` in two contexts, assert remote
  character appears (requires seeded couple + auth)
- room transition via exit zone
- onboarding → character persists → re-login restores it

## Manual verification checklist (per phase)

- [ ] `npm run typecheck` clean
- [ ] `npm run lint` clean (0 errors)
- [ ] `npm test` green
- [ ] `npm run build` succeeds
- [ ] `npm run dev` → walk through every route
- [ ] Guest mode: game canvas mounts, WASD moves character, room exit works
- [ ] Theme switcher cycles light/dark/night without reload artifacts

## Database testing (Phase 01+)

RLS is the security boundary — it gets explicit tests:

- couple A cannot `select` couple B's rooms/letters/gifts (expect `[]`/403)
- non-member cannot insert into another couple's `couple_members`
- `character_positions` write restricted to own profile

Approach: Supabase local (`supabase start`) + pgTAP or a vitest suite hitting
the REST API with two test users' JWTs.

## Screenshot regression (optional, Phase 02+)

`scripts/capture-game.mjs` produces `docs/screenshots/play-*.png`. Playwright
`toHaveScreenshot()` can diff the canvas region once art stabilizes — defer
until placeholder art is replaced (pixel diffs on procedural art are noisy).

## CI (future)

GitHub Actions: `typecheck → lint → vitest → build → playwright` on PRs.
Requires secrets for Supabase test project + `playwright install --with-deps`.
