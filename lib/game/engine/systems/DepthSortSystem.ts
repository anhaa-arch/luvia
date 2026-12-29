import * as Phaser from "phaser";
import { PLAYER } from "../../config";
import type { FurnitureSprite, PlayerActor } from "../types";

/**
 * Y-sorting: characters and floor/tall furniture sort by their base y so
 * nearer objects draw in front. Wall-layer decor never participates.
 */
export class DepthSortSystem {
  private sortable: Phaser.GameObjects.Container[];

  constructor(
    private scene: Phaser.Scene,
    initial: Phaser.GameObjects.Container[],
  ) {
    this.sortable = [...initial];
  }

  add(obj: Phaser.GameObjects.Container) {
    if (!this.sortable.includes(obj)) this.sortable.push(obj);
  }

  remove(obj: Phaser.GameObjects.Container) {
    this.sortable = this.sortable.filter((o) => o !== obj);
  }

  update(_player: PlayerActor | null, furniture: FurnitureSprite[]) {
    const items = this.sortable.concat(
      furniture.filter((f) => f.layer !== "wall"),
    );
    for (const obj of items) {
      obj.setDepth(obj.y + PLAYER.depthOffset);
    }
  }
}
