import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { crossfadeLoopSamples, getNsfSfxGain, getOriginalSfxGain, RYU_FIRE_DRAGON_BALL_SOURCE_TRACK, RYU_JUMP_SLASH_SOURCE_TRACK, SAMUS_SCREW_ATTACK_SOURCE_TRACK, resolveGameplayBgmTrack, resolveTimeWarningIntroMusic, shouldRestartOriginalMusicSlot } from '../utils/audio';
import type { OriginalMusicCatalog } from '../utils/music/musicCatalog';

const sfxManifest = JSON.parse(readFileSync('public/assets/extracted/sfx-manifest.json', 'utf8')) as Record<string, { url: string; format: string; sampleRate: number; samples: number }>;

const sophiaSoundNames = [
  'SophiaHoverSnd',
  'SophiaLandSnd',
  'SophiaJumpSnd',
  'SophiaGetPickupSnd',
  'SophiaKillEnemySnd',
  'SophiaOpenSnd',
  'SophiaBulletExplodeSnd',
  'SophiaMissileSnd',
  'SophiaShootSnd',
  'SophiaDieSnd',
  'SophiaHitEnemySnd',
] as const;

describe('original GME slot transition semantics', () => {
  it('restarts an unchanged primary track after star music when loop-point resume was not requested', () => {
    expect(shouldRestartOriginalMusicSlot('primary', 'secondary', 'area-song', 'area-song')).toBe(true);
  });

  it('resumes an unchanged primary track when returning to a previously visited area', () => {
    expect(shouldRestartOriginalMusicSlot('primary', 'secondary', 'area-song', 'area-song', true)).toBe(false);
  });

  it('does not restart an unchanged primary track when it remained the active slot during pause', () => {
    expect(shouldRestartOriginalMusicSlot('primary', 'primary', 'area-song', 'area-song')).toBe(false);
  });

  it('restarts an unchanged secondary track when it becomes active after the primary player', () => {
    expect(shouldRestartOriginalMusicSlot('secondary', 'primary', 'star-song', 'star-song')).toBe(true);
  });

  it('does not restart a secondary track while that same slot remains active', () => {
    expect(shouldRestartOriginalMusicSlot('secondary', 'secondary', 'area-song', 'area-song')).toBe(false);
  });

  it('starts a different song in either slot even when the slot was already active', () => {
    expect(shouldRestartOriginalMusicSlot('primary', 'primary', 'normal-song', 'win-song')).toBe(true);
    expect(shouldRestartOriginalMusicSlot('secondary', 'secondary', 'star-song', 'pipe-song')).toBe(true);
  });
});

describe('gameplay music state restoration', () => {
  it('restores the character area or star track outside a goal sequence', () => {
    expect(resolveGameplayBgmTrack('normal', 0, undefined)).toBe('normal');
    expect(resolveGameplayBgmTrack('water', 3.5, undefined)).toBe('star');
  });

  it('keeps music silent during the flag sequence before the win track starts', () => {
    expect(resolveGameplayBgmTrack('normal', 0, { winMusicDelay: 0.2 })).toBe('none');
    expect(resolveGameplayBgmTrack('normal', 0, { winMusicDelay: 0 })).toBe('none');
  });

  it('restores the win track instead of restarting area music when resuming its sequence', () => {
    expect(resolveGameplayBgmTrack('normal', 0, { winMusicRemaining: 4.25 })).toBe('win');
    expect(resolveGameplayBgmTrack('normal', 8, { winMusicRemaining: 4.25 })).toBe('win');
  });

  it('restores WIN_CASTLE while the Bowser axe victory sequence is active', () => {
    expect(resolveGameplayBgmTrack('castle', 0, { winMusicTrack: 'winCastle' })).toBe('winCastle');
  });
});

describe('original SFX volume calibration', () => {
  it('applies the original 77-point reference and per-cue offsets as linear gain', () => {
    expect(getOriginalSfxGain('sophiaGetPickup')).toBeCloseTo(0.87);
    expect(getOriginalSfxGain('sophiaJump')).toBeCloseTo(0.97);
    expect(getOriginalSfxGain('sophiaHitEnemy')).toBe(1);
    expect(getOriginalSfxGain('coin')).toBeCloseTo(0.62);
  });

  it('applies the source NSF SFX volume independently of the user SFX slider', () => {
    expect(getNsfSfxGain(0.75, 110)).toBeCloseTo(0.825);
    expect(getNsfSfxGain(1, 110)).toBeCloseTo(1.1);
    expect(getNsfSfxGain(0.75, 160)).toBeCloseTo(1.2);
    expect(getNsfSfxGain(1, 160)).toBeCloseTo(1.6);
    expect(getNsfSfxGain(0, 110)).toBe(0);
  });

  it('maps both Ryu emulated SFX cues to their declared ActionScript track values', () => {
    expect(RYU_JUMP_SLASH_SOURCE_TRACK).toBe(42);
    expect(RYU_FIRE_DRAGON_BALL_SOURCE_TRACK).toBe(69);
    expect(SAMUS_SCREW_ATTACK_SOURCE_TRACK).toBe(17);
  });
});

