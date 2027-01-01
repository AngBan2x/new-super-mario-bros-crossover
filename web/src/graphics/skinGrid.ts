/**
 * MapSkinMenu / CharacterSkinMenu (GridMenuBox): the box with the skin's name over a grid of previews and its game below.
 * Cell borders and the selector are the interface sheet's one-pixel pieces. The original's scrolling description box is not ported.
 */
import type Phaser from 'phaser';
import type { Atlas } from './atlas.ts';
import { BitmapText, TEXT_TYPE, type FontSet } from './bitmapText.ts';
import { addBoxFrame } from './boxFrame.ts';
import { GRID_LAYOUT, type SkinGrid } from '../core/pauseMenu.ts';
import { charSkinInfo, mapSkinInfo, type SkinChoices } from '../core/skins.ts';

/** Room for the scroll arrows above and below the cells, and for a text line. */
const ARROW = 12, TEXT = 16, SPACE = 8;
const KEY = 'skingrid';
/** Interface sheet (1x): the 3x3 border pieces and the selector's, two pixels apart. */
const BORDER = { x: 178, y: 70 }, SELECTOR = { x: 178, y: 90 };
/** The selector's frames: three at its own colors, then the next three blocks. */
const SELECTOR_SHIFT = [0, 0, 0, 6, 12, 18];

export interface SkinGridView { box: Phaser.GameObjects.Container; redraw(frame: number): void }

export function drawSkinGrid(scene: Phaser.Scene, atlas: Atlas, fonts: FontSet, screen: { w: number; h: number }, grid: SkinGrid, choices: SkinChoices,
  cell: (skin: number) => HTMLCanvasElement | undefined, frame: number): SkinGridView {
  const { itemW, itemH, gap, perRow, visible } = GRID_LAYOUT[grid.kind];
  const skin = grid.items[grid.state.index]!, hidden = grid.kind === 'map' ? choices.hiddenMaps : choices.hiddenChars;
  const cols = Math.min(perRow, grid.items.length), rows = Math.min(visible, grid.state.rows);
  const gw = cols * itemW + (cols - 1) * gap, gh = rows * itemH + (rows - 1) * gap + 2 * ARROW;

  const text = (s: string, type: number) => new BitmapText(scene, fonts, 0, 0, { kind: 'menu', type, depth: 41 }).setText(s);
  const info = grid.kind === 'char' ? charSkinInfo(skin) : undefined;
  const name = text(info ? info.name : mapSkinInfo(skin).game, hidden.includes(skin) ? TEXT_TYPE.DISABLED : TEXT_TYPE.SELECTED);
  const game = info ? text(info.game, TEXT_TYPE.NORMAL) : undefined;
  const w = Math.max(gw, name.width, game?.width ?? 0) + 24, h = TEXT + SPACE + gh + (game ? SPACE + TEXT : 0);

  const box = scene.add.container(screen.w / 2, screen.h / 2).setScrollFactor(0).setDepth(40);
  const ox = -Math.round(w / 2), oy = -Math.round(h / 2);
  addBoxFrame(scene, atlas, fonts, box, ox, oy, w, h);

  if (scene.textures.exists(KEY)) scene.textures.remove(KEY);
  const tex = scene.textures.createCanvas(KEY, gw, gh)!;
  box.add(scene.add.image(-Math.round(gw / 2), oy + TEXT + SPACE, KEY).setOrigin(0));
  name.moveInto(box, -Math.round(name.width / 2), oy);
  game?.moveInto(box, -Math.round(game.width / 2), oy + TEXT + SPACE + gh + SPACE);

  const redraw = (f: number): void => {
    const ctx = tex.getContext(); ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, gw, gh);
    const iface = scene.textures.get('sheet2x:interface').getSourceImage() as HTMLCanvasElement;
    /** A 2 px frame around the cell, from the nine one-pixel pieces at `at` (2x sheet). */
    const frameAt = (at: { x: number; y: number }, x: number, y: number) => {
      const piece = (px: number, py: number, dx: number, dy: number, dw: number, dh: number) =>
        ctx.drawImage(iface, (at.x + px) * 2, (at.y + py) * 2, 2, 2, x + dx, y + dy, dw, dh);
      const inW = itemW - 4, inH = itemH - 4;
      piece(0, 0, 0, 0, 2, 2); piece(2, 0, 2, 0, inW, 2); piece(4, 0, itemW - 2, 0, 2, 2);
      piece(0, 2, 0, 2, 2, inH); piece(4, 2, itemW - 2, 2, 2, inH);
      piece(0, 4, 0, itemH - 2, 2, 2); piece(2, 4, 2, itemH - 2, inW, 2); piece(4, 4, itemW - 2, itemH - 2, 2, 2);
    };
    const first = grid.state.top * perRow;
    grid.items.slice(first, first + rows * perRow).forEach((n, i) => {
      const x = (i % perRow) * (itemW + gap), y = ARROW + Math.floor(i / perRow) * (itemH + gap);
      const art = cell(n);
      if (art) {
        ctx.filter = hidden.includes(n) ? 'grayscale(1) brightness(0.7)' : 'none';
        ctx.drawImage(art, x, y);
        ctx.filter = 'none';
      }
      if (first + i === grid.state.index) frameAt({ x: SELECTOR.x + SELECTOR_SHIFT[f % SELECTOR_SHIFT.length]!, y: SELECTOR.y }, x, y);
      else frameAt(BORDER, x, y);
    });
    const arrow = (y: number, dir: 1 | -1) => {
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 4; i++) ctx.fillRect(gw / 2 - 2 - i * 2, y + dir * i * 2, 4 + i * 4, 2);
    };
    if (grid.state.top > 0) arrow(1, 1);
    if (grid.state.top + visible < grid.state.rows) arrow(gh - 3, -1);
    tex.refresh();
  };
  redraw(frame);
  return { box, redraw };
}
