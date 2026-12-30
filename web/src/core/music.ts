/**
 * Music selection. AS3 sources: managers/SoundManager.changeMusic and games/Game*.createPlayList.
 * The tables come from `tools/extract_music.py`. A skin plays the music of its map skin (the original's "Music: Map" option).
 */
import tables from '../data/musicTables.json' with { type: 'json' };

/** NSF with the NES sound effects (audio/sfx.ts). */
export const SMB_NES_FILE = 'GameSuperMarioBros_NSF.bin';

export interface Song {
  file: string;
  /** 0-based track index, as libgme takes it (the AS3 numbers are 1-based, MusicInfo.TRACK_OFFSET). */
  track: number;
  /** 0..1 (Song volume / 100). */
  volume: number;
}

interface GameMusic { types: Record<string, string | null>; hurry: Record<string, string>; themes: [number, number, string, string[]][] }
const SONGS = tables.songs as unknown as Record<string, [string, number, number]>;
const GAMES = tables.games as unknown as Record<string, GameMusic>;
const SKINS = tables.skins as Record<string, string>;
const CONSOLES = tables.consoles as Record<string, number>;

/** Length of the "time is running out" jingle (measured with libgme): SoundManager.getSecondsLeftSng picks SNES or NES. */
const WARNING = { nes: { id: 'GameSuperMarioBros.SngSecondsLeft', secs: 2.84 }, snes: { id: 'GameSuperMarioBrosSnes.SngTimeUpWarning', secs: 1.99 } };

const gameOf = (skin: number): GameMusic => GAMES[SKINS[String(skin)] ?? SKINS['0']!]!;
function song(id: string | null | undefined): Song | null {
  const s = id ? SONGS[id] : undefined;
  return s ? { file: s[0], track: s[1], volume: s[2] / 100 } : null;
}

/**
 * Games whose per-area theme list is ignored. Blaster Master's gives one song per world, but the original only applies it
 * when the map AND the character are Blaster Master; playing Sophia on any other map the songs follow the area type.
 */
const BY_ZONE_ONLY = new Set(['GameBlasterMaster']);

/**
 * Death song of Mario for the skins whose game has none (their characters die with a sound effect instead). As in the original,
 * it is the one of Mario's character skin: Mario 006 uses Super Mario World and Mario 009 SMB3 SNES (BmdInfo, 16-bit).
 */
const MARIO_DIE: Record<string, string> = { GameBlasterMaster: 'GameSuperMarioWorld.SngDie', GameZeldaAdventureOfLink: 'GameSuperMarioBros3Snes.SngPlayerDown' };

/** Song of an area: a theme of the skin's game may replace the level type's song; `hurry` = time running out. */
export function levelSong(skin: number, areaType: string, hurry: boolean, theme?: { theme: number; set: number }): Song | null {
  const g = gameOf(skin);
  const themed = theme && !BY_ZONE_ONLY.has(SKINS[String(skin)]!) && g.themes.find(([t, s, , types]) => t === theme.theme && s === theme.set && types.includes(areaType));
  const id = themed ? themed[2] : g.types[areaType];
  if (!id) return null;
  return song(hurry ? g.hurry[id] ?? g.types.hurry ?? id : id);
}

export interface MusicState {
  stage: string; alive: boolean; areaId: string; mainArea: string; areaType: string; gameOver?: boolean;
  skin: number; theme?: { theme: number; set: number };
  /** The title screen plays its own song whatever happens in the level behind it. */
  title?: boolean;
  /** Seconds since the time ran short (99), -1 before that. */
  hurry: number;
  star: boolean; boss: boolean; finalBoss: boolean;
  /** The course clear song has started (flag pole levels). */
  winSong: boolean;
}

/** What should be playing now; null = silence. */
export function musicFor(s: MusicState): { channel: 'main' | 'minor'; song: Song } | null {
  const area = s.areaId === s.mainArea ? 'main' : 'minor';
  const on = (x: Song | null, channel: 'main' | 'minor' = area) => (x ? { channel, song: x } : null);
  const type = (kind: string) => song(gameOf(s.skin).types[kind]);
  if (s.title) return on(type('title'), 'main');
  if (s.gameOver) return on(type('gameOver'));
  if (!s.alive) return on(type('die') ?? song(MARIO_DIE[SKINS[String(s.skin)]!]));
  // Character.getAxe: all sounds off, MusicType.WIN_CASTLE.
  if (s.stage === 'axe' || s.stage === 'exit' || s.stage === 'thanks') return on(type('winCastle'));
  if (s.stage === 'walk' || s.stage === 'timeScore' || s.stage === 'castle') return s.winSong ? on(type('win')) : null;
  if (s.stage === 'complete') return on(type(s.winSong ? 'win' : 'winCastle'));
  if (s.stage !== 'play' && s.stage !== 'bridge') return null; // sliding down the flag pole
  // Character.activateStar: the secondary player, never a hurry version.
  if (s.star) return on(type('star'), 'minor');
  if (s.hurry >= 0) {
    const w = CONSOLES[String(s.skin)] === 1 ? WARNING.snes : WARNING.nes;
    if (s.hurry < w.secs) return on(song(w.id));
  }
  // Level.as: Bowser on screen.
  if (s.boss) return on(type(s.finalBoss ? 'finalBoss' : 'boss'));
  return on(levelSong(s.skin, s.areaType, s.hurry >= 0, s.theme));
}