describe('original Sophia sound effects', () => {
  it('includes all 11 known 1.2.03 Sophia samples as playable assets', () => {
    for (const name of sophiaSoundNames) {
      const entry = sfxManifest[name];
      if (!entry) throw new Error(`Missing ${name} manifest entry`);
      expect(entry.format).toMatch(/^(mp3|wav)$/);
      expect(entry.sampleRate).toBe(22050);
      expect(entry.samples).toBeGreaterThan(0);
      expect(existsSync(`public${entry.url}`), `${name} asset file`).toBe(true);
    }
  });

  it('preserves the original pickup sound metadata', () => {
    expect(sfxManifest.SophiaGetPickupSnd).toEqual({
      url: '/assets/extracted/sfx/SophiaGetPickupSnd.mp3',
      format: 'mp3',
      sampleRate: 22050,
      samples: 13185,
    });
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


const nesWarningResource = {
  characterId: 733,
  className: 'com.explodingRabbit.cross.games.GameSuperMarioBros_NSF',
  format: 'nsf',
  bytes: 16512,
  sha256: '223ba538d238b9d3b0a555dec4da7f5fb55ed411c3ca61f2743085f8ea8fab0b',
  url: '/assets/extracted/music/733-com.explodingRabbit.cross.games.GameSuperMarioBros_NSF.nsf',
};
const snesWarningResource = {
  characterId: 446,
  className: 'com.explodingRabbit.cross.games.GameSuperMarioBrosSnes_TimeUpWarningData',
  format: 'spc',
  bytes: 66084,
  sha256: '1ba657e6b69d1e83d626c2c9a198e1efd4da5420539b00007d0b3970bc45fb5c',
  url: '/assets/extracted/music/446-com.explodingRabbit.cross.games.GameSuperMarioBrosSnes_TimeUpWarningData.spc',
};

const originalMusicCatalog: OriginalMusicCatalog = {
  schemaVersion: 1,
  resources: [nesWarningResource, snesWarningResource],
  games: [
    {
      gameClass: 'GameSuperMarioBros',
      banks: {
        NSF: {
          resourceClass: nesWarningResource.className,
          available: true,
          resource: nesWarningResource,
        },
      },
      songs: [{
        name: 'SngSecondsLeft',
        bankVariable: 'NSF',
        track: 9,
        volume: 60,
        start: 0,
        fadeStart: 0,
        format: 'nsf',
        resourceAvailable: true,
      }],
      typePlaylists: [],
      themeGroups: [],
      themePlaylists: [],
      hurryVersions: [],
      overridableMusicTypes: [],
      playlistSource: null,
      playlistSourceGameClass: null,
      playlistSourceResolved: null,
    },
    {
      gameClass: 'GameSuperMarioBrosSnes',
      banks: {
        TimeUpWarningData: {
          resourceClass: snesWarningResource.className,
          available: true,
          resource: snesWarningResource,
        },
      },
      songs: [{
        name: 'SngTimeUpWarning',
        bankVariable: 'TimeUpWarningData',
        track: -1,
        volume: 80,
        start: 0,
        fadeStart: 0,
        format: 'spc',
        resourceAvailable: true,
      }],
      typePlaylists: [],
      themeGroups: [],
      themePlaylists: [],
      hurryVersions: [],
      overridableMusicTypes: [],
      playlistSource: null,
      playlistSourceGameClass: null,
      playlistSourceResolved: null,
    },
  ],
};

describe('original 100-second warning music', () => {
  it('resolves the original NES warning cue for 8-bit and Game Boy music sets', () => {
    const resolved = resolveTimeWarningIntroMusic(originalMusicCatalog, {
      playlistGameClass: 'GameSuperMarioBros',
      mapGameClass: 'GameSuperMarioBros',
      consoleType: 0,
      musicSet: 0,
    }, 'primary');

    expect(resolved).toMatchObject({
      gameClass: 'GameSuperMarioBros',
      musicType: 'SECONDS_LEFT_INTRO',
      slot: 'primary',
      song: { name: 'SngSecondsLeft', track: 9, format: 'nsf', resourceAvailable: true },
      resource: { format: 'nsf' },
    });
  });

  it('resolves the original SNES Time Up Warning SPC cue for 16-bit music sets', () => {
    const resolved = resolveTimeWarningIntroMusic(originalMusicCatalog, {
      playlistGameClass: 'GameSuperMarioBrosSnes',
      mapGameClass: 'GameSuperMarioBrosSnes',
      consoleType: 1,
      musicSet: 0,
    }, 'secondary');

    expect(resolved).toMatchObject({
      gameClass: 'GameSuperMarioBrosSnes',
      musicType: 'SECONDS_LEFT_INTRO',
      slot: 'secondary',
      song: { name: 'SngTimeUpWarning', track: -1, format: 'spc', resourceAvailable: true },
      resource: { format: 'spc' },
    });
  });
});
