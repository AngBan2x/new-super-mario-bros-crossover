/**
 * Text drawn with the original's bitmap fonts (core/bitmapFont.ts): one canvas texture per glyph, at 2x like every sheet.
 * The glyphs take the interface skin's palette (TextFieldContainer.recolorCharacters), so a skin change redraws the texts.
 */
import Phaser from 'phaser';
import { PAD, LINE_HEIGHT, buildGlyph, layoutText, type FontColors, type FontKind } from '../core/bitmapFont.ts';
import { PaletteSheet, THEME_TYPE, replacementsFor } from '../core/paletteSheet.ts';
import type { RawImage } from '../core/png.ts';

/** InterfaceInfo: palette items of the two fonts. */
const ITEM: Record<FontKind, number> = { menu: 2, hud: 3 };
/** FontCharMenu types. The HUD font only has the normal one. */
export const TEXT_TYPE = { NORMAL: 0, SELECTED: 1, DISABLED: 2, CREDITS: 3 } as const;

export class FontSet {
  /** Changes with the skin: texts compare it to know they must be redrawn. */
  version = 0;
  private skin = 0;
  private sheet?: RawImage;
  private pal?: PaletteSheet;
  private cache = new Map<string, { key: string; advance: number }>();
  constructor(private scene: Phaser.Scene) {}

  setSkin(skin: number, sheet: RawImage, pal: PaletteSheet): void {
    this.skin = skin; this.sheet = sheet; this.pal = pal; this.cache.clear(); this.version++;
  }

  get ready(): boolean { return this.sheet !== undefined; }

  /** The skin's menu box color (MessageBox.changeBackgroundColor: pixel 219,84 of the interface sheet); undefined if it has none. */
  get boxColor(): number | undefined {
    const s = this.sheet;
    if (!s) return undefined;
    const i = (84 * s.width + 219) * 4;
    return s.data[i + 3] === 255 ? (s.data[i]! << 16) | (s.data[i + 1]! << 8) | s.data[i + 2]! : undefined;
  }

  /** The answers of the game over screen sit on black: SML2's black menu letters need the light (credits) coloring there. */
  onBlack(type: number): number { return this.skin === 2 ? TEXT_TYPE.CREDITS : type; }

  private colors(kind: FontKind, type: number): FontColors {
    const from = this.pal!.box(ITEM[kind], 0, 0, THEME_TYPE.INTERFACE), to = this.pal!.box(ITEM[kind], 1, type + 1, THEME_TYPE.INTERFACE);
    const pairs = from && to ? replacementsFor([from, to]) : null;
    const row = (pairs ? to : from) ?? [];
    // FontChar.calcPos: SMB3 SNES (4) and Blaster Master (6) measure the second color too.
    return { pairs: pairs ?? [], main: row[1] ?? 0xfffcfcfc, second: row[2], measureSecond: this.skin === 4 || this.skin === 6,
      darkInk: this.skin === 2 && kind === 'menu' };
  }

  glyph(kind: FontKind, type: number, ch: string): { key: string; advance: number } {
    const id = `${kind}:${type}:${ch}`;
    let g = this.cache.get(id);
    if (g) return g;
    const b = buildGlyph(this.sheet!, kind, ch, this.colors(kind, type));
    const key = `font:${this.skin}:${id}`;
    if (!this.scene.textures.exists(key)) {
      const tex = this.scene.textures.createCanvas(key, b.w, b.h)!;
      const img = new ImageData(new Uint8ClampedArray(b.data), b.w, b.h);
      tex.getContext().putImageData(img, 0, 0); tex.refresh();
    }
    g = { key, advance: b.advance };
    this.cache.set(id, g);
    return g;
  }
}

/** `center`: every line centered on x. `block`: left-aligned lines, the block centered on x (ScreenManager's messages). */
export interface TextStyle { kind?: FontKind; type?: number; depth?: number; center?: boolean; block?: boolean; maxWidth?: number; /** Level coordinates: scrolls with the camera. */ world?: boolean }

/** A block of bitmap text at screen coordinates (the top of the glyph cells, as in the original's TextFieldContainer). */
export class BitmapText {
  private imgs: Phaser.GameObjects.Image[] = [];
  private drawn = '';
  private text = '';
  private type: number;
  private kind: FontKind;
  private depth: number;
  private center: boolean;
  private shown = true;
  private block: boolean;
  private maxWidth: number;
  private scroll: number;
  width = 0;
  /** From the top of the first line to the bottom of the last one. */
  height = 0;

  constructor(private scene: Phaser.Scene, private fonts: FontSet, private x: number, private y: number, style: TextStyle = {}) {
    this.kind = style.kind ?? 'hud'; this.type = style.type ?? TEXT_TYPE.NORMAL; this.depth = style.depth ?? 25; this.center = style.center ?? false;
    this.block = style.block ?? false; this.maxWidth = style.maxWidth ?? Infinity; this.scroll = style.world ? 1 : 0;
  }

  setText(text: string): this { this.text = text; return this.draw(); }
  setType(type: number): this { this.type = type; return this.draw(); }
  setPosition(x: number, y: number): this { if (x !== this.x || y !== this.y) { this.x = x; this.y = y; this.drawn = ''; } return this.draw(); }
  setVisible(v: boolean): this { if (v !== this.shown) { this.shown = v; for (const i of this.imgs) i.setVisible(v); } return this; }

  /** Redraws if the string, the type or the skin changed (cheap to call every frame). */
  draw(): this {
    if (!this.fonts.ready) return this;
    const sig = `${this.fonts.version}:${this.type}:${this.text}`;
    if (sig === this.drawn) return this;
    this.drawn = sig;
    this.destroy();
    this.drawn = sig;
    const adv = (ch: string) => this.fonts.glyph(this.kind, this.type, ch).advance;
    const placed = layoutText(this.text, adv, this.maxWidth);
    const lines: number[] = [];
    for (const g of placed) lines[g.y / LINE_HEIGHT] = g.x + adv(g.ch);
    this.height = lines.length * LINE_HEIGHT;
    this.width = Math.max(0, ...lines.filter((w) => w !== undefined));
    for (const p of placed) {
      const shift = this.center ? -Math.round(lines[p.y / LINE_HEIGHT]! / 2) : this.block ? -Math.round(this.width / 2) : 0;
      this.imgs.push(this.scene.add.image(this.x + p.x + shift, this.y + p.y - PAD * 2, this.fonts.glyph(this.kind, this.type, p.ch).key)
        .setOrigin(0).setScale(2).setScrollFactor(this.scroll).setDepth(this.depth).setVisible(this.shown));
    }
    return this;
  }

  /** Cuts the glyphs to the screen columns [left, right). */
  clip(left: number, right: number): this {
    for (const i of this.imgs) {
      const from = Math.max(0, Math.ceil((left - i.x) / i.scaleX)), to = Math.min(i.frame.width, Math.floor((right - i.x) / i.scaleX));
      i.setCrop(from, 0, Math.max(0, to - from), i.frame.height);
    }
    return this;
  }

  /** Hands the glyphs to a container, placed relative to it (the menu boxes grow as one piece). */
  moveInto(box: Phaser.GameObjects.Container, x: number, y: number): void {
    for (const i of this.imgs) { i.setPosition(i.x - this.x + x, i.y - this.y + y); box.add(i); }
    this.imgs = [];
  }

  destroy(): void { for (const i of this.imgs) i.destroy(); this.imgs = []; this.drawn = ''; }
}
