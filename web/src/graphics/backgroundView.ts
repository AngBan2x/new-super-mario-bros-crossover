import Phaser from 'phaser';
import { BG_SCALE, BG_Y_OFS, HAZE_MASK, type BgLayer } from './backgrounds.ts';

/** Draws the non-parallax background layers: fixed to the screen (speed 0) or scrolling with the level (speed 1), repeated horizontally. */
export class BackgroundView {
  private objs: Phaser.GameObjects.Image[] = [];

  constructor(scene: Phaser.Scene, layers: BgLayer[], levelWidth: number, depthBase = -100) {
    layers.forEach((l, i) => {
      const key = textureKey(l.file);
      if (!scene.textures.exists(key)) return;
      const w = scene.textures.get(key).getSourceImage().width * BG_SCALE;
      const copies = l.speed === 0 ? Math.ceil(512 / w) : Math.ceil(levelWidth / w);
      for (let k = 0; k < copies; k++) {
        const img = scene.add.image(k * w, BG_Y_OFS, key).setOrigin(0, 0).setScale(BG_SCALE).setDepth(depthBase + i * 0.01).setScrollFactor(l.speed === 0 ? 0 : 1);
        if (l.screen) img.setBlendMode(Phaser.BlendModes.SCREEN); // BlendMode.SCREEN of the original
        if (l.haze) img.setCrop(HAZE_MASK.x, HAZE_MASK.y - BG_Y_OFS / BG_SCALE, HAZE_MASK.w, HAZE_MASK.h);
        this.objs.push(img);
      }
    });
  }

  destroy(): void { for (const o of this.objs) o.destroy(); this.objs = []; }
}

export const textureKey = (file: string): string => `bg:${file}`;
