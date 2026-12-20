import { CHAR_ORDER } from '../data/catalog';
import { CharacterId } from '../types';

export type SurvivalCharacterStatus = 'alive' | 'fallen';
export type SurvivalRoster = Record<CharacterId, SurvivalCharacterStatus>;

export interface SurvivalState {
  roster: SurvivalRoster;
  enabledCharacters: readonly CharacterId[];
  revivalAvailable: boolean;
}

export interface SurvivalSelectionResult {
  state: SurvivalState;
  lives: number;
  revived: boolean;
  strengthen: boolean;
}

export function createSurvivalState(enabledCharacters: readonly CharacterId[] = CHAR_ORDER): SurvivalState {
  return {
    roster: Object.fromEntries(CHAR_ORDER.map((id) => [id, 'fallen'])) as SurvivalRoster,
    enabledCharacters: CHAR_ORDER.filter((id) => enabledCharacters.includes(id)),
    revivalAvailable: true,
  };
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
  fullyUpgraded: readonly CharacterId[] = []
): CharacterId[] {
  return state.enabledCharacters.filter((id) => {
    if (!revivalMode) return state.roster[id] === 'alive';
    return state.roster[id] === 'fallen' || !fullyUpgraded.includes(id);
  });
}

export function canContinueSurvival(state: SurvivalState): boolean {
  return state.enabledCharacters.some((id) => state.roster[id] === 'alive');
}

export function openSurvivalRevivalGate(state: SurvivalState): SurvivalState {
  return { ...state, revivalAvailable: true };
}

export function consumeSurvivalSelection(
  state: SurvivalState,
  character: CharacterId,
  lives: number,
  revivalMode: boolean,
  fullyUpgraded: readonly CharacterId[] = []
): SurvivalSelectionResult | null {
  if (!state.enabledCharacters.includes(character)) return null;

  if (revivalMode) {
    if (!state.revivalAvailable || lives <= 0) return null;
    const wasFallen = state.roster[character] !== 'alive';
    if (!wasFallen && fullyUpgraded.includes(character)) return null;
    return {
      state: {
        ...state,
        roster: { ...state.roster, [character]: 'alive' },
        revivalAvailable: false,
      },
      lives: lives - 1,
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
