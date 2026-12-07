export type OriginalMusicSlot = 'primary' | 'secondary';

export interface OriginalMusicResource {
  characterId: number;
  className: string;
  format: string;
  bytes: number;
  sha256: string;
  url: string;
}

export interface OriginalMusicBank {
  resourceClass: string | null;
  available: boolean;
  resource: OriginalMusicResource | null;
}

export interface OriginalMusicSong {
  name: string;
  bankVariable: string;
  track: number;
  volume: number;
  start: number;
  fadeStart: number;
  format: string | null;
  resourceAvailable: boolean;
}

export interface OriginalMusicGame {
  gameClass: string;
  banks: Record<string, OriginalMusicBank>;
  songs: OriginalMusicSong[];
  typePlaylists: Array<{ musicType: string; songs: string[] }>;
  themeGroups: Array<{ name: string; theme: number; set: number; musicType: string | null }>;
  themePlaylists: Array<{ themeGroup: string; song: string; levelTypes: string[] }>;
  hurryVersions: Array<{ song: string; hurrySong: string }>;
  overridableMusicTypes: string[];
  playlistSource: string | null;
  playlistSourceGameClass: string | null;
  playlistSourceResolved: boolean | null;
}

export interface OriginalMusicCatalog {
  schemaVersion: number;
  resources: OriginalMusicResource[];
  games: OriginalMusicGame[];
}

export interface OriginalMusicRequest {
  /** Game chosen by the original MusicSet/ConsoleType selection. */
  playlistGameClass: string;
  /** Game attached to the current map skin; supplies the active ThemeGroup. */
  mapGameClass: string;
  musicType: string;
  theme?: number;
  themeSet?: number;
  hurry?: boolean;
  isLevelMusic?: boolean;
  star?: boolean;
  slot?: OriginalMusicSlot;
}

export interface ResolvedOriginalMusic {
  gameClass: string;
  song: OriginalMusicSong;
  resource: OriginalMusicResource | null;
  musicType: string;
  slot: OriginalMusicSlot;
  selection: 'theme' | 'type' | 'hurry-version' | 'hurry-playlist' | 'star';
}

function playlistSource(game: OriginalMusicGame, games: Map<string, OriginalMusicGame>): OriginalMusicGame | null {
  if (!game.playlistSource && !game.playlistSourceGameClass) return game;
  if (!game.playlistSourceResolved || !game.playlistSourceGameClass) return null;
  return games.get(game.playlistSourceGameClass) ?? null;
}

function findSong(
  game: OriginalMusicGame,
  source: OriginalMusicGame,
  name: string
): { song: OriginalMusicSong; owner: OriginalMusicGame } | null {
  const local = game.songs.find((song) => song.name === name);
  if (local) return { song: local, owner: game };
  const inherited = source.songs.find((song) => song.name === name);
  return inherited ? { song: inherited, owner: source } : null;
}

function getTypeSongName(
  game: OriginalMusicGame,
  source: OriginalMusicGame,
  musicType: string
): string | null {
  const local = game.typePlaylists.find((playlist) => playlist.musicType === musicType);
  const inherited = source.typePlaylists.find((playlist) => playlist.musicType === musicType);
  const playlist = local ?? inherited;
  return playlist?.songs[0] ?? null;
}

function getHurrySongName(
  game: OriginalMusicGame,
  source: OriginalMusicGame,
  songName: string
): string | null {
  const local = game.hurryVersions.find((entry) => entry.song === songName);
  const inherited = source.hurryVersions.find((entry) => entry.song === songName);
  return (local ?? inherited)?.hurrySong ?? null;
}

function getThemeSongName(
  game: OriginalMusicGame,
  source: OriginalMusicGame,
  theme: number,
  themeSet: number,
  musicType: string
): string | null {
  const allGroups = [...source.themeGroups, ...game.themeGroups];
  const groupNames = new Set(
    allGroups
      .filter((group) => group.theme === theme && group.set === themeSet)
      .map((group) => group.name)
  );
  const playlists = [...source.themePlaylists, ...game.themePlaylists];
  const matches = playlists.filter((playlist) => (
    groupNames.has(playlist.themeGroup) && playlist.levelTypes.includes(musicType)
  ));
  const selected = matches[matches.length - 1];
  return selected?.song ?? null;
}

/**
 * Mirrors Game.getSongFromTypePlayList(), getSongFromThemePlayList(),
 * getOverridedMusicType() and getHurryVersionOfSong() for a selected game pair.
 * The caller resolves character/map game classes and current theme identifiers.
 */
export function resolveOriginalMusic(
  catalog: OriginalMusicCatalog,
  request: OriginalMusicRequest
): ResolvedOriginalMusic | null {
  const games = new Map(catalog.games.map((game) => [game.gameClass, game]));
  const selectedGame = games.get(request.playlistGameClass);
  const mapGame = games.get(request.mapGameClass);
  if (!selectedGame || !mapGame) return null;

  let game = selectedGame;
  let source = playlistSource(game, games);
  if (!source) return null;
  let musicType = request.musicType;
  let slot = request.slot ?? 'primary';
  let selection: ResolvedOriginalMusic['selection'] = 'type';
  let songName: string | null = null;

  if (request.star) {
    songName = getTypeSongName(game, source, 'STAR');
    if (!songName && game.gameClass !== mapGame.gameClass) {
      game = mapGame;
      source = playlistSource(game, games);
      if (!source) return null;
      songName = getTypeSongName(game, source, 'STAR');
    }
    slot = 'secondary';
    selection = 'star';
  } else {
    const themeGroup = request.theme === undefined || request.themeSet === undefined
      ? undefined
      : mapGame.themeGroups.find((group) => (
        group.theme === request.theme && group.set === request.themeSet
      ));

    if (
      themeGroup?.musicType &&
      game.gameClass !== mapGame.gameClass &&
      game.overridableMusicTypes.includes(musicType)
    ) {
      musicType = themeGroup.musicType;
    }

    if (
      themeGroup &&
      game.gameClass === mapGame.gameClass &&
      request.theme !== undefined &&
      request.themeSet !== undefined
    ) {
      songName = getThemeSongName(game, source, request.theme, request.themeSet, musicType);
      if (songName) selection = 'theme';
    }

    if (!songName) songName = getTypeSongName(game, source, musicType);

    if (songName && request.isLevelMusic && request.hurry) {
      const hurrySong = getHurrySongName(game, source, songName);
      if (hurrySong) {
        songName = hurrySong;
        selection = 'hurry-version';
      } else {
        const hurryPlaylistSong = getTypeSongName(game, source, 'HURRY');
        if (hurryPlaylistSong) {
          songName = hurryPlaylistSong;
          selection = 'hurry-playlist';
        }
      }
    }
  }

  if (!songName) return null;
  const resolved = findSong(game, source, songName);
  if (!resolved) return null;
  const bank = resolved.owner.banks[resolved.song.bankVariable];
  return {
    gameClass: resolved.owner.gameClass,
    song: resolved.song,
    resource: bank?.resource ?? null,
    musicType,
    slot,
    selection,
  };
}
