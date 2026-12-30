/**
 * Text that is part of the level scenery (graphics/Scenery.as, frames `sceneryText_*`): the warp zone message and
 * the number over each of its pipes, written with the HUD font.
 */
import { t } from '../i18n/index.ts';

const PREFIX = 'sceneryText_';
/** Half the width of "Welcome to Warp Zone!" (21 glyphs of 16 px): a translation stays centered on the original. */
const MESSAGE_CENTER = 168;

/** `cx`: center of the line from the cell's left edge; `dy`: top of the glyphs from the cell's top. */
export function sceneryText(name: string, shiftRight: boolean): { text: string; cx: number; dy: number } | null {
  if (!name.startsWith(PREFIX)) return null;
  const shift = shiftRight ? 16 : 0;
  const what = name.slice(PREFIX.length);
  if (what === 'WelcomeToWarpZone') return { text: t('scenery.warpZone'), cx: MESSAGE_CENTER + shift, dy: 0 };
  return { text: what, cx: 8 * what.length + shift, dy: -16 }; // Scenery.as: tfc.y = -16
}
