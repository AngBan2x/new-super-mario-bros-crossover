/** Visible (opaque) bounds of a sprite made of sheet rectangles, from the decoded 1x pixels (never from a canvas). */
import type { RawImage } from './png.ts';

/** `x, y, w, h`: rectangle on the 2x sheet; `offX, offY`: where it goes relative to the sprite's anchor, in 2x pixels. */
export interface SheetLayer { raw: RawImage; x: number; y: number; w: number; h: number; offX: number; offY: number; flipX?: boolean; flipY?: boolean }

export function opaqueBounds(layers: SheetLayer[]): { x0: number; y0: number; x1: number; y1: number } | null {
  let out: { x0: number; y0: number; x1: number; y1: number } | null = null;
  for (const l of layers) {
    for (let y = 0; y < l.h; y += 2) for (let x = 0; x < l.w; x += 2) {
      const sx = (l.x + x) / 2, sy = (l.y + y) / 2;
      if (sx < 0 || sy < 0 || sx >= l.raw.width || sy >= l.raw.height || l.raw.data[(sy * l.raw.width + sx) * 4 + 3] === 0) continue;
      const dx = l.offX + (l.flipX ? l.w - x - 2 : x), dy = l.offY + (l.flipY ? l.h - y - 2 : y);
      out ??= { x0: dx, y0: dy, x1: dx + 2, y1: dy + 2 };
      out.x0 = Math.min(out.x0, dx); out.y0 = Math.min(out.y0, dy); out.x1 = Math.max(out.x1, dx + 2); out.y1 = Math.max(out.y1, dy + 2);
    }
  }
  return out;
}
