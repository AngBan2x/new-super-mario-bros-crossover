import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  crossfadeLoopSamples,
  getOriginalSfxGain,
  resolveBgmSongSpec,
  resolveEffectiveConsoleIndex,
} from '../utils/audio';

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

describe('AS3 BGM playlist & hurry-up resolution parity', () => {
  it('resolves INTRO_LEVEL identically to CHOOSE_CHARACTER for the active character', () => {
    const marioIntro = resolveBgmSongSpec(
      'INTRO_LEVEL',
      false,
      { mapSkin: 0, charId: 'mario', charSkin: 0 },
      'character',
      'character'
    );
    const marioChoose = resolveBgmSongSpec(
      'CHOOSE_CHARACTER',
      false,
      { mapSkin: 0, charId: 'mario', charSkin: 0 },
      'character',
      'character'
    );
    const linkIntro = resolveBgmSongSpec(
      'INTRO_LEVEL',
      false,
      { mapSkin: 0, charId: 'link', charSkin: 0 },
      'character',
      'character'
    );

    expect(marioIntro).toBeTruthy();
    expect(marioIntro?.loop).toBe(false);
    expect(marioIntro?.resolvedMusicType).toBe('CHOOSE_CHARACTER');
    expect(marioIntro?.song.manifestKey).toBe(marioChoose?.song.manifestKey);
    expect(marioIntro?.song.track).toBe(marioChoose?.song.track);
    expect(linkIntro?.song.manifestKey).toBe('GameZelda_Nsf');
  });

  it('keeps TITLE_SCREEN and CHAR_SEL on the real mapSkin even when musicSet is character', () => {
    const titleSmb3 = resolveBgmSongSpec(
      'TITLE_SCREEN',
      false,
      { mapSkin: 3, charId: 'link', charSkin: 0 },
      'character',
      'character'
    );
    const charSelSmbSnes = resolveBgmSongSpec(
      'CHAR_SEL',
      false,
      { mapSkin: 1, charId: 'samus', charSkin: 0 },
      'character',
      'character'
    );
    const smb3Console = resolveEffectiveConsoleIndex(
      'CHAR_SEL',
      { mapSkin: 3, charId: 'samus', charSkin: 0 },
      'character'
    );

    expect(smb3Console).toBe(0);
    expect(titleSmb3?.song.manifestKey).toBe('GameSuperMarioBros3_Nsfe');
    expect(charSelSmbSnes?.song.manifestKey).toBe('GameSuperMarioBrosSnes_GameSelect');
  });

  it('resolves per-song .hurry versions across character and non-NES playlists and populates inherited map skins', () => {
    const marioWaterNormal = resolveBgmSongSpec(
      'water',
      false,
      { mapSkin: 0, charId: 'mario', charSkin: 0 },
      'map',
      'map'
    );
    const marioWaterHurry = resolveBgmSongSpec(
      'water',
      true,
      { mapSkin: 0, charId: 'mario', charSkin: 0 },
      'map',
      'map'
    );
    const megaManUndergroundHurry = resolveBgmSongSpec(
      'underGround',
      true,
      { mapSkin: 0, charId: 'megaman', charSkin: 0 },
      'character',
      'character'
    );
    const specialNormal = resolveBgmSongSpec(
      'normal',
      false,
      { mapSkin: 14, charId: 'mario', charSkin: 0 },
      'map',
      'map'
    );

    expect(marioWaterNormal?.song.manifestKey).toBe('GameSuperMarioBros_NSF');
    expect(marioWaterHurry?.song.manifestKey).toBe('GameSuperMarioBros_NSF');
    expect(marioWaterHurry?.song.track).not.toBe(marioWaterNormal?.song.track);
    expect(marioWaterHurry?.tempoBoost).toBe(1);
    expect(megaManUndergroundHurry?.tempoBoost).toBe(1);
    expect(specialNormal?.song.manifestKey).toBe('GameSuperMarioBrosDeluxe_Gbs');
  });

  it('resolves themePlayList overrides when the console game matches mapSkin and returns BOSS/FINAL_BOSS tracks', () => {
    const smb2BaseNormal = resolveBgmSongSpec(
      'normal',
      false,
      { mapSkin: 12, themeNum: 1, setNum: 1, charId: 'mario', charSkin: 0 },
      'map',
      'map'
    );
    const smb2Theme = resolveBgmSongSpec(
      'normal',
      false,
      { mapSkin: 12, themeNum: 1, setNum: 3, charId: 'mario', charSkin: 0 },
      'map',
      'map'
    );
    const smb3Boss = resolveBgmSongSpec(
      'BOSS',
      false,
      { mapSkin: 3, charId: 'mario', charSkin: 0 },
      'map',
      'map'
    );
    const finalBoss = resolveBgmSongSpec(
      'FINAL_BOSS',
      false,
      { mapSkin: 0, charId: 'simon', charSkin: 0 },
      'character',
      'character'
    );

    expect(smb2Theme?.song.manifestKey).toBe('GameSuperMarioBros2_Nsfe');
    expect(smb2Theme?.song.track).not.toBe(smb2BaseNormal?.song.track);
    expect(smb3Boss?.loop).toBe(true);
    expect(smb3Boss?.song.manifestKey).toBe('GameSuperMarioBros3_Nsfe');
    expect(finalBoss?.loop).toBe(true);
    expect(finalBoss?.song.manifestKey).toBe('GameCastlevania_Nsf');
  });
});

