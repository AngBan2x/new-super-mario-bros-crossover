/* Minimal C interface to libgme for the web port (Phase 5A). Built by tools/gme/build.sh into web/public/gme/gme.wasm. */
#include <stdlib.h>
#include <emscripten/emscripten.h>
#include "gme.h"

#define API EMSCRIPTEN_KEEPALIVE

/* Returns NULL if the data is not a music file libgme understands. libgme keeps its own copy of the data. */
API Music_Emu* gg_open(const void* data, int size, int sample_rate) {
	Music_Emu* emu = 0;
	if (gme_open_data(data, size, &emu, sample_rate)) return 0;
	/* Game music loops forever: never end a track because it went quiet or ran past a default length. */
	gme_ignore_silence(emu, 1);
	gme_set_autoload_playback_limit(emu, 0);
	return emu;
}
API int gg_start(Music_Emu* emu, int track) { return gme_start_track(emu, track) == 0; }
/* count = number of 16-bit samples (stereo, interleaved). */
API int gg_play(Music_Emu* emu, int count, short* out) { return gme_play(emu, count, out) == 0; }
API int gg_track_count(const Music_Emu* emu) { return gme_track_count(emu); }
API int gg_ended(const Music_Emu* emu) { return gme_track_ended(emu); }
API void gg_delete(Music_Emu* emu) { gme_delete(emu); }
