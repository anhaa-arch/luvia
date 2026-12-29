-- LUVIA · migration 0004 — couple invitations, character drafts,
-- transactional world bootstrap, presence timestamps.
--
-- Security model notes:
--  * Invite codes are stored as SHA-256 hashes using the core sha256()
--    function (no extension needed). The plaintext code is returned
--    exactly once by luvia.create_invite().
--  * couple_members / couples direct INSERT is locked down (check false);
--    membership changes happen ONLY through the security-definer RPCs
--    below, which run as the table owner and bypass RLS.
--  * World bootstrap is a single plpgsql function → atomic + idempotent.

-- ---------------------------------------------------------------------------
-- profiles additions
-- ---------------------------------------------------------------------------

alter table luvia.profiles
  add column if not exists character_draft jsonb,
  add column if not exists last_seen_at timestamptz;

-- ---------------------------------------------------------------------------
-- couple_invites — bearer-code invitations into a couple.
-- RLS: members can SELECT their couple's invites (to see status/code).
-- INSERT/UPDATE/DELETE intentionally have NO policies → only the
-- security-definer RPCs can write.
-- ---------------------------------------------------------------------------

create table if not exists luvia.couple_invites (
  id           uuid primary key default gen_random_uuid(),
  couple_id    uuid not null references luvia.couples (id) on delete cascade,
  code_hash    text not null unique,
  status       text not null default 'pending'
               check (status in ('pending', 'accepted', 'declined', 'expired')),
  created_by   uuid not null references luvia.profiles (id) on delete cascade,
  accepted_by  uuid references luvia.profiles (id) on delete set null,
  expires_at   timestamptz not null,
  accepted_at  timestamptz,
  created_at   timestamptz not null default now()
);

create index if not exists couple_invites_couple_idx on luvia.couple_invites (couple_id, status);

alter table luvia.couple_invites enable row level security;

drop policy if exists couple_invites_select_member on luvia.couple_invites;
create policy couple_invites_select_member on luvia.couple_invites
  for select to authenticated
  using (luvia.is_my_couple(couple_id));

grant select on luvia.couple_invites to authenticated;
grant select, insert, update, delete on luvia.couple_invites to service_role;

-- ---------------------------------------------------------------------------
-- Lock down direct membership/couple creation — RPCs only.
-- ---------------------------------------------------------------------------

drop policy if exists couple_members_insert_self on luvia.couple_members;
drop policy if exists couple_members_insert_denied on luvia.couple_members;
create policy couple_members_insert_denied on luvia.couple_members
  for insert to authenticated
  with check (false);

drop policy if exists couples_insert_auth on luvia.couples;
drop policy if exists couples_insert_denied on luvia.couples;
create policy couples_insert_denied on luvia.couples
  for insert to authenticated
  with check (false);

-- ---------------------------------------------------------------------------
-- luvia.create_couple() — caller creates their couple + initiator membership.
-- Fails if the caller already belongs to a couple.
-- ---------------------------------------------------------------------------

create or replace function luvia.create_couple(p_name text default 'Our little world')
returns uuid
language plpgsql
security definer
set search_path = luvia, public
as $$
declare
  v_couple uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  if exists (select 1 from luvia.couple_members where profile_id = auth.uid()) then
    raise exception 'already_in_couple';
  end if;

  insert into luvia.couples (name, created_by)
  values (coalesce(nullif(trim(p_name), ''), 'Our little world'), auth.uid())
  returning id into v_couple;

  insert into luvia.couple_members (couple_id, profile_id, role)
  values (v_couple, auth.uid(), 'initiator');

  return v_couple;
end;
$$;

-- ---------------------------------------------------------------------------
-- luvia.create_invite() — generate a fresh code for MY couple.
-- Expires any still-pending invites first. Returns the plaintext code
-- (the only time it is ever visible).
-- ---------------------------------------------------------------------------

create or replace function luvia.create_invite()
returns text
language plpgsql
security definer
set search_path = luvia, public
as $$
declare
  v_couple uuid;
  v_code text;
  v_alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_i int;
