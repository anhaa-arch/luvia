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
