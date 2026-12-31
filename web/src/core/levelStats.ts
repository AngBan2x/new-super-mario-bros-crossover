/**
 * AS3: StatManager.startLevelStats. A plain copy of what Mario carries from one level to the next, taken when a level is
 * entered (restart level goes back to it) or at the moment of leaving it.
 */
import { GameState } from './gameState.ts';

export interface LevelStats { lives: number; coins: number; score: number; power: 'small' | 'big'; fire: boolean }

export function levelStats(state: GameState, mario: { power: 'small' | 'big'; fire: boolean }): LevelStats {
  return { lives: state.lives, coins: state.coins, score: state.score, power: mario.power, fire: mario.fire };
}

export function restoreState(s: LevelStats): GameState {
  return Object.assign(new GameState(s.lives), { coins: s.coins, score: s.score });
}
