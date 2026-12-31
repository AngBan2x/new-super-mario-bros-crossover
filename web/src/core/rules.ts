/**
 * Choices of a new game. AS3: GameSettings, set in NewGameOptionsMenu / DifficultySettingsMenu (classic powerup mode).
 * Item Drop Rate, Game Mode, Powerup Mode and the weapon choices arrive with the other characters.
 */
export const LIVES = [1, 3, 5, 7, 10] as const;
export const STRENGTHS = ['veryWeak', 'weak', 'normal', 'strong', 'veryStrong'] as const;
export const WHEN_HIT = ['instantDeath', 'loseEverything', 'previousState'] as const;
export const PIRANHA_RULES = ['somePipes', 'allPipes', 'greenSome', 'greenAll', 'redSome', 'redAll'] as const;
export const GOOMBA_RULES = ['off', 'buzzy', 'spiny', 'spikeTop'] as const;

export interface Rules {
  lives: (typeof LIVES)[number];
  strength: (typeof STRENGTHS)[number];
  whenHit: (typeof WHEN_HIT)[number];
  piranhas: (typeof PIRANHA_RULES)[number];
  goombas: (typeof GOOMBA_RULES)[number];
  fastEnemies: boolean;
}
export const DEFAULT_RULES: Readonly<Rules> = { lives: 3, strength: 'normal', whenHit: 'previousState', piranhas: 'somePipes', goombas: 'off', fastEnemies: false };

/** AttackStrength values. */
const DMG_MULT: Record<Rules['strength'], number> = { veryWeak: 0.66, weak: 0.75, normal: 1, strong: 1.75, veryStrong: 3 };

/** What enemies read while they play, global as GameSettings / DamageValue.dmgMult; every new Game sets it. */
export const active = { walkSpeed: 65, dmgMult: 1 };

export function applyRules(r: Rules): void {
  active.walkSpeed = r.fastEnemies ? 90 : 65; // Enemy.ENEMY_WALK_SPEED_FAST / _NORMAL
  active.dmgMult = DMG_MULT[r.strength];
}

/** Enemy.takeDamage: int(dmg * dmgMult). */
export const damage = (base: number): number => Math.trunc(base * active.dmgMult);

/** A saved value that is not one of the choices falls back to the default, field by field. */
export function validRules(v: unknown): Rules {
  const s = (v ?? {}) as Partial<Rules>;
  const pick = <T>(list: readonly T[], x: unknown, d: T): T => (list.includes(x as T) ? (x as T) : d);
  const d = DEFAULT_RULES;
  return {
    lives: pick(LIVES, s.lives, d.lives), strength: pick(STRENGTHS, s.strength, d.strength), whenHit: pick(WHEN_HIT, s.whenHit, d.whenHit),
    piranhas: pick(PIRANHA_RULES, s.piranhas, d.piranhas), goombas: pick(GOOMBA_RULES, s.goombas, d.goombas),
    fastEnemies: typeof s.fastEnemies === 'boolean' ? s.fastEnemies : d.fastEnemies,
  };
}
