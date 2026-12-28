/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { assets } from '../engine/assets';
import { GmeMusicEngine, ORIGINAL_GME_SAMPLE_RATE, toGmeTrackIndex } from './music/gmeMusicEngine';
import { resolveOriginalMusic } from './music/musicCatalog';
import type { OriginalMusicCatalog, ResolvedOriginalMusic } from './music/musicCatalog';
import type { MusicGameSelection } from './music/musicGameSelection';
import { resolveMusicGameSelection } from './music/musicGameSelection';
import type { AreaType, GameState } from '../types';

export function resolveTimeWarningIntroMusic(
  catalog: OriginalMusicCatalog,
  selection: MusicGameSelection,
  slot: 'primary' | 'secondary',
): ResolvedOriginalMusic | null {
  const gameClass = selection.consoleType === 1 ? 'GameSuperMarioBrosSnes' : 'GameSuperMarioBros';
  const game = catalog.games.find((entry) => entry.gameClass === gameClass);
  const songName = selection.consoleType === 1 ? 'SngTimeUpWarning' : 'SngSecondsLeft';
  const song = game?.songs.find((entry) => entry.name === songName);
  const resource = song && game ? game.banks[song.bankVariable]?.resource ?? null : null;
  if (!game || !song || !song.resourceAvailable || !resource) return null;
  return { gameClass: game.gameClass, song, resource, musicType: 'SECONDS_LEFT_INTRO', slot, selection: 'type' };
}

const AREA_MUSIC_TYPE: Record<AreaType, string> = {
  normal: 'LT_NORMAL',
  underGround: 'LT_UNDER_GROUND',
  water: 'LT_WATER',
  castle: 'LT_CASTLE',
  platform: 'LT_PLATFORM',
  pipeBonus: 'LT_PIPE_BONUS',
  coinHeaven: 'LT_COIN_HEAVEN',
  cheepCheep: 'LT_CHEEP_CHEEP',
};

export type GameplayBgmTrack = AreaType | 'star' | 'win' | 'winCastle' | 'none';

/**
 * The original SoundManager's main-slot resume exception is gated by startAtLoopPoint.
 * The secondary player restarts a paused song when selected after the other slot.
 */
export function shouldRestartOriginalMusicSlot(
  slot: 'primary' | 'secondary',
  activeSlot: 'primary' | 'secondary' | null,
  previousSongKey: string | null,
  nextSongKey: string,
  startAtLoopPoint = false,
): boolean {
  if (previousSongKey !== nextSongKey) return true;
  if (activeSlot === slot) return false;
  if (slot === 'secondary') return true;
  return !startAtLoopPoint;
}

/** Resolve the music that should be active after pausing/resuming gameplay. */
export function resolveGameplayBgmTrack(
  areaType: AreaType,
  starTimer: number,
  goalMusic: { winMusicDelay?: number; winMusicRemaining?: number; winMusicTrack?: 'win' | 'winCastle' } | null | undefined,
): GameplayBgmTrack {
  if (goalMusic) {
    if (goalMusic.winMusicTrack) return goalMusic.winMusicTrack;
    return goalMusic.winMusicRemaining !== undefined && goalMusic.winMusicRemaining > 0
      ? 'win'
      : 'none';
  }
  return starTimer > 0 ? 'star' : areaType;
}

const RYU_JUMP_SLASH_BANK_CLASS = 'com.explodingRabbit.cross.games.GameNinjaGaiden_Nsf';
export const RYU_JUMP_SLASH_SOURCE_TRACK = 42;
export const RYU_JUMP_SLASH_DURATION_MS = 1100;
export const RYU_JUMP_SLASH_SOURCE_VOLUME = 110;
const RYU_FIRE_DRAGON_BALL_BANK_CLASS = 'com.explodingRabbit.cross.games.GameNinjaGaiden2_Nsf';
export const RYU_FIRE_DRAGON_BALL_SOURCE_TRACK = 69;
export const RYU_FIRE_DRAGON_BALL_DURATION_MS = 850;
export const RYU_FIRE_DRAGON_BALL_SOURCE_VOLUME = 110;
const SAMUS_SCREW_ATTACK_BANK_CLASS = 'com.explodingRabbit.cross.games.GameMetroid_Nsf';
export const SAMUS_SCREW_ATTACK_SOURCE_TRACK = 17;
export const SAMUS_SCREW_ATTACK_DURATION_MS = 1550;
export const SAMUS_SCREW_ATTACK_SOURCE_VOLUME = 160;

