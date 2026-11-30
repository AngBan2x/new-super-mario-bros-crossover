/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CharacterId } from '../types';
import { CHAR_META } from '../data/catalog';

export interface SpriteLayer {
  name?: string;
  bmpCid: number;
  uv: [number, number, number, number];
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
}

export interface SubClipRef {
  name?: string;
  clip: string;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
}

export interface SpriteFrame {
  frame: number;
  label: string | null;
  hRect?: [number, number, number, number];
  hRect2?: [number, number, number, number];
  layers?: SpriteLayer[];
  subClips?: SubClipRef[];
}

export interface SpriteClipDef {
  labels: Record<string, number>;
  frames: SpriteFrame[];
}

export interface AssetsManifest {
  bmd: Record<string, string>;
  backgrounds: Record<string, string>;
  spritesheetsByCid: Record<string, { url: string; width: number; height: number; sym: string }>;
  gbPalette?: string;
  allImages?: Record<string, string>;
}

export interface SfxEntry {
  url: string;
  format: string;
  sampleRate: number;
  samples: number;
}

export interface CampaignLevelIndexItem {
  id: string;
  time: number;
  mainArea: string;
  hwArea: string;
  lockedCp: boolean;
  areas: Array<{
    id: string;
    type: string;
    music: string;
    width: number;
    height: number;
  }>;
}

export type CampaignsIndex = Record<string, CampaignLevelIndexItem[]>;

const CID_TO_CATEGORY: Record<number, 'samus' | 'megaman' | 'link' | 'enemy' | 'ryu' | 'sophia' | 'map' | 'interface' | 'simon' | 'theme' | 'mario' | 'bill'> = {
  83: 'samus',
  86: 'megaman',
  89: 'link',
  92: 'enemy',
  95: 'ryu',
  103: 'sophia',
  106: 'map',
  127: 'interface',
  143: 'simon',
  163: 'theme',
  188: 'mario',
  218: 'bill',
};

// Palette marker colors from AS3 Palette.as
const COL_STANDARD_PALETTE = 0xffff00ff;
const COL_NEW_REGULAR = 0xffffff00;
const COL_NEW_ROW = 0xffff0000;
const COL_NEW_FLASH = 0xff00ff00;

interface ParsedPaletteTable {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export type AssetLoadStatus = 'idle' | 'loading' | 'ready' | 'missing';

class AssetRegistry {
  public assetsManifest: AssetsManifest | null = null;
  public spritesManifest: Record<string, SpriteClipDef> | null = null;
  public campaignsIndex: CampaignsIndex | null = null;
  public sfxManifest: Record<string, SfxEntry> | null = null;

  private loaded = false;
  private status: AssetLoadStatus = 'idle';
  private errorReason: string | null = null;
  private loadingPromise: Promise<void> | null = null;
  private listeners = new Set<() => void>();

  private imageCache = new Map<string, HTMLImageElement>();
  private imagePromises = new Map<string, Promise<HTMLImageElement | null>>();
  private palettePixels = new Map<string, ParsedPaletteTable>();
  private recolorCache = new Map<string, HTMLCanvasElement>();

  public isReady(): boolean {
    return this.loaded;
  }

  public getStatus(): AssetLoadStatus {
    return this.status;
  }

  public getErrorReason(): string | null {
    return this.errorReason;
  }

  public subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private notify(): void {
    this.listeners.forEach((cb) => cb());
  }

  public async retryLoad(): Promise<void> {
    this.loaded = false;
    this.loadingPromise = null;
    this.status = 'idle';
    this.errorReason = null;
    await this.ensureLoaded();
  }

  public async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    if (this.loadingPromise) return this.loadingPromise;

    this.status = 'loading';
    this.errorReason = null;
    this.notify();

