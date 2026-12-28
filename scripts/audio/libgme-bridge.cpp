/**
 * Browser-facing C ABI for the SMBC music engine.
 * The libgme source remains an external, pinned LGPL-2.1 dependency.
 */
#include <stdint.h>
#include <cstring>
#include "gme.h"

static const char* last_error = 0;

extern "C" {
Music_Emu* smbc_gme_create(const void* data, int size, int sample_rate) {
  Music_Emu* emulator = 0;
  last_error = gme_open_data(data, size, &emulator, sample_rate);
  if (last_error) return 0;

  // The original Flash gme_play_float path starts SPC playback during its first render.
  // Upstream gme_open_data leaves SPC silent until track zero is explicitly started.
  if (size >= 4 && std::memcmp(data, "SNES", 4) == 0) {
    last_error = gme_start_track(emulator, 0);
    if (last_error) {
      gme_delete(emulator);
      return 0;
    }
  }
  return emulator;
}

const char* smbc_gme_last_error() {
  return last_error ? last_error : "";
}

int smbc_gme_track_count(Music_Emu* emulator) {
  return emulator ? gme_track_count(emulator) : 0;
}

const char* smbc_gme_start_track(Music_Emu* emulator, int track_index) {
  if (track_index < 0) track_index = 0;
  return emulator ? gme_start_track(emulator, track_index) : "No music loaded";
}

int smbc_gme_track_ended(Music_Emu* emulator) {
  return emulator ? gme_track_ended(emulator) : 0;
}

int smbc_gme_tell(Music_Emu* emulator) {
  return emulator ? gme_tell(emulator) : 0;
}

const char* smbc_gme_seek(Music_Emu* emulator, int milliseconds) {
  return emulator ? gme_seek(emulator, milliseconds) : "No music loaded";
}

void smbc_gme_set_fade(Music_Emu* emulator, int start_milliseconds) {
  if (emulator) gme_set_fade(emulator, start_milliseconds);
}

/** Render interleaved signed 16-bit stereo PCM directly into caller-owned memory. */
const char* smbc_gme_render(Music_Emu* emulator, int frames, int16_t* output) {
  return emulator
    ? gme_play(emulator, frames * 2, reinterpret_cast<short*>(output))
    : "No music loaded";
}

void smbc_gme_destroy(Music_Emu* emulator) {
  if (emulator) gme_delete(emulator);
}
}