export function getNsfSfxGain(userVolume: number, sourceVolume: number): number {
  return Math.max(0, Math.min(2, userVolume * sourceVolume / 100));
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
  | 'ryuFireDragonBall'
  | 'samusScrewAttack'
  | 'shuriken'
  | 'fireWheel'
  | 'sophiaJump'
  | 'sophiaLand'
  | 'sophiaHover'
  | 'sophiaOpen'
  | 'sophiaCannon'
  | 'sophiaMissile'
  | 'sophiaGetPickup'
  | 'sophiaBulletExplode'
  | 'sophiaKillEnemy'
  | 'sophiaDie'
  | 'sophiaHitEnemy'
  | 'linkKillEnemy'
  | 'billEnemyExplode'
  | 'ryuKillEnemy'
  | 'bowserFire'
  | 'bowserFall'
  | 'bulletCannon'
  | 'enemyHit'
  | 'freeze';

const EXTRACTED_BUFFER_MAP: Partial<Record<SoundCue, string>> = {
  jump: 'MarioJumpSmallSnd',
  bigJump: 'MarioJumpBigSnd',
  linkJump: 'LinkJumpSnd',
  boomerang: 'LinkBoomerangSnd',
  cursor: 'GameCharacterSelectCursorSnd',
  points: 'GamePointsSnd',
  bridgeBreak: 'GameBridgeBreakSnd',
  brickBreak: 'GameBrickBreakSnd',
  coin: 'GameCoinSnd',
  powerupAppear: 'GameItemAppearSnd',
  powerup: 'GamePowerUpSnd',
  pipe: 'GamePipeSnd',
  flagpole: 'GameFlagPoleSnd',
  stomp: 'GameStompSnd',
  vine: 'GameVineSnd',
  fireball: 'MarioFireballSnd',
  billShot: 'BillNormalShotSnd',
  billMachine: 'BillMachineGunSnd',
  screwCrusher: 'MegaManScrewCrusherSnd',
  waterShield: 'MegaManWaterShieldSnd',
  samusShot: 'SamusLongBeamSnd',
  samusIce: 'SamusIceBeamSnd',
  samusStep: 'SamusStepSnd',
  sophiaBulletExplode: 'SophiaBulletExplodeSnd',
  sophiaJump: 'SophiaJumpSnd',
  sophiaLand: 'SophiaLandSnd',
  sophiaHover: 'SophiaHoverSnd',
  sophiaOpen: 'SophiaOpenSnd',
  sophiaCannon: 'SophiaShootSnd',
  sophiaMissile: 'SophiaMissileSnd',
  sophiaKillEnemy: 'SophiaKillEnemySnd',
  sophiaDie: 'SophiaDieSnd',
  sophiaHitEnemy: 'SophiaHitEnemySnd',
  sophiaGetPickup: 'SophiaGetPickupSnd',
  linkKillEnemy: 'LinkKillEnemySnd',
  billEnemyExplode: 'BillEnemyExplodeSnd',
  ryuKillEnemy: 'RyuKillEnemySnd',
};

// Offsets from the original SoundLevels.SFX_REF (77); the source divides the result by 100.
/** Crossfade an audio loop's tail into its head to remove a hard MP3 loop seam. */
export function crossfadeLoopSamples(samples: Float32Array, fadeSamples: number): Float32Array {
  const fade = Math.max(0, Math.min(Math.floor(fadeSamples), Math.floor(samples.length / 4)));
  if (fade === 0) return samples.slice();

  const loop = new Float32Array(samples.length - fade);
  const tailStart = samples.length - fade;
  loop.set(samples.subarray(fade, tailStart));
  for (let i = 0; i < fade; i += 1) {
    const progress = fade === 1 ? 1 : i / (fade - 1);
    const angle = progress * Math.PI / 2;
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

const EXTRACTED_SOUND_LEVEL_OFFSET: Partial<Record<SoundCue, number>> = {
  jump: -13,
  bigJump: 0,
  linkJump: -12,
  boomerang: -4,
  cursor: 10,
  points: -14,
  bridgeBreak: 0,
  brickBreak: -10,
  coin: -15,
  powerupAppear: 5,
  powerup: -8,
  pipe: -4,
  flagpole: -5,
  stomp: -4,
  vine: 0,
  fireball: 10,
  billShot: -16,
  billMachine: -16,
  screwCrusher: 20,
  waterShield: -10,
  samusShot: 0,
  samusIce: 0,
  samusStep: -5,
  bowserFire: 0,
  bowserFall: 7,
  bulletCannon: 10,
  sophiaHover: 10,
  sophiaJump: 20,
  sophiaLand: 20,
  sophiaOpen: 23,
  sophiaCannon: 15,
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

class SoundManager {
  private ctx: AudioContext | null = null;
  private decodedBuffers = new Map<string, AudioBuffer>();
  private loadingBuffers = false;
  private sfxVolume = 0.75;
  private bgmVolume = 0.45;
  private bgmEnabled = true;
  private bgmTimer: number | null = null;
  private bgmTrack: string | null = null;
  private bgmStep = 0;
  private hurryUp = false;
  private gmeEngine: GmeMusicEngine | null = null;
  private gmeEnginePromise: Promise<GmeMusicEngine> | null = null;
  // The original Flash runtime used a dedicated GME instance for emulated SFX.
  private emulatedSfxGmeEngine: GmeMusicEngine | null = null;
  private emulatedSfxGmeEnginePromise: Promise<GmeMusicEngine> | null = null;
  private ryuJumpSlashReadyPromise: Promise<boolean> | null = null;
  private ryuJumpSlashLoaded = false;
  private ryuJumpSlashTimer: number | null = null;
  private ryuJumpSlashRequest = 0;
  private ryuFireDragonBallReadyPromise: Promise<boolean> | null = null;
  private ryuFireDragonBallLoaded = false;
  private ryuFireDragonBallTimer: number | null = null;
  private ryuFireDragonBallRequest = 0;
  private samusScrewAttackReadyPromise: Promise<boolean> | null = null;
  private samusScrewAttackLoaded = false;
  private samusScrewAttackTimer: number | null = null;
  private samusScrewAttackRequest = 0;
  private gmePrimaryResourceKey: string | null = null;
  private gmeSecondaryResourceKey: string | null = null;
  private gmePrimarySongKey: string | null = null;
  private gmeSecondarySongKey: string | null = null;
  private gmeActiveSlot: 'primary' | 'secondary' | null = null;
  private timeWarningIntroState: GameState | null = null;
  private timeWarningIntroSlot: 'primary' | 'secondary' | null = null;
  private bgmRequestVersion = 0;
  private bgmPaused = false;
  private activeLoops = new Map<string, { osc?: OscillatorNode; gain?: GainNode; source?: AudioBufferSourceNode }>();

  public unlock(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx({ sampleRate: ORIGINAL_GME_SAMPLE_RATE });
      } catch {
        // Keep audio available on devices that cannot create a 44.1 kHz context.
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.loadingBuffers) {
      void this.preloadExtractedSfx();
    }
    void this.preloadRyuJumpSlash(this.ctx);
    void this.preloadRyuFireDragonBall(this.ctx);
    void this.preloadSamusScrewAttack(this.ctx);
    return this.ctx;
  }

  public setVolumes(sfx: number, bgm: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, sfx));
    this.bgmVolume = Math.max(0, Math.min(1, bgm));
    this.gmeEngine?.setMasterGain(this.bgmVolume);
    if (this.ryuJumpSlashLoaded) {
      this.emulatedSfxGmeEngine?.setSlotGain('primary', getNsfSfxGain(this.sfxVolume, RYU_JUMP_SLASH_SOURCE_VOLUME));
    }
    if (this.ryuFireDragonBallLoaded) {
      this.emulatedSfxGmeEngine?.setSlotGain('secondary', getNsfSfxGain(this.sfxVolume, RYU_FIRE_DRAGON_BALL_SOURCE_VOLUME));
    }
    if (this.samusScrewAttackLoaded) {
      this.emulatedSfxGmeEngine?.setSlotGain('tertiary', getNsfSfxGain(this.sfxVolume, SAMUS_SCREW_ATTACK_SOURCE_VOLUME));
    }
  }

  private async getEmulatedSfxGmeEngine(ctx: AudioContext): Promise<GmeMusicEngine> {
    if (this.emulatedSfxGmeEngine) return this.emulatedSfxGmeEngine;
    if (!this.emulatedSfxGmeEnginePromise) {
      this.emulatedSfxGmeEnginePromise = GmeMusicEngine.create(ctx, {
        moduleUrl: '/audio/smbc-gme.js',
        wasmUrl: '/audio/smbc-gme.wasm',
      }).then((engine) => {
        this.emulatedSfxGmeEngine = engine;
        return engine;
      }).finally(() => {
        this.emulatedSfxGmeEnginePromise = null;
      });
    }
    return this.emulatedSfxGmeEnginePromise;
  }

  private async preloadRyuJumpSlash(ctx: AudioContext): Promise<boolean> {
    if (this.ryuJumpSlashReadyPromise) return this.ryuJumpSlashReadyPromise;

    this.ryuJumpSlashReadyPromise = (async () => {
      const catalog = await assets.ensureMusicCatalogLoaded();
      const resource = catalog?.resources.find((entry) => (
        entry.className === RYU_JUMP_SLASH_BANK_CLASS && entry.format === 'nsf'
      ));
      if (!resource) return false;

      const engine = await this.getEmulatedSfxGmeEngine(ctx);
      const tracks = await engine.load('primary', resource.url);
      if (tracks <= toGmeTrackIndex(RYU_JUMP_SLASH_SOURCE_TRACK)) return false;
      this.ryuJumpSlashLoaded = true;
      engine.setSlotGain(
        'primary',
        getNsfSfxGain(this.sfxVolume, RYU_JUMP_SLASH_SOURCE_VOLUME),
      );
      return true;
    })().catch(() => false);

    return this.ryuJumpSlashReadyPromise;
  }

  private async preloadRyuFireDragonBall(ctx: AudioContext): Promise<boolean> {
    if (this.ryuFireDragonBallReadyPromise) return this.ryuFireDragonBallReadyPromise;

    this.ryuFireDragonBallReadyPromise = (async () => {
      const catalog = await assets.ensureMusicCatalogLoaded();
      const resource = catalog?.resources.find((entry) => (
        entry.className === RYU_FIRE_DRAGON_BALL_BANK_CLASS && entry.format === 'nsf'
      ));
      if (!resource) return false;

      const engine = await this.getEmulatedSfxGmeEngine(ctx);
      const tracks = await engine.load('secondary', resource.url);
      if (tracks <= toGmeTrackIndex(RYU_FIRE_DRAGON_BALL_SOURCE_TRACK)) return false;
      this.ryuFireDragonBallLoaded = true;
      engine.setSlotGain(
        'secondary',
        getNsfSfxGain(this.sfxVolume, RYU_FIRE_DRAGON_BALL_SOURCE_VOLUME),
      );
      return true;
    })().catch(() => false);

    return this.ryuFireDragonBallReadyPromise;
  }

  private async preloadSamusScrewAttack(ctx: AudioContext): Promise<boolean> {
    if (this.samusScrewAttackReadyPromise) return this.samusScrewAttackReadyPromise;

    this.samusScrewAttackReadyPromise = (async () => {
      const catalog = await assets.ensureMusicCatalogLoaded();
      const resource = catalog?.resources.find((entry) => (
        entry.className === SAMUS_SCREW_ATTACK_BANK_CLASS && entry.format === 'nsf'
      ));
      if (!resource) return false;

      const engine = await this.getEmulatedSfxGmeEngine(ctx);
      const tracks = await engine.load('tertiary', resource.url);
      if (tracks <= toGmeTrackIndex(SAMUS_SCREW_ATTACK_SOURCE_TRACK)) return false;
      this.samusScrewAttackLoaded = true;
      engine.setSlotGain(
        'tertiary',
        getNsfSfxGain(this.sfxVolume, SAMUS_SCREW_ATTACK_SOURCE_VOLUME),
      );
      return true;
    })().catch(() => false);

    return this.samusScrewAttackReadyPromise;
  }

  private async playOriginalRyuJumpSlash(ctx: AudioContext): Promise<void> {
    const request = ++this.ryuJumpSlashRequest;
    const ready = await this.preloadRyuJumpSlash(ctx);
    if (request !== this.ryuJumpSlashRequest || this.sfxVolume <= 0.01) return;

    const engine = this.emulatedSfxGmeEngine;
    if (!ready || !engine || !this.ryuJumpSlashLoaded) {
      this.playRyuSlashFallback(ctx);
      return;
    }

    try {
      if (this.ryuJumpSlashTimer !== null) {
        window.clearTimeout(this.ryuJumpSlashTimer);
        this.ryuJumpSlashTimer = null;
      }
      engine.pause('primary');
      engine.start('primary', RYU_JUMP_SLASH_SOURCE_TRACK);
      engine.setSlotGain('primary', getNsfSfxGain(this.sfxVolume, RYU_JUMP_SLASH_SOURCE_VOLUME));
      engine.resume('primary');
      this.ryuJumpSlashTimer = window.setTimeout(() => {
        engine.pause('primary');
        this.ryuJumpSlashTimer = null;
      }, RYU_JUMP_SLASH_DURATION_MS);
    } catch {
      this.playRyuSlashFallback(ctx);
    }
  }

  private async playOriginalRyuFireDragonBall(ctx: AudioContext): Promise<void> {
    const request = ++this.ryuFireDragonBallRequest;
    const ready = await this.preloadRyuFireDragonBall(ctx);
    if (request !== this.ryuFireDragonBallRequest || this.sfxVolume <= 0.01) return;

    const engine = this.emulatedSfxGmeEngine;
    if (!ready || !engine || !this.ryuFireDragonBallLoaded) {
      this.playRyuFireDragonBallFallback(ctx);
      return;
    }

    try {
      if (this.ryuFireDragonBallTimer !== null) {
        window.clearTimeout(this.ryuFireDragonBallTimer);
        this.ryuFireDragonBallTimer = null;
      }
      engine.pause('secondary');
      engine.start('secondary', RYU_FIRE_DRAGON_BALL_SOURCE_TRACK);
      engine.setSlotGain('secondary', getNsfSfxGain(this.sfxVolume, RYU_FIRE_DRAGON_BALL_SOURCE_VOLUME));
      engine.resume('secondary');
      this.ryuFireDragonBallTimer = window.setTimeout(() => {
        engine.pause('secondary');
        this.ryuFireDragonBallTimer = null;
      }, RYU_FIRE_DRAGON_BALL_DURATION_MS);
    } catch {
      this.playRyuFireDragonBallFallback(ctx);
    }
  }

  private async playOriginalSamusScrewAttack(ctx: AudioContext): Promise<void> {
    const request = ++this.samusScrewAttackRequest;
    const ready = await this.preloadSamusScrewAttack(ctx);
    if (request !== this.samusScrewAttackRequest || this.sfxVolume <= 0.01) return;

    const engine = this.emulatedSfxGmeEngine;
    if (!ready || !engine || !this.samusScrewAttackLoaded) {
      this.playSamusScrewAttackFallback(ctx);
      return;
    }

    try {
      if (this.samusScrewAttackTimer !== null) {
        window.clearTimeout(this.samusScrewAttackTimer);
        this.samusScrewAttackTimer = null;
      }
      engine.pause('tertiary');
      engine.start('tertiary', SAMUS_SCREW_ATTACK_SOURCE_TRACK);
      engine.setSlotGain('tertiary', getNsfSfxGain(this.sfxVolume, SAMUS_SCREW_ATTACK_SOURCE_VOLUME));
      engine.resume('tertiary');
      this.samusScrewAttackTimer = window.setTimeout(() => {
        engine.pause('tertiary');
        this.samusScrewAttackTimer = null;
      }, SAMUS_SCREW_ATTACK_DURATION_MS);
    } catch {
      this.playSamusScrewAttackFallback(ctx);
    }
  }

  private playSamusScrewAttackFallback(ctx: AudioContext): void {
    const now = ctx.currentTime;
    const vol = this.sfxVolume * 0.24;
    this.sweep(ctx, now, 980, 240, 0.2, 'sawtooth', vol);
    this.noiseBurst(ctx, now, 0.12, vol * 0.5);
  }

  private playRyuFireDragonBallFallback(ctx: AudioContext): void {
    const now = ctx.currentTime;
    const vol = this.sfxVolume * 0.25;
    this.sweep(ctx, now, 560, 180, 0.16, 'sawtooth', vol * 0.85);
    this.noiseBurst(ctx, now, 0.1, vol * 0.5);
  }

  private playRyuSlashFallback(ctx: AudioContext): void {
    const now = ctx.currentTime;
    const vol = this.sfxVolume * 0.25;
    this.noiseBurst(ctx, now, 0.07, vol * 0.7);
    this.sweep(ctx, now, 720, 260, 0.08, 'sawtooth', vol * 0.65);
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
            const buffer = name === 'SophiaHoverSnd' ? createSeamlessLoopBuffer(ctx, decoded) : decoded;
            this.decodedBuffers.set(name, buffer);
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
    if (this.sfxVolume <= 0.01) return;
    const ctx = this.unlock();
    if (!ctx) return;

    if (cue === 'ryuSlash') {
      void this.playOriginalRyuJumpSlash(ctx);
      return;
    }
    if (cue === 'ryuFireDragonBall') {
      void this.playOriginalRyuFireDragonBall(ctx);
      return;
    }
    if (cue === 'samusScrewAttack') {
      void this.playOriginalSamusScrewAttack(ctx);
      return;
    }

    const extractedKey = EXTRACTED_BUFFER_MAP[cue];
    if (extractedKey) {
      const buf = this.decodedBuffers.get(extractedKey);
      if (buf) {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const g = ctx.createGain();
        g.gain.value = this.sfxVolume * getOriginalSfxGain(cue);
        src.connect(g);
        g.connect(ctx.destination);
        src.start();
        return;
      }
    }

    const now = ctx.currentTime;
    const vol = this.sfxVolume * 0.25;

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
    if (!enabled || this.sfxVolume <= 0.01) {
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
    gain.gain.value = this.sfxVolume * getOriginalSfxGain(cue);
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start();
    this.activeLoops.set(id, { source, gain });
  }

  public startChargeLoop(): void {
    if (this.activeLoops.has('charge') || this.sfxVolume <= 0.01) return;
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

  public setBgm(track: GameplayBgmTrack, hurry = false, state?: GameState, startAtLoopPoint = false): void {
    const normalized = track === 'none' ? null : track;
    if (!normalized || !this.bgmEnabled) {
      this.stopBgm();
      return;
    }
    if (!state) {
      this.stopOriginalMusic();
      this.startFallbackBgm(normalized, hurry, state);
      return;
    }

    this.bgmPaused = false;
    this.clearFallbackBgmTimer();
    this.bgmTrack = normalized;
    this.hurryUp = hurry;
    this.timeWarningIntroState = state.timeWarningIntro ? state : null;
    this.timeWarningIntroSlot = null;
    const requestVersion = ++this.bgmRequestVersion;
    void this.playOriginalBgm(normalized, hurry, state, requestVersion, startAtLoopPoint).catch(() => {
      if (requestVersion !== this.bgmRequestVersion) return;
      this.stopOriginalMusic();
      this.startFallbackBgm(normalized, hurry, state);
    });
  }

  private async playOriginalBgm(
    track: Exclude<GameplayBgmTrack, 'none'>,
    hurry: boolean,
    state: GameState,
    requestVersion: number,
    startAtLoopPoint: boolean,
  ): Promise<void> {
    const ctx = this.unlock();
    if (!ctx) throw new Error('Web Audio is unavailable');
    const catalog = await assets.ensureMusicCatalogLoaded();
    if (!catalog || requestVersion !== this.bgmRequestVersion) throw new Error('Original music catalog unavailable');

    const selection = resolveMusicGameSelection(catalog, {
      characterId: state.player.type,
      characterSkin: state.player.skinNum,
      mapSkin: state.settingsSnapshot?.mapSkin ?? 0,
      musicSet: state.settingsSnapshot?.musicSet ?? 0,
      musicType: state.settingsSnapshot?.musicType ?? 3,
    });
    if (!selection) throw new Error('No exact original music game mapping for this character/map skin');

    const isWinMusic = track === 'win' || track === 'winCastle';
    const musicType = track === 'win'
      ? 'WIN'
      : track === 'winCastle'
        ? 'WIN_CASTLE'
        : AREA_MUSIC_TYPE[state.areaType] ?? 'LT_NORMAL';
    const warningSlot = state.areaId === state.mainAreaId ? 'primary' : 'secondary';
    const resolved = state.timeWarningIntro
      ? resolveTimeWarningIntroMusic(catalog, selection, warningSlot)
      : resolveOriginalMusic(catalog, {
      ...selection,
      musicType,
      theme: isWinMusic ? undefined : state.themeNum,
      themeSet: isWinMusic ? undefined : state.themeSet,

      hurry: isWinMusic ? false : hurry,
      isLevelMusic: !isWinMusic,
      star: track === 'star',
      slot: track === 'star' ? 'secondary' : (isWinMusic || state.areaId === state.mainAreaId ? 'primary' : 'secondary'),
    });
    if (!resolved?.resource?.url || !resolved.song.resourceAvailable) {
      throw new Error('Original playlist has no extracted music resource');
    }
    if (requestVersion !== this.bgmRequestVersion) return;

    // Fetch the music bank while the worker initializes libgme/WASM.
    const bankPreload = GmeMusicEngine.preload(resolved.resource.url);

    // Warm the two most common transitions. Identical banks share one fetch.
    const warmRequests = isWinMusic || state.timeWarningIntro ? [] : [
      resolveOriginalMusic(catalog, { ...selection, musicType, theme: state.themeNum, themeSet: state.themeSet, hurry: true, isLevelMusic: true }),
      resolveOriginalMusic(catalog, { ...selection, musicType, theme: state.themeNum, themeSet: state.themeSet, star: true }),
    ];
    for (const warm of warmRequests) {
      if (warm?.resource?.url && warm.song.resourceAvailable && warm.resource.url !== resolved.resource.url) {
        void GmeMusicEngine.preload(warm.resource.url).catch(() => undefined);
      }
    }

    if (!this.gmeEngine) {
      if (!this.gmeEnginePromise) {
        this.gmeEnginePromise = GmeMusicEngine.create(ctx, {
          moduleUrl: '/audio/smbc-gme.js',
          wasmUrl: '/audio/smbc-gme.wasm',
          onTrackEnd: (slot) => {
            const warningState = this.timeWarningIntroState;
            if (!warningState || !warningState.timeWarningIntro || warningState.mode !== 'playing' || this.timeWarningIntroSlot !== slot) return;
            warningState.timeWarningIntro = false;
            this.timeWarningIntroState = null;
            this.timeWarningIntroSlot = null;
            this.setBgm(warningState.player.starTimer > 0 ? 'star' : warningState.areaType, true, warningState);
          },
          onError: () => {
            this.gmePrimaryResourceKey = null;
            this.gmeSecondaryResourceKey = null;
            this.gmePrimarySongKey = null;
            this.gmeSecondarySongKey = null;
            this.gmeActiveSlot = null;
          },
        }).finally(() => {
          this.gmeEnginePromise = null;
        });
      }
      this.gmeEngine = await this.gmeEnginePromise;
    }
    await bankPreload;
    if (requestVersion !== this.bgmRequestVersion) return;

    const slot = resolved.slot;
    if (state.timeWarningIntro) this.timeWarningIntroSlot = slot;
    const songKey = [resolved.gameClass, resolved.resource.sha256, resolved.song.name, resolved.song.track].join(':');
    const resourceKey = [resolved.resource.sha256, resolved.resource.url].join(':');
    const previousSongKey = slot === 'primary' ? this.gmePrimarySongKey : this.gmeSecondarySongKey;
    const previousResourceKey = slot === 'primary' ? this.gmePrimaryResourceKey : this.gmeSecondaryResourceKey;
    const opposite = slot === 'primary' ? 'secondary' : 'primary';
    const shouldRestart = shouldRestartOriginalMusicSlot(slot, this.gmeActiveSlot, previousSongKey, songKey, startAtLoopPoint);
    const resumeMainAtLoopPoint = !shouldRestart && slot === 'primary' && this.gmeActiveSlot === 'secondary' && startAtLoopPoint && previousSongKey === songKey;

    if (shouldRestart) {
      if (requestVersion !== this.bgmRequestVersion) return;

      // Match AS3 playMusic(): pause the opposite slot before loading or starting this one.
      this.gmeEngine.pause(opposite);
      if (previousResourceKey !== resourceKey) {
        await this.gmeEngine.load(slot, resolved.resource.url);
        if (slot === 'primary') {
          this.gmePrimaryResourceKey = resourceKey;
          this.gmePrimarySongKey = null;
        } else {
          this.gmeSecondaryResourceKey = resourceKey;
          this.gmeSecondarySongKey = null;
        }
      }
      if (requestVersion !== this.bgmRequestVersion) return;

      this.gmeEngine.start(slot, resolved.song.track);
      if (resolved.song.start > 0) this.gmeEngine.seek(slot, resolved.song.start);
      if (resolved.song.fadeStart > 0) this.gmeEngine.setFadeStart(slot, resolved.song.fadeStart);
      this.gmeEngine.setSlotGain(slot, Math.max(0, Math.min(1, resolved.song.volume / 100)));
      if (slot === 'primary') this.gmePrimarySongKey = songKey;
      else this.gmeSecondarySongKey = songKey;
    }

    if (!shouldRestart && !resumeMainAtLoopPoint) this.gmeEngine.pause(opposite);
    if (resumeMainAtLoopPoint) {
      // AS3 resumes the main player first, then pauses the secondary player.
      if (this.bgmPaused || requestVersion !== this.bgmRequestVersion) this.gmeEngine.pause(slot);
      else this.gmeEngine.resume(slot);
      this.gmeEngine.pause(opposite);
    } else if (this.bgmPaused || requestVersion !== this.bgmRequestVersion) this.gmeEngine.pause(slot);
    else this.gmeEngine.resume(slot);
    this.gmeEngine.setMasterGain(this.bgmVolume);
    this.gmeActiveSlot = slot;
  }

  public pauseBgm(): void {
    this.bgmPaused = true;
    this.bgmRequestVersion += 1;
    this.clearFallbackBgmTimer();
    this.gmeEngine?.pause('primary');
    this.gmeEngine?.pause('secondary');
  }

  public resumeBgm(): void {
    this.bgmPaused = false;
    if (this.gmeActiveSlot) this.gmeEngine?.resume(this.gmeActiveSlot);
  }

  private stopOriginalMusic(): void {
    this.timeWarningIntroState = null;
    this.timeWarningIntroSlot = null;
    this.gmeEngine?.stop('primary');
    this.gmeEngine?.stop('secondary');
    this.gmePrimaryResourceKey = null;
    this.gmeSecondaryResourceKey = null;
    this.gmePrimarySongKey = null;
    this.gmeSecondarySongKey = null;
    this.gmeActiveSlot = null;
  }

  private clearFallbackBgmTimer(): void {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private startFallbackBgm(track: Exclude<GameplayBgmTrack, 'none'>, hurry: boolean, state?: GameState): void {
    if (state?.timeWarningIntro) state.timeWarningIntro = false;
    else if (this.timeWarningIntroState) this.timeWarningIntroState.timeWarningIntro = false;
    this.timeWarningIntroState = null;
    this.timeWarningIntroSlot = null;
    const normalized = track;
    this.clearFallbackBgmTimer();
    this.bgmTrack = normalized;
    this.hurryUp = hurry;
    this.bgmStep = 0;
    if (!this.bgmEnabled) return;

    const melodies: Record<string, number[]> = {
      normal: [659, 659, 0, 659, 0, 523, 659, 0, 784, 0, 0, 0, 392, 0, 0, 0],
      platform: [659, 659, 0, 659, 0, 523, 659, 0, 784, 0, 0, 0, 392, 0, 0, 0],
      cheepCheep: [523, 659, 784, 659, 587, 740, 880, 740, 523, 659, 784, 1046, 880, 784, 659, 587],
      coinHeaven: [784, 988, 1175, 1318, 1175, 988, 784, 659, 784, 988, 1175, 1568, 1318, 1175, 988, 784],
      underGround: [523, 1046, 440, 880, 466, 932, 0, 0, 523, 1046, 440, 880, 466, 932, 0, 0],
      pipeBonus: [523, 1046, 440, 880, 466, 932, 0, 0, 349, 698, 294, 587, 311, 622, 0, 0],
      water: [392, 440, 494, 523, 587, 659, 587, 523, 494, 523, 587, 494, 440, 392, 330, 392],
      castle: [330, 349, 392, 349, 330, 311, 330, 392, 294, 330, 349, 330, 294, 277, 294, 349],
      star: [587, 587, 587, 0, 523, 587, 0, 659, 587, 523, 587, 0, 494, 523, 0, 587],
      win: [523, 659, 784, 1046, 988, 784, 659, 523],
      winCastle: [392, 494, 587, 784, 698, 587, 494, 392],
    };

    const notes = melodies[normalized] || melodies.normal;
    const baseMs = normalized === 'star' ? 110 : normalized === 'water' ? 210 : 155;
    const stepMs = hurry ? Math.round(baseMs * 0.72) : baseMs;

    this.bgmTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.bgmVolume <= 0.01) return;
      const freq = notes[this.bgmStep % notes.length];
      this.bgmStep++;
      if (freq > 0) {
        const vol = this.bgmVolume * 0.08;
        const type: OscillatorType = normalized === 'water' ? 'triangle' : normalized === 'castle' ? 'sawtooth' : 'square';
        this.tone(this.ctx, this.ctx.currentTime, freq, stepMs / 1000 * 0.82, type, vol);
      }
    }, stepMs);
  }

  public stopBgm(): void {
    this.bgmPaused = false;
    this.bgmRequestVersion += 1;
    this.clearFallbackBgmTimer();
    this.stopOriginalMusic();
    this.bgmTrack = null;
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
