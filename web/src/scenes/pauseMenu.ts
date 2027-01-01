/**
 * Draws the in-game menus (core/pauseMenu.ts) and reads their keys; Esc or P is the pause button, C the special button. The level list is still the
 * port's own grid (the original's LevelSelectMenu arrives with the cheats). The simulation stops while `open`.
 */
import Phaser from 'phaser';
import { t } from '../i18n/index.ts';
import { levelLabel } from '../core/names.ts';
import { PauseState, type PauseChoices, type PauseKey, type PauseResult } from '../core/pauseMenu.ts';
import { BitmapText, TEXT_TYPE, type FontSet } from '../graphics/bitmapText.ts';
import { drawMenuBox } from '../graphics/menuBox.ts';
import type { Atlas } from '../graphics/atlas.ts';
import { drawSkinGrid, type SkinGridView } from '../graphics/skinGrid.ts';
import { DEL, tickAt } from '../core/animTiming.ts';
import type { SkinKind } from '../core/skins.ts';

/** One world per row in the level list. */
const COLS = 4;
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
  /** Index in the level list, while it is shown. */
  private level: number | undefined;
  private objs: { destroy(): void }[] = [];
  private box?: Phaser.GameObjects.Container;
  private boxCursor?: { x: number; y: number };
  private grid?: SkinGridView;
  private gridFrame = 0;
  private time = 0;
  private choices: PauseChoices;
  private scene: Phaser.Scene; private atlas: Atlas; private fonts: FontSet;
  private W: number; private H: number;
  private levels: string[];
  private act: PauseActions;

  constructor(scene: Phaser.Scene, atlas: Atlas, fonts: FontSet, w: number, h: number, levels: string[], choices: PauseChoices, onTitle: () => boolean, act: PauseActions, kept?: PauseState) {
    this.scene = scene; this.atlas = atlas; this.fonts = fonts; this.W = w; this.H = h; this.levels = levels; this.act = act;
    this.choices = choices;
    this.state = kept ?? new PauseState(choices, onTitle);
    const kb = scene.input.keyboard!;
    const onKey = (e: KeyboardEvent): void => { if (!e.repeat) this.onKey(e.code); };
    kb.on('keydown', onKey);
    scene.events.once('shutdown', () => { kb.off('keydown', onKey); this.clear(); });
  }

  get open(): boolean { return this.state.open; }
  get freezesWorld(): boolean { return this.state.freezesWorld; }
  /** The open menus, to hand over to the next scene when the title demo starts over under them. */
  get kept(): PauseState | undefined { return this.open ? this.state : undefined; }

  /** Where the mushroom cursor goes (MenuBox SELECTOR), once the box has grown. Undefined on the level grid. */
  get cursor(): { x: number; y: number } | undefined {
    return this.open && this.level === undefined && this.state.boxScale >= 1 ? this.boxCursor : undefined;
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
    if (this.level !== undefined) { this.onLevelKey(key); return; }
    const r = this.state.press(key);
    if (!r) return;
    if (r.sfx) this.act.sound(r.sfx);
    if (r.changed) this.act.changed();
    if (r.action === 'fullscreen') this.act.fullScreen();
    if (r.action === 'levels') this.level = 0;
    this.draw();
    this.loadGridPreviews();
    if (r.action === 'resume' || r.action === 'closed') this.act.resume();
    else if (r.action === 'restart') this.act.restart();
    else if (r.action === 'quit') this.act.quit();
  }

  private onLevelKey(key: PauseKey): void {
    const n = this.levels.length, i = this.level!;
    if (key === 'pause' || key === 'cancel') { this.level = undefined; this.act.sound('hitCeiling'); }
    else if (key === 'left') this.level = (i + n - 1) % n;
    else if (key === 'right') this.level = (i + 1) % n;
    else if (key === 'up') this.level = Math.max(0, i - COLS);
    else if (key === 'down') this.level = Math.min(n - 1, i + COLS);
    else if (key === 'confirm') { const id = this.levels[i]; if (id) this.act.select(id); return; }
    this.draw();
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
    if (this.level === undefined) {
      const view = drawMenuBox(this.scene, this.atlas, this.fonts, { w: this.W, h: this.H }, this.state.lines, this.state.cursor,
        this.state.message ? t(this.state.message === 'quit' ? 'menu.quitConfirm' : 'menu.noMapSkin') : undefined);
      this.box = view.box.setScale(Math.max(0.01, this.state.boxScale)); this.boxCursor = view.cursor;
      return;
    }
    const add = <T extends { destroy(): void }>(o: T): T => { this.objs.push(o); return o; };
    add(this.scene.add.rectangle(0, 0, this.W, this.H, 0x000000, 0.75).setOrigin(0).setScrollFactor(0).setDepth(40));
    const color = this.fonts.boxColor;
    if (color !== undefined) add(this.scene.add.rectangle(24, 64, this.W - 48, this.H - 80, color).setOrigin(0).setScrollFactor(0).setDepth(40.5));
    const text = (x: number, y: number, s: string, type: number = TEXT_TYPE.NORMAL) =>
      add(new BitmapText(this.scene, this.fonts, x, y, { kind: 'menu', type, depth: 41, center: true }).setText(s));
    text(this.W / 2, 80, t('menu.levelSelect'));
    // The rows shrink to fit every world between the title and the hint (the Lost Levels have thirteen).
    const step = Math.min(36, Math.floor((this.H - 200) / Math.ceil(this.levels.length / COLS)));
    this.levels.forEach((id, i) => {
      const x = this.W / 2 + (i % COLS - (COLS - 1) / 2) * 88, y = 116 + Math.floor(i / COLS) * step;
      const line = text(x, y, levelLabel(id), i === this.level ? TEXT_TYPE.SELECTED : TEXT_TYPE.NORMAL);
      if (i === this.level) add(this.scene.add.rectangle(x, y + 8, line.width + 10, Math.min(28, step)).setStrokeStyle(2, 0xffd23c).setScrollFactor(0).setDepth(41));
    });
    text(this.W / 2, this.H - 72, t('pause.levelHint'));
  }
}
