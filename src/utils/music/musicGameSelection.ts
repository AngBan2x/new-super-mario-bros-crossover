import type { CharacterId } from '../../types';
import type { OriginalMusicCatalog } from './musicCatalog';
import { ORIGINAL_SKIN_MUSIC_GAMES } from './originalSkinMusicGames';

type ConsoleType = 0 | 1 | 2;
type MusicSet = 0 | 1 | 2;
type MusicType = 0 | 1 | 2 | 3 | 4 | 5;

interface SkinMusicEntry {
  consoleType: ConsoleType;
  games: readonly string[];
}

export interface MusicGameSelection {
  playlistGameClass: string;
  mapGameClass: string;
  consoleType: ConsoleType;
  musicSet: MusicSet;
}

function catalogHasGame(catalog: OriginalMusicCatalog, gameClass: string | undefined): gameClass is string {
  return Boolean(gameClass && gameClass !== 'Game' && catalog.games.some((game) => game.gameClass === gameClass));
}

function getSkinEntry(
  collection: Record<string, Record<string, SkinMusicEntry>>,
  owner: string,
  skinNum: number,
): SkinMusicEntry | null {
  return collection[owner]?.[String(skinNum)] ?? null;
}

function getConsoleType(musicType: MusicType, characterSkin: SkinMusicEntry, mapSkin: SkinMusicEntry): ConsoleType {
  if (musicType === 3) return characterSkin.consoleType;
  if (musicType === 4) return mapSkin.consoleType;
  if (musicType === 5) return Math.floor(Math.random() * 3) as ConsoleType;
  return musicType as ConsoleType;
}

/** Mirrors GameSettings.getMusicSet() and getMusicConsole(), then selects Games[] by console index. */
export function resolveMusicGameSelection(
  catalog: OriginalMusicCatalog,
  input: {
    characterId: CharacterId;
    characterSkin: number;
    mapSkin: number;
    musicSet?: number;
    musicType?: number;
  },
): MusicGameSelection | null {
  const characterSkin = getSkinEntry(
    ORIGINAL_SKIN_MUSIC_GAMES.characters as unknown as Record<string, Record<string, SkinMusicEntry>>,
    input.characterId,
    input.characterSkin,
  );
  const mapSkin = getSkinEntry(ORIGINAL_SKIN_MUSIC_GAMES.mapSkins as unknown as Record<string, Record<string, SkinMusicEntry>>, 'map', input.mapSkin);
  if (!characterSkin || !mapSkin) return null;

  // MusicSets.RANDOM chooses CHARACTER or MAP; the default is CHARACTER.
  const musicSet = (input.musicSet ?? 0) === 2
    ? (Math.floor(Math.random() * 2) as 0 | 1)
    : ((input.musicSet ?? 0) === 1 ? 1 : 0);
  const musicType = (input.musicType ?? 3) as MusicType;
  const consoleType = getConsoleType(musicType, characterSkin, mapSkin);
  const mapGameClass = mapSkin.games[consoleType];
  const playlistSkin = musicSet === 1 ? mapSkin : characterSkin;
  const playlistGameClass = playlistSkin.games[consoleType];

  if (!catalogHasGame(catalog, playlistGameClass) || !catalogHasGame(catalog, mapGameClass)) return null;
  return { playlistGameClass, mapGameClass, consoleType, musicSet };
}

export function resolveCharacterMusicGameClass(
  catalog: OriginalMusicCatalog,
  characterId: CharacterId,
  skinNum: number,
  consoleType: ConsoleType,
): string | null {
  const skin = getSkinEntry(ORIGINAL_SKIN_MUSIC_GAMES.characters as unknown as Record<string, Record<string, SkinMusicEntry>>, characterId, skinNum);
  const gameClass = skin?.games[consoleType];
  return catalogHasGame(catalog, gameClass) ? gameClass : null;
}

export function resolveMapMusicGameClass(
  catalog: OriginalMusicCatalog,
  mapSkinNum: number,
  consoleType: ConsoleType,
): string | null {
  const skin = getSkinEntry(ORIGINAL_SKIN_MUSIC_GAMES.mapSkins as unknown as Record<string, Record<string, SkinMusicEntry>>, 'map', mapSkinNum);
  const gameClass = skin?.games[consoleType];
  return catalogHasGame(catalog, gameClass) ? gameClass : null;
}
