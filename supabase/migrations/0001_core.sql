-- LUVIA · migration 0001 — schema, helpers, core couple/world tables
--
-- All LUVIA data lives in the dedicated `luvia` Postgres schema so this
-- project can share a Supabase project without colliding with other apps.
-- NOTE: `luvia` must be added to the project's exposed PostgREST schemas
-- (Dashboard → Settings → API → Exposed schemas, or `db-schema` config).
-- See docs/DATABASE_DESIGN.md.

create schema if not exists luvia;

-- ---------------------------------------------------------------------------
-- profiles — one row per auth user. id == auth.users.id for simplicity.
-- ---------------------------------------------------------------------------

create table luvia.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 24),
  avatar_key  text,                       -- asset-pipeline key, never a raw URL
  locale      text not null default 'en',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index profiles_display_name_idx on luvia.profiles (lower(display_name));

-- Auto-create a profile when an auth user signs up.
create or replace function luvia.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = luvia, public
as $$
begin
  insert into luvia.profiles (id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function luvia.handle_new_user();

-- ---------------------------------------------------------------------------
-- couples + couple_members — the fundamental two-player link.
-- A profile may belong to at most one couple at a time.
-- ---------------------------------------------------------------------------

create table luvia.couples (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default 'Our little world',
  status      text not null default 'active' check (status in ('active', 'dissolved')),
  created_by  uuid not null references luvia.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  dissolved_at timestamptz
);

create table luvia.couple_members (
  couple_id   uuid not null references luvia.couples (id) on delete cascade,
  profile_id  uuid not null references luvia.profiles (id) on delete cascade,
  role        text not null default 'partner' check (role in ('initiator', 'partner')),
  joined_at   timestamptz not null default now(),
  primary key (couple_id, profile_id)
);

-- One couple membership per profile (active couples only enforced in app
-- logic; a dissolved couple frees the profile for a new one).
create unique index couple_members_profile_active_idx
  on luvia.couple_members (profile_id);

-- ---------------------------------------------------------------------------
-- characters + character_appearance — customizable avatars per member.
-- ---------------------------------------------------------------------------

create table luvia.characters (
  id          uuid primary key default gen_random_uuid(),
  couple_id   uuid not null references luvia.couples (id) on delete cascade,
  profile_id  uuid not null references luvia.profiles (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 20),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (couple_id, profile_id)
);

create table luvia.character_appearance (
  character_id  uuid primary key references luvia.characters (id) on delete cascade,
  skin_tone     text not null,
  hair_style    text not null,
  hair_color    text not null,
  outfit_color  text not null,
  extra         jsonb not null default '{}'::jsonb,
  updated_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- worlds + rooms — the shared home. One world per couple for now.
-- rooms.config stores the data-driven RoomConfig consumed by the engine.
-- ---------------------------------------------------------------------------

create table luvia.worlds (
  id          uuid primary key default gen_random_uuid(),
  couple_id   uuid not null unique references luvia.couples (id) on delete cascade,
  name        text not null default 'Our cottage',
  environment text not null default 'meadow' check (environment in ('meadow', 'cottage', 'beach', 'snow')),
  created_at  timestamptz not null default now()
);

create table luvia.rooms (
  id          uuid primary key default gen_random_uuid(),
  world_id    uuid not null references luvia.worlds (id) on delete cascade,
  room_key    text not null,
  name        text not null,
  config      jsonb not null default '{}'::jsonb,  -- RoomConfig schema (zod-validated client-side)
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  unique (world_id, room_key)
);

create index rooms_world_idx on luvia.rooms (world_id);

-- Generic interactable/decor objects placed in a room.
create table luvia.room_objects (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references luvia.rooms (id) on delete cascade,
  object_type text not null check (object_type in ('decor', 'interactable', 'effect')),
  config      jsonb not null default '{}'::jsonb,
  x           numeric not null default 0,
  y           numeric not null default 0,
  created_by  uuid references luvia.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);

create index room_objects_room_idx on luvia.room_objects (room_id);

-- ---------------------------------------------------------------------------
-- Helper functions (SECURITY DEFINER so policies can check membership
-- without exposing the tables recursively). Defined LAST: SQL-language
-- function bodies are validated at creation time, so luvia.couple_members
-- must already exist.
-- ---------------------------------------------------------------------------

-- Ids of every couple the current user belongs to.
create or replace function luvia.my_couple_ids()
returns setof uuid
language sql
stable
security definer
set search_path = luvia, public
as $$
  select couple_id from luvia.couple_members where profile_id = auth.uid();
$$;

-- True when the given couple is one of mine.
create or replace function luvia.is_my_couple(target uuid)
returns boolean
language sql
stable
security definer
set search_path = luvia, public
as $$
  select exists (
    select 1 from luvia.couple_members
    where couple_id = target and profile_id = auth.uid()
  );
$$;

-- The couple id shared by exactly two members, if the caller is in one.
create or replace function luvia.my_primary_couple()
returns uuid
language sql
stable
security definer
set search_path = luvia, public
as $$
  select couple_id from luvia.couple_members
  where profile_id = auth.uid()
  limit 1;
$$;
