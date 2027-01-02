/**
 * The in-game menus. AS3: messageBoxes/PauseMenu, OptionsMenu, GeneralOptions, SoundOptions and the quit confirmation
 * (PlainMessageMenuBox). Jump or right takes the next value, left the previous one, attack goes back and the pause button
 * closes from anywhere. Restart level, frame rate, frameskip and language are additions of the port.
 * The skin menus are GraphicsOptions, DisableSkinsMenu and the preview grids. Lines of what is not ported yet are greyed out.
 */
import { boxScale } from './titleScreen.ts';
import { FPS_OPTIONS, COIN_SOUNDS, type CoinSound } from './settings.ts';
import type { MenuKey, MenuLine } from './newGameMenu.ts';
import type { Lang } from '../i18n/index.ts';
import type { Sfx } from './sfx.ts';
import { GridState } from './gridMenu.ts';
import { CHEAT_IDS, NOT_PORTED, isUnlocked, konami, unlockAll, type CheatId, type Cheats, type Progress } from './cheats.ts';
import { DIFFICULTIES, PACKS, type Pack } from './settings.ts';
import type { Difficulty } from './levelParser.ts';
import { levelLabel } from './names.ts';
import { CHAR_ORDER, MAP_ORDER, RANDOM_SKIN, USE_MAP_SKIN, applyPreset, enabledSkins, nextSkinSetting, randomEnabled, skinName, toggleSkin, validSkins,
  type SkinChoices, type SkinKind, type SkinPreset } from './skins.ts';

export interface PauseChoices extends SkinChoices { sfx: boolean; music: boolean; coinSound: CoinSound; fps: number; frameskip: boolean; classicScroll: boolean; lang: Lang; cheatNotify: boolean; cheats: Cheats; progress: Progress; pack: Pack; difficulty: Difficulty }
/** `special`: the original's special button (a random skin in the grids). */
export type PauseKey = MenuKey | 'pause' | 'special';
/** MapSkinMenu / CharacterSkinMenu: `disable` shows every skin, to hide or show them. */
export interface SkinGrid { kind: SkinKind; disable: boolean; items: number[]; state: GridState }
/** Grid cells per row and rows on screen, from the preview sizes (GridMenuBox.setUpText). */
export const GRID_LAYOUT: Record<SkinKind, { itemW: number; itemH: number; gap: number; perRow: number; visible: number }> = {
  map: { itemW: 68, itemH: 68, gap: 8, perRow: 5, visible: 3 },
  char: { itemW: 56, itemH: 76, gap: 4, perRow: 7, visible: 3 },
};
export interface PauseResult { sfx?: Sfx; changed?: boolean; action?: 'resume' | 'restart' | 'goToLevel' | 'quit' | 'fullscreen' | 'closed'; level?: string }
type Page = 'pause' | 'options' | 'general' | 'sound' | 'quit' | 'skins' | 'disable' | 'noMapSkin' | 'grid' | 'cheats' | 'locked' | 'levels';

