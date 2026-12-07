import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { OriginalMusicCatalog, resolveOriginalMusic } from '../utils/music/musicCatalog';
import { resolveCharacterMusicGameClass, resolveMapMusicGameClass } from '../utils/music/musicGameSelection';
import type { CharacterId } from '../types';

const resource = {
  characterId: 1,
  className: 'com.example.Music',
  format: 'nsf',
  bytes: 128,
  sha256: 'abc',
  url: '/music/test.nsf',
};

function makeGame(
  gameClass: string,
  options: Partial<OriginalMusicCatalog['games'][number]> = {}
): OriginalMusicCatalog['games'][number] {
  return {
    gameClass,
    banks: {
      Nsf: { resourceClass: resource.className, available: true, resource },
    },
    songs: [
      { name: 'Overworld', bankVariable: 'Nsf', track: 1, volume: 60, start: 0, fadeStart: 0, format: 'nsf', resourceAvailable: true },
      { name: 'Night', bankVariable: 'Nsf', track: 2, volume: 60, start: 0, fadeStart: 0, format: 'nsf', resourceAvailable: true },
      { name: 'Hurry', bankVariable: 'Nsf', track: 3, volume: 60, start: 0, fadeStart: 0, format: 'nsf', resourceAvailable: true },
      { name: 'Star', bankVariable: 'Nsf', track: 4, volume: 60, start: 0, fadeStart: 0, format: 'nsf', resourceAvailable: true },
    ],
    typePlaylists: [{ musicType: 'LT_NORMAL', songs: ['Overworld'] }],
    themeGroups: [],
    themePlaylists: [],
    hurryVersions: [{ song: 'Overworld', hurrySong: 'Hurry' }],
    overridableMusicTypes: [],
    playlistSource: null,
    playlistSourceGameClass: null,
    playlistSourceResolved: null,
    ...options,
  };
}

function catalog(...games: ReturnType<typeof makeGame>[]): OriginalMusicCatalog {
  return { schemaVersion: 1, resources: [resource], games };
}

