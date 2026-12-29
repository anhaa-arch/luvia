# LUVIA — Phase 02 Plan: Home & Heart

**Status:** proposed — awaiting approval before implementation.
**Scope (per DEVELOPMENT_ROADMAP):** furniture placement, shared inventory UI,
gifts, letters/mailbox, interaction actions — plus carried-over tech debt
(furniture collision, `rooms.config` versioning, broadcast rate-limiting) and a
dedicated disconnect/reconnect test.

Phase 01 is frozen: all couple/invite/presence/netcode work stays as-is. Phase 02
extends it; nothing is rebuilt.

---

## 1. Dependencies & prerequisites

| Dependency | Status | Notes |
|---|---|---|
| Couple world + bootstrap (0004) | ✅ done | world/rooms/characters/positions exist |
| Realtime remote actors + presence | ✅ done | broadcast channels + heartbeat |
| `furniture_catalog` / `furniture_placements` | ✅ tables exist | catalog seeded; placements written only by bootstrap today |
| `inventories` / `inventory_items` | ✅ tables exist | auto-created per couple; **not in realtime publication yet** |
| `gifts` / `letters` | ✅ tables exist | **already in realtime publication** (0003) |
| `rooms.config` versioning | ❌ missing | needed before placement mode mutates room state |
| Furniture collision | ❌ missing | catalog declares `blocking`, engine ignores it |
| Broadcast rate-limit/backoff | ❌ missing | position updates are throttled but have no backoff |

**New migration required:** `0005_home_heart.sql` — realtime publication adds
(`inventory_items`, `furniture_placements`), any small schema additions below,
RLS review for new write paths. All migrations stay rerunnable
(`if not exists` / `or replace` / `drop policy if exists`).

---

## 2. Database changes (migration 0005, planned)

- `alter publication supabase_realtime add table` for `luvia.inventory_items`
  and `luvia.furniture_placements` (guarded by `pg_publication_tables` check,
  same pattern as 0003/0004).
- `rooms.config` → add `config_version int not null default 1` column
  (or embed `"v":1` in jsonb — decide at implementation; column is cleaner for
  queries). Engine zod schema gains `configVersion` with default for backward
  compat with existing rows.
- Possible `item_catalog` table **only if** item vocabulary outgrows code —
  current plan keeps item keys in a zod-validated TS catalog
  (`lib/game/items/catalog.ts`) mirroring the furniture pattern; revisit if
  Phase 03 needs DB-driven items.
- RLS: `furniture_placements` already has member-all policy (0003) — verify it
  permits both members to insert/update/delete (it does: `for all … is_my_couple`).
  `inventory_items` same. No new policies expected; audit only.
- Optional RPC `place_furniture(room_id, catalog_key, x, y, flip_x)` —
  **decision point:** direct table writes are already RLS-safe (member-only,
  room-ownership implied via join policy). An RPC adds footprint validation
  server-side; plan starts with client validation + RLS, RPC only if review
  finds a gap. Flagged for approval.

---

## 3. Milestones (each independently shippable + testable)

### M0 — Engine foundations (tech debt)
*Goal: safe ground for everything after.*

- Enforce furniture `blocking` in MovementSystem (AABB vs footprint, y-sorted
  draw order unchanged).
- Add `configVersion` to RoomConfig zod schema + `rooms` table column; loader
  tolerates v0 rows.
- Position broadcast: exponential backoff + jitter on Realtime channel errors;
  cap at existing throttle.
- **Tests:** vitest for collision + config parsing; unit test for backoff logic.

### M1 — Interaction action framework + first actions
*Goal: zones do real things.*

- `InteractionSystem` dispatches `action` strings to handlers
  (`sit`, `read`, `toggle-lamp`, `pick-flower`) via a registry — data-driven,
  new actions are one file each.
- Handlers produce: animation/state change, toast/prompt text, and optional
  world effects (lamp toggles room lighting config).
- `pick-flower` writes `inventory_items` (`item_key: 'wildflower'`, qty+1).
- **Tests:** vitest handler registry; e2e guest-mode action smoke.

### M2 — Shared inventory UI
*Goal: both players see the same bag.*

- React panel (HUD button → slide-over): item grid, quantities, tooltips.
- Live updates via realtime subscription on `inventory_items` (added in 0005).
- Stack/unique constraints already enforced by `UNIQUE(inventory_id,item_key)`.
- **Tests:** vitest store logic; e2e two-browser: A picks flower → B sees it.

### M3 — Furniture placement mode
*Goal: decorate the shared home together.*

- Engine: placement mode toggle (HUD button or `B` key) → ghost sprite follows
  mouse, footprint outline (valid=soft green / invalid=red), click to place,
  `Del`/right-click to pick up own placements.
- Validation client-side: inside walkBounds, no overlap with `blocking`
  furniture, catalog `default_layer` respected.
