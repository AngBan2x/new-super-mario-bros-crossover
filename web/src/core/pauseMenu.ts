/**
 * The in-game menus. AS3: messageBoxes/PauseMenu, OptionsMenu, GeneralOptions, SoundOptions and the quit confirmation
 * (PlainMessageMenuBox). Jump or right takes the next value, left the previous one, attack goes back and the pause button
 * closes from anywhere. Restart level, frame rate, frameskip, left wall and language are additions of the port.
 * Lines of what is not ported yet are greyed out.
 */
import { boxScale } from './titleScreen.ts';
import { FPS_OPTIONS, COIN_SOUNDS, type CoinSound } from './settings.ts';
import type { MenuKey, MenuLine } from './newGameMenu.ts';
import type { Lang } from '../i18n/index.ts';
import type { Sfx } from './sfx.ts';

export interface PauseChoices { sfx: boolean; music: boolean; coinSound: CoinSound; fps: number; frameskip: boolean; leftWall: boolean; lang: Lang }
export type PauseKey = MenuKey | 'pause';
export interface PauseResult { sfx?: Sfx; changed?: boolean; previewCoin?: boolean; action?: 'resume' | 'restart' | 'levels' | 'quit' | 'fullscreen' }
type Page = 'pause' | 'options' | 'general' | 'sound' | 'quit';

/** The line of the parent page that opens each page. */
const PARENT: Record<Exclude<Page, 'pause'>, [Page, string]> = {
  options: ['pause', 'options'], general: ['options', 'general'], sound: ['options', 'sound'], quit: ['pause', 'quit'],
};
const step = <T>(list: readonly T[], v: T, dir: number): T => list[(list.indexOf(v) + dir + list.length) % list.length]!;
const onOff = (v: boolean): string => (v ? 'on' : 'off');
const off = (...ids: string[]): MenuLine[] => ids.map((id) => ({ id, disabled: true }));

export class PauseState {
  open = false;
  page: Page = 'pause';
  cursor = 0;
  /** PauseMenu.lastIndex. */
  private lastPauseLine = 0;
  private opened = 0;
  private choices: PauseChoices;

  constructor(choices: PauseChoices) { this.choices = choices; }

  /** Question shown above the lines. */
  get message(): 'quit' | undefined { return this.page === 'quit' ? 'quit' : undefined; }
  /** Every box grows when it appears; keys wait for it. */
  get boxScale(): number { return boxScale(this.opened); }
  step(dt: number): void { this.opened += dt; }

  get lines(): MenuLine[] {
    const c = this.choices;
    switch (this.page) {
      case 'pause': return [{ id: 'resume' }, ...off('loadSave'), { id: 'options' }, ...off('links'), { id: 'levelSelect' }, { id: 'restart' }, { id: 'quit' }];
      case 'options': return [...off('setButtons'), { id: 'general' }, { id: 'sound' }, ...off('skins', 'cheats'), { id: 'back' }];
      case 'general': return [
        { id: 'fullScreen' }, { id: 'leftWall', value: onOff(c.leftWall) }, { id: 'frameRate', value: String(c.fps) },
        { id: 'frameskip', value: onOff(c.frameskip) }, { id: 'language', value: c.lang },
        ...off('disableCharacters', 'classicSpecial', 'tutorials', 'cheatNotify', 'gameBoyFilter'), { id: 'back' },
      ];
      case 'sound': return [
        { id: 'sfx', value: onOff(c.sfx) }, { id: 'music', value: onOff(c.music) },
        { id: 'musicType', value: 'character', disabled: true }, { id: 'musicSet', value: 'character', disabled: true },
        { id: 'coinSound', value: c.coinSound }, { id: 'back' },
      ];
      case 'quit': return [{ id: 'cancel' }, { id: 'okay' }];
    }
  }

  press(key: PauseKey): PauseResult | null {
    if (key === 'pause') {
      if (this.open) return this.close();
      this.open = true; this.page = 'pause'; this.cursor = this.lastPauseLine; this.opened = 0;
      return {}; // the scene plays the pause sound
    }
    if (!this.open || this.boxScale < 1 || key === 'other') return null;
    const n = this.lines.length;
    if (key === 'up' || key === 'down') {
      this.cursor = (this.cursor + (key === 'up' ? n - 1 : 1)) % n;
      if (this.page === 'pause') this.lastPauseLine = this.cursor;
      return { sfx: 'fireball' };
    }
    if (key === 'cancel') return this.page === 'pause' ? this.close() : this.back('hitCeiling');
    const line = this.lines[this.cursor]!;
    if (line.disabled) return null;
    if (line.value !== undefined) {
      this.change(line.id, key === 'left' ? -1 : 1);
      return { sfx: 'coin', changed: true, previewCoin: line.id === 'coinSound' }; // addition of the port: otherwise the setting cannot be heard from the menu
    }
    if (key !== 'confirm') return null;
    switch (line.id) {
      case 'options': case 'general': case 'sound': case 'quit': return this.show(line.id, 0, 'coin');
      case 'back': case 'cancel': return this.back('hitCeiling');
      case 'resume': return this.close();
      case 'restart': return this.close('restart');
      case 'okay': return this.close('quit');
      case 'levelSelect': return { sfx: 'coin', action: 'levels' };
      default: return { sfx: 'coin', action: 'fullscreen' };
    }
  }

  private close(action: PauseResult['action'] = 'resume'): PauseResult { this.open = false; return { action }; }

  private show(page: Page, cursor: number, sfx: Sfx): PauseResult {
    this.page = page; this.cursor = cursor; this.opened = 0;
    return { sfx };
  }

  private back(sfx: Sfx): PauseResult {
    const [parent, id] = PARENT[this.page as Exclude<Page, 'pause'>];
    this.page = parent;
    return this.show(parent, this.lines.findIndex((l) => l.id === id), sfx);
  }

  private change(id: string, dir: number): void {
    const c = this.choices;
    if (id === 'leftWall') c.leftWall = !c.leftWall;
    else if (id === 'frameRate') c.fps = step<number>(FPS_OPTIONS, c.fps, dir);
    else if (id === 'frameskip') c.frameskip = !c.frameskip;
    else if (id === 'language') c.lang = c.lang === 'en' ? 'es' : 'en';
    else if (id === 'sfx') c.sfx = !c.sfx;
    else if (id === 'music') c.music = !c.music;
    else if (id === 'coinSound') c.coinSound = step(COIN_SOUNDS, c.coinSound, dir);
  }
}