    this.loadingPromise = (async () => {
      try {
        const urls = [
          '/assets/extracted/assets-manifest.json',
          '/assets/extracted/sprites-manifest.json',
          '/assets/extracted/campaigns-index.json',
          '/assets/extracted/sfx-manifest.json',
        ];
        const responses = await Promise.all(urls.map((u) => fetch(u)));
        const missingIdx = responses.findIndex((r) => !r.ok);
        if (missingIdx >= 0) {
          throw new Error(`Missing extracted manifest (${responses[missingIdx].status}): ${urls[missingIdx]}`);
        }

        const [amJson, smJson, ciJson, sfxJson] = await Promise.all(
          responses.map((r) => r.json())
        );

        this.assetsManifest = amJson;
        this.spritesManifest = smJson;
        this.campaignsIndex = ciJson;
        this.sfxManifest = sfxJson;
        this.loaded = true;
        this.status = 'ready';

        // Preload core Map000, theme_000, Enemy000, Interface000, palette_000 and Mario000
        const warmUrls = [
          this.assetsManifest?.bmd?.Map000,
          this.assetsManifest?.bmd?.theme_000,
          this.assetsManifest?.bmd?.Enemy000,
          this.assetsManifest?.bmd?.Interface000,
          this.assetsManifest?.bmd?.palette_000,
          this.assetsManifest?.bmd?.Mario000,
          this.assetsManifest?.bmd?.mario_palette,
        ].filter(Boolean) as string[];
        await Promise.all(warmUrls.map((u) => this.loadImage(u)));
        this.notify();
      } catch (err) {
        this.loaded = false;
        this.status = 'missing';
        this.loadingPromise = null;
        this.errorReason = err instanceof Error ? err.message : 'Extracted SMBC assets were not found.';
        this.notify();
      }
    })();

    return this.loadingPromise;
  }

  public loadImage(url: string): Promise<HTMLImageElement | null> {
    const existing = this.imageCache.get(url);
    if (existing) return Promise.resolve(existing);

    const pending = this.imagePromises.get(url);
    if (pending) return pending;

    const p = new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth > 0) {
          this.imageCache.set(url, img);
          this.notify();
          resolve(img);
        } else {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
    this.imagePromises.set(url, p);
    return p;
  }

  public getImageSync(url: string | undefined): HTMLImageElement | null {
    if (!url) return null;
    const cached = this.imageCache.get(url);
    if (cached) return cached;
    void this.loadImage(url);
    return null;
  }

  private getPalettePixels(url: string | undefined): ParsedPaletteTable | null {
    if (!url) return null;
    const cached = this.palettePixels.get(url);
    if (cached) return cached;
    const img = this.getImageSync(url);
    if (!img) return null;
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const parsed = { width: canvas.width, height: canvas.height, data };
    this.palettePixels.set(url, parsed);
    return parsed;
  }

  private readArgb(table: ParsedPaletteTable, x: number, y: number): number {
    if (x < 0 || y < 0 || x >= table.width || y >= table.height) return 0;
    const i = (y * table.width + x) * 4;
    const a = table.data[i + 3];
    if (a === 0) return 0;
    return ((a << 24) | (table.data[i] << 16) | (table.data[i + 1] << 8) | table.data[i + 2]) >>> 0;
  }

