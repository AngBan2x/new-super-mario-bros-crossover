# Original Music Fade-Start Parity — 2026-12-14

## Finding

The original GameMusicEmu.play() checks currentSong.fadeStart and calls setFade(currentSong.fadeStart) before starting playback. setFade() forwards that millisecond position to libgme.gme_set_fade(). The web GME worker already implemented a fade-start command and the TypeScript engine exposed setFadeStart(), but SoundManager never invoked it for resolved songs.

The extracted catalog contains 1,601 song records across 83 game classes. Three records have nonzero fadeStart values:

- GameBlasterMasterSnes / SngVictory: 4,000 ms; used by WIN and WIN_CASTLE.
- GameBlasterMasterSnes / SngGameOver: 3,200 ms; GAME_OVER playlist.
- GameFinalFantasy6 / SngCoinSong: 1,500 ms; DIE playlist.

## Change

After starting a newly selected track and applying its original start/resume position, SoundManager now forwards a positive song.fadeStart to GmeMusicEngine.setFadeStart(). The worker already translates that command to _smbc_gme_set_fade(), which wraps libgme's fade API. Zero remains a no-op, matching the original conditional.

## Regression coverage

- GME engine test verifies that setFadeStart() sends the selected slot and millisecond position to the worker.
- Real-catalog test resolves both WIN and WIN_CASTLE for GameBlasterMasterSnes and asserts SngVictory retains fadeStart=4000.

## Source references

- src/com/gme/GameMusicEmu.as: play() calls setFade(currentSong.fadeStart); setFade() calls libgme.gme_set_fade().
- src/com/explodingRabbit/cross/sound/Song.as: fadeStart is stored as an integer in milliseconds.
- src/utils/music/gmeMusicEngine.ts: setFadeStart() posts the worker command.
- public/audio/gme.worker.js: fade-start command calls _smbc_gme_set_fade().
- public/assets/extracted/music-catalog.json: source-derived song metadata and fade-start values.

## Validation limitations

Automated tests verify metadata resolution and command dispatch. Actual audible fade timing and amplitude still require browser playback comparison with the Flash original.