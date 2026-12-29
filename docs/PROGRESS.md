# LUVIA — Progress

## Phase 00 — Foundation — COMPLETE ✅

**Date:** 2026-12-29 · **Repo:** `C:\luvia` (local git; remote TBD — see below)

### Delivered

- **Brand identity** — full palette (light/dark/night themes), Comfortaa + Nunito typography (Cyrillic incl. Mongolian), original intertwined-hearts logo system (mark, wordmark, app icon, favicon, manifest).
- **App shell** — branded loading screen, landing, email/password auth (sign in/up), character-creation onboarding with live preview, game viewport, settings (theme, account), error/404 pages.
- **Game engine** — Phaser 3.90 isolated from React (client-only dynamic import), data-driven room registry (zod-validated), 2 rooms (living room ↔ garden), movement (keys + click-to-move), y-sorted depth, interaction zones + exits, ambient particles + environment lighting, character appearance system, net-sync contract + Supabase Realtime channel plumbing.
- **Database** — `luvia` Postgres schema, 19 tables, full FK/unique/index design, RLS policies (couple-isolated), realtime publication, auto profile/inventory triggers. Migrations: `0001_core`, `0002_social`, `0003_rls_realtime`.
- **Docs** — all 11 documents in `docs/`.
- **Tests** — 11 Vitest unit tests + 5 Playwright e2e specs, all green.

### Verification results

| Check | Result |
|---|---|
| `tsc --noEmit` | ✅ clean |
| `eslint` | ✅ clean |
| `vitest run` | ✅ 11/11 |
| `next build` | ✅ all routes static |
| `playwright test` | ✅ 5/5 |
| Dev server + canvas mount | ✅ verified via headless Chromium (canvas 960×640, zero page errors) |
| Screenshots | `docs/screenshots/{landing,login,signup,onboarding,play-guest,play-moving}.png` |

### Environment notes / blockers

- **Disk space incident:** C: was 100% full mid-session (Turbopack cache writes failed, dev server crashed). Resolved by `npm cache clean --force` → ~11 GB freed. Recommend keeping ≥10 GB free.
- **Port 3000 occupied** by the OTGULLA-HUG dev server during verification; LUVIA ran on :3001. `npm run dev` picks the next free port automatically. Playwright uses dedicated :3100.
- **Supabase:** reuses the existing project's credentials (`.env.local`, gitignored) with all data isolated in the `luvia` schema. **Action required:** add `luvia` to exposed PostgREST schemas, then apply the 3 migrations.
- **Remote repo:** no `gh` CLI / GitHub credentials on this machine → local git repo only. To publish: create a private `luvia` repo on GitHub and `git remote add origin … && git push -u origin main`.
- **npm audit:** 1 moderate advisory reported on install (transitive); not force-fixed to avoid breaking Next 16.

### Known placeholders (intentional, Phase 00)

- Procedural placeholder textures (BootScene) — final art per ASSET_PIPELINE.md.
- Guest mode is local-only (no persistence).
- Position broadcast contract exists; remote actors render in Phase 01.
- Furniture `blocking` declared but collision not yet enforced.

### Next step

Awaiting approval → Phase 01 (couple invites, character persistence, world bootstrap, remote players, first real art pass).

---

## Phase 01 — Couple World, Invitations & Persistent Characters — CODE COMPLETE, BLOCKED ON SUPABASE CONFIG ⏳

**Date:** 2026-12-29 · **Repo:** `C:\luvia`

### Delivered

- **Couple invitations** — migration `0004_couples.sql`: `couple_invites` table (unique codes, expiry, single-use), `character_drafts` for pre-couple onboarding, security-definer RPCs `save_character_draft`, `create_couple`, `create_invite`, `preview_invite`, `accept_invite`. Invite acceptance is transactional: creates couple + both memberships + shared world + cottage rooms + character assignment, idempotent (re-accept returns existing couple). Users cannot join multiple couples (unique membership + RPC guards).
- **`/couple` page** — create couple, generate/copy invite link + code, join-by-code with preview → accept/decline, pending-invite state, connection status. Realtime subscription on `couple_members` for live status.
- **Character persistence** — onboarding saves draft via RPC; `/play` loads persisted character (name, appearance, hair, skin, clothing, accessories) + current room + last position from DB. Survives refresh/logout.
- **Realtime multiplayer** — `remoteStore.ts` (interpolation buffer), rewritten `presence.ts` (heartbeat, online/offline, last-seen, stale-position guard via `last_seen`), `RemoteActorSystem.ts` + `actorVisual.ts` (remote character rendering with correct animations), `NetSyncSystem` broadcasts position/room/anim state throttled, position writes are RPC-guarded (room must belong to the writer's couple). `GameViewport.tsx` is the React↔engine net bridge; `Game.ts`/`RoomScene.ts` wired for remote actors and room transitions.
- **Routing guards** — `/play` redirects to `/couple` when no couple; guest peek retained for no-session.
- **Tests** — `scripts/verify-multiplayer.mjs` (two real users, RLS negative tests), `tests/e2e/multiplayer.spec.ts` (two-browser spec, gated on env), smoke spec updated.

### Verification results

| Check | Result |
|---|---|
| `tsc --noEmit` | ✅ clean |
| `eslint` | ✅ clean |
| `vitest` | ✅ 11/11 |
| `playwright test` | ✅ 6 passed, 1 skipped (multiplayer spec self-skips without schema) |
| Real multiplayer (2 users) | ⛔ BLOCKED — see below |

### BLOCKER — manual Supabase steps required

PostgREST returns `Invalid schema: luvia`. Before real-multiplayer verification can run, you must:

1. Supabase Dashboard → SQL Editor → apply migrations `supabase/migrations/0001_core.sql` through `0004_couples.sql` (in order).
2. Dashboard → Settings → API → **Exposed schemas** → add `luvia` → save, then reload PostgREST (or wait ~1 min).
3. Realtime: ensure `luvia` schema tables are in the realtime publication (migration 0003 handles this if applied to the `luvia` schema).

After that, run `node scripts/verify-multiplayer.mjs` and `npx playwright test tests/e2e/multiplayer.spec.ts` with `LUVIA_E2E_REAL=1` to verify two-player sync for real.

### Notes

- All client `.schema()` calls removed — browser client already scopes to `luvia` via `db.schema`; `.schema().channel()` does not exist on the returned object (was crashing `useCouple`).
- Position persistence and room-change writes go through RLS + ownership checks; client never sends couple IDs for authorization.
- Hydration `caret-color` warnings on inputs remain cosmetic.