  /**
   * Build an exact color replacement map (rgb32 -> [r,g,b]) from an extracted SMBC palette sheet.
   */
  private buildMainColorMap(
    paletteSkinNum: number,
    themeType: 0 | 1 | 2, // 0=MAP, 1=ENEMY, 2=INTERFACE
    themeCol: number, // 0-indexed column (theme - 1)
    setRow: number // 0-indexed row
  ): Map<number, [number, number, number]> {
    const out = new Map<number, [number, number, number]>();
    if (!this.assetsManifest) return out;
    const pad3 = String(paletteSkinNum).padStart(3, '0');
    const url = this.assetsManifest.bmd[`palette_${pad3}`] || this.assetsManifest.bmd.palette_000;
    const table = this.getPalettePixels(url);
    if (!table) return out;

    const TYPE_WIDTH = 21;
    const TYPE_COL_WIDTH = 1;
    const THEME_BORDER = 1;
    const NUM_TYPES = 3;
    const SET_HEIGHT = 99;
    const SPACE_BTW_SETS = 1;
    const themeBlockWidth = NUM_TYPES * TYPE_WIDTH + NUM_TYPES * TYPE_COL_WIDTH + THEME_BORDER * 2;
    const numCols = Math.max(1, Math.round(table.width / themeBlockWidth));
    const numRows = Math.max(1, Math.round(table.height / (SET_HEIGHT + SPACE_BTW_SETS)));

    const safeCol = Math.max(0, Math.min(numCols - 1, themeCol));
    const safeRow = Math.max(0, Math.min(numRows - 1, setRow));

    const getX = (col: number) => {
      const colOfs = col === 0 ? 1 : col * themeBlockWidth + 1;
      const typeOfs = themeType * TYPE_WIDTH + (themeType * TYPE_COL_WIDTH + 1);
      return colOfs + typeOfs;
    };

    const srcX = getX(0);
    const dstX = getX(safeCol);

    const startItem = themeType === 0 ? 40 : 1;
    for (let itemNum = startItem; itemNum <= 85; itemNum++) {
      const srcY = itemNum; // row 0 standard
      const dstY = itemNum + (SET_HEIGHT + SPACE_BTW_SETS) * safeRow;
      const srcMarker = this.readArgb(table, srcX, srcY);
      const dstMarker = this.readArgb(table, dstX, dstY);
      if (srcMarker === 0 || dstMarker === 0) continue;
      if (dstMarker !== COL_NEW_ROW && dstMarker !== COL_NEW_REGULAR && dstMarker !== COL_NEW_FLASH) {
        continue;
      }
      for (let i = 1; i < TYPE_WIDTH; i++) {
        const inCol = this.readArgb(table, srcX + i, srcY);
        const outCol = this.readArgb(table, dstX + i, dstY);
        if (inCol === 0 || outCol === 0) break;
        if (inCol !== outCol) {
          out.set(inCol & 0xffffff, [(outCol >> 16) & 255, (outCol >> 8) & 255, outCol & 255]);
        }
      }
    }
    return out;
  }

  private buildCharColorMap(
    charId: CharacterId,
    skinNum: number,
    variantCol: number // 0 = base, 1 = power/fire/varia, 2+ = charge/star
  ): Map<number, [number, number, number]> {
    const out = new Map<number, [number, number, number]>();
    if (!this.assetsManifest || variantCol <= 0) return out;

    const palName =
      charId === 'megaman'
        ? 'megaMan_palette'
        : `${charId}_palette`;
    const url = this.assetsManifest.bmd[palName];
    const table = this.getPalettePixels(url);
    if (!table) return out;

    const TYPE_WIDTH = 21;
    const TYPE_COL_WIDTH = 1;
    const THEME_BORDER = 1;
    const themeBlockWidth = TYPE_WIDTH + TYPE_COL_WIDTH + THEME_BORDER * 2;
    const numCols = Math.max(1, Math.round(table.width / themeBlockWidth));
    const numRows = Math.max(1, Math.round(table.height / 100));
    const safeRow = Math.max(0, Math.min(numRows - 1, skinNum));
    const safeCol = Math.max(0, Math.min(numCols - 1, variantCol));

    const getX = (col: number) => (col === 0 ? 1 : col * themeBlockWidth + 1) + 1;
    const srcX = getX(0);
    const dstX = getX(safeCol);

    for (let itemNum = 1; itemNum <= 15; itemNum++) {
      const y = itemNum + 100 * safeRow;
      const srcMarker = this.readArgb(table, srcX, y);
      const dstMarker = this.readArgb(table, dstX, y);
      if (srcMarker === 0 || dstMarker === 0) continue;
      if (
        dstMarker !== COL_NEW_ROW &&
        dstMarker !== COL_NEW_REGULAR &&
        dstMarker !== COL_NEW_FLASH &&
        dstMarker !== COL_STANDARD_PALETTE
      ) {
        continue;
      }
      for (let i = 1; i < TYPE_WIDTH; i++) {
        const inCol = this.readArgb(table, srcX + i, y);
        const outCol = this.readArgb(table, dstX + i, y);
        if (inCol === 0 || outCol === 0) break;
        if (inCol !== outCol) {
          out.set(inCol & 0xffffff, [(outCol >> 16) & 255, (outCol >> 8) & 255, outCol & 255]);
        }
      }
    }
    return out;
  }

