import * as Phaser from "phaser";
import {
  getRemoteActors,
  pruneRemoteActors,
  subscribeRemoteActors,
  type RemoteActorState,
} from "../../net/remoteStore";
import { createActorVisual } from "../actorVisual";
import { BRAND } from "../../palette";
import type { PlayerActor } from "../types";

interface RemoteSprite {
  state: RemoteActorState;
  container: Phaser.GameObjects.Container;
  lastInteractSeen: number;
}

const INTERP_SPEED = 10; // lerp factor per second-ish

/**
 * Renders remote couple members inside the current room.
 * - Creates/destroys actor sprites as remoteStore changes.
 * - Interpolates renderPos → broadcast pos each frame.
 * - Only actors whose roomKey matches this scene are shown.
 */
export class RemoteActorSystem {
  private sprites = new Map<string, RemoteSprite>();
  private unsubscribe: () => void;
  private pruneTimer = 0;

  constructor(
    private scene: Phaser.Scene,
    private roomKey: string,
    private localActorId: string,
    private registerDepth: (c: Phaser.GameObjects.Container) => void,
    private unregisterDepth: (c: Phaser.GameObjects.Container) => void,
  ) {
    this.unsubscribe = subscribeRemoteActors(() => this.syncActors());
    this.syncActors();
  }

  private syncActors() {
    const actors = getRemoteActors();
    const seen = new Set<string>();

    for (const state of actors.values()) {
      if (state.actorId === this.localActorId) continue;
      if (state.roomKey !== this.roomKey) continue;
      seen.add(state.actorId);

      let sprite = this.sprites.get(state.actorId);
      if (!sprite) {
        const visual = createActorVisual(this.scene, state.appearance);
        visual.container.setPosition(state.renderPos.x, state.renderPos.y);
        this.scene.add.existing(visual.container);
        this.registerDepth(visual.container);
        sprite = {
          state,
          container: visual.container,
          lastInteractSeen: state.lastInteractAt,
        };
        this.sprites.set(state.actorId, sprite);
      } else {
        sprite.state = state;
      }
    }

    // Remove sprites for actors that left this room or went stale.
    for (const [id, sprite] of this.sprites) {
      if (!seen.has(id)) {
        this.unregisterDepth(sprite.container);
        sprite.container.destroy(true);
        this.sprites.delete(id);
      }
    }
  }

  update(dt: number) {
    this.pruneTimer += dt;
    if (this.pruneTimer > 5) {
      this.pruneTimer = 0;
      const removed = pruneRemoteActors();
      for (const id of removed) {
        const sprite = this.sprites.get(id);
        if (sprite) {
          this.unregisterDepth(sprite.container);
          sprite.container.destroy(true);
          this.sprites.delete(id);
        }
      }
    }

    const now = this.scene.time.now;
    for (const sprite of this.sprites.values()) {
      const s = sprite.state;
      // Interpolate rendered position toward latest broadcast pos.
      const tx = s.pos.x;
      const ty = s.pos.y;
      const k = Math.min(1, INTERP_SPEED * dt);
      s.renderPos.x += (tx - s.renderPos.x) * k;
      s.renderPos.y += (ty - s.renderPos.y) * k;

      // Gentle walk bob while moving.
      const bob = s.moving ? Math.sin(now / 140) * 3 : 0;
      sprite.container.setPosition(s.renderPos.x, s.renderPos.y + bob);
      sprite.container.setScale(s.facing, 1);

      // Heart burst on remote interact events.
      if (s.lastInteractAt !== sprite.lastInteractSeen) {
        sprite.lastInteractSeen = s.lastInteractAt;
        this.burstHearts(s.renderPos.x, s.renderPos.y - 70);
      }
    }
  }

  private burstHearts(x: number, y: number) {
    const emitter = this.scene.add.particles(x, y, "particle-soft", {
      speed: { min: 30, max: 90 },
      angle: { min: 220, max: 320 },
      gravityY: -60,
      lifespan: 900,
      scale: { start: 0.8, end: 0 },
      alpha: { start: 0.9, end: 0 },
      quantity: 6,
      tint: BRAND.blush,
    });
    this.scene.time.delayedCall(1000, () => emitter.destroy());
  }

  get count() {
    return this.sprites.size;
  }

  destroy() {
    this.unsubscribe();
    for (const sprite of this.sprites.values()) {
      this.unregisterDepth(sprite.container);
      sprite.container.destroy(true);
    }
    this.sprites.clear();
  }
}

export type { PlayerActor };
