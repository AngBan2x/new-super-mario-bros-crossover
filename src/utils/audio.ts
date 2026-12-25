/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import characterMusicTablesJson from '../data/characterMusicTables.json';
import musicTablesJson from '../data/musicTables.json';
import { assets } from '../engine/assets';
import {
  AreaType,
  CharacterId,
  CoinSoundOption,
  MusicConsoleOption,
  MusicSetOption,
} from '../types';

export interface SongSpec {
  manifestKey: string;
  track: number;
  volume: number;
  start?: number;
  hurry?: SongSpec;
}

export interface BgmContext {
  mapSkin?: number;
  themeNum?: number;
  setNum?: number;
  musicType?: string;
  charId?: CharacterId;
  charSkin?: number;
}

// MegaManBase.as line 67: public static const PROTO_MAN_SKIN:Array = [ 3, 4, 5, 8, 9, 19 ];
const PROTO_MAN_SKIN_SET = new Set([3, 4, 5, 8, 9, 19]);

export const ONE_SHOT_MUSIC_TYPES = new Set([
  'DIE',
  'WIN',
  'WIN_CASTLE',
  'INTRO_LEVEL',
  'GAME_OVER',
  'TIME_UP_WARNING',
  'CHOOSE_CHARACTER',
  'CONTRA_TITLE',
]);

interface MusicTablesFile {
  skins: Record<
    string,
    {
      gameClass: string;
      overridableMusicTypes: string[];
      typePlayList: Record<string, SongSpec>;
      themePlayList?: Record<string, Record<string, SongSpec>>;
    }
  >;
}

interface CharacterMusicTablesFile {
  gamePlaylists: Record<
    string,
    {
      overridableMusicTypes: string[];
      typePlayList: Record<string, SongSpec>;
      themePlayList?: Record<string, Record<string, SongSpec>>;
      extraSongs?: Record<string, SongSpec>;
    }
  >;
  mapSkinGames: Record<string, { console: number; games: Array<string | null> }>;
  charSkinGames: Record<
    string,
    Record<string, { console: number; games: Array<string | null> }>
  >;
}

const MUSIC_TABLES = musicTablesJson as unknown as MusicTablesFile;
const CHAR_MUSIC_TABLES = characterMusicTablesJson as unknown as CharacterMusicTablesFile;

const GME_BUFFER_FRAMES = 4096;

interface LibGmeModule {
  ccall: (ident: string, returnType: string | null, argTypes: string[], args: unknown[]) => number;
  getValue: (ptr: number, type: string) => number;
  _malloc: (size: number) => number;
  _free: (ptr: number) => void;
  HEAPU8: Uint8Array;
  HEAP16: Int16Array;
}

export function resolveEffectiveConsoleIndex(
  track: string,
  ctx: BgmContext,
  musicConsole: MusicConsoleOption = 'map'
): number {
  const normalizedTrack = track === 'INTRO_LEVEL' ? 'CHOOSE_CHARACTER' : track;
  const mapEntry = CHAR_MUSIC_TABLES.mapSkinGames[String(Math.max(0, ctx.mapSkin ?? 0))];
  const charEntry =
    CHAR_MUSIC_TABLES.charSkinGames[ctx.charId ?? 'mario']?.[String(Math.max(0, ctx.charSkin ?? 0))] ||
    CHAR_MUSIC_TABLES.charSkinGames[ctx.charId ?? 'mario']?.['0'];

  if (musicConsole === 'nes') return 0;
  if (musicConsole === 'snes') return 1;
  if (musicConsole === 'gb') return 2;
  if (musicConsole === 'character') {
    if (normalizedTrack === 'CHAR_SEL' || normalizedTrack === 'TITLE_SCREEN') {
      return mapEntry?.console ?? 0;
    }
    return charEntry?.console ?? mapEntry?.console ?? 0;
  }
  if (musicConsole === 'random') {
    return ((ctx.mapSkin ?? 0) + (ctx.themeNum ?? 1)) % 3;
  }
  return mapEntry?.console ?? 0;
}

export function resolveBgmSongSpec(
  track: AreaType | 'star' | string,
  hurry: boolean,
  ctx: BgmContext,
  musicConsole: MusicConsoleOption = 'map',
  musicSet: MusicSetOption = 'map'
): { song: SongSpec; tempoBoost: number; resolvedMusicType: string; loop: boolean } | null {
  if (track === 'CONTRA_TITLE') {
    const contraTitle = CHAR_MUSIC_TABLES.gamePlaylists.GameContra?.extraSongs?.SngTitle;
    if (contraTitle) {
      return { song: contraTitle, tempoBoost: 1, resolvedMusicType: 'CONTRA_TITLE', loop: false };
    }
  }

  if (track === 'TIME_UP_WARNING') {
    const snesWarn =
      CHAR_MUSIC_TABLES.gamePlaylists.GameSuperMarioBrosSnes?.extraSongs?.SngTimeUpWarning;
    if (snesWarn) {
      return {
        song: snesWarn,
        tempoBoost: 1,
        resolvedMusicType: 'TIME_UP_WARNING',
        loop: false,
      };
    }
  }

  // AS3 MusicType.CHOOSE_CHARACTER = "INTRO_LEVEL"; playlists key it under CHOOSE_CHARACTER.
  const normalizedTrack = track === 'INTRO_LEVEL' ? 'CHOOSE_CHARACTER' : track;
  const isOneShot = ONE_SHOT_MUSIC_TYPES.has(track) || ONE_SHOT_MUSIC_TYPES.has(normalizedTrack);
  const loop = !isOneShot;
  const skinKey = String(Math.max(0, ctx.mapSkin ?? 0));
  const skin = MUSIC_TABLES.skins[skinKey] || MUSIC_TABLES.skins['0'];

  const consoleIdx = Math.max(0, Math.min(2, resolveEffectiveConsoleIndex(normalizedTrack, ctx, musicConsole)));
  const mapGames = CHAR_MUSIC_TABLES.mapSkinGames[skinKey]?.games;
  const charId = ctx.charId ?? 'mario';
  const charSkinKey = String(Math.max(0, ctx.charSkin ?? 0));
  const charGames =
    CHAR_MUSIC_TABLES.charSkinGames[charId]?.[charSkinKey]?.games ||
    CHAR_MUSIC_TABLES.charSkinGames[charId]?.['0']?.games;

  const resolvedMusicSet: 'map' | 'character' =
    musicSet === 'random'
      ? (((ctx.mapSkin ?? 0) + (ctx.themeNum ?? 1) + (ctx.setNum ?? 1)) % 2 === 0 ? 'character' : 'map')
      : musicSet;

  // SoundManager.as: CHOOSE_CHARACTER & DIE always come from character skin games;
  // CHAR_SEL & TITLE_SCREEN always come from map skin games.
  const useMapGames =
    (resolvedMusicSet === 'map' || normalizedTrack === 'CHAR_SEL' || normalizedTrack === 'TITLE_SCREEN') &&
    normalizedTrack !== 'CHOOSE_CHARACTER' &&
    normalizedTrack !== 'DIE';

  let pickedGames = useMapGames ? mapGames : charGames;
  if (!pickedGames || pickedGames.length === 0) {
    pickedGames = mapGames || charGames;
  }

  const realGames = pickedGames?.slice(0, 3);
  const selectedGameClass =
    realGames?.[consoleIdx] || realGames?.[0] || skin?.gameClass || 'GameSuperMarioBros';
  const gamePlaylist = CHAR_MUSIC_TABLES.gamePlaylists[selectedGameClass];

  // Proto Man whistle override on CHOOSE_CHARACTER
  if (
    normalizedTrack === 'CHOOSE_CHARACTER' &&
    charId === 'megaman' &&
    PROTO_MAN_SKIN_SET.has(ctx.charSkin ?? 0)
  ) {
    const whistleSong =
      consoleIdx === 0
        ? CHAR_MUSIC_TABLES.gamePlaylists.GameMegaMan9?.extraSongs?.SngProtoManWhistle
        : consoleIdx === 1
          ? CHAR_MUSIC_TABLES.gamePlaylists.GameMegaMan7?.extraSongs?.SngProtoManWhistle
          : CHAR_MUSIC_TABLES.gamePlaylists.GameMegaMan4Gb?.extraSongs?.SngProtoWhistle;
    if (whistleSong) {
      return {
        song: whistleSong,
        tempoBoost: 1,
        resolvedMusicType: 'CHOOSE_CHARACTER',
        loop: false,
      };
    }
  }

  if (normalizedTrack === 'star' || normalizedTrack === 'STAR') {
    const base =
      gamePlaylist?.typePlayList?.STAR ||
      CHAR_MUSIC_TABLES.gamePlaylists[mapGames?.[consoleIdx] || '']?.typePlayList?.STAR ||
      skin?.typePlayList.STAR;
    if (!base) return null;
    if (hurry) {
      if (base.hurry) return { song: base.hurry, tempoBoost: 1, resolvedMusicType: 'STAR', loop };
      return { song: base, tempoBoost: 1.35, resolvedMusicType: 'STAR', loop };
    }
    return { song: base, tempoBoost: 1, resolvedMusicType: 'STAR', loop };
  }

  let effectiveType = normalizedTrack;
  const overridable = gamePlaylist?.overridableMusicTypes || skin?.overridableMusicTypes || [];
  if (ctx.musicType && !isOneShot && normalizedTrack !== 'TITLE_SCREEN' && normalizedTrack !== 'CHAR_SEL') {
    const normalizedOverride =
      ctx.musicType === 'MT_DARK_EPIC' ? 'darkEpic' : ctx.musicType;
    if (overridable.includes(normalizedTrack)) {
      effectiveType = normalizedOverride;
    }
  }

  const tgKey = `${ctx.themeNum ?? 1}:${ctx.setNum ?? 1}`;
  const mapGameAtConsole = mapGames?.[consoleIdx] || mapGames?.[0];
  const isMapGame = Boolean(mapGameAtConsole) && selectedGameClass === mapGameAtConsole;

  let base: SongSpec | undefined =
    (isMapGame ? gamePlaylist?.themePlayList?.[tgKey]?.[effectiveType] : undefined) ||
    (isMapGame && selectedGameClass === skin?.gameClass ? skin?.themePlayList?.[tgKey]?.[effectiveType] : undefined) ||
    gamePlaylist?.typePlayList?.[effectiveType] ||
    (effectiveType === 'FINAL_BOSS' ? gamePlaylist?.typePlayList?.BOSS : undefined) ||
    (isMapGame ? skin?.typePlayList?.[effectiveType] : undefined);

  if (!base && normalizedTrack === 'CHOOSE_CHARACTER') {
    base =
      CHAR_MUSIC_TABLES.gamePlaylists[charGames?.[consoleIdx] || '']?.typePlayList?.CHOOSE_CHARACTER ||
      CHAR_MUSIC_TABLES.gamePlaylists[mapGames?.[consoleIdx] || '']?.typePlayList?.CHOOSE_CHARACTER ||
      CHAR_MUSIC_TABLES.gamePlaylists.GameSuperMarioBros?.typePlayList?.CHOOSE_CHARACTER;
  }

  if (!base && !isOneShot && normalizedTrack !== 'BOSS' && normalizedTrack !== 'FINAL_BOSS') {
    base = gamePlaylist?.typePlayList?.normal || skin?.typePlayList?.normal;
  }

  if (!base) return null;

  if (hurry && !isOneShot) {
    if (base.hurry) {
      return { song: base.hurry, tempoBoost: 1, resolvedMusicType: effectiveType, loop };
    }
    const hurryTrack = gamePlaylist?.typePlayList?.HURRY || skin?.typePlayList?.HURRY;
    if (hurryTrack) {
      return { song: hurryTrack, tempoBoost: 1, resolvedMusicType: effectiveType, loop };
    }
    return { song: base, tempoBoost: 1.35, resolvedMusicType: effectiveType, loop };
  }

  return { song: base, tempoBoost: 1, resolvedMusicType: effectiveType, loop };
}

