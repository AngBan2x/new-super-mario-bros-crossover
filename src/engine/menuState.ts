/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CHAR_ORDER, CHAR_SELECT_GRID_ORDER, CharSelectCell, SCREEN_WIDTH } from '../data/catalog';
import type { SurvivalState } from './survival';
import {
  ActionMappings,
  CampaignId,
  CharacterId,
  CheatSettings,
  GameSettingsState,
  GamepadMappings,
  HeroEntity,
} from '../types';

export type ScreenRoute =
  | 'boot_logo'
  | 'disclaimer'
  | 'title'
  | 'start_menu'
  | 'new_game'
  | 'options'
  | 'options_buttons'
  | 'options_general'
  | 'options_sound'
  | 'options_skins'
  | 'options_char_skin'
  | 'options_map_skin'
  | 'options_cheats'
  | 'level_select'
  | 'links'
  | 'char_select'
  | 'pre_level'
  | 'playing'
  | 'pause_menu'
  | 'time_up'
  | 'game_over'
  | 'level_clear'
  | 'victory';

export type OptionsReturnTarget = 'start_menu' | 'pause_menu' | 'char_select';

export interface SavedRunData {
  campaignId: CampaignId;
  levelId: string;
  character: CharacterId;
  score: number;
  coins: number;
  lives: number;
  difficulty: GameSettingsState['difficulty'];
  gameMode: GameSettingsState['gameMode'];
  powerupMode: GameSettingsState['powerupMode'];
  mapSkin: number;
  characterStates?: Partial<Record<CharacterId, Partial<HeroEntity>>>;
  survivalState?: SurvivalState;
  savedAt: string;
}

export const STORAGE_SAVED_RUN = 'smbc_saved_run_v3';

export const DEFAULT_KEY_MAPPINGS: ActionMappings = {
  left: 'ArrowLeft',
  right: 'ArrowRight',
  up: 'ArrowUp',
  down: 'ArrowDown',
  jump: 'KeyX',
  attack: 'KeyZ',
  special: 'KeyC',
  run: 'ShiftLeft',
  start: 'Enter',
  select: 'Tab',
};

export const DEFAULT_GAMEPAD_MAPPINGS: GamepadMappings = {
  left: 14,
  right: 15,
  up: 12,
  down: 13,
  jump: 0,
  attack: 2,
  special: 3,
  run: 1,
  start: 9,
  select: 8,
};

export const KONAMI_CODE_SEQUENCE = [
  'ArrowUp',
  'ArrowUp',
  'ArrowDown',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowLeft',
  'ArrowRight',
  'KeyB',
  'KeyA',
] as const;

export const KONAMI_ACTION_SEQUENCE = [
  'up',
  'up',
  'down',
  'down',
  'left',
  'right',
  'left',
  'right',
  'attack',
  'jump',
] as const;

export const AS3_DISCLAIMER_TEXT =
  'Super Mario Bros. Crossover is a nonprofit fan game created out of love for retro games. Please support the companies that made the games it is based on by buying their current products.';

export function advanceKonamiBuffer(
  buffer: string[],
  token: string,
  sequence: readonly string[] = KONAMI_CODE_SEQUENCE
): { matched: boolean; nextBuffer: string[] } {
  const next = [...buffer, token].slice(-sequence.length);
  if (next.length === sequence.length && sequence.every((code, idx) => code === next[idx])) {
    return { matched: true, nextBuffer: [] };
  }
  return { matched: false, nextBuffer: next };
}

export function stepCursor(index: number, delta: number, count: number): number {
  if (count <= 0) return 0;
  return ((index + delta) % count + count) % count;
}

/**
 * 2x6 CharacterSelectBox grid navigation matching AS3 CharacterSelectBox.as:
 * Row 0 (indices 0..5): Mario, Luigi, Link, Samus, Simon, Map Skin
 * Row 1 (indices 6..11): Mega Man, Bass, Bill, Ryu, Sophia, Random
 */
export function moveCharSelectGrid(
  currentIndex: number,
  dir: 'left' | 'right' | 'up' | 'down'
): number {
  const cols = 6;
  const rows = 2;
  const safe = Math.max(0, Math.min(CHAR_SELECT_GRID_ORDER.length - 1, currentIndex));
  const row = Math.floor(safe / cols);
  const col = safe % cols;

  if (dir === 'left') {
    return row * cols + ((col - 1 + cols) % cols);
  }
  if (dir === 'right') {
    return row * cols + ((col + 1) % cols);
  }
  const nextRow = (row + (dir === 'down' ? 1 : -1) + rows) % rows;
  return nextRow * cols + col;
}

export function isCharacterIdCell(cell: CharSelectCell): cell is CharacterId {
  return cell !== 'map_skin' && cell !== 'random';
}

export function pickRandomCharacter(exclude?: CharacterId): CharacterId {
  const pool = exclude && CHAR_ORDER.length > 1 ? CHAR_ORDER.filter((c) => c !== exclude) : CHAR_ORDER;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function resolveEffectiveAudioVolumes(settings: GameSettingsState): { sfx: number; bgm: number } {
  return {
    sfx: settings.sfxEnabled ? settings.sfxVolume : 0,
    bgm: settings.bgmEnabled ? settings.bgmVolume : 0,
  };
}

export function resolveBackRouteForOptions(
  current: ScreenRoute,
  returnTarget: OptionsReturnTarget
): ScreenRoute {
  switch (current) {
    case 'options_buttons':
    case 'options_general':
    case 'options_sound':
    case 'options_skins':
    case 'options_cheats':
      return 'options';
    case 'options_char_skin':
    case 'options_map_skin':
      return returnTarget === 'char_select' ? 'char_select' : 'options_skins';
    case 'options':
      return returnTarget === 'pause_menu' ? 'pause_menu' : 'start_menu';
    default:
      return returnTarget;
  }
}

export function unlockAllCheats(prev: CheatSettings): CheatSettings {
  return {
    ...prev,
    unlockedAll: true,
    levelSelectUnlocked: true,
  };
}

export function advanceTitleCamera(cameraX: number, worldWidth: number, dt: number, speedPxPerSec = 58): number {
  const maxCam = Math.max(0, worldWidth - SCREEN_WIDTH - 32);
  if (maxCam <= 0) return 0;
  const next = cameraX + speedPxPerSec * dt;
  return next >= maxCam ? 0 : next;
}

export function saveRunToStorage(run: SavedRunData): void {
  try {
    localStorage.setItem(STORAGE_SAVED_RUN, JSON.stringify(run));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadSavedRunFromStorage(): SavedRunData | null {
  try {
    const raw = localStorage.getItem(STORAGE_SAVED_RUN);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedRunData;
    if (!parsed || !parsed.levelId || !parsed.character || !parsed.campaignId) return null;
    return parsed;
  } catch {
    return null;
  }
}