begin
  v_couple := luvia.my_primary_couple();
  if v_couple is null then
    raise exception 'no_couple';
  end if;

  -- Only the initiator may (re)generate invites.
  if not exists (
    select 1 from luvia.couple_members
    where couple_id = v_couple and profile_id = auth.uid() and role = 'initiator'
  ) then
    raise exception 'not_initiator';
  end if;

  -- Couple must still have a free seat.
  if (select count(*) from luvia.couple_members where couple_id = v_couple) >= 2 then
    raise exception 'couple_full';
  end if;

  -- Expire outstanding pending invites.
  update luvia.couple_invites
  set status = 'expired'
  where couple_id = v_couple and status = 'pending';

  -- 8-char unambiguous code (~40 bits entropy).
  v_code := '';
  for v_i in 1..8 loop
    v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
  end loop;

  insert into luvia.couple_invites (couple_id, code_hash, expires_at, created_by)
  values (
    v_couple,
    encode(sha256(convert_to(upper(v_code), 'UTF8')), 'hex'),
    now() + interval '72 hours',
    auth.uid()
  );

  return v_code;
end;
$$;

-- ---------------------------------------------------------------------------
-- luvia.invite_preview(p_code) — safe public-ish preview for the join screen.
-- Returns couple name, inviter name, expiry. Null when invalid/expired.
-- ---------------------------------------------------------------------------

create or replace function luvia.invite_preview(p_code text)
returns table (
  couple_name text,
  inviter_name text,
  member_count int,
  expires_at timestamptz
)
language plpgsql
security definer
set search_path = luvia, public
as $$
declare
  v_hash text := encode(sha256(convert_to(upper(trim(p_code)), 'UTF8')), 'hex');
  v_invite luvia.couple_invites%rowtype;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  select * into v_invite from luvia.couple_invites where code_hash = v_hash;
  if not found
     or v_invite.status <> 'pending'
     or v_invite.expires_at <= now() then
    return;
  end if;

  return query
  select
    c.name,
    p.display_name,
    (select count(*)::int from luvia.couple_members cm where cm.couple_id = v_invite.couple_id),
    v_invite.expires_at
  from luvia.couple_invites i
  join luvia.couples c on c.id = i.couple_id
  join luvia.profiles p on p.id = i.created_by
  where i.id = v_invite.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- luvia.accept_invite(p_code) — join the couple. Atomic: membership +
-- invite status + (when the couple reaches 2 members) world bootstrap.
-- ---------------------------------------------------------------------------

create or replace function luvia.accept_invite(p_code text)
returns uuid
language plpgsql
security definer
set search_path = luvia, public
as $$
declare
  v_hash text := encode(sha256(convert_to(upper(trim(p_code)), 'UTF8')), 'hex');
  v_invite luvia.couple_invites%rowtype;
  v_members int;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  select * into v_invite from luvia.couple_invites
  where code_hash = v_hash
  for update;

  if not found then
    raise exception 'invalid_code';
  end if;
  if v_invite.status <> 'pending' then
    raise exception 'invite_%', v_invite.status;
  end if;
  if v_invite.expires_at <= now() then
    update luvia.couple_invites set status = 'expired' where id = v_invite.id;
    raise exception 'invite_expired';
  end if;
  if exists (
    select 1 from luvia.couple_members
    where couple_id = v_invite.couple_id and profile_id = auth.uid()
  ) then
    raise exception 'already_member';
  end if;
  if exists (select 1 from luvia.couple_members where profile_id = auth.uid()) then
    raise exception 'already_in_couple';
  end if;

  select count(*) into v_members
  from luvia.couple_members where couple_id = v_invite.couple_id;
  if v_members >= 2 then
    raise exception 'couple_full';
  end if;

  insert into luvia.couple_members (couple_id, profile_id, role)
  values (v_invite.couple_id, auth.uid(), 'partner');

  update luvia.couple_invites
  set status = 'accepted', accepted_by = auth.uid(), accepted_at = now()
  where id = v_invite.id;

  -- Couple complete → bootstrap the shared world (idempotent).
  if v_members + 1 = 2 then
    perform luvia.ensure_world_bootstrapped(v_invite.couple_id);
  end if;

  return v_invite.couple_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- luvia.decline_invite(p_code) — mark an invite declined.
-- ---------------------------------------------------------------------------

create or replace function luvia.decline_invite(p_code text)
returns void
language plpgsql
security definer
set search_path = luvia, public
as $$
declare
  v_hash text := encode(sha256(convert_to(upper(trim(p_code)), 'UTF8')), 'hex');
