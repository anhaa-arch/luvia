import * as Phaser from "phaser";
import { GAME_VIEWPORT, PLAYER } from "../../config";
import { hitsAnyRect, rectFromAnchor, type Rect } from "../collision";
import { GAME_PALETTES, CHARACTER_COLORS } from "../../palette";
import type { CharacterDraft } from "../../../schemas/character";
import { getRoom } from "../../rooms/registry";
import type { RoomConfig } from "../../rooms/schema";
import { getFurniture, type FurnitureCatalogEntry } from "../../furniture/catalog";
import type { FurnitureSprite, PlayerActor, SceneServices } from "../types";
import { MovementSystem } from "../systems/MovementSystem";
import { DepthSortSystem } from "../systems/DepthSortSystem";
import { InteractionSystem, ExitSystem } from "../systems/InteractionSystem";
import { AmbientSystem } from "../systems/AmbientSystem";
import { netSync } from "../systems/NetSyncSystem";
import { RemoteActorSystem } from "../systems/RemoteActorSystem";
import { createActorVisual } from "../actorVisual";

interface RoomSceneData {
  roomKey?: string;
  appearance?: CharacterDraft;
  actorId?: string;
  services?: SceneServices;
}

const FALLBACK_APPEARANCE: CharacterDraft = {
  name: "Visitor",
  skinTone: "peach",
  hairStyle: "bob",
  hairColor: "espresso",
  outfitColor: "blush",
};

/**
 * Renders one room from its data-driven RoomConfig. All layout,
 * furniture, zones and exits come from the registry — no hardcoded
 * room geometry lives here.
 */
export class RoomScene extends Phaser.Scene {
  private room!: RoomConfig;
  private player!: PlayerActor;
  private furniture: FurnitureSprite[] = [];
  private movement!: MovementSystem;
  private depthSort!: DepthSortSystem;
  private interaction!: InteractionSystem;
  private exit!: ExitSystem;
  private ambient!: AmbientSystem;
  private services: SceneServices = {};
  private roomContainer!: Phaser.GameObjects.Container;
  private exitLabelText?: Phaser.GameObjects.Text;
  private lastPosSend = 0;
  private actorId = "local";
  private remoteActors: RemoteActorSystem | null = null;
  private obstacleRects: Rect[] = [];

  constructor() {
    super("Room");
  }

  init(data: RoomSceneData) {
    this.services = data.services ?? {};
    this.actorId = data.actorId ?? "local";
    this.room = getRoom(data.roomKey ?? "cottage.living-room");
    this.player = this.buildPlayer(data.appearance ?? FALLBACK_APPEARANCE);
  }