- Persist via `furniture_placements` insert/delete; realtime
  `postgres_changes` → partner's client re-renders room furniture live.
- RoomScene: placements become engine-driven (merge `rooms.config.furniture`
  seed + DB placements, DB wins on `placement_id` match).
- **Tests:** vitest placement validation; e2e two-browser placement sync.

### M4 — Gifts
*Goal: send little surprises.*

- `/gifts` or HUD panel: compose (optional item_key + message ≤280), send →
  `gifts` row `status:'sent'`; recipient sees toast/badge → open →
  `status:'opened'` + `opened_at` + confetti moment (canvas/CSS).
- Realtime already published; add client subscription + optimistic UI.
- **Tests:** vitest status transitions; e2e two-browser send→open flow.

### M5 — Letters & mailbox
*Goal: async love notes.*

- Mailbox UI (HUD or `/letters`): inbox (to me or broadcast), compose
  (title ≤80, body ≤5000), `delivered_at` set on send (or scheduled — decide:
  immediate delivery first, scheduling later), `read_at` receipt shown to sender.
- Realtime subscription for new letters; unread badge.
- **Tests:** vitest compose validation; e2e two-browser letter delivery + receipt.

### M6 — Disconnect/reconnect hardening + dedicated test
*Goal: prove resilience.*

- Audit heartbeat expiry (presence.ts), `last_seen_at` staleness, position
  upsert guards; fix gaps found.
- **New e2e spec** `tests/e2e/reconnect.spec.ts` (gated `LUVIA_E2E=1`, two
  contexts):
  1. A & B in world, remote actors visible.
  2. B's context closes (simulated disconnect) → A sees "apart"/offline.
  3. B reloads → session resumes, character reappears at last position,
     A sees "together" again; no stale-position overwrite (assert position
     continuity, not teleport).
  4. Repeat with B's network offline via `context.setOffline(true)` if
     supported, else reload-based.
- **API-level additions** to `verify-multiplayer.mjs`: presence heartbeat
  (`touch_last_seen`), position write after "reconnect", stale-write rejection.
- **Tests:** the spec above + verify-script additions.

---

## 4. UI changes summary

- HUD: inventory button, placement-mode toggle, gifts/letters badges.
- New panels: inventory grid, mailbox, gift composer — all React + Tailwind,
  brand tokens, Cyrillic-safe fonts already in place.
- Engine: placement ghost, footprint preview, interaction action feedback
  (sit pose, lamp glow change).
- No new pages strictly required; `/gifts` & `/letters` as panels keep `/play`
  central. (Decision point: separate routes vs panels — recommend panels.)

## 5. Multiplayer considerations

- **Placement sync:** postgres_changes on `furniture_placements` (cheap, low
  frequency) — no broadcast needed.
- **Inventory/gifts/letters:** postgres_changes already published (0003) +
  0005 adds `inventory_items`.
- **Conflicts:** last-write-wins on placements (each row independent); gift/letter
  status transitions are single-writer (recipient opens) — safe.
- **Simultaneous interactions:** action handlers are client-local + one DB
  write each; `inventory_items` upsert uses `ON CONFLICT` quantity increment —
  verify RPC or use read-modify-write with retry; flag if RPC needed.
- **Rate limiting:** M0 backoff covers broadcast errors; postgres_changes is
  server-managed.

## 6. Risks / open questions

1. Inventory quantity increments need atomicity → may require a small RPC
   `add_inventory_item(item_key, qty)` in 0005 (security definer, member-only).
   **Recommend including it** — cheap and avoids race conditions.
2. `delivered_at` scheduling for letters — immediate delivery in Phase 02;
   "deliver at a chosen time" deferred (needs scheduled job or client trigger).
3. Placement mode on mobile/touch — desktop-first; touch deferred to Phase 05.
4. Config versioning: column vs jsonb field — decide in M0 (leaning column).

## 7. Verification plan (Phase 02 gate)

- `tsc`/`eslint`/`vitest` clean; unit tests for collision, actions, inventory,
  placement validation, backoff.
- `verify-multiplayer.mjs` extended: inventory write isolation, placement
  cross-member write, gift/letter RLS.
- Playwright: smoke suite + `multiplayer.spec.ts` + **new `reconnect.spec.ts`**
  + per-milestone two-browser specs where noted.
- Screenshots: placement mode, inventory panel, gift open, letter receipt,
  reconnect presence flip.

## 8. Proposed milestone order & commits

M0 → M1 → M2 → M3 → M4 → M5 → M6, one commit per milestone (migration 0005
lands with whichever milestone first needs it — likely M1 for inventory writes,
M3 for placements publication). Each milestone ends green on unit tests;
multiplayer e2e gates at M2, M3, M4, M5, M6.
