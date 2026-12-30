-- LUVIA · migration 0005 — rooms.config schema versioning.
--
-- `rooms.config` jsonb holds a serialized RoomConfig; `config_version`
-- records which schema version it was written under so the engine can
-- migrate older configs forward instead of guessing. Default 1 matches
-- the current RoomConfig shape (zod `configVersion` field).
--
-- Rerunnable: IF NOT EXISTS guard only; no data changes.

alter table luvia.rooms
  add column if not exists config_version int not null default 1;

comment on column luvia.rooms.config_version is
  'RoomConfig schema version stored in rooms.config; engine migrates forward.';