describe('original music playlist resolution', () => {
  it('selects the first song from a type playlist and resolves its bank', () => {
    const game = makeGame('GameA', {
      typePlaylists: [{ musicType: 'LT_NORMAL', songs: ['Overworld', 'Night'] }],
    });
    const result = resolveOriginalMusic(catalog(game), {
      playlistGameClass: 'GameA',
      mapGameClass: 'GameA',
      musicType: 'LT_NORMAL',
    });

    expect(result?.song.name).toBe('Overworld');
    expect(result?.resource?.url).toBe('/music/test.nsf');
    expect(result?.selection).toBe('type');
  });

  it('uses a theme playlist when the selected music game is also the map game', () => {
    const game = makeGame('GameA', {
      themeGroups: [{ name: 'TG_NIGHT', theme: 2, set: 3, musicType: null }],
      themePlaylists: [{ themeGroup: 'TG_NIGHT', song: 'Night', levelTypes: ['LT_NORMAL'] }],
    });
    const result = resolveOriginalMusic(catalog(game), {
      playlistGameClass: 'GameA',
      mapGameClass: 'GameA',
      musicType: 'LT_NORMAL',
      theme: 2,
      themeSet: 3,
    });

    expect(result?.song.name).toBe('Night');
    expect(result?.selection).toBe('theme');
  });

  it('applies a map theme music-type override to a character music game', () => {
    const characterGame = makeGame('CharacterGame', {
      typePlaylists: [
        { musicType: 'LT_NORMAL', songs: ['Overworld'] },
        { musicType: 'MT_DARK_EPIC', songs: ['Night'] },
      ],
      overridableMusicTypes: ['LT_NORMAL'],
    });
    const mapGame = makeGame('MapGame', {
      themeGroups: [{ name: 'TG_NIGHT', theme: 2, set: 3, musicType: 'MT_DARK_EPIC' }],
    });
    const result = resolveOriginalMusic(catalog(characterGame, mapGame), {
      playlistGameClass: 'CharacterGame',
      mapGameClass: 'MapGame',
      musicType: 'LT_NORMAL',
      theme: 2,
      themeSet: 3,
    });

    expect(result?.musicType).toBe('MT_DARK_EPIC');
    expect(result?.song.name).toBe('Night');
    expect(result?.selection).toBe('type');
  });

  it('uses an explicit hurry version before the generic HURRY playlist', () => {
    const game = makeGame('GameA', {
      typePlaylists: [
        { musicType: 'LT_NORMAL', songs: ['Overworld'] },
        { musicType: 'HURRY', songs: ['Night'] },
      ],
    });
    const result = resolveOriginalMusic(catalog(game), {
      playlistGameClass: 'GameA',
      mapGameClass: 'GameA',
      musicType: 'LT_NORMAL',
      hurry: true,
      isLevelMusic: true,
    });

    expect(result?.song.name).toBe('Hurry');
    expect(result?.selection).toBe('hurry-version');
  });

  it('falls back to the map game for STAR and selects the secondary player', () => {
    const characterGame = makeGame('CharacterGame', { typePlaylists: [] });
    const mapGame = makeGame('MapGame', {
      typePlaylists: [{ musicType: 'STAR', songs: ['Star'] }],
    });
    const result = resolveOriginalMusic(catalog(characterGame, mapGame), {
      playlistGameClass: 'CharacterGame',
      mapGameClass: 'MapGame',
      musicType: 'LT_NORMAL',
      star: true,
    });

    expect(result?.song.name).toBe('Star');
    expect(result?.slot).toBe('secondary');
    expect(result?.selection).toBe('star');
  });

  it('resolves delegated playlists through their source game without inheriting overrides', () => {
    const source = makeGame('GameSource', {
      typePlaylists: [{ musicType: 'LT_NORMAL', songs: ['Overworld'] }],
      overridableMusicTypes: ['LT_NORMAL'],
    });
    const child = makeGame('GameChild', {
      songs: [],
      typePlaylists: [],
      overridableMusicTypes: [],
      playlistSource: 'Games.source',
      playlistSourceGameClass: 'GameSource',
      playlistSourceResolved: true,
      themeGroups: [{ name: 'TG_NIGHT', theme: 2, set: 3, musicType: 'MT_DARK_EPIC' }],
    });
    const result = resolveOriginalMusic(catalog(source, child), {
      playlistGameClass: 'GameChild',
      mapGameClass: 'GameChild',
      musicType: 'LT_NORMAL',
      theme: 2,
      themeSet: 3,
    });

    expect(result?.song.name).toBe('Overworld');
    expect(result?.gameClass).toBe('GameSource');
    expect(result?.musicType).toBe('LT_NORMAL');
  });
});

const localMusicCatalogPath = 'public/assets/extracted/music-catalog.json';
const realCatalog = existsSync(localMusicCatalogPath)
  ? JSON.parse(readFileSync(localMusicCatalogPath, 'utf8')) as OriginalMusicCatalog
  : null;

