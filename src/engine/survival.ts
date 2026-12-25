import { CHAR_ORDER } from '../data/catalog';
import type { CharacterId } from '../types';
import { getSurvivalCharacterUpgradeCatalog } from './survivalUpgradeCatalog';
import { hasDirectSurvivalUpgradeEffect } from './survivalUpgradeEffects';
import {
  chooseSurvivalTierStrengtheningUpgrades,
  createSurvivalUpgradeProgress,
  isSurvivalCharacterFullyUpgraded,
  type SurvivalUpgradeProgress,
  type SurvivalUpgradeSelectionContext,
} from './survivalUpgrades';

export type SurvivalCharacterStatus = 'alive' | 'fallen';
export type SurvivalRoster = Record<CharacterId, SurvivalCharacterStatus>;

export interface SurvivalState {
  roster: SurvivalRoster;
  enabledCharacters: readonly CharacterId[];
  revivalAvailable: boolean;
  upgradeProgress: Partial<Record<CharacterId, SurvivalUpgradeProgress>>;
  pendingUpgradePickups: Partial<Record<CharacterId, string[]>>;
}

type CharacterUpgradeCarry = Partial<Record<CharacterId, { upgrades?: string[] }>>;

function getSupportedReplaceableUpgrades(
  characterId: CharacterId,
  replaceableUpgrades: Readonly<Record<string, string>> = {},
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(replaceableUpgrades).filter(([, replacement]) =>
      hasDirectSurvivalUpgradeEffect(characterId, replacement)
    )
  );
}

function createCharacterUpgradeProgress(
  characterId: CharacterId,
  existingUpgrades: readonly string[] = [],
): SurvivalUpgradeProgress {
  const catalog = getSurvivalCharacterUpgradeCatalog(characterId);
  return createSurvivalUpgradeProgress(
    catalog.tiers,
    [...catalog.startWithUpgrades, ...existingUpgrades],
    getSupportedReplaceableUpgrades(characterId, catalog.replaceableUpgrades),
  );
}

export function getSurvivalFullyUpgradedCharacters(
  state: SurvivalState,
  classicPowerupMode = false,
): CharacterId[] {
  return state.enabledCharacters.filter((characterId) => {
    const progress = state.upgradeProgress[characterId];
    return progress ? isSurvivalCharacterFullyUpgraded(progress, classicPowerupMode) : false;
  });
}

export function clearPendingSurvivalUpgradePickups(
  state: SurvivalState,
  characterId: CharacterId,
): SurvivalState {
  const pendingUpgradePickups = { ...state.pendingUpgradePickups };
  delete pendingUpgradePickups[characterId];
  return { ...state, pendingUpgradePickups };
}

export function strengthenSurvivalCharacter(
  state: SurvivalState,
  characterId: CharacterId,
  context: SurvivalUpgradeSelectionContext,
  random: () => number = Math.random,
): { state: SurvivalState; upgrades: string[] } {
  const progress = state.upgradeProgress[characterId] ?? createCharacterUpgradeProgress(characterId);
  const selection = chooseSurvivalTierStrengtheningUpgrades(progress, random, context);
  return {
    state: {
      ...state,
      upgradeProgress: {
        ...state.upgradeProgress,
        [characterId]: selection.progress,
      },
      pendingUpgradePickups: {
        ...state.pendingUpgradePickups,
        [characterId]: selection.upgrades,
      },
    },
    upgrades: selection.upgrades,
  };
}

export interface SurvivalSelectionResult {
  state: SurvivalState;
  lives: number;
  revived: boolean;
  strengthen: boolean;
}

export function createSurvivalState(enabledCharacters: readonly CharacterId[] = CHAR_ORDER): SurvivalState {
  const upgradeProgress = Object.fromEntries(
    CHAR_ORDER.map((characterId) => [characterId, createCharacterUpgradeProgress(characterId)])
  ) as Partial<Record<CharacterId, SurvivalUpgradeProgress>>;
  return {
    roster: Object.fromEntries(CHAR_ORDER.map((id) => [id, 'fallen'])) as SurvivalRoster,
    enabledCharacters: CHAR_ORDER.filter((id) => enabledCharacters.includes(id)),
    revivalAvailable: true,
    upgradeProgress,
    pendingUpgradePickups: {},
  };
}

