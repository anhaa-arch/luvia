-- LUVIA · migration 0003 — RLS policies, grants, realtime publication
--
-- Access model: every couple-scoped row is visible ONLY to the two
-- members of that couple. Helpers luvia.is_my_couple / my_couple_ids
-- are SECURITY DEFINER to avoid recursive policy evaluation.

-- Schema + table grants (Supabase roles)
grant usage on schema luvia to authenticated, anon, service_role;
grant select, insert, update, delete on all tables in schema luvia to authenticated;
grant select on luvia.furniture_catalog to anon;
grant all on all tables in schema luvia to service_role;
alter default privileges in schema luvia grant select, insert, update, delete on tables to authenticated;

-- Auto-create the shared inventory when a couple is created.
create or replace function luvia.handle_new_couple()
returns trigger
language plpgsql
security definer
set search_path = luvia, public
as $$
begin
  insert into luvia.inventories (couple_id) values (new.id);
  return new;
end;
$$;

drop trigger if exists on_couple_created on luvia.couples;
create trigger on_couple_created
  after insert on luvia.couples
  for each row execute function luvia.handle_new_couple();

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------

alter table luvia.profiles             enable row level security;
alter table luvia.couples              enable row level security;
alter table luvia.couple_members       enable row level security;
alter table luvia.characters           enable row level security;
alter table luvia.character_appearance enable row level security;
alter table luvia.worlds               enable row level security;
alter table luvia.rooms                enable row level security;
alter table luvia.room_objects         enable row level security;
alter table luvia.furniture_catalog    enable row level security;
alter table luvia.furniture_placements enable row level security;
alter table luvia.character_positions  enable row level security;
alter table luvia.inventories          enable row level security;
alter table luvia.inventory_items      enable row level security;
alter table luvia.gifts                enable row level security;
alter table luvia.letters              enable row level security;
alter table luvia.shared_activities    enable row level security;
alter table luvia.memories             enable row level security;
alter table luvia.game_sessions        enable row level security;
alter table luvia.game_scores          enable row level security;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------

create policy profiles_select_own_or_partner on luvia.profiles
  for select to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1 from luvia.couple_members cm
      where cm.profile_id = luvia.profiles.id
        and cm.couple_id in (select luvia.my_couple_ids())
    )
  );

create policy profiles_insert_self on luvia.profiles
  for insert to authenticated
  with check (id = auth.uid());

create policy profiles_update_self on luvia.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- ---------------------------------------------------------------------------
-- couples / couple_members
-- ---------------------------------------------------------------------------

create policy couples_select_member on luvia.couples
  for select to authenticated
  using (luvia.is_my_couple(id));

create policy couples_insert_auth on luvia.couples
  for insert to authenticated
  with check (auth.uid() is not null);

create policy couples_update_member on luvia.couples
  for update to authenticated
  using (luvia.is_my_couple(id))
  with check (luvia.is_my_couple(id));

create policy couples_delete_member on luvia.couples
  for delete to authenticated
  using (luvia.is_my_couple(id));

create policy couple_members_select on luvia.couple_members
  for select to authenticated
  using (luvia.is_my_couple(couple_id));

create policy couple_members_insert_self on luvia.couple_members
  for insert to authenticated
  with check (profile_id = auth.uid());

create policy couple_members_delete_self on luvia.couple_members
  for delete to authenticated
  using (profile_id = auth.uid());

-- ---------------------------------------------------------------------------
-- characters / character_appearance
-- ---------------------------------------------------------------------------

create policy characters_select on luvia.characters
  for select to authenticated
  using (luvia.is_my_couple(couple_id));

create policy characters_insert_own on luvia.characters
  for insert to authenticated
  with check (luvia.is_my_couple(couple_id) and profile_id = auth.uid());

create policy characters_update_own on luvia.characters
  for update to authenticated
  using (luvia.is_my_couple(couple_id) and profile_id = auth.uid())
  with check (luvia.is_my_couple(couple_id) and profile_id = auth.uid());

create policy characters_delete_own on luvia.characters
  for delete to authenticated
  using (luvia.is_my_couple(couple_id) and profile_id = auth.uid());

create policy character_appearance_all on luvia.character_appearance
  for all to authenticated
  using (
    exists (
      select 1 from luvia.characters c
      where c.id = character_id and luvia.is_my_couple(c.couple_id)
    )
  )
  with check (
    exists (
      select 1 from luvia.characters c
      where c.id = character_id and luvia.is_my_couple(c.couple_id)
    )
  );

-- ---------------------------------------------------------------------------
-- worlds / rooms / room_objects
-- ---------------------------------------------------------------------------

create policy worlds_all_member on luvia.worlds
  for all to authenticated
  using (luvia.is_my_couple(couple_id))
  with check (luvia.is_my_couple(couple_id));

