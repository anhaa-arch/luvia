-- LUVIA · migration 0002 — furniture, inventory, social, sessions, scores

-- ---------------------------------------------------------------------------
-- furniture_catalog — shared vocabulary of placeable furniture.
-- Seeded to mirror lib/game/furniture/catalog.ts (keep in sync).
-- ---------------------------------------------------------------------------

create table luvia.furniture_catalog (
  key           text primary key,
  name          text not null,
  footprint     jsonb not null,          -- {width, height} logical px
  anchor        text not null default 'base-center'
                check (anchor in ('base-center', 'center', 'base-left')),
  default_layer text not null default 'floor'
                check (default_layer in ('wall', 'floor', 'tall')),
  blocking      boolean not null default true,
  texture_key   text not null,
  created_at    timestamptz not null default now()
);

insert into luvia.furniture_catalog (key, name, footprint, anchor, default_layer, blocking, texture_key) values
  ('rug.round',            'Round braided rug',   '{"width":220,"height":120}', 'center',      'floor', false, 'furn-rug-round'),
  ('furniture.sofa',       'Cloud sofa',          '{"width":200,"height":90}',  'base-center', 'floor', true,  'furn-sofa'),
  ('furniture.armchair',   'Reading armchair',    '{"width":90,"height":100}',  'base-center', 'floor', true,  'furn-armchair'),
  ('furniture.coffee-table','Low coffee table',   '{"width":110,"height":60}',  'base-center', 'floor', true,  'furn-coffee-table'),
  ('furniture.bookshelf',  'Story bookshelf',     '{"width":110,"height":160}', 'base-center', 'tall',  true,  'furn-bookshelf'),
  ('furniture.floor-lamp', 'Glow floor lamp',     '{"width":50,"height":140}',  'base-center', 'tall',  false, 'furn-floor-lamp'),
  ('furniture.potted-plant','Potted friend',      '{"width":60,"height":90}',   'base-center', 'floor', true,  'furn-plant'),
  ('furniture.bed',        'Dream bed',           '{"width":150,"height":110}', 'base-center', 'floor', true,  'furn-bed'),
  ('decor.window',         'Round window',        '{"width":120,"height":120}', 'center',      'wall',  false, 'decor-window'),
  ('decor.painting',       'Couple portrait',     '{"width":90,"height":70}',   'center',      'wall',  false, 'decor-painting'),
  ('decor.star-lamp',      'Star lamp',           '{"width":40,"height":40}',   'center',      'wall',  false, 'decor-star-lamp');

-- ---------------------------------------------------------------------------
-- furniture_placements — furniture instances inside rooms.
-- ---------------------------------------------------------------------------

create table luvia.furniture_placements (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references luvia.rooms (id) on delete cascade,
  catalog_key text not null references luvia.furniture_catalog (key) on delete restrict,
  x           numeric not null,
  y           numeric not null,
  rotation    numeric not null default 0,
  flip_x      boolean not null default false,
  layer       text not null default 'floor'
              check (layer in ('wall', 'floor', 'tall')),
  placed_by   uuid references luvia.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);

create index furniture_placements_room_idx on luvia.furniture_placements (room_id);

-- ---------------------------------------------------------------------------
-- character_positions — last-known position per character per room.
-- Live positions flow over Realtime broadcast; this table is the
-- authoritative "where was I" for reconnects and room previews.
-- ---------------------------------------------------------------------------

create table luvia.character_positions (
  room_id     uuid not null references luvia.rooms (id) on delete cascade,
  profile_id  uuid not null references luvia.profiles (id) on delete cascade,
  x           numeric not null,
  y           numeric not null,
  facing      smallint not null default 1 check (facing in (-1, 1)),
  moving      boolean not null default false,
  updated_at  timestamptz not null default now(),
  primary key (room_id, profile_id)
);

-- ---------------------------------------------------------------------------
-- inventories + inventory_items — the SHARED couple inventory.
-- ---------------------------------------------------------------------------

create table luvia.inventories (
  id          uuid primary key default gen_random_uuid(),
  couple_id   uuid not null unique references luvia.couples (id) on delete cascade,
  created_at  timestamptz not null default now()
);

