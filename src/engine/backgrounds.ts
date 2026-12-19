/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import bgMetadataRaw from '../data/backgroundMetadata.json';

export const BACKGROUND_Y_OFS = -14;
export const WATER_HAZE_MASK_RECT = { x: 0, y: 80, width: 512, height: 400 } as const;

export type BackgroundSpecialType = 'ws' | 'wh' | 'rw' | null;
export type BackgroundBlendMode = 'normal' | 'screen';

type CompactBgMeta = [number, number?, (string | null)?, ('ws' | 'wh' | 'rw' | null)?, number?];

const BG_META = bgMetadataRaw as unknown as Record<string, CompactBgMeta>;

export interface BackgroundLayerSpec {
  key: string;
  scrollSpeed: number;
  animSpeedMs: number;
  clipAlias: string | null;
  specialType: BackgroundSpecialType;
  blendMode: BackgroundBlendMode;
}

const CLIP_ALIAS_TO_EXTRACTED_CLIP: Record<string, string> = {
  BgNightStars: 'bg_001_01_08_01',
  BgUnderGround: 'bg_001_03_03_00',
  bg_013_water: 'bg_013_water',
  bg_013_stars: 'bg_013_01_04_02',
  bg_013_cave_ice: 'bg_013_14_03_00',
  fg_003_05_02_00: 'fg_003_05_04_00',
  fg_004_04_01_01: 'fg_004_04_01_01',
  fg_004_05_01_01: 'fg_004_13_03_01',
};

export function getBackgroundLayerSpec(key: string): BackgroundLayerSpec | null {
  const tuple = BG_META[key];
  if (!tuple) return null;
  return {
    key,
    scrollSpeed: tuple[0] ?? 1,
    animSpeedMs: tuple[1] ?? 0,
    clipAlias: tuple[2] ?? null,
    specialType: tuple[3] ?? null,
    blendMode: tuple[4] ? 'screen' : 'normal',
  };
}

export interface ResolvedBackgroundLayer extends BackgroundLayerSpec {
  clipName: string | null;
  imageUrl: string | null;
}

function resolveClipName(
  key: string,
  clipAlias: string | null,
  hasClip: (name: string) => boolean
): string | null {
  if (hasClip(key)) return key;
  if (clipAlias) {
    if (hasClip(clipAlias)) return clipAlias;
    const mapped = CLIP_ALIAS_TO_EXTRACTED_CLIP[clipAlias];
    if (mapped && hasClip(mapped)) return mapped;
  }
  return null;
}

function resolveImageUrl(
  key: string,
  specialType: BackgroundSpecialType,
  backgrounds: Record<string, string>
): string | null {
  if (backgrounds[key]) return backgrounds[key];
  if (specialType === 'wh' && backgrounds.fg_001_11_01_00) {
    return backgrounds.fg_001_11_01_00;
  }
  if (specialType === 'ws' && backgrounds.bg_001_04_01_01) {
    return backgrounds.bg_001_04_01_01;
  }
  if (key.startsWith('fg_005_03_') && backgrounds.fg_005_03_03_01) {
    return backgrounds.fg_005_03_03_01;
  }
  return null;
}

function collectLayerSet(
  prefixType: 'bg' | 'fg',
  skinNum: number,
  themeNum: number,
  setNum: number,
  backgrounds: Record<string, string>,
  hasClip: (name: string) => boolean
): ResolvedBackgroundLayer[] {
  const s = String(Math.max(0, skinNum)).padStart(3, '0');
  const t = String(Math.max(1, themeNum)).padStart(2, '0');
  const st = String(Math.max(1, setNum)).padStart(2, '0');
  const layers: ResolvedBackgroundLayer[] = [];

  for (let l = 0; l <= 4; l++) {
    const key = `${prefixType}_${s}_${t}_${st}_${String(l).padStart(2, '0')}`;
    const spec = getBackgroundLayerSpec(key);
    const clipName = resolveClipName(key, spec?.clipAlias ?? null, hasClip);
    const imageUrl = clipName
      ? null
      : resolveImageUrl(key, spec?.specialType ?? null, backgrounds);
    if (!clipName && !imageUrl) continue;
    layers.push({
      key,
      scrollSpeed: spec?.scrollSpeed ?? 1,
      animSpeedMs: spec?.animSpeedMs ?? 0,
      clipAlias: spec?.clipAlias ?? null,
      specialType: spec?.specialType ?? null,
      blendMode: spec?.blendMode ?? 'normal',
      clipName,
      imageUrl,
    });
  }
  return layers;
}

