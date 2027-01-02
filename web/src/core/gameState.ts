/**
 * Minimal game state (Phase 3C): the in-memory equivalent of StatManager.as.
 * Pure logic, no Phaser: runs in Node tests.
 */
import type { Sfx } from './sfx.ts';
import { newTally, type CheatFlags } from './cheats.ts';

export const COIN_SCORE = 200;            // ScoreValue.COIN
export const BREAK_BRICK_SCORE = 50;      // ScoreValue.BREAK_BRICK
export const POWER_UP_SCORE = 1000;       // ScoreValue.POWER_UP
export const COINS_FOR_NEW_LIFE = 100;    // StatManager.NUM_COINS_FOR_NEW_LIFE
export const SCORE_MAX = 9999999;         // StatManager.SCORE_MAX
export const LIVES_MAX = 99;              // StatManager.NUM_LIVES_MAX
export const INITIAL_LIVES = 3;           // GameSettings.initialLivesCount default

export type GameEvent = { type: 'coin' } | { type: 'life' } | { type: 'points'; points: number };

export class GameState {
  coins = 0;
  score = 0;
  lives: number;
  /** Seconds left on the level clock (the original counts in 1 s ticks of the 400-unit TIME). */
  time = 0;
  /** Sound effects asked for since the audio last played them (core/sfx.ts). */
  readonly sfx = new Set<Sfx>();
  /** Listener for UI later (Phases 5/6). */
  onEvent?: (e: GameEvent) => void;
  /** The cheats switched on; shared with the settings, so a change in the menu is seen at once. */
  cheats: CheatFlags = {};
  /** Counted for the cheats' unlock conditions until the scene takes them. */
  readonly tally = newTally();

  constructor(lives: number = INITIAL_LIVES) { this.lives = lives; }

  addPoints(points: number): void {
    this.score = Math.min(SCORE_MAX, this.score + points);
    this.onEvent?.({ type: 'points', points });
  }

  /** StatManager.addCoin: +1 coin, 100 coins give a life, always +200 points. */
  addCoin(): void {
    this.coins++;
    this.sfx.add('coin');
    if (this.coins >= COINS_FOR_NEW_LIFE) { this.addLife(); this.coins = 0; }
    this.onEvent?.({ type: 'coin' });
    this.addPoints(COIN_SCORE);
  }

  addLife(): void {
    this.lives = Math.min(LIVES_MAX, this.lives + 1);
    this.sfx.add('newLife');
    this.onEvent?.({ type: 'life' });
  }

  loseLife(): void { if (!this.cheats.infiniteLives) this.lives = Math.max(0, this.lives - 1); }
}
