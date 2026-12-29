import * as Phaser from "phaser";
import { CHARACTER_COLORS } from "../palette";
import type { CharacterDraft } from "../../schemas/character";
import type { AppearanceParts } from "./types";

export interface ActorVisual {
  container: Phaser.GameObjects.Container;
  parts: AppearanceParts;
}

/**
 * Builds the tinted-sprite character visual shared by the local player
 * and remote actors. Phase 01 placeholder art — sprite-sheet animation
 * replaces this in Phase 02+ without changing callers.
 */
export function createActorVisual(
  scene: Phaser.Scene,
  appearance: CharacterDraft,
): ActorVisual {
  const container = scene.add.container(0, 0);

  const shadow = scene.add.image(0, 0, "char-shadow").setAlpha(0.25);
  shadow.setScale(0.9, 0.5);

  const body = scene.add.sprite(0, -14, "char-body");
  body.setTint(colorFor(appearance.outfitColor));
  body.setScale(1, 1.1);

  const skin = scene.add.sprite(0, -52, "char-head");
  skin.setTint(colorFor(appearance.skinTone));

  const hair = scene.add.sprite(0, -62, "char-hair-base");
  hair.setTint(colorFor(appearance.hairColor));
  hair.setScale(1.1, appearance.hairStyle === "puffs" ? 1.4 : 1);

  // Little differentiation cue so the two partners read apart at a glance.
  const marker = scene.add
    .text(0, -88, appearance.name?.slice(0, 1).toUpperCase() ?? "?", {
      fontFamily: "Comfortaa, sans-serif",
      fontSize: "13px",
      color: "#4a3b47",
      backgroundColor: "#fffdf8dd",
      padding: { x: 5, y: 2 },
    })
    .setOrigin(0.5);

  container.add([shadow, body, skin, hair, marker]);

  return {
    container,
    parts: { skin, hair, body, shadow },
  };
}

function colorFor(key: string | undefined): number {
  return CHARACTER_COLORS[key ?? ""] ?? 0xffffff;
}
