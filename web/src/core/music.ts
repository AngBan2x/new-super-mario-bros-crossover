/**
 * Level music selection (Phase 5A). AS3 sources: managers/SoundManager.changeMusic and games/GameSuperMarioBros.createPlayList.
 * Only the NES Mario skin so far (every skin hears it); other skins, star, death and flag music are Phase 5C.
 */
export const SMB_NES_FILE = 'GameSuperMarioBros_NSF.bin';

export interface Song {
  file: string;
  /** 0-based track index, as libgme takes it (the AS3 numbers are 1-based, MusicInfo.TRACK_OFFSET). */
  track: number;
}

// 1-based NSF track numbers of GameSuperMarioBros (SngOverworld, SngWater, ...).
const OVERWORLD = 1, WATER = 2, UNDERGROUND = 3, CASTLE = 5, WIN_CASTLE = 6, INVINCIBLE = 7, TRANSITION = 8, OVERWORLD_HURRY = 10;

const BY_TYPE: Readonly<Record<string, number>> = {
  normal: OVERWORLD, platform: OVERWORLD, cheepCheep: OVERWORLD, water: WATER, underGround: UNDERGROUND, pipeBonus: UNDERGROUND,
  castle: CASTLE, coinHeaven: INVINCIBLE, intro: TRANSITION,
};
const HURRY: Readonly<Record<number, number>> = { [OVERWORLD]: OVERWORLD_HURRY, [WATER]: 11, [UNDERGROUND]: 12, [CASTLE]: 13, [INVINCIBLE]: 14 };

/** Song of an area (LevelTypes); `hurry` is statMngr.secondsLeft (time running out). */
export function levelSong(areaType: string, hurry: boolean): Song | null {
  const song = BY_TYPE[areaType];
  if (song === undefined) return null;
  return { file: SMB_NES_FILE, track: (hurry ? HURRY[song] ?? OVERWORLD_HURRY : song) - 1 };
}

export interface MusicState { stage: string; alive: boolean; areaId: string; mainArea: string; areaType: string; gameOver?: boolean }

/** What should be playing now; null = silence. */
export function musicFor(s: MusicState): { channel: 'main' | 'minor'; song: Song } | null {
  if (!s.alive || s.gameOver) return null;
  let song: Song | null = null;
  if (s.stage === 'play' || s.stage === 'bridge') song = levelSong(s.areaType, false);
  // Character.getAxe: all sounds off, MusicType.WIN_CASTLE (SngBeatWorld).
  else if (s.stage === 'axe' || s.stage === 'exit' || s.stage === 'thanks') song = { file: SMB_NES_FILE, track: WIN_CASTLE - 1 };
  return song && { channel: s.areaId === s.mainArea ? 'main' : 'minor', song };
}
