# LUVIA — Database Design

Postgres via Supabase. **All tables live in the dedicated `luvia` schema** so LUVIA can share a Supabase project without colliding with other products.

## Setup requirements

1. Apply migrations in order: `supabase/migrations/0001_core.sql` → `0002_social.sql` → `0003_rls_realtime.sql` → `0004_couples.sql`
   (Supabase CLI `supabase db push`, or paste into the SQL editor).
2. **Exposed schemas:** add `luvia` to the project's PostgREST exposed schemas
   (Dashboard → Project Settings → API → "Exposed schemas"), then reload
   the schema cache. Until then, `.schema("luvia")` client calls 404.
3. Auth: email/password enabled (Dashboard → Authentication).

## Entity map

```
auth.users
  └─ profiles (id = auth.users.id)
       └─ couple_members ──┐
couples ◄──────────────────┘        (profile ↔ at most one couple)
  ├─ characters ── character_appearance
  ├─ worlds (1:1) ── rooms ──┬─ room_objects
  │                          ├─ furniture_placements → furniture_catalog
  │                          └─ character_positions
  ├─ inventories (1:1, auto-created) ── inventory_items
  ├─ gifts        (from → to, status: sent/delivered/opened)
  ├─ letters      (from → to|null=broadcast, delivered_at/read_at)
  ├─ shared_activities (activity_key, room, participants[], status)
  ├─ memories     (title, description, media_key → Storage)
  └─ game_scores  (game_key, score, metadata)
game_sessions (profile-scoped telemetry)
```

## Key constraints

- `couple_members` PK `(couple_id, profile_id)`; **unique index on `profile_id`** → one couple per player.
- `worlds.couple_id UNIQUE` → one world per couple (Phase 00).
- `rooms UNIQUE (world_id, room_key)` → stable room keys for exits/URLs.
- `furniture_placements.catalog_key → furniture_catalog.key` (RESTRICT: can't delete catalog entries in use).
- `character_positions` PK `(room_id, profile_id)` → upsert-friendly last-known position.
- `inventory_items UNIQUE (inventory_id, item_key)` → stackable quantities.
- `letters/gifts/memories/shared_activities` all carry `couple_id` for RLS + realtime filtering.

## RLS model

- Helpers `luvia.is_my_couple(uuid)`, `luvia.my_couple_ids()`, `luvia.my_primary_couple()` are `SECURITY DEFINER` — policies check membership without recursion.
- **Rule: couple data is visible only to that couple's two members.** Every couple-scoped table's policy is `luvia.is_my_couple(couple_id)` (or the rooms→worlds join equivalent).
- Writes are tighter: `from_profile_id`/`created_by`/`started_by` must equal `auth.uid()` on gifts, letters, memories, activities; positions are own-row only.
- `furniture_catalog` is read-only for `authenticated`+`anon`.
- `profiles`: readable by self + partner; updatable only by self.
- `game_sessions`: strictly own-row.

## Realtime

`supabase_realtime` publication includes: `character_positions`, `letters`, `gifts`, `shared_activities`, `memories`.

Note: position *movement* uses Supabase **broadcast channels** (`luvia:room:{key}`) for 10 Hz updates — cheaper than postgres_changes row churn. The table is the reconnect fallback.

## Future dependencies (documented, not built)

- ~~`couple_invites` table~~ — **built in Phase 01** (`0004_couples.sql`): unique codes, expiry, single-use, plus `character_drafts` and transactional bootstrap RPCs (`create_couple`, `create_invite`, `preview_invite`, `accept_invite`).
- `memories.media_key` → Supabase Storage bucket `luvia-media` (private, couple-scoped RLS on storage.objects — separate migration).
- `letters.delivered_at` — mailbox delivery may become a scheduled job.
- Mini-game definitions → `game_definitions` catalog table (Phase 03).
- Seasons/environment unlocks → `worlds.environment` + entitlement table.

## Data types rationale

- `numeric` for x/y (exact placement coords, avoid float drift in saves).
- `jsonb` for `rooms.config`, `character_appearance.extra`, `metadata` — validated client-side by zod schemas mirrored from TS.
- `uuid` PKs everywhere; `timestamptz` for all times (UTC).
- Text CHECK constraints enforce the option vocabularies (mirror `lib/schemas/character.ts`).
