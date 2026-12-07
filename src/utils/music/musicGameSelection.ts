import { CHAR_META } from '../../data/catalog';
import type { CharacterId } from '../../types';
import type { OriginalMusicCatalog } from './musicCatalog';

const MAP_SKIN_GAME_CLASS: Record<number, string> = {
  0: 'GameSuperMarioBros',
  1: 'GameSuperMarioBrosSnes',
  2: 'GameSuperMarioLand2',
  3: 'GameSuperMarioBros3',
  4: 'GameSuperMarioBros3Snes',
  5: 'GameDemonReturns',
  6: 'GameBlasterMaster',
  7: 'GameInvisible',
  8: 'GameSuperMarioBrosAtari',
  9: 'GameZeldaAdventureOfLink',
  10: 'GameSuperMarioWorld',
  11: 'GameSuperMarioBrosLostLevels',
  12: 'GameSuperMarioBros2',
  13: 'GameSuperMarioBros2Snes',
  14: 'GameSuperMarioBrosSpecial',
  15: 'GameCastlevania',
  16: 'GameSuperMarioBrosAllNightNippon',
};

// Only explicit source-game-to-Game.as correspondences are listed. Unknown skins
// return null instead of borrowing a similarly named game's soundtrack.
const SOURCE_GAME_CLASS: Record<string, string> = {
  'Super Mario Bros.': 'GameSuperMarioBros',
  'Super Mario All-Stars': 'GameSuperMarioBrosSnes',
  'Super Mario Land 2': 'GameSuperMarioLand2',
  'Super Mario Bros. 3': 'GameSuperMarioBros3',
  'Super Mario World': 'GameSuperMarioWorld',
  'Super Mario Bros. 2': 'GameSuperMarioBros2',
  'Super Mario Land': 'GameSuperMarioLand',
  'SMB: The Lost Levels': 'GameSuperMarioBrosLostLevels',
  'SMB Special': 'GameSuperMarioBrosSpecial',
  'SMB 2600': 'GameSuperMarioBrosAtari',
  'Mario Bros. 2600': 'GameSuperMarioBrosAtari',
  'Legend of Zelda': 'GameZelda',
  'BS The Legend of Zelda': 'GameZeldaBs',
  'Adventure of Link': 'GameZeldaAdventureOfLink',
  'A Link to the Past': 'GameZeldaLinkToThePast',
  'Link’s Awakening': 'GameZeldaLinksAwakening',
  'Mega Man': 'GameMegaMan',
  'Mega Man 1–6': 'GameMegaMan',
  'Mega Man 2': 'GameMegaMan2',
  'Mega Man 3': 'GameMegaMan3',
  'Mega Man 4': 'GameMegaMan4',
  'Mega Man 5': 'GameMegaMan5',
  'Mega Man 6': 'GameMegaMan6',
  'Mega Man 9': 'GameMegaMan9',
  'Mega Man 10': 'GameMegaMan10',
  'Mega Man GB': 'GameMegaManGb',
  'Mega Man V': 'GameMegaMan5Gb',
  'Mega Man & Bass': 'GameMegaManAndBass',
  'Rockman & Forte': 'GameMegaManAndBass',
  Metroid: 'GameMetroid',
  'Metroid II': 'GameMetroid2',
  'Super Metroid': 'GameSuperMetroid',
  Castlevania: 'GameCastlevania',
  'Castlevania II': 'GameCastlevania2',
  'Castlevania III': 'GameCastlevania3',
  'Castlevania II GB': 'GameCastlevaniaAdventure',
  'Castlevania Legends': 'GameCastlevaniaLegends',
  'Dracula X': 'GameCastlevaniaDraculaX',
  'Super Castlevania IV': 'GameSuperCastlevania4',
  Contra: 'GameContra',
  'Contra III': 'GameContra3',
  'Super C': 'GameSuperC',
  'Operation C': 'GameOperationC',
  'Ninja Gaiden': 'GameNinjaGaiden',
  'Ninja Gaiden II': 'GameNinjaGaiden2',
  'Ninja Gaiden SMS': 'GameNinjaGaidenSms',
  'Ninja Gaiden Trilogy': 'GameNinjaGaidenSnes',
  'NG Shadow': 'GameNinjaGaidenShadow',
  'Shadow of the Ninja': 'GameShadowOfTheNinja',
  'Blaster Master': 'GameBlasterMaster',
  'BM: Enemy Below': 'GameBlasterMasterEnemyBelow',
  'Final Fantasy': 'GameFinalFantasy',
  'Final Fantasy 3': 'GameFinalFantasy3',
  'Final Fantasy 4': 'GameFinalFantasy4',
  'Final Fantasy 5': 'GameFinalFantasy5',
  'Final Fantasy 6': 'GameFinalFantasy6',
  'Dragon Warrior': 'GameDragonWarrior',
  'Dragon Warrior GB': 'GameDragonWarriorGb',
  'Dragon Warrior SNES': 'GameDragonWarriorSnes',
  'Kid Icarus': 'GameKidIcarus',
  "Arkista's Ring": 'GameArkistasRing',
  'Arkista’s Ring': 'GameArkistasRing',
  'Arkistas Ring': 'GameArkistasRing',
  'Krion Conquest': 'GameKrionConquest',
  'Life Force': 'GameLifeForce',
  Gradius: 'GameGradius',
  'Gradius 2': 'GameGradius2',
  'River City Ransom': 'GameRiverCityRansom',
  Tetris: 'GameTetris',
  'Tetris GB': 'GameTetrisGb',
  'Tetris/Dr. Mario': 'GameTetrisDrMario',
};

const SKIN_NAME_OVERRIDES: Record<string, string> = {
  'SMB3 All-Stars': 'GameSuperMarioBros3Snes',
  'SMB2 All-Stars': 'GameSuperMarioBros2Snes',
  'Zelda II: Adventure of Link': 'GameZeldaAdventureOfLink',
  'Oracle of Ages': 'GameZeldaOracleOfAges',
  'Oracle of Seasons': 'GameZeldaOracleOfSeasons',
};

function hasGame(catalog: OriginalMusicCatalog, gameClass: string | undefined): gameClass is string {
  return Boolean(gameClass && catalog.games.some((game) => game.gameClass === gameClass));
}

export function resolveMapMusicGameClass(catalog: OriginalMusicCatalog, mapSkin: number): string | null {
  const gameClass = MAP_SKIN_GAME_CLASS[mapSkin];
  return hasGame(catalog, gameClass) ? gameClass : null;
}

export function resolveCharacterMusicGameClass(
  catalog: OriginalMusicCatalog,
  characterId: CharacterId,
  skinNum: number
): string | null {
  const meta = CHAR_META[characterId];
  if (!meta) return null;
  const skin = meta.defaultSkins.find((entry) => entry.skinNum === skinNum);
  if (!skin) return null;

  const gameClass = SKIN_NAME_OVERRIDES[skin.name] ?? SOURCE_GAME_CLASS[skin.sourceGame];
  return hasGame(catalog, gameClass) ? gameClass : null;
}

export interface MusicGameSelection {
  playlistGameClass: string;
  mapGameClass: string;
}

export function resolveMusicGameSelection(
  catalog: OriginalMusicCatalog,
  input: { characterId: CharacterId; characterSkin: number; mapSkin: number }
): MusicGameSelection | null {
  const playlistGameClass = resolveCharacterMusicGameClass(catalog, input.characterId, input.characterSkin);
  const mapGameClass = resolveMapMusicGameClass(catalog, input.mapSkin);
  if (!playlistGameClass || !mapGameClass) return null;
  return { playlistGameClass, mapGameClass };
}