begin
  update luvia.couple_invites
  set status = 'declined'
  where code_hash = v_hash and status = 'pending' and expires_at > now();
end;
$$;

-- ---------------------------------------------------------------------------
-- luvia.ensure_world_bootstrapped(p_couple_id) — idempotent world creation.
-- Creates: world, rooms (from the canonical cottage layout),
-- furniture_placements, one character + appearance per member (from
-- profiles.character_draft), and spawn positions.
-- Layout JSON mirrors lib/game/rooms/registry.ts — keep in sync.
-- ---------------------------------------------------------------------------

create or replace function luvia.ensure_world_bootstrapped(p_couple_id uuid)
returns uuid
language plpgsql
security definer
set search_path = luvia, public
as $$
declare
  v_world uuid;
  v_living uuid;
  v_garden uuid;
  v_member record;
  v_draft jsonb;
  v_char uuid;
  v_name text;
begin
  if not luvia.is_my_couple(p_couple_id) then
    raise exception 'not_a_member';
  end if;

  -- Idempotent: return the existing world.
  select id into v_world from luvia.worlds where couple_id = p_couple_id;
  if v_world is not null then
    return v_world;
  end if;

  insert into luvia.worlds (couple_id, name, environment)
  values (p_couple_id, 'Our cottage', 'meadow')
  returning id into v_world;

  -- Rooms (config mirrors lib/game/rooms/registry.ts).
  insert into luvia.rooms (world_id, room_key, name, config, sort_order)
  values (
    v_world, 'cottage.living-room', 'Living Room',
    $json${
      "key":"cottage.living-room","name":"Living Room",
      "description":"The heart of your cottage — soft light and good company.",
      "size":{"width":1280,"height":720},"environment":"day",
      "spawn":{"x":640,"y":480},
      "walkBounds":{"left":60,"right":60,"top":150,"bottom":60},
      "exits":[{"id":"exit-garden","label":"Garden door","at":{"x":1180,"y":420},"radius":60,"targetRoomKey":"cottage.garden","targetSpawn":{"x":120,"y":500}}],
      "interactionZones":[
        {"id":"zone-sofa","label":"Curl up on the sofa","at":{"x":420,"y":430},"radius":70,"action":"sit"},
        {"id":"zone-bookshelf","label":"Browse storybooks","at":{"x":200,"y":330},"radius":60,"action":"read"},
        {"id":"zone-lamp","label":"Light the lamp","at":{"x":760,"y":350},"radius":55,"action":"toggle-lamp"}],
      "furniture":[
        {"catalogKey":"decor.window","x":640,"y":120},
        {"catalogKey":"decor.painting","x":980,"y":150},
        {"catalogKey":"rug.round","x":560,"y":540},
        {"catalogKey":"furniture.sofa","x":420,"y":470},
        {"catalogKey":"furniture.armchair","x":700,"y":520,"flipX":true},
        {"catalogKey":"furniture.coffee-table","x":540,"y":560},
        {"catalogKey":"furniture.bookshelf","x":140,"y":420},
        {"catalogKey":"furniture.floor-lamp","x":800,"y":420},
        {"catalogKey":"furniture.potted-plant","x":1120,"y":620}]
    }$json$::jsonb,
    0
  ) returning id into v_living;

  insert into luvia.rooms (world_id, room_key, name, config, sort_order)
  values (
    v_world, 'cottage.garden', 'Garden',
    $json${
      "key":"cottage.garden","name":"Garden",
      "description":"Petals on the breeze and room to dream.",
      "size":{"width":1280,"height":720},"environment":"day",
      "spawn":{"x":120,"y":500},
      "walkBounds":{"left":60,"right":60,"top":170,"bottom":70},
      "exits":[{"id":"exit-house","label":"Back inside","at":{"x":60,"y":460},"radius":60,"targetRoomKey":"cottage.living-room","targetSpawn":{"x":1120,"y":430}}],
      "interactionZones":[
        {"id":"zone-bench","label":"Sit under the blossom tree","at":{"x":640,"y":430},"radius":70,"action":"sit"},
        {"id":"zone-flowers","label":"Pick a wildflower","at":{"x":980,"y":600},"radius":60,"action":"pick-flower"}],
      "furniture":[
        {"catalogKey":"decor.star-lamp","x":640,"y":120},
        {"catalogKey":"furniture.potted-plant","x":160,"y":600},
        {"catalogKey":"furniture.potted-plant","x":1120,"y":600},
        {"catalogKey":"furniture.armchair","x":700,"y":500,"flipX":false}]
    }$json$::jsonb,
    1
  ) returning id into v_garden;

  -- Normalize furniture placements into their own table (editable later).
  insert into luvia.furniture_placements (room_id, catalog_key, x, y, flip_x, layer, placed_by)
  select r.id, f.value->>'catalogKey', (f.value->>'x')::numeric, (f.value->>'y')::numeric,
         coalesce((f.value->>'flipX')::boolean, false),
         coalesce(f.value->>'layer', fc.default_layer, 'floor'),
         null
  from luvia.rooms r,
       jsonb_array_elements(r.config->'furniture') f(value)
  left join luvia.furniture_catalog fc on fc.key = f.value->>'catalogKey'
  where r.world_id = v_world
    and f.value ? 'catalogKey';

  -- Characters: one per member, appearance from profiles.character_draft.
  for v_member in
    select cm.profile_id, p.display_name, p.character_draft
    from luvia.couple_members cm
    join luvia.profiles p on p.id = cm.profile_id
    where cm.couple_id = p_couple_id
  loop
    v_draft := v_member.character_draft;
    v_name := left(coalesce(v_draft->>'name', v_member.display_name), 20);

    insert into luvia.characters (couple_id, profile_id, name)
    values (p_couple_id, v_member.profile_id, v_name)
    on conflict (couple_id, profile_id) do nothing
    returning id into v_char;

    if v_char is null then
      select id into v_char from luvia.characters
      where couple_id = p_couple_id and profile_id = v_member.profile_id;
    else
      insert into luvia.character_appearance
        (character_id, skin_tone, hair_style, hair_color, outfit_color)
      values (
        v_char,
        coalesce(v_draft->>'skinTone', 'peach'),
        coalesce(v_draft->>'hairStyle', 'bob'),
        coalesce(v_draft->>'hairColor', 'espresso'),
        coalesce(v_draft->>'outfitColor', 'blush')
      )
      on conflict (character_id) do nothing;
    end if;

    -- Spawn position: living room spawn point.
    insert into luvia.character_positions (room_id, profile_id, x, y, facing)
    values (v_living, v_member.profile_id, 640, 480, 1)
    on conflict (room_id, profile_id)
    do update set x = excluded.x, y = excluded.y, updated_at = now();
  end loop;

  return v_world;