export type SoundCue =
  | 'jump'
  | 'bigJump'
  | 'linkJump'
  | 'swim'
  | 'stomp'
  | 'kick'
  | 'bump'
  | 'brickBreak'
  | 'coin'
  | 'powerupAppear'
  | 'powerup'
  | 'powerdown'
  | '1up'
  | 'fireball'
  | 'pipe'
  | 'flagpole'
  | 'stageClear'
  | 'worldClear'
  | 'die'
  | 'gameOver'
  | 'pause'
  | 'cursor'
  | 'points'
  | 'bridgeBreak'
  | 'checkpoint'
  | 'spring'
  | 'vine'
  // Character combat & action SFX
  | 'swordSlash'
  | 'swordBeam'
  | 'boomerang'
  | 'bow'
  | 'bomb'
  | 'linkSetBomb'
  | 'linkSelectItem'
  | 'linkHitEnemy'
  | 'linkHitArmor'
  | 'linkKillEnemy'
  | 'linkGetItem'
  | 'linkGetHeart'
  | 'linkTakeDamage'
  | 'linkDie'
  | 'linkIntroLevel'
  | 'megaBuster'
  | 'chargeShot'
  | 'chargeShotWeak'
  | 'chargeStart'
  | 'chargeLoop'
  | 'chargeHeatStart'
  | 'chargeHeatLoop'
  | 'chargeKick'
  | 'screwCrusher'
  | 'waterShield'
  | 'waterShieldExpand'
  | 'megaManMetalBlade'
  | 'megaManPharaohSmall'
  | 'megaManPharaohBig'
  | 'megaManIceSlasher'
  | 'megaManIceHit'
  | 'megaManMagmaBazooka'
  | 'megaManLand'
  | 'megaManDeflect'
  | 'megaManTeleport'
  | 'megaManGetEnergy'
  | 'megaManGetEnergyLoop'
  | 'megaManGetNewLife'
  | 'megaManTakeDamage'
  | 'megaManDie'
  | 'megaManDieAlt'
  | 'samusShot'
  | 'samusShortBeam'
  | 'samusWaveBeam'
  | 'samusIce'
  | 'samusMissile'
  | 'samusJump'
  | 'samusStep'
  | 'samusLand'
  | 'samusMorphBall'
  | 'samusScrewAttack'
  | 'samusBombSet'
  | 'samusBombExplode'
  | 'samusBulletProof'
  | 'samusHitEnemy'
  | 'samusGetEnergy'
  | 'samusGetMissile'
  | 'samusTakeDamage'
  | 'samusDie'
  | 'pitJump'
  | 'pitShoot'
  | 'whip'
  | 'flameWhip'
  | 'dagger'
  | 'axe'
  | 'cross'
  | 'holyWater'
  | 'stopwatch'
  | 'rosary'
  | 'simonGetHeart'
  | 'simonGetWeapon'
  | 'simonHitEnemy'
  | 'simonHitEnemyC2'
  | 'simonKillEnemy'
  | 'simonKillEnemyC2'
  | 'simonTakeDamage'
  | 'billShot'
  | 'billMachine'
  | 'billSpread'
  | 'billLaser'
  | 'billFlare'
  | 'billLand'
  | 'billShotHit'
  | 'billEnemyExplode'
  | 'billGetItem'
  | 'billDie'
  | 'billElectrocute'
  | 'ryuSlash'
  | 'ryuJump'
  | 'ryuJumpSlash'
  | 'shuriken'
  | 'windmillShuriken'
  | 'fireWheel'
  | 'dragonBall'
  | 'ryuAttackArmor'
  | 'ryuDamageEnemy'
  | 'ryuKillEnemy'
  | 'ryuGetPickup'
  | 'ryuGetScroll'
  | 'ryuTakeDamage'
  | 'sophiaJump'
  | 'sophiaLand'
  | 'sophiaHover'
  | 'sophiaOpen'
  | 'sophiaCannon'
  | 'sophiaHyper'
  | 'sophiaCrusher'
  | 'sophiaMissile'
  | 'sophiaGetPickup'
  | 'sophiaBulletExplode'
  | 'sophiaKillEnemy'
  | 'sophiaDie'
  | 'sophiaHitEnemy'
  | 'sophiaSelectWeapon'
  | 'sophiaTakeDamage'
  | 'secondsLeftIntro'
  | 'bowserFire'
  | 'bowserFall'
  | 'bulletCannon'
  | 'enemyHit'
  | 'freeze';

