import type { AtlasData } from './atlas.ts';

/**
 * Layers drawn with a negative scale (matrix a = -1: e.g. the right half of CoinExplosionMc) are exported with a negative width/height and
 * a negative source x/y: the mirrored bitmap's origin is `off` and it extends towards -x. Turn them into a positive source rect + flip flag
 * whose `off` is the left/top edge (off + w).
 */
export function normalizeFlips(data: AtlasData): AtlasData {
  for (const clip of Object.values(data.clips)) for (const f of clip.frames) for (const l of f.layers) {
    if (l.w < 0) { l.offX += l.w; l.w = -l.w; l.srcX = Math.abs(l.srcX); l.flipX = true; }
    if (l.h < 0) { l.offY += l.h; l.h = -l.h; l.srcY = Math.abs(l.srcY); l.flipY = true; }
  }
  return data;
}

