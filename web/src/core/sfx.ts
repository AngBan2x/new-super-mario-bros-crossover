/**
 * Sound effects (Phase 5B). AS3 sources: sound/MusicInfo (SFX_*), sound/SoundInfo, sound/SoundLevels and managers/SoundManager.
 * The game logic only adds names to `GameState.sfx`; audio/sfx.ts plays and empties the set once per frame. Like the original
 * (SOUNDS_TO_PLAY_DCT) a sound asked for twice in one frame plays once, and playing it again cuts the previous one.
 * Only the NES Mario sounds so far (every skin hears them).
 */

/** 1-based track of SuperMarioBrosVs.nsf for each effect. */
export const NSF_SFX = {
  pause: 22, brickBreak: 23, bowserFire: 24, coin: 26, itemAppear: 27, vine: 28, canon: 29, powerUp: 31, newLife: 32,
  bowserFall: 33, jumpSmall: 34, jumpBig: 35, hitCeiling: 36, stomp: 37, kickShell: 38, pipe: 39, fireball: 40, flagPole: 41,
} as const;

/** The two effects that are recorded samples of the SWF (Flash ADPCM, 22050 Hz mono) instead of console tracks. */
export const SAMPLE_SFX = {
  bridgeBreak: { file: 'SoundInfo_GameBridgeBreakSnd.adpcm', rate: 22050, samples: 3739, level: 77, loop: false },
  points: { file: 'SoundInfo_GamePointsSnd.adpcm', rate: 22050, samples: 2930, level: 63, loop: true },
} as const;

export type Sfx = keyof typeof NSF_SFX | keyof typeof SAMPLE_SFX;

/** GameSettings.MASTER_VOLUME is 75 (of 100): applied to everything that sounds (audio/context.ts). */
export const MASTER_VOLUME = 0.75;
/** GameSettings.SFX_VOLUME is 55 (of 100). The music plays at its song volume, unchanged (MUSIC_VOLUME is 100). */
const SFX_MINUS = 100 - 55;

/** SoundContainer.setUpSoundTransform: NSF effects have level 100, sampled ones their SoundLevels value. */
export function sfxGain(name: Sfx): number {
  const level = name in SAMPLE_SFX ? SAMPLE_SFX[name as keyof typeof SAMPLE_SFX].level : 100;
  return (level - SFX_MINUS) / 100;
}