/**
 * Resolves Background (behind tiles) and Foreground (above actors, below HUD)
 * layer lists following AS3 `BackgroundInfo.as` set fallback semantics.
 */
export function resolveAreaVisualLayers(params: {
  skinNum: number;
  themeNum: number;
  setNum: number;
  backgrounds: Record<string, string>;
  hasClip: (name: string) => boolean;
}): {
  backgroundLayers: ResolvedBackgroundLayer[];
  foregroundLayers: ResolvedBackgroundLayer[];
  matchedSet: { themeNum: number; setNum: number };
} {
  const { skinNum, themeNum, setNum, backgrounds, hasClip } = params;
  const candidates: Array<[number, number]> = [
    [themeNum, setNum],
    [themeNum, 1],
    [1, 1],
  ];

  let backgroundLayers: ResolvedBackgroundLayer[] = [];
  let matchedSet = { themeNum, setNum };

  for (const [t, st] of candidates) {
    const res = collectLayerSet('bg', skinNum, t, st, backgrounds, hasClip);
    if (res.length > 0) {
      backgroundLayers = res;
      matchedSet = { themeNum: t, setNum: st };
      break;
    }
  }

  let foregroundLayers = collectLayerSet('fg', skinNum, themeNum, setNum, backgrounds, hasClip);
  if (
    foregroundLayers.length === 0 &&
    (matchedSet.themeNum !== themeNum || matchedSet.setNum !== setNum) &&
    matchedSet.themeNum === themeNum
  ) {
    foregroundLayers = collectLayerSet(
      'fg',
      skinNum,
      matchedSet.themeNum,
      matchedSet.setNum,
      backgrounds,
      hasClip
    );
  }

  return { backgroundLayers, foregroundLayers, matchedSet };
}

// 12-tick cycle of stage-pixel Y offsets for AS3 `WaterHaze.as` (180ms step, MOVE_AMT = 2).
const WATER_HAZE_CYCLE = [0, -2, -4, -6, -8, -8, -8, -6, -4, -2, 0, 0] as const;

export function getWaterHazeOffsetY(elapsedTimeSec: number): number {
  const tick = Math.max(0, Math.floor((Math.max(0, elapsedTimeSec) * 1000) / 180));
  return WATER_HAZE_CYCLE[tick % WATER_HAZE_CYCLE.length];
}

// 40-tick cycle of stage-pixel Y offsets for AS3 `RisingWater.as` (150ms step, +4..+40).
const RISING_WATER_CYCLE: number[] = (() => {
  const seq: number[] = [];
  for (let y = 40; y >= 4; y -= 2) seq.push(y);
  seq.push(4, 4);
  for (let y = 6; y <= 38; y += 2) seq.push(y);
  seq.push(40, 40);
  return seq;
})();

export function getRisingWaterOffsetY(elapsedTimeSec: number): number {
  const tick = Math.max(0, Math.floor((Math.max(0, elapsedTimeSec) * 1000) / 150));
  return RISING_WATER_CYCLE[tick % RISING_WATER_CYCLE.length];
}

interface ShimmerRowState {
  ofs: number;
  increasing: boolean;
}

const WS_Y_OFS = 7;
const WS_SPACE_BTW_SETS = 15;
const WS_Y_MIN = 105 + WS_Y_OFS; // 112
const WS_Y_MAX = 240 + WS_Y_OFS; // 247
const WS_Y_VALUES_SET = [
  241 + WS_Y_OFS,
  242 + WS_OFS_SAFE(WS_Y_OFS),
  243 + WS_Y_OFS,
  244 + WS_Y_OFS,
  245 + WS_Y_OFS,
];
function WS_OFS_SAFE(n: number): number {
  return n;
}
const WS_SHIFT_MAX = 5;
const WS_STEP_MS = 85;

/**
 * Pure simulation of AS3 `WaterShiftingBg.as` row-shimmer state for both rendering and unit tests.
 */