create policy rooms_all_member on luvia.rooms
  for all to authenticated
  using (
    exists (
      select 1 from luvia.worlds w
      where w.id = rooms.world_id and luvia.is_my_couple(w.couple_id)
    )
  )
  with check (
    exists (
      select 1 from luvia.worlds w
      where w.id = rooms.world_id and luvia.is_my_couple(w.couple_id)
    )
  );

create policy room_objects_all_member on luvia.room_objects
  for all to authenticated
  using (
    exists (
      select 1 from luvia.rooms r
      join luvia.worlds w on w.id = r.world_id
      where r.id = room_objects.room_id and luvia.is_my_couple(w.couple_id)
    )
  )
  with check (
    exists (
      select 1 from luvia.rooms r
      join luvia.worlds w on w.id = r.world_id
      where r.id = room_objects.room_id and luvia.is_my_couple(w.couple_id)
    )
  );

-- ---------------------------------------------------------------------------
-- furniture catalog (read-only for players) + placements
-- ---------------------------------------------------------------------------

create policy furniture_catalog_read on luvia.furniture_catalog
  for select to authenticated, anon
  using (true);

create policy furniture_placements_all_member on luvia.furniture_placements
  for all to authenticated
  using (
    exists (
      select 1 from luvia.rooms r
      join luvia.worlds w on w.id = r.world_id
      where r.id = furniture_placements.room_id and luvia.is_my_couple(w.couple_id)
    )
  )
  with check (
    exists (
      select 1 from luvia.rooms r
      join luvia.worlds w on w.id = r.world_id
      where r.id = furniture_placements.room_id and luvia.is_my_couple(w.couple_id)
    )
  );

-- ---------------------------------------------------------------------------
-- character_positions — members read all positions in shared rooms,
-- each player writes only their own.
-- ---------------------------------------------------------------------------

create policy character_positions_select on luvia.character_positions
  for select to authenticated
  using (
    profile_id = auth.uid()
    or exists (
      select 1 from luvia.rooms r
      join luvia.worlds w on w.id = r.world_id
      where r.id = character_positions.room_id and luvia.is_my_couple(w.couple_id)
    )
  );

create policy character_positions_write_own on luvia.character_positions
  for insert to authenticated
  with check (profile_id = auth.uid());

create policy character_positions_update_own on luvia.character_positions
  for update to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

-- ---------------------------------------------------------------------------
-- inventories / inventory_items
-- ---------------------------------------------------------------------------

create policy inventories_all_member on luvia.inventories
  for all to authenticated
  using (luvia.is_my_couple(couple_id))
  with check (luvia.is_my_couple(couple_id));

create policy inventory_items_all_member on luvia.inventory_items
  for all to authenticated
  using (
    exists (
      select 1 from luvia.inventories i
      where i.id = inventory_items.inventory_id and luvia.is_my_couple(i.couple_id)
    )
  )
  with check (
    exists (
      select 1 from luvia.inventories i
      where i.id = inventory_items.inventory_id and luvia.is_my_couple(i.couple_id)
    )
  );

-- ---------------------------------------------------------------------------
-- gifts / letters / shared_activities / memories / game_scores
-- ---------------------------------------------------------------------------

create policy gifts_all_member on luvia.gifts
  for all to authenticated
  using (luvia.is_my_couple(couple_id))
  with check (
    luvia.is_my_couple(couple_id) and from_profile_id = auth.uid()
  );

create policy letters_all_member on luvia.letters
  for all to authenticated
  using (luvia.is_my_couple(couple_id))
  with check (
    luvia.is_my_couple(couple_id) and from_profile_id = auth.uid()
  );

create policy shared_activities_all_member on luvia.shared_activities
  for all to authenticated
  using (luvia.is_my_couple(couple_id))
  with check (
    luvia.is_my_couple(couple_id) and started_by = auth.uid()
  );

create policy memories_all_member on luvia.memories
  for all to authenticated
  using (luvia.is_my_couple(couple_id))
  with check (
    luvia.is_my_couple(couple_id) and created_by = auth.uid()
  );

create policy game_scores_all_member on luvia.game_scores
  for all to authenticated
  using (luvia.is_my_couple(couple_id))
  with check (luvia.is_my_couple(couple_id));

-- ---------------------------------------------------------------------------
-- game_sessions — private to the owning profile
-- ---------------------------------------------------------------------------

create policy game_sessions_own on luvia.game_sessions
  for all to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Realtime publication — position + social events stream to couple members.
-- ---------------------------------------------------------------------------

do $$
declare
  v_table text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach v_table in array array[
      'character_positions', 'letters', 'gifts',
      'shared_activities', 'memories'
    ] loop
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
