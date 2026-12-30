import { opaqueBounds } from '../core/spriteBounds.ts';
import Phaser from 'phaser';
import type { RawImage } from '../core/png.ts';

/**
 * Atlas de graficos de SMBC (generado por tools/extract_atlas.py).
 *
 * - Las hojas PNG estan a 1x (celdas de 16 px con rejilla); los clips del SWF trabajan sobre tableros a 2x.
 *   Por eso cada hoja se reescala x2 (sin suavizado) al cargarla y los recortes usan las coordenadas del atlas tal cual.
 * - Los frames con varias capas (p. ej. Mario grande) se componen en un canvas la primera vez que se piden.
 */
import { normalizeFlips } from './atlasFlip.ts';
import { fixPipeFeather } from './featherFrames.ts';

export interface AtlasLayer { srcX: number; srcY: number; w: number; h: number; offX: number; offY: number; sheet: number; flipX?: boolean; flipY?: boolean }
export interface AtlasBox { kind: 'hit' | 'hit2' | 'attack'; x: number; y: number; w: number; h: number }
export interface AtlasFrame { label: string | null; layers: AtlasLayer[]; boxes: AtlasBox[] }
export interface AtlasData { clips: Record<string, { bitmap?: string; frames: AtlasFrame[] }> }

/** Hoja -> clave de textura. Los ids son los "contenedores" del SWF (ver docs/phases/phase2/PHASE2.md). */
export const SHEET_IDS = { theme: 164, map: 107, mario: 189, enemy: 93, interface: 128 } as const;
export type SheetName = keyof typeof SHEET_IDS;
const SHEET_BY_ID = new Map<number, SheetName>(Object.entries(SHEET_IDS).map(([k, v]) => [v, k as SheetName]));

export interface Sprite { tex: string; frame: string; offX: number; offY: number; w: number; h: number }

export class Atlas {
  private data: AtlasData;
  /** Advance of each score digit on the current interface sheet (core/scoreFont.ts). */
  scoreAdvance: number[] = [];
  private scene: Phaser.Scene;
  private labelIdx = new Map<string, Map<string, number>>();
  private cache = new Map<string, Sprite | null>();
  /** Top-left of each single-layer frame on its 2x sheet (to cut sub-frames). */
  private regions = new Map<string, { tex: string; x: number; y: number }>();
  /** desplazamiento (px a 2x) por hoja, p. ej. para elegir otro bloque de tema */
  private shift: Partial<Record<SheetName, { dx: number; dy: number }>> = {};
  /** Pixeles 1x de cada hoja decodificados sin canvas (la lectura de canvas puede estar alterada por el navegador). */
  private raws: Partial<Record<SheetName, RawImage>> = {};

  constructor(scene: Phaser.Scene, data: AtlasData, sheets: Record<SheetName, string>, shift: Atlas['shift'] = {}) {
    this.scene = scene; this.data = normalizeFlips(data); this.shift = shift;
    if (this.data.clips.MarioMc) fixPipeFeather(this.data.clips.MarioMc.frames);
    for (const name of Object.keys(sheets) as SheetName[]) this.scaleSheet(name, sheets[name]);
    for (const [clip, v] of Object.entries(data.clips)) {
      const m = new Map<string, number>();
      v.frames.forEach((f, i) => { if (f.label && !m.has(f.label)) m.set(f.label, i); });
      this.labelIdx.set(clip, m);
    }
  }

  private scaleSheet(name: SheetName, key: string): void {
    this.scaleSource(name, this.scene.textures.get(key).getSourceImage() as HTMLImageElement | HTMLCanvasElement);
  }

  /** Dibuja una hoja a 1x (imagen o canvas) escalada x2 en la textura `sheet2x:<name>`; la recrea si cambia el tamano. */
  private scaleSource(name: SheetName | 'mariofx', src: HTMLImageElement | HTMLCanvasElement): void {
    const id = `sheet2x:${name}`, w = src.width * 2, h = src.height * 2;
    let tex = this.scene.textures.exists(id) ? this.scene.textures.get(id) as Phaser.Textures.CanvasTexture : null;
    if (tex && (tex.width !== w || tex.height !== h)) { this.scene.textures.remove(id); tex = null; }
    tex ??= this.scene.textures.createCanvas(id, w, h)!;
    const ctx = tex.getContext(); ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(src, 0, 0, w, h); tex.refresh();
  }

  /**
   * Olvida los sprites ya creados cuyo contenido depende de la hoja `name` (sus compuestos dependen de sus pixeles).
   * Los de otras hojas se conservan: otras vistas (flor, plataformas...) siguen usando sus texturas compuestas.
   */
  private invalidate(name: SheetName): void {
    const id = SHEET_IDS[name];
    for (const [key, sp] of [...this.cache]) {
      const f = this.data.clips[key.split(':')[0]!];
      if (!f || !f.frames.some((fr) => fr.layers.some((l) => l.sheet === id))) continue;
      if (sp && sp.tex.startsWith('comp:') && this.scene.textures.exists(sp.tex)) this.scene.textures.remove(sp.tex);
      this.cache.delete(key);
    }
  }