end;
$$;

-- ---------------------------------------------------------------------------
-- luvia.touch_last_seen() — presence heartbeat target for disconnects.
-- ---------------------------------------------------------------------------

create or replace function luvia.touch_last_seen()
returns void
language sql
security definer
set search_path = luvia, public
as $$
  update luvia.profiles set last_seen_at = now() where id = auth.uid();
$$;

-- Membership changes must stream so both clients see join/leave instantly.
do $$
declare
  v_table text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach v_table in array array['couple_members', 'characters'] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'luvia'
          and tablename = v_table
      ) then
        execute format('alter publication supabase_realtime add table luvia.%I', v_table);
      end if;
    end loop;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Tighten character_positions writes: the target room must belong to the
-- writer's couple (previously any known room_id was writable).
-- ---------------------------------------------------------------------------

drop policy if exists character_positions_write_own on luvia.character_positions;
drop policy if exists character_positions_update_own on luvia.character_positions;

create policy character_positions_write_own on luvia.character_positions
  for insert to authenticated
  with check (
    profile_id = auth.uid()
    and exists (
      select 1 from luvia.rooms r
      join luvia.worlds w on w.id = r.world_id
      where r.id = character_positions.room_id and luvia.is_my_couple(w.couple_id)
    )
  );

create policy character_positions_update_own on luvia.character_positions
  for update to authenticated
  using (profile_id = auth.uid())
  with check (
    profile_id = auth.uid()
    and exists (
      select 1 from luvia.rooms r
      join luvia.worlds w on w.id = r.world_id
      where r.id = character_positions.room_id and luvia.is_my_couple(w.couple_id)
    )
  );
