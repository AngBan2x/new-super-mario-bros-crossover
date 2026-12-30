/**
 * Black screens between levels. AS3 source: screens/InformativeBlackScreen (SCREEN_TYPE_PRE_LEVEL and SCREEN_TYPE_TIME_UP);
 * the game over screen is core/continueScreen.ts. The simulation is stopped while one is up.
 */
export type BlackScreenKind = 'preLevel' | 'timeUp';

/** DUR_TMR_PRE_LEVEL_DEFAULT (single character campaign) and DUR_TMR_DUR_TIME_UP, both 2500 ms. */
const SECONDS: Record<BlackScreenKind, number> = { preLevel: 2.5, timeUp: 2.5 };

export class BlackScreen {
  private time = 0;
  readonly kind: BlackScreenKind;
  constructor(kind: BlackScreenKind) { this.kind = kind; }
  /** True once its time is over. */
  step(dt: number): boolean { this.time += dt; return this.time >= SECONDS[this.kind]; }
}
