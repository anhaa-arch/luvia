import * as Phaser from "phaser";
import { PLAYER } from "../../config";
import type { FurnitureSprite, PlayerActor } from "../types";

/**
 * Y-sorting: characters and floor/tall furniture sort by their base y so
 * nearer objects draw in front. Wall-layer decor never participates.
 */
export class DepthSortSystem {
  constructor(
    private scene: Phaser.Scene,
    private sortable: Phaser.GameObjects.Container[],
  ) {}

  update(_player: PlayerActor | null, furniture: FurnitureSprite[]) {
    const items: Phaser.GameObjects.Container[] = [
      ...this.sortable,
      ...furniture.filter((f) => f.layer !== "wall"),
    ];
    for (const obj of items) {
      obj.setDepth(obj.y + PLAYER.depthOffset);
    }
  }
}
