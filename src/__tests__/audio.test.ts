import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { crossfadeLoopSamples, getOriginalSfxGain } from '../utils/audio';

const sfxManifest = JSON.parse(readFileSync('public/assets/extracted/sfx-manifest.json', 'utf8')) as Record<
  string,
  { url: string; format: string; sampleRate: number; samples: number; source?: string; track?: number }
>;

const sophiaSoundNames = [
  'SophiaHoverSnd',
  'SophiaLandSnd',
  'SophiaJumpSnd',
  'SophiaGetPickupSnd',
  'SophiaKillEnemySnd',
  'SophiaOpenSnd',
  'SophiaBulletExplodeSnd',
  'SophiaMissileSnd',
  'SophiaSelectWeaponSnd',
  'SophiaShootNormalSnd',
  'SophiaShootHyperSnd',
  'SophiaShootCrusherSnd',
  'SophiaTakeDamageSnd',
  'SophiaDieSnd',
  'SophiaHitEnemySnd',
] as const;

const coreExtractedSfx = [
  'GameCoinSnd',
  'GamePowerUpSnd',
  'GameNewLifeSnd',
  'GamePauseSnd',
  'GameKickShellSnd',
  'GameHitCeilingSnd',
  'MarioJumpSmallSnd',
  'LinkStabSnd',
  'MegaManShootSnd',
  'SamusShootMissileSnd',
  'SimonWhipSnd',
  'BillSpreadSnd',
  'RyuAttackSnd',
] as const;

describe('original SFX volume calibration', () => {
  it('applies the original 77-point reference and per-cue offsets as linear gain', () => {
    expect(getOriginalSfxGain('sophiaGetPickup')).toBeCloseTo(0.87);
    expect(getOriginalSfxGain('sophiaJump')).toBeCloseTo(0.97);
    expect(getOriginalSfxGain('sophiaHitEnemy')).toBe(1);
    expect(getOriginalSfxGain('coin')).toBeCloseTo(0.62);
  });
});

describe('original v3.1.21 sound effects', () => {
  it('includes all 15 v3.1.21 Sophia samples as lossless 44.1 kHz NSF-rendered WAVs', () => {
    for (const name of sophiaSoundNames) {
      const entry = sfxManifest[name];
      if (!entry) throw new Error(`Missing ${name} manifest entry`);
      expect(entry.format).toBe('wav');
      expect(entry.sampleRate).toBe(44100);
      expect(entry.source).toBe('nsf-libgme');
      expect(entry.samples).toBeGreaterThan(0);
      expect(existsSync(`public${entry.url}`), `${name} asset file`).toBe(true);
    }
  });

  it('includes extracted v3.1.21 SFX across Mario and all crossover characters', () => {
    expect(Object.keys(sfxManifest).length).toBeGreaterThanOrEqual(138);
    for (const name of coreExtractedSfx) {
      const entry = sfxManifest[name];
      if (!entry) throw new Error(`Missing ${name} manifest entry`);
      expect(entry.samples).toBeGreaterThan(0);
      expect(existsSync(`public${entry.url}`), `${name} asset file`).toBe(true);
    }
  });

  it('preserves authentic v3.1.21 Blaster Master NSF metadata for Sophia pickup SFX', () => {
    expect(sfxManifest.SophiaGetPickupSnd).toMatchObject({
      url: '/assets/extracted/sfx/SophiaGetPickupSnd.wav',
      format: 'wav',
      sampleRate: 44100,
      source: 'nsf-libgme',
      track: 45,
    });
    expect(sfxManifest.SophiaGetPickupSnd.samples).toBeGreaterThan(10000);
  });
});

describe('audio loop preparation', () => {
  it('uses an equal-power overlap and preserves adjacent samples at the loop boundary', () => {
    const source = Float32Array.from({ length: 16 }, (_, i) => i);
    const loop = crossfadeLoopSamples(source, 4);

    expect(loop.length).toBe(source.length - 4);
    expect(loop[0]).toBe(source[4]);
    expect(loop.at(-1)).toBe(source[3]);
    expect(loop[8]).toBe(source[12]);
    const progress = 1 / 3;
    const tailWeight = Math.cos(progress * Math.PI / 2);
    const headWeight = Math.sin(progress * Math.PI / 2);
    expect(loop[9]).toBeCloseTo(source[13] * tailWeight + source[1] * headWeight, 5);
    expect(tailWeight ** 2 + headWeight ** 2).toBeCloseTo(1, 10);
  });

  it('leaves very short or un-crossfaded buffers safe and independent', () => {
    const source = Float32Array.from([0.25, -0.25]);
    const loop = crossfadeLoopSamples(source, 0);
    expect(Array.from(loop)).toEqual(Array.from(source));
    expect(loop).not.toBe(source);
  });
});
