import { levelLabel } from '../core/names.ts';
/**
 * Pause menu (Phase 3 closing): Resume / Restart level / Level select / music and effects on-off (SoundOptions). Opened with ESC (or P).
 * Pure overlay: the scene stops stepping the simulation while `open` is true.
 */
import Phaser from 'phaser';
import { t, type StringKey } from '../i18n/index.ts';
import { BitmapText, TEXT_TYPE, type FontSet } from '../graphics/bitmapText.ts';

type Screen = 'main' | 'levels';
const MAIN: StringKey[] = ['pause.resume', 'pause.restart', 'pause.levels', 'pause.music', 'pause.sfx', 'pause.language'];
/** One world per row in the level list. */
const COLS = 4;

export interface PauseActions { resume(): void; restart(): void; select(level: string): void
  /** State of the two sound switches, and flipping one. */
  /** True while another screen owns the keys (game over). */
  blocked(): boolean;
  isOn(what: 'music' | 'sfx'): boolean; toggle(what: 'music' | 'sfx'): void
  nextLanguage(): void }

export class PauseMenu {
  open = false;
  private scene: Phaser.Scene;
  private W: number; private H: number;
  private levels: string[];
  private act: PauseActions;
  private screen: Screen = 'main';
  private sel = 0;
  private objs: { destroy(): void }[] = [];
  /** Where the mushroom cursor goes (MenuBox SELECTOR): left of the chosen line. Undefined on the level grid. */
  cursor: { x: number; y: number } | undefined;
  private fonts: FontSet;

  constructor(scene: Phaser.Scene, w: number, h: number, levels: string[], act: PauseActions, fonts: FontSet) {
    this.fonts = fonts;
    this.scene = scene; this.W = w; this.H = h; this.levels = levels; this.act = act;
    const kb = scene.input.keyboard!;
    const h2 = (e: KeyboardEvent): void => this.onKey(e.code);
    kb.on('keydown', h2);
    scene.events.once('shutdown', () => { kb.off('keydown', h2); this.clear(); });
  }

  private onKey(code: string): void {
    if (this.act.blocked()) return;
    if (code === 'Escape' || code === 'KeyP') {
      if (!this.open) { this.show('main', 0); return; }
      if (this.screen === 'levels') { this.show('main', 2); return; }
      this.close(); return;
    }
    if (!this.open) return;
    const n = this.screen === 'main' ? MAIN.length : this.levels.length;
    if (this.screen === 'main') {
      if (code === 'ArrowUp') this.sel = (this.sel + n - 1) % n;
      else if (code === 'ArrowDown') this.sel = (this.sel + 1) % n;
    } else {
      if (code === 'ArrowLeft') this.sel = (this.sel + n - 1) % n;
      else if (code === 'ArrowRight') this.sel = (this.sel + 1) % n;
      else if (code === 'ArrowUp') this.sel = Math.max(0, this.sel - COLS);
      else if (code === 'ArrowDown') this.sel = Math.min(n - 1, this.sel + COLS);
    }
    if (code === 'Enter' || code === 'NumpadEnter') this.choose();
    else this.draw();
  }

  private choose(): void {
    if (this.screen === 'levels') { const id = this.levels[this.sel]; this.close(); if (id) this.act.select(id); return; }
    if (this.sel === 0) this.close();
    else if (this.sel === 1) { this.close(); this.act.restart(); }
    else if (this.sel === 2) this.show('levels', 0);
    else {
      if (this.sel === 5) this.act.nextLanguage(); else this.act.toggle(this.sel === 3 ? 'music' : 'sfx');
      this.draw();
    }
  }

  private show(screen: Screen, sel: number): void { this.open = true; this.screen = screen; this.sel = sel; this.draw(); }

  close(): void { this.open = false; this.clear(); this.act.resume(); }

  private clear(): void { for (const o of this.objs) o.destroy(); this.objs = []; }

  private draw(): void {
    this.clear();
    this.cursor = undefined;
    const add = <T extends { destroy(): void }>(o: T): T => { this.objs.push(o); return o; };
    add(this.scene.add.rectangle(0, 0, this.W, this.H, 0x000000, 0.75).setOrigin(0).setScrollFactor(0).setDepth(40));
    // The original's menus are boxes of the skin's color, and its menu font is drawn to be read on it.
    const box = this.fonts.boxColor;
    if (box !== undefined) add(this.scene.add.rectangle(24, 64, this.W - 48, this.H - 80, box).setOrigin(0).setScrollFactor(0).setDepth(40.5));
    // The original's menu font; `y` is the top of the line.
    const text = (x: number, y: number, s: string, type: number = TEXT_TYPE.NORMAL) =>
      add(new BitmapText(this.scene, this.fonts, x, y, { kind: 'menu', type, depth: 41, center: true }).setText(s));
    const pick = (i: number) => (i === this.sel ? TEXT_TYPE.SELECTED : TEXT_TYPE.NORMAL);
    text(this.W / 2, 80, t('pause.title'));
    if (this.screen === 'main') {
      const value = (k: StringKey): string => (k === 'pause.music' ? `: ${t(this.act.isOn('music') ? 'on' : 'off')}`
        : k === 'pause.sfx' ? `: ${t(this.act.isOn('sfx') ? 'on' : 'off')}` : k === 'pause.language' ? `: ${t('lang.name')}` : '');
      MAIN.forEach((k, i) => {
        const line = text(this.W / 2, 140 + i * 36, t(k) + value(k), pick(i));
        if (i === this.sel) this.cursor = { x: this.W / 2 - Math.round(line.width / 2) - 22, y: 140 + i * 36 + 8 };
      });
      text(this.W / 2, this.H - 72, t('pause.hint'), TEXT_TYPE.NORMAL);
    } else {
      // The rows shrink to fit every world between the title and the hint (the Lost Levels have thirteen).
      const step = Math.min(36, Math.floor((this.H - 200) / Math.ceil(this.levels.length / COLS)));
      this.levels.forEach((id, i) => {
        const x = this.W / 2 + (i % COLS - (COLS - 1) / 2) * 88, y = 116 + Math.floor(i / COLS) * step;
        const line = text(x, y, levelLabel(id), pick(i));
        if (i === this.sel) add(this.scene.add.rectangle(x, y + 8, line.width + 10, Math.min(28, step)).setStrokeStyle(2, 0xffd23c).setScrollFactor(0).setDepth(41));
      });
      text(this.W / 2, this.H - 72, t('pause.levelHint'), TEXT_TYPE.NORMAL);
    }
  }
}
