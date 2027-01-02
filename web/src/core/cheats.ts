/** AS3: data/Cheats (menu order and what starts locked), the unlock conditions of StatManager / Level and CheatMenu's code. */
import type { Difficulty } from './levelParser.ts';

export const CHEAT_IDS = ['levelSelect', 'allGroundIsBricks', 'allHammerBros', 'allWeaponsPierce', 'alwaysBreakBricks', 'bouncyPits', 'classicSamus',
  'classicScroll', 'classicSimon', 'everyoneCanStomp', 'evilHammerBros', 'extraCheckpoints', 'infiniteAmmo', 'infiniteLives', 'infiniteTime', 'invincible', 'waterMode'] as const;
export type CheatId = (typeof CHEAT_IDS)[number];
const OPEN: ReadonlySet<CheatId> = new Set(['classicSamus', 'classicScroll', 'classicSimon', 'everyoneCanStomp']);
/** Without an effect yet: they are for the other characters (Phase 7), or not ported. */
export const NOT_PORTED: ReadonlySet<CheatId> = new Set(['allGroundIsBricks', 'allHammerBros', 'classicSamus', 'classicSimon', 'everyoneCanStomp', 'infiniteAmmo', 'waterMode']);

export type CheatFlags = Partial<Record<CheatId, boolean>>;
export interface Cheats { on: CheatFlags; unlocked: CheatId[] }
export const newCheats = (): Cheats => ({ on: {}, unlocked: [] });

/** What the unlock conditions count (StatManager). */
export interface Tally { defeated: number; stomped: number; armored: number; bricks: number; cheeps: number; hammerBros: number }
export const newTally = (): Tally => ({ defeated: 0, stomped: 0, armored: 0, bricks: 0, cheeps: 0, hammerBros: 0 });
export interface Progress extends Tally { continues: number; beat: Partial<Record<string, Difficulty>> }
export const newProgress = (): Progress => ({ ...newTally(), continues: 0, beat: {} });

/** The count the locked message of a cheat shows. */
export const CHEAT_COUNTER: Partial<Record<CheatId, keyof Tally>> = {
  waterMode: 'cheeps', bouncyPits: 'stomped', invincible: 'defeated', allWeaponsPierce: 'armored', alwaysBreakBricks: 'bricks', evilHammerBros: 'hammerBros',
};
const PACK_COUNT = ['Smb', 'Special', 'LostLevels'];
const HAMMER_BROS_GOAL = 50;
/** Thresholds that only count once the game has been beaten. */
const AFTER_BEATING: [keyof Tally, number, CheatId][] = [
  ['cheeps', 300, 'waterMode'], ['stomped', 200, 'bouncyPits'], ['defeated', 1000, 'invincible'], ['armored', 200, 'allWeaponsPierce'], ['bricks', 1000, 'alwaysBreakBricks'],
];

export const isUnlocked = (c: Cheats, id: CheatId): boolean => OPEN.has(id) || c.unlocked.includes(id);

/** Returns the ones that were still locked. */
function unlock(c: Cheats, ids: CheatId[]): CheatId[] {
  const fresh = ids.filter((id) => !isUnlocked(c, id));
  c.unlocked.push(...fresh);
  return fresh;
}
export function unlockAll(c: Cheats): void { unlock(c, [...CHEAT_IDS]); }

export const levelBeaten = (c: Cheats, levNum: number): CheatId[] => unlock(c, levNum === 4 ? ['infiniteTime', 'extraCheckpoints'] : ['infiniteTime']);

const reached = (p: Progress): CheatId[] => [
  ...(p.hammerBros >= HAMMER_BROS_GOAL ? ['evilHammerBros' as const] : []),
  ...(Object.keys(p.beat).length ? AFTER_BEATING.filter(([k, n]) => p[k] >= n).map(([, , id]) => id) : []),
];

export function gameBeaten(c: Cheats, p: Progress, pack: string, difficulty: Difficulty): CheatId[] {
  const rank = { easy: 0, normal: 1, hard: 2 };
  const before = p.beat[pack];
  if (!before || rank[difficulty] > rank[before]) p.beat[pack] = difficulty;
  return unlock(c, [
    ...(pack === 'Smb' ? ['allGroundIsBricks' as const] : []), ...(pack === 'Special' ? ['allHammerBros' as const] : []),
    ...(PACK_COUNT.every((k) => p.beat[k] === 'hard') ? ['levelSelect' as const] : []),
    ...(p.continues === 0 ? ['infiniteLives' as const] : []), ...reached(p),
  ]);
}

/** Moves the counts of the level being played into the saved ones. */
export function absorb(c: Cheats, p: Progress, tally: Tally): CheatId[] {
  let any = false;
  for (const k of Object.keys(tally) as (keyof Tally)[]) if (tally[k]) { p[k] += tally[k]; tally[k] = 0; any = true; }
  return any ? unlock(c, reached(p)) : [];
}

/** CheatMenu.CORRECT_INPUT; B is the attack button (cancel in the menus), A the jump button. */
const CODE = ['up', 'up', 'down', 'down', 'left', 'right', 'left', 'right', 'cancel', 'confirm'];
export function konami(index: number, key: string): { index: number; state: 'entering' | 'done' | 'wrong' } {
  if (CODE[index] !== key) return { index: 0, state: 'wrong' };
  return index + 1 === CODE.length ? { index: 0, state: 'done' } : { index: index + 1, state: 'entering' };
}

/** Character.alpha: forceTakeNoDamage (.75, the invincibility cheat) is never reset; otherwise TD_ALPHA (.65) after a hit. */
export const marioAlpha = (translucent: boolean, invincible: boolean): number => (invincible ? 0.75 : translucent ? 0.65 : 1);
