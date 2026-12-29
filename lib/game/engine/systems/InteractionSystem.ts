import * as Phaser from "phaser";
import type { PlayerActor, SceneServices, Vec2 } from "../types";
import type { RoomConfig } from "../../rooms/schema";

/**
 * Interaction zones: proximity detection + prompt lifecycle + E-key
 * activation. The scene renders the prompt; this system owns the state.
 */
export class InteractionSystem {
  private activeZoneId: string | null = null;
  private promptText: Phaser.GameObjects.Text;

  constructor(
    private scene: Phaser.Scene,
    private room: RoomConfig,
    private player: PlayerActor,
    private services: SceneServices,
  ) {
    this.promptText = scene.add
      .text(0, 0, "", {
        fontFamily: "Comfortaa, sans-serif",
        fontSize: "18px",
        color: "#4a3b47",
        backgroundColor: "#fffdf8dd",
        padding: { x: 12, y: 6 },
      })
      .setOrigin(0.5, 1)
      .setDepth(10_000)
      .setVisible(false);
  }

  update() {
    const zone = this.nearestZone();
    const id = zone?.id ?? null;
    if (id !== this.activeZoneId) {
      this.activeZoneId = id;
      this.services.onPrompt?.(
        zone ? { zoneId: zone.id, label: zone.label, action: zone.action } : null,
      );
      this.promptText.setVisible(!!zone);
      if (zone) this.promptText.setText(`E · ${zone.label}`);
    }
    if (zone) {
      this.promptText.setPosition(this.player.pos.x, this.player.pos.y - 52);
    }
  }

  /** Call each frame after MovementSystem; returns true if E fired an action. */
  tryActivate(interactPressed: boolean): boolean {
    const zone = this.nearestZone();
    if (!zone || !interactPressed) return false;
    this.services.onInteract?.(zone.action, zone.id);
    return true;
  }

  private nearestZone() {
    let best: RoomConfig["interactionZones"][number] | null = null;
    let bestDist = Infinity;
    for (const zone of this.room.interactionZones) {
      const d = Phaser.Math.Distance.Between(
        this.player.pos.x,
        this.player.pos.y,
        zone.at.x,
        zone.at.y,
      );
      if (d <= zone.radius && d < bestDist) {
        best = zone;
        bestDist = d;
      }
    }
    return best;
  }

  destroy() {
    this.promptText.destroy();
  }
}

/**
 * Exit zones: stepping into one transitions rooms. Emits through
 * services.onRoomChange; the scene performs the actual switch.
 */
export class ExitSystem {
  private armedExitId: string | null = null;

  constructor(
    private scene: Phaser.Scene,
    private room: RoomConfig,
    private player: PlayerActor,
    private services: SceneServices,
    private onExitZone?: (label: string | null) => void,
  ) {}

  update() {
    const exit = this.nearestExit();
    this.onExitZone?.(exit?.label ?? null);
    if (!exit) {
      this.armedExitId = null;
      return;
    }
    // Fire once per entry; re-arms when the player leaves the zone.
    if (this.armedExitId === exit.id) return;
    this.armedExitId = exit.id;
    const roomKey = exit.targetRoomKey;
    // Let the player see they've reached the door before transitioning.
    this.scene.time.delayedCall(350, () => {
      if (this.armedExitId === exit.id) {
        this.services.onRoomChange?.(roomKey);
      }
    });
  }

  private nearestExit() {
    let best: RoomConfig["exits"][number] | null = null;
    let bestDist = Infinity;
    for (const exit of this.room.exits) {
      const d = Phaser.Math.Distance.Between(
        this.player.pos.x,
        this.player.pos.y,
        exit.at.x,
        exit.at.y,
      );
      if (d <= exit.radius && d < bestDist) {
        best = exit;
        bestDist = d;
      }
    }
    return best;
  }
}

export type { Vec2 };