export class WaterShiftingBgSimulation {
  private rowStates = new Map<number, ShimmerRowState>();
  private activeYs = new Set<number>();
  private lastTick = -1;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.rowStates.clear();
    this.activeYs.clear();
    for (let y = WS_Y_MIN; y <= WS_Y_MAX; y++) {
      this.rowStates.set(y, { ofs: 0, increasing: true });
    }
    let ctr = Math.floor((WS_Y_MAX - WS_Y_OFS) / WS_SPACE_BTW_SETS);
    for (let i = WS_Y_MAX; i >= WS_Y_MIN; i--) {
      if (i === WS_SPACE_BTW_SETS * ctr + WS_Y_OFS && i !== WS_Y_MIN) {
        this.addNextSet();
        ctr--;
      }
      this.step();
    }
    this.lastTick = 0;
  }

  private addNextSet(): void {
    for (const num of WS_Y_VALUES_SET) {
      if (this.activeYs.has(num)) return;
    }
    for (const num of WS_Y_VALUES_SET) {
      this.activeYs.add(num);
    }
  }

  private nextY(curY: number): number {
    const n = curY - 1;
    return n < WS_Y_MIN ? WS_Y_MAX : n;
  }

  public step(): void {
    const nextYs = new Set<number>();
    for (const yPos of this.activeYs) {
      const state = this.rowStates.get(yPos);
      if (state) {
        if (state.ofs >= WS_SHIFT_MAX) {
          state.ofs--;
          state.increasing = false;
        } else if (state.ofs <= 0) {
          state.ofs++;
          state.increasing = true;
        } else if (state.increasing) {
          state.ofs++;
        } else {
          state.ofs--;
        }
      }
      nextYs.add(this.nextY(yPos));
    }
    this.activeYs = nextYs;
  }

  public advanceToElapsed(elapsedTimeSec: number): boolean {
    const targetTick = Math.max(0, Math.floor((Math.max(0, elapsedTimeSec) * 1000) / WS_STEP_MS));
    if (targetTick === this.lastTick) return false;
    if (targetTick < this.lastTick || targetTick - this.lastTick > 180) {
      this.reset();
    }
    const stepsNeeded = Math.min(180, targetTick - this.lastTick);
    for (let i = 0; i < stepsNeeded; i++) {
      this.step();
    }
    this.lastTick = targetTick;
    return true;
  }

  public getRowOffset(y: number): number {
    return this.rowStates.get(y)?.ofs ?? 0;
  }
}

interface ShimmerCanvasEntry {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  sim: WaterShiftingBgSimulation;
  renderedTick: number;
}

const shimmerCache = new Map<HTMLImageElement, ShimmerCanvasEntry>();

/**
 * Returns an offscreen 1x canvas replicating AS3 `WaterShiftingBg.as` horizontal
 * row wave shifts (85ms tick, 5-row bands rising every 15 rows).
 */
export function getWaterShiftingCanvas(
  img: HTMLImageElement,
  elapsedTimeSec: number
): HTMLImageElement | HTMLCanvasElement {
  if (typeof document === 'undefined' || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    return img;
  }
  const targetTick = Math.max(0, Math.floor((Math.max(0, elapsedTimeSec) * 1000) / WS_STEP_MS));
  let entry = shimmerCache.get(img);
  if (!entry) {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return img;
    entry = {
      canvas,
      ctx,
      sim: new WaterShiftingBgSimulation(),
      renderedTick: -1,
    };
    shimmerCache.set(img, entry);
  }

  if (entry.renderedTick === targetTick) {
    return entry.canvas;
  }

  entry.sim.advanceToElapsed(elapsedTimeSec);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const ctx = entry.ctx;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0);

  const maxRow = Math.min(h - 1, WS_Y_MAX);
  for (let y = WS_Y_MIN; y <= maxRow; y++) {
    const ofs = entry.sim.getRowOffset(y);
    if (ofs <= 0) continue;
    ctx.clearRect(0, y, w, 1);
    const tail = Math.min(w, ofs);
    if (w - tail > 0) {
      ctx.drawImage(img, 0, y, w - tail, 1, tail, y, w - tail, 1);
    }
    if (tail > 0) {
      ctx.drawImage(img, w - tail, y, tail, 1, 0, y, tail, 1);
    }
  }
  entry.renderedTick = targetTick;
  return entry.canvas;
}
