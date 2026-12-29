# LUVIA — Game Engine Architecture

Phaser 3.90, fully client-side, React-isolated. All code under `lib/game/`.

## Module map

```
lib/game/
  palette.ts            brand hex values + per-environment lighting
  config.ts             GAME_VIEWPORT (960×640), PLAYER speed/radius, net timing
  rooms/
    schema.ts           zod RoomConfig schema (size, spawn, bounds, exits,
                        interactionZones, furniture placements)
    registry.ts         ROOMS map — validated at module load; exits must
                        resolve; START_ROOM_KEY
  furniture/
    catalog.ts          zod catalog schema + FURNITURE_CATALOG + anchors/layers
  engine/
    Game.ts             createLuviaGame() → Phaser.Game + LuviaGameHandle
    types.ts            PlayerActor, SceneServices, FurnitureSprite, …
    scenes/
      BootScene.ts       generates ALL placeholder textures, then starts Room
      RoomScene.ts       renders one RoomConfig; owns systems; per-frame update
    systems/
      MovementSystem.ts  WASD/arrows + click-to-move, walk-bounds clamp
      DepthSortSystem.ts y-sort characters + floor/tall furniture
      InteractionSystem.ts zone proximity, prompt lifecycle, E-key, exits
      AmbientSystem.ts   environment tint overlay + drifting light motes
      NetSyncSystem.ts   throttled position broadcast contract + listeners
  net/
    presence.ts         Supabase Realtime channel per room (position
                        broadcast + presence); inert without auth
```

## Lifecycle

1. `GameViewport` (React, client-only) dynamic-imports `engine/Game.ts`.
2. `createLuviaGame({ parent, appearance, services })` constructs `Phaser.Game`
   (AUTO renderer, FIT scale, 960×640) and stashes boot data in
   `game.registry["luvia.boot"]`.
3. `BootScene.create()` generates textures (character parts, furniture
   placeholders, particles) then `scene.start("Room", bootData)`.
4. `RoomScene.init(data)` resolves the RoomConfig, builds the player actor
   from the appearance draft, and wires systems.
5. Room transitions call `services.onRoomChange` → `handle.gotoRoom()` →
   `scene.restart({ roomKey, … })` preserving appearance + services.
6. Unmount calls `game.destroy(true)`.

## Scene services (engine → React bridge)

```ts
interface SceneServices {
  onPrompt?(prompt | null)      // nearest interaction zone changed
  onInteract?(action, zoneId)   // E pressed in a zone / room entered
  onRoomChange?(roomKey)        // exit zone reached
  onPosition?(roomKey, pos)     // ~10 Hz local position (debug/HUD)
}
```

## Systems contract

Each system is a plain class instantiated per RoomScene with the scene +
relevant state; `update()` runs inside `RoomScene.update`. Systems never
touch React — they emit through `SceneServices` or `netSync`.

- **MovementSystem** — velocity from keys or `moveTarget`; clamps to the
  room's `walkBounds` inset; flips sprite facing.
- **DepthSortSystem** — every frame sets `depth = y + 0.5` on the player
  container and non-wall furniture. Wall-layer decor stays behind.
- **InteractionSystem** — nearest zone within radius drives a floating
  `E · label` prompt; `JustDown(E)` fires `onInteract`. `ExitSystem`
  (same file) dwells 350 ms inside an exit zone before transitioning.
- **AmbientSystem** — environment palette → fullscreen tint overlay
  (MULTIPLY at dusk/night) + particle motes.
- **NetSyncSystem** — singleton; `update(now, payload)` throttles to
  100 ms; `attach(NetSyncHooks)` is where `net/presence.ts` plugs in.

## Character rendering (placeholder)

A `Container` of tinted sprites: `char-shadow` (ellipse), `char-body`
(torso capsule, outfit tint), `char-head` (skin tint), `char-hair-base`
(hair tint, scaled per style). Option keys → colors via
`CHARACTER_COLORS`. Final art replaces textures; the container contract
stays.

## Multiplayer plan (Phase 01)

- Each client `joinRoomChannel(roomKey, actorId, appearance, hooks)`.
- Local movement → `netSync` → `broadcastPosition()` on the room channel.
- Remote `PositionUpdate`s spawn/interpolate remote `PlayerActor`s in
  RoomScene (remote actors are non-interactive, depth-sorted identically).
- `character_positions` table remains the reconnect/last-known fallback.

## Room config schema (abridged)

```ts
{
  key: "cottage.living-room",          // dot-slug, unique
  name, description,
  size: { width, height },             // logical px; camera scrolls
  environment: "day" | "dusk" | "night",
  spawn: { x, y },
  walkBounds: { left, right, top, bottom },
  exits: [{ id, label, at, radius, targetRoomKey, targetSpawn }],
  interactionZones: [{ id, label, at, radius, action }],
  furniture: [{ catalogKey, x, y, flipX?, layer? }],
}
```

Validated by `roomConfigSchema` (zod) on registry load — a bad room fails
fast in dev and in `registry.test.ts`.
