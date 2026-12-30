import * as Phaser from "phaser";
import { PLAYER } from "../../config";
import { hitsAnyRect, type Rect } from "../collision";
import type { PlayerActor } from "../types";

/**
 * Keyboard (WASD/arrows) + pointer click-to-move.
 * Clamps to walk bounds and collides (axis-separated, so the player
 * slides along furniture) against `blocking` catalog footprints.
 */
export class MovementSystem {
  private cursors: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd: Record<string, Phaser.Input.Keyboard.Key>;
  private eKey: Phaser.Input.Keyboard.Key;
  private obstacles: readonly Rect[] = [];

  constructor(private scene: Phaser.Scene) {
    const kb = scene.input.keyboard;
    if (!kb) throw new Error("MovementSystem requires keyboard input");
    this.cursors = kb.createCursorKeys();
    this.wasd = kb.addKeys("W,A,S,D") as Record<string, Phaser.Input.Keyboard.Key>;
    this.eKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.E);
  }

  get interactPressed(): boolean {
    return Phaser.Input.Keyboard.JustDown(this.eKey);
  }

  /** Blocking furniture footprints for the current room (set by RoomScene). */
  setObstacles(rects: readonly Rect[]) {
    this.obstacles = rects;
  }

  private hitsObstacle(x: number, y: number): boolean {
    return hitsAnyRect(x, y, PLAYER.radius, this.obstacles);
  }

  update(player: PlayerActor, bounds: Phaser.Geom.Rectangle, dt: number) {
    const kb = this.scene.input.keyboard;
    if (!kb) return;

    let dx = 0;
    let dy = 0;
    const left = this.cursors.left.isDown || this.wasd.A.isDown;
    const right = this.cursors.right.isDown || this.wasd.D.isDown;
    const up = this.cursors.up.isDown || this.wasd.W.isDown;
    const down = this.cursors.down.isDown || this.wasd.S.isDown;

    if (left) dx -= 1;
    if (right) dx += 1;
    if (up) dy -= 1;
    if (down) dy += 1;

    const usingKeys = dx !== 0 || dy !== 0;
    if (usingKeys) {
      player.moveTarget = null;
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
    } else if (player.moveTarget) {
      const tx = player.moveTarget.x - player.pos.x;
      const ty = player.moveTarget.y - player.pos.y;
      const dist = Math.hypot(tx, ty);
      if (dist < 6) {
        player.moveTarget = null;
      } else {
        dx = tx / dist;
        dy = ty / dist;
      }
    }

    player.moving = dx !== 0 || dy !== 0;
    if (!player.moving) return;

    const speed = PLAYER.speed;
    const stepX = dx * speed * dt;
    const stepY = dy * speed * dt;

    // Axis-separated collision: try X, then Y — the player slides along
    // furniture instead of sticking to it.
    const nextX = Phaser.Math.Clamp(player.pos.x + stepX, bounds.left, bounds.right);
    if (!this.hitsObstacle(nextX, player.pos.y)) {
      player.pos.x = nextX;
    }
    const nextY = Phaser.Math.Clamp(player.pos.y + stepY, bounds.top, bounds.bottom);
    if (!this.hitsObstacle(player.pos.x, nextY)) {
      player.pos.y = nextY;
    }

    player.container.setPosition(player.pos.x, player.pos.y);
    if (dx !== 0) {
      player.facing = dx > 0 ? 1 : -1;
      player.container.setScale(player.facing * Math.abs(player.container.scaleX), player.container.scaleY);
    }
  }

  /** Converts a pointer position into a walkable move target. */
  pointerToWorld(pointer: Phaser.Input.Pointer): Phaser.Math.Vector2 {
    return this.scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
  }
}
