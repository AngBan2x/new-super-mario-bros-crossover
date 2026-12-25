/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CharacterId } from '../types';
import { CHAR_META } from '../data/catalog';
import { decodePngRgba, DecodedRgbaImage, rgbaToCanvas } from './pngDecode';
import {
  applyGameBoyPaletteToBuffer,
  applyIcePaletteToBuffer,
  buildCharWorkingBuffer,
  buildMainWorkingBuffer,
  buildThemeWorkingBuffer,
  CharFlashSpec,
  ParsedPaletteSheet,
  parsePaletteSheet,
} from './paletteSheet';
import { ResolvedBackgroundLayer, resolveAreaVisualLayers } from './backgrounds';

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

export interface ModMetadata {
  sourceArchive: string;
  detectedVersion: string;
  isModArchive: boolean;
  xmlSources: Record<string, string>;
  bmdSkinIndices: Record<string, number[]>;
  sfxCount: number;
  musicCount: number;
  clipCount: number;
}

export interface AssetsManifest {
  bmd: Record<string, string>;
  backgrounds: Record<string, string>;
  spritesheetsByCid: Record<string, { url: string; width: number; height: number; sym: string }>;
  gbPalette?: string;
  logo?: string;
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
  // renders the mask object itself. Keep mask-only subclips and layers out of the canvas.
  hiddenSubClips.add('SkinMask');
  hiddenSubClips.add('HRect');
  if (clipName === 'HammerBro') {
    hiddenLayers.add('skinMask2');
  }
  const label = frameLabel || '';

