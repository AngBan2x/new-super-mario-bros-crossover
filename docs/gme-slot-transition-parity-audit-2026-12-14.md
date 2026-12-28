# GME Slot Transition Parity Audit — 2026-12-14

## Scope

Compared the original ActionScript 3 `SoundManager` with the web port's `SoundManager` and `GmeMusicEngine`, focusing on the primary/secondary music players, area changes, star-power music, and resuming a previously active slot.

Reference files inspected:

- `src/com/smbc/managers/SoundManager.as` (read-only original source)
- `src/utils/audio.ts`
- `src/utils/music/gmeMusicEngine.ts`
- `src/components/GameCanvas.tsx`
- `src/engine/physics.ts`

## Original AS3 behavior

The original initializes two distinct music emulators:

- `musicPlayerMain` (slot 0)
- `musicPlayerMinor` (slot 1)

`curMusicPlayer` identifies the active player. `pauseOppositeMusicPlayer()` pauses the other emulator when the selected player is main or minor.

In `changeMusic()`:

- Star music selects `musicPlayerMinor`.
- A non-main area selects `musicPlayerMinor`.
- Main-area music and victory music select `musicPlayerMain`.
- The original avoids changing the selected player only when its existing track is already playing and `songCurrentlyPlaying` is the same song.
- Otherwise, the regular `playMusic()` path stops the selected emulator if it is playing or paused, loads/starts the requested track, and applies the song's configured start offset.
- There is one special resume branch for a paused, unchanged **main** player when `startAtLoopPoint` is true. The equivalent branch does not exist for the secondary player.
- `startLevel()` passes `startAtLoopPoint = !statMngr.newLev`. `ScreenManager.loadNewArea()` sets `newLev = false`, while `loadNewLevel()` sets it to `true`. Thus a return to a previously visited area may resume the paused main song; a new level or a switch back from star music does not get that exception.

This means the original does not maintain a general history of playback positions for songs that were replaced in a slot. In particular, a secondary track that was paused while the main player became active is restarted when the secondary player is selected again.

## Port discrepancy

Before this correction, `src/utils/audio.ts` stored the last position of up to 32 replaced songs in `gmePlaybackPositions`. If a later request selected one of those songs again, the port sought back to the saved position.

That behavior differs from the original for these transitions:

1. Main-area music -> star music -> main-area music -> star music again.
2. Main-area music -> subarea music -> main-area music -> the same subarea again.
3. One secondary-slot subarea track -> another secondary-slot track -> the first track again.

The original's secondary emulator starts the requested song again; the port could restore an older position.

## Correction

Added `shouldRestartOriginalMusicSlot()` to encode the observed slot-selection rule:

- A different song always starts anew.
- An unchanged primary-slot song resumes from its paused position only when returning from another slot with `startAtLoopPoint = true` (the original same-level area transition).
- An unchanged primary-slot song restarts when returning from another slot without that flag, including the transition back from star music.
- An unchanged secondary-slot song restarts if another slot was active in the meantime.
- An unchanged secondary-slot song is not restarted while that same slot remains active.

Removed the per-song playback-position history and its `getPosition()`/seek restoration path. The song's declared `start` offset remains applied whenever a slot is restarted.

No changes were made to the original AS3 sources or to the GME worker protocol.

## Automated verification

- `bun run test -- src/__tests__/audio.test.ts`: 15/15 passed.
- `bun run test`: 594/594 passed across 18 files.
- `bun run lint`: passed (`tsc --noEmit`).
- `bun run build`: passed; the existing advisory warning remains for the 589.51 kB minified main bundle.
- Playwright Chromium: gameplay music non-silence smoke passed (1/1).
- Playwright Chromium: NES 100-second warning cue / pause-resume / hurry-transition E2E passed (1/1, approximately 1.7 minutes).
- Full `bun run test:e2e`: 6/6 passed, including NES and SNES warning flows, Web Audio signal, application boot, Mario gameplay, and Mega Man weapon input.
- Six deterministic tests cover primary-slot loop-point resume, primary-slot restart without the flag, unchanged primary-slot pause retention, secondary-slot restart, no restart while the secondary slot remains active, and replacement by a different song.

## Remaining verification

- The new tests validate the slot decision function; they do not yet drive a real pipe/subarea transition through the browser and assert worker command order for both slots.
- No direct acoustic comparison against the Flash original was performed in this audit.
- The port now passes `startAtLoopPoint = true` only on actual area transitions through `GameCanvas`'s `onChangeArea` callback. New-level initialization, star-power changes, pause/resume, and respawn retain the default `false` value. A browser E2E that exercises an actual pipe round-trip and inspects both worker slots is still outstanding.
- E2E pause/resume continuity and SNES SPC coverage remain documented in the existing audio verification reports.

## Conclusion

The port's general per-song position cache was not supported by the original two-player implementation and caused a reproducible semantic mismatch for secondary-slot reuse. The correction now models the original distinction between main-slot loop-point resume on same-level area transitions and normal restarts on other slot changes, while keeping the secondary-slot restart behavior and existing pause/resume worker implementation intact.

## Verification update — 2026-12-15

The previously outstanding real pipe/subarea browser check is now covered by `e2e/pipe-audio.spec.ts`: Chromium enters SMB 6-2, traverses the real vertical pipe into area B, returns through the horizontal pipe, and asserts primary/secondary GME worker command ordering and retained primary playback position. The test passed in the full local Playwright run with original extracted assets (7/7 total). The NES and SNES warning/pause/resume flows are also exercised by `e2e/audio.spec.ts` and passed locally.

In a clean hosted checkout these four original-media tests are explicitly skipped because their extracted NSF/SPC/campaign prerequisites are ignored; the CI result must not be read as execution of those flows. See `ci-original-assets.md`. Direct acoustic comparison against the Flash original remains outstanding.
