/**
 * The top-of-screen HUD, as graphics/TopScreenText.as lays it out: portrait, character name and score, coins, world and time,
 * and the power-up icon under them (classic power-up mode). Lives are not part of it (they show before each level).
 */
import Phaser from 'phaser';
import { BitmapText, type FontSet } from './bitmapText.ts';
import type { Atlas } from './atlas.ts';
import { t } from '../i18n/index.ts';

const X = 22, ROW1 = 14, ROW2 = 30, ROW3 = 48;
/** Room kept right of "TIME": the original's x (398 + X) leaves no margin with a longer translation. */
const RIGHT_MARGIN = 16;
const DEPTH = 25;
/** Interface and character sheet cells (1x) of the icons: PortraitSelectorMc "hudFrame", MarioBaseIconMc "portrait". */
const FRAME_CELL = { x: 151, y: 97, w: 26, h: 26 }, PORTRAIT_CELL = { x: 6, y: 2, w: 24, h: 24 };

export interface HudState { name: string; score: number; coins: number; world: string; /** null: no clock (infinite time cheat). */ time: number | null; power: 'small' | 'big'; fire: boolean; coinFrame: number }

export class Hud {
  private texts: BitmapText[];
  private frame?: Phaser.GameObjects.Image;
  private portrait?: Phaser.GameObjects.Image;
  private coin?: Phaser.GameObjects.Image;
  private icon?: Phaser.GameObjects.Image;
  private skin = -1;

  constructor(private scene: Phaser.Scene, private fonts: FontSet, private atlas: Atlas, private screenW: number) {
    const at = (x: number, y: number) => new BitmapText(scene, fonts, x, y, { depth: DEPTH });
    // name, score, coins, "WORLD", world number, "TIME", time
    this.texts = [at(45 + X, ROW1), at(45 + X, ROW2), at(206 + X, ROW2), at(285 + X, ROW1), at(301 + X, ROW2), at(398 + X, ROW1), at(410 + X, ROW2)];
  }

  /** A copy of one cell of a sheet as its own texture (kept under `key`). */
  private cut(key: string, src: CanvasImageSource, c: { x: number; y: number; w: number; h: number }): string {
    if (!this.scene.textures.exists(key)) {
      const tex = this.scene.textures.createCanvas(key, c.w, c.h)!;
      tex.getContext().drawImage(src, c.x, c.y, c.w, c.h, 0, 0, c.w, c.h); tex.refresh();
    }
    return key;
  }

  private image(cur: Phaser.GameObjects.Image | undefined, key: string, x: number, y: number): Phaser.GameObjects.Image {
    return (cur ?? this.scene.add.image(x, y, key).setOrigin(0).setScale(2).setScrollFactor(0).setDepth(DEPTH)).setTexture(key);
  }

  /** The skin's portrait frame, from its interface sheet. */
  setSkin(skin: number, iface: CanvasImageSource): void {
    this.skin = skin;
    this.frame = this.image(this.frame, this.cut(`hud:${skin}:frame`, iface, FRAME_CELL), 10, 12);
  }

  /** The face, from a character sheet already colored for the current power; `variant` names that coloring. */
  setPortrait(variant: string, character: CanvasImageSource): void {
    this.portrait = this.image(this.portrait, this.cut(`hud:portrait:${variant}`, character, PORTRAIT_CELL), 12, 14);
    this.portrait.setDepth(DEPTH + 0.1); // over the frame, whichever of the two was created first
  }

  private sprite(cur: Phaser.GameObjects.Image | undefined, clip: string, frame: number, x: number, y: number): Phaser.GameObjects.Image | undefined {
    const s = this.atlas.sprite(clip, frame);
    if (!s) { cur?.setVisible(false); return cur; }
    const img = cur?.scene ? cur : this.scene.add.image(0, 0, s.tex, s.frame).setOrigin(0).setScrollFactor(0).setDepth(DEPTH);
    return img.setTexture(s.tex, s.frame).setPosition(x + s.offX, y + s.offY).setVisible(true);
  }

  /** The title screen has no HUD. */
  hide(): void {
    for (const t of this.texts) t.setVisible(false);
    for (const i of [this.frame, this.portrait, this.coin, this.icon]) i?.setVisible(false);
  }

  update(s: HudState): void {
    if (!this.fonts.ready || this.skin < 0) return;
    const [name, score, coins, world, worldNum, time, timeNum] = this.texts as [BitmapText, BitmapText, BitmapText, BitmapText, BitmapText, BitmapText, BitmapText];
    name.setText(s.name);
    score.setText(String(s.score).padStart(7, '0')); // updScoreDisp pads to seven digits
    coins.setText(`*${String(s.coins).padStart(2, '0')}`);
    world.setText(t('hud.world'));
    worldNum.setText(s.world);
    time.setText(t('hud.time'));
    timeNum.setText(s.time === null ? '' : String(s.time).padStart(3, '0'));
    // A longer translation moves left to keep the margin, and the number then goes centered under it.
    const timeX = Math.min(398 + X, this.screenW - RIGHT_MARGIN - time.width);
    time.setPosition(timeX, ROW1);
    timeNum.setPosition(timeX < 398 + X ? timeX + Math.round((time.width - timeNum.width) / 2) : 410 + X, ROW2);
    this.coin = this.sprite(this.coin, 'CoinSymbolMc', s.coinFrame, 200 + X, ROW2 + 10);
    if (s.power === 'big') this.icon = this.sprite(this.icon, 'UpgradeIconMc', this.atlas.indexOf('UpgradeIconMc', s.fire ? 'fireFlower' : 'mushroom'), 48 + X, ROW3);
    else this.icon?.setVisible(false);
  }
}