  public getSheetUrlForCategory(
    category: string,
    charId: CharacterId,
    skinNum: number,
    mapSkin: number,
    enemySkin: number,
    interfaceSkin: number,
    defaultCid: number
  ): string | undefined {
    const bmd = this.assetsManifest?.bmd;
    if (!bmd) return this.assetsManifest?.spritesheetsByCid[String(defaultCid)]?.url;

    const pad3 = (n: number) => String(Math.max(0, n)).padStart(3, '0');

    if (category === 'map') {
      return bmd[`Map${pad3(mapSkin)}`] || bmd.Map000;
    }
    if (category === 'theme') {
      return bmd[`theme_${pad3(mapSkin)}`] || bmd.theme_000;
    }
    if (category === 'enemy') {
      const es = enemySkin < 0 ? mapSkin : enemySkin;
      return bmd[`Enemy${pad3(es)}`] || bmd.Enemy000;
    }
    if (category === 'interface') {
      const is = interfaceSkin < 0 ? mapSkin : interfaceSkin;
      return bmd[`Interface${pad3(is)}`] || bmd.Interface000;
    }

    // Character sheets
    const meta = CHAR_META[charId];
    if (category === 'mario' && (charId === 'mario' || charId === 'luigi')) {
      return bmd[`${meta.bmdPrefix}${pad3(skinNum)}`] || bmd[`${meta.bmdPrefix}000`];
    }
    if (category === 'megaman' && (charId === 'megaman' || charId === 'bass')) {
      return bmd[`${meta.bmdPrefix}${pad3(skinNum)}`] || bmd[`${meta.bmdPrefix}000`];
    }
    const prefixMap: Record<string, string> = {
      samus: 'Samus',
      link: 'Link',
      ryu: 'Ryu',
      sophia: 'Sophia',
      simon: 'Simon',
      bill: 'Bill',
    };
    if (prefixMap[category]) {
      return bmd[`${prefixMap[category]}${pad3(skinNum)}`] || bmd[`${prefixMap[category]}000`];
    }
    return this.assetsManifest?.spritesheetsByCid[String(defaultCid)]?.url;
  }

