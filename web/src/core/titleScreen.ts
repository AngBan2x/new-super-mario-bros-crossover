/**
 * Title screen state. AS3: level/TitleLevel (version text, blinking prompt) and messageBoxes/StartMenu + MenuBox.
 * The original's menu also has "links", which is not ported (external websites).
 */
import type { Sfx } from './sfx.ts';

export const START_ITEMS = ['newGame', 'loadGame', 'options'] as const;
export type StartItem = (typeof START_ITEMS)[number];
/** Load game arrives in 6G and options in 6E. */
export const AVAILABLE: ReadonlySet<StartItem> = new Set(['newGame']);

/** MARIO_WAIT_TMR_DEL and clickScreenTxtTmr (seconds). */
export const TITLE_WAIT = 5;
const BLINK = 0.5;
/** MessageBox.SCALE_INC: the box grows from nothing at this scale per second. */
const GROW_RATE = 7;

export type TitleKey = 'up' | 'down' | 'confirm' | 'cancel' | 'other';

export class TitleScreen {
  private time = 0;
  private opened = 0;
  private chosen = false;
  menuOpen = false;
  cursor = 0;

  step(dt: number): void { this.time += dt; if (this.menuOpen) this.opened += dt; }

  /** Seconds since the level started. */
  get elapsed(): number { return this.time; }

  get prompt(): boolean { return !this.menuOpen && this.time >= TITLE_WAIT && Math.floor((this.time - TITLE_WAIT) / BLINK) % 2 === 1; }

  /** The first prompt hides the version text, which never comes back. */
  get version(): boolean { return this.time < TITLE_WAIT + BLINK; }

  /** 0..1 */
  get boxScale(): number { return Math.min(1, this.opened * GROW_RATE); }

  press(key: TitleKey): { sfx?: Sfx; choice?: StartItem } | null {
    if (this.chosen) return null;
    // ButtonManager: any key (or a click) on the title opens the menu.
    if (!this.menuOpen) { this.menuOpen = true; this.opened = 0; this.cursor = 0; return null; }
    if (this.boxScale < 1) return null;
    const n = START_ITEMS.length;
    if (key === 'up' || key === 'down') { this.cursor = (this.cursor + (key === 'up' ? n - 1 : 1)) % n; return { sfx: 'fireball' }; }
    if (key === 'cancel') { this.menuOpen = false; return {}; }
    const item = START_ITEMS[this.cursor]!;
    if (key !== 'confirm' || !AVAILABLE.has(item)) return null;
    this.chosen = true;
    return { sfx: 'coin', choice: item };
  }
}