  create() {
    const { width, height } = this.room.size;
    const palette = GAME_PALETTES[this.room.environment];

    this.roomContainer = this.add.container(0, 0);

    // --- Shell: wall band + floor ---
    const wallBottom = this.room.walkBounds.top - 40;
    this.add.rectangle(0, wallBottom / 2, width, wallBottom, palette.tint).setOrigin(0, 0);
    this.add.rectangle(0, wallBottom, width, height - wallBottom, 0xf3e2cf).setOrigin(0, 0);
    // Floorboards hint
    const floorG = this.add.graphics();
    floorG.lineStyle(2, 0xe3cdb8, 0.5);
    for (let y = wallBottom + 40; y < height; y += 48) {
      floorG.lineBetween(0, y, width, y);
    }
    this.roomContainer.add(floorG);

    // Walkable bounds rect (walls inset)
    const bounds = new Phaser.Geom.Rectangle(
      this.room.walkBounds.left,
      this.room.walkBounds.top,
      width - this.room.walkBounds.left - this.room.walkBounds.right,
      height - this.room.walkBounds.top - this.room.walkBounds.bottom,
    );
    // Geom.Rectangle(left, top, w, h) — convert to absolute right/bottom for clamping.
    bounds.right = bounds.left + bounds.width - PLAYER.radius;
    bounds.bottom = bounds.top + bounds.height - PLAYER.radius;

    // --- Furniture ---
    this.furniture = this.room.furniture.map((placement) =>
      this.placeFurniture(placement),
    );
    this.obstacleRects = this.furniture
      .filter((f) => f.blocking && f.layer !== "wall")
      .map((f) => rectFromAnchor(f.x, f.y, f.footprint, f.anchor));
    this.roomContainer.add(this.furniture);

    // --- Player ---
    this.roomContainer.add(this.player.container);
    this.player.container.setPosition(this.room.spawn.x, this.room.spawn.y);
    this.player.pos = { ...this.room.spawn };

    // --- Systems ---
    this.movement = new MovementSystem(this);
    this.movement.setObstacles(this.obstacleRects);
    this.depthSort = new DepthSortSystem(this, [this.player.container]);
    this.interaction = new InteractionSystem(this, this.room, this.player, this.services);
    this.exit = new ExitSystem(this, this.room, this.player, this.services, (label) => {
      this.exitLabelText?.setText(label ? `➜ ${label}` : "");
    });
    this.ambient = new AmbientSystem(this);
    this.ambient.setup(this.room.environment, { width, height });

    // Remote couple members (no-op sprites when nobody else is around).
    this.remoteActors = new RemoteActorSystem(
      this,
      this.room.key,
      this.actorId,
      (c) => this.depthSort.add(c),
      (c) => this.depthSort.remove(c),
    );

    this.exitLabelText = this.add
      .text(16, 16, "", {
        fontFamily: "Comfortaa, sans-serif",
        fontSize: "16px",
        color: "#4a3b47",
        backgroundColor: "#fffdf8cc",
        padding: { x: 10, y: 5 },
      })
      .setScrollFactor(0)
      .setDepth(20_000);

    // --- Camera ---
    const cam = this.cameras.main;
    cam.setBounds(0, 0, width, height);
    cam.startFollow(this.player.container, true, 0.12, 0.12);
    cam.setZoom(Math.min(1, GAME_VIEWPORT.width / width, GAME_VIEWPORT.height / height) || 1);

    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      const world = this.movement.pointerToWorld(pointer);
      const clamped = {
        x: Phaser.Math.Clamp(world.x, bounds.left, bounds.right),
        y: Phaser.Math.Clamp(world.y, bounds.top, bounds.bottom),
      };
      // Ignore clicks that land inside blocking furniture.
      if (hitsAnyRect(clamped.x, clamped.y, PLAYER.radius, this.obstacleRects)) return;
      this.player.moveTarget = clamped;
    });

    // Welcome toast
    this.services.onInteract?.("enter-room", this.room.key);
  }

  update(time: number, deltaMs: number) {
    const dt = deltaMs / 1000;
    const bounds = this.walkBounds();
    this.movement.update(this.player, bounds, dt);
    this.interaction.update();
    this.exit.update();
    this.remoteActors?.update(dt);
    this.depthSort.update(this.player, this.furniture);

    if (this.movement.interactPressed) {
      this.interaction.tryActivate(true);
    }

    // Throttled position broadcast for net sync.
    const now = this.time.now;
    if (now - this.lastPosSend > 100) {
      this.lastPosSend = now;
      netSync.update(now, {
        actorId: this.actorId,
        roomKey: this.room.key,
        pos: { ...this.player.pos },
        facing: this.player.facing,
        moving: this.player.moving,
        appearance: { ...this.player.appearance },
      });
      this.services.onPosition?.(this.room.key, { ...this.player.pos });
    }
  }

  private walkBounds(): Phaser.Geom.Rectangle {
    const { width, height } = this.room.size;
    const b = this.room.walkBounds;
    const rect = new Phaser.Geom.Rectangle(
      b.left,
      b.top,
      width - b.left - b.right,
      height - b.top - b.bottom,
    );
    rect.right = rect.left + rect.width - PLAYER.radius;
    rect.bottom = rect.top + rect.height - PLAYER.radius;
    return rect;
  }

  private placeFurniture(placement: RoomConfig["furniture"][number]): FurnitureSprite {
    const entry = getFurniture(placement.catalogKey);
    if (!entry) {
      console.warn(`[luvia] unknown furniture "${placement.catalogKey}"`);
      return this.add.container(0, 0) as FurnitureSprite;
    }
    const sprite = this.makeFurnitureSprite(entry, placement.flipX ?? false);
    sprite.catalogKey = entry.key;
    sprite.blocking = entry.blocking;
    sprite.layer = placement.layer ?? entry.defaultLayer;
    sprite.footprint = entry.footprint;
    sprite.anchor = entry.anchor;
    // (x, y) is the gameplay anchor point; the sprite offsets itself
    // inside the container so the anchor lands correctly.
    sprite.setPosition(placement.x, placement.y);
    return sprite;
  }

  private makeFurnitureSprite(
    entry: FurnitureCatalogEntry,
    flipX: boolean,
  ): FurnitureSprite {
    const texKey = entry.textureKey;
    // Fit the 240px placeholder canvas into the catalog footprint.
    const scale = Math.min(
      entry.footprint.width / 240,
      entry.footprint.height / 240,
      1.4,
    );
    const img = this.add.image(0, 0, texKey).setScale(scale);
    if (flipX) img.setFlipX(true);
    // Offset the image inside the container so the container origin
    // coincides with the catalog anchor point on the 240px texture.
    const half = 120 * scale;
    const full = 240 * scale;
    switch (entry.anchor) {
      case "base-center":
        img.setPosition(-half, -full);
        break;
      case "center":
        img.setPosition(-half, -half);
        break;
      case "base-left":
        img.setPosition(0, -full);
        break;
    }
    return this.add.container(0, 0, [img]) as FurnitureSprite;
  }

  private buildPlayer(appearance: CharacterDraft): PlayerActor {
    const visual = createActorVisual(this, appearance);
    const { container, parts } = visual;
    return {
      container,
      parts,
      pos: { x: 0, y: 0 },
      facing: 1,
      moving: false,
      moveTarget: null,
      appearance,
    };
  }

  private colorFor(key: string): number {
    return CHARACTER_COLORS[key] ?? 0xffffff;
  }

  shutdown() {
    this.interaction?.destroy();
    this.ambient?.destroy();
    this.remoteActors?.destroy();
    this.exitLabelText?.destroy();
  }
}
