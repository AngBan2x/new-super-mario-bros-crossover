# Win Music and Pause/Resume Parity — 2026-12-14

## Findings

The original Character.flagDelayTmrLsr() starts musicDelTmr after the flagpole delay. musicDelTmrLsr() then calls SoundManager.changeMusic(MusicType.WIN) and starts the level's win-end timer with the selected character's winSongDur. The original also uses MusicType.WIN_CASTLE when the player obtains Bowser's axe.

The web port already tracked a per-character win-song duration and delayed level completion until that duration elapsed, but it stopped the area BGM at flagpole contact without starting the corresponding WIN playlist. Its pause/resume effect also reconstructed the BGM from only the star timer or area type. Consequently, resuming during the win sequence could restart ordinary area music while the win timer continued.

## Changes

- Added WIN and WIN_CASTLE as original music playlist requests, using the existing skin/music-set resolver and primary GME slot.
- Start WIN after the existing flagpole music delay, at the same point the win-song duration countdown begins.
- Route Bowser-axe victory through WIN_CASTLE instead of leaving BGM stopped.
- Added a single gameplay-BGM resolver for pause/resume:
  - ordinary gameplay restores the current area track;
  - active star power restores the star track;
  - a goal sequence before win music starts remains silent;
  - an active win-song countdown restores WIN rather than restarting area music;
  - the Bowser-axe goal state explicitly retains `WIN_CASTLE`, so a pause/resume during its bridge-break sequence cannot incorrectly silence or replace it.
- Added deterministic tests for the restoration cases, including `WIN_CASTLE`.

## Source references inspected

- src/com/smbc/characters/Character.as: flagDelayTmrLsr(), musicDelTmrLsr() and getAxe(); original calls to MusicType.WIN and MusicType.WIN_CASTLE.
- src/com/smbc/level/Level.as: startWinEndTmrMusic() and the win completion timer.
- src/com/smbc/data/MusicType.as: canonical WIN and WIN_CASTLE identifiers.
- src/com/smbc/managers/SoundManager.as: original playlist selection and pause/resume behavior.
- public/assets/extracted/music-catalog.json: both win playlist types exist for 76 of 83 catalog games; exact resolution still depends on the selected skin/game mapping.

## Validation and limitations

- `bun run test`: 590 tests passed across 18 files.
- `bun run lint`: passed (`tsc --noEmit`).
- `bun run build`: passed; the existing main-bundle warning remains (589.83 kB minified, above the 500 kB advisory threshold).
- Playwright smoke suite: 3/3 passed (application boot, Mario launch, Mega Man weapon input).
- The full Playwright run and focused SNES warning run did not complete within the Remote Arc foreground command's 120-second ceiling. The first full-suite attempt did complete the audio signal test; no new full-suite pass is claimed for this change.
- The Bowser-axe pause/resume branch has resolver/unit coverage but still needs a dedicated in-game E2E that reaches the axe and pauses during `bridge_break`.
- Browser playback and direct comparison against the Flash original are still pending. Passing resolver/unit tests does not prove audible parity, exact track start latency, or mix levels.
