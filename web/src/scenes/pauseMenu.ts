/**
 * Pause menu (Phase 3 closing): Resume / Restart level / Level select / music and effects on-off (SoundOptions). Opened with ESC (or P).
 * Pure overlay: the scene stops stepping the simulation while `open` is true.
 */
import Phaser from 'phaser';
import { t, type StringKey } from '../i18n/index.ts';

type Screen = 'main' | 'levels';
const MAIN: StringKey[] = ['pause.resume', 'pause.restart', 'pause.levels', 'pause.music', 'pause.sfx'];
const COLS = 8;

export interface PauseActions { resume(): void; restart(): void; select(level: string): void
  /** State of the two sound switches, and flipping one. */
  /** True while another screen owns the keys (game over). */
  blocked(): boolean;
  isOn(what: 'music' | 'sfx'): boolean; toggle(what: 'music' | 'sfx'): void }

export class PauseMenu {
  open = false;
  private scene: Phaser.Scene;
  private W: number; private H: number;
  private levels: string[];
  private act: PauseActions;
  private screen: Screen = 'main';
  private sel = 0;
  private objs: Phaser.GameObjects.GameObject[] = [];

  constructor(scene: Phaser.Scene, w: number, h: number, levels: string[], act: PauseActions) {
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
    else { this.act.toggle(this.sel === 3 ? 'music' : 'sfx'); this.draw(); }
  }

  private show(screen: Screen, sel: number): void { this.open = true; this.screen = screen; this.sel = sel; this.draw(); }

  close(): void { this.open = false; this.clear(); this.act.resume(); }

  private clear(): void { for (const o of this.objs) o.destroy(); this.objs = []; }

  private draw(): void {
    this.clear();
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { this.objs.push(o); return o; };
    add(this.scene.add.rectangle(0, 0, this.W, this.H, 0x000000, 0.75).setOrigin(0).setScrollFactor(0).setDepth(40));
    const st = (size: number, color = '#fff') => ({ fontFamily: 'monospace', fontSize: `${size}px`, fontStyle: 'bold', color, stroke: '#000', strokeThickness: 3 });
    const text = (x: number, y: number, s: string, size: number, color?: string) =>
      add(this.scene.add.text(x, y, s, st(size, color)).setOrigin(0.5).setScrollFactor(0).setDepth(41));
    text(this.W / 2, 90, t('pause.title'), 30);
    if (this.screen === 'main') {
      const sound = (k: StringKey) => (k === 'pause.music' ? `: ${t(this.act.isOn('music') ? 'on' : 'off')}` : k === 'pause.sfx' ? `: ${t(this.act.isOn('sfx') ? 'on' : 'off')}` : '');
      MAIN.forEach((k, i) => text(this.W / 2, 160 + i * 44, (i === this.sel ? '▶ ' : '  ') + t(k) + sound(k), 20, i === this.sel ? '#ffd23c' : '#fff'));
      text(this.W / 2, this.H - 50, t('pause.hint'), 12, '#bbb');
    } else {
      this.levels.forEach((id, i) => {
        const c = i % COLS, r = Math.floor(i / COLS);
        text(48 + c * 58 + 18, 170 + r * 36, id, 15, i === this.sel ? '#ffd23c' : '#fff');
        if (i === this.sel) add(this.scene.add.rectangle(48 + c * 58 + 18, 170 + r * 36, 54, 28).setStrokeStyle(2, 0xffd23c).setScrollFactor(0).setDepth(41));
      });
      text(this.W / 2, this.H - 50, t('pause.levelHint'), 12, '#bbb');
    }
  }
}
