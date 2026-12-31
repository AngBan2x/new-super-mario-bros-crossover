/** What the title screen draws over its level: logo, version, prompt and the start menu box (MessageBox frame). */
import type Phaser from 'phaser';
import type { Atlas } from './atlas.ts';
import { BitmapText, TEXT_TYPE, type FontSet, type TextStyle } from './bitmapText.ts';
import { addBoxFrame } from './boxFrame.ts';
import { NewsTicker } from './newsTicker.ts';
import type { TitleScreen } from '../core/titleScreen.ts';
import { t, type StringKey } from '../i18n/index.ts';
import type { MenuLine } from '../core/newGameMenu.ts';
import { version } from '../../package.json';

/** TitleLevel: TITLE_Y_POS, CLICK_SCREEN_TXT_Y_POS and VERSION_TFC_PNT. */
const LOGO_Y = 60;
/** MenuBox: SPACE_BTWN_ITEMS, LEFT_MARGIN, selector at (8, line + 8); the selector sticks out 1 px on the left. */
const LINE = 34, LEFT = 20, CELL = 16;

/** MenuBox: `name + VALUE_SEP + value`. */
function label(line: MenuLine): string {
  const name = t(`menu.${line.id}` as StringKey), v = line.value;
  return v === undefined ? name : `${name}:  ${/^\d+$/.test(v) ? v : t(`val.${v}` as StringKey)}`;
}

export class TitleOverlay {
  private objs: { destroy(): void }[] = [];
  private box?: Phaser.GameObjects.Container;
  private drawn = '';
  private ticker?: NewsTicker;
  private skinVersion = -1;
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
    const id = `${key}:${state.prompt}:${state.version}:${state.menuOpen}:${state.cursor}:${state.menuOpen ? JSON.stringify(state.lines) : ''}`;
    if (id !== this.drawn) { this.rebuild(state); this.drawn = id; }
    this.box?.setScale(Math.max(0.01, state.boxScale));
    if (state.boxScale < 1) this.cursor = undefined;
    else if (this.box) this.cursor = { x: this.box.x + (this.box.getData('cursorX') as number), y: this.box.y + (this.box.getData('cursorY') as number) };
  }

  /** The banner above the logo; `time`: seconds it has been scrolling. */
  drawTicker(time: number): void {
    if (!this.fonts.ready) return;
    if (this.skinVersion !== this.fonts.version) { this.skinVersion = this.fonts.version; this.ticker?.destroy(); this.ticker = undefined; }
    this.ticker ??= new NewsTicker(this.scene, this.atlas, this.fonts, this.w);
    this.ticker.draw(time, t('title.ticker'));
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
    const lines = state.lines.map((item, i) => {
      const type = item.disabled ? TEXT_TYPE.DISABLED : i === state.cursor ? TEXT_TYPE.SELECTED : TEXT_TYPE.NORMAL;
      return new BitmapText(this.scene, this.fonts, 0, 0, { kind: 'menu', type, depth: 41 }).setText(label(item));
    });
    const w = LEFT + Math.max(...lines.map((l) => l.width)) + 1 + LEFT, h = LINE * (lines.length - 1) + CELL + 1;
    const x = Math.round((this.w - w) / 2), y = Math.round((this.h - h) / 2);
    const box = this.scene.add.container(this.w / 2, this.h / 2).setScrollFactor(0).setDepth(40);
    const ox = x - this.w / 2, oy = y - this.h / 2; // inner corner, relative to the center the box grows from
    addBoxFrame(this.scene, this.atlas, this.fonts, box, ox, oy, w, h);
    lines.forEach((l, i) => l.moveInto(box, ox + LEFT, oy + i * LINE));
    box.setData('cursorX', ox + 8).setData('cursorY', oy + state.cursor * LINE + 8);
    this.box = box;
  }
}
