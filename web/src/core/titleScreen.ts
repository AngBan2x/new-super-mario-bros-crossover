/**
 * Title screen state. AS3: level/TitleLevel (version text, blinking prompt) and messageBoxes/StartMenu + MenuBox.
 * The original's menu also has "links", which is not ported (external websites).
 */
import type { Sfx } from './sfx.ts';
import { NewGameMenu, type MenuKey, type MenuLine, type NewGameChoices } from './newGameMenu.ts';
import { DEFAULT_RULES } from './rules.ts';

export const START_ITEMS = ['newGame', 'loadGame', 'options'] as const;
export type StartItem = (typeof START_ITEMS)[number];
/** Load game arrives in 6G. */
export const AVAILABLE: ReadonlySet<StartItem> = new Set(['newGame', 'options']);

/** MARIO_WAIT_TMR_DEL and clickScreenTxtTmr (seconds). */
export const TITLE_WAIT = 5;
const BLINK = 0.5;
/** MessageBox.SCALE_INC: the box grows from nothing at this scale per second. */
const GROW_RATE = 7;
export function boxScale(opened: number): number { return Math.min(1, opened * GROW_RATE); }

export type TitleKey = MenuKey;
export interface TitleResult { sfx?: Sfx; choice?: StartItem; fullscreen?: boolean; changed?: boolean; openOptions?: boolean }

export class TitleScreen {
  private time = 0;
  private opened = 0;
  private chosen = false;
  menuOpen = false;
  private startCursor = 0;
  /** The "new game" menus, while they replace the start menu. */
  private options?: NewGameMenu;
  private choices: NewGameChoices;

  constructor(choices: NewGameChoices = { pack: 'Smb', difficulty: 'normal', rules: { ...DEFAULT_RULES } }) { this.choices = choices; }

  get cursor(): number { return this.options?.cursor ?? this.startCursor; }

  /** What the open box lists. */
  get lines(): MenuLine[] { return this.options?.lines ?? START_ITEMS.map((id) => ({ id, disabled: !AVAILABLE.has(id) })); }

  step(dt: number): void { this.time += dt; if (this.menuOpen) this.opened += dt; }

  /** Seconds since the level started. */
  get elapsed(): number { return this.time; }

  get prompt(): boolean { return !this.menuOpen && this.time >= TITLE_WAIT && Math.floor((this.time - TITLE_WAIT) / BLINK) % 2 === 1; }

  /** The first prompt hides the version text, which never comes back. */
  get version(): boolean { return this.time < TITLE_WAIT + BLINK; }

  /** 0..1 */
  get boxScale(): number { return boxScale(this.opened); }

  press(key: TitleKey): TitleResult | null {
    if (this.chosen) return null;
    // ButtonManager: any key (or a click) on the title opens the menu.
    if (!this.menuOpen) { this.menuOpen = true; this.opened = 0; this.startCursor = 0; this.options = undefined; return null; }
    if (this.boxScale < 1) return null;
    return this.options ? this.pressOptions(this.options, key) : this.pressStart(key);
  }

  /** The options over the start menu were closed: its box appears anew, and every box grows. */
  optionsClosed(): void { this.opened = 0; }

  private pressStart(key: TitleKey): TitleResult | null {
    const n = START_ITEMS.length;
    if (key === 'up' || key === 'down') { this.startCursor = (this.startCursor + (key === 'up' ? n - 1 : 1)) % n; return { sfx: 'fireball' }; }
    if (key === 'cancel') { this.menuOpen = false; return {}; }
    if (key !== 'confirm') return null;
    if (START_ITEMS[this.startCursor] === 'options') return { sfx: 'coin', openOptions: true };
    if (START_ITEMS[this.startCursor] !== 'newGame') return null;
    this.options = new NewGameMenu(this.choices); this.opened = 0;
    return { sfx: 'coin' };
  }

  private pressOptions(menu: NewGameMenu, key: TitleKey): TitleResult | null {
    const page = menu.page;
    const r = menu.press(key);
    if (!r) return null;
    if (menu.page !== page) this.opened = 0; // another box grows
    if (r.action === 'close') { this.options = undefined; this.opened = 0; return { sfx: r.sfx }; }
    if (r.action === 'start') { this.chosen = true; return { sfx: r.sfx, choice: 'newGame' }; }
    if (r.action === 'fullscreen') return { sfx: r.sfx, fullscreen: true };
    return { sfx: r.sfx, changed: key !== 'up' && key !== 'down' && menu.page === page };
  }
}
