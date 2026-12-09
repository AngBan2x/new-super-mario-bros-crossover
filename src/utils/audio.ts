/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import musicTablesJson from '../data/musicTables.json';
import { assets } from '../engine/assets';
import { AreaType } from '../types';

import { CharacterId, CoinSoundOption, MusicConsoleOption, MusicSetOption } from '../types';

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
}

const CHAR_HOME_SKIN: Record<CharacterId, number> = {
  mario: 0,
  luigi: 11,
  link: 9,
  megaman: 0,
  bass: 1,
  samus: 3,
  simon: 15,
  bill: 5,
  ryu: 14,
  sophia: 6,
};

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

const MUSIC_TABLES = musicTablesJson as unknown as MusicTablesFile;

const GME_BUFFER_FRAMES = 4096;

interface LibGmeModule {
  ccall: (ident: string, returnType: string | null, argTypes: string[], args: unknown[]) => number;
  getValue: (ptr: number, type: string) => number;
  _malloc: (size: number) => number;
  _free: (ptr: number) => void;
  HEAPU8: Uint8Array;
  HEAP16: Int16Array;
}

export function resolveBgmSongSpec(
  track: AreaType | 'star' | string,
  hurry: boolean,
  ctx: BgmContext
): { song: SongSpec; tempoBoost: number; resolvedMusicType: string } | null {
  const skinKey = String(Math.max(0, ctx.mapSkin ?? 0));
  const skin = MUSIC_TABLES.skins[skinKey] || MUSIC_TABLES.skins['0'];
  if (!skin) return null;

  if (track === 'star') {
    const base = skin.typePlayList.STAR;
    if (!base) return null;
    if (hurry) {
      if (base.hurry) return { song: base.hurry, tempoBoost: 1, resolvedMusicType: 'STAR' };
      return { song: base, tempoBoost: 1.35, resolvedMusicType: 'STAR' };
    }
    return { song: base, tempoBoost: 1, resolvedMusicType: 'STAR' };
  }

  let effectiveType = track;
  if (ctx.musicType) {
    const normalizedOverride =
      ctx.musicType === 'MT_DARK_EPIC' ? 'darkEpic' : ctx.musicType;
    if (skin.overridableMusicTypes.includes(track)) {
      effectiveType = normalizedOverride;
    }
  }

  const tgKey = `${ctx.themeNum ?? 1}:${ctx.setNum ?? 1}`;
  const base =
    skin.themePlayList?.[tgKey]?.[effectiveType] ||
    skin.typePlayList[effectiveType] ||
    skin.typePlayList.normal;
  if (!base) return null;

  if (hurry) {
    if (base.hurry) return { song: base.hurry, tempoBoost: 1, resolvedMusicType: effectiveType };
    if (skin.typePlayList.HURRY) {
      return { song: skin.typePlayList.HURRY, tempoBoost: 1, resolvedMusicType: effectiveType };
    }
    return { song: base, tempoBoost: 1.35, resolvedMusicType: effectiveType };
  }

  return { song: base, tempoBoost: 1, resolvedMusicType: effectiveType };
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
  // Character combat SFX
  | 'swordSlash'
  | 'swordBeam'
  | 'boomerang'
  | 'bow'
  | 'bomb'
  | 'megaBuster'
  | 'chargeShot'
  | 'screwCrusher'
  | 'waterShield'
  | 'samusShot'
  | 'samusIce'
  | 'samusMissile'
  | 'samusStep'
  | 'whip'
  | 'dagger'
  | 'axe'
  | 'holyWater'
  | 'stopwatch'
  | 'billShot'
  | 'billMachine'
  | 'billSpread'
  | 'billLaser'
  | 'ryuSlash'
  | 'shuriken'
  | 'fireWheel'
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
  | 'bowserFire'
  | 'bowserFall'
  | 'bulletCannon'
  | 'enemyHit'
  | 'freeze';

const EXTRACTED_BUFFER_MAP: Partial<Record<SoundCue, string>> = {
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
  swordSlash: 'LinkStabSnd',
  swordBeam: 'LinkShootSwordSnd',
  boomerang: 'LinkBoomerangSnd',
  bow: 'LinkShootArrowSnd',
  bomb: 'LinkBombExplodeSnd',
  megaBuster: 'MegaManShootSnd',
  chargeShot: 'MegaManChargeShotSnd',
  screwCrusher: 'MegaManScrewCrusherSnd',
  waterShield: 'MegaManWaterShieldSnd',
  samusShot: 'SamusLongBeamSnd',
  samusIce: 'SamusIceBeamSnd',
  samusMissile: 'SamusShootMissileSnd',
  samusStep: 'SamusStepSnd',
  whip: 'SimonWhipSnd',
  dagger: 'SimonThrowDaggerSnd',
  axe: 'SimonAxeSnd',
  holyWater: 'SimonHolyWaterExplodeSnd',
  stopwatch: 'SimonStopWatchSnd',
  billShot: 'BillNormalShotSnd',
  billMachine: 'BillMachineGunSnd',
  billSpread: 'BillSpreadSnd',
  billLaser: 'BillLaserSnd',
  ryuSlash: 'RyuAttackSnd',
  shuriken: 'RyuThrowSmallStarSnd',
  fireWheel: 'RyuArtOfFireWheelSnd',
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
  bowserFire: 'GameBowserFireSnd',
  bowserFall: 'GameBowserFallSnd',
  bulletCannon: 'GameCanonSnd',
  enemyHit: 'MegaManHitEnemySnd',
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
  swordSlash: 0,
  swordBeam: 13,
  boomerang: -4,
  bow: 0,
  bomb: 0,
  megaBuster: -12,
  chargeShot: 0,
  screwCrusher: 20,
  waterShield: -10,
  samusShot: 0,
  samusIce: 0,
  samusMissile: 0,
  samusStep: -5,
  whip: -12,
  dagger: 0,
  axe: -17,
  holyWater: 0,
  stopwatch: 0,
  billShot: -16,
  billMachine: -16,
  billSpread: -12,
  billLaser: 0,
  ryuSlash: 0,
  shuriken: -5,
  fireWheel: 0,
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

class SoundManager {
  private ctx: AudioContext | null = null;
  private decodedBuffers = new Map<string, AudioBuffer>();
  private loadingBuffers = false;
  private sfxVolume = 0.75;
  private bgmVolume = 0.45;
  private sfxEnabled = true;
  private bgmEnabled = true;
  private coinSoundType: CoinSoundOption = 'normal';
  private musicConsole: MusicConsoleOption = 'map';
  private musicSet: MusicSetOption = 'map';
  private bgmTimer: number | null = null;
  private bgmTrack: string | null = null;
  private bgmKey: string | null = null;
  private bgmStep = 0;
  private hurryUp = false;
  private musicCtx: Required<BgmContext> = {
    mapSkin: 0,
    themeNum: 1,
    setNum: 1,
    musicType: '',
    charId: 'mario',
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
  private musicBytesCache = new Map<string, Uint8Array>();
  private activeLoops = new Map<string, { osc?: OscillatorNode; gain?: GainNode; source?: AudioBufferSourceNode }>();

  public unlock(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.loadingBuffers) {
      void this.preloadExtractedSfx();
    }
    return this.ctx;
  }

  public setMusicContext(ctx: BgmContext): void {
    this.musicCtx = {
      mapSkin: ctx.mapSkin ?? this.musicCtx.mapSkin,
      themeNum: ctx.themeNum ?? this.musicCtx.themeNum,
      setNum: ctx.setNum ?? this.musicCtx.setNum,
      musicType: ctx.musicType ?? '',
      charId: ctx.charId ?? this.musicCtx.charId,
    };
  }

  public setAudioOptions(opts: {
    sfxEnabled?: boolean;
    bgmEnabled?: boolean;
    coinSoundType?: CoinSoundOption;
    musicConsole?: MusicConsoleOption;
    musicSet?: MusicSetOption;
    charId?: CharacterId;
  }): void {
    if (opts.sfxEnabled !== undefined) this.sfxEnabled = opts.sfxEnabled;
    if (opts.bgmEnabled !== undefined) this.bgmEnabled = opts.bgmEnabled;
    if (opts.coinSoundType !== undefined) this.coinSoundType = opts.coinSoundType;
    if (opts.musicConsole !== undefined) this.musicConsole = opts.musicConsole;
    if (opts.musicSet !== undefined) this.musicSet = opts.musicSet;
    if (opts.charId !== undefined) this.musicCtx.charId = opts.charId;
    if (!this.bgmEnabled) {
      this.stopBgm();
    } else if (this.bgmGainNode && this.ctx) {
      this.bgmGainNode.gain.setValueAtTime(this.computeEffectiveBgmGain(), this.ctx.currentTime);
    }
  }

  private resolveEffectiveMusicSkin(): number {
    let baseSkin = this.musicCtx.mapSkin;
    if (this.musicSet === 'character') {
      baseSkin = CHAR_HOME_SKIN[this.musicCtx.charId] ?? baseSkin;
    } else if (this.musicSet === 'random') {
      baseSkin = (this.musicCtx.mapSkin + this.musicCtx.themeNum * 3) % 17;
    }
    if (this.musicConsole === 'gb') return 2;
    if (this.musicConsole === 'snes') return baseSkin === 1 || baseSkin === 4 || baseSkin === 10 || baseSkin === 11 || baseSkin === 13 ? baseSkin : 1;
    if (this.musicConsole === 'nes') return baseSkin === 2 || baseSkin === 1 || baseSkin === 4 || baseSkin === 10 || baseSkin === 13 ? 0 : baseSkin;
    if (this.musicConsole === 'character') return CHAR_HOME_SKIN[this.musicCtx.charId] ?? baseSkin;
    return baseSkin;
  }

  private computeEffectiveBgmGain(): number {
    if (!this.bgmEnabled || this.bgmVolume <= 0.01) return 0;
    return this.bgmVolume * Math.max(0.1, this.activeSongVolume / 100) * 0.75;
  }

  public setVolumes(sfx: number, bgm: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, sfx));
    this.bgmVolume = Math.max(0, Math.min(1, bgm));
    if (this.bgmGainNode && this.ctx) {
      this.bgmGainNode.gain.setValueAtTime(this.computeEffectiveBgmGain(), this.ctx.currentTime);
    }
  }

  private async preloadExtractedSfx(): Promise<void> {
    if (this.loadingBuffers) return;
    this.loadingBuffers = true;
    try {
      await assets.ensureLoaded();
      const manifest = assets.sfxManifest;
      const ctx = this.ctx;
      if (!manifest || !ctx) {
        this.loadingBuffers = false;
        return;
      }

      await Promise.all(
        Object.entries(manifest).map(async ([name, entry]) => {
          if (this.decodedBuffers.has(name)) return;
          try {
            const res = await fetch(entry.url);
            if (!res.ok) return;
            const arr = await res.arrayBuffer();
            const decoded = await ctx.decodeAudioData(arr);
            const buf = name === 'SophiaHoverSnd' ? createSeamlessLoopBuffer(ctx, decoded) : decoded;
            this.decodedBuffers.set(name, buf);
          } catch {
            // Graceful fallback to synthesized Web Audio SFX
          }
        })
      );
    } catch {
      this.loadingBuffers = false;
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
        g.gain.value = Math.min(1, this.sfxVolume * getOriginalSfxGain(cue) * coinScale);
        src.connect(g);
        g.connect(ctx.destination);
        src.start();
        return;
      }
    }

    const now = ctx.currentTime;
    const vol = this.sfxVolume * 0.25 * coinScale;

    switch (cue) {
      case 'jump':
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
        this.sweep(ctx, now, 150, 75, 0.09, 'triangle', vol * 1.1);
        break;
      case 'brickBreak':
        this.noiseBurst(ctx, now, 0.14, vol * 1.3);
        this.sweep(ctx, now, 200, 60, 0.12, 'sawtooth', vol * 0.8);
        break;
      case 'coin':
      case 'points':
        this.tone(ctx, now, 987.77, 0.06, 'square', vol);
        this.tone(ctx, now + 0.06, 1318.51, 0.18, 'square', vol);
        break;
      case 'powerupAppear':
        this.arpeggio(ctx, now, [330, 392, 494, 587], 0.05, 'triangle', vol);
        break;
      case 'powerup':
        this.arpeggio(ctx, now, [523, 659, 784, 1046, 784, 1046, 1318], 0.06, 'square', vol);
        break;
      case 'powerdown':
      case 'pipe':
        this.arpeggio(ctx, now, [494, 415, 349, 294, 247], 0.06, 'sawtooth', vol);
        break;
      case '1up':
        this.arpeggio(ctx, now, [330, 392, 659, 523, 587, 784], 0.075, 'square', vol);
        break;
      case 'fireball':
        this.sweep(ctx, now, 620, 180, 0.09, 'square', vol * 0.9);
        break;
      case 'swordSlash':
      case 'ryuSlash':
        this.noiseBurst(ctx, now, 0.07, vol * 0.7);
        this.sweep(ctx, now, 720, 260, 0.08, 'sawtooth', vol * 0.65);
        break;
      case 'swordBeam':
        this.sweep(ctx, now, 1100, 480, 0.13, 'square', vol * 0.7);
        break;
      case 'megaBuster':
        this.sweep(ctx, now, 920, 280, 0.08, 'square', vol * 0.8);
        break;
      case 'chargeShot':
        this.sweep(ctx, now, 640, 160, 0.22, 'sawtooth', vol * 1.1);
        this.noiseBurst(ctx, now, 0.14, vol * 0.8);
        break;
      case 'samusShot':
      case 'billShot':
        this.sweep(ctx, now, 840, 240, 0.08, 'square', vol * 0.85);
        break;
      case 'billMachine':
        this.sweep(ctx, now, 680, 210, 0.05, 'sawtooth', vol * 0.75);
        break;
      case 'billSpread':
        this.sweep(ctx, now, 980, 310, 0.1, 'square', vol * 0.95);
        break;
      case 'billLaser':
        this.sweep(ctx, now, 1400, 350, 0.16, 'sawtooth', vol * 0.9);
        break;
      case 'samusIce':
      case 'freeze':
        this.arpeggio(ctx, now, [1046, 1396, 1760], 0.04, 'triangle', vol);
        break;
      case 'samusMissile':
      case 'sophiaMissile':
      case 'sophiaBulletExplode':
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
        this.sweep(ctx, now, 180, 90, 0.07, 'triangle', vol);
        break;
      case 'whip':
        this.noiseBurst(ctx, now, 0.09, vol * 1.1);
        this.sweep(ctx, now, 520, 140, 0.09, 'sawtooth', vol * 0.8);
        break;
      case 'dagger':
      case 'shuriken':
        this.sweep(ctx, now, 980, 620, 0.06, 'triangle', vol * 0.8);
        break;
      case 'axe':
      case 'boomerang':
        this.sweep(ctx, now, 340, 560, 0.09, 'triangle', vol * 0.9);
        break;
      case 'holyWater':
      case 'fireWheel':
        this.noiseBurst(ctx, now, 0.18, vol * 0.8);
        this.sweep(ctx, now, 500, 240, 0.18, 'triangle', vol * 0.7);
        break;
      case 'bomb':
      case 'bridgeBreak':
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
        this.arpeggio(ctx, now, [659, 622, 587, 523, 440, 349, 262], 0.1, 'square', vol);
        break;
      case 'gameOver':
        this.arpeggio(ctx, now, [523, 392, 330, 440, 494, 440, 392, 349, 392, 330], 0.14, 'triangle', vol);
        break;
      case 'pause':
        this.arpeggio(ctx, now, [659, 523, 659, 523], 0.055, 'square', vol);
        break;
      case 'cursor':
        this.tone(ctx, now, 784, 0.04, 'square', vol * 0.7);
        break;
      case 'enemyHit':
      case 'sophiaHitEnemy':
      case 'sophiaKillEnemy':
        this.sweep(ctx, now, 480, 210, 0.07, 'square', vol * 0.8);
        break;
      default:
        this.tone(ctx, now, 440, 0.07, 'square', vol * 0.6);
        break;
    }
  }

  /** Keep an extracted looping cue synchronized with a simulation state. */
  public setLoop(id: string, cue: SoundCue, enabled: boolean): void {
    if (!enabled || !this.sfxEnabled || this.sfxVolume <= 0.01) {
      this.stopLoop(id);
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
    gain.gain.value = Math.min(1, this.sfxVolume * getOriginalSfxGain(cue));
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start();
    this.activeLoops.set(id, { source, gain });
  }

  public startChargeLoop(): void {
    if (this.activeLoops.has('charge') || !this.sfxEnabled || this.sfxVolume <= 0.01) return;
    const ctx = this.unlock();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(760, ctx.currentTime + 0.9);
    gain.gain.setValueAtTime(this.sfxVolume * 0.08, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    this.activeLoops.set('charge', { osc, gain });
  }

  public stopLoop(id: string): void {
    const entry = this.activeLoops.get(id);
    if (!entry) return;
    try {
      entry.osc?.stop();
      entry.source?.stop();
    } catch {
      // ignore already stopped
    }
    this.activeLoops.delete(id);
  }

  public stopAllLoops(): void {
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

  public setBgm(track: AreaType | 'star' | 'none' | string, hurry = false, ctx?: BgmContext): void {
    if (ctx) this.setMusicContext(ctx);
    const normalized = track === 'none' ? null : track;
    if (!normalized || !this.bgmEnabled) {
      this.stopBgm();
      return;
    }

    const effectiveSkin = this.resolveEffectiveMusicSkin();
    const routedCtx: Required<BgmContext> = { ...this.musicCtx, mapSkin: effectiveSkin };
    const nextKey = `${normalized}|${hurry ? 1 : 0}|${routedCtx.mapSkin}|${routedCtx.themeNum}|${routedCtx.setNum}|${routedCtx.musicType}`;
    const hasActiveBgm = this.bgmTimer !== null || this.gmeProcessor !== null;
    if (this.bgmKey === nextKey && hasActiveBgm) return;

    this.stopBgm();
    this.bgmTrack = normalized;
    this.bgmKey = nextKey;
    this.hurryUp = hurry;
    this.bgmStep = 0;

    const token = ++this.bgmRequestToken;
    const resolved = resolveBgmSongSpec(normalized, hurry, routedCtx);
    if (resolved && typeof window !== 'undefined') {
      void this.startGmeBgm(resolved.song, resolved.tempoBoost, resolved.resolvedMusicType, hurry, token);
      return;
    }

    this.startSynthBgm(resolved?.resolvedMusicType || normalized, hurry, token);
  }

  private async startGmeBgm(
    song: SongSpec,
    tempoBoost: number,
    fallbackType: string,
    hurry: boolean,
    token: number
  ): Promise<void> {
    if (!assets.isReady()) {
      await assets.ensureLoaded();
    }
    if (token !== this.bgmRequestToken) return;

    const manifestEntry = assets.musicManifest?.[song.manifestKey];
    if (!manifestEntry) {
      this.startSynthBgm(fallbackType, hurry, token);
      return;
    }

    const audioCtx = this.unlock();
    if (!audioCtx) {
      this.startSynthBgm(fallbackType, hurry, token);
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
          this.startSynthBgm(fallbackType, hurry, token);
        }
        return;
      }
    }
    if (token !== this.bgmRequestToken) return;

    const mod = await this.loadLibGme();
    if (token !== this.bgmRequestToken) return;
    if (!mod) {
      this.startSynthBgm(fallbackType, hurry, token);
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
          this.gmeModule.ccall('gme_start_track', 'number', ['number', 'number'], [emuPtr, trackIdx]);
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
      proc.connect(gain);

      this.gmeRefPtr = refPtr;
      this.gmeEmuPtr = emuPtr;
      this.gmePcmPtr = pcmPtr;
      this.gmeProcessor = proc;
      this.bgmGainNode = gain;
    } catch {
      if (emuPtr) mod.ccall('gme_delete', 'number', ['number'], [emuPtr]);
      if (pcmPtr) mod._free(pcmPtr);
      if (refPtr) mod._free(refPtr);
      if (token === this.bgmRequestToken) {
        this.startSynthBgm(fallbackType, hurry, token);
      }
    }
  }

  private startSynthBgm(trackKey: string, hurry: boolean, token: number): void {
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
    };

    const notes = melodies[trackKey] || melodies.normal;
    const isStar = trackKey === 'star' || trackKey === 'STAR';
    const baseMs = isStar ? 110 : trackKey === 'water' ? 210 : 155;
    const stepMs = hurry ? Math.round(baseMs * 0.72) : baseMs;

    this.bgmTimer = window.setInterval(() => {
      if (token !== this.bgmRequestToken) return;
      if (!this.ctx || this.ctx.state !== 'running' || this.bgmVolume <= 0.01) return;
      const freq = notes[this.bgmStep % notes.length];
      this.bgmStep++;
      if (freq > 0) {
        const vol = this.bgmVolume * 0.08;
        const type: OscillatorType =
          trackKey === 'water' ? 'triangle' : trackKey === 'castle' ? 'sawtooth' : 'square';
        this.tone(this.ctx, this.ctx.currentTime, freq, (stepMs / 1000) * 0.82, type, vol);
      }
    }, stepMs);
  }

  public stopBgm(): void {
    this.bgmRequestToken++;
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
