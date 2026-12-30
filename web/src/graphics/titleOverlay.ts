/** What the title screen draws over its level: logo, version, prompt and the start menu box (MessageBox frame). */
import type Phaser from 'phaser';
import type { Atlas } from './atlas.ts';
import { BitmapText, TEXT_TYPE, type FontSet, type TextStyle } from './bitmapText.ts';
import { AVAILABLE, START_ITEMS, type TitleScreen } from '../core/titleScreen.ts';
import { t } from '../i18n/index.ts';
import { version } from '../../package.json';

/** TitleLevel: TITLE_Y_POS, CLICK_SCREEN_TXT_Y_POS and VERSION_TFC_PNT. */
const LOGO_Y = 60;
/** MenuBox: SPACE_BTWN_ITEMS, LEFT_MARGIN, selector at (8, line + 8); the selector sticks out 1 px on the left. */
const LINE = 34, LEFT = 20, CELL = 16;

export class TitleOverlay {
  private objs: { destroy(): void }[] = [];
  private box?: Phaser.GameObjects.Container;
  private drawn = '';
  /** Where the mushroom cursor goes, once the box has grown. */
  cursor: { x: number; y: number } | undefined;
  private scene: Phaser.Scene;
  private atlas: Atlas;
  private fonts: FontSet;
  private w: number; private h: number;

  constructor(scene: Phaser.Scene, atlas: Atlas, fonts: FontSet, w: number, h: number) {
    this.scene = scene; this.atlas = atlas; this.fonts = fonts; this.w = w; this.h = h;
  }

  /** `key` covers what else can change the picture (language, skin). */
  draw(state: TitleScreen, key: string): void {
    const id = `${key}:${state.prompt}:${state.version}:${state.menuOpen}:${state.cursor}`;
    if (id !== this.drawn) { this.rebuild(state); this.drawn = id; }
    this.box?.setScale(Math.max(0.01, state.boxScale));
    if (state.boxScale < 1) this.cursor = undefined;
    else if (this.box) this.cursor = { x: this.box.x + (this.box.getData('cursorX') as number), y: this.box.y + (this.box.getData('cursorY') as number) };
  }

  clear(): void {
    for (const o of this.objs) o.destroy();
    this.box?.destroy();
    this.objs = []; this.box = undefined; this.drawn = ''; this.cursor = undefined;
  }

  private rebuild(state: TitleScreen): void {
    this.clear();
    const cx = this.w / 2;
    const logo = this.atlas.sprite('TitleBmpMc', 0);
    // Logo and version are part of the level (they scroll away with it); the prompt and the menu stay on the screen.
    // The frame has transparent room on the right: what is drawn is what gets centered.
    const b = this.atlas.visibleBounds('TitleBmpMc', 0);
    if (logo && b) this.objs.push(this.scene.add.image(cx - Math.round((b.x0 + b.x1) / 2) + logo.offX, LOGO_Y + logo.offY, logo.tex, logo.frame).setOrigin(0).setDepth(24));
    const text = (x: number, y: number, s: string, style: TextStyle) =>
      this.objs.push(new BitmapText(this.scene, this.fonts, x, y, { depth: 25, ...style }).setText(s));
    if (state.version) text(16, this.h - 26, `Ver ${version}`, { kind: 'menu', world: true });
    if (state.prompt) text(cx, this.h / 2, t('title.prompt'), { center: true });
    if (state.menuOpen) this.menu(state);
  }

  /** The box is centered on the screen; its inner size follows the text (bg.width = TXT_CONT.width + LEFT_MARGIN). */
  private menu(state: TitleScreen): void {
    const lines = START_ITEMS.map((item, i) => {
      const type = !AVAILABLE.has(item) ? TEXT_TYPE.DISABLED : i === state.cursor ? TEXT_TYPE.SELECTED : TEXT_TYPE.NORMAL;
      return new BitmapText(this.scene, this.fonts, 0, 0, { kind: 'menu', type, depth: 41 }).setText(t(`title.${item}`));
    });
    const w = LEFT + Math.max(...lines.map((l) => l.width)) + 1 + LEFT, h = LINE * (lines.length - 1) + CELL + 1;
    const x = Math.round((this.w - w) / 2), y = Math.round((this.h - h) / 2);
    const box = this.scene.add.container(this.w / 2, this.h / 2).setScrollFactor(0).setDepth(40);
    const ox = x - this.w / 2, oy = y - this.h / 2; // inner corner, relative to the center the box grows from
    const color = this.fonts.boxColor;
    if (color !== undefined) box.add(this.scene.add.rectangle(ox, oy, w, h, color).setOrigin(0));
    // MessageBoxBackground frames: corners, and the edges stretched along the inner side.
    const piece = (frame: number, px: number, py: number, sw?: number, sh?: number): void => {
      const s = this.atlas.sprite('MessageBoxBackgroundMc', frame);
      if (!s) return;
      const img = this.scene.add.image(ox + px + s.offX, oy + py + s.offY, s.tex, s.frame).setOrigin(0);
      if (sw !== undefined) img.setDisplaySize(sw, img.height);
      if (sh !== undefined) img.setDisplaySize(img.width, sh);
      box.add(img);
    };
    piece(1, 0, 0, w); piece(5, w, 0, undefined, h); piece(7, 0, h, w); piece(3, 0, 0, undefined, h);
    piece(0, 0, 0); piece(2, w, 0); piece(6, 0, h); piece(8, w, h);
    lines.forEach((l, i) => l.moveInto(box, ox + LEFT, oy + i * LINE));
    box.setData('cursorX', ox + 8).setData('cursorY', oy + state.cursor * LINE + 8);
    this.box = box;
  }
}
