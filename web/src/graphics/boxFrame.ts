/** The frame and fill of the original's message boxes (MessageBox.createGraphics), added to a container. */
import type Phaser from 'phaser';
import type { Atlas } from './atlas.ts';
import type { FontSet } from './bitmapText.ts';

/** `x, y, w, h`: the inner area, relative to the container; the frame goes around it. */
export function addBoxFrame(scene: Phaser.Scene, atlas: Atlas, fonts: FontSet, box: Phaser.GameObjects.Container, x: number, y: number, w: number, h: number): void {
  const color = fonts.boxColor;
  if (color !== undefined) box.add(scene.add.rectangle(x, y, w, h, color).setOrigin(0));
  // MessageBoxBackground frames: corners, and the edges stretched along the inner side.
  const piece = (frame: number, px: number, py: number, sw?: number, sh?: number): void => {
    const s = atlas.sprite('MessageBoxBackgroundMc', frame);
    if (!s) return;
    const img = scene.add.image(x + px + s.offX, y + py + s.offY, s.tex, s.frame).setOrigin(0);
    if (sw !== undefined) img.setDisplaySize(sw, img.height);
    if (sh !== undefined) img.setDisplaySize(img.width, sh);
    box.add(img);
  };
  piece(1, 0, 0, w); piece(5, w, 0, undefined, h); piece(7, 0, h, w); piece(3, 0, 0, undefined, h);
  piece(0, 0, 0); piece(2, w, 0); piece(6, 0, h); piece(8, w, h);
}