  /**
   * Returns a recolored offscreen canvas for the requested sheet & palette state,
   * or the raw HTMLImageElement when no recoloring is active yet.
   */
  public getStyledSheet(params: {
    bmpCid: number;
    charId: CharacterId;
    charSkin: number;
    charVariantCol?: number;
    mapSkin: number;
    enemySkin: number;
    interfaceSkin: number;
    themeNum: number;
    setNum: number;
    gameBoyFilter?: boolean;
  }): HTMLImageElement | HTMLCanvasElement | null {
    const category = CID_TO_CATEGORY[params.bmpCid];
    const baseUrl = category
      ? this.getSheetUrlForCategory(
          category,
          params.charId,
          params.charSkin,
          params.mapSkin,
          params.enemySkin,
          params.interfaceSkin,
          params.bmpCid
        )
      : this.assetsManifest?.spritesheetsByCid[String(params.bmpCid)]?.url;

    const img = this.getImageSync(baseUrl);
    if (!img || !baseUrl) return null;

    const isChar =
      category === 'mario' ||
      category === 'megaman' ||
      category === 'link' ||
      category === 'samus' ||
      category === 'simon' ||
      category === 'bill' ||
      category === 'ryu' ||
      category === 'sophia';

    const variantCol = params.charVariantCol || 0;
    const needsMainRecolor =
      (category === 'map' || category === 'enemy' || category === 'interface') &&
      (params.themeNum > 1 || params.setNum > 1);
    const needsCharRecolor = isChar && variantCol > 0;
    const needsGb = Boolean(params.gameBoyFilter);

    if (!needsMainRecolor && !needsCharRecolor && !needsGb) {
      return img;
    }

    const cacheKey = `${baseUrl}|t${params.themeNum}|s${params.setNum}|v${variantCol}|gb${needsGb ? 1 : 0}`;
    const existing = this.recolorCache.get(cacheKey);
    if (existing) return existing;

    let colorMap = new Map<number, [number, number, number]>();
    if (needsCharRecolor) {
      colorMap = this.buildCharColorMap(params.charId, params.charSkin, variantCol);
    } else if (needsMainRecolor) {
      const effectiveSkin =
        category === 'enemy' && params.enemySkin >= 0
          ? params.enemySkin
          : category === 'interface' && params.interfaceSkin >= 0
            ? params.interfaceSkin
            : params.mapSkin;
      const tType = category === 'enemy' ? 1 : category === 'interface' ? 2 : 0;
      // Only create cache entry once palette image is loaded
      const pad3 = String(effectiveSkin).padStart(3, '0');
      const palUrl = this.assetsManifest?.bmd[`palette_${pad3}`] || this.assetsManifest?.bmd.palette_000;
      if (!this.getImageSync(palUrl)) return img;
      colorMap = this.buildMainColorMap(effectiveSkin, tType, params.themeNum - 1, Math.max(0, params.setNum - 1));
    }

    if (colorMap.size === 0 && !needsGb) {
      return img;
    }

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;

    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      const key = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
      const rep = colorMap.get(key);
      if (rep) {
        d[i] = rep[0];
        d[i + 1] = rep[1];
        d[i + 2] = rep[2];
      }
      if (needsGb) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        if (lum < 64) {
          d[i] = 15;
          d[i + 1] = 56;
          d[i + 2] = 15;
        } else if (lum < 128) {
          d[i] = 48;
          d[i + 1] = 98;
          d[i + 2] = 48;
        } else if (lum < 192) {
          d[i] = 139;
          d[i + 1] = 172;
          d[i + 2] = 15;
        } else {
          d[i] = 202;
          d[i + 1] = 220;
          d[i + 2] = 159;
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
    // Keep cache bounded
    if (this.recolorCache.size > 160) {
      const firstKey = this.recolorCache.keys().next().value;
      if (firstKey) this.recolorCache.delete(firstKey);
    }
    this.recolorCache.set(cacheKey, canvas);
    return canvas;
  }

  public getClip(clipName: string): SpriteClipDef | null {
    return this.spritesManifest?.[clipName] || null;
  }

  public getFrame(clipName: string, labelOrIndex: string | number): SpriteFrame | null {
    const clip = this.getClip(clipName);
    if (!clip || clip.frames.length === 0) return null;
    if (typeof labelOrIndex === 'number') {
      const idx = Math.max(0, Math.min(clip.frames.length - 1, labelOrIndex));
      return clip.frames[idx];
    }
    const frameNum = clip.labels[labelOrIndex];
    if (frameNum !== undefined) {
      return clip.frames[Math.max(0, Math.min(clip.frames.length - 1, frameNum - 1))];
    }
    // Partial prefix match fallback
    for (const [k, f] of Object.entries(clip.labels)) {
      if (k.startsWith(labelOrIndex)) {
        return clip.frames[Math.max(0, Math.min(clip.frames.length - 1, f - 1))];
      }
    }
    return clip.frames[0];
  }

  /**
   * Draw an AS3 MovieClip frame anchored at `(worldX, worldY)` with 2x native scaling.
   */
  public drawClipFrame(
    ctx: CanvasRenderingContext2D,
    clipName: string,
    labelOrIndex: string | number,
    worldX: number,
    worldY: number,
    opts: {
      facing?: 1 | -1;
      scaleX?: number;
      scaleY?: number;
      rotationDeg?: number;
      alpha?: number;
      charId: CharacterId;
      charSkin: number;
      charVariantCol?: number;
      mapSkin: number;
      enemySkin: number;
      interfaceSkin: number;
      themeNum: number;
      setNum: number;
      gameBoyFilter?: boolean;
      themeTileOffset?: boolean;
      overrideSubClipFrames?: Record<string, string | number>;
      hiddenSubClips?: string[];
    }
  ): boolean {
    const frame = this.getFrame(clipName, labelOrIndex);
    if (!frame) return false;

    const layers = frame.layers || [];
    const subClips = frame.subClips || [];
    if (layers.length === 0 && subClips.length === 0) return false;

    ctx.save();
    ctx.translate(Math.round(worldX), Math.round(worldY));
    const sx = (opts.facing ?? 1) * (opts.scaleX ?? 1);
    const sy = opts.scaleY ?? 1;
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    if (opts.rotationDeg) ctx.rotate((opts.rotationDeg * Math.PI) / 180);
    if (opts.alpha !== undefined && opts.alpha < 1) ctx.globalAlpha *= opts.alpha;

    let drewAny = false;

    // Draw direct layers
    for (const layer of layers) {
      const sheet = this.getStyledSheet({
        bmpCid: layer.bmpCid,
        charId: opts.charId,
        charSkin: opts.charSkin,
        charVariantCol: opts.charVariantCol,
        mapSkin: opts.mapSkin,
        enemySkin: opts.enemySkin,
        interfaceSkin: opts.interfaceSkin,
        themeNum: opts.themeNum,
        setNum: opts.setNum,
        gameBoyFilter: opts.gameBoyFilter,
      });
      if (!sheet) continue;

      const sheetW = sheet instanceof HTMLImageElement ? sheet.naturalWidth : sheet.width;
      const sheetH = sheet instanceof HTMLImageElement ? sheet.naturalHeight : sheet.height;

      let [ux, uy, uw, uh] = layer.uv;

      // For GroundTheme / SceneryTheme (cid 163), apply theme offset inside theme_NNN.png when within theme 1
      if (opts.themeTileOffset && layer.bmpCid === 163 && opts.themeNum > 1) {
        const colIdx = (opts.themeNum - 1) % 4;
        const rowIdx = Math.floor((opts.themeNum - 1) / 4);
        const candX = ux + colIdx * 221;
        const candY = uy + rowIdx * 238;
        if (candX + uw <= sheetW && candY + uh <= sheetH) {
          ux = candX;
          uy = candY;
        }
      }

      if (ux < 0 || uy < 0 || ux + uw > sheetW || uy + uh > sheetH) continue;

      const dw = uw * 2 * (layer.scaleX ?? 1);
      const dh = uh * 2 * (layer.scaleY ?? 1);

      if (layer.rotation) {
        ctx.save();
        ctx.translate(layer.x, layer.y);
        ctx.rotate((layer.rotation * Math.PI) / 180);
        ctx.drawImage(sheet, ux, uy, uw, uh, 0, 0, dw, dh);
        ctx.restore();
      } else {
        ctx.drawImage(sheet, ux, uy, uw, uh, Math.round(layer.x), Math.round(layer.y), dw, dh);
      }
      drewAny = true;
    }

    // Draw nested subClips (e.g. BillTorso + BillLegs, Sophia wheels + base, MegaMan head + arm)
    for (const sc of subClips) {
      if (opts.hiddenSubClips && (opts.hiddenSubClips.includes(sc.clip) || (sc.name && opts.hiddenSubClips.includes(sc.name)))) {
        continue;
      }
      const targetFrame = opts.overrideSubClipFrames?.[sc.clip] ?? opts.overrideSubClipFrames?.[sc.name || ''] ?? 0;
      const ok = this.drawClipFrame(ctx, sc.clip, targetFrame, sc.x, sc.y, {
        ...opts,
        facing: 1, // parent already flipped
        scaleX: sc.scaleX,
        scaleY: sc.scaleY,
        rotationDeg: sc.rotation,
      });
      if (ok) drewAny = true;
    }

    ctx.restore();
    return drewAny;
  }

  /** Find best matching background URLs from assetsManifest.backgrounds (`bg_SSS_TT_NN_LL`). */
  public getBackgroundLayerUrls(skinNum: number, themeNum: number, setNum: number): string[] {
    const bgs = this.assetsManifest?.backgrounds;
    if (!bgs) return [];

    const pad3 = String(skinNum).padStart(3, '0');
    const pad2T = String(themeNum).padStart(2, '0');
    const pad2S = String(setNum).padStart(2, '0');

    const tryPrefix = (s: string, t: string, st: string): string[] => {
      const found: string[] = [];
      for (let l = 0; l <= 3; l++) {
        const key = `bg_${s}_${t}_${st}_${String(l).padStart(2, '0')}`;
        if (bgs[key]) found.push(bgs[key]);
      }
      return found;
    };

    let urls = tryPrefix(pad3, pad2T, pad2S);
    if (urls.length === 0) urls = tryPrefix(pad3, pad2T, '01');
    if (urls.length === 0) urls = tryPrefix(pad3, '01', '01');
    return urls;
  }
}

export const assets = new AssetRegistry();
