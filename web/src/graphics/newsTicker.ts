/** Draws the title screen's banner: the box stays on the screen and the text scrolls inside it, cut at its sides. */
import type Phaser from 'phaser';
import type { Atlas } from './atlas.ts';
import { BitmapText, type FontSet } from './bitmapText.ts';
import { addBoxFrame } from './boxFrame.ts';
import { TICKER, tickerPositions } from '../core/newsTicker.ts';

export class NewsTicker {
  private box: Phaser.GameObjects.Container;
  private texts: BitmapText[] = [];
  private drawn = '';
  private scene: Phaser.Scene;
  private fonts: FontSet;
  private left: number; private top: number;

  constructor(scene: Phaser.Scene, atlas: Atlas, fonts: FontSet, screenW: number) {
    this.scene = scene; this.fonts = fonts;
    this.left = Math.round((screenW - TICKER.width) / 2); this.top = TICKER.centerY - TICKER.height / 2;
    this.box = scene.add.container(this.left, this.top).setScrollFactor(0).setDepth(30);
    addBoxFrame(scene, atlas, fonts, this.box, 0, 0, TICKER.width, TICKER.height);
  }

  draw(time: number, message: string): void {
    const make = () => new BitmapText(this.scene, this.fonts, 0, this.top, { kind: 'menu', depth: 31 }).setVisible(false).setText(message);
    const key = `${this.fonts.version}:${message}`;
    if (key !== this.drawn) { this.drawn = key; this.clearTexts(); this.texts.push(make()); }
    const at = tickerPositions(time, this.texts[0]!.width);
    while (this.texts.length < at.length) this.texts.push(make());
    this.texts.forEach((t, i) => {
      const x = at[i];
      t.setVisible(x !== undefined);
      if (x !== undefined) t.setPosition(this.left + x, this.top).clip(this.left, this.left + TICKER.width);
    });
  }

  private clearTexts(): void { for (const t of this.texts) t.destroy(); this.texts = []; }

  destroy(): void { this.clearTexts(); this.box.destroy(); }
}
