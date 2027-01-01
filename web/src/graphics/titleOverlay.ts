/** What the title screen draws over its level: logo, version, prompt and the start menu box (MessageBox frame). */
import type Phaser from 'phaser';
import type { Atlas } from './atlas.ts';
import { BitmapText, type FontSet, type TextStyle } from './bitmapText.ts';
import { drawMenuBox } from './menuBox.ts';
import { NewsTicker } from './newsTicker.ts';
import type { TitleScreen } from '../core/titleScreen.ts';
import { t } from '../i18n/index.ts';
import { version } from '../../package.json';

/** TitleLevel: TITLE_Y_POS, CLICK_SCREEN_TXT_Y_POS and VERSION_TFC_PNT. */
const LOGO_Y = 60;
export class TitleOverlay {
  private objs: { destroy(): void }[] = [];
  private box?: Phaser.GameObjects.Container;
  private drawn = '';
  private boxCursor?: { x: number; y: number };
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

  /** `key` covers what else can change the picture (language, skin); `covered`: the options menus are open over the start menu. */
  draw(state: TitleScreen, key: string, covered = false): void {
    const id = `${key}:${covered}:${state.prompt}:${state.version}:${state.menuOpen}:${state.cursor}:${state.menuOpen ? JSON.stringify(state.lines) : ''}`;
    if (id !== this.drawn) { this.rebuild(state, covered); this.drawn = id; }
    this.box?.setScale(Math.max(0.01, state.boxScale));
    if (state.boxScale < 1 || covered) this.cursor = undefined;
    else if (this.box) this.cursor = this.boxCursor;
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

  private rebuild(state: TitleScreen, covered: boolean): void {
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
    if (state.menuOpen && !covered) this.menu(state);
  }

  private menu(state: TitleScreen): void {
    const view = drawMenuBox(this.scene, this.atlas, this.fonts, { w: this.w, h: this.h }, state.lines, state.cursor);
    this.box = view.box; this.boxCursor = view.cursor;
  }
}