  /** Cambia la imagen de una hoja (skin distinto o version recoloreada). Los datos del atlas se mantienen. */
  swapSheet(name: SheetName, key: string, raw?: RawImage): void { this.raws[name] = raw; this.scaleSheet(name, key); this.invalidate(name); }

  /**
   * Second copy of the Mario sheet for his projectiles: the power-up / star flashes recolor the `mario` sheet, and the fireballs
   * must keep the fire colors meanwhile.
   */
  setFxSheet(src: HTMLImageElement | HTMLCanvasElement): void { this.scaleSource('mariofx', src); }

  /** Like `sprite`, but Mario-sheet layers come from the projectile copy (falls back to `sprite` until it exists). */
  fxSprite(clip: string, index: number): Sprite | null {
    if (!this.scene.textures.exists('sheet2x:mariofx')) return this.sprite(clip, index);
    const key = `fx:${clip}:${index}`;
    if (this.cache.has(key)) return this.cache.get(key)!;
    const layers = this.frameData(clip, index)?.layers ?? [];
    let out: Sprite | null = null;
    if (layers.length > 0) out = layers.length === 1 && !layers[0]!.flipX && !layers[0]!.flipY ? this.single(key, layers[0]!, true) : this.composite(key, layers, true);
    this.cache.set(key, out);
    return out;
  }

  /** Igual que swapSheet pero con un canvas ya preparado (hoja recoloreada). */
  swapSheetSource(name: SheetName, src: HTMLCanvasElement, raw?: RawImage): void { this.raws[name] = raw; this.scaleSource(name, src); this.invalidate(name); }

  /** Cambia el bloque de tema (desplazamiento a 2x). Hay que volver a crear los objetos que usen la hoja de tema. */
  setShift(name: SheetName, dx: number, dy: number): void {
    this.shift[name] = { dx, dy };
    this.invalidate(name);
  }

  hasClip(clip: string): boolean { return this.data.clips[clip] !== undefined; }
  frameCount(clip: string): number { return this.data.clips[clip]?.frames.length ?? 0; }
  /** Label of frame `i` of `clip` ('' when none). */
  labelAt(clip: string, i: number): string { return this.data.clips[clip]?.frames[i]?.label ?? ''; }

  indexOf(clip: string, label: string): number { return this.labelIdx.get(clip)?.get(label) ?? -1; }
  frameData(clip: string, index: number): AtlasFrame | undefined { return this.data.clips[clip]?.frames[index]; }
  labels(clip: string): string[] { return [...(this.labelIdx.get(clip)?.keys() ?? [])]; }

  /** Sprite de un frame por indice, o null si el frame no tiene graficos. */
  sprite(clip: string, index: number, dropLayers: readonly number[] = []): Sprite | null {
    const key = dropLayers.length ? `${clip}:${index}:d${dropLayers.join('')}` : `${clip}:${index}`;
    if (this.cache.has(key)) return this.cache.get(key)!;
    const f = this.frameData(clip, index);
    const layers = f ? f.layers.filter((_, i) => !dropLayers.includes(i)) : [];
    let out: Sprite | null = null;
    if (layers.length > 0) out = layers.length === 1 && !layers[0]!.flipX && !layers[0]!.flipY ? this.single(key, layers[0]!) : this.composite(key, layers);
    this.cache.set(key, out);
    return out;
  }

  /**
   * true si las capas indicadas del frame no tienen ningun pixel visible en la hoja actual
   * (equivale a frameIsEmpty() del original, que decide el ciclo de caminar, el frame de caida y el de agacharse por skin).
   */
  frameIsEmpty(clip: string, index: number, dropLayers: readonly number[] = []): boolean {
    const f = this.frameData(clip, index);
    if (!f) return true;
    for (let i = 0; i < f.layers.length; i++) {
      if (dropLayers.includes(i)) continue;
      const l = f.layers[i]!;
      const name = SHEET_BY_ID.get(l.sheet);
      if (!name) continue;
      const r = this.region(l);
      const raw = this.raws[name];
      if (raw) {
        // r esta a 2x: se mira el rectangulo equivalente en la hoja 1x
        const x0 = Math.max(0, Math.floor(r.x / 2)), y0 = Math.max(0, Math.floor(r.y / 2));
        const x1 = Math.min(raw.width, Math.ceil((r.x + Math.max(1, r.w)) / 2)), y1 = Math.min(raw.height, Math.ceil((r.y + Math.max(1, r.h)) / 2));
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (raw.data[(y * raw.width + x) * 4 + 3]! > 0) return false;
        continue;
      }
      const tex = this.scene.textures.get(r.tex) as Phaser.Textures.CanvasTexture;
      const d = tex.getContext().getImageData(r.x, r.y, Math.max(1, r.w), Math.max(1, r.h)).data;
      for (let p = 3; p < d.length; p += 4) if (d[p]! > 0) return false;
    }
    return true;
  }