export const EXTRACTED_BUFFER_MAP: Partial<Record<SoundCue, string>> = {
  jump: 'MarioJumpSmallSnd',
  bigJump: 'MarioJumpBigSnd',
  linkJump: 'LinkJumpSnd',
  kick: 'GameKickShellSnd',
  bump: 'GameHitCeilingSnd',
  brickBreak: 'GameBrickBreakSnd',
  coin: 'GameCoinSnd',
  powerupAppear: 'GameItemAppearSnd',
  powerup: 'GamePowerUpSnd',
  powerdown: 'GamePipeSnd',
  '1up': 'GameNewLifeSnd',
  fireball: 'MarioFireballSnd',
  pipe: 'GamePipeSnd',
  flagpole: 'GameFlagPoleSnd',
  stomp: 'GameStompSnd',
  pause: 'GamePauseSnd',
  cursor: 'GameCharacterSelectCursorSnd',
  points: 'GamePointsSnd',
  bridgeBreak: 'GameBridgeBreakSnd',
  vine: 'GameVineSnd',
  secondsLeftIntro: 'GameSecondsLeftIntroSnd',
  // Link
  swordSlash: 'LinkStabSnd',
  swordBeam: 'LinkShootSwordSnd',
  boomerang: 'LinkBoomerangSnd',
  bow: 'LinkShootArrowSnd',
  bomb: 'LinkBombExplodeSnd',
  linkSetBomb: 'LinkSetBombSnd',
  linkSelectItem: 'LinkSelectItemSnd',
  linkHitEnemy: 'LinkHitEnemySnd',
  linkHitArmor: 'LinkHitEnemyArmorSnd',
  linkKillEnemy: 'LinkKillEnemySnd',
  linkGetItem: 'LinkGetItemSnd',
  linkGetHeart: 'LinkGetHeartSnd',
  linkTakeDamage: 'LinkTakeDamageSnd',
  linkDie: 'LinkDieSnd',
  linkIntroLevel: 'LinkIntroLevelSnd',
  // Mega Man / Bass
  megaBuster: 'MegaManShootSnd',
  chargeShot: 'MegaManChargeShotSnd',
  chargeShotWeak: 'MegaManChargeShotWeakSnd',
  chargeStart: 'MegaManChargeStartSnd',
  chargeLoop: 'MegaManChargeLoopSnd',
  chargeHeatStart: 'MegaManChargeHeatStartSnd',
  chargeHeatLoop: 'MegaManChargeHeatLoopSnd',
  chargeKick: 'MegaManChargeKickSnd',
  screwCrusher: 'MegaManScrewCrusherSnd',
  waterShield: 'MegaManWaterShieldSnd',
  waterShieldExpand: 'MegaManWaterShieldExpandSnd',
  megaManMetalBlade: 'MegaManMetalBladeSnd',
  megaManPharaohSmall: 'MegaManPharaohShotSmallSnd',
  megaManPharaohBig: 'MegaManPharaohShotBigSnd',
  megaManIceSlasher: 'MegaManIceSlasherSnd',
  megaManIceHit: 'MegaManIceSlasherHitSnd',
  megaManMagmaBazooka: 'MegaManMagmaBazookaSnd',
  megaManLand: 'MegaManLandSnd',
  megaManDeflect: 'MegaManDeflectSnd',
  megaManTeleport: 'MegaManTeleportSnd',
  megaManGetEnergy: 'MegaManGetEnergySnd',
  megaManGetEnergyLoop: 'MegaManGetEnergyLoopingSnd',
  megaManGetNewLife: 'MegaManGetNewLifeSnd',
  megaManTakeDamage: 'MegaManTakeDamageSnd',
  megaManDie: 'MegaManDieSnd',
  megaManDieAlt: 'MegaManDieAltSnd',
  // Samus / Pit
  samusShot: 'SamusLongBeamSnd',
  samusShortBeam: 'SamusShortBeamSnd',
  samusWaveBeam: 'SamusWaveBeamSnd',
  samusIce: 'SamusIceBeamSnd',
  samusMissile: 'SamusShootMissileSnd',
  samusJump: 'SamusJumpSnd',
  samusStep: 'SamusStepSnd',
  samusLand: 'SamusLandSnd',
  samusMorphBall: 'SamusMorphBallSnd',
  samusScrewAttack: 'SamusScrewAttackSnd',
  samusBombSet: 'SamusBombSetSnd',
  samusBombExplode: 'SamusBombExplodeSnd',
  samusBulletProof: 'SamusBulletProofSnd',
  samusHitEnemy: 'SamusHitEnemySnd',
  samusGetEnergy: 'SamusGetEnergySnd',
  samusGetMissile: 'SamusGetMissileSnd',
  samusTakeDamage: 'SamusTakeDamageSnd',
  samusDie: 'SamusDieSnd',
  pitJump: 'PitJumpSnd',
  pitShoot: 'PitShootSnd',
  // Simon
  whip: 'SimonWhipSnd',
  flameWhip: 'SimonFlameWhipSnd',
  dagger: 'SimonThrowDaggerSnd',
  axe: 'SimonAxeSnd',
  cross: 'SimonCrossSnd',
  holyWater: 'SimonHolyWaterExplodeSnd',
  stopwatch: 'SimonStopWatchSnd',
  rosary: 'SimonRosarySnd',
  simonGetHeart: 'SimonGetHeartSnd',
  simonGetWeapon: 'SimonGetWeaponSnd',
  simonHitEnemy: 'SimonHitEnemySnd',
  simonHitEnemyC2: 'SimonHitEnemyC2Snd',
  simonKillEnemy: 'SimonKillEnemySnd',
  simonKillEnemyC2: 'SimonKillEnemyC2Snd',
  simonTakeDamage: 'SimonTakeDamageSnd',
  // Bill
  billShot: 'BillNormalShotSnd',
  billMachine: 'BillMachineGunSnd',
  billSpread: 'BillSpreadSnd',
  billLaser: 'BillLaserSnd',
  billFlare: 'BillFlareSnd',
  billLand: 'BillLandSnd',
  billShotHit: 'BillShotHitSnd',
  billEnemyExplode: 'BillEnemyExplodeSnd',
  billGetItem: 'BillGetItemSnd',
  billDie: 'BillDieSnd',
  billElectrocute: 'BillElectrecuteSnd',
  // Ryu
  ryuSlash: 'RyuAttackSnd',
  ryuJump: 'RyuJumpSnd',
  ryuJumpSlash: 'RyuJumpSlashSnd',
  shuriken: 'RyuThrowSmallStarSnd',
  windmillShuriken: 'RyuThrowBigStarSnd',
  fireWheel: 'RyuArtOfFireWheelSnd',
  dragonBall: 'RyuFireDrgonBallSnd',
  ryuAttackArmor: 'RyuAttackArmorSnd',
  ryuDamageEnemy: 'RyuDamageEnemySnd',
  ryuKillEnemy: 'RyuKillEnemySnd',
  ryuGetPickup: 'RyuGetPickupSnd',
  ryuGetScroll: 'RyuGetScrollSnd',
  ryuTakeDamage: 'RyuTakeDamageSnd',
  // Sophia
  sophiaBulletExplode: 'SophiaBulletExplodeSnd',
  sophiaJump: 'SophiaJumpSnd',
  sophiaLand: 'SophiaLandSnd',
  sophiaHover: 'SophiaHoverSnd',
  sophiaOpen: 'SophiaOpenSnd',
  sophiaCannon: 'SophiaShootNormalSnd',
  sophiaHyper: 'SophiaShootHyperSnd',
  sophiaCrusher: 'SophiaShootCrusherSnd',
  sophiaMissile: 'SophiaMissileSnd',
  sophiaKillEnemy: 'SophiaKillEnemySnd',
  sophiaDie: 'SophiaDieSnd',
  sophiaHitEnemy: 'SophiaHitEnemySnd',
  sophiaGetPickup: 'SophiaGetPickupSnd',
  sophiaSelectWeapon: 'SophiaSelectWeaponSnd',
  sophiaTakeDamage: 'SophiaTakeDamageSnd',
  // Common / Hazards
  bowserFire: 'GameBowserFireSnd',
  bowserFall: 'GameBowserFallSnd',
  bulletCannon: 'GameCanonSnd',
  enemyHit: 'MegaManHitEnemySnd',
  freeze: 'MegaManIceSlasherHitSnd',
};

// Offsets from the original SoundLevels.SFX_REF (77); the source divides the result by 100.
const EXTRACTED_SOUND_LEVEL_OFFSET: Partial<Record<SoundCue, number>> = {
  jump: -13,
  bigJump: 0,
  linkJump: -12,
  kick: -5,
  bump: 7,
  brickBreak: -10,
  coin: -15,
  powerupAppear: 5,
  powerup: -8,
  powerdown: -4,
  '1up': -4,
  fireball: 10,
  pipe: -4,
  flagpole: -5,
  stomp: -4,
  pause: -4,
  cursor: 10,
  points: -14,
  bridgeBreak: 0,
  vine: 0,
  secondsLeftIntro: -39,
  swordSlash: 0,
  swordBeam: 13,
  boomerang: -4,
  bow: 0,
  bomb: 0,
  linkHitEnemy: 11,
  linkHitArmor: 11,
  linkKillEnemy: 11,
  linkDie: 0,
  megaBuster: -12,
  chargeShot: 0,
  chargeShotWeak: 0,
  chargeStart: -11,
  chargeLoop: -11,
  chargeHeatStart: 0,
  chargeHeatLoop: 0,
  screwCrusher: 20,
  waterShield: -10,
  waterShieldExpand: -10,
  megaManLand: -10,
  megaManDeflect: -11,
  megaManGetNewLife: -4,
  megaManDie: -5,
  megaManDieAlt: -5,
  samusShot: 0,
  samusShortBeam: 10,
  samusWaveBeam: 3,
  samusIce: 0,
  samusMissile: 0,
  samusJump: 0,
  samusStep: -5,
  samusLand: -5,
  samusMorphBall: 16,
  samusBombSet: 10,
  samusBombExplode: 5,
  samusHitEnemy: 11,
  samusDie: 9,
  whip: -12,
  flameWhip: -3,
  dagger: 0,
  axe: -17,
  cross: -4,
  holyWater: 0,
  stopwatch: 0,
  rosary: 0,
  simonGetHeart: -7,
  simonHitEnemy: -12,
  simonHitEnemyC2: -12,
  simonKillEnemy: -12,
  simonKillEnemyC2: -12,
  billShot: -16,
  billMachine: -16,
  billSpread: -12,
  billLaser: 0,
  billLand: -7,
  billShotHit: -5,
  ryuSlash: 0,
  ryuJump: -10,
  shuriken: -5,
  windmillShuriken: 0,
  fireWheel: 0,
  ryuDamageEnemy: 10,
  ryuKillEnemy: 10,
  ryuTakeDamage: 5,
  bowserFire: 0,
  bowserFall: 7,
  bulletCannon: 10,
  enemyHit: -4,
  sophiaHover: 10,
  sophiaJump: 20,
  sophiaLand: 20,
  sophiaOpen: 23,
  sophiaCannon: 15,
  sophiaHyper: 15,
  sophiaCrusher: 15,
  sophiaMissile: 15,
  sophiaBulletExplode: 15,
  sophiaKillEnemy: 10,
  sophiaDie: 15,
  sophiaHitEnemy: 23,
  sophiaGetPickup: 10,
  sophiaSelectWeapon: 15,
  sophiaTakeDamage: 15,
};

export function getOriginalSfxGain(cue: SoundCue): number {
  const level = 77 + (EXTRACTED_SOUND_LEVEL_OFFSET[cue] ?? 0);
  return Math.max(0, Math.min(1, level / 100));
}

/** Crossfade an audio loop's tail into its head to remove a hard MP3 loop seam. */
export function crossfadeLoopSamples(samples: Float32Array, fadeSamples: number): Float32Array {
  const fade = Math.max(0, Math.min(Math.floor(fadeSamples), Math.floor(samples.length / 4)));
  if (fade === 0) return samples.slice();

  const loop = new Float32Array(samples.length - fade);
  const tailStart = samples.length - fade;
  loop.set(samples.subarray(fade, tailStart));
  for (let i = 0; i < fade; i += 1) {
    const progress = fade === 1 ? 1 : i / (fade - 1);
    const angle = (progress * Math.PI) / 2;
    const tailWeight = Math.cos(angle);
    const headWeight = Math.sin(angle);
    loop[tailStart - fade + i] = samples[tailStart + i] * tailWeight + samples[i] * headWeight;
  }
  return loop;
}

function createSeamlessLoopBuffer(ctx: AudioContext, source: AudioBuffer): AudioBuffer {
  const fadeSamples = Math.min(Math.floor(source.sampleRate * 0.16), Math.floor(source.length / 4));
  if (fadeSamples === 0) return source;
  const loop = ctx.createBuffer(source.numberOfChannels, source.length - fadeSamples, source.sampleRate);
  for (let channel = 0; channel < source.numberOfChannels; channel += 1) {
    loop.getChannelData(channel).set(crossfadeLoopSamples(source.getChannelData(channel), fadeSamples));
  }
  return loop;
}

interface ActiveLoopEntry {
  osc?: OscillatorNode;
  gain?: GainNode;
  source?: AudioBufferSourceNode;
  loopSource?: AudioBufferSourceNode;
  timerId?: number;
}

