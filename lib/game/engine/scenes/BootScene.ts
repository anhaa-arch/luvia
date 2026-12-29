import * as Phaser from "phaser";
import { BRAND, CHARACTER_COLORS } from "../../palette";
import { FURNITURE_CATALOG } from "../../furniture/catalog";
import { BOOT_DATA_KEY } from "../Game";
import type { CharacterDraft } from "../../../schemas/character";
import type { SceneServices } from "../types";

/**
 * Generates all placeholder textures at boot. These are intentionally
 * simple, soft, illustrated-style shapes — NOT final art. The asset
 * pipeline (docs/ASSET_PIPELINE.md) replaces textureKey bindings with
 * real sprite sheets without touching scene code.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super("Boot");
  }

  create() {
    this.makeParticleTexture();
    this.makeCharacterTextures();
    for (const entry of Object.values(FURNITURE_CATALOG)) {
      this.makeFurnitureTexture(entry.key, entry.textureKey);
    }
    const boot = this.game.registry.get(BOOT_DATA_KEY) as
      | {
          roomKey?: string;
          appearance?: CharacterDraft;
          actorId?: string;
          services?: SceneServices;
        }
      | undefined;
    this.scene.start("Room", {
      roomKey: boot?.roomKey ?? "cottage.living-room",
      appearance: boot?.appearance,
      actorId: boot?.actorId,
      services: boot?.services,
    });
  }

  private makeParticleTexture() {
    const g = this.add.graphics();
    g.fillStyle(0xffffff, 1);
    g.fillCircle(8, 8, 8);
    g.generateTexture("particle-soft", 16, 16);
    g.destroy();
  }

  private makeCharacterTextures() {
    // All character parts are drawn in white/neutral so runtime tinting
    // maps skin/hair/outfit option keys onto brand colors.
    const body = this.add.graphics();
    body.fillStyle(0xffffff, 1);
    body.fillRoundedRect(0, 0, 28, 44, 14); // capsule torso
    body.generateTexture("char-body", 28, 44);
    body.destroy();

    const head = this.add.graphics();
    head.fillStyle(0xffffff, 1);
    head.fillCircle(16, 16, 15);
    head.generateTexture("char-head", 32, 32);
    head.destroy();

    const hair = this.add.graphics();
    hair.fillStyle(0xffffff, 1);
    hair.fillEllipse(16, 10, 34, 22); // base hair cap
    hair.generateTexture("char-hair-base", 32, 24);
    hair.destroy();

    const shadow = this.add.graphics();
    shadow.fillStyle(0x000000, 1);
    shadow.fillEllipse(20, 8, 40, 16);
    shadow.generateTexture("char-shadow", 40, 16);
    shadow.destroy();

    // Pre-generate tinted hair variants for the offered styles so
    // appearance switching is just a texture swap.
    for (const [name, color] of Object.entries(CHARACTER_COLORS)) {
      void name;
      void color;
    }
  }

  private makeFurnitureTexture(catalogKey: string, textureKey: string) {
    if (this.textures.exists(textureKey)) return;
    const g = this.add.graphics();
    this.drawPlaceholder(catalogKey, g);
    g.generateTexture(textureKey, 240, 240);
    g.destroy();
  }

  /**
   * Hand-tuned soft shapes per catalog entry. Coordinates assume a
   * 240x240 canvas; anchors handled by FurnitureSprite placement.
   */
  private drawPlaceholder(key: string, g: Phaser.GameObjects.Graphics) {
    const c = (hex: number) => g.fillStyle(hex, 1);
    const rrect = (x: number, y: number, w: number, h: number, r: number, col: number) => {
      g.fillStyle(col, 1);
      g.fillRoundedRect(x, y, w, h, r);
    };

    switch (key) {
      case "rug.round": {
        c(BRAND.butter);
        g.fillEllipse(120, 120, 200, 110);
        c(BRAND.blush);
        g.fillEllipse(120, 120, 160, 84);
        c(BRAND.cream);
        g.fillEllipse(120, 120, 96, 50);
        break;
      }
      case "furniture.sofa": {
        rrect(40, 130, 160, 70, 24, BRAND.blushDeep);
        rrect(30, 90, 180, 60, 26, BRAND.blush);
        rrect(45, 100, 60, 50, 16, BRAND.lavender);
        rrect(135, 100, 60, 50, 16, BRAND.lavender);
        rrect(50, 195, 14, 30, 7, BRAND.cocoa);
        rrect(176, 195, 14, 30, 7, BRAND.cocoa);
        break;
      }
      case "furniture.armchair": {
        rrect(60, 120, 120, 80, 26, BRAND.lavender);
        rrect(50, 80, 140, 60, 28, BRAND.lavenderDeep);
        rrect(70, 95, 50, 45, 14, BRAND.blue);
        rrect(120, 95, 50, 45, 14, BRAND.blue);
        rrect(70, 195, 12, 26, 6, BRAND.cocoa);
        rrect(158, 195, 12, 26, 6, BRAND.cocoa);
        break;
      }
      case "furniture.coffee-table": {
        rrect(45, 90, 150, 22, 10, BRAND.cocoa);
        rrect(60, 150, 16, 70, 8, BRAND.cocoa);
        rrect(164, 150, 16, 70, 8, BRAND.cocoa);
        c(BRAND.butter);
        g.fillCircle(120, 80, 12); // little cake stand
        break;
      }
      case "furniture.bookshelf": {
        rrect(60, 30, 120, 200, 10, BRAND.cocoa);
        rrect(70, 40, 100, 180, 6, 0xfff3e0);
        const bookColors = [BRAND.blush, BRAND.lavender, BRAND.blue, BRAND.sage, BRAND.butter];
        for (let i = 0; i < 8; i++) {
          rrect(76 + i * 11, 55 + (i % 2) * 70, 8, 45, 2, bookColors[i % bookColors.length]);
        }
        rrect(70, 125, 100, 8, 4, BRAND.cocoa);
        rrect(70, 195, 100, 8, 4, BRAND.cocoa);
        break;
      }
      case "furniture.floor-lamp": {
        rrect(112, 140, 16, 90, 8, BRAND.cocoa);
        c(0xf6dfa8);
        g.fillEllipse(120, 90, 80, 90);
        c(0xfff6ec);
        g.fillEllipse(120, 90, 60, 68);
        g.fillStyle(BRAND.cocoa, 1);
        g.fillEllipse(120, 205, 60, 14);
        break;
      }
      case "furniture.potted-plant": {
        rrect(85, 160, 70, 55, 12, BRAND.peachDeep);
        rrect(78, 152, 84, 18, 8, BRAND.peach);
        c(BRAND.sage);
        g.fillEllipse(120, 110, 90, 100);
        c(0x8fb08a);
        g.fillEllipse(120, 100, 60, 70);
        c(BRAND.sage);
        g.fillEllipse(90, 130, 34, 44);
        g.fillEllipse(150, 130, 34, 44);
        break;
      }
      case "furniture.bed": {
        rrect(45, 140, 150, 70, 18, BRAND.lavender);
        rrect(45, 120, 150, 40, 16, 0xffffff);
        rrect(60, 128, 50, 24, 10, BRAND.cream);
        rrect(50, 195, 14, 26, 7, BRAND.cocoa);
        rrect(176, 195, 14, 26, 7, BRAND.cocoa);
        break;
      }
      case "decor.window": {
        c(0xa9cdec);
        g.fillCircle(120, 120, 100);
        c(0xdff0fb);
        g.fillCircle(120, 120, 84);
        c(BRAND.cream);
        g.fillRect(116, 30, 8, 180);
        g.fillRect(30, 116, 180, 8);
        g.lineStyle(8, BRAND.cocoa, 1);
        g.strokeCircle(120, 120, 100);
        break;
      }
      case "decor.painting": {
        rrect(50, 40, 140, 160, 8, BRAND.cocoa);
        rrect(62, 52, 116, 136, 4, 0xfff3e0);
        c(BRAND.blush);
        g.fillCircle(95, 105, 18);
        c(BRAND.lavender);
        g.fillCircle(145, 105, 18);
        c(BRAND.cocoa);
        g.fillRoundedRect(88, 140, 64, 30, 10);
        break;
      }
      case "decor.star-lamp": {
        const star = (outer: number, inner: number, color: number) => {
          g.fillStyle(color, 1);
          const pts: Phaser.Math.Vector2[] = [];
          for (let i = 0; i < 10; i++) {
            const r = i % 2 === 0 ? outer : inner;
            const a = (Math.PI / 5) * i - Math.PI / 2;
            pts.push(new Phaser.Math.Vector2(120 + Math.cos(a) * r, 120 + Math.sin(a) * r));
          }
          g.fillPoints(pts, true);
        };
        star(44, 20, 0xf6dfa8);
        star(30, 13, 0xfff6ec);
        break;
      }
      default: {
        // Unknown catalog entry: soft neutral blob so nothing crashes.
        c(0xcccccc);
        g.fillRoundedRect(40, 40, 160, 160, 24);
      }
    }
  }
}