  if (clipName === 'Mario' || clipName === 'Luigi') {
    const showFeather = Boolean(opts.hasFeather) && MARIO_FEATHER_FRAMES.has(label);
    if (!showFeather) {
      hiddenLayers.add('featherStg');
    }
  } else if (clipName === 'Ryu') {
    const ext = Boolean(opts.swordExtension);
    const showSword =
      RYU_SWORD_FRAMES_1.has(label) || (ext && RYU_SWORD_FRAMES_2.has(label));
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

export interface MusicEntry {
  url: string;
  format: string;
  symbol: string;
  bytes: number;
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

export type AssetLoadStatus = 'idle' | 'loading' | 'ready' | 'missing';

class AssetRegistry {
  public assetsManifest: AssetsManifest | null = null;
  public spritesManifest: Record<string, SpriteClipDef> | null = null;
  public campaignsIndex: CampaignsIndex | null = null;
  public sfxManifest: Record<string, SfxEntry> | null = null;
  public musicManifest: Record<string, MusicEntry> | null = null;
  public modMetadata: ModMetadata | null = null;

  private loaded = false;
  private status: AssetLoadStatus = 'idle';
  private errorReason: string | null = null;
  private loadingPromise: Promise<void> | null = null;
  private listeners = new Set<() => void>();

  private imageCache = new Map<string, HTMLImageElement>();
  private imagePromises = new Map<string, Promise<HTMLImageElement | null>>();
  private decodedPngCache = new Map<string, DecodedRgbaImage>();
  private decodedPngPromises = new Map<string, Promise<DecodedRgbaImage | null>>();
  private parsedPaletteCache = new Map<string, ParsedPaletteSheet>();
  private recolorCache = new Map<string, HTMLCanvasElement>();
  private emptyFrameCache = new Map<string, boolean>();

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
        const musicJson = await fetch('/assets/extracted/music-manifest.json')
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
        const modJson = await fetch('/assets/extracted/mod-metadata.json')
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);

        this.assetsManifest = amJson;
        this.spritesManifest = smJson;
        this.campaignsIndex = ciJson;
        this.sfxManifest = sfxJson;
        this.musicManifest = musicJson;
        this.modMetadata = modJson;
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
          this.assetsManifest?.bmd?.mario_palette,
          this.assetsManifest?.logo,
          this.assetsManifest?.spritesheetsByCid?.['127']?.url,
          this.assetsManifest?.allImages?.['com.smbc.graphics.BackgroundInfo_rep_003_castle'],
          this.assetsManifest?.allImages?.['com.smbc.graphics.BackgroundInfo_rep_004_castle'],
        ].filter(Boolean) as string[];
        const rawWarmUrls = [
          this.assetsManifest?.bmd?.Map000,
          this.assetsManifest?.bmd?.theme_000,
          this.assetsManifest?.bmd?.Enemy000,
          this.assetsManifest?.bmd?.Interface000,
          this.assetsManifest?.bmd?.palette_000,
          this.assetsManifest?.bmd?.Mario000,
          this.assetsManifest?.bmd?.mario_palette,
          this.assetsManifest?.gbPalette,
          this.assetsManifest?.allImages?.['com.smbc.graphics.BackgroundInfo_rep_003_castle'],
          this.assetsManifest?.allImages?.['com.smbc.graphics.BackgroundInfo_rep_004_castle'],
        ].filter(Boolean) as string[];
        await Promise.all([
          ...warmUrls.map((u) => this.loadImage(u)),
          ...rawWarmUrls.map((u) => this.loadDecodedPng(u)),
        ]);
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

  public loadDecodedPng(url: string): Promise<DecodedRgbaImage | null> {
    const existing = this.decodedPngCache.get(url);
    if (existing) return Promise.resolve(existing);

    const pending = this.decodedPngPromises.get(url);
    if (pending) return pending;

    const p = (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        const buf = await res.arrayBuffer();
        const decoded = decodePngRgba(new Uint8Array(buf));
        this.decodedPngCache.set(url, decoded);
        this.notify();
        return decoded;
      } catch {
        return null;
      }
    })();
    this.decodedPngPromises.set(url, p);
    return p;
  }

  public getDecodedPngSync(url: string | undefined): DecodedRgbaImage | null {
    if (!url) return null;
    const cached = this.decodedPngCache.get(url);
    if (cached) return cached;
    void this.loadDecodedPng(url);
    return null;
  }

  public getInterfaceUrl(interfaceSkin: number): string | undefined {
    const bmd = this.assetsManifest?.bmd;
    if (!bmd) return this.assetsManifest?.spritesheetsByCid?.['127']?.url;
    const pad3 = String(Math.max(0, interfaceSkin)).padStart(3, '0');
    return bmd[`Interface${pad3}`] || bmd.Interface000;
  }

  public getRawInterfacePngSync(interfaceSkin: number): DecodedRgbaImage | null {
    return this.getDecodedPngSync(this.getInterfaceUrl(interfaceSkin));
  }

  public getParsedMainPaletteSync(skinNum: number): ParsedPaletteSheet | null {
    const bmd = this.assetsManifest?.bmd;
    if (!bmd) return null;
    const pad3 = String(Math.max(0, skinNum)).padStart(3, '0');
    const url = bmd[`palette_${pad3}`] || bmd.palette_000;
    return this.getParsedPalette(url, true);
  }

  public preloadInterfaceSkin(interfaceSkin: number): Promise<void> {
    const bmd = this.assetsManifest?.bmd;
    if (!bmd) return Promise.resolve();
    const pad3 = String(Math.max(0, interfaceSkin)).padStart(3, '0');
    const iUrl = bmd[`Interface${pad3}`] || bmd.Interface000;
    const pUrl = bmd[`palette_${pad3}`] || bmd.palette_000;
    const jobs: Array<Promise<unknown>> = [];
    if (iUrl) {
      jobs.push(this.loadImage(iUrl), this.loadDecodedPng(iUrl));
    }
    if (pUrl) {
      jobs.push(this.loadDecodedPng(pUrl));
    }
    return Promise.all(jobs).then(() => undefined);
  }

  public preloadMapSkin(mapSkin: number): Promise<void> {
    const bmd = this.assetsManifest?.bmd;
    if (!bmd) return Promise.resolve();
    const pad3 = String(Math.max(0, mapSkin)).padStart(3, '0');
    const urls = [
      bmd[`Map${pad3}`],
      bmd[`theme_${pad3}`],
      bmd[`palette_${pad3}`],
    ];
    if (mapSkin === 3) {
      urls.push(this.assetsManifest?.allImages?.['com.smbc.graphics.BackgroundInfo_rep_003_castle']);
    } else if (mapSkin === 4) {
      urls.push(this.assetsManifest?.allImages?.['com.smbc.graphics.BackgroundInfo_rep_004_castle']);
    }
    const jobs: Array<Promise<unknown>> = [];
    for (const url of urls) {
      if (url) {
        jobs.push(this.loadImage(url), this.loadDecodedPng(url));
      }
    }
    return Promise.all(jobs).then(() => undefined);
  }

  public preloadEnemySkin(enemySkin: number): Promise<void> {
    const bmd = this.assetsManifest?.bmd;
    if (!bmd) return Promise.resolve();
    const es = enemySkin === 11 ? 1 : Math.max(0, enemySkin);
    const pad3 = String(es).padStart(3, '0');
    const jobs: Array<Promise<unknown>> = [];
    for (const url of [bmd[`Enemy${pad3}`], bmd[`palette_${pad3}`]]) {
      if (url) {
        jobs.push(this.loadImage(url), this.loadDecodedPng(url));
      }
    }
    return Promise.all(jobs).then(() => undefined);
  }

  public preloadCharacterSkin(charId: CharacterId, skinNum: number): Promise<void> {
    const bmd = this.assetsManifest?.bmd;
    if (!bmd) return Promise.resolve();
    const meta = CHAR_META[charId];
    const pad3 = String(Math.max(0, skinNum)).padStart(3, '0');
    const charUrl = bmd[`${meta.bmdPrefix}${pad3}`] || bmd[`${meta.bmdPrefix}000`];
    let palKey = `${charId}_palette`;
    if (charId === 'megaman') palKey = 'megaMan_palette';
    else if (charId === 'luigi') palKey = bmd.luigi_palette ? 'luigi_palette' : 'mario_palette';
    else if (charId === 'bass') palKey = bmd.bass_palette ? 'bass_palette' : 'megaMan_palette';
    const palUrl = bmd[palKey];
    const jobs: Array<Promise<unknown>> = [];
    if (charUrl) {
      jobs.push(this.loadImage(charUrl), this.loadDecodedPng(charUrl));
    }
    if (palUrl) {
      jobs.push(this.loadDecodedPng(palUrl));
    }
    return Promise.all(jobs).then(() => undefined);
  }

  public preloadActiveSkins(opts: {
    charId: CharacterId;
    charSkin: number;
    mapSkin: number;
    enemySkin: number;
    interfaceSkin: number;
  }): Promise<void> {
    const effEnemy = opts.enemySkin < 0 ? opts.mapSkin : opts.enemySkin;
    const effInterface = opts.interfaceSkin < 0 ? opts.mapSkin : opts.interfaceSkin;
    return Promise.all([
      this.preloadMapSkin(opts.mapSkin),
      this.preloadEnemySkin(effEnemy),
      this.preloadInterfaceSkin(effInterface),
      this.preloadCharacterSkin(opts.charId, opts.charSkin),
    ]).then(() => undefined);
  }

  public getReplacementCastleImage(
    mapSkin: number,
    gameBoyFilter = false
  ): HTMLImageElement | HTMLCanvasElement | null {
    if (mapSkin !== 3 && mapSkin !== 4) return null;
    const key =
      mapSkin === 3
        ? 'com.smbc.graphics.BackgroundInfo_rep_003_castle'
        : 'com.smbc.graphics.BackgroundInfo_rep_004_castle';
    const url = this.assetsManifest?.allImages?.[key];
    const img = this.getImageSync(url);
    if (!img || !url) return null;
    if (!gameBoyFilter) return img;
    const cacheKey = `${url}|gb1`;
    const cached = this.recolorCache.get(cacheKey);
    if (cached) return cached;
    const decoded = this.getDecodedPngSync(url);
    if (!decoded) return img;
    const copy = new Uint8ClampedArray(decoded.data.length);
    copy.set(decoded.data);
    applyGameBoyPaletteToBuffer(copy);
    const canvas = rgbaToCanvas({ width: decoded.width, height: decoded.height, data: copy });
    this.recolorCache.set(cacheKey, canvas);
    return canvas;
  }

  public preloadAllBaseCharacterSheets(): void {
    const bmd = this.assetsManifest?.bmd;
    if (!bmd) return;
    for (const prefix of ['Mario', 'Luigi', 'Link', 'Samus', 'Simon', 'Bill', 'Ryu', 'Sophia', 'MegaMan', 'Bass']) {
      const url = bmd[`${prefix}000`];
      if (url) void this.loadImage(url);
    }
  }

  private getParsedPalette(url: string | undefined, isMain: boolean): ParsedPaletteSheet | null {
    if (!url) return null;
    const cacheKey = `${url}|${isMain ? 1 : 0}`;
    const cached = this.parsedPaletteCache.get(cacheKey);
    if (cached) return cached;
    const decoded = this.getDecodedPngSync(url);
    if (!decoded) return null;
    const parsed = parsePaletteSheet(decoded, isMain);
    this.parsedPaletteCache.set(cacheKey, parsed);
    return parsed;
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
      const rawEs = enemySkin < 0 ? mapSkin : enemySkin;
      const es = rawEs === 11 ? 1 : rawEs;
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
    charFlashItem?: number;
    charFlashCol?: number;
    mapSkin: number;
    enemySkin: number;
    interfaceSkin: number;
    themeNum: number;
    setNum: number;
    enemyThemeNum?: number;
    enemySetNum?: number;
    interfaceThemeNum?: number;
    interfaceSetNum?: number;
    gameBoyFilter?: boolean;
    freezeIce?: boolean;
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

    const effectiveThemeNum =
      category === 'enemy'
        ? (params.enemyThemeNum ?? params.themeNum)
        : category === 'interface'
          ? (params.interfaceThemeNum ?? params.themeNum)
          : params.themeNum;
    const effectiveSetNum =
      category === 'enemy'
        ? (params.enemySetNum ?? params.setNum)
        : category === 'interface'
          ? (params.interfaceSetNum ?? params.setNum)
          : params.setNum;

    const variantCol = params.charVariantCol || 0;
    const flashItem = params.charFlashItem || 0;
    const flashCol = params.charFlashCol || 0;
    const flashSpec: CharFlashSpec | null =
      isChar && flashItem > 0 && flashCol > 0 ? { itemNum: flashItem, col: flashCol } : null;

    // AS3 GraphicsManager.recolorItems ALWAYS applies palette column (themeNum, setNum),
    // including (1, 1) which differs from the raw uncolored master sheet on 11 of 17 skins.
    const needsThemeRecolor = category === 'theme';
    const needsMainRecolor = category === 'map' || category === 'enemy' || category === 'interface';
    const needsCharRecolor = isChar && (variantCol > 0 || flashSpec !== null);
    const needsGb = Boolean(params.gameBoyFilter);
    const needsIce = Boolean(params.freezeIce);

    if (!needsThemeRecolor && !needsMainRecolor && !needsCharRecolor && !needsGb && !needsIce) {
      return img;
    }

    const cacheKey = `${baseUrl}|t${effectiveThemeNum}|s${effectiveSetNum}|v${variantCol}|fi${flashSpec?.itemNum ?? 0}|fc${flashSpec?.col ?? 0}|gb${needsGb ? 1 : 0}|ice${needsIce ? 1 : 0}`;
    const existing = this.recolorCache.get(cacheKey);
    if (existing) return existing;

    const srcDecoded = this.getDecodedPngSync(baseUrl);
    if (!srcDecoded) return img;

    let palSheet: ParsedPaletteSheet | null = null;
    if (needsThemeRecolor || needsMainRecolor) {
      const rawSkin =
        category === 'enemy' && params.enemySkin >= 0
          ? params.enemySkin
          : category === 'enemy'
            ? params.mapSkin
            : category === 'interface' && params.interfaceSkin >= 0
              ? params.interfaceSkin
              : params.mapSkin;
      const effectiveSkin = category === 'enemy' && rawSkin === 11 ? 1 : rawSkin;
      const pad3 = String(effectiveSkin).padStart(3, '0');
      const palUrl =
        this.assetsManifest?.bmd[`palette_${pad3}`] || this.assetsManifest?.bmd.palette_000;
      if (palUrl) {
        palSheet = this.getParsedPalette(palUrl, true);
        if (!palSheet) return img;
      }
    } else if (needsCharRecolor) {
      const bmd = this.assetsManifest?.bmd;
      let palKey = `${params.charId}_palette`;
      if (params.charId === 'megaman') palKey = 'megaMan_palette';
      else if (params.charId === 'luigi') {
        palKey = bmd?.luigi_palette ? 'luigi_palette' : 'mario_palette';
      } else if (params.charId === 'bass') {
        palKey = bmd?.bass_palette ? 'bass_palette' : 'megaMan_palette';
      }
      const palUrl = bmd?.[palKey];
      if (palUrl) {
        palSheet = this.getParsedPalette(palUrl, false);
        if (!palSheet) return img;
      }
    }

    let working: DecodedRgbaImage;
    if (category === 'theme') {
      working = buildThemeWorkingBuffer(srcDecoded, palSheet, effectiveThemeNum, effectiveSetNum, needsGb && !needsIce);
    } else if (category === 'map' || category === 'enemy' || category === 'interface') {
      working = buildMainWorkingBuffer(srcDecoded, category, palSheet, effectiveThemeNum, effectiveSetNum, needsGb && !needsIce);
    } else if (isChar) {
      const charRectKey = params.charId === 'megaman' ? 'megaMan' : params.charId;
      working = buildCharWorkingBuffer(
        srcDecoded,
        charRectKey,
        palSheet,
        params.charSkin,
        variantCol,
        undefined,
        needsGb && !needsIce,
        flashSpec
      );
    } else {
      const copy = new Uint8ClampedArray(srcDecoded.data.length);
      copy.set(srcDecoded.data);
      if (needsGb && !needsIce) {
        applyGameBoyPaletteToBuffer(copy);
      }
      working = { width: srcDecoded.width, height: srcDecoded.height, data: copy };
    }

    if (needsIce) {
      const gbImg = this.getDecodedPngSync(this.assetsManifest?.gbPalette);
      applyIcePaletteToBuffer(working.data, gbImg, needsGb);
    }

    const canvas = rgbaToCanvas(working);
    if (this.recolorCache.size > 240) {
      const firstKey = this.recolorCache.keys().next().value;
      if (firstKey) this.recolorCache.delete(firstKey);
    }
    this.recolorCache.set(cacheKey, canvas);
    return canvas;
  }

  /**
   * Matches AS3 `CustomMovieClip.frameIsEmpty()`: checks whether a clip frame has
   * any opaque pixels in the active skin sheet (used for Mario walk-4/fall, Brick, ItemBlock, Bowser).
   */
  public isClipFrameEmpty(
    clipName: string,
    labelOrIndex: string | number,
    opts: {
      charId: CharacterId;
      charSkin: number;
      mapSkin: number;
      enemySkin: number;
      interfaceSkin: number;
    }
  ): boolean {
    const frame = this.getFrame(clipName, labelOrIndex);
    if (!frame) return true;
    const subClips = frame.subClips || [];
    if (subClips.length > 0) return false;
    const layers = frame.layers || [];
    if (layers.length === 0) return true;

    for (const layer of layers) {
      const category = CID_TO_CATEGORY[layer.bmpCid];
      const baseUrl = category
        ? this.getSheetUrlForCategory(
            category,
            opts.charId,
            opts.charSkin,
            opts.mapSkin,
            opts.enemySkin,
            opts.interfaceSkin,
            layer.bmpCid
          )
        : this.assetsManifest?.spritesheetsByCid[String(layer.bmpCid)]?.url;
      if (!baseUrl) continue;
      const cacheKey = `${baseUrl}|${clipName}|${frame.frame}|${layer.uv.join(',')}`;
      const cached = this.emptyFrameCache.get(cacheKey);
      if (cached === false) return false;
      if (cached === true) continue;

      const decoded = this.getDecodedPngSync(baseUrl);
      if (!decoded) {
        if (
          (category === 'map' || category === 'interface') &&
          typeof labelOrIndex === 'number' &&
          labelOrIndex > 0
        ) {
          return true;
        }
        return false;
      }
      const [ux, uy, uw, uh] = layer.uv;
      let nonEmpty = false;
      const maxY = Math.min(decoded.height, uy + uh);
      const maxX = Math.min(decoded.width, ux + uw);
      for (let y = Math.max(0, uy); y < maxY && !nonEmpty; y++) {
        for (let x = Math.max(0, ux); x < maxX; x++) {
          if (decoded.data[(y * decoded.width + x) * 4 + 3] > 0) {
            nonEmpty = true;
            break;
          }
        }
      }
      this.emptyFrameCache.set(cacheKey, !nonEmpty);
      if (nonEmpty) return false;
    }
    return true;
  }

  public getClip(clipName: string): SpriteClipDef | null {
    return this.spritesManifest?.[clipName] || null;
  }

  public getFrame(clipName: string, labelOrIndex: string | number, strictLabel = false): SpriteFrame | null {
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
    if (strictLabel) return null;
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
      charFlashItem?: number;
      charFlashCol?: number;
      mapSkin: number;
      enemySkin: number;
      interfaceSkin: number;
      themeNum: number;
      setNum: number;
      enemyThemeNum?: number;
      enemySetNum?: number;
      interfaceThemeNum?: number;
      interfaceSetNum?: number;
      gameBoyFilter?: boolean;
      freezeIce?: boolean;
      themeTileOffset?: boolean;
      overrideSubClipFrames?: Record<string, string | number>;
      overrideSubClipOffsets?: Record<string, { x?: number; y?: number }>;
      overrideSubClipRotations?: Record<string, number>;
      hiddenSubClips?: string[];
      hasFeather?: boolean;
      swordExtension?: boolean;
      isWhipping?: boolean;
      isAttacking?: boolean;
      strictLabel?: boolean;
    }
  ): boolean {
    const clip = this.getClip(clipName);
    const frame = this.getFrame(clipName, labelOrIndex, Boolean(opts.strictLabel));
    if (!clip || !frame) return false;

    const layers = frame.layers || [];
    const subClips = frame.subClips || [];
    // Intentional blank SWF timeline frame (e.g. SophiaExplosion strobe flicker frames)
    if (layers.length === 0 && subClips.length === 0) return true;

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
    // Canvas calls post-multiply, so rotation must be applied before scale.
    if (opts.rotationDeg) ctx.rotate((opts.rotationDeg * Math.PI) / 180);
    const sx = (opts.facing ?? 1) * (opts.scaleX ?? 1);
    const sy = opts.scaleY ?? 1;
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    if (opts.alpha !== undefined && opts.alpha < 1) ctx.globalAlpha *= opts.alpha;

    let drewAny = false;

    // Draw direct layers
    for (const layer of layers) {
      if (layer.name && (hiddenLayers.has(layer.name) || /^skinMask/i.test(layer.name))) continue;

      const sheet = this.getStyledSheet({
        bmpCid: layer.bmpCid,
        charId: opts.charId,
        charSkin: opts.charSkin,
        charVariantCol: opts.charVariantCol,
        charFlashItem: opts.charFlashItem,
        charFlashCol: opts.charFlashCol,
        mapSkin: opts.mapSkin,
        enemySkin: opts.enemySkin,
        interfaceSkin: opts.interfaceSkin,
        themeNum: opts.themeNum,
        setNum: opts.setNum,
        enemyThemeNum: opts.enemyThemeNum,
        enemySetNum: opts.enemySetNum,
        interfaceThemeNum: opts.interfaceThemeNum,
        interfaceSetNum: opts.interfaceSetNum,
        gameBoyFilter: opts.gameBoyFilter,
        freezeIce: opts.freezeIce,
      });
      if (!sheet) continue;

      const sheetW = sheet instanceof HTMLImageElement ? sheet.naturalWidth : sheet.width;
      const sheetH = sheet instanceof HTMLImageElement ? sheet.naturalHeight : sheet.height;

      const [ux, uy, uw, uh] = layer.uv;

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

  /** Returns stage-pixel width of frame 0 of a MovieClip (default 512 if full-screen background). */
  public getClipTileWidth(clipName: string, fallback = 512): number {
    const clip = this.getClip(clipName);
    const layer = clip?.frames?.[0]?.layers?.[0];
    if (!layer) return fallback;
    const w = Math.round((layer.uv[2] ?? 0) * 2 * Math.abs(layer.scaleX ?? 1));
    return w > 0 ? w : fallback;
  }

  /** Resolves AS3-exact Background and Foreground layer metadata with clip/image aliases. */
  public getVisualLayers(
    skinNum: number,
    themeNum: number,
    setNum: number
  ): {
    backgroundLayers: ResolvedBackgroundLayer[];
    foregroundLayers: ResolvedBackgroundLayer[];
    matchedSet: { themeNum: number; setNum: number };
  } {
    return resolveAreaVisualLayers({
      skinNum,
      themeNum,
      setNum,
      backgrounds: this.assetsManifest?.backgrounds ?? {},
      hasClip: (name) => Boolean(this.spritesManifest?.[name]),
    });
  }

  /** Find best matching background URLs from assetsManifest.backgrounds (`bg_SSS_TT_NN_LL`). */
  public getBackgroundLayerUrls(skinNum: number, themeNum: number, setNum: number): string[] {
    const { backgroundLayers } = this.getVisualLayers(skinNum, themeNum, setNum);
    return backgroundLayers
      .map((l) => l.imageUrl)
      .filter((u): u is string => Boolean(u));
  }
}

export const assets = new AssetRegistry();