/** The line of the parent page that opens each page. */
const PARENT: Record<Exclude<Page, 'pause' | 'grid'>, [Page, string]> = {
  options: ['pause', 'options'], general: ['options', 'general'], sound: ['options', 'sound'], quit: ['pause', 'quit'],
  skins: ['options', 'skins'], disable: ['skins', 'disableSkins'], noMapSkin: ['skins', 'changeMapSkin'], cheats: ['options', 'cheats'], locked: ['cheats', ''], levels: ['pause', 'levelSelect'],
};
/** MenuBox.numItemsThatFitOnScreen: longer menus scroll. */
export const MENU_ROWS = 9;
/** LevelSelectMenu: worldNumberMax of each map set. */
const WORLDS: Record<Pack, number> = { Smb: 8, Special: 8, LostLevels: 13 };
const LEVELS_PER_WORLD = 4;
const PRESETS: Record<string, SkinPreset> = { enableAll: 'all', only8bit: '8bit', only16bit: '16bit', onlyGb: 'gb', classic: 'classic', classic16: 'classic16', onlySharp: 'sharp', onlyAtari: 'atari' };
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

  grid?: SkinGrid;
  /** Opened from the title's start menu: there is no pause page to go back to. */
  private fromTitle = false;
  /** Character skin when its grid was opened. */
  private initialSkin = 0;
  private onTitle: () => boolean;
  private rng: () => number;
  private here: () => string;
  /** Position in the cheat code while it is being entered. */
  private code?: number;
  /** The locked cheat whose conditions are shown. */
  private lockedId: CheatId = 'levelSelect';
  private target = { pack: 'Smb' as Pack, difficulty: 'normal' as Difficulty, world: 1, level: 1 };

  constructor(choices: PauseChoices, onTitle: () => boolean = () => false, rng: () => number = Math.random, here: () => string = () => '1-1') { this.choices = choices; this.onTitle = onTitle; this.rng = rng; this.here = here; }

  /** First line shown of each page, moved only when the cursor would leave the window. */
  private tops = new Map<Page, number>();
  scrollTop(): number {
    const max = Math.max(0, this.lines.length - MENU_ROWS);
    const top = Math.min(max, Math.max(this.cursor - MENU_ROWS + 1, Math.min(this.cursor, this.tops.get(this.page) ?? 0)));
    this.tops.set(this.page, top);
    return top;
  }

  get enteringCode(): boolean { return this.code !== undefined; }

  /** The menus stop the game; the title screen's options do not stop its demo (AS3: only pauseGame does). */
  get freezesWorld(): boolean { return this.open && !this.fromTitle; }

  openOptions(): void { this.open = true; this.fromTitle = true; this.grid = undefined; this.page = 'options'; this.cursor = 1; this.opened = 0; }

  /** Question shown above the lines. */
  get message(): 'quit' | 'noMapSkin' | `lock.${CheatId}` | undefined {
    if (this.page === 'locked') return `lock.${this.lockedId}`;
    return this.page === 'quit' || this.page === 'noMapSkin' ? this.page : undefined;
  }
  /** Every box grows when it appears; keys wait for it. */
  get boxScale(): number { return boxScale(this.opened); }
  step(dt: number): void { this.opened += dt; }

  get lines(): MenuLine[] {
    const c = this.choices;
    switch (this.page) {
      case 'pause': return [{ id: 'resume' }, ...off('loadSave'), { id: 'options' }, ...off('links'), ...(isUnlocked(c.cheats, 'levelSelect') ? [{ id: 'levelSelect' }] : []), { id: 'restart' }, { id: 'quit' }];
      case 'options': return [...off('setButtons'), { id: 'general' }, { id: 'sound' }, { id: 'skins' }, { id: 'cheats' }, { id: 'back' }];
      case 'general': return [
        { id: 'fullScreen' }, { id: 'frameRate', value: String(c.fps) },
        { id: 'frameskip', value: onOff(c.frameskip) }, { id: 'language', value: c.lang },
        ...off('disableCharacters', 'classicSpecial', 'tutorials'), { id: 'cheatNotify', value: onOff(c.cheatNotify) }, ...off('gameBoyFilter'), { id: 'back' },
      ];
      case 'sound': return [
        { id: 'sfx', value: onOff(c.sfx) }, { id: 'music', value: onOff(c.music) },
        { id: 'musicType', value: 'character', disabled: true }, { id: 'musicSet', value: 'character', disabled: true },
        { id: 'coinSound', value: c.coinSound }, { id: 'back' },
      ];
      case 'quit': return [{ id: 'cancel' }, { id: 'okay' }];
      case 'skins': return [
        ...(!this.onTitle() && enabledSkins(c, 'char').length > 1 ? [{ id: 'changeCharSkin' }] : []),
        ...(enabledSkins(c, 'map').length > 1 ? [{ id: 'changeMapSkin' }] : []),
        { id: 'disableSkins' }, { id: 'randomMapSkin', value: onOff(c.randomMapSkin) },
        this.skinLine('enemySkin', c.enemySkin), this.skinLine('interfaceSkin', c.interfaceSkin), { id: 'back' },
      ];
      case 'disable': return ['disableCharSkins', 'disableMapSkins', ...Object.keys(PRESETS), 'back'].map((id) => ({ id }));
      case 'noMapSkin': case 'locked': return [{ id: 'okay' }];
      case 'cheats': {
        const lines = CHEAT_IDS.filter((id) => id !== 'levelSelect' || !isUnlocked(c.cheats, id)).map((id): MenuLine => {
          if (!isUnlocked(c.cheats, id)) return { id, hidden: true };
          return { id, value: onOff(id === 'classicScroll' ? c.classicScroll : c.cheats.on[id] === true), disabled: NOT_PORTED.has(id) };
        });
        const allUnlocked = CHEAT_IDS.every((id) => isUnlocked(c.cheats, id));
        return [...lines, ...(allUnlocked ? [] : [{ id: 'enterCode' }]), { id: 'back' }];
      }
      case 'levels': {
        const t = this.target;
        return [
          { id: 'mapPack', value: t.pack }, { id: 'mapDifficulty', value: t.difficulty },
          { id: 'worldNumber', value: levelLabel(`${t.world}-1`).split('-')[0]!, literal: true }, { id: 'levelNumber', value: String(t.level) },
          { id: 'goToWorld', value: levelLabel(`${t.world}-${t.level}`), literal: true }, { id: 'backToMain' },
        ];
      }
      case 'grid': return [];
    }
  }

  private skinLine(id: string, v: number): MenuLine {
    if (v === RANDOM_SKIN) return { id, value: 'random' };
    return v === USE_MAP_SKIN ? { id, value: 'mapSkin' } : { id, value: skinName(v), literal: true };
  }

  press(key: PauseKey): PauseResult | null {
    if (this.open && this.code !== undefined) return this.enterCode(key); // every button is part of the code
    if (key === 'pause') {
      if (this.open) { this.revert(); return this.close(this.fromTitle ? 'closed' : 'resume'); }
      this.open = true; this.fromTitle = false; this.grid = undefined; this.code = undefined; this.page = 'pause'; this.cursor = this.lastPauseLine; this.opened = 0;
      return {}; // the scene plays the pause sound
    }
    if (!this.open || this.boxScale < 1 || key === 'other') return null;
    if (this.grid) return this.pressGrid(this.grid, key);
    if (key === 'special') return null;
    const n = this.lines.length;
    if (key === 'up' || key === 'down') {
      this.cursor = (this.cursor + (key === 'up' ? n - 1 : 1)) % n;
      if (this.page === 'pause') this.lastPauseLine = this.cursor;
      return { sfx: 'fireball' };
    }
    if (key === 'cancel') return this.page === 'pause' ? this.close() : this.fromTitle && this.page === 'options' ? this.closedToTitle('hitCeiling') : this.back('hitCeiling');
    const line = this.lines[this.cursor]!;
    if (line.disabled) return null;
    if (line.hidden) {
      if (key !== 'confirm') return null;
      this.lockedId = line.id as CheatId;
      return this.show('locked', 0, 'coin');
    }
    if (line.value !== undefined && line.id !== 'goToWorld') {
      this.change(line.id, key === 'left' ? -1 : 1);
      return { sfx: 'coin', changed: true };
    }
    if (key !== 'confirm') return null;
    switch (line.id) {
      case 'options': case 'general': case 'sound': case 'quit': case 'skins': case 'cheats': return this.show(line.id, 0, 'coin');
      case 'enterCode': this.code = 0; return { sfx: 'coin' };
      case 'backToMain': return this.back('hitCeiling');
      case 'disableSkins': return this.show('disable', 0, 'coin');
      case 'changeCharSkin': return this.openGrid('char', false);
      case 'changeMapSkin': return this.choices.randomMapSkin ? this.show('noMapSkin', 0, 'coin') : this.openGrid('map', false);
      case 'disableCharSkins': return this.openGrid('char', true);
      case 'disableMapSkins': return this.openGrid('map', true);
      case 'back': case 'cancel': return this.fromTitle && this.page === 'options' ? this.closedToTitle('hitCeiling') : this.back('hitCeiling');
      case 'resume': return this.close();
      case 'restart': return this.close('restart');
      case 'okay': return this.page === 'noMapSkin' ? this.back('coin') : this.page === 'locked' ? this.leaveLocked() : this.close('quit');
      case 'levelSelect': return this.openLevels();
      case 'goToWorld': {
        const t = this.target;
        this.choices.pack = t.pack; this.choices.difficulty = t.difficulty;
        this.open = false;
        return { action: 'goToLevel', level: `${t.world}-${t.level}`, changed: true };
      }
      case 'fullScreen': return { sfx: 'coin', action: 'fullscreen' };
      default: {
        const preset = PRESETS[line.id];
        if (!preset) return null;
        applyPreset(this.choices, preset); this.keepShown();
        return { sfx: 'coin', changed: true };
      }
    }
  }

  private openLevels(): PauseResult {
    const [world, level] = this.here().split('-').map(Number) as [number, number];
    this.target = { pack: this.choices.pack, difficulty: this.choices.difficulty, world: Math.min(world, WORLDS[this.choices.pack]), level };
    return this.show('levels', 0, 'coin');
  }

  private leaveLocked(): PauseResult { return this.show('cheats', this.cursorOf('cheats', this.lockedId), 'coin'); }

  private cursorOf(page: Page, id: string): number { this.page = page; return this.lines.findIndex((l) => l.id === id); }

  private enterCode(key: PauseKey): PauseResult | null {
    const r = konami(this.code!, key);
    if (r.state === 'entering') { this.code = r.index; return {}; }
    this.code = undefined;
    if (r.state === 'wrong') return { sfx: 'hitCeiling' };
    unlockAll(this.choices.cheats);
    this.show('cheats', 0, 'coin');
    return { sfx: 'newLife', changed: true };
  }

  private closedToTitle(sfx: Sfx): PauseResult { this.open = false; return { sfx, action: 'closed' }; }

  private openGrid(kind: SkinKind, disable: boolean): PauseResult {
    const c = this.choices, items = disable ? [...(kind === 'map' ? MAP_ORDER : CHAR_ORDER)] : enabledSkins(c, kind);
    const layout = GRID_LAYOUT[kind], current = kind === 'map' ? c.mapSkin : c.charSkin;
    this.initialSkin = c.charSkin;
    this.grid = { kind, disable, items, state: new GridState(items.length, layout.perRow, layout.visible, items.indexOf(current)) };
    this.page = 'grid'; this.opened = 0;
    return { sfx: 'coin' };
  }

  /** CharacterSkinMenu shows each skin on Mario as the cursor passes: leaving without choosing puts the old one back. */
  private revert(): void { if (this.grid?.kind === 'char' && !this.grid.disable) this.choices.charSkin = this.initialSkin; }

  private leaveGrid(sfx: Sfx, changed: boolean): PauseResult {
    const g = this.grid!;
    this.grid = undefined;
    const [page, id]: [Page, string] = g.disable ? ['disable', g.kind === 'map' ? 'disableMapSkins' : 'disableCharSkins']
      : ['skins', g.kind === 'map' ? 'changeMapSkin' : 'changeCharSkin'];
    this.page = page;
    return { ...this.show(page, this.lines.findIndex((l) => l.id === id), sfx), changed };
  }

  private pressGrid(g: SkinGrid, key: PauseKey): PauseResult | null {
    const c = this.choices, live = g.kind === 'char' && !g.disable;
    const dir = ({ left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] } as Partial<Record<PauseKey, [number, number]>>)[key];
    if (dir) {
      g.state.move(...dir);
      if (live) c.charSkin = g.items[g.state.index]!;
      return { sfx: 'fireball', changed: live };
    }
    if (key === 'cancel') { const changed = live && c.charSkin !== this.initialSkin; this.revert(); return this.leaveGrid('hitCeiling', changed); }
    if (key !== 'confirm' && key !== 'special') return null;
    const skin = g.items[g.state.index]!;
    if (g.disable) {
      if (key === 'special' || !toggleSkin(c, g.kind, skin)) return null;
      this.keepShown();
      return { sfx: 'coin', changed: true };
    }
    const chosen = key === 'special' ? randomEnabled(c, g.kind, this.rng) : skin;
    if (g.kind === 'map') c.mapSkin = chosen; else c.charSkin = chosen;
    return this.leaveGrid('coin', true);
  }

  /** GraphicsManager.changeActiveSkins: a skin in use that gets hidden gives way to a shown one. */
  private keepShown(): void {
    const v = validSkins(this.choices);
    Object.assign(this.choices, { charSkin: v.charSkin, mapSkin: v.mapSkin, enemySkin: v.enemySkin, interfaceSkin: v.interfaceSkin });
  }

  private close(action: PauseResult['action'] = 'resume'): PauseResult { this.open = false; return { action }; }

  private show(page: Page, cursor: number, sfx: Sfx): PauseResult {
    this.page = page; this.cursor = cursor; this.opened = 0;
    return { sfx };
  }

  private back(sfx: Sfx): PauseResult {
    if (this.page === 'locked') return this.leaveLocked();
    const [parent, id] = PARENT[this.page as Exclude<Page, 'pause' | 'grid'>];
    this.page = parent;
    return this.show(parent, this.lines.findIndex((l) => l.id === id), sfx);
  }

  private change(id: string, dir: number): void {
    const c = this.choices;
    const t = this.target, wrap = (v: number, max: number): number => ((v - 1 + dir + max) % max) + 1;
    if (this.page === 'levels') {
      if (id === 'mapPack') { t.pack = step(PACKS, t.pack, dir); t.world = Math.min(t.world, WORLDS[t.pack]); }
      else if (id === 'mapDifficulty') t.difficulty = step(DIFFICULTIES, t.difficulty, dir);
      else if (id === 'worldNumber') t.world = wrap(t.world, WORLDS[t.pack]);
      else if (id === 'levelNumber') t.level = wrap(t.level, LEVELS_PER_WORLD);
      return;
    }
    if (id === 'classicScroll') c.classicScroll = !c.classicScroll;
    else if (id === 'cheatNotify') c.cheatNotify = !c.cheatNotify;
    else if (this.page === 'cheats') c.cheats.on[id as CheatId] = !c.cheats.on[id as CheatId];
    else if (id === 'frameRate') c.fps = step<number>(FPS_OPTIONS, c.fps, dir);
    else if (id === 'frameskip') c.frameskip = !c.frameskip;
    else if (id === 'language') c.lang = c.lang === 'en' ? 'es' : 'en';
    else if (id === 'sfx') c.sfx = !c.sfx;
    else if (id === 'music') c.music = !c.music;
    else if (id === 'coinSound') c.coinSound = step(COIN_SOUNDS, c.coinSound, dir);
    else if (id === 'randomMapSkin') c.randomMapSkin = !c.randomMapSkin;
    else if (id === 'enemySkin') c.enemySkin = nextSkinSetting(c, c.enemySkin, dir);
    else if (id === 'interfaceSkin') c.interfaceSkin = nextSkinSetting(c, c.interfaceSkin, dir);
  }
}