export function restoreSurvivalState(
  savedState: Partial<SurvivalState> | null | undefined,
  activeCharacter: CharacterId,
  characterStates?: CharacterUpgradeCarry,
): SurvivalState {
  const base = createSurvivalState(savedState?.enabledCharacters ?? CHAR_ORDER);
  const upgradeProgress = { ...base.upgradeProgress };
  for (const characterId of CHAR_ORDER) {
    const savedProgress = savedState?.upgradeProgress?.[characterId];
    if (savedProgress) {
      upgradeProgress[characterId] = {
        ...savedProgress,
        replaceableUpgrades: getSupportedReplaceableUpgrades(characterId, savedProgress.replaceableUpgrades),
      };
    } else {
      upgradeProgress[characterId] = createCharacterUpgradeProgress(
        characterId,
        characterStates?.[characterId]?.upgrades ?? [],
      );
    }
  }
  const roster = { ...base.roster, ...savedState?.roster };
  if (!savedState?.roster?.[activeCharacter]) roster[activeCharacter] = 'alive';
  return {
    ...base,
    ...savedState,
    roster,
    enabledCharacters: base.enabledCharacters,
    upgradeProgress,
    pendingUpgradePickups: savedState?.pendingUpgradePickups ?? {},
  };
}

/** Reconstructs a legacy Survival save that predates persisted rosters. */
export function restoreLegacySurvivalState(
  activeCharacter: CharacterId,
  characterStates?: CharacterUpgradeCarry,
): SurvivalState {
  const initial = restoreSurvivalState(undefined, activeCharacter, characterStates);
  return { ...initial, revivalAvailable: false };
}

export function markSurvivalCharacterDead(
  state: SurvivalState,
  character: CharacterId,
  infiniteLives = false
): SurvivalState {
  if (infiniteLives) return state;
  return { ...state, roster: { ...state.roster, [character]: 'fallen' } };
}

export function getSurvivalSelectableCharacters(
  state: SurvivalState,
  revivalMode: boolean,
  fullyUpgraded: readonly CharacterId[] = [],
  allowStrengthen = true
): CharacterId[] {
  return state.enabledCharacters.filter((id) => {
    if (!revivalMode) return state.roster[id] === 'alive';
    return state.roster[id] === 'fallen' || (allowStrengthen && !fullyUpgraded.includes(id));
  });
}

export function canContinueSurvival(state: SurvivalState): boolean {
  return state.enabledCharacters.some((id) => state.roster[id] === 'alive');
}

export function openSurvivalRevivalGate(state: SurvivalState): SurvivalState {
  return { ...state, revivalAvailable: true };
}

/** Mirrors StatManager.beatLevelHandler(worldNum, levNum): worlds end at 4-4,
 * except the final world, whose revival gate opens after 8-3. */
export function isSurvivalRevivalGateLevel(levelId: string): boolean {
  const match = /^(\d+)-(\d+)$/.exec(levelId);
  if (!match) return false;
  const worldNum = Number(match[1]);
  const levelNum = Number(match[2]);
  return levelNum === 4 || (worldNum === 8 && levelNum === 3);
}

export function consumeSurvivalSelection(
  state: SurvivalState,
  character: CharacterId,
  lives: number,
  revivalMode: boolean,
  fullyUpgraded: readonly CharacterId[] = [],
  allowStrengthen = true,
  infiniteLives = false
): SurvivalSelectionResult | null {
  if (!state.enabledCharacters.includes(character)) return null;

  if (revivalMode) {
    if (!state.revivalAvailable || lives <= 0) return null;
    const wasFallen = state.roster[character] !== 'alive';
    if (!wasFallen && (!allowStrengthen || fullyUpgraded.includes(character))) return null;
    return {
      state: {
        ...state,
        roster: { ...state.roster, [character]: 'alive' },
        revivalAvailable: false,
      },
      lives: infiniteLives ? lives : lives - 1,
      revived: wasFallen,
      strengthen: !wasFallen,
    };
  }

  if (state.roster[character] !== 'alive') return null;
  return {
    state: { ...state, revivalAvailable: false },
    lives,
    revived: false,
    strengthen: false,
  };
}

/** Mirrors StatManager.changeToFirstWorldLevel() for Survival continues. */
export function getSurvivalContinueLevelId(levelId: string): string {
  const match = /^(\d+)-\d+$/.exec(levelId);
  return match ? `${match[1]}-1` : levelId;
}
