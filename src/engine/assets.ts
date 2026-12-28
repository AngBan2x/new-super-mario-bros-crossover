/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CharacterId } from '../types';
import { CHAR_META, resolveSourceSkinNum } from '../data/catalog';
import type { OriginalMusicCatalog } from '../utils/music/musicCatalog';

export interface SpriteLayer {
  name?: string;
  bmpCid: number;
  uv: [number, number, number, number];
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  /** `bounds` means x/y are the transformed AABB top-left; `matrix` means translation. */
  transformOrigin?: 'bounds' | 'matrix';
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
  aRect?: [number, number, number, number];
  layers?: SpriteLayer[];
  subClips?: SubClipRef[];
}

export interface SpriteClipDef {
  labels: Record<string, number>;
  frames: SpriteFrame[];
}

/** Draw one Flash bitmap layer using its actual translate/rotate/scale matrix. */
export function drawSpriteLayer(
  ctx: CanvasRenderingContext2D,
  sheet: CanvasImageSource,
  uv: [number, number, number, number],
  layer: SpriteLayer
): void {
  const [sourceX, sourceY, width, height] = uv;
  const scaleX = layer.scaleX ?? 1;
  const scaleY = layer.scaleY ?? 1;
  if (layer.rotation || scaleX !== 1 || scaleY !== 1) {
    const drawWidth = width * 2;
    const drawHeight = height * 2;
    const radians = (layer.rotation * Math.PI) / 180;
    ctx.save();
    if (layer.transformOrigin === 'bounds') {
      const absCos = Math.abs(Math.cos(radians));
      const absSin = Math.abs(Math.sin(radians));
      const boundsWidth = absCos * drawWidth * Math.abs(scaleX) + absSin * drawHeight * Math.abs(scaleY);
      const boundsHeight = absSin * drawWidth * Math.abs(scaleX) + absCos * drawHeight * Math.abs(scaleY);
      // SkinMask layers store the transformed AABB top-left, not matrix tx/ty.
      ctx.translate(
        Math.round((layer.x + boundsWidth / 2) * 100) / 100,
        Math.round((layer.y + boundsHeight / 2) * 100) / 100
      );
      if (layer.rotation) ctx.rotate(radians);
      if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
      ctx.drawImage(sheet, sourceX, sourceY, width, height, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
    } else {
      // Direct bitmap placements store the actual matrix translation.
      ctx.translate(layer.x, layer.y);
      if (layer.rotation) ctx.rotate(radians);
      if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
      ctx.drawImage(sheet, sourceX, sourceY, width, height, 0, 0, drawWidth, drawHeight);
    }
    ctx.restore();
    return;
  }
  ctx.drawImage(sheet, sourceX, sourceY, width, height, Math.round(layer.x), Math.round(layer.y), width * 2, height * 2);
}

export interface AssetsManifest {
  bmd: Record<string, string>;
  backgrounds: Record<string, string>;
  spritesheetsByCid: Record<string, { url: string; width: number; height: number; sym: string }>;
  gbPalette?: string;
  logo?: string;
  titleLogo?: string;
  allImages?: Record<string, string>;
}

export interface LayerVisibilityOptions {
  hasFeather?: boolean;
  swordExtension?: boolean;
  isWhipping?: boolean;
  isAttacking?: boolean;
}

const RYU_SWORD_FRAMES_1 = new Set([
  'attackStart',
  'attack-2',
  'attack-3',
  'fallAttackStart',
  'fallAttack-2',
  'fallAttack-3',
  'crouchAttackStart',
  'crouchAttack-2',
  'crouchAttack-3',
]);
const RYU_SWORD_FRAMES_2 = new Set([
  'attack-4',
  'attack-5',
  'fallAttack-4',
  'fallAttack-5',
  'crouchAttack-4',
  'crouchAttack-5',
]);
const LINK_SWORD_REMAIN = new Set([
  'attackStart',
  'attack-2',
  'attackEndGround',
  'attackEndJump',
  'attackDownStart',
  'attackDown2',
  'attackDownEnd',
  'attackDwnStart',
  'attackDwn-2',
  'attackDwnEnd',
  'attackUpStart',
  'attackUp2',
  'attackUp-2',
  'attackUpEnd',
  'upThrustEnd',
  'dwnThrustEnd',
]);
const LINK_SHIELD_REMOVE = new Set([
  'attackStart',
  'attackUp2',
  'attackUp-2',
  'attackUpEnd',
  'upThrustStart',
  'raiseArms',
]);
const SIMON_WHIP_REMAIN = new Set([
  'attackStart',
  'attack-2',
  'attackEnd',
  'crouchAttackStart',
  'crouchAttack-2',
  'crouchAttackEnd',
]);
const MARIO_FEATHER_FRAMES = new Set([
  'stand_2', 'standUp_2', 'pipe_2',
  'walk-1_2', 'walk-2_2', 'walk-3_2',
  'walkShoot-1_2', 'walkShoot-2_2', 'walkShoot-3_2',
  'jumpStart_2', 'jumpEnd_2', 'skid_2', 'shoot_2',
  'swimStillStart_2', 'swimStillEnd_2',
  'paddleFastStart_2', 'paddleFast-2_2', 'paddleFast-3_2', 'paddleFast-4_2',
  'paddleFast-5_2', 'paddleFast-6_2', 'paddleFast-7_2', 'paddleFastEnd_2',
  'paddleSlowStart_2', 'paddleSlow-2_2', 'paddleSlow-3_2', 'paddleSlow-4_2',
  'paddleSlow-5_2', 'paddleSlow-6_2', 'paddleSlow-7_2', 'paddleSlow-8_2',
  'paddleSlow-9_2', 'paddleSlowEnd_2',
  'climbStart_2', 'climbEnd_2',
]);
const MEGAMAN_HEAD_REMOVE = new Set(['teleportStart', 'teleport-2', 'teleportEnd']);
const MEGAMAN_ARM_STAY = new Set([
  'stand', 'step', 'shoot', 'throw',
  'walk-0', 'walk-1', 'walk-2', 'walk-3', 'walk-4',
  'walkStart', 'walkEnd',
  'walkShoot-1', 'walkShoot-2', 'walkShoot-3', 'walkShoot-4',
  'walkShootStart', 'walkShootEnd',
  'jumpShoot', 'jumpThrow',
]);

/**
 * Pure AS3 CustomMovieClip.removeObjsFromFrames() parity resolver.
 * Determines which bitmap layers and nested MovieClip subClips must be hidden
 * for a given clip & effective frame label so unused appendages/overlays never leak.
 */
export function resolveVisibleLayersForClip(
  clipName: string,
  frameLabel: string | null | undefined,
  opts: LayerVisibilityOptions = {}
): {
  hiddenLayers: Set<string>;
  hiddenSubClips: Set<string>;
} {
  const hiddenLayers = new Set<string>();
  const hiddenSubClips = new Set<string>();
  // CustomMovieClip.as assigns SkinMask as a DisplayObject.mask; Flash never
  // renders the mask object itself. Keep the mask-only subclip out of the canvas.
  hiddenSubClips.add('SkinMask');
  hiddenSubClips.add('HRect');
  const label = frameLabel || '';

  if (clipName === 'Mario' || clipName === 'Luigi') {
    const showFeather = Boolean(opts.hasFeather) && MARIO_FEATHER_FRAMES.has(label);
    if (!showFeather) {
      hiddenLayers.add('featherStg');
    }
  } else if (clipName === 'Ryu') {
    const ext = Boolean(opts.swordExtension);
    const showSword =
      RYU_SWORD_FRAMES_1.has(label) || (!ext && RYU_SWORD_FRAMES_2.has(label));
    if (!showSword) {
      hiddenLayers.add('swordStg');
    }
    const showWave = ext && RYU_SWORD_FRAMES_1.has(label);
    if (!showWave) {
      hiddenLayers.add('swordWaveStg');
    }
  } else if (clipName === 'Sophia') {
    if (label === 'main' || label === '') {
      hiddenLayers.add('baseSkin');
      hiddenLayers.add('frontWheelSkin');
      hiddenLayers.add('backWheelSkin');
    } else {
      hiddenSubClips.add('SophiaBase');
      hiddenSubClips.add('SophiaFrontWheel');
      hiddenSubClips.add('SophiaBackWheel');
      hiddenSubClips.add('base');
      hiddenSubClips.add('frontWheel');
      hiddenSubClips.add('backWheel');
    }
  } else if (clipName === 'Bill') {
    if (label === 'main' || label === '') {
      hiddenLayers.add('billFullBody');
    } else {
      hiddenSubClips.add('BillLegs');
      hiddenSubClips.add('BillTorso');
    }
  } else if (clipName === 'Link') {
    const showSword =
      (opts.isAttacking ?? true) && LINK_SWORD_REMAIN.has(label);
    if (!showSword) {
      hiddenSubClips.add('LinkSword');
    }
    if (LINK_SHIELD_REMOVE.has(label)) {
      hiddenSubClips.add('LinkShield');
    }
  } else if (clipName === 'Simon') {
    const showWhip =
      (opts.isWhipping ?? true) && SIMON_WHIP_REMAIN.has(label);
    if (!showWhip) {
      hiddenSubClips.add('SimonWhip');
      hiddenSubClips.add('whip');
    }
  } else if (clipName === 'MegaMan') {
    if (MEGAMAN_HEAD_REMOVE.has(label)) {
      hiddenSubClips.add('MegaManHead');
      hiddenSubClips.add('head');
    }
    if (!MEGAMAN_ARM_STAY.has(label)) {
      hiddenSubClips.add('MegaManArm');
      hiddenSubClips.add('arm');
    }
  }

  return { hiddenLayers, hiddenSubClips };
}

export function resolveEffectiveFrameLabel(clip: SpriteClipDef, frame: SpriteFrame): string | null {
  if (frame.label) return frame.label;
  const targetIdx = Math.max(0, clip.frames.indexOf(frame));
  for (let i = targetIdx; i >= 0; i--) {
    if (clip.frames[i]?.label) return clip.frames[i].label;
  }
  return null;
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
const COL_ANIM_FRAME_DELAY = 0xff00ffff;

interface ParsedPaletteTable {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/** Extracts the FLASH palette run exactly as Palette.extractPaletteByColorType(). */
export function extractFlashPaletteColumns(markers: readonly number[]): number[] {
  const flashStart = markers.indexOf(COL_NEW_FLASH);
  if (flashStart < 0) return [];
  const columns: number[] = [];
  for (let column = flashStart; column < markers.length; column++) {
    const marker = markers[column];
    if (column > flashStart && marker !== COL_NEW_ROW && marker !== COL_NEW_FLASH) break;
    columns.push(column);
  }
  return columns;
}

/** Mirrors GraphicsManager.getFrameDelay(): marker plus trailing palette colors until COLOR_END. */
export function getPaletteFrameDelayFromRow(colors: readonly number[]): number | null {
  if (colors[0] !== COL_ANIM_FRAME_DELAY) return null;
  const colorEnd = colors.indexOf(0);
  return Math.max(0, (colorEnd < 0 ? colors.length : colorEnd) - 1);
}

export type AssetLoadStatus = 'idle' | 'loading' | 'ready' | 'missing';

class AssetRegistry {
  public assetsManifest: AssetsManifest | null = null;
  public spritesManifest: Record<string, SpriteClipDef> | null = null;
  public campaignsIndex: CampaignsIndex | null = null;
  public sfxManifest: Record<string, SfxEntry> | null = null;
  public musicCatalog: OriginalMusicCatalog | null = null;

  private musicCatalogPromise: Promise<OriginalMusicCatalog | null> | null = null;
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

  /** Loads the larger music catalog on demand so it does not delay initial game assets. */
  public async ensureMusicCatalogLoaded(): Promise<OriginalMusicCatalog | null> {
    if (this.musicCatalog) return this.musicCatalog;
    if (this.musicCatalogPromise) return this.musicCatalogPromise;

    this.musicCatalogPromise = (async () => {
      try {
        const response = await fetch('/assets/extracted/music-catalog.json');
        if (!response.ok) {
          this.musicCatalogPromise = null;
          return null;
        }
        const catalog = await response.json() as OriginalMusicCatalog;
        if (catalog.schemaVersion !== 1 || !Array.isArray(catalog.games) || !Array.isArray(catalog.resources)) {
          this.musicCatalogPromise = null;
          return null;
        }
        this.musicCatalog = catalog;
        return catalog;
      } catch {
        this.musicCatalogPromise = null;
        return null;
      }
    })();

    return this.musicCatalogPromise;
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

        // Preload core Map000, theme_000, Enemy000, Interface000, palette_000, Mario000, and ExplodingRabbitLogo
        const warmUrls = [
          this.assetsManifest?.bmd?.Map000,
          this.assetsManifest?.bmd?.theme_000,
          this.assetsManifest?.bmd?.Enemy000,
          this.assetsManifest?.bmd?.Interface000,
          this.assetsManifest?.bmd?.palette_000,
          this.assetsManifest?.bmd?.Mario000,
          this.assetsManifest?.bmd?.Ryu000,
          this.assetsManifest?.bmd?.mario_palette,
          this.assetsManifest?.bmd?.link_palette,
          ...Object.entries(this.assetsManifest?.bmd ?? {})
            .filter(([name]) => /^palette_\d{3}$/.test(name))
            .map(([, url]) => url),
          this.assetsManifest?.logo,
          this.assetsManifest?.spritesheetsByCid?.['127']?.url,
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
   * Reads the original LinkEnemyExplosion palette item (Link.IND_CI_LinkEnemyExplosion = 8).
   * The Flash palette sheet stores each palette row in a 24px-wide column.
   * Only rows marked FLASH or NEW_ROW belong to this animation cycle.
   */
  public getLinkEnemyExplosionFlashPaletteColumns(skinNum: number): number[] {
    const table = this.getPalettePixels(this.assetsManifest?.bmd.link_palette);
    if (!table) return [];

    const paletteColumnWidth = 24;
    const numColumns = Math.max(1, Math.round(table.width / paletteColumnWidth));
    const sourceSkinNum = resolveSourceSkinNum('link', skinNum);
    const safeSkinNum = Math.max(0, Math.min(Math.floor(table.height / 100) - 1, sourceSkinNum));
    const paletteY = 8 + 100 * safeSkinNum;
    const markerAt = (column: number) => this.readArgb(table, column * paletteColumnWidth + 2, paletteY);

    const markers = Array.from({ length: numColumns }, (_, column) => markerAt(column));
    return extractFlashPaletteColumns(markers);
  }

  /**
   * GraphicsManager.getFrameDelay(BowserAxe.getPaletteByRow(0)) parity.
   * MapInfo.BowserAxe is palette item 60; the turquoise marker's trailing
   * color count is the number of extra 130ms holds on the start frame.
   */
  public getBowserAxeStartFrameDelay(mapSkin: number): number | null {
    const pad3 = String(Math.max(0, mapSkin)).padStart(3, '0');
    const url = this.assetsManifest?.bmd[`palette_${pad3}`] || this.assetsManifest?.bmd.palette_000;
    const table = this.getPalettePixels(url);
    if (!table) return null;

    const paletteThemeBlockWidth = 68; // 3 * (21 colors + 1 type column) + 2 borders
    const numColumns = Math.max(1, Math.round(table.width / paletteThemeBlockWidth));
    const paletteY = 60; // MapInfo.BowserAxe
    for (let column = 0; column < numColumns; column++) {
      const columnOffset = column === 0 ? 1 : column * paletteThemeBlockWidth + 1;
      const paletteX = columnOffset + 1; // PaletteSheet.TYPE_MAP, first color
      if (this.readArgb(table, paletteX, paletteY) !== COL_ANIM_FRAME_DELAY) continue;

      const colors = Array.from({ length: 21 }, (_, colorColumn) =>
        this.readArgb(table, paletteX + colorColumn, paletteY)
      );
      return getPaletteFrameDelayFromRow(colors) ?? 0;
    }
    return 0;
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
    variantCol: number, // 0 = base, 1 = power/fire/varia, 2+ = charge/star
    paletteItemNum?: number,
    sourcePaletteItemNum?: number,
    sourceVariantCol = 0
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
    const sourceSkinNum = resolveSourceSkinNum(charId, skinNum);
    const safeRow = Math.max(0, Math.min(numRows - 1, sourceSkinNum));
    const safeCol = Math.max(0, Math.min(numCols - 1, variantCol));
    const safeSourceCol = Math.max(0, Math.min(numCols - 1, sourceVariantCol));

    const getX = (col: number) => (col === 0 ? 1 : col * themeBlockWidth + 1) + 1;
    const srcX = getX(safeSourceCol);
    const dstX = getX(safeCol);

    const firstItem = paletteItemNum ?? 1;
    const lastItem = paletteItemNum ?? 15;
    for (let itemNum = firstItem; itemNum <= lastItem; itemNum++) {
      const sourceItem = sourcePaletteItemNum ?? itemNum;
      const srcY = sourceItem + 100 * safeRow;
      const dstY = itemNum + 100 * safeRow;
      const srcMarker = this.readArgb(table, srcX, srcY);
      const dstMarker = this.readArgb(table, dstX, dstY);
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
    const sourceSkinNum = resolveSourceSkinNum(charId, skinNum);
    if (category === 'mario' && (charId === 'mario' || charId === 'luigi')) {
      return bmd[`${meta.bmdPrefix}${pad3(sourceSkinNum)}`] || bmd[`${meta.bmdPrefix}000`];
    }
    if (category === 'megaman' && (charId === 'megaman' || charId === 'bass')) {
      return bmd[`${meta.bmdPrefix}${pad3(sourceSkinNum)}`] || bmd[`${meta.bmdPrefix}000`];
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
      return bmd[`${prefixMap[category]}${pad3(sourceSkinNum)}`] || bmd[`${prefixMap[category]}000`];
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
    charFlashPaletteItem?: number;
    charFlashSourcePaletteItem?: number;
    charFlashSourceVariantCol?: number;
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

    const cacheKey = `${baseUrl}|t${params.themeNum}|s${params.setNum}|v${variantCol}|fp${params.charFlashPaletteItem ?? 0}|fs${params.charFlashSourcePaletteItem ?? 1}|fv${params.charFlashSourceVariantCol ?? 1}|gb${needsGb ? 1 : 0}`;
    const existing = this.recolorCache.get(cacheKey);
    if (existing) return existing;

    let colorMap = new Map<number, [number, number, number]>();
    if (needsCharRecolor) {
      colorMap = params.charFlashPaletteItem === undefined
        ? this.buildCharColorMap(params.charId, params.charSkin, variantCol)
        // Character.defColors row 1 comes from paletteMain item 1, column 1.
        : this.buildCharColorMap(
            params.charId,
            params.charSkin,
            variantCol,
            params.charFlashPaletteItem,
            params.charFlashSourcePaletteItem ?? 1,
            params.charFlashSourceVariantCol ?? 1
          );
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
      charFlashPaletteItem?: number;
      charFlashSourcePaletteItem?: number;
      charFlashSourceVariantCol?: number;
      mapSkin: number;
      enemySkin: number;
      interfaceSkin: number;
      themeNum: number;
      setNum: number;
      gameBoyFilter?: boolean;
      themeTileOffset?: boolean;
      overrideSubClipFrames?: Record<string, string | number>;
      overrideSubClipOffsets?: Record<string, { x?: number; y?: number }>;
      overrideSubClipRotations?: Record<string, number>;
      hiddenSubClips?: string[];
      hasFeather?: boolean;
      swordExtension?: boolean;
      isWhipping?: boolean;
      isAttacking?: boolean;
    }
  ): boolean {
    const clip = this.getClip(clipName);
    const frame = this.getFrame(clipName, labelOrIndex);
    if (!clip || !frame) return false;

    const layers = frame.layers || [];
    const subClips = frame.subClips || [];
    if (layers.length === 0 && subClips.length === 0) return false;

    const effectiveLabel = resolveEffectiveFrameLabel(clip, frame);
    const { hiddenLayers, hiddenSubClips } = resolveVisibleLayersForClip(clipName, effectiveLabel, {
      hasFeather: opts.hasFeather,
      swordExtension: opts.swordExtension,
      isWhipping: opts.isWhipping,
      isAttacking: opts.isAttacking,
    });
    if (opts.hiddenSubClips) {
      for (const h of opts.hiddenSubClips) hiddenSubClips.add(h);
    }

    ctx.save();
    ctx.translate(Math.round(worldX), Math.round(worldY));
    // Flash composes a DisplayObject transform as translate * rotate * scale.
    // Canvas calls post-multiply, so rotation must be applied before scale;
    // the previous order mirrored rotated shots vertically when facing left.
    if (opts.rotationDeg) ctx.rotate((opts.rotationDeg * Math.PI) / 180);
    const sx = (opts.facing ?? 1) * (opts.scaleX ?? 1);
    const sy = opts.scaleY ?? 1;
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    if (opts.alpha !== undefined && opts.alpha < 1) ctx.globalAlpha *= opts.alpha;

    let drewAny = false;

    // Draw direct layers
    for (const layer of layers) {
      if (layer.name && hiddenLayers.has(layer.name)) continue;

      const sheet = this.getStyledSheet({
        bmpCid: layer.bmpCid,
        charId: opts.charId,
        charSkin: opts.charSkin,
        charVariantCol: opts.charVariantCol,
        charFlashPaletteItem: opts.charFlashPaletteItem,
        charFlashSourcePaletteItem: opts.charFlashSourcePaletteItem,
        charFlashSourceVariantCol: opts.charFlashSourceVariantCol,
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

      drawSpriteLayer(ctx, sheet, [ux, uy, uw, uh], layer);
      drewAny = true;
    }

    // Draw nested subClips (e.g. BillTorso + BillLegs, Sophia wheels + base, MegaMan head + arm)
    for (const sc of subClips) {
      if (hiddenSubClips.has(sc.clip) || (sc.name && hiddenSubClips.has(sc.name))) {
        continue;
      }
      const targetFrame = opts.overrideSubClipFrames?.[sc.clip] ?? opts.overrideSubClipFrames?.[sc.name || ''] ?? 0;
      const offset = opts.overrideSubClipOffsets?.[sc.clip] ?? opts.overrideSubClipOffsets?.[sc.name || ''];
      const rotation = opts.overrideSubClipRotations?.[sc.clip] ?? opts.overrideSubClipRotations?.[sc.name || ''] ?? sc.rotation;
      const ok = this.drawClipFrame(ctx, sc.clip, targetFrame, sc.x + (offset?.x ?? 0), sc.y + (offset?.y ?? 0), {
        ...opts,
        overrideSubClipOffsets: undefined,
        overrideSubClipRotations: undefined,
        hiddenSubClips: undefined, // parent visibility set does not hide child internal layers
        facing: 1, // parent already flipped
        scaleX: sc.scaleX,
        scaleY: sc.scaleY,
        rotationDeg: rotation,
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
