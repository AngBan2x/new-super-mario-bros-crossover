/**
 * Game over screen. AS3 source: screens/InformativeBlackScreen (SCREEN_TYPE_GAME_OVER) and StatManager.continueAfterDyingHandler.
 * "GAME OVER" alone, then "CONTINUE? YES / NO" until the player chooses; the game over song is not touched meanwhile.
 */
import type { Sfx } from './sfx.ts';

/** InformativeBlackScreen.END_DUR_GAME_OVER_MARIO. */
export const GAME_OVER_SECS = 4.5;

export class ContinueScreen {
  private time = 0;
  private chosen = false;
  yes = true;

  get phase(): 'over' | 'ask' { return this.time < GAME_OVER_SECS ? 'over' : 'ask'; }

  step(dt: number): void { this.time += dt; }

  private get asking(): boolean { return this.phase === 'ask' && !this.chosen; }

  /** Up or down: the other answer. Returns the sound to play (MessageBoxSounds.SN_CHANGE_SELECTION). */
  toggle(): Sfx | null {
    if (!this.asking) return null;
    this.yes = !this.yes;
    return 'fireball';
  }

  /** Jump or pause. */
  confirm(): { yes: boolean; sfx: Sfx } | null {
    if (!this.asking) return null;
    this.chosen = true;
    return { yes: this.yes, sfx: this.yes ? 'coin' : 'hitCeiling' };
  }
}

/** Level to start after the choice. `NO` goes to the title screen in the original: here, the first level. */
export function continueLevel(ids: string[], current: string, yes: boolean): string {
  const world = `${current.split('-')[0]}-1`;
  return yes && ids.includes(world) ? world : ids[0] ?? current;
}
