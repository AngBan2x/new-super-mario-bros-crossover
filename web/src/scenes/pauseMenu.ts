/** Draws the in-game menus (core/pauseMenu.ts) and reads their keys; Esc or P is the pause button, C the special button. */
import Phaser from 'phaser';
import { t, type StringKey } from '../i18n/index.ts';
import { CHEAT_COUNTER, type CheatId } from '../core/cheats.ts';
import { PauseState, type PauseChoices, type PauseKey, type PauseResult } from '../core/pauseMenu.ts';
import { type FontSet } from '../graphics/bitmapText.ts';
import { drawMenuBox } from '../graphics/menuBox.ts';
import type { Atlas } from '../graphics/atlas.ts';
import { drawSkinGrid, type SkinGridView } from '../graphics/skinGrid.ts';
import { DEL, tickAt } from '../core/animTiming.ts';
import type { SkinKind } from '../core/skins.ts';

const KEYS: Record<string, PauseKey> = {
  Escape: 'pause', KeyP: 'pause', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  Enter: 'confirm', NumpadEnter: 'confirm', KeyZ: 'confirm', Space: 'confirm', KeyX: 'cancel', ShiftLeft: 'cancel', ShiftRight: 'cancel', KeyC: 'special',
};

export interface PauseActions {
  /** True while another screen owns the keys (title, game over, black screens). */
  blocked(): boolean;
  resume(): void; restart(): void; quit(): void; fullScreen(): void; select(level: string): void;
  /** A setting changed in a menu. */
  changed(): void;
  sound(name: NonNullable<PauseResult['sfx']>): void;
  /** Loads the sheets the previews of a skin grid need, then calls `ready`. */
  loadPreviews(kind: SkinKind, skins: readonly number[], ready: () => void): void;
  /** What one cell of a skin grid shows, once loaded. */
  preview(kind: SkinKind, skin: number): HTMLCanvasElement | undefined;
}

export class PauseMenu {
  private state: PauseState;
  private objs: { destroy(): void }[] = [];
  private box?: Phaser.GameObjects.Container;
  private boxCursor?: { x: number; y: number };
  private grid?: SkinGridView;
  private gridFrame = 0;
  private time = 0;
  private choices: PauseChoices;
  private scene: Phaser.Scene; private atlas: Atlas; private fonts: FontSet;
  private W: number; private H: number;
  private act: PauseActions;

  constructor(scene: Phaser.Scene, atlas: Atlas, fonts: FontSet, w: number, h: number, choices: PauseChoices, onTitle: () => boolean, here: () => string, act: PauseActions, kept?: PauseState) {
    this.scene = scene; this.atlas = atlas; this.fonts = fonts; this.W = w; this.H = h; this.act = act;
    this.choices = choices;
    this.state = kept ?? new PauseState(choices, onTitle, Math.random, here);
    const kb = scene.input.keyboard!;
    const onKey = (e: KeyboardEvent): void => { if (!e.repeat) this.onKey(e.code); };
    kb.on('keydown', onKey);
    scene.events.once('shutdown', () => { kb.off('keydown', onKey); this.clear(); });
  }

  get open(): boolean { return this.state.open; }
  get freezesWorld(): boolean { return this.state.freezesWorld; }
  /** The open menus, to hand over to the next scene when the title demo starts over under them. */
  get kept(): PauseState | undefined { return this.open ? this.state : undefined; }

  /** Where the mushroom cursor goes (MenuBox SELECTOR), once the box has grown. */
  get cursor(): { x: number; y: number } | undefined {
    return this.open && this.state.boxScale >= 1 ? this.boxCursor : undefined;
  }

  /** Grows the box; called every frame. */
  step(dt: number): void {
    if (!this.open) return;
    this.state.step(dt);
    this.box?.setScale(Math.max(0.01, this.state.boxScale));
    this.time += dt * 1000;
    const frame = tickAt(this.time, DEL.SLOWEST) % 6;
    if (this.grid && frame !== this.gridFrame) this.grid.redraw(this.gridFrame = frame);
  }

  /** The title's "options": the options menus without the pause page. */
  openOptions(): void { this.state.openOptions(); this.draw(); }

  /** Draws the open menu again (the skin under it changed). */
  redraw(): void { this.draw(); this.loadGridPreviews(); }

  private loadGridPreviews(): void {
    const g = this.state.grid;
    if (g) this.act.loadPreviews(g.kind, g.items, () => { if (this.state.grid === g) this.draw(); });
  }

  private onKey(code: string): void {
    const key = KEYS[code];
    if (!key || (!this.state.open && this.act.blocked())) return;
    const r = this.state.press(key);
    if (!r) return;
    if (r.sfx) this.act.sound(r.sfx);
    if (r.changed) this.act.changed();
    if (r.action === 'fullscreen') this.act.fullScreen();
    this.draw();
    this.loadGridPreviews();
    if (r.action === 'resume' || r.action === 'closed') this.act.resume();
    else if (r.action === 'restart') this.act.restart();
    else if (r.action === 'quit') this.act.quit();
    else if (r.action === 'goToLevel') this.act.select(r.level!);
  }

  private clear(): void {
    for (const o of this.objs) o.destroy();
    this.box?.destroy();
    this.objs = []; this.box = undefined; this.boxCursor = undefined; this.grid = undefined;
  }

  private draw(): void {
    this.clear();
    if (!this.open) return;
    if (this.state.grid) {
      const g = this.state.grid;
      this.grid = drawSkinGrid(this.scene, this.atlas, this.fonts, { w: this.W, h: this.H }, g, this.choices, (n) => this.act.preview(g.kind, n), this.gridFrame);
      this.box = this.grid.box.setScale(Math.max(0.01, this.state.boxScale));
      return;
    }
    const m = this.state.message;
    const view = drawMenuBox(this.scene, this.atlas, this.fonts, { w: this.W, h: this.H }, this.state.lines, this.state.cursor, m && this.messageText(m), this.state.scrollTop());
    this.box = view.box.setScale(Math.max(0.01, this.state.boxScale)); this.boxCursor = view.cursor;
  }

  /** The question, or what unlocks the cheat (with how far along it is, MessageBoxMessages). */
  private messageText(m: NonNullable<PauseState['message']>): string {
    if (m === 'quit') return t('menu.quitConfirm');
    if (m === 'noMapSkin') return t('menu.noMapSkin');
    const counted = CHEAT_COUNTER[m.slice('lock.'.length) as CheatId];
    return t(m as StringKey, counted ? { count: String(this.choices.progress[counted]) } : {});
  }
}