class SoundManager {
  private ctx: AudioContext | null = null;
  private decodedBuffers = new Map<string, AudioBuffer>();
  private rawSfxBytes = new Map<string, ArrayBuffer>();
  private prefetchingSfx = false;
  private decodingBuffers = false;
  private loadingBuffers = false;
  private sfxVolume = 0.55;
  private bgmVolume = 0.75;
  private sfxEnabled = true;
  private bgmEnabled = true;
  private coinSoundType: CoinSoundOption = 'normal';
  private musicConsole: MusicConsoleOption = 'map';
  private musicSet: MusicSetOption = 'map';
  private bgmTimer: number | null = null;
  private bgmTrack: string | null = null;
  private bgmKey: string | null = null;
  private bgmLoadingKey: string | null = null;
  private bgmStep = 0;
  private hurryUp = false;
  private bgmLoop = true;
  private bgmPaused = false;
  private bgmSavedFallback: { track: string; hurry: boolean; loop: boolean } | null = null;
  private bgmOnEnded?: () => void;
  private bgmWarnSource: AudioBufferSourceNode | null = null;
  private bgmWarnTimer: number | null = null;
  private musicCtx: Required<BgmContext> = {
    mapSkin: 0,
    themeNum: 1,
    setNum: 1,
    musicType: '',
    charId: 'mario',
    charSkin: 0,
  };
  private bgmRequestToken = 0;
  private activeSongVolume = 100;
  private gmeLoadPromise: Promise<LibGmeModule | null> | null = null;
  private gmeModule: LibGmeModule | null = null;
  private gmeEmuPtr = 0;
  private gmeRefPtr = 0;
  private gmePcmPtr = 0;
  private gmeProcessor: ScriptProcessorNode | null = null;
  private bgmGainNode: GainNode | null = null;
  private suspendedMainBgm: {
    track: string;
    key: string;
    hurry: boolean;
    song: SongSpec;
    songVolume: number;
    emuPtr: number;
    refPtr: number;
    pcmPtr: number;
    processor: ScriptProcessorNode;
    gainNode: GainNode;
    fallback: { track: string; hurry: boolean; loop: boolean } | null;
  } | null = null;
  private musicBytesCache = new Map<string, Uint8Array>();
  private activeLoops = new Map<string, ActiveLoopEntry>();
  private pausedLoopDefs = new Map<string, { type: 'cue'; cue: SoundCue } | { type: 'charge'; isHeat: boolean }>();
  private loopsPaused = false;
  private latchedRandomSet: 'map' | 'character' = Math.random() < 0.5 ? 'character' : 'map';
  private latchedRandomConsole: 'nes' | 'snes' | 'gb' =
    (['nes', 'snes', 'gb'] as const)[Math.floor(Math.random() * 3)] || 'nes';
  private lastRandomRollKey = '';

  constructor() {
    if (typeof window !== 'undefined') {
      void this.prefetchExtractedSfxBytes();
      void this.loadLibGme();
    }
  }

