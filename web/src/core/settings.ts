import { DEFAULT_RULES, validRules, type Rules } from './rules.ts';
import { DEFAULT_SKINS, validSkins, type SkinChoices } from './skins.ts';
import type { Difficulty } from './levelParser.ts';
import type { Lang } from '../i18n/index.ts';
export const FPS_OPTIONS = [15, 20, 30, 45, 60] as const; // maximo 60
export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'normal', 'hard'];
export interface Settings extends SkinChoices { fps: number; frameskip: boolean; classicScroll: boolean; difficulty: Difficulty; music: boolean; sfx: boolean; lang: Lang; coinSound: CoinSound; pack: Pack; rules: Rules }
/** CoinSoundType. */
export const COIN_SOUNDS = ['normal', 'quiet', 'off'] as const;
export type CoinSound = (typeof COIN_SOUNDS)[number];
/** MapPack. */
export const PACKS = ['Smb', 'Special', 'LostLevels'] as const;
export type Pack = (typeof PACKS)[number];
const KEY = 'smbc.settings';
const DEFAULTS: Settings = { fps: 60, frameskip: true, classicScroll: true, difficulty: 'normal', music: true, sfx: true, lang: 'en', coinSound: 'normal', pack: 'Smb', rules: { ...DEFAULT_RULES }, ...DEFAULT_SKINS };

export function loadSettings(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings> & { leftWall?: boolean };
    const classic = s.classicScroll ?? s.leftWall; // its name until 6E.2
    const fps = (FPS_OPTIONS as readonly number[]).includes(s.fps ?? -1) ? s.fps! : DEFAULTS.fps;
    return { fps, frameskip: typeof s.frameskip === 'boolean' ? s.frameskip : DEFAULTS.frameskip,
      classicScroll: typeof classic === 'boolean' ? classic : DEFAULTS.classicScroll,
      difficulty: DIFFICULTIES.includes(s.difficulty as Difficulty) ? s.difficulty! : DEFAULTS.difficulty,
      music: typeof s.music === 'boolean' ? s.music : DEFAULTS.music, sfx: typeof s.sfx === 'boolean' ? s.sfx : DEFAULTS.sfx,
      lang: s.lang === 'es' ? 'es' : DEFAULTS.lang,
      coinSound: COIN_SOUNDS.includes(s.coinSound as CoinSound) ? s.coinSound! : DEFAULTS.coinSound,
      pack: PACKS.includes(s.pack as Pack) ? s.pack! : DEFAULTS.pack, rules: validRules(s.rules), ...validSkins(s) };
  } catch { return { ...DEFAULTS, rules: { ...DEFAULT_RULES }, ...structuredClone(DEFAULT_SKINS) }; }
}
export function saveSettings(s: Settings): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* sin almacenamiento: se ignora */ }
}
