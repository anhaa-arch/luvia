-- LUVIA · migration 0006 — invite code CSPRNG, idempotent profile bootstrap,
-- and decline_invite auth check.
--
-- Security improvements over 0004_couples.sql:
--  * create_invite() now derives invite codes from OS CSPRNG bytes via
--    sha256(gen_random_uuid() || gen_random_uuid()) with rejection sampling
--    instead of Postgres random() (non-cryptographic PRNG).
--  * ensure_profile() guarantees an idempotent profile row for auth.uid()
--    before couple creation or invite acceptance.
--  * decline_invite() now requires an authenticated caller.
--
-- Fully rerunnable (create or replace function). Does not reset data or
-- weaken any existing RLS policies.

-- ---------------------------------------------------------------------------
-- luvia.handle_new_user() — clamp display_name to 1..24 chars so long email
-- local-parts or blank metadata never fail signup with a CHECK violation.
-- ---------------------------------------------------------------------------

create or replace function luvia.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = luvia, public
as $$
declare
  v_name text;
begin
  v_name := left(
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(trim(split_part(coalesce(new.email, ''), '@', 1)), ''),
      'Player'
    ),
    24
  );

  insert into luvia.profiles (id, display_name)
  values (new.id, coalesce(nullif(v_name, ''), 'Player'))
  on conflict (id) do nothing;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- luvia.ensure_profile() — idempotent profile bootstrap for auth.uid().
-- ---------------------------------------------------------------------------

create or replace function luvia.ensure_profile()
returns uuid
language plpgsql
security definer
set search_path = luvia, auth, public
as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  if exists (select 1 from luvia.profiles where id = v_uid) then
    return v_uid;
  end if;

  select left(
    coalesce(
      nullif(trim(u.raw_user_meta_data ->> 'display_name'), ''),
      nullif(trim(split_part(coalesce(u.email, ''), '@', 1)), ''),
      'Player'
    ),
    24
  )
  into v_name
  from auth.users u
  where u.id = v_uid;

  insert into luvia.profiles (id, display_name)
  values (v_uid, coalesce(nullif(v_name, ''), 'Player'))
  on conflict (id) do nothing;

  return v_uid;
end;
$$;

-- ---------------------------------------------------------------------------
-- luvia.create_couple() — ensure profile exists before couple insert.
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

  perform luvia.ensure_profile();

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
-- luvia.create_invite() — CSPRNG 8-char invite code, hashed with SHA-256.
-- ---------------------------------------------------------------------------

create or replace function luvia.create_invite()
returns text
language plpgsql
security definer
set search_path = luvia, public
as $$
declare
  v_couple uuid;
  v_code text := '';
  v_alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_alpha_len int := length(v_alphabet);
  v_limit int := 256 - (256 % v_alpha_len);
  v_bytes bytea;
  v_idx int;
  v_b int;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  v_couple := luvia.my_primary_couple();
  if v_couple is null then
    raise exception 'no_couple';
  end if;

  if not exists (
    select 1 from luvia.couple_members
    where couple_id = v_couple and profile_id = auth.uid() and role = 'initiator'
  ) then
    raise exception 'not_initiator';
  end if;

  if (select count(*) from luvia.couple_members where couple_id = v_couple) >= 2 then
    raise exception 'couple_full';
  end if;

  update luvia.couple_invites
  set status = 'expired'
  where couple_id = v_couple and status = 'pending';

  -- Draw 32 uniform CSPRNG bytes from SHA-256 of two v4 UUIDs and map with
  -- rejection sampling to eliminate modulo bias.
  while length(v_code) < 8 loop
    v_bytes := sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8'));
    for v_idx in 0..31 loop
      exit when length(v_code) >= 8;
      v_b := get_byte(v_bytes, v_idx);
      if v_b < v_limit then
        v_code := v_code || substr(v_alphabet, 1 + (v_b % v_alpha_len), 1);
      end if;
    end loop;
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
-- luvia.accept_invite() — ensure profile exists before atomic acceptance.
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

  perform luvia.ensure_profile();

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

  if v_members + 1 = 2 then
    perform luvia.ensure_world_bootstrapped(v_invite.couple_id);
  end if;

  return v_invite.couple_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- luvia.decline_invite() — require authenticated caller.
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
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  update luvia.couple_invites
  set status = 'declined'
  where code_hash = v_hash and status = 'pending' and expires_at > now();
end;
$$;
