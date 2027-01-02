/**
 * "new game" menus. AS3: messageBoxes/NewGameOptionsMenu and DifficultySettingsMenu (classic powerup mode), with
 * MenuBox's controls: jump or right takes the next value, left the previous one, attack goes back.
 * What depends on the other characters is shown greyed out.
 */
import { LIVES, STRENGTHS, WHEN_HIT, PIRANHA_RULES, GOOMBA_RULES, type Rules } from './rules.ts';
import { PACKS, DIFFICULTIES, type Pack } from './settings.ts';
import type { Difficulty } from './levelParser.ts';
import type { Sfx } from './sfx.ts';

/** The part of the settings these menus change. */
export interface NewGameChoices { pack: Pack; difficulty: Difficulty; rules: Rules }

/** What the title level is built with: TitleLevel loads SMB and forces NORMAL; Level.buildLevel, its piranhas and goombas. */
export function titleChoices(c: NewGameChoices): NewGameChoices {
  return { pack: 'Smb', difficulty: 'normal', rules: { ...c.rules, piranhas: 'somePipes', goombas: 'off' } };
}

/** `literal`: the value is a proper name, shown as it is instead of translated. */
export interface MenuLine { id: string; value?: string; disabled?: boolean; literal?: boolean; /** A locked cheat: its name is not shown. */ hidden?: boolean }
export interface MenuResult { sfx?: Sfx; action?: 'start' | 'fullscreen' | 'close' }
export type MenuKey = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'cancel' | 'other';

const next = <T>(list: readonly T[], v: T, dir: number): T => list[(list.indexOf(v) + dir + list.length) % list.length]!;

export class NewGameMenu {
  page: 'main' | 'more' = 'main';
  cursor = 0;
  private choices: NewGameChoices;

  constructor(choices: NewGameChoices) { this.choices = choices; }

  get lines(): MenuLine[] {
    const { pack, difficulty, rules: r } = this.choices;
    if (this.page === 'main') return [
      { id: 'mapPack', value: pack }, { id: 'mapDifficulty', value: difficulty },
      { id: 'gameMode', value: 'singleCharacter', disabled: true }, { id: 'powerupMode', value: 'classic', disabled: true },
      { id: 'weapons', disabled: true }, { id: 'more' }, { id: 'fullScreen' }, { id: 'start' },
    ];
    return [
      { id: 'lives', value: String(r.lives) }, { id: 'strength', value: r.strength }, { id: 'whenHit', value: r.whenHit },
      { id: 'dropRate', value: 'normal', disabled: true }, { id: 'piranhas', value: r.piranhas }, { id: 'goombas', value: r.goombas === 'off' ? 'goomba' : r.goombas },
      { id: 'enemySpeed', value: r.fastEnemies ? 'fast' : 'normal' }, { id: 'back' },
    ];
  }

  press(key: MenuKey): MenuResult | null {
    const n = this.lines.length;
    if (key === 'up' || key === 'down') { this.cursor = (this.cursor + (key === 'up' ? n - 1 : 1)) % n; return { sfx: 'fireball' }; }
    if (key === 'cancel') return this.page === 'more' ? this.open('main', 'hitCeiling') : { sfx: 'hitCeiling', action: 'close' };
    if (key === 'other') return null;
    const line = this.lines[this.cursor]!;
    if (line.disabled) return null;
    if (line.value !== undefined) { this.change(line.id, key === 'left' ? -1 : 1); return { sfx: 'coin' }; }
    if (key !== 'confirm') return null;
    if (line.id === 'more') return this.open('more', 'coin');
    if (line.id === 'back') return this.open('main', 'hitCeiling');
    return { sfx: 'coin', action: line.id === 'start' ? 'start' : 'fullscreen' };
  }

  private open(page: 'main' | 'more', sfx: Sfx): MenuResult {
    this.page = page;
    this.cursor = page === 'more' ? 0 : this.lines.findIndex((l) => l.id === 'more');
    return { sfx };
  }

  private change(id: string, dir: number): void {
    const c = this.choices, r = c.rules;
    if (id === 'mapPack') c.pack = next(PACKS, c.pack, dir);
    else if (id === 'mapDifficulty') c.difficulty = next(DIFFICULTIES, c.difficulty, dir);
    else if (id === 'lives') r.lives = next(LIVES, r.lives, dir);
    else if (id === 'strength') r.strength = next(STRENGTHS, r.strength, dir);
    else if (id === 'whenHit') r.whenHit = next(WHEN_HIT, r.whenHit, dir);
    else if (id === 'piranhas') r.piranhas = next(PIRANHA_RULES, r.piranhas, dir);
    else if (id === 'goombas') r.goombas = next(GOOMBA_RULES, r.goombas, dir);
    else if (id === 'enemySpeed') r.fastEnemies = !r.fastEnemies;
  }
}
