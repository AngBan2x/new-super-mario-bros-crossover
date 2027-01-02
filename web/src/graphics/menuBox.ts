/** A MenuBox: the skin's box with `name: value` lines (and, for a question, its text above them), centered on the screen. */
import type Phaser from 'phaser';
import type { Atlas } from './atlas.ts';
import { BitmapText, TEXT_TYPE, type FontSet } from './bitmapText.ts';
import { addBoxFrame } from './boxFrame.ts';
import { t, type StringKey } from '../i18n/index.ts';
import type { MenuLine } from '../core/newGameMenu.ts';
import { MENU_ROWS } from '../core/pauseMenu.ts';

/** MenuBox: SPACE_BTWN_ITEMS, LEFT_MARGIN, selector at (8, line + 8); the selector sticks out 1 px on the left. */
const LINE = 34, LEFT = 20, CELL = 16;
const MESSAGE_WIDTH = 400;

/** MenuBox: `name + VALUE_SEP + value`. */
function label(line: MenuLine): string {
  if (line.hidden) return '? ? ? ? ? ?'; // MenuBoxItems.HIDDEN_CHEAT
  const name = t(`menu.${line.id}` as StringKey), v = line.value;
  return v === undefined ? name : `${name}:  ${line.literal || /^\d+$/.test(v) ? v : t(`val.${v}` as StringKey)}`;
}

export interface MenuBoxView {
  /** Scale it from 0 to 1 as it grows. */
  box: Phaser.GameObjects.Container;
  /** Where the mushroom cursor goes once it has grown. */
  cursor: { x: number; y: number };
}

export function drawMenuBox(scene: Phaser.Scene, atlas: Atlas, fonts: FontSet, screen: { w: number; h: number }, lines: MenuLine[], selected: number, message?: string, top = 0): MenuBoxView {
  const text = (s: string, type: number, maxWidth?: number) => new BitmapText(scene, fonts, 0, 0, { kind: 'menu', type, depth: 41, maxWidth }).setText(s);
  const msg = message ? text(message, TEXT_TYPE.NORMAL, MESSAGE_WIDTH) : undefined;
  // Only MENU_ROWS lines show; the box keeps the width of the widest of all.
  const widths = lines.map((item) => { const line = text(label(item), TEXT_TYPE.NORMAL), w = line.width; line.destroy(); return w; });
  const items = lines.slice(top, top + MENU_ROWS).map((item, i) => text(label(item), item.disabled || item.hidden ? TEXT_TYPE.DISABLED : i + top === selected ? TEXT_TYPE.SELECTED : TEXT_TYPE.NORMAL));
  const above = msg ? msg.height + LINE : 0;
  const w = LEFT + Math.max(msg?.width ?? 0, ...widths) + 1 + LEFT;
  const h = above + LINE * (items.length - 1) + CELL + 1;
  const box = scene.add.container(screen.w / 2, screen.h / 2).setScrollFactor(0).setDepth(40);
  const ox = Math.round((screen.w - w) / 2) - screen.w / 2, oy = Math.round((screen.h - h) / 2) - screen.h / 2; // inner corner, from the center it grows from
  addBoxFrame(scene, atlas, fonts, box, ox, oy, w, h);
  msg?.moveInto(box, ox + LEFT, oy);
  items.forEach((l, i) => l.moveInto(box, ox + LEFT, oy + above + i * LINE));
  return { box, cursor: { x: screen.w / 2 + ox + 8, y: screen.h / 2 + oy + above + (selected - top) * LINE + 8 } };
}