  /** Visible bounds of a frame relative to its anchor (2x px), or null when nothing is drawn. */
  visibleBounds(clip: string, index: number, dropLayers: readonly number[] = []): { x0: number; y0: number; x1: number; y1: number } | null {
    const layers = this.frameData(clip, index)?.layers.filter((_, i) => !dropLayers.includes(i)) ?? [];
    return opaqueBounds(layers.flatMap((l) => {
      const name = SHEET_BY_ID.get(l.sheet), raw = name ? this.raws[name] : undefined;
      if (!raw) return [];
      const r = this.region(l);
      return [{ raw, x: r.x, y: r.y, w: r.w, h: r.h, offX: l.offX, offY: l.offY, flipX: l.flipX, flipY: l.flipY }];
    }));
  }

  /** Cuts a rectangle (relative to the sprite, 2x px) out of a single-layer sprite, e.g. one quarter of a brick. */
  sub(sp: Sprite, sx: number, sy: number, w: number, h: number): Sprite | null {
    const reg = this.regions.get(sp.frame);
    if (!reg) return null;
    const fk = `${sp.frame}#${sx},${sy},${w},${h}`;
    const t = this.scene.textures.get(reg.tex);
    if (!t.has(fk)) t.add(fk, 0, reg.x + sx, reg.y + sy, w, h);
    return { tex: reg.tex, frame: fk, offX: sp.offX + sx, offY: sp.offY + sy, w, h };
  }

  spriteByLabel(clip: string, label: string): Sprite | null {
    const i = this.indexOf(clip, label);
    return i < 0 ? null : this.sprite(clip, i);
  }

  private region(l: AtlasLayer, fx = false): { tex: string; x: number; y: number; w: number; h: number } {
    const name = SHEET_BY_ID.get(l.sheet);
    if (!name) throw new Error(`Hoja desconocida ${l.sheet}`);
    const s = this.shift[name] ?? { dx: 0, dy: 0 };
    return { tex: `sheet2x:${fx && name === 'mario' ? 'mariofx' : name}`, x: Math.round(l.srcX) + s.dx, y: Math.round(l.srcY) + s.dy, w: Math.round(l.w), h: Math.round(l.h) };
  }

  private single(key: string, l: AtlasLayer, fx = false): Sprite | null {
    if (!SHEET_BY_ID.has(l.sheet)) return null;
    const r = this.region(l, fx); const t = this.scene.textures.get(r.tex);
    const fk = `${key}@${r.x},${r.y}`;
    if (!t.has(fk)) t.add(fk, 0, r.x, r.y, r.w, r.h);
    this.regions.set(fk, { tex: r.tex, x: r.x, y: r.y });
    return { tex: r.tex, frame: fk, offX: l.offX, offY: l.offY, w: r.w, h: r.h };
  }

  private composite(key: string, layers: AtlasLayer[], fx = false): Sprite | null {
    const ls = layers.filter((l) => SHEET_BY_ID.has(l.sheet));
    if (ls.length === 0) return null;
    const x0 = Math.min(...ls.map((l) => l.offX)), y0 = Math.min(...ls.map((l) => l.offY));
    const x1 = Math.max(...ls.map((l) => l.offX + l.w)), y1 = Math.max(...ls.map((l) => l.offY + l.h));
    const w = Math.round(x1 - x0), h = Math.round(y1 - y0);
    const cid = `comp:${key}`;
    if (this.scene.textures.exists(cid)) this.scene.textures.remove(cid);
    const tex = this.scene.textures.createCanvas(cid, w, h)!; const ctx = tex.getContext();
    for (const l of ls) {
      const r = this.region(l, fx); const img = this.scene.textures.get(r.tex).getSourceImage() as HTMLCanvasElement;
      const dx = Math.round(l.offX - x0), dy = Math.round(l.offY - y0);
      if (l.flipX || l.flipY) {
        ctx.save();
        ctx.translate(l.flipX ? dx + r.w : dx, l.flipY ? dy + r.h : dy); ctx.scale(l.flipX ? -1 : 1, l.flipY ? -1 : 1);
        ctx.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
        ctx.restore();
      } else ctx.drawImage(img, r.x, r.y, r.w, r.h, dx, dy, r.w, r.h);
    }
    tex.refresh();
    return { tex: `comp:${key}`, frame: '__BASE', offX: x0, offY: y0, w, h };
  }
}
