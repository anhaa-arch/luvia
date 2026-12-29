import * as Phaser from "phaser";
import { GAME_PALETTES, type GameEnvironment } from "../../palette";

/**
 * Dreamy ambience: slow-drifting light motes plus an environment tint
 * overlay (day warm, dusk rose, night lavender). Purely cosmetic.
 */
export class AmbientSystem {
  private emitter?: Phaser.GameObjects.Particles.ParticleEmitter;
  private overlay?: Phaser.GameObjects.Rectangle;

  constructor(private scene: Phaser.Scene) {}

  setup(environment: GameEnvironment, roomSize: { width: number; height: number }) {
    const palette = GAME_PALETTES[environment];
    const { width, height } = roomSize;

    // Soft vignette/tint over the whole room.
    this.overlay = this.scene.add
      .rectangle(0, 0, width, height, palette.light, environment === "day" ? 0.06 : 0.22)
      .setOrigin(0)
      .setDepth(9_000);
    if (environment !== "day") {
      this.overlay.setBlendMode(Phaser.BlendModes.MULTIPLY);
    }

    const texture = "particle-soft";
    this.emitter = this.scene.add.particles(0, 0, texture, {
      x: { min: 0, max: width },
      y: { min: 0, max: height },
      lifespan: 6000,
      speedY: { min: -12, max: -4 },
      speedX: { min: -6, max: 6 },
      scale: { start: 0.6, end: 0 },
      alpha: { start: 0.5, end: 0 },
      quantity: 1,
      frequency: 350,
      tint: palette.particleColor,
    });
    this.emitter.setDepth(8_500);
  }

  destroy() {
    this.emitter?.destroy();
    this.overlay?.destroy();
  }
}