  public unlock(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.decodingBuffers && !this.loadingBuffers) {
      void this.preloadExtractedSfx();
    }
    return this.ctx;
  }

  public getBgmTrack(): string | null {
    return this.bgmTrack;
  }

  public setMusicContext(ctx: BgmContext): void {
    const prevKey = `${this.musicCtx.mapSkin}|${this.musicCtx.themeNum}|${this.musicCtx.setNum}|${this.musicCtx.charId}|${this.musicCtx.charSkin}`;
    this.musicCtx = {
      mapSkin: ctx.mapSkin ?? this.musicCtx.mapSkin,
      themeNum: ctx.themeNum ?? this.musicCtx.themeNum,
      setNum: ctx.setNum ?? this.musicCtx.setNum,
      musicType: ctx.musicType ?? '',
      charId: ctx.charId ?? this.musicCtx.charId,
      charSkin: ctx.charSkin ?? this.musicCtx.charSkin,
    };
    const nextKey = `${this.musicCtx.mapSkin}|${this.musicCtx.themeNum}|${this.musicCtx.setNum}|${this.musicCtx.charId}|${this.musicCtx.charSkin}`;
    if (prevKey !== nextKey) {
      this.rerollRandomMusicIfNeeded(nextKey);
    }
  }

  private rerollRandomMusicIfNeeded(rollKey: string): void {
    if (this.lastRandomRollKey === rollKey) return;
    this.lastRandomRollKey = rollKey;
    this.latchedRandomSet = Math.random() < 0.5 ? 'character' : 'map';
    this.latchedRandomConsole = (['nes', 'snes', 'gb'] as const)[Math.floor(Math.random() * 3)] || 'nes';
  }

  public setAudioOptions(opts: {
    sfxEnabled?: boolean;
    bgmEnabled?: boolean;
    coinSoundType?: CoinSoundOption;
    musicConsole?: MusicConsoleOption;
    musicSet?: MusicSetOption;
    charId?: CharacterId;
    charSkin?: number;
  }): void {
    const prevSet = this.musicSet;
    const prevConsole = this.musicConsole;
    if (opts.sfxEnabled !== undefined) this.sfxEnabled = opts.sfxEnabled;
    if (opts.bgmEnabled !== undefined) this.bgmEnabled = opts.bgmEnabled;
    if (opts.coinSoundType !== undefined) this.coinSoundType = opts.coinSoundType;
    if (opts.musicConsole !== undefined) this.musicConsole = opts.musicConsole;
    if (opts.musicSet !== undefined) this.musicSet = opts.musicSet;
    if (opts.charId !== undefined) this.musicCtx.charId = opts.charId;
    if (opts.charSkin !== undefined) this.musicCtx.charSkin = opts.charSkin;
    if (this.musicSet === 'random' && prevSet !== 'random') {
      this.latchedRandomSet = Math.random() < 0.5 ? 'character' : 'map';
    }
    if (this.musicConsole === 'random' && prevConsole !== 'random') {
      this.latchedRandomConsole = (['nes', 'snes', 'gb'] as const)[Math.floor(Math.random() * 3)] || 'nes';
    }
    if (!this.bgmEnabled) {
      this.stopBgm();
    } else if (this.bgmGainNode && this.ctx) {
      this.bgmGainNode.gain.setValueAtTime(this.computeEffectiveBgmGain(), this.ctx.currentTime);
    }
  }

  private computeEffectiveBgmGain(): number {
    if (!this.bgmEnabled || this.bgmVolume <= 0.01) return 0;
    return this.bgmVolume * Math.max(0.1, this.activeSongVolume / 100);
  }

  public setVolumes(sfx: number, bgm: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, sfx));
    this.bgmVolume = Math.max(0, Math.min(1, bgm));
    if (this.bgmGainNode && this.ctx) {
      this.bgmGainNode.gain.setValueAtTime(this.computeEffectiveBgmGain(), this.ctx.currentTime);
    }
  }

  public isBgmPlaying(): boolean {
    return (
      !this.bgmPaused &&
      (this.gmeProcessor !== null || this.bgmTimer !== null || this.bgmWarnSource !== null)
    );
  }

  public pauseBgm(): void {
    if (this.bgmPaused) return;
    if (!this.bgmTrack) return;
    this.bgmPaused = true;
    if (this.gmeProcessor && this.bgmGainNode) {
      try {
        this.gmeProcessor.disconnect();
      } catch {
        // ignore
      }
    }
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  public resumeBgm(): void {
    if (!this.bgmPaused) return;
    this.bgmPaused = false;
    if (!this.bgmEnabled) {
      this.stopBgm();
      return;
    }
    if (this.gmeProcessor && this.bgmGainNode) {
      try {
        this.gmeProcessor.connect(this.bgmGainNode);
        return;
      } catch {
        // fallback restart below
      }
    }
    if (this.bgmSavedFallback) {
      const { track, hurry, loop } = this.bgmSavedFallback;
      this.bgmKey = null;
      this.setBgm(track, hurry, undefined, { loop });
    }
  }

  private async prefetchExtractedSfxBytes(): Promise<void> {
    if (this.prefetchingSfx || typeof window === 'undefined') return;
    this.prefetchingSfx = true;
    try {
      await assets.ensureLoaded();
      const manifest = assets.sfxManifest;
      if (!manifest) return;
      await Promise.all(
        Object.entries(manifest).map(async ([name, entry]) => {
          if (this.rawSfxBytes.has(name) || this.decodedBuffers.has(name)) return;
          try {
            const res = await fetch(entry.url);
            if (!res.ok) return;
            const arr = await res.arrayBuffer();
            this.rawSfxBytes.set(name, arr);
          } catch {
            // ignore network errors
          }
        })
      );
      if (this.ctx && !this.decodingBuffers) {
        void this.preloadExtractedSfx();
      }
    } catch {
      this.prefetchingSfx = false;
    }
  }

  private async preloadExtractedSfx(): Promise<void> {
    if (this.decodingBuffers) return;
    this.decodingBuffers = true;
    this.loadingBuffers = true;
    try {
      await assets.ensureLoaded();
      const manifest = assets.sfxManifest;
      const ctx = this.ctx;
      if (!manifest || !ctx) {
        this.decodingBuffers = false;
        this.loadingBuffers = false;
        return;
      }

      const loopSoundNames = new Set([
        'SophiaHoverSnd',
        'MegaManChargeLoopSnd',
        'MegaManChargeHeatLoopSnd',
        'MegaManGetEnergyLoopingSnd',
      ]);

      await Promise.all(
        Object.entries(manifest).map(async ([name, entry]) => {
          if (this.decodedBuffers.has(name)) return;
          try {
            let raw = this.rawSfxBytes.get(name);
            if (!raw) {
              const res = await fetch(entry.url);
              if (!res.ok) return;
              raw = await res.arrayBuffer();
            } else {
              this.rawSfxBytes.delete(name);
            }
            const decoded = await ctx.decodeAudioData(raw.slice(0));
            const buf = loopSoundNames.has(name) ? createSeamlessLoopBuffer(ctx, decoded) : decoded;
            this.decodedBuffers.set(name, buf);
          } catch {
            // Graceful fallback
          }
        })
      );
    } catch {
      this.decodingBuffers = false;
      this.loadingBuffers = false;
    } finally {
      this.decodingBuffers = false;
    }
  }

  public playSound(cue: SoundCue): void {
    if (!this.sfxEnabled || this.sfxVolume <= 0.01) return;
    if (cue === 'coin' && this.coinSoundType === 'off') return;
    const ctx = this.unlock();
    if (!ctx) return;

    const coinScale = cue === 'coin' && this.coinSoundType === 'quiet' ? 0.35 : 1;
    const extractedKey = EXTRACTED_BUFFER_MAP[cue];
    if (extractedKey) {
      const buf = this.decodedBuffers.get(extractedKey);
      if (buf) {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const g = ctx.createGain();
        g.gain.value = Math.min(1, this.sfxVolume * getOriginalSfxGain(cue) * coinScale * 0.75);
        src.connect(g);
        g.connect(ctx.destination);
        src.start();
        return;
      }
      // Decode on-demand from prefetched bytes so extracted cues don't play wrong synth sounds
      const raw = this.rawSfxBytes.get(extractedKey);
      if (raw) {
        this.rawSfxBytes.delete(extractedKey);
        void ctx.decodeAudioData(raw.slice(0)).then((decoded) => {
          this.decodedBuffers.set(extractedKey, decoded);
          if (!this.sfxEnabled || this.sfxVolume <= 0.01) return;
          const src = ctx.createBufferSource();
          src.buffer = decoded;
          const g = ctx.createGain();
          g.gain.value = Math.min(1, this.sfxVolume * getOriginalSfxGain(cue) * coinScale * 0.75);
          src.connect(g);
          g.connect(ctx.destination);
          src.start();
        }).catch(() => {});
        return;
      }
    }

    const now = ctx.currentTime;
    const vol = this.sfxVolume * 0.25 * coinScale * 0.75;

    switch (cue) {
      case 'jump':
      case 'pitJump':
      case 'ryuJump':
        this.sweep(ctx, now, 180, 520, 0.14, 'square', vol);
        break;
      case 'bigJump':
      case 'linkJump':
        this.sweep(ctx, now, 140, 440, 0.17, 'square', vol);
        break;
      case 'swim':
        this.sweep(ctx, now, 260, 410, 0.1, 'triangle', vol * 0.8);
        break;
      case 'stomp':
        this.sweep(ctx, now, 320, 90, 0.11, 'triangle', vol * 1.2);
        break;
      case 'kick':
        this.sweep(ctx, now, 420, 150, 0.12, 'square', vol);
        break;
      case 'bump':
      case 'megaManDeflect':
      case 'samusBulletProof':
      case 'ryuAttackArmor':
      case 'linkHitArmor':
        this.sweep(ctx, now, 150, 75, 0.09, 'triangle', vol * 1.1);
        break;
      case 'brickBreak':
        this.noiseBurst(ctx, now, 0.14, vol * 1.3);
        this.sweep(ctx, now, 200, 60, 0.12, 'sawtooth', vol * 0.8);
        break;
      case 'coin':
      case 'points':
      case 'simonGetHeart':
      case 'linkGetHeart':
      case 'ryuGetPickup':
        this.tone(ctx, now, 987.77, 0.06, 'square', vol);
        this.tone(ctx, now + 0.06, 1318.51, 0.18, 'square', vol);
        break;
      case 'powerupAppear':
        this.arpeggio(ctx, now, [330, 392, 494, 587], 0.05, 'triangle', vol);
        break;
      case 'powerup':
      case 'linkGetItem':
      case 'simonGetWeapon':
      case 'billGetItem':
      case 'ryuGetScroll':
      case 'samusGetEnergy':
      case 'samusGetMissile':
      case 'megaManGetEnergy':
        this.arpeggio(ctx, now, [523, 659, 784, 1046, 784, 1046, 1318], 0.06, 'square', vol);
        break;
      case 'powerdown':
      case 'pipe':
      case 'linkTakeDamage':
      case 'megaManTakeDamage':
      case 'samusTakeDamage':
      case 'simonTakeDamage':
      case 'ryuTakeDamage':
      case 'sophiaTakeDamage':
        this.arpeggio(ctx, now, [494, 415, 349, 294, 247], 0.06, 'sawtooth', vol);
        break;
      case '1up':
      case 'megaManGetNewLife':
        this.arpeggio(ctx, now, [330, 392, 659, 523, 587, 784], 0.075, 'square', vol);
        break;
      case 'fireball':
      case 'megaManMagmaBazooka':
      case 'dragonBall':
        this.sweep(ctx, now, 620, 180, 0.09, 'square', vol * 0.9);
        break;
      case 'swordSlash':
      case 'ryuSlash':
      case 'ryuJumpSlash':
        this.noiseBurst(ctx, now, 0.07, vol * 0.7);
        this.sweep(ctx, now, 720, 260, 0.08, 'sawtooth', vol * 0.65);
        break;
      case 'swordBeam':
        this.sweep(ctx, now, 1100, 480, 0.13, 'square', vol * 0.7);
        break;
      case 'megaBuster':
      case 'megaManMetalBlade':
      case 'megaManIceSlasher':
      case 'pitShoot':
        this.sweep(ctx, now, 920, 280, 0.08, 'square', vol * 0.8);
        break;
      case 'chargeShot':
      case 'chargeShotWeak':
      case 'megaManPharaohBig':
      case 'megaManPharaohSmall':
        this.sweep(ctx, now, 640, 160, 0.22, 'sawtooth', vol * 1.1);
        this.noiseBurst(ctx, now, 0.14, vol * 0.8);
        break;
      case 'samusShot':
      case 'samusShortBeam':
      case 'samusWaveBeam':
      case 'billShot':
        this.sweep(ctx, now, 840, 240, 0.08, 'square', vol * 0.85);
        break;
      case 'billMachine':
        this.sweep(ctx, now, 680, 210, 0.05, 'sawtooth', vol * 0.75);
        break;
      case 'billSpread':
      case 'billFlare':
        this.sweep(ctx, now, 980, 310, 0.1, 'square', vol * 0.95);
        break;
      case 'billLaser':
        this.sweep(ctx, now, 1400, 350, 0.16, 'sawtooth', vol * 0.9);
        break;
      case 'samusIce':
      case 'freeze':
      case 'megaManIceHit':
        this.arpeggio(ctx, now, [1046, 1396, 1760], 0.04, 'triangle', vol);
        break;
      case 'samusMissile':
      case 'sophiaMissile':
      case 'sophiaBulletExplode':
      case 'billEnemyExplode':
        this.noiseBurst(ctx, now, 0.12, vol * 0.9);
        this.sweep(ctx, now, 420, 140, 0.15, 'sawtooth', vol * 0.8);
        break;
      case 'sophiaGetPickup':
        this.arpeggio(ctx, now, [523, 659, 784, 1046], 0.05, 'square', vol);
        break;
      case 'sophiaJump':
        this.sweep(ctx, now, 220, 560, 0.14, 'square', vol);
        break;
      case 'sophiaLand':
      case 'megaManLand':
      case 'samusLand':
      case 'billLand':
        this.sweep(ctx, now, 180, 90, 0.07, 'triangle', vol);
        break;
      case 'whip':
      case 'flameWhip':
        this.noiseBurst(ctx, now, 0.09, vol * 1.1);
        this.sweep(ctx, now, 520, 140, 0.09, 'sawtooth', vol * 0.8);
        break;
      case 'dagger':
      case 'shuriken':
        this.sweep(ctx, now, 980, 620, 0.06, 'triangle', vol * 0.8);
        break;
      case 'axe':
      case 'boomerang':
      case 'cross':
      case 'windmillShuriken':
        this.sweep(ctx, now, 340, 560, 0.09, 'triangle', vol * 0.9);
        break;
      case 'holyWater':
      case 'fireWheel':
      case 'rosary':
        this.noiseBurst(ctx, now, 0.18, vol * 0.8);
        this.sweep(ctx, now, 500, 240, 0.18, 'triangle', vol * 0.7);
        break;
      case 'bomb':
      case 'bridgeBreak':
      case 'samusBombExplode':
        this.noiseBurst(ctx, now, 0.25, vol * 1.4);
        this.sweep(ctx, now, 160, 42, 0.25, 'sawtooth', vol);
        break;
      case 'stopwatch':
        this.arpeggio(ctx, now, [880, 659, 880, 659], 0.07, 'square', vol);
        break;
      case 'sophiaCannon':
      case 'sophiaHyper':
      case 'sophiaCrusher':
        this.sweep(ctx, now, 520, 140, 0.11, 'square', vol);
        break;
      case 'spring':
        this.sweep(ctx, now, 220, 880, 0.22, 'triangle', vol);
        break;
      case 'vine':
      case 'checkpoint':
        this.arpeggio(ctx, now, [392, 494, 587, 784], 0.07, 'triangle', vol);
        break;
      case 'bowserFire':
      case 'bulletCannon':
        this.noiseBurst(ctx, now, 0.2, vol * 1.1);
        this.sweep(ctx, now, 140, 65, 0.2, 'sawtooth', vol * 0.9);
        break;
      case 'bowserFall':
        this.sweep(ctx, now, 420, 75, 0.55, 'sawtooth', vol * 1.1);
        break;
      case 'flagpole':
        this.sweep(ctx, now, 784, 330, 0.45, 'square', vol * 0.9);
        break;
      case 'stageClear':
        this.arpeggio(ctx, now, [392, 523, 659, 784, 1046, 784, 1046], 0.11, 'square', vol);
        break;
      case 'worldClear':
        this.arpeggio(ctx, now, [523, 659, 784, 1046, 988, 1046, 1318], 0.13, 'square', vol);
        break;
      case 'die':
      case 'sophiaDie':
      case 'linkDie':
      case 'megaManDie':
      case 'megaManDieAlt':
      case 'samusDie':
      case 'billDie':
        this.arpeggio(ctx, now, [659, 622, 587, 523, 440, 349, 262], 0.1, 'square', vol);
        break;
      case 'gameOver':
        this.arpeggio(ctx, now, [523, 392, 330, 440, 494, 440, 392, 349, 392, 330], 0.14, 'triangle', vol);
        break;
      case 'pause':
        this.arpeggio(ctx, now, [659, 523, 659, 523], 0.055, 'square', vol);
        break;
      case 'cursor':
      case 'linkSelectItem':
      case 'sophiaSelectWeapon':
        this.tone(ctx, now, 784, 0.04, 'square', vol * 0.7);
        break;
      case 'enemyHit':
      case 'sophiaHitEnemy':
      case 'sophiaKillEnemy':
      case 'linkHitEnemy':
      case 'linkKillEnemy':
      case 'samusHitEnemy':
      case 'simonHitEnemy':
      case 'simonHitEnemyC2':
      case 'simonKillEnemy':
      case 'simonKillEnemyC2':
      case 'ryuDamageEnemy':
      case 'ryuKillEnemy':
      case 'billShotHit':
        this.sweep(ctx, now, 480, 210, 0.07, 'square', vol * 0.8);
        break;
      case 'secondsLeftIntro':
        this.arpeggio(ctx, now, [659, 784, 988, 1318, 988, 1318], 0.14, 'square', vol);
        break;
      default:
        this.tone(ctx, now, 440, 0.07, 'square', vol * 0.6);
        break;
    }
  }

  /** Plays the AS3 BGM_GAME_SECONDS_LEFT_INTRO warning and fires onEnded before hurry music begins. */
  public playSecondsLeftIntro(onEnded?: () => void): void {
    const consoleIdx = resolveEffectiveConsoleIndex('normal', this.musicCtx, this.musicConsole);
    if (consoleIdx === 1) {
      // 16-bit SNES uses GameSuperMarioBrosSnes_TimeUpWarningData
      this.setBgm('TIME_UP_WARNING', false, undefined, {
        loop: false,
        onEnded,
      });
      if (typeof window !== 'undefined') {
        if (this.bgmWarnTimer !== null) clearTimeout(this.bgmWarnTimer);
        this.bgmWarnTimer = window.setTimeout(() => {
          this.bgmWarnTimer = null;
          if (this.bgmTrack === 'TIME_UP_WARNING') {
            this.stopBgm();
            onEnded?.();
          }
        }, 9000);
      }
      return;
    }

    this.stopBgm();
    this.bgmTrack = 'TIME_UP_WARNING';
    this.bgmKey = 'TIME_UP_WARNING_WAV';
    if (!this.bgmEnabled || this.bgmVolume <= 0.01) {
      onEnded?.();
      return;
    }
    const ctx = this.unlock();
    const buf = this.decodedBuffers.get('GameSecondsLeftIntroSnd');
    if (ctx && buf) {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = buf;
      // SoundLevels.BGM_GAME_SECONDS_LEFT_INTRO = MUS_REF (80) - 42 = 38 => 0.38 scale
      gain.gain.value = Math.min(1, this.bgmVolume * 0.38);
      src.connect(gain);
      gain.connect(ctx.destination);
      this.bgmWarnSource = src;
      src.onended = () => {
        if (this.bgmWarnSource === src) {
          this.bgmWarnSource = null;
          if (this.bgmTrack === 'TIME_UP_WARNING') {
            this.bgmTrack = null;
            this.bgmKey = null;
          }
          onEnded?.();
        }
      };
      src.start();
      return;
    }

    this.playSound('secondsLeftIntro');
    if (typeof window !== 'undefined') {
      this.bgmWarnTimer = window.setTimeout(() => {
        this.bgmWarnTimer = null;
        if (this.bgmTrack === 'TIME_UP_WARNING') {
          this.bgmTrack = null;
          this.bgmKey = null;
        }
        onEnded?.();
      }, 1500);
    } else {
      onEnded?.();
    }
  }

  /** Keep an extracted looping cue synchronized with a simulation state. */
  public setLoop(id: string, cue: SoundCue, enabled: boolean): void {
    if (!enabled || !this.sfxEnabled || this.sfxVolume <= 0.01) {
      this.pausedLoopDefs.delete(id);
      this.stopLoop(id);
      return;
    }
    if (this.loopsPaused) {
      this.pausedLoopDefs.set(id, { type: 'cue', cue });
      return;
    }
    if (this.activeLoops.has(id)) return;
    const ctx = this.unlock();
    if (!ctx) return;
    const key = EXTRACTED_BUFFER_MAP[cue];
    const buffer = key ? this.decodedBuffers.get(key) : undefined;
    if (!buffer) return;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = Math.min(1, this.sfxVolume * getOriginalSfxGain(cue) * 0.75);
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start();
    this.activeLoops.set(id, { source, gain, ...( { def: { type: 'cue', cue } } as object ) });
  }

  /**
   * MegaManChargeStartSnd / MusicInfo.as:
   * Base buster plays MegaManChargeStartSnd (1340ms, loopPnt = 1200ms) using Web Audio loopStart/loopEnd;
   * Heat (lv3) plays MegaManChargeHeatStartSnd then transitions into MegaManChargeHeatLoopSnd.
   */
  public startChargeLoop(isHeat = false): void {
    const loopKey = isHeat ? 'charge_heat' : 'charge_base';
    if (this.loopsPaused) {
      this.pausedLoopDefs.set('charge', { type: 'charge', isHeat });
      return;
    }
    const existing = this.activeLoops.get('charge');
    if (existing) {
      if ((existing as ActiveLoopEntry & { mode?: string }).mode === loopKey) return;
      this.stopLoop('charge');
    }
    if (!this.sfxEnabled || this.sfxVolume <= 0.01) return;
    const ctx = this.unlock();
    if (!ctx) return;

    const startCue: SoundCue = isHeat ? 'chargeHeatStart' : 'chargeStart';
    const sustainCue: SoundCue = isHeat ? 'chargeHeatLoop' : 'chargeLoop';
    const startBuf = this.decodedBuffers.get(EXTRACTED_BUFFER_MAP[startCue] || '');
    const loopBuf = this.decodedBuffers.get(EXTRACTED_BUFFER_MAP[sustainCue] || '');

    if (startBuf && loopBuf) {
      const startGain = ctx.createGain();
      startGain.gain.value = Math.min(1, this.sfxVolume * getOriginalSfxGain(startCue) * 0.75);
      const startSrc = ctx.createBufferSource();
      startSrc.buffer = startBuf;
      startSrc.connect(startGain);
      startGain.connect(ctx.destination);
      startSrc.start();

      const loopGain = ctx.createGain();
      loopGain.gain.value = Math.min(1, this.sfxVolume * getOriginalSfxGain(sustainCue) * 0.75);
      const loopSrc = ctx.createBufferSource();
      loopSrc.buffer = loopBuf;
      loopSrc.loop = true;
      loopSrc.connect(loopGain);
      loopGain.connect(ctx.destination);

      const entry: ActiveLoopEntry & { mode?: string; def?: { type: 'charge'; isHeat: boolean } } = {
        source: startSrc,
        loopSource: loopSrc,
        gain: startGain,
        mode: loopKey,
        def: { type: 'charge', isHeat },
      };
      this.activeLoops.set('charge', entry);

      const rushOffsetSec = Math.min(1.05, Math.max(0.25, startBuf.duration - 0.05));
      loopSrc.start(ctx.currentTime + rushOffsetSec);
      return;
    }

    if (startBuf) {
      // Base buster charge: SFX_MegaManChargeStartSnd has IND_LOOP_PNT = 1200ms in MusicInfo.as
      const startGain = ctx.createGain();
      startGain.gain.value = Math.min(1, this.sfxVolume * getOriginalSfxGain(startCue) * 0.75);
      const startSrc = ctx.createBufferSource();
      startSrc.buffer = startBuf;
      startSrc.loop = true;
      startSrc.loopStart = Math.min(1.2, Math.max(0.2, startBuf.duration - 0.14));
      startSrc.loopEnd = startBuf.duration;
      startSrc.connect(startGain);
      startGain.connect(ctx.destination);
      startSrc.start();
      const entry: ActiveLoopEntry & { mode?: string; def?: { type: 'charge'; isHeat: boolean } } = {
        source: startSrc,
        gain: startGain,
        mode: loopKey,
        def: { type: 'charge', isHeat },
      };
      this.activeLoops.set('charge', entry);
      return;
    }

    // Fallback Web Audio oscillator only when extracted buffers haven't decoded yet
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(760, ctx.currentTime + 0.9);
    gain.gain.setValueAtTime(this.sfxVolume * 0.08, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    const entry: ActiveLoopEntry & { mode?: string; def?: { type: 'charge'; isHeat: boolean } } = {
      osc,
      gain,
      mode: loopKey,
      def: { type: 'charge', isHeat },
    };
    this.activeLoops.set('charge', entry);
  }

  public stopLoop(id: string): void {
    this.pausedLoopDefs.delete(id);
    const entry = this.activeLoops.get(id);
    if (!entry) return;
    if (entry.timerId !== undefined) {
      clearTimeout(entry.timerId);
    }
    try {
      entry.osc?.stop();
      entry.source?.stop();
      entry.loopSource?.stop();
    } catch {
      // ignore already stopped
    }
    this.activeLoops.delete(id);
  }

  public pauseAllLoops(): void {
    if (this.loopsPaused) return;
    this.loopsPaused = true;
    for (const [id, entry] of this.activeLoops.entries()) {
      const def = (entry as ActiveLoopEntry & { def?: { type: 'cue'; cue: SoundCue } | { type: 'charge'; isHeat: boolean } }).def;
      if (def) {
        this.pausedLoopDefs.set(id, def);
      }
      if (entry.timerId !== undefined) clearTimeout(entry.timerId);
      try {
        entry.osc?.stop();
        entry.source?.stop();
        entry.loopSource?.stop();
      } catch {
        // ignore already stopped
      }
    }
    this.activeLoops.clear();
  }

  public resumeAllLoops(): void {
    if (!this.loopsPaused) return;
    this.loopsPaused = false;
    const saved = Array.from(this.pausedLoopDefs.entries());
    this.pausedLoopDefs.clear();
    for (const [id, def] of saved) {
      if (def.type === 'cue') {
        this.setLoop(id, def.cue, true);
      } else if (def.type === 'charge') {
        this.startChargeLoop(def.isHeat);
      }
    }
  }

  public stopAllLoops(): void {
    this.loopsPaused = false;
    this.pausedLoopDefs.clear();
    for (const key of Array.from(this.activeLoops.keys())) {
      this.stopLoop(key);
    }
  }

  private loadLibGme(): Promise<LibGmeModule | null> {
    if (typeof window === 'undefined') return Promise.resolve(null);
    if (this.gmeModule) return Promise.resolve(this.gmeModule);
    if (this.gmeLoadPromise) return this.gmeLoadPromise;

    this.gmeLoadPromise = (async () => {
      try {
        const win = window as unknown as { Module?: LibGmeModule };
        win.Module = win.Module || ({} as LibGmeModule);
        const modNs = await import('nsf-player/libgme/libgme.js');
        const mod =
          win.Module && typeof win.Module.ccall === 'function'
            ? win.Module
            : (modNs as unknown as { default?: LibGmeModule }).default || null;
        if (
          !mod ||
          typeof mod.ccall !== 'function' ||
          typeof mod._malloc !== 'function' ||
          typeof mod._free !== 'function' ||
          !mod.HEAP16 ||
          !mod.HEAPU8
        ) {
          return null;
        }
        this.gmeModule = mod;
        return mod;
      } catch {
        return null;
      }
    })();
    return this.gmeLoadPromise;
  }

  private freeSuspendedMainBgm(): void {
    const sup = this.suspendedMainBgm;
    if (!sup) return;
    this.suspendedMainBgm = null;
    sup.processor.onaudioprocess = null;
    try {
      sup.processor.disconnect();
    } catch {
      // ignore
    }
    try {
      sup.gainNode.disconnect();
    } catch {
      // ignore
    }
    if (this.gmeModule) {
      if (sup.emuPtr) this.gmeModule.ccall('gme_delete', 'number', ['number'], [sup.emuPtr]);
      if (sup.pcmPtr) this.gmeModule._free(sup.pcmPtr);
      if (sup.refPtr) this.gmeModule._free(sup.refPtr);
    }
  }

  public setBgm(
    track: AreaType | 'star' | 'none' | string,
    hurry = false,
    ctx?: BgmContext,
    opts?: { loop?: boolean; onEnded?: () => void }
  ): void {
    if (ctx) this.setMusicContext(ctx);
    const normalized = track === 'none' ? null : track;
    if (!normalized || !this.bgmEnabled) {
      this.stopBgm(true);
      return;
    }

    const routedCtx: Required<BgmContext> = { ...this.musicCtx };
    const effectiveSet: MusicSetOption =
      this.musicSet === 'random' ? this.latchedRandomSet : this.musicSet;
    const effectiveConsole: MusicConsoleOption =
      this.musicConsole === 'random' ? this.latchedRandomConsole : this.musicConsole;
    const normalizedTrack = normalized === 'INTRO_LEVEL' ? 'CHOOSE_CHARACTER' : normalized;
    const loop = opts?.loop ?? !(ONE_SHOT_MUSIC_TYPES.has(normalized) || ONE_SHOT_MUSIC_TYPES.has(normalizedTrack));
    const resolved = resolveBgmSongSpec(
      normalizedTrack,
      hurry,
      routedCtx,
      effectiveConsole,
      effectiveSet
    );
    const effectiveLoop = opts?.loop ?? resolved?.loop ?? loop;
    // Key by resolved song + track-behavior so browsing heroes on map-locked tracks
    // (CHAR_SEL, TITLE_SCREEN, or musicSet === 'map') never restarts identical music.
    const nextKey = resolved
      ? `${resolved.song.manifestKey}|${resolved.song.track}|${resolved.song.start ?? 0}|${resolved.tempoBoost}|${effectiveLoop ? 1 : 0}|${hurry ? 1 : 0}|${normalizedTrack === 'star' || normalizedTrack === 'STAR' ? 'STAR' : 'M'}`
      : `${normalizedTrack}|${hurry ? 1 : 0}|${routedCtx.mapSkin}|${routedCtx.charId}|${routedCtx.charSkin}|${routedCtx.themeNum}|${routedCtx.setNum}|${routedCtx.musicType}|${effectiveConsole}|${effectiveSet}|${loop ? 1 : 0}`;

    const hasActiveBgm =
      !this.bgmPaused &&
      (this.bgmTimer !== null ||
        this.gmeProcessor !== null ||
        this.bgmLoadingKey === nextKey);
    if (this.bgmKey === nextKey && hasActiveBgm) return;

    const isMinorTrack =
      normalizedTrack === 'star' ||
      normalizedTrack === 'STAR' ||
      normalizedTrack === 'pipeBonus' ||
      normalizedTrack === 'coinHeaven' ||
      normalizedTrack === 'underGround';
    const isTerminalOrMenuTrack =
      !isMinorTrack &&
      (ONE_SHOT_MUSIC_TYPES.has(normalizedTrack) ||
        normalizedTrack === 'TITLE_SCREEN' ||
        normalizedTrack === 'CHAR_SEL' ||
        normalizedTrack === 'CREDITS');

    // Dual-player AS3 behavior (SoundManager.as musicPlayerMain / musicPlayerMinor):
    // 1. If returning to the exact suspended main track at the same hurry state, resume it seamlessly.
    if (
      !isMinorTrack &&
      !isTerminalOrMenuTrack &&
      this.suspendedMainBgm &&
      this.suspendedMainBgm.key === nextKey &&
      this.ctx
    ) {
      const sup = this.suspendedMainBgm;
      this.suspendedMainBgm = null;
      this.stopBgm(false);
      this.bgmPaused = false;
      this.bgmTrack = sup.track;
      this.bgmKey = sup.key;
      this.bgmLoadingKey = null;
      this.hurryUp = sup.hurry;
      this.bgmLoop = true;
      this.bgmSavedFallback = sup.fallback;
      this.bgmOnEnded = opts?.onEnded;
      this.activeSongVolume = sup.songVolume;
      this.gmeEmuPtr = sup.emuPtr;
      this.gmeRefPtr = sup.refPtr;
      this.gmePcmPtr = sup.pcmPtr;
      this.gmeProcessor = sup.processor;
      this.bgmGainNode = sup.gainNode;
      sup.gainNode.gain.setValueAtTime(this.computeEffectiveBgmGain(), this.ctx.currentTime);
      try {
        sup.processor.connect(sup.gainNode);
      } catch {
        // ignore
      }
      return;
    }

    // 2. If entering a minor track (STAR or sub-area) while a looping main GME track is active,
    // suspend the main track instead of tearing it down so we can resume it at its exact offset.
    if (
      isMinorTrack &&
      this.gmeProcessor &&
      this.bgmGainNode &&
      this.gmeEmuPtr &&
      this.bgmTrack &&
      this.bgmKey &&
      this.bgmTrack !== 'star' &&
      this.bgmTrack !== 'STAR' &&
      this.bgmLoop &&
      resolved
    ) {
      this.freeSuspendedMainBgm();
      try {
        this.gmeProcessor.disconnect();
      } catch {
        // ignore
      }
      this.suspendedMainBgm = {
        track: this.bgmTrack,
        key: this.bgmKey,
        hurry: this.hurryUp,
        song: resolved.song,
        songVolume: this.activeSongVolume,
        emuPtr: this.gmeEmuPtr,
        refPtr: this.gmeRefPtr,
        pcmPtr: this.gmePcmPtr,
        processor: this.gmeProcessor,
        gainNode: this.bgmGainNode,
        fallback: this.bgmSavedFallback,
      };
      this.gmeProcessor = null;
      this.bgmGainNode = null;
      this.gmeEmuPtr = 0;
      this.gmeRefPtr = 0;
      this.gmePcmPtr = 0;
      this.stopBgm(false);
    } else {
      this.stopBgm(!isMinorTrack || isTerminalOrMenuTrack);
    }

    this.bgmPaused = false;
    this.bgmTrack = normalizedTrack;
    this.bgmKey = nextKey;
    this.hurryUp = hurry;
    this.bgmLoop = effectiveLoop;
    this.bgmSavedFallback = { track: normalizedTrack, hurry, loop: effectiveLoop };
    this.bgmOnEnded = opts?.onEnded;
    this.bgmStep = 0;

    const token = ++this.bgmRequestToken;
    if (resolved && typeof window !== 'undefined') {
      this.bgmLoadingKey = nextKey;
      void this.startGmeBgm(
        resolved.song,
        resolved.tempoBoost,
        resolved.resolvedMusicType,
        hurry,
        effectiveLoop,
        token
      );
      return;
    }

    this.bgmLoadingKey = null;
    this.startSynthBgm(
      resolved?.resolvedMusicType || normalizedTrack,
      hurry,
      effectiveLoop,
      token
    );
  }

  private async startGmeBgm(
    song: SongSpec,
    tempoBoost: number,
    fallbackType: string,
    hurry: boolean,
    loop: boolean,
    token: number
  ): Promise<void> {
    if (!assets.isReady()) {
      await assets.ensureLoaded();
    }
    if (token !== this.bgmRequestToken) return;

    const manifestEntry = assets.musicManifest?.[song.manifestKey];
    if (!manifestEntry) {
      this.bgmLoadingKey = null;
      this.startSynthBgm(fallbackType, hurry, loop, token);
      return;
    }

    const audioCtx = this.unlock();
    if (!audioCtx) {
      this.bgmLoadingKey = null;
      this.startSynthBgm(fallbackType, hurry, loop, token);
      return;
    }

    let bytes = this.musicBytesCache.get(manifestEntry.url);
    if (!bytes) {
      try {
        const res = await fetch(manifestEntry.url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        bytes = new Uint8Array(await res.arrayBuffer());
        this.musicBytesCache.set(manifestEntry.url, bytes);
      } catch {
        if (token === this.bgmRequestToken) {
          this.bgmLoadingKey = null;
          this.startSynthBgm(fallbackType, hurry, loop, token);
        }
        return;
      }
    }
    if (token !== this.bgmRequestToken) return;

    const mod = await this.loadLibGme();
    if (token !== this.bgmRequestToken) return;
    if (!mod) {
      this.bgmLoadingKey = null;
      this.startSynthBgm(fallbackType, hurry, loop, token);
      return;
    }

    let refPtr = 0;
    let emuPtr = 0;
    let pcmPtr = 0;
    try {
      refPtr = mod._malloc(4);
      const dataPtr = mod._malloc(bytes.length);
      mod.HEAPU8.set(bytes, dataPtr);
      const errOpen = mod.ccall(
        'gme_open_data',
        'number',
        ['number', 'number', 'number', 'number'],
        [dataPtr, bytes.length, refPtr, audioCtx.sampleRate]
      );
      mod._free(dataPtr);
      if (errOpen !== 0) {
        throw new Error(`gme_open_data failed (${errOpen})`);
      }

      emuPtr = mod.getValue(refPtr, 'i32');
      if (!emuPtr) {
        throw new Error('gme_open_data returned null emulator pointer');
      }

      mod.ccall('gme_ignore_silence', 'number', ['number', 'number'], [emuPtr, 1]);
      const trackCount = mod.ccall('gme_track_count', 'number', ['number'], [emuPtr]);
      const rawTrack = song.track > 0 ? song.track - 1 : 0;
      const trackIdx = Math.min(Math.max(0, trackCount - 1), Math.max(0, rawTrack));
      const errStart = mod.ccall('gme_start_track', 'number', ['number', 'number'], [emuPtr, trackIdx]);
      if (errStart !== 0) {
        throw new Error(`gme_start_track failed (${errStart})`);
      }

      if (song.start && song.start > 0) {
        mod.ccall('gme_seek', 'number', ['number', 'number'], [emuPtr, song.start]);
      }
      if (tempoBoost !== 1) {
        mod.ccall('gme_set_tempo', 'number', ['number', 'number'], [emuPtr, tempoBoost]);
      }

      pcmPtr = mod._malloc(GME_BUFFER_FRAMES * 2 * 2);

      if (token !== this.bgmRequestToken) {
        mod.ccall('gme_delete', 'number', ['number'], [emuPtr]);
        mod._free(pcmPtr);
        mod._free(refPtr);
        return;
      }

      this.activeSongVolume = song.volume;
      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(this.computeEffectiveBgmGain(), audioCtx.currentTime);
      gain.connect(audioCtx.destination);

      let oneShotEndedFired = false;
      const proc = audioCtx.createScriptProcessor(GME_BUFFER_FRAMES, 0, 2);
      proc.onaudioprocess = (ev) => {
        const outL = ev.outputBuffer.getChannelData(0);
        const outR = ev.outputBuffer.getChannelData(1);
        if (token !== this.bgmRequestToken || this.gmeEmuPtr !== emuPtr || !this.gmeModule) {
          outL.fill(0);
          outR.fill(0);
          return;
        }
        if (this.gmeModule.ccall('gme_track_ended', 'number', ['number'], [emuPtr]) === 1) {
          if (loop) {
            this.gmeModule.ccall('gme_start_track', 'number', ['number', 'number'], [emuPtr, trackIdx]);
          } else {
            outL.fill(0);
            outR.fill(0);
            if (!oneShotEndedFired) {
              oneShotEndedFired = true;
              const cb = this.bgmOnEnded;
              setTimeout(() => {
                if (token === this.bgmRequestToken) {
                  this.stopBgm();
                  cb?.();
                }
              }, 0);
            }
            return;
          }
        }
        const errPlay = this.gmeModule.ccall(
          'gme_play',
          'number',
          ['number', 'number', 'number'],
          [emuPtr, GME_BUFFER_FRAMES * 2, pcmPtr]
        );
        if (errPlay !== 0) {
          outL.fill(0);
          outR.fill(0);
          return;
        }
        const heap16 = this.gmeModule.HEAP16;
        const baseIdx = pcmPtr >> 1;
        for (let i = 0; i < GME_BUFFER_FRAMES; i++) {
          const s = baseIdx + i * 2;
          outL[i] = heap16[s] / 32768;
          outR[i] = heap16[s + 1] / 32768;
        }
      };
      if (!this.bgmPaused) {
        proc.connect(gain);
      }

      this.gmeRefPtr = refPtr;
      this.gmeEmuPtr = emuPtr;
      this.gmePcmPtr = pcmPtr;
      this.gmeProcessor = proc;
      this.bgmGainNode = gain;
      this.bgmLoadingKey = null;
    } catch {
      if (emuPtr) mod.ccall('gme_delete', 'number', ['number'], [emuPtr]);
      if (pcmPtr) mod._free(pcmPtr);
      if (refPtr) mod._free(refPtr);
      if (token === this.bgmRequestToken) {
        this.bgmLoadingKey = null;
        this.startSynthBgm(fallbackType, hurry, loop, token);
      }
    }
  }

  private startSynthBgm(trackKey: string, hurry: boolean, loop: boolean, token: number): void {
    if (token !== this.bgmRequestToken || typeof window === 'undefined') return;
    const melodies: Record<string, number[]> = {
      normal: [659, 659, 0, 659, 0, 523, 659, 0, 784, 0, 0, 0, 392, 0, 0, 0],
      platform: [659, 659, 0, 659, 0, 523, 659, 0, 784, 0, 0, 0, 392, 0, 0, 0],
      cheepCheep: [523, 659, 784, 659, 587, 740, 880, 740, 523, 659, 784, 1046, 880, 784, 659, 587],
      coinHeaven: [784, 988, 1175, 1318, 1175, 988, 784, 659, 784, 988, 1175, 1568, 1318, 1175, 988, 784],
      underGround: [523, 1046, 440, 880, 466, 932, 0, 0, 523, 1046, 440, 880, 466, 932, 0, 0],
      pipeBonus: [523, 1046, 440, 880, 466, 932, 0, 0, 349, 698, 294, 587, 311, 622, 0, 0],
      water: [392, 440, 494, 523, 587, 659, 587, 523, 494, 523, 587, 494, 440, 392, 330, 392],
      castle: [330, 349, 392, 349, 330, 311, 330, 392, 294, 330, 349, 330, 294, 277, 294, 349],
      darkEpic: [392, 0, 466, 523, 0, 466, 392, 349, 330, 0, 392, 466, 0, 392, 330, 294],
      star: [587, 587, 587, 0, 523, 587, 0, 659, 587, 523, 587, 0, 494, 523, 0, 587],
      STAR: [587, 587, 587, 0, 523, 587, 0, 659, 587, 523, 587, 0, 494, 523, 0, 587],
      TITLE_SCREEN: [659, 659, 0, 659, 0, 523, 659, 0, 784, 0, 0, 0, 392, 0, 0, 0],
      CHAR_SEL: [523, 659, 784, 1046, 784, 659, 587, 740, 880, 1175, 880, 740],
      CHOOSE_CHARACTER: [523, 659, 784, 1046],
      WIN: [392, 523, 659, 784, 1046, 784, 1046],
      WIN_CASTLE: [523, 659, 784, 1046, 988, 1046, 1318],
      DIE: [659, 622, 587, 523, 440, 349, 262],
      GAME_OVER: [523, 392, 330, 440, 494, 440, 392, 349, 392, 330],
      CREDITS: [523, 659, 784, 659, 523, 587, 659, 784, 880, 784, 659, 523],
      INTRO_LEVEL: [523, 659, 784],
    };

    const notes = melodies[trackKey] || melodies.normal;
    const isStar = trackKey === 'star' || trackKey === 'STAR';
    const baseMs = isStar ? 110 : trackKey === 'water' ? 210 : 155;
    const stepMs = hurry ? Math.round(baseMs * 0.72) : baseMs;

    this.bgmTimer = window.setInterval(() => {
      if (token !== this.bgmRequestToken || this.bgmPaused) return;
      if (!loop && this.bgmStep >= notes.length) {
        const cb = this.bgmOnEnded;
        this.stopBgm();
        cb?.();
        return;
      }
      const freq = notes[this.bgmStep % notes.length];
      this.bgmStep++;
      if (!this.ctx || this.ctx.state !== 'running' || this.bgmVolume <= 0.01) return;
      if (freq > 0) {
        const vol = this.bgmVolume * 0.08;
        const type: OscillatorType =
          trackKey === 'water' ? 'triangle' : trackKey === 'castle' ? 'sawtooth' : 'square';
        this.tone(this.ctx, this.ctx.currentTime, freq, (stepMs / 1000) * 0.82, type, vol);
      }
    }, stepMs);
  }

  public stopBgm(clearSuspendedMain = true): void {
    this.bgmRequestToken++;
    this.bgmPaused = false;
    this.bgmOnEnded = undefined;
    this.bgmLoadingKey = null;
    if (clearSuspendedMain) {
      this.freeSuspendedMainBgm();
    }
    if (this.bgmWarnTimer !== null) {
      clearTimeout(this.bgmWarnTimer);
      this.bgmWarnTimer = null;
    }
    if (this.bgmWarnSource) {
      try {
        this.bgmWarnSource.onended = null;
        this.bgmWarnSource.stop();
      } catch {
        // ignore
      }
      this.bgmWarnSource = null;
    }
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.gmeProcessor) {
      this.gmeProcessor.onaudioprocess = null;
      try {
        this.gmeProcessor.disconnect();
      } catch {
        // ignore disconnect errors
      }
      this.gmeProcessor = null;
    }
    if (this.bgmGainNode) {
      try {
        this.bgmGainNode.disconnect();
      } catch {
        // ignore disconnect errors
      }
      this.bgmGainNode = null;
    }
    if (this.gmeModule) {
      if (this.gmeEmuPtr) {
        this.gmeModule.ccall('gme_delete', 'number', ['number'], [this.gmeEmuPtr]);
        this.gmeEmuPtr = 0;
      }
      if (this.gmePcmPtr) {
        this.gmeModule._free(this.gmePcmPtr);
        this.gmePcmPtr = 0;
      }
      if (this.gmeRefPtr) {
        this.gmeModule._free(this.gmeRefPtr);
        this.gmeRefPtr = 0;
      }
    }
    this.bgmTrack = null;
    this.bgmKey = null;
    this.bgmSavedFallback = null;
  }

  private tone(
    ctx: AudioContext,
    startTime: number,
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number
  ): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    g.gain.setValueAtTime(vol, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.01);
  }

  private sweep(
    ctx: AudioContext,
    startTime: number,
    fStart: number,
    fEnd: number,
    dur: number,
    type: OscillatorType,
    vol: number
  ): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(fStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), startTime + dur);
    g.gain.setValueAtTime(vol, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.01);
  }

  private arpeggio(
    ctx: AudioContext,
    startTime: number,
    freqs: number[],
    stepDur: number,
    type: OscillatorType,
    vol: number
  ): void {
    freqs.forEach((f, idx) => {
      if (f > 0) this.tone(ctx, startTime + idx * stepDur, f, stepDur * 0.92, type, vol);
    });
  }

  private noiseBurst(ctx: AudioContext, startTime: number, dur: number, vol: number): void {
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
    src.connect(g);
    g.connect(ctx.destination);
    src.start(startTime);
  }
}

export const soundManager = new SoundManager();