describe('extracted original music catalog', () => {
  it.skipIf(!realCatalog)('resolves the original SMB NES normal, hurry and star tracks', () => {
    const catalog = realCatalog as OriginalMusicCatalog;
    const normal = resolveOriginalMusic(catalog, {
      playlistGameClass: 'GameSuperMarioBros',
      mapGameClass: 'GameSuperMarioBros',
      musicType: 'LT_NORMAL',
    });
    const hurry = resolveOriginalMusic(catalog, {
      playlistGameClass: 'GameSuperMarioBros',
      mapGameClass: 'GameSuperMarioBros',
      musicType: 'LT_NORMAL',
      hurry: true,
      isLevelMusic: true,
    });
    const star = resolveOriginalMusic(catalog, {
      playlistGameClass: 'GameSuperMarioBros',
      mapGameClass: 'GameSuperMarioBros',
      musicType: 'LT_NORMAL',
      star: true,
    });

    expect(normal?.song.name).toBe('SngOverworld');
    expect(normal?.song.track).toBe(1);
    expect(normal?.resource?.format).toBe('nsf');
    expect(hurry?.song.name).toBe('SngOverworldHurry');
    expect(hurry?.selection).toBe('hurry-version');
    expect(star?.song.name).toBe('SngInvincible');
    expect(star?.slot).toBe('secondary');
  });

  it.skipIf(!realCatalog)('resolves a real SMB3 night theme playlist and its character-game music override', () => {
    const catalog = realCatalog as OriginalMusicCatalog;
    const mapGame = catalog.games.find((game) => game.gameClass === 'GameSuperMarioBros3');
    const night = mapGame?.themeGroups.find((group) => group.name === 'TG_OVERWORLD_NIGHT');
    expect(night).toBeDefined();

    const mapSelection = resolveOriginalMusic(catalog, {
      playlistGameClass: 'GameSuperMarioBros3',
      mapGameClass: 'GameSuperMarioBros3',
      musicType: 'LT_NORMAL',
      theme: night!.theme,
      themeSet: night!.set,
    });
    const characterSelection = resolveOriginalMusic(catalog, {
      playlistGameClass: 'GameSuperMarioBros',
      mapGameClass: 'GameSuperMarioBros3',
      musicType: 'LT_NORMAL',
      theme: night!.theme,
      themeSet: night!.set,
    });

    expect(mapSelection?.song.name).toBe('SngUnderground');
    expect(mapSelection?.selection).toBe('theme');
    expect(characterSelection?.musicType).toBe('MT_DARK_EPIC');
    expect(characterSelection?.song.name).toBe('SngOverworld');
  });
});

  it('refuses to resolve a delegated playlist when its source class is missing', () => {
    const child = makeGame('GameChild', {
      songs: [],
      typePlaylists: [],
      playlistSource: 'Games.missing',
      playlistSourceGameClass: null,
      playlistSourceResolved: false,
    });
    expect(resolveOriginalMusic(catalog(child), {
      playlistGameClass: 'GameChild',
      mapGameClass: 'GameChild',
      musicType: 'LT_NORMAL',
    })).toBeNull();
  });

describe('original character and map music-game mapping', () => {
  it.skipIf(!realCatalog)('maps all default playable character skins to their original game playlists', () => {
    const catalog = realCatalog as OriginalMusicCatalog;
    const expected: Array<[CharacterId, string]> = [
      ['mario', 'GameSuperMarioBros'],
      ['luigi', 'GameSuperMarioBrosLostLevels'],
      ['link', 'GameZelda'],
      ['megaman', 'GameMegaMan'],
      ['bass', 'GameMegaMan10'],
      ['samus', 'GameMetroid'],
      ['simon', 'GameCastlevania'],
      ['bill', 'GameContra'],
      ['ryu', 'GameNinjaGaiden'],
      ['sophia', 'GameBlasterMaster'],
    ];

    for (const [characterId, gameClass] of expected) {
      expect(resolveCharacterMusicGameClass(catalog, characterId, 0), characterId).toBe(gameClass);
    }
    expect(resolveCharacterMusicGameClass(catalog, 'mario', 999)).toBeNull();
    expect(resolveMapMusicGameClass(catalog, 999)).toBeNull();
    expect(resolveCharacterMusicGameClass(catalog, 'mario', 13)).toBe('GameSuperMarioBrosAtari');
    expect(resolveCharacterMusicGameClass(catalog, 'megaman', 5)).toBe('GameMegaMan5Gb');
    expect(resolveCharacterMusicGameClass(catalog, 'sophia', 3)).toBe('GameBlasterMasterEnemyBelow');
  });

  it.skipIf(!realCatalog)('maps every selectable map skin to its source game class', () => {
    const catalog = realCatalog as OriginalMusicCatalog;
    const expected = [
      'GameSuperMarioBros',
      'GameSuperMarioBrosSnes',
      'GameSuperMarioLand2',
      'GameSuperMarioBros3',
      'GameSuperMarioBros3Snes',
      'GameDemonReturns',
      'GameBlasterMaster',
      'GameInvisible',
      'GameSuperMarioBrosAtari',
      'GameZeldaAdventureOfLink',
      'GameSuperMarioWorld',
      'GameSuperMarioBrosLostLevels',
      'GameSuperMarioBros2',
      'GameSuperMarioBros2Snes',
      'GameSuperMarioBrosSpecial',
      'GameCastlevania',
      'GameSuperMarioBrosAllNightNippon',
    ];

    expected.forEach((gameClass, mapSkin) => {
      expect(resolveMapMusicGameClass(catalog, mapSkin), String(mapSkin)).toBe(gameClass);
    });
  });
});