create table luvia.inventory_items (
  id           uuid primary key default gen_random_uuid(),
  inventory_id uuid not null references luvia.inventories (id) on delete cascade,
  item_key     text not null,
  quantity     int not null default 1 check (quantity > 0),
  metadata     jsonb not null default '{}'::jsonb,
  created_by   uuid references luvia.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (inventory_id, item_key)
);

create index inventory_items_inv_idx on luvia.inventory_items (inventory_id);

-- ---------------------------------------------------------------------------
-- gifts + letters — the love letters between the two players.
-- ---------------------------------------------------------------------------

create table luvia.gifts (
  id             uuid primary key default gen_random_uuid(),
  couple_id      uuid not null references luvia.couples (id) on delete cascade,
  from_profile_id uuid not null references luvia.profiles (id) on delete cascade,
  to_profile_id  uuid not null references luvia.profiles (id) on delete cascade,
  item_key       text,
  message        text check (char_length(message) <= 280),
  status         text not null default 'sent'
                 check (status in ('sent', 'delivered', 'opened')),
  created_at     timestamptz not null default now(),
  opened_at      timestamptz
);

create index gifts_couple_idx on luvia.gifts (couple_id, created_at desc);

create table luvia.letters (
  id              uuid primary key default gen_random_uuid(),
  couple_id       uuid not null references luvia.couples (id) on delete cascade,
  from_profile_id uuid not null references luvia.profiles (id) on delete cascade,
  -- null recipient = a letter for both of you (e.g. anniversary notes)
  to_profile_id   uuid references luvia.profiles (id) on delete cascade,
  title           text not null check (char_length(title) between 1 and 80),
  body            text not null check (char_length(body) between 1 and 5000),
  delivered_at    timestamptz,
  read_at         timestamptz,
  created_at      timestamptz not null default now()
);

create index letters_couple_idx on luvia.letters (couple_id, created_at desc);

-- ---------------------------------------------------------------------------
-- shared_activities + memories — things you do and keep together.
-- ---------------------------------------------------------------------------

create table luvia.shared_activities (
  id            uuid primary key default gen_random_uuid(),
  couple_id     uuid not null references luvia.couples (id) on delete cascade,
  activity_key  text not null,           -- e.g. 'cook', 'garden', 'stargaze'
  room_id       uuid references luvia.rooms (id) on delete set null,
  started_by    uuid not null references luvia.profiles (id) on delete cascade,
  participants  uuid[] not null default '{}',
  status        text not null default 'active' check (status in ('active', 'completed', 'cancelled')),
  started_at    timestamptz not null default now(),
  ended_at      timestamptz
);

create index shared_activities_couple_idx on luvia.shared_activities (couple_id, started_at desc);

create table luvia.memories (
  id           uuid primary key default gen_random_uuid(),
  couple_id    uuid not null references luvia.couples (id) on delete cascade,
  room_id      uuid references luvia.rooms (id) on delete set null,
  title        text not null check (char_length(title) between 1 and 80),
  description  text check (char_length(description) <= 1000),
  media_key    text,                     -- storage object key, never a raw URL
  created_by   uuid not null references luvia.profiles (id) on delete cascade,
  created_at   timestamptz not null default now()
);

create index memories_couple_idx on luvia.memories (couple_id, created_at desc);

-- ---------------------------------------------------------------------------
-- game_sessions + game_scores — telemetry and mini-game results.
-- ---------------------------------------------------------------------------

create table luvia.game_sessions (
  id           uuid primary key default gen_random_uuid(),
  profile_id   uuid not null references luvia.profiles (id) on delete cascade,
  couple_id    uuid references luvia.couples (id) on delete set null,
  started_at   timestamptz not null default now(),
  ended_at     timestamptz,
  client_info  jsonb not null default '{}'::jsonb
);

create index game_sessions_profile_idx on luvia.game_sessions (profile_id, started_at desc);

create table luvia.game_scores (
  id          uuid primary key default gen_random_uuid(),
  couple_id   uuid references luvia.couples (id) on delete cascade,
  profile_id  uuid not null references luvia.profiles (id) on delete cascade,
  game_key    text not null,
  score       int not null,
  metadata    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index game_scores_lookup_idx on luvia.game_scores (couple_id, game_key, score desc);
