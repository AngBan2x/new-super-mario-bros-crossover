import Phaser from 'phaser';
import { BG_SCALE, BG_Y_OFS, HAZE_MASK, type BgLayer } from './backgrounds.ts';

/**
 * Draws the background layers, repeated horizontally: fixed to the screen (speed 0), scrolling with the level (speed 1) or in between
 * (parallax). Animated layers (Background.animTmrHandler) advance one frame every `anim.ms`.
 */
export class BackgroundView {
  private objs: Phaser.GameObjects.Image[] = [];
  private anim: { img: Phaser.GameObjects.Image; ms: number; count: number }[] = [];

  constructor(scene: Phaser.Scene, layers: BgLayer[], levelWidth: number, depthBase = -100) {
    layers.forEach((l, i) => {
      const key = textureKey(l.file);
      if (!scene.textures.exists(key)) return;
      const tex = scene.textures.get(key);
      l.anim?.frames.forEach((f, n) => { if (!tex.has(`f${n}`)) tex.add(`f${n}`, 0, f.x, f.y, f.w, f.h); });
      const w = (l.anim?.frames[0]!.w ?? tex.getSourceImage().width) * BG_SCALE;
      const copies = l.speed === 0 ? Math.ceil(512 / w) : Math.ceil((levelWidth * l.speed + 512) / w);
      for (let k = 0; k < copies; k++) {
        const y = BG_Y_OFS + (l.anim?.frames[0]!.offY ?? 0);
        const img = scene.add.image(k * w, y, key, l.anim ? 'f0' : undefined).setOrigin(0, 0).setScale(BG_SCALE).setDepth(depthBase + i * 0.01).setScrollFactor(l.speed, l.speed === 0 ? 0 : 1);
        if (l.screen) img.setBlendMode(Phaser.BlendModes.SCREEN); // BlendMode.SCREEN of the original
        if (l.haze) img.setCrop(HAZE_MASK.x, HAZE_MASK.y - BG_Y_OFS / BG_SCALE, HAZE_MASK.w, HAZE_MASK.h);
        this.objs.push(img);
        if (l.anim) this.anim.push({ img, ms: l.anim.ms, count: l.anim.frames.length });
      }
    });
  }

  update(timeMs: number): void {
    for (const a of this.anim) a.img.setFrame(`f${Math.floor(timeMs / a.ms) % a.count}`, false, false);
  }

  destroy(): void { for (const o of this.objs) o.destroy(); this.objs = []; this.anim = []; }
}

export const textureKey = (file: string): string => `bg:${file}`;
