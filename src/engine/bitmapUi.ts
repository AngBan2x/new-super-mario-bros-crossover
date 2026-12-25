/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CHAR_META, MAP_SKIN_SETS } from '../data/catalog';
import { CharacterId, GameSettingsState, SubWeaponId } from '../types';
import { ANIM_DEL_SLOWEST_MS, getDelayedLoopFrameIndex } from './animTiming';
import { assets, SpriteFrame } from './assets';
import {
  drawBitmapText,
  drawBitmapTextLayout,
  FONT_HUD_TYPE_NORMAL,
  FONT_MENU_TYPE_CREDITS,
  FONT_MENU_TYPE_DISABLED,
  FONT_MENU_TYPE_NORMAL,
  FONT_MENU_TYPE_SELECTED,
  layoutBitmapText,
} from './bitmapFont';
import {
  applyGameBoyPaletteToBuffer,
  PALETTE_TYPE_INTERFACE,
  readAnimStartFrameDelay,
  readInterfaceBgColor,
} from './paletteSheet';
import { toCanonicalUpgradeKey } from './upgrades';

export interface UiHitbox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  index?: number;
  side?: 'prev' | 'next' | 'row';
}

export interface MenuBoxItemSpec {
  id: string;
  label: string;
  value?: string | null;
  overrideText?: string;
  disabled?: boolean;
  adjustable?: boolean;
}

export interface MenuBoxRenderSpec {
  items: MenuBoxItemSpec[];
  selectedIndex: number;
  preText?: string | null;
  centerChoices?: boolean;
  isLinksMenu?: boolean;
  scrollIndex?: number;
  scale?: number;
  endX?: number;
  endY?: number;
  interfaceSkin: number;
  gameBoyFilter: boolean;
  nowMs: number;
}

export interface PlainMessageBoxSpec {
  message: string;
  buttons?: string[];
  selectedButton?: number;
  boxWidth?: number;
  boxHeight?: number;
  endX?: number;
  endY?: number;
  scale?: number;
  centerText?: boolean;
  interfaceSkin: number;
  gameBoyFilter: boolean;
  nowMs: number;
}

export interface GridItemSpec {
  id: string;
  skinNum: number;
  topLabel: string;
  bottomLabel?: string;
  disabled?: boolean;
  kind: 'character_skin' | 'map_skin';
  charId?: CharacterId;
  charSkin?: number;
}

export interface GridMenuRenderSpec {
  items: GridItemSpec[];
  selectedIndex: number;
  topText: string;
  bottomText?: string | null;
  textDisabled?: boolean;
  itemWidth: number;
  itemHeight: number;
  spaceX: number;
  spaceY: number;
  scrollRow?: number;
  scale?: number;
  interfaceSkin: number;
  mapSkin: number;
  gameBoyFilter: boolean;
  nowMs: number;
  descriptionText?: string | null;
  descriptionStartMs?: number;
}

export interface CharSelectCellSpec {
  id: string;
  kind: 'hero' | 'map_skin' | 'random';
  charId?: CharacterId;
  skinNum: number;
  pState: number; // 0=fallen,1=normal,2=mushroom,3=fire
  fallen?: boolean;
  upgrades?: string[];
  selectable: boolean;
}

export interface CharacterSelectRenderSpec {
  cells: CharSelectCellSpec[];
  selectedIndex: number;
  mode: 'characterSelect' | 'revive';
  topName: string;
  skinName?: string | null;
  bottomText: string;
  boxScale?: number;
  nameBoxScale?: number;
  interfaceSkin: number;
  mapSkin: number;
  gameBoyFilter: boolean;
  nowMs: number;
}

const LEFT_MARGIN = 20;
const SPACE_BTWN_ITEMS = 34;
const ITEM_TXT_TOP_PADDING = 30;
const MAX_MENU_HEIGHT = 300;
const SELECTOR_LEFT_MARGIN = 8;
const SELECTOR_BOTTOM_MARGIN = 8;
const GRID_MAX_ROW_WIDTH = 420;
const GRID_MAX_PORTRAITS_HEIGHT = 264;
const GRID_ITEMS_MARGIN_Y = 32;
const GRID_BOTTOM_TEXT_MARGIN = 16;

const borderCache = new Map<string, HTMLCanvasElement>();
const desatCanvasCache = new Map<string, HTMLCanvasElement>();

export function getHeroIconClipName(charId: CharacterId): string {
  if (charId === 'mario' || charId === 'luigi') return 'MarioBaseIcon';
  if (charId === 'megaman' || charId === 'bass') return 'MegaManIcon';
  const map: Record<CharacterId, string> = {
    mario: 'MarioBaseIcon',
    luigi: 'MarioBaseIcon',
    link: 'LinkIcon',
    samus: 'SamusIcon',
    simon: 'SimonIcon',
    bill: 'BillIcon',
    ryu: 'RyuIcon',
    sophia: 'SophiaIcon',
    megaman: 'MegaManIcon',
    bass: 'MegaManIcon',
  };
  return map[charId] || 'MarioBaseIcon';
}

export function getUpgradeIconClipLabel(upgrade: string, subWeapon: SubWeaponId): string | null {
  const map: Record<string, string> = {
    upgMushroom: 'mushroom',
    upgFireFlower: 'fireFlower',
    upgStar: 'star',
    upgLinkLadder: 'ladder',
    upgLinkBow: 'bow',
    upgLinkBomb: 'bomb',
    upgLinkMagicSword: 'magicSword',
    upgLinkMagicShield: 'magicShield',
    upgLinkMagicBoomerang: 'magicBoomerang',
    upgLinkRedRing: 'redRing',
    upgLinkBlueRing: 'blueRing',
    upgLinkBombBag: 'bombBag',
    upgLinkQuiver: 'quiver',
    upgMmEnergyBalancer: 'energyBalancer',
    upgMmSuperArm: 'superArm',
    upgMmMetalBlade: 'metalBlade',
    upgMmHardKnuckle: 'hardKnuckle',
    upgMmPharaohShot: 'pharaohShot',
    upgMmChargeKick: 'chargeKick',
    upgMmFlameBlast: 'flameBlast',
    upgMmMagmaBazooka: 'magmaBazooka',
    upgMmRushCoil: 'rushCoil',
    upgMmRushJet: 'rushJet',
    upgMmRushMarine: 'rushMarine',
    upgMmWaterShield: 'waterShield',
    upgMmScrewCrusher: 'screwCrusher',
    upgSamusVariaSuit: 'variaSuit',
    upgSamusLongBeam: 'longBeam',
    upgSamusIceBeam: 'iceBeam',
    upgSamusWaveBeam: 'waveBeam',
    upgSamusMorphBall: 'morphBall',
    upgSamusBomb: 'bomb',
    upgSamusMissile: 'missile',
    upgSamusMissileExpansion: 'missileExpansion',
    upgSamusHighJump: 'highJump',
    upgSamusScrewAttack: 'screwAttack',
    upgSimonCross: 'cross',
    upgSimonAxe: 'axe',
    upgSimonDagger: 'dagger',
    upgSimonHolyWater: 'holyWater',
    upgSimonStopWatch: 'stopWatch',
    upgSimonWhipLevel3: 'whipLevel3',
    upgSimonDouble: 'double',
    upgSimonTriple: 'triple',
    upgBillMachine: 'machine',
    upgBillRapid1: 'rapid1',
    upgBillRapid2: 'rapid2',
    upgBillLaser: 'laser',
    upgBillSpread: 'spread',
    upgBillFlare: 'flare',
    upgRyuScroll: 'scroll',
    upgRyuShuriken: 'shuriken',
    upgRyuJumpSlash: 'jumpSlash',
    upgRyuInvincibleFireWheel: 'invincibleFireWheel',
    upgRyuArtOfFireWheel: 'artOfFireWheel',
    upgRyuWindmillShuriken: 'windmillShuriken',
    upgRyuFireDragonBall: 'fireDragonBall',
    upgRyuSwordExtension: 'swordExtension',
    upgSophiaHyper: 'hyper',
    upgSophiaCrusher: 'crusher',
    upgSophiaHover: 'hover',
    upgSophiaWallClimb: 'wallClimb',
    upgSophiaCeilingClimb: 'ceilingClimb',
    upgSophiaHomingMissile: 'homingMissile',
    upgSophiaMissile: 'missile',
    upgSophiaThunder: 'thunder',
    UPG_mushroom: 'mushroom',
    UPG_fireFlower: 'fireFlower',
    UPG_star: 'star',
    UPG_ladder: 'ladder',
    UPG_bow: 'bow',
    UPG_bomb: 'bomb',
    UPG_magicSword: 'magicSword',
    UPG_magicShield: 'magicShield',
    UPG_magicBoomerang: 'magicBoomerang',
    UPG_redRing: 'redRing',
    UPG_blueRing: 'blueRing',
    UPG_bombBag: 'bombBag',
    UPG_quiver: 'quiver',
    UPG_energyBalancer: 'energyBalancer',
    UPG_superArm: 'superArm',
    UPG_metalBlade: 'metalBlade',
    UPG_hardKnuckle: 'hardKnuckle',
    UPG_pharaohShot: 'pharaohShot',
    UPG_chargeKick: 'chargeKick',
    UPG_flameBlast: 'flameBlast',
    UPG_magmaBazooka: 'magmaBazooka',
    UPG_rushCoil: 'rushCoil',
    UPG_rushJet: 'rushJet',
    UPG_rushMarine: 'rushMarine',
    UPG_waterShield: 'waterShield',
    UPG_screwCrusher: 'screwCrusher',
    UPG_variaSuit: 'variaSuit',
    UPG_longBeam: 'longBeam',
    UPG_iceBeam: 'iceBeam',
    UPG_waveBeam: 'waveBeam',
    UPG_morphBall: 'morphBall',
    UPG_missile: 'missile',
    UPG_missileExpansion: 'missileExpansion',
    UPG_highJump: 'highJump',
    UPG_screwAttack: 'screwAttack',
    UPG_cross: 'cross',
    UPG_axe: 'axe',
    UPG_dagger: 'dagger',
    UPG_holyWater: 'holyWater',
    UPG_stopWatch: 'stopWatch',
    UPG_whipLevel3: 'whipLevel3',
    UPG_double: 'double',
    UPG_triple: 'triple',
    UPG_machine: 'machine',
    UPG_rapid1: 'rapid1',
    UPG_rapid2: 'rapid2',
    UPG_laser: 'laser',
    UPG_spread: 'spread',
    UPG_flare: 'flare',
    UPG_scroll: 'scroll',
    UPG_shuriken: 'shuriken',
    UPG_jumpSlash: 'jumpSlash',
    UPG_invincibleFireWheel: 'invincibleFireWheel',
    UPG_artOfFireWheel: 'artOfFireWheel',
    UPG_windmillShuriken: 'windmillShuriken',
    UPG_fireDragonBall: 'fireDragonBall',
    UPG_swordExtension: 'swordExtension',
    UPG_hyper: 'hyper',
    UPG_crusher: 'crusher',
    UPG_hover: 'hover',
    UPG_wallClimb: 'wallClimb',
    UPG_ceilingClimb: 'ceilingClimb',
    UPG_homingMissile: 'homingMissile',
    UPG_thunder: 'thunder',
    fire_flower: 'fireFlower',
    bomb: 'bomb',
    bow: 'bow',
    magic_boomerang: 'magicBoomerang',
    super_arm: 'superArm',
    metal_blade: 'metalBlade',
    pharaoh_shot: 'pharaohShot',
    charge_kick: 'chargeKick',
    flame_blast: 'flameBlast',
    magma_bazooka: 'magmaBazooka',
    screw_crusher: 'screwCrusher',
    water_shield: 'waterShield',
    hard_knuckle: 'hardKnuckle',
    rush_coil: 'rushCoil',
    missile: 'missile',
    ice_beam: 'iceBeam',
    wave_beam: 'waveBeam',
    bomb_morph: 'bomb',
    dagger: 'dagger',
    axe: 'axe',
    cross: 'cross',
    holy_water: 'holyWater',
    stopwatch: 'stopWatch',
    machine_gun: 'machine',
    spread_gun: 'spread',
    laser_gun: 'laser',
    flare_gun: 'flare',
    shuriken: 'shuriken',
    windmill_shuriken: 'windmillShuriken',
    fire_wheel: 'artOfFireWheel',
    sophia_missile: 'missile',
    homing_missile: 'homingMissile',
    crusher_beam: 'crusher',
  };
  const canonical = upgrade ? toCanonicalUpgradeKey(upgrade) : '';
  return map[upgrade] ?? (canonical ? map[canonical] : undefined) ?? map[subWeapon] ?? null;
}

export const SOPHIA_UPGRADE_ICON_ORDER = [
  ['UPG_missile', 'missile'],
  ['UPG_homingMissile', 'homingMissile'],
  ['UPG_crusher', 'crusher'],
  ['UPG_hover', 'hover'],
  ['UPG_wallClimb', 'wallClimb'],
  ['UPG_ceilingClimb', 'ceilingClimb'],
] as const;

const HERO_UPGRADE_ICON_ORDER: Record<CharacterId, ReadonlyArray<readonly [string, string]>> = {
  mario: [['UPG_fireFlower', 'fireFlower']],
  luigi: [['UPG_fireFlower', 'fireFlower']],
  link: [
    ['UPG_magicBoomerang', 'magicBoomerang'],
    ['UPG_bomb', 'bomb'],
    ['UPG_bombBag', 'bombBag'],
    ['UPG_bow', 'bow'],
    ['UPG_quiver', 'quiver'],
    ['UPG_blueRing', 'blueRing'],
    ['UPG_redRing', 'redRing'],
    ['UPG_magicSword', 'magicSword'],
  ],
  samus: [
    ['UPG_missile', 'missile'],
    ['UPG_missileExpansion', 'missileExpansion'],
    ['UPG_iceBeam', 'iceBeam'],
    ['UPG_waveBeam', 'waveBeam'],
    ['UPG_variaSuit', 'variaSuit'],
    ['UPG_highJump', 'highJump'],
    ['UPG_screwAttack', 'screwAttack'],
  ],
  megaman: [
    ['UPG_superArm', 'superArm'],
    ['UPG_metalBlade', 'metalBlade'],
    ['UPG_hardKnuckle', 'hardKnuckle'],
    ['UPG_pharaohShot', 'pharaohShot'],
    ['UPG_chargeKick', 'chargeKick'],
    ['UPG_flameBlast', 'flameBlast'],
    ['UPG_magmaBazooka', 'magmaBazooka'],
    ['UPG_waterShield', 'waterShield'],
    ['UPG_screwCrusher', 'screwCrusher'],
    ['UPG_rushCoil', 'rushCoil'],
    ['UPG_rushJet', 'rushJet'],
    ['UPG_rushMarine', 'rushMarine'],
    ['UPG_energyBalancer', 'energyBalancer'],
  ],
  bass: [
    ['UPG_superArm', 'superArm'],
    ['UPG_metalBlade', 'metalBlade'],
    ['UPG_hardKnuckle', 'hardKnuckle'],
    ['UPG_pharaohShot', 'pharaohShot'],
    ['UPG_chargeKick', 'chargeKick'],
    ['UPG_flameBlast', 'flameBlast'],
    ['UPG_magmaBazooka', 'magmaBazooka'],
    ['UPG_waterShield', 'waterShield'],
    ['UPG_screwCrusher', 'screwCrusher'],
    ['UPG_energyBalancer', 'energyBalancer'],
  ],
  simon: [
    ['UPG_whipLevel3', 'whipLevel3'],
    ['UPG_double', 'double'],
    ['UPG_triple', 'triple'],
    ['UPG_dagger', 'dagger'],
    ['UPG_holyWater', 'holyWater'],
    ['UPG_stopWatch', 'stopWatch'],
    ['UPG_cross', 'cross'],
    ['UPG_axe', 'axe'],
  ],
  bill: [
    ['UPG_rapid1', 'rapid1'],
    ['UPG_rapid2', 'rapid2'],
    ['UPG_laser', 'laser'],
    ['UPG_flare', 'flare'],
    ['UPG_machine', 'machine'],
    ['UPG_spread', 'spread'],
  ],
  ryu: [
    ['UPG_shuriken', 'shuriken'],
    ['UPG_artOfFireWheel', 'artOfFireWheel'],
    ['UPG_windmillShuriken', 'windmillShuriken'],
    ['UPG_fireDragonBall', 'fireDragonBall'],
    ['UPG_jumpSlash', 'jumpSlash'],
    ['UPG_swordExtension', 'swordExtension'],
    ['UPG_scroll', 'scroll'],
  ],
  sophia: SOPHIA_UPGRADE_ICON_ORDER,
};

function normalizeObtainedUpgradeSet(upgrades: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (const u of upgrades) {
    if (!u) continue;
    const canon = toCanonicalUpgradeKey(u);
    out.add(canon);
    if (u.startsWith('upg')) {
      const stripped = u.replace(/^upg(?:Link|Mm|Samus|Simon|Bill|Ryu|Sophia)?/, '');
      if (stripped) {
        out.add(`UPG_${stripped.charAt(0).toLowerCase()}${stripped.slice(1)}`);
      }
    }
  }
  return out;
}

/** Sophia.ICON_ORDER_ARR from the original HUD, filtered to collected upgrades. */
export function getSophiaUpgradeIconFrames(upgrades: readonly string[]): string[] {
  const obtained = normalizeObtainedUpgradeSet(upgrades);
  return SOPHIA_UPGRADE_ICON_ORDER
    .filter(([upgrade]) => obtained.has(upgrade))
    .map(([, frame]) => frame);
}

/** Exact AS3 `StatManager.getIconOrderVec(charNum)` HUD order across all 10 heroes. */
export function getHeroOrderedUpgradeIconFrames(
  charId: CharacterId,
  upgrades: readonly string[]
): string[] {
  const order = HERO_UPGRADE_ICON_ORDER[charId] ?? [];
  const obtained = normalizeObtainedUpgradeSet(upgrades);
  return order.filter(([key]) => obtained.has(key)).map(([, frame]) => frame);
}

export function getCoinSymbolAnimFrame(nowMs: number, interfaceSkin: number, mapSkin = 0): number {
  const effInterface = interfaceSkin < 0 ? mapSkin : interfaceSkin;
  const pal = assets.getParsedMainPaletteSync(effInterface);
  const startDelay = readAnimStartFrameDelay(pal, 1, PALETTE_TYPE_INTERFACE);
  let activeCount = 4;
  if (assets.getClip('CoinSymbol')) {
    const emptyOpts = {
      charId: 'mario' as const,
      charSkin: 0,
      mapSkin,
      enemySkin: -1,
      interfaceSkin: effInterface,
    };
    while (activeCount > 1 && assets.isClipFrameEmpty('CoinSymbol', activeCount - 1, emptyOpts)) {
      activeCount--;
    }
  }
  return getDelayedLoopFrameIndex(Math.max(0, nowMs) / 1000, activeCount, startDelay, ANIM_DEL_SLOWEST_MS);
}

const MEGAMAN_BAR_ALT_Y_SKINS = new Set([1, 4, 7, 9, 11, 17, 21, 22]);
const BASS_BAR_ALT_Y_SKINS = new Set([1, 4, 6, 8, 11, 14]);

export function resolveHudAmmoDisplay(opts: {
  charId: CharacterId;
  subWeapon: SubWeaponId;
  powerupMode: GameSettingsState['powerupMode'];
}): { frame: string; x: number; showText: boolean } | null {
  const { charId, subWeapon, powerupMode } = opts;
  if (charId === 'simon') {
    return { frame: 'heartsAmmo', x: 6, showText: true };
  }
  if (charId === 'ryu') {
    return { frame: 'ninjitsuAmmo', x: 6, showText: true };
  }
  if (charId === 'link') {
    if (powerupMode === 'classic' && subWeapon !== 'bow' && subWeapon !== 'bomb') {
      return null;
    }
    if (subWeapon === 'boomerang') return { frame: 'shortBoomerangAmmo', x: 10, showText: false };
    if (subWeapon === 'magic_boomerang') return { frame: 'magicBoomerangAmmo', x: 10, showText: false };
    if (subWeapon === 'bow') return { frame: 'bowAmmo', x: 6, showText: true };
    if (subWeapon === 'bomb') return { frame: 'bombAmmo', x: 6, showText: true };
    return null;
  }
  if (charId === 'samus') {
    return subWeapon === 'missile' ? { frame: 'missileAmmo', x: 6, showText: true } : null;
  }
  if (charId === 'sophia') {
    if (subWeapon === 'sophia_missile') return { frame: 'missile', x: 6, showText: true };
    if (subWeapon === 'homing_missile') return { frame: 'homingMissile', x: 6, showText: true };
    return null;
  }
  if ((charId === 'megaman' || charId === 'bass') && subWeapon !== 'none') {
    const lab = getUpgradeIconClipLabel('', subWeapon);
    return lab ? { frame: lab, x: 10, showText: false } : null;
  }
  return null;
}

export function getMegaManEnergyBarFrameAndPos(
  charId: CharacterId,
  charSkin: number,
  weaponEnergy: number
): { frameIdx: number; x: number; y: number } {
  const frameIdx = Math.max(0, Math.min(28, Math.floor(Math.max(0, weaponEnergy) / 4)));
  const shiftDown =
    charId === 'megaman'
      ? MEGAMAN_BAR_ALT_Y_SKINS.has(charSkin)
      : BASS_BAR_ALT_Y_SKINS.has(charSkin);
  return { frameIdx, x: 32, y: shiftDown ? 78 : 70 };
}

function getInterfaceSheet(interfaceSkin: number, gameBoyFilter: boolean): HTMLImageElement | HTMLCanvasElement | null {
  assets.preloadInterfaceSkin(interfaceSkin);
  return assets.getStyledSheet({
    bmpCid: 127,
    charId: 'mario',
    charSkin: 0,
    mapSkin: interfaceSkin,
    enemySkin: interfaceSkin,
    interfaceSkin,
    themeNum: 1,
    setNum: 1,
    gameBoyFilter,
  });
}

const sliceCanvasCache = new Map<string, HTMLCanvasElement>();

interface CropRect {
  ox: number;
  oy: number;
  ow: number;
  oh: number;
}

const msgBoxFrameBoundsCache = new Map<string, CropRect>();

function getFrameVisibleCrop(
  rawPng: { width: number; height: number; data: Uint8ClampedArray } | null,
  interfaceSkin: number,
  frameIndex: number,
  frame: SpriteFrame | null
): CropRect {
  const layer = frame?.layers?.[0];
  if (!layer) return { ox: 0, oy: 0, ow: 0, oh: 0 };
  const [ux, uy, uw, uh] = layer.uv;
  if (uw <= 0 || uh <= 0) return { ox: 0, oy: 0, ow: 0, oh: 0 };
  if (!rawPng || ux < 0 || uy < 0 || ux + uw > rawPng.width || uy + uh > rawPng.height) {
    return { ox: 0, oy: 0, ow: uw, oh: uh };
  }

  const key = `s${interfaceSkin}|f${frameIndex}|${ux},${uy},${uw},${uh}`;
  const cached = msgBoxFrameBoundsCache.get(key);
  if (cached) return cached;

  let minX = uw;
  let minY = uh;
  let maxX = -1;
  let maxY = -1;
  const sw = rawPng.width;
  const data = rawPng.data;

  for (let dy = 0; dy < uh; dy++) {
    const rowBase = ((uy + dy) * sw + ux) * 4;
    for (let dx = 0; dx < uw; dx++) {
      const idx = rowBase + dx * 4;
      const a = data[idx + 3];
      if (a === 0) continue;
      // Ignore #6F3198 grid divider lines if any bleed into cell edge
      if (data[idx] === 111 && data[idx + 1] === 49 && data[idx + 2] === 152) continue;
      if (dx < minX) minX = dx;
      if (dx > maxX) maxX = dx;
      if (dy < minY) minY = dy;
      if (dy > maxY) maxY = dy;
    }
  }

  const result: CropRect =
    maxX >= minX && maxY >= minY
      ? { ox: minX, oy: minY, ow: maxX - minX + 1, oh: maxY - minY + 1 }
      : { ox: 0, oy: 0, ow: 0, oh: 0 };

  if (msgBoxFrameBoundsCache.size > 512) {
    const first = msgBoxFrameBoundsCache.keys().next().value;
    if (first) msgBoxFrameBoundsCache.delete(first);
  }
  msgBoxFrameBoundsCache.set(key, result);
  return result;
}

function drawSpriteLayerOnRect(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLImageElement | HTMLCanvasElement,
  frame: SpriteFrame | null,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  sliceKeyPrefix?: string,
  crop?: CropRect
): void {
  const layer = frame?.layers?.[0];
  if (!layer || dw <= 0 || dh <= 0) return;
  const [baseUx, baseUy, baseUw, baseUh] = layer.uv;
  if (baseUw <= 0 || baseUh <= 0) return;
  const ux = crop ? baseUx + crop.ox : baseUx;
  const uy = crop ? baseUy + crop.oy : baseUy;
  const uw = crop ? crop.ow : baseUw;
  const uh = crop ? crop.oh : baseUh;
  if (uw <= 0 || uh <= 0) return;

  if (sliceKeyPrefix && typeof document !== 'undefined') {
    const key = `${sliceKeyPrefix}|${ux},${uy},${uw},${uh}`;
    let isolated = sliceCanvasCache.get(key);
    if (!isolated) {
      isolated = document.createElement('canvas');
      isolated.width = uw;
      isolated.height = uh;
      const sctx = isolated.getContext('2d');
      if (sctx) {
        sctx.imageSmoothingEnabled = false;
        sctx.drawImage(sheet, ux, uy, uw, uh, 0, 0, uw, uh);
      }
      if (sliceCanvasCache.size > 256) {
        const first = sliceCanvasCache.keys().next().value;
        if (first) sliceCanvasCache.delete(first);
      }
      sliceCanvasCache.set(key, isolated);
    }
    ctx.drawImage(isolated, 0, 0, uw, uh, dx, dy, dw, dh);
    return;
  }

  ctx.drawImage(sheet, ux, uy, uw, uh, dx, dy, dw, dh);
}

/**
 * Exact AS3 `MessageBoxBackground` 9-slice renderer (`MessageBox.createGraphics`).
 * Crops each slice to its visible bounds (`getVisibleBounds`) so thin borders meet seamlessly without gaps.
 */
export function drawMessageBox9Slice(
  ctx: CanvasRenderingContext2D,
  opts: {
    centerX: number;
    centerY: number;
    bgWidth: number;
    bgHeight: number;
    scale?: number;
    interfaceSkin: number;
    gameBoyFilter: boolean;
    drawContent?: (bgW: number, bgH: number, contentOriginX: number, contentOriginY: number) => void;
  }
): {
  outerX: number;
  outerY: number;
  outerW: number;
  outerH: number;
  contentX: number;
  contentY: number;
  cornerL: number;
  cornerT: number;
  cornerR: number;
  cornerB: number;
} {
  const scale = opts.scale ?? 1;
  const bgW = Math.max(16, Math.round(opts.bgWidth));
  const bgH = Math.max(16, Math.round(opts.bgHeight));

  const rawPng = assets.getRawInterfacePngSync(opts.interfaceSkin);
  const bgColor = readInterfaceBgColor(rawPng, opts.interfaceSkin, opts.gameBoyFilter);
  const sheet = getInterfaceSheet(opts.interfaceSkin, opts.gameBoyFilter);
  const clip = assets.getClip('MessageBoxBackground');
  const slicePrefix = `msgbox|s${opts.interfaceSkin}|gb${opts.gameBoyFilter ? 1 : 0}`;

  const fTopLft = clip?.frames[0] ?? null;
  const fTopMid = clip?.frames[1] ?? null;
  const fTopRht = clip?.frames[2] ?? null;
  const fMidLft = clip?.frames[3] ?? null;
  const fMidRht = clip?.frames[5] ?? null;
  const fBotLft = clip?.frames[6] ?? null;
  const fBotMid = clip?.frames[7] ?? null;
  const fBotRht = clip?.frames[8] ?? null;

  const cTopLft = clip ? getFrameVisibleCrop(rawPng, opts.interfaceSkin, 0, fTopLft) : { ox: 0, oy: 0, ow: 12, oh: 12 };
  const cTopMid = clip ? getFrameVisibleCrop(rawPng, opts.interfaceSkin, 1, fTopMid) : { ox: 0, oy: 0, ow: 12, oh: 12 };
  const cTopRht = clip ? getFrameVisibleCrop(rawPng, opts.interfaceSkin, 2, fTopRht) : { ox: 0, oy: 0, ow: 12, oh: 12 };
  const cMidLft = clip ? getFrameVisibleCrop(rawPng, opts.interfaceSkin, 3, fMidLft) : { ox: 0, oy: 0, ow: 12, oh: 12 };
  const cMidRht = clip ? getFrameVisibleCrop(rawPng, opts.interfaceSkin, 5, fMidRht) : { ox: 0, oy: 0, ow: 12, oh: 12 };
  const cBotLft = clip ? getFrameVisibleCrop(rawPng, opts.interfaceSkin, 6, fBotLft) : { ox: 0, oy: 0, ow: 12, oh: 12 };
  const cBotMid = clip ? getFrameVisibleCrop(rawPng, opts.interfaceSkin, 7, fBotMid) : { ox: 0, oy: 0, ow: 12, oh: 12 };
  const cBotRht = clip ? getFrameVisibleCrop(rawPng, opts.interfaceSkin, 8, fBotRht) : { ox: 0, oy: 0, ow: 12, oh: 12 };

  const cornerL = fTopLft ? cTopLft.ow * 2 : 24;
  const cornerT = fTopLft ? cTopLft.oh * 2 : 24;
  const cornerR = fTopRht ? cTopRht.ow * 2 : cornerL;
  const cornerB = fBotLft ? cBotLft.oh * 2 : cornerT;

  const outerW = cornerL + bgW + cornerR;
  const outerH = cornerT + bgH + cornerB;
  const outerX = Math.round(opts.centerX - (outerW * scale) / 2);
  const outerY = Math.round(opts.centerY - (outerH * scale) / 2);
  const contentOriginX = opts.centerX - outerW / 2 + cornerL;
  const contentOriginY = opts.centerY - outerH / 2 + cornerT;

  if (scale <= 0.01) {
    return {
      outerX,
      outerY,
      outerW: outerW * scale,
      outerH: outerH * scale,
      contentX: Math.round(opts.centerX - (outerW * scale) / 2 + cornerL * scale),
      contentY: Math.round(opts.centerY - (outerH * scale) / 2 + cornerT * scale),
      cornerL,
      cornerT,
      cornerR,
      cornerB,
    };
  }

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(opts.centerX, opts.centerY);
  if (scale !== 1) ctx.scale(scale, scale);
  ctx.translate(-outerW / 2, -outerH / 2);

  if (bgColor !== 'rgba(0,0,0,0)') {
    ctx.fillStyle = bgColor;
    ctx.fillRect(cornerL, cornerT, bgW, bgH);
  }

  if (sheet && clip) {
    const topMidH = cTopMid.oh * 2;
    const botMidH = cBotMid.oh * 2;
    const midLftW = cMidLft.ow * 2;
    const midRhtW = cMidRht.ow * 2;

    drawSpriteLayerOnRect(ctx, sheet, fTopMid, cornerL, cornerT - topMidH, bgW, topMidH, slicePrefix, cTopMid);
    drawSpriteLayerOnRect(ctx, sheet, fBotMid, cornerL, cornerT + bgH, bgW, botMidH, slicePrefix, cBotMid);
    drawSpriteLayerOnRect(ctx, sheet, fMidLft, cornerL - midLftW, cornerT, midLftW, bgH, slicePrefix, cMidLft);
    drawSpriteLayerOnRect(ctx, sheet, fMidRht, cornerL + bgW, cornerT, midRhtW, bgH, slicePrefix, cMidRht);

    drawSpriteLayerOnRect(ctx, sheet, fTopLft, 0, 0, cornerL, cornerT, slicePrefix, cTopLft);
    drawSpriteLayerOnRect(ctx, sheet, fTopRht, cornerL + bgW, 0, cornerR, cornerT, slicePrefix, cTopRht);
    drawSpriteLayerOnRect(ctx, sheet, fBotLft, 0, cornerT + bgH, cornerL, cornerB, slicePrefix, cBotLft);
    drawSpriteLayerOnRect(ctx, sheet, fBotRht, cornerL + bgW, cornerT + bgH, cornerR, cornerB, slicePrefix, cBotRht);
  }

  if (opts.drawContent) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(cornerL, cornerT, bgW, bgH);
    ctx.clip();
    ctx.translate(cornerL, cornerT);
    opts.drawContent(bgW, bgH, contentOriginX, contentOriginY);
    ctx.restore();
  }

  ctx.restore();

  return {
    outerX,
    outerY,
    outerW: outerW * scale,
    outerH: outerH * scale,
    contentX: Math.round(contentOriginX),
    contentY: Math.round(contentOriginY),
    cornerL,
    cornerT,
    cornerR,
    cornerB,
  };
}

/**
 * Exact AS3 `MenuBox.as` renderer returning stage-space hitboxes for pointer clicks/hover.
 */
export function drawMenuBox(
  ctx: CanvasRenderingContext2D,
  spec: MenuBoxRenderSpec
): { hitboxes: UiHitbox[]; visibleCount: number } {
  const { items, selectedIndex, preText, centerChoices, interfaceSkin, gameBoyFilter, nowMs } = spec;
  const preLayout = preText
    ? layoutBitmapText({
        text: preText,
        font: 'menu',
        type: FONT_MENU_TYPE_NORMAL,
        interfaceSkin,
        gameBoyFilter,
        multiline: true,
        textBlockWidth: 420,
      })
    : null;
  const itemStartY = preLayout ? preLayout.height + ITEM_TXT_TOP_PADDING : 0;

  const rowLayouts = items.map((item) => {
    const str =
      item.overrideText ??
      (item.value !== undefined && item.value !== null
        ? `${item.label}:  ${item.value}`
        : item.label);
    const isSel = false;
    const type = item.disabled ? FONT_MENU_TYPE_DISABLED : isSel ? FONT_MENU_TYPE_SELECTED : FONT_MENU_TYPE_NORMAL;
    return {
      item,
      str,
      layout: layoutBitmapText({
        text: str,
        font: 'menu',
        type,
        interfaceSkin,
        gameBoyFilter,
      }),
    };
  });

  let maxRowW = preLayout ? preLayout.width : 0;
  for (const r of rowLayouts) {
    if (r.layout.width > maxRowW) maxRowW = r.layout.width;
  }

  const contentTotalH = itemStartY + Math.max(1, items.length) * SPACE_BTWN_ITEMS - 14;
  const edgePad = spec.isLinksMenu ? (interfaceSkin === 13 ? 8 : 2) : LEFT_MARGIN;
  const bgW = Math.max(120, maxRowW + (centerChoices ? 32 : edgePad) + 8);
  const bgH = Math.min(MAX_MENU_HEIGHT, Math.max(36, contentTotalH));
  const visibleRows =
    contentTotalH <= MAX_MENU_HEIGHT
      ? items.length
      : Math.max(1, Math.floor((bgH - itemStartY + 14) / SPACE_BTWN_ITEMS));

  let scrollIdx = spec.scrollIndex ?? 0;
  if (selectedIndex < scrollIdx) scrollIdx = selectedIndex;
  else if (selectedIndex >= scrollIdx + visibleRows) scrollIdx = selectedIndex - visibleRows + 1;
  scrollIdx = Math.max(0, Math.min(Math.max(0, items.length - visibleRows), scrollIdx));

  const scrollOffsetPx = scrollIdx * SPACE_BTWN_ITEMS;
  const centerX = spec.endX ?? 256;
  const centerY = spec.endY ?? 240;
  const scale = spec.scale ?? 1;

  const hitboxes: UiHitbox[] = [];
  let boxOriginX = 0;
  let boxOriginY = 0;

  const boxGeom = drawMessageBox9Slice(ctx, {
    centerX,
    centerY,
    bgWidth: bgW,
    bgHeight: bgH,
    scale,
    interfaceSkin,
    gameBoyFilter,
    drawContent: (innerW, _innerH, originX, originY) => {
      boxOriginX = originX;
      boxOriginY = originY;

      if (preLayout) {
        drawBitmapTextLayout(ctx, preLayout, 0, 0);
      }

      for (let i = 0; i < items.length; i++) {
        const y = itemStartY + i * SPACE_BTWN_ITEMS - scrollOffsetPx;
        if (y + 18 < 0 || y > bgH) continue;

        const item = items[i];
        const isSelected = i === selectedIndex;
        const type = isSelected
          ? FONT_MENU_TYPE_SELECTED
          : item.disabled
            ? FONT_MENU_TYPE_DISABLED
            : FONT_MENU_TYPE_NORMAL;
        const x = centerChoices ? Math.round(innerW * 0.3) : LEFT_MARGIN;
        const rowLayout = layoutBitmapText({
          text: rowLayouts[i].str,
          font: 'menu',
          type,
          interfaceSkin,
          gameBoyFilter,
        });
        drawBitmapTextLayout(ctx, rowLayout, x, y);

        if (isSelected) {
          const selFrame = Math.floor(nowMs / 120) % 4;
          const selX = centerChoices ? x - 14 : SELECTOR_LEFT_MARGIN;
          assets.drawClipFrame(ctx, 'MushroomSelector', selFrame, selX, y + SELECTOR_BOTTOM_MARGIN, {
            charId: 'mario',
            charSkin: 0,
            mapSkin: interfaceSkin,
            enemySkin: interfaceSkin,
            interfaceSkin,
            themeNum: 1,
            setNum: 1,
            gameBoyFilter,
          });
        }

        if (scale >= 0.95) {
          const globalY = boxOriginY + y - 4;
          hitboxes.push({
            id: item.id,
            index: i,
            x: boxOriginX,
            y: globalY,
            w: innerW,
            h: SPACE_BTWN_ITEMS - 4,
            side: 'row',
          });
        }
      }

      // Scrolling indicators when menu overflows MAX_HEIGHT
      const scrollFrameBase = Math.floor(nowMs / 150) % 4;
      if (scrollIdx > 0) {
        assets.drawClipFrame(ctx, 'ScrollingIndicator', 5 + scrollFrameBase, innerW - 12, 10, {
          charId: 'mario',
          charSkin: 0,
          mapSkin: interfaceSkin,
          enemySkin: interfaceSkin,
          interfaceSkin,
          themeNum: 1,
          setNum: 1,
          gameBoyFilter,
        });
      }
      if (scrollIdx + visibleRows < items.length) {
        assets.drawClipFrame(ctx, 'ScrollingIndicator', scrollFrameBase, innerW - 12, bgH - 8, {
          charId: 'mario',
          charSkin: 0,
          mapSkin: interfaceSkin,
          enemySkin: interfaceSkin,
          interfaceSkin,
          themeNum: 1,
          setNum: 1,
          gameBoyFilter,
        });
      }
    },
  });

  if (scale >= 0.95) {
    if (scrollIdx > 0) {
      hitboxes.push({
        id: '__scroll_up',
        x: boxGeom.contentX + bgW - 30,
        y: boxGeom.contentY,
        w: 30,
        h: 22,
      });
    }
    if (scrollIdx + visibleRows < items.length) {
      hitboxes.push({
        id: '__scroll_down',
        x: boxGeom.contentX + bgW - 30,
        y: boxGeom.contentY + bgH - 22,
        w: 30,
        h: 22,
      });
    }
  }

  return { hitboxes, visibleCount: visibleRows };
}

/**
 * Exact AS3 `PlainMessageBox.as` & `PlainMessageMenuBox.as` renderer.
 */
export function drawPlainMessageBox(
  ctx: CanvasRenderingContext2D,
  spec: PlainMessageBoxSpec
): { hitboxes: UiHitbox[] } {
  const {
    message,
    buttons,
    selectedButton = 0,
    interfaceSkin,
    gameBoyFilter,
    nowMs,
  } = spec;
  const wrapWidth = spec.boxWidth ?? 400;
  const msgLayout = layoutBitmapText({
    text: message,
    font: 'menu',
    type: FONT_MENU_TYPE_NORMAL,
    interfaceSkin,
    gameBoyFilter,
    multiline: true,
    textBlockWidth: wrapWidth,
    center: spec.centerText,
  });

  const hasButtons = Boolean(buttons && buttons.length > 0);
  const bgW = Math.max(spec.boxWidth ?? 0, msgLayout.width) + (interfaceSkin === 13 ? 8 : 2);
  const btnHeight = hasButtons ? ITEM_TXT_TOP_PADDING + 18 : 0;
  const bgH = Math.max(spec.boxHeight ?? 0, msgLayout.height + btnHeight);
  const centerX = spec.endX ?? 256;
  const centerY = spec.endY ?? 240;
  const scale = spec.scale ?? 1;
  const hitboxes: UiHitbox[] = [];

  const geom = drawMessageBox9Slice(ctx, {
    centerX,
    centerY,
    bgWidth: bgW,
    bgHeight: bgH,
    scale,
    interfaceSkin,
    gameBoyFilter,
    drawContent: (innerW, _innerH, originX, originY) => {
      const msgX = spec.centerText ? Math.round(innerW / 2) : 0;
      drawBitmapTextLayout(ctx, msgLayout, msgX, 0, spec.centerText ? 'center' : 'left');

      if (hasButtons && buttons) {
        const btnY = msgLayout.height + ITEM_TXT_TOP_PADDING;
        const msgW = Math.max(msgLayout.width, innerW);
        buttons.forEach((btnLabel, idx) => {
          const isSel = idx === selectedButton;
          const bLayout = layoutBitmapText({
            text: btnLabel,
            font: 'menu',
            type: isSel ? FONT_MENU_TYPE_SELECTED : FONT_MENU_TYPE_NORMAL,
            interfaceSkin,
            gameBoyFilter,
          });
          const bx =
            buttons.length === 1
              ? Math.round(msgW * 0.5 - bLayout.width / 2)
              : idx === 0
                ? Math.round(msgW * 0.25 - bLayout.width / 2)
                : Math.round(msgW * 0.75 - bLayout.width / 2);
          drawBitmapTextLayout(ctx, bLayout, bx, btnY);
          if (isSel) {
            const selFrame = Math.floor(nowMs / 120) % 4;
            assets.drawClipFrame(ctx, 'MushroomSelector', selFrame, bx - 10, btnY + SELECTOR_BOTTOM_MARGIN, {
              charId: 'mario',
              charSkin: 0,
              mapSkin: interfaceSkin,
              enemySkin: interfaceSkin,
              interfaceSkin,
              themeNum: 1,
              setNum: 1,
              gameBoyFilter,
            });
          }
          if (scale >= 0.95) {
            hitboxes.push({
              id: `btn:${idx}`,
              index: idx,
              x: originX + bx - 16,
              y: originY + btnY - 6,
              w: bLayout.width + 32,
              h: 28,
            });
          }
        });
      }
    },
  });

  if (!hasButtons && scale >= 0.95) {
    hitboxes.push({
      id: 'dismiss',
      x: geom.outerX,
      y: geom.outerY,
      w: geom.outerW,
      h: geom.outerH,
    });
  }

  return { hitboxes };
}

/**
 * Generates and caches a 9-slice 3x3-pixel AS3 `GridSelector` border buffer matching `GridSelector.drawBorder()`.
 */
function getGridBorderCanvas(
  key: string,
  pixelW: number,
  pixelH: number,
  topLeftX: number,
  topLeftY: number,
  interfaceSkin: number,
  gameBoyFilter: boolean
): HTMLCanvasElement | null {
  const fullKey = `${key}|${pixelW}x${pixelH}|${topLeftX},${topLeftY}|s${interfaceSkin}|gb${gameBoyFilter ? 1 : 0}`;
  const cached = borderCache.get(fullKey);
  if (cached) return cached;

  const rawPng = assets.getRawInterfacePngSync(interfaceSkin);
  if (!rawPng) {
    assets.preloadInterfaceSkin(interfaceSkin);
    return null;
  }

  const out = new Uint8ClampedArray(pixelW * pixelH * 4);
  const sw = rawPng.width;
  const sh = rawPng.height;
  const step = 2;

  for (let y = 0; y < pixelH; y++) {
    const sy =
      topLeftY + (y === pixelH - 1 ? step * 2 : y !== 0 ? step : 0);
    if (sy < 0 || sy >= sh) continue;
    for (let x = 0; x < pixelW; x++) {
      const sx =
        topLeftX + (x === pixelW - 1 ? step * 2 : x !== 0 ? step : 0);
      if (sx < 0 || sx >= sw) continue;
      const srcIdx = (sy * sw + sx) * 4;
      const dstIdx = (y * pixelW + x) * 4;
      out[dstIdx] = rawPng.data[srcIdx];
      out[dstIdx + 1] = rawPng.data[srcIdx + 1];
      out[dstIdx + 2] = rawPng.data[srcIdx + 2];
      out[dstIdx + 3] = rawPng.data[srcIdx + 3];
    }
  }

  if (gameBoyFilter) {
    applyGameBoyPaletteToBuffer(out);
  }

  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = pixelW;
  canvas.height = pixelH;
  const cctx = canvas.getContext('2d');
  if (cctx) {
    cctx.putImageData(new ImageData(out, pixelW, pixelH), 0, 0);
  }
  if (borderCache.size > 64) {
    const k = borderCache.keys().next().value;
    if (k) borderCache.delete(k);
  }
  borderCache.set(fullKey, canvas);
  return canvas;
}

export function drawHeroStandSprite(
  ctx: CanvasRenderingContext2D,
  charId: CharacterId,
  charSkin: number,
  powerTier: number,
  x: number,
  y: number,
  spec: { mapSkin: number; interfaceSkin: number; gameBoyFilter: boolean }
): boolean {
  const baseEnv = {
    facing: 1 as const,
    charId,
    charSkin,
    mapSkin: spec.mapSkin,
    enemySkin: spec.mapSkin,
    interfaceSkin: spec.interfaceSkin,
    themeNum: 1,
    setNum: 1,
    gameBoyFilter: spec.gameBoyFilter,
  };
  if (charId === 'mario' || charId === 'luigi') {
    return assets.drawClipFrame(ctx, 'Mario', powerTier > 0 ? 'stand_2' : 'stand_1', x, y, baseEnv);
  }
  if (charId === 'megaman' || charId === 'bass') {
    return assets.drawClipFrame(ctx, 'MegaMan', 'stand', x, y, {
      ...baseEnv,
      overrideSubClipFrames: { MegaManArm: 'normal', MegaManHead: 'openClosed_1' },
    });
  }
  if (charId === 'bill') {
    return assets.drawClipFrame(ctx, 'Bill', 'main', x, y, {
      ...baseEnv,
      overrideSubClipFrames: { BillLegs: 'stand', BillTorso: 'normal' },
    });
  }
  if (charId === 'sophia') {
    return assets.drawClipFrame(ctx, 'Sophia', 'main', x, y, {
      ...baseEnv,
      overrideSubClipFrames: { SophiaBase: 'horz', SophiaFrontWheel: 'start', SophiaBackWheel: 'start' },
    });
  }
  if (charId === 'ryu') {
    return assets.drawClipFrame(ctx, 'Ryu', 'standStart', x, y, baseEnv);
  }
  return assets.drawClipFrame(ctx, CHAR_META[charId].bmdPrefix, 'stand', x, y, baseEnv);
}

function drawGridCellPreview(
  ctx: CanvasRenderingContext2D,
  item: GridItemSpec,
  dx: number,
  dy: number,
  cellW: number,
  cellH: number,
  spec: { mapSkin: number; interfaceSkin: number; gameBoyFilter: boolean }
): void {
  const innerW = cellW - 4;
  const innerH = cellH - 4;
  const cacheKey = `${item.kind}|${item.charId ?? ''}|${item.skinNum}|gb${spec.gameBoyFilter ? 1 : 0}|d${item.disabled ? 1 : 0}`;

  if (item.disabled) {
    const existing = desatCanvasCache.get(cacheKey);
    if (existing) {
      ctx.drawImage(existing, dx + 2, dy + 2);
      return;
    }
  }

  const targetCtx = (() => {
    if (!item.disabled || typeof document === 'undefined') return null;
    const sc = document.createElement('canvas');
    sc.width = innerW;
    sc.height = innerH;
    return sc.getContext('2d');
  })();

  const drawInto = (c: CanvasRenderingContext2D, ox: number, oy: number): boolean => {
    if (item.kind === 'map_skin') {
      const sheet = assets.getStyledSheet({
        bmpCid: 106,
        charId: 'mario',
        charSkin: 0,
        mapSkin: item.skinNum,
        enemySkin: item.skinNum,
        interfaceSkin: spec.interfaceSkin,
        themeNum: 1,
        setNum: 1,
        gameBoyFilter: spec.gameBoyFilter,
      });
      if (!sheet) return false;
      c.drawImage(sheet, 154, 7, 32, 32, ox, oy, 64, 64);
      return true;
    }
    const charId = item.charId || 'mario';
    return drawHeroStandSprite(c, charId, item.skinNum, 0, ox + Math.round(innerW / 2), oy + innerH - 4, {
      mapSkin: spec.mapSkin,
      interfaceSkin: spec.interfaceSkin,
      gameBoyFilter: spec.gameBoyFilter,
    });
  };

  if (targetCtx && item.disabled) {
    targetCtx.imageSmoothingEnabled = false;
    const drew = drawInto(targetCtx, 0, 0);
    if (drew) {
      const imgData = targetCtx.getImageData(0, 0, innerW, innerH);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;
        const lum = Math.max(0, Math.min(255, Math.round(0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2] - 10)));
        d[i] = lum;
        d[i + 1] = lum;
        d[i + 2] = lum;
      }
      targetCtx.putImageData(imgData, 0, 0);
      if (desatCanvasCache.size > 160) {
        const first = desatCanvasCache.keys().next().value;
        if (first) desatCanvasCache.delete(first);
      }
      desatCanvasCache.set(cacheKey, targetCtx.canvas);
      ctx.drawImage(targetCtx.canvas, dx + 2, dy + 2);
      return;
    }
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(dx + 2, dy + 2, innerW, innerH);
  ctx.clip();
  drawInto(ctx, dx + 2, dy + 2);
  ctx.restore();
}

/**
 * Exact AS3 `GridMenuBox.as` + `SkinDescriptionBox.as` renderer (`CharacterSkinMenu` & `MapSkinMenu`).
 */
export function drawGridMenuBox(
  ctx: CanvasRenderingContext2D,
  spec: GridMenuRenderSpec
): { hitboxes: UiHitbox[]; itemsPerRow: number; rowCount: number } {
  const {
    items,
    selectedIndex,
    itemWidth,
    itemHeight,
    spaceX,
    spaceY,
    interfaceSkin,
    mapSkin,
    gameBoyFilter,
    nowMs,
  } = spec;

  const itemsPerRow = Math.max(1, Math.floor(GRID_MAX_ROW_WIDTH / (itemWidth + spaceX)));
  const rowCount = Math.max(1, Math.ceil(items.length / itemsPerRow));
  const totalGridW = Math.min(items.length, itemsPerRow) * itemWidth + Math.max(0, Math.min(items.length, itemsPerRow) - 1) * spaceX;

  let visibleHeight = 0;
  for (let r = 0; r < rowCount; r++) {
    const bottomY = r * (itemHeight + spaceY) + itemHeight;
    if (bottomY <= GRID_MAX_PORTRAITS_HEIGHT) visibleHeight = bottomY;
  }
  if (visibleHeight === 0) visibleHeight = itemHeight;
  const rowsFit = Math.max(1, Math.floor((visibleHeight + spaceY) / (itemHeight + spaceY)));

  const selRow = Math.floor(selectedIndex / itemsPerRow);
  let scrollRow = spec.scrollRow ?? 0;
  if (selRow < scrollRow) scrollRow = selRow;
  else if (selRow >= scrollRow + rowsFit) scrollRow = selRow - rowsFit + 1;
  scrollRow = Math.max(0, Math.min(Math.max(0, rowCount - rowsFit), scrollRow));

  const hasBottom = spec.bottomText !== undefined && spec.bottomText !== null;
  const topLayout = layoutBitmapText({
    text: spec.topText || ' ',
    font: 'menu',
    type: spec.textDisabled ? FONT_MENU_TYPE_DISABLED : FONT_MENU_TYPE_NORMAL,
    interfaceSkin,
    gameBoyFilter,
  });
  const botLayout = hasBottom
    ? layoutBitmapText({
        text: spec.bottomText || ' ',
        font: 'menu',
        type: spec.textDisabled ? FONT_MENU_TYPE_DISABLED : FONT_MENU_TYPE_SELECTED,
        interfaceSkin,
        gameBoyFilter,
      })
    : null;

  const bgW = Math.max(totalGridW, topLayout.width + 24, (botLayout?.width ?? 0) + 24) + 8;
  const bgH = GRID_ITEMS_MARGIN_Y + visibleHeight + (hasBottom ? GRID_BOTTOM_TEXT_MARGIN + 18 : 8);
  const scale = spec.scale ?? 1;
  const hitboxes: UiHitbox[] = [];

  const staticBorder = getGridBorderCanvas(
    'static',
    Math.round(itemWidth / 2),
    Math.round(itemHeight / 2),
    178,
    70,
    interfaceSkin,
    gameBoyFilter
  );
  const animStep = Math.floor(nowMs / 150) % 6;
  const selXOffset = animStep < 3 ? 0 : (animStep - 2) * 6;
  const selBorder = getGridBorderCanvas(
    `sel_${animStep}`,
    Math.round(itemWidth / 2),
    Math.round(itemHeight / 2),
    178 + selXOffset,
    90,
    interfaceSkin,
    gameBoyFilter
  );

  const centerX = 256;
  const centerY = 240;

  drawMessageBox9Slice(ctx, {
    centerX,
    centerY,
    bgWidth: bgW,
    bgHeight: bgH,
    scale,
    interfaceSkin,
    gameBoyFilter,
    drawContent: (innerW, _innerH, originX, originY) => {
      const gridOffsetX = Math.max(0, Math.round((innerW - totalGridW) / 2));
      const boxOriginX = originX;
      const boxOriginY = originY;

      drawBitmapTextLayout(ctx, topLayout, Math.round(innerW / 2), 0, 'center');
      if (botLayout) {
        drawBitmapTextLayout(
          ctx,
          botLayout,
          Math.round(innerW / 2),
          GRID_ITEMS_MARGIN_Y + visibleHeight + GRID_BOTTOM_TEXT_MARGIN,
          'center'
        );
      }

      // Clipped items viewport
      ctx.save();
      ctx.beginPath();
      ctx.rect(gridOffsetX, GRID_ITEMS_MARGIN_Y, totalGridW, visibleHeight);
      ctx.clip();

      const scrollOffsetY = scrollRow * (itemHeight + spaceY);
      for (let i = 0; i < items.length; i++) {
        const col = i % itemsPerRow;
        const row = Math.floor(i / itemsPerRow);
        const ix = gridOffsetX + col * (itemWidth + spaceX);
        const iy = GRID_ITEMS_MARGIN_Y + row * (itemHeight + spaceY) - scrollOffsetY;
        if (iy + itemHeight < GRID_ITEMS_MARGIN_Y || iy > GRID_ITEMS_MARGIN_Y + visibleHeight) continue;

        if (staticBorder) {
          ctx.drawImage(staticBorder, ix, iy, itemWidth, itemHeight);
        }

        const item = items[i];
        drawGridCellPreview(ctx, item, ix, iy, itemWidth, itemHeight, {
          mapSkin,
          interfaceSkin,
          gameBoyFilter,
        });

        if (i === selectedIndex && selBorder) {
          ctx.drawImage(selBorder, ix, iy, itemWidth, itemHeight);
        }

        if (scale >= 0.95) {
          hitboxes.push({
            id: item.id,
            index: i,
            x: boxOriginX + ix,
            y: boxOriginY + iy,
            w: itemWidth,
            h: itemHeight,
          });
        }
      }
      ctx.restore();

      const indFrame = Math.floor(nowMs / 150) % 4;
      if (scrollRow > 0) {
        assets.drawClipFrame(ctx, 'ScrollingIndicator', 5 + indFrame, 9, 16, {
          charId: 'mario',
          charSkin: 0,
          mapSkin: interfaceSkin,
          enemySkin: interfaceSkin,
          interfaceSkin,
          themeNum: 1,
          setNum: 1,
          gameBoyFilter,
        });
        assets.drawClipFrame(ctx, 'ScrollingIndicator', 5 + indFrame, innerW - 9, 16, {
          charId: 'mario',
          charSkin: 0,
          mapSkin: interfaceSkin,
          enemySkin: interfaceSkin,
          interfaceSkin,
          themeNum: 1,
          setNum: 1,
          gameBoyFilter,
        });
      }
      if (scrollRow + rowsFit < rowCount) {
        const indY = GRID_ITEMS_MARGIN_Y + visibleHeight + GRID_BOTTOM_TEXT_MARGIN;
        assets.drawClipFrame(ctx, 'ScrollingIndicator', indFrame, 9, indY, {
          charId: 'mario',
          charSkin: 0,
          mapSkin: interfaceSkin,
          enemySkin: interfaceSkin,
          interfaceSkin,
          themeNum: 1,
          setNum: 1,
          gameBoyFilter,
        });
        assets.drawClipFrame(ctx, 'ScrollingIndicator', indFrame, innerW - 9, indY, {
          charId: 'mario',
          charSkin: 0,
          mapSkin: interfaceSkin,
          enemySkin: interfaceSkin,
          interfaceSkin,
          themeNum: 1,
          setNum: 1,
          gameBoyFilter,
        });
      }
    },
  });

  // Optional SkinDescriptionBox marquee (`y = 450, w = 450, h = 16`)
  if (spec.descriptionText) {
    const descLayout = layoutBitmapText({
      text: spec.descriptionText,
      font: 'menu',
      type: FONT_MENU_TYPE_NORMAL,
      interfaceSkin,
      gameBoyFilter,
    });
    const BOX_W = 450;
    const BOX_H = 16;
    const SPACE_BTW = 120;
    const SCROLL_SPEED = 120;
    const elapsedMs = Math.max(0, nowMs - (spec.descriptionStartMs ?? nowMs));
    let scrollX = 0;
    if (descLayout.width >= BOX_W && elapsedMs > 2000) {
      const cycle = descLayout.width + SPACE_BTW;
      const dist = ((elapsedMs - 2000) / 1000) * SCROLL_SPEED;
      scrollX = -(dist % cycle);
    }
    drawMessageBox9Slice(ctx, {
      centerX: 256,
      centerY: 450,
      bgWidth: BOX_W,
      bgHeight: BOX_H,
      scale,
      interfaceSkin,
      gameBoyFilter,
      drawContent: () => {
        drawBitmapTextLayout(ctx, descLayout, scrollX, 0);
        if (descLayout.width >= BOX_W) {
          drawBitmapTextLayout(ctx, descLayout, scrollX + descLayout.width + SPACE_BTW, 0);
        }
      },
    });
  }

  return { hitboxes, itemsPerRow, rowCount };
}

/**
 * Exact AS3 `CharacterSelectBox.as` + `CharNameBox.as` renderer (`9-1a`).
 */
export function drawCharacterSelectOverlay(
  ctx: CanvasRenderingContext2D,
  spec: CharacterSelectRenderSpec
): { hitboxes: UiHitbox[] } {
  const {
    cells,
    selectedIndex,
    mode,
    topName,
    skinName,
    bottomText,
    interfaceSkin,
    mapSkin,
    gameBoyFilter,
    nowMs,
  } = spec;

  const PORTRAIT_SIZE = 52;
  const GAP = 4;
  const n = cells.length;
  const topRowCount = Math.ceil(n / 2);
  const botRowCount = n - topRowCount;
  const maxCols = Math.max(topRowCount, botRowCount);
  const bgW = maxCols * PORTRAIT_SIZE + (maxCols + 1) * GAP + 4;
  const bgH = 2 * PORTRAIT_SIZE + 3 * GAP;
  const hitboxes: UiHitbox[] = [];
  const scale = spec.boxScale ?? 1;

  drawMessageBox9Slice(ctx, {
    centerX: 256,
    centerY: 160,
    bgWidth: bgW,
    bgHeight: bgH,
    scale,
    interfaceSkin,
    gameBoyFilter,
    drawContent: (_innerW, _innerH, originX, originY) => {
      const boxOriginX = originX;
      const boxOriginY = originY;

      for (let i = 0; i < n; i++) {
        const cell = cells[i];
        const row = i < topRowCount ? 0 : 1;
        const col = row === 0 ? i : i - topRowCount;
        const px = GAP + col * (PORTRAIT_SIZE + GAP);
        const py = GAP + row * (PORTRAIT_SIZE + GAP);

        // Portrait outer frame (`PortraitSelector` frame=15)
        assets.drawClipFrame(ctx, 'PortraitSelector', 'frame', px + 2, py + 2, {
          charId: 'mario',
          charSkin: 0,
          mapSkin,
          enemySkin: mapSkin,
          interfaceSkin,
          themeNum: 1,
          setNum: 1,
          gameBoyFilter,
        });

        if (cell.kind === 'random') {
          assets.drawClipFrame(ctx, 'PortraitSelector', 'portrait', px + 4, py + 4, {
            charId: 'mario',
            charSkin: 0,
            mapSkin,
            enemySkin: mapSkin,
            interfaceSkin,
            themeNum: 1,
            setNum: 1,
            gameBoyFilter,
          });
        } else if (cell.kind === 'map_skin') {
          assets.drawClipFrame(ctx, 'PortraitSelector', 'mapSkin', px + 4, py + 4, {
            charId: 'mario',
            charSkin: 0,
            mapSkin,
            enemySkin: mapSkin,
            interfaceSkin,
            themeNum: 1,
            setNum: 1,
            gameBoyFilter,
          });
        } else if (cell.charId) {
          const iconClip = getHeroIconClipName(cell.charId);
          ctx.save();
          if (cell.fallen) ctx.globalAlpha = 0.45;
          assets.drawClipFrame(ctx, iconClip, 'portrait', px + 4, py + 4, {
            charId: cell.charId,
            charSkin: cell.skinNum,
            mapSkin,
            enemySkin: mapSkin,
            interfaceSkin,
            themeNum: 1,
            setNum: 1,
            gameBoyFilter,
          });
          ctx.restore();

          if (cell.pState !== 1) {
            const psFrame = cell.pState === 0 ? 'fallen' : cell.pState === 2 ? 'mushroom' : 'firePower';
            assets.drawClipFrame(ctx, 'PStateIcon', psFrame, px + 4, py + 4, {
              charId: cell.charId,
              charSkin: cell.skinNum,
              mapSkin,
              enemySkin: mapSkin,
              interfaceSkin,
              themeNum: 1,
              setNum: 1,
              gameBoyFilter,
            });
          }
        }

        if (i === selectedIndex) {
          const selStep = Math.floor(nowMs / 100) % 7;
          const selFrame = mode === 'revive' ? 7 + selStep : selStep;
          assets.drawClipFrame(ctx, 'PortraitSelector', selFrame, px + 2, py + 2, {
            charId: 'mario',
            charSkin: 0,
            mapSkin,
            enemySkin: mapSkin,
            interfaceSkin,
            themeNum: 1,
            setNum: 1,
            gameBoyFilter,
          });
        }

        if (scale >= 0.95) {
          hitboxes.push({
            id: cell.id,
            index: i,
            x: boxOriginX + px,
            y: boxOriginY + py,
            w: PORTRAIT_SIZE,
            h: PORTRAIT_SIZE,
          });
        }
      }
    },
  });

  // `CharNameBox` at y = 290, width = 400 (`LINE_SPACE = 28`)
  const LINE_SPACE = 28;
  const lineCount = skinName ? 3 : 2;
  const nameBoxH = lineCount * LINE_SPACE - 8;
  drawMessageBox9Slice(ctx, {
    centerX: 256,
    centerY: 290,
    bgWidth: 400,
    bgHeight: nameBoxH,
    scale: spec.nameBoxScale ?? scale,
    interfaceSkin,
    gameBoyFilter,
    drawContent: (innerW) => {
      const cx = Math.round(innerW / 2);
      if (skinName) {
        drawBitmapText(ctx, {
          text: `"${skinName}"`,
          x: cx,
          y: 0,
          font: 'menu',
          type: FONT_MENU_TYPE_SELECTED,
          interfaceSkin,
          gameBoyFilter,
          align: 'center',
        });
        drawBitmapText(ctx, {
          text: topName,
          x: cx,
          y: LINE_SPACE,
          font: 'menu',
          type: FONT_MENU_TYPE_NORMAL,
          interfaceSkin,
          gameBoyFilter,
          align: 'center',
        });
        drawBitmapText(ctx, {
          text: bottomText,
          x: cx,
          y: LINE_SPACE * 2,
          font: 'menu',
          type: FONT_MENU_TYPE_SELECTED,
          interfaceSkin,
          gameBoyFilter,
          align: 'center',
        });
      } else {
        drawBitmapText(ctx, {
          text: topName,
          x: cx,
          y: 0,
          font: 'menu',
          type: FONT_MENU_TYPE_NORMAL,
          interfaceSkin,
          gameBoyFilter,
          align: 'center',
        });
        drawBitmapText(ctx, {
          text: bottomText,
          x: cx,
          y: LINE_SPACE,
          font: 'menu',
          type: FONT_MENU_TYPE_SELECTED,
          interfaceSkin,
          gameBoyFilter,
          align: 'center',
        });
      }
    },
  });

  return { hitboxes };
}

/**
 * Exact AS3 `TopScreenText.as` HUD renderer.
 */
export function drawTopScreenTextHud(
  ctx: CanvasRenderingContext2D,
  opts: {
    charId: CharacterId;
    charSkin: number;
    score: number;
    coins: number;
    levelId: string;
    timeLeft: number;
    powerTier: 0 | 1 | 2;
    subWeapon: SubWeaponId;
    ammo: number;
    upgrades: string[];
    weaponEnergy?: number;
    sophiaMissileAmmo?: number;
    sophiaHomingMissileAmmo?: number;
    hoverFuel?: number;
    maxHoverFuel?: number;
    bowserHp?: number;
    bowserMaxHp?: number;
    showTime: boolean;
    showTimeLabel?: boolean;
    settings: GameSettingsState;
    mapSkin: number;
    interfaceSkin: number;
    interfaceThemeNum?: number;
    interfaceSetNum?: number;
    nowMs: number;
  }
): void {
  const { charId, charSkin, mapSkin, interfaceSkin, settings } = opts;
  const ifTheme = opts.interfaceThemeNum ?? 1;
  const ifSet = opts.interfaceSetNum ?? 1;
  const gb = settings.gameBoyFilter;
  const meta = CHAR_META[charId];
  const skinDef = meta.defaultSkins.find((s) => s.skinNum === charSkin);
  const hudName = skinDef?.hudName || meta.shortName;

  const iconClip = getHeroIconClipName(charId);

  // Portrait frame (10, 12) & portrait (12, 14)
  assets.drawClipFrame(ctx, 'PortraitSelector', 'hudFrame', 10, 12, {
    charId,
    charSkin,
    mapSkin,
    enemySkin: mapSkin,
    interfaceSkin,
    themeNum: 1,
    setNum: 1,
    interfaceThemeNum: ifTheme,
    interfaceSetNum: ifSet,
    gameBoyFilter: gb,
  });
  assets.drawClipFrame(ctx, iconClip, 'portrait', 12, 14, {
    charId,
    charSkin,
    mapSkin,
    enemySkin: mapSkin,
    interfaceSkin,
    themeNum: 1,
    setNum: 1,
    gameBoyFilter: gb,
  });

  // Name & 7-digit score
  drawBitmapText(ctx, {
    text: hudName.toUpperCase(),
    x: 67,
    y: 14,
    font: 'hud',
    type: FONT_HUD_TYPE_NORMAL,
    interfaceSkin,
    gameBoyFilter: gb,
  });
  drawBitmapText(ctx, {
    text: String(Math.max(0, Math.floor(opts.score))).padStart(7, '0'),
    x: 67,
    y: 30,
    font: 'hud',
    type: FONT_HUD_TYPE_NORMAL,
    interfaceSkin,
    gameBoyFilter: gb,
  });

  // Mushroom / Fire Flower powerup indicator icon (`UpgradeIcon.as`)
  if (opts.powerTier > 0) {
    const upgLabel = settings.powerupMode === 'classic' && opts.powerTier >= 2 ? 'fireFlower' : 'mushroom';
    const mx = settings.powerupMode === 'classic' ? 70 : 182;
    const my = settings.powerupMode === 'classic' ? 48 : 32;
    assets.drawClipFrame(ctx, 'UpgradeIcon', upgLabel, mx, my, {
      charId,
      charSkin,
      mapSkin,
      enemySkin: mapSkin,
      interfaceSkin,
      themeNum: 1,
      setNum: 1,
      interfaceThemeNum: ifTheme,
      interfaceSetNum: ifSet,
      gameBoyFilter: gb,
    });
  }

  // Animated coin symbol (`CoinSymbol.as`: 130ms slowest timer + palette start delay) + count
  const coinFrame = getCoinSymbolAnimFrame(opts.nowMs, interfaceSkin);
  assets.drawClipFrame(ctx, 'CoinSymbol', coinFrame, 222, 40, {
    charId,
    charSkin,
    mapSkin,
    enemySkin: mapSkin,
    interfaceSkin,
    themeNum: 1,
    setNum: 1,
    interfaceThemeNum: ifTheme,
    interfaceSetNum: ifSet,
    gameBoyFilter: gb,
  });
  drawBitmapText(ctx, {
    text: `*${String(Math.max(0, opts.coins % 100)).padStart(2, '0')}`,
    x: 228,
    y: 30,
    font: 'hud',
    type: FONT_HUD_TYPE_NORMAL,
    interfaceSkin,
    gameBoyFilter: gb,
  });

  // WORLD label + ID
  drawBitmapText(ctx, {
    text: 'WORLD',
    x: 307,
    y: 14,
    font: 'hud',
    type: FONT_HUD_TYPE_NORMAL,
    interfaceSkin,
    gameBoyFilter: gb,
  });
  drawBitmapText(ctx, {
    text: opts.levelId,
    x: 323,
    y: 30,
    font: 'hud',
    type: FONT_HUD_TYPE_NORMAL,
    interfaceSkin,
    gameBoyFilter: gb,
  });

  // TIME label + counter (`TIME` label visible everywhere except CharacterSelect)
  if (opts.showTimeLabel ?? true) {
    drawBitmapText(ctx, {
      text: 'TIME',
      x: 420,
      y: 14,
      font: 'hud',
      type: FONT_HUD_TYPE_NORMAL,
      interfaceSkin,
      gameBoyFilter: gb,
    });
  }
  if (opts.showTime && !settings.cheats.infiniteTime) {
    drawBitmapText(ctx, {
      text: String(Math.max(0, Math.ceil(opts.timeLeft))).padStart(3, '0'),
      x: 432,
      y: 30,
      font: 'hud',
      type: FONT_HUD_TYPE_NORMAL,
      interfaceSkin,
      gameBoyFilter: gb,
    });
  }

  // Upgrade icons row (`UPG_ICONS_START_PNT = (70, 48)`, spaced 16px, ordered by `ICON_ORDER_ARR`)
  if (settings.powerupMode !== 'classic') {
    const upgradeFrames = getHeroOrderedUpgradeIconFrames(charId, opts.upgrades);
    upgradeFrames.forEach((frame, index) => {
      const ux = 70 + index * 16;
      if (ux > 262) return;
      assets.drawClipFrame(ctx, iconClip, frame, ux, 48, {
        charId,
        charSkin,
        charVariantCol: charId === 'sophia' ? 0 : undefined,
        mapSkin,
        enemySkin: mapSkin,
        interfaceSkin,
        themeNum: 1,
        setNum: 1,
        interfaceThemeNum: ifTheme,
        interfaceSetNum: ifSet,
        gameBoyFilter: gb,
      });
    });
  }

  // Ammo / subweapon icon (`AMMO_ICON_PNT = (6, 70)`, `AMMO_ICON_X_ALIGNED = 10`) + count
  const ammoSpec = resolveHudAmmoDisplay({
    charId,
    subWeapon: opts.subWeapon,
    powerupMode: settings.powerupMode,
  });
  if (ammoSpec) {
    assets.drawClipFrame(ctx, iconClip, ammoSpec.frame, ammoSpec.x, 70, {
      charId,
      charSkin,
      charVariantCol: charId === 'sophia' ? 0 : undefined,
      mapSkin,
      enemySkin: mapSkin,
      interfaceSkin,
      themeNum: 1,
      setNum: 1,
      interfaceThemeNum: ifTheme,
      interfaceSetNum: ifSet,
      gameBoyFilter: gb,
    });
    if (ammoSpec.showText) {
      const rawAmmo =
        charId === 'sophia'
          ? opts.subWeapon === 'sophia_missile'
            ? (opts.sophiaMissileAmmo ?? 0)
            : (opts.sophiaHomingMissileAmmo ?? 0)
          : opts.ammo;
      const ammoVal = settings.cheats.infiniteAmmo ? 99 : Math.max(0, rawAmmo);
      drawBitmapText(ctx, {
        text: `*${String(ammoVal).padStart(2, '0')}`,
        x: 20,
        y: 66,
        font: 'hud',
        type: FONT_HUD_TYPE_NORMAL,
        interfaceSkin,
        gameBoyFilter: gb,
      });
    }
  }

  // MegaMan/Bass Weapon Energy Bar (`MegaManEnergyBar.as`: hidden when using base buster)
  if ((charId === 'megaman' || charId === 'bass') && opts.subWeapon !== 'none' && opts.weaponEnergy !== undefined) {
    const bar = getMegaManEnergyBarFrameAndPos(charId, charSkin, opts.weaponEnergy);
    assets.drawClipFrame(ctx, 'MegaManEnergyBar', bar.frameIdx, bar.x, bar.y, {
      charId,
      charSkin,
      mapSkin,
      enemySkin: mapSkin,
      interfaceSkin,
      themeNum: 1,
      setNum: 1,
      gameBoyFilter: gb,
    });
  }
}

/**
 * Floating score & `1UP` popup using AS3 `FontCharScore` / `OneUp` sprite clips.
 */
export function drawScorePopEffect(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  interfaceSkin: number,
  gameBoyFilter: boolean,
  interfaceThemeNum = 1,
  interfaceSetNum = 1
): void {
  const clean = text.trim().toUpperCase();
  if (clean === '1UP' || clean === '1-UP') {
    assets.drawClipFrame(ctx, 'OneUp', 0, x, y, {
      charId: 'mario',
      charSkin: 0,
      mapSkin: interfaceSkin,
      enemySkin: interfaceSkin,
      interfaceSkin,
      themeNum: 1,
      setNum: 1,
      interfaceThemeNum,
      interfaceSetNum,
      gameBoyFilter,
    });
    return;
  }
  const digitsOnly = clean.replace(/[^0-9]/g, '');
  if (digitsOnly.length > 0) {
    drawBitmapText(ctx, {
      text: digitsOnly,
      x,
      y,
      font: 'score',
      type: 0,
      interfaceSkin,
      gameBoyFilter,
      align: 'center',
    });
  } else {
    drawBitmapText(ctx, {
      text: clean,
      x,
      y,
      font: 'hud',
      type: FONT_HUD_TYPE_NORMAL,
      interfaceSkin,
      gameBoyFilter,
      align: 'center',
    });
  }
}

/**
 * AS3 `ScreenManager.showOpeningLogos()` Exploding Rabbit splash screen (`512×480` black canvas).
 */
export function drawBootLogoScreen(
  ctx: CanvasRenderingContext2D,
  scale: number
): void {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 512, 480);

  const logoUrl = assets.assetsManifest?.logo;
  const img = assets.getImageSync(logoUrl);
  if (img && scale > 0.01) {
    ctx.save();
    ctx.translate(256 + 20, 240);
    ctx.scale(scale, scale);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();
  }
}

/**
 * AS3 `TitleLevel.as` overlay: `TitleBmp` at `(52, 60)`, `"Ver 3.1.21"` at `(16, 454)`,
 * and blinking `"Click screen or press\nany key to begin"` every 500ms after 5000ms wait.
 */
export function drawTitleOverlay(
  ctx: CanvasRenderingContext2D,
  opts: {
    interfaceSkin: number;
    mapSkin: number;
    gameBoyFilter: boolean;
    titleElapsedMs: number;
    menuOpen: boolean;
  }
): void {
  const { interfaceSkin, mapSkin, gameBoyFilter, titleElapsedMs, menuOpen } = opts;
  const titleClip = assets.getClip('TitleBmp');
  const titleLayer = titleClip?.frames?.[0]?.layers?.[0];
  const titleW = titleLayer ? titleLayer.uv[2] * 2 : 408;

  assets.drawClipFrame(ctx, 'TitleBmp', 0, Math.round(256 - titleW / 2), 60, {
    charId: 'mario',
    charSkin: 0,
    mapSkin,
    enemySkin: mapSkin,
    interfaceSkin,
    themeNum: 1,
    setNum: 1,
    gameBoyFilter,
  });

  // Version text disappears once prompt begins blinking (matches TitleLevel.clickScreenTxtTmrHandler)
  const blinkPhaseMs = titleElapsedMs - 5000;
  const blinkedOnce = blinkPhaseMs >= 500;
  if (!blinkedOnce) {
    drawBitmapText(ctx, {
      text: 'Ver 3.1.21',
      x: 16,
      y: 454,
      font: 'menu',
      type: FONT_MENU_TYPE_NORMAL,
      interfaceSkin,
      gameBoyFilter,
    });
  }

  if (!menuOpen && blinkPhaseMs >= 500 && Math.floor(blinkPhaseMs / 500) % 2 === 1) {
    drawBitmapText(ctx, {
      text: 'Click screen or press\nany key to begin',
      x: 256,
      y: 240,
      font: 'hud',
      type: FONT_HUD_TYPE_NORMAL,
      interfaceSkin,
      gameBoyFilter,
      multiline: true,
      center: true,
      align: 'center',
    });
  }
}

/**
 * Exact AS3 `InformativeBlackScreen.as` (`PRE_LEVEL`, `TIME_UP`, `GAME_OVER` -> `CONTINUE? YES/NO`).
 */
export function drawInformativeBlackScreen(
  ctx: CanvasRenderingContext2D,
  opts: {
    kind: 'pre_level' | 'time_up' | 'game_over';
    charId: CharacterId;
    charSkin: number;
    lives: number;
    score: number;
    coins: number;
    levelId: string;
    timeLeft?: number;
    showContinueMenu: boolean;
    continueSelection: 0 | 1; // 0 = Yes, 1 = No
    settings: GameSettingsState;
    nowMs: number;
  }
): { hitboxes: UiHitbox[] } {
  const { settings, charId, charSkin, nowMs } = opts;
  const effInterfaceSkin = settings.interfaceSkin < 0 ? settings.mapSkin : settings.interfaceSkin;
  const gb = settings.gameBoyFilter;
  const hitboxes: UiHitbox[] = [];

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 512, 480);

  drawTopScreenTextHud(ctx, {
    charId,
    charSkin,
    score: opts.score,
    coins: opts.coins,
    levelId: opts.levelId,
    timeLeft: opts.timeLeft ?? 400,
    powerTier: 0,
    subWeapon: 'none',
    ammo: 0,
    upgrades: [],
    showTime: opts.kind === 'pre_level',
    showTimeLabel: true,
    settings,
    mapSkin: settings.mapSkin,
    interfaceSkin: effInterfaceSkin,
    nowMs,
  });

  if (opts.kind === 'pre_level') {
    drawBitmapText(ctx, {
      text: `WORLD ${opts.levelId}`,
      x: 256,
      y: 174,
      font: 'hud',
      type: FONT_HUD_TYPE_NORMAL,
      interfaceSkin: effInterfaceSkin,
      gameBoyFilter: gb,
      align: 'center',
    });

    drawHeroStandSprite(ctx, charId, charSkin, 0, 206, 240, {
      mapSkin: settings.mapSkin,
      interfaceSkin: effInterfaceSkin,
      gameBoyFilter: gb,
    });

    drawBitmapText(ctx, {
      text: '*',
      x: 242,
      y: 224,
      font: 'hud',
      type: FONT_HUD_TYPE_NORMAL,
      interfaceSkin: effInterfaceSkin,
      gameBoyFilter: gb,
    });
    const livesStr = settings.cheats.infiniteLives ? '99' : String(Math.max(0, opts.lives)).padStart(2, ' ');
    drawBitmapText(ctx, {
      text: livesStr,
      x: 269,
      y: 225,
      font: 'hud',
      type: FONT_HUD_TYPE_NORMAL,
      interfaceSkin: effInterfaceSkin,
      gameBoyFilter: gb,
    });
  } else if (opts.kind === 'time_up') {
    drawBitmapText(ctx, {
      text: 'TIME UP',
      x: 256,
      y: 228,
      font: 'hud',
      type: FONT_HUD_TYPE_NORMAL,
      interfaceSkin: effInterfaceSkin,
      gameBoyFilter: gb,
      align: 'center',
    });
  } else if (opts.kind === 'game_over') {
    if (!opts.showContinueMenu) {
      drawBitmapText(ctx, {
        text: 'GAME OVER',
        x: 256,
        y: 228,
        font: 'hud',
        type: FONT_HUD_TYPE_NORMAL,
        interfaceSkin: effInterfaceSkin,
        gameBoyFilter: gb,
        align: 'center',
      });
    } else {
      drawBitmapText(ctx, {
        text: 'CONTINUE?',
        x: 256,
        y: 196,
        font: 'menu',
        type: FONT_MENU_TYPE_CREDITS,
        interfaceSkin: effInterfaceSkin,
        gameBoyFilter: gb,
        align: 'center',
      });
      const yesY = 232;
      const noY = 264;
      const yesSel = opts.continueSelection === 0;
      drawBitmapText(ctx, {
        text: 'yes',
        x: 220,
        y: yesY,
        font: 'menu',
        type: yesSel ? FONT_MENU_TYPE_SELECTED : FONT_MENU_TYPE_NORMAL,
        interfaceSkin: effInterfaceSkin,
        gameBoyFilter: gb,
      });
      drawBitmapText(ctx, {
        text: 'no',
        x: 220,
        y: noY,
        font: 'menu',
        type: !yesSel ? FONT_MENU_TYPE_SELECTED : FONT_MENU_TYPE_NORMAL,
        interfaceSkin: effInterfaceSkin,
        gameBoyFilter: gb,
      });
      const selFrame = Math.floor(nowMs / 120) % 4;
      assets.drawClipFrame(
        ctx,
        'MushroomSelector',
        selFrame,
        196,
        (yesSel ? yesY : noY) + 6,
        {
          charId: 'mario',
          charSkin: 0,
          mapSkin: effInterfaceSkin,
          enemySkin: effInterfaceSkin,
          interfaceSkin: effInterfaceSkin,
          themeNum: 1,
          setNum: 1,
          gameBoyFilter: gb,
        }
      );
      hitboxes.push(
        { id: 'continue_yes', index: 0, x: 184, y: yesY - 4, w: 140, h: 26 },
        { id: 'continue_no', index: 1, x: 184, y: noY - 4, w: 140, h: 26 }
      );
    }
  }

  return { hitboxes };
}

/**
 * AS3 `ScreenManager.displayThankYouText` + `addTxtTmrHandler` + scrolling credits.
 */
export function drawDungeonRescueOverlay(
  ctx: CanvasRenderingContext2D,
  opts: {
    thankText: string;
    secondLineText?: string | null;
    interfaceSkin: number;
    gameBoyFilter: boolean;
    creditsScrollY?: number | null;
    creditsText?: string | null;
  }
): void {
  const { interfaceSkin, gameBoyFilter } = opts;

  if (opts.creditsScrollY !== null && opts.creditsScrollY !== undefined && opts.creditsText) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 96, 512, 384);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 64, 512, 416);
    ctx.clip();
    drawBitmapText(ctx, {
      text: opts.creditsText,
      x: 256,
      y: opts.creditsScrollY,
      font: 'menu',
      type: FONT_MENU_TYPE_CREDITS,
      interfaceSkin,
      gameBoyFilter,
      multiline: true,
      textBlockWidth: 450,
      center: true,
      align: 'center',
    });
    ctx.restore();
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 512, 64);
    return;
  }

  drawBitmapText(ctx, {
    text: opts.thankText,
    x: 256,
    y: 150,
    font: 'hud',
    type: FONT_HUD_TYPE_NORMAL,
    interfaceSkin,
    gameBoyFilter,
    align: 'center',
  });

  if (opts.secondLineText) {
    const isFinal = opts.secondLineText === 'Your quest is over.';
    drawBitmapText(ctx, {
      text: opts.secondLineText,
      x: 256,
      y: isFinal ? 200 : 220,
      font: 'hud',
      type: FONT_HUD_TYPE_NORMAL,
      interfaceSkin,
      gameBoyFilter,
      multiline: !isFinal,
      textBlockWidth: isFinal ? undefined : 360,
      center: true,
      align: 'center',
    });
  }
}

export function getSkinPreviewDimensions(charId: CharacterId, tier = 0): { w: number; h: number } {
  const base: Record<CharacterId, [number, number]> = {
    mario: tier > 0 ? [26, 36] : [26, 26],
    luigi: tier > 0 ? [26, 36] : [26, 26],
    link: [21, 21],
    megaman: [33, 33],
    bass: [33, 33],
    samus: [30, 38],
    simon: [23, 34],
    bill: [35, 38],
    ryu: [30, 36],
    sophia: [36, 24],
  };
  const [bw, bh] = base[charId] || [26, 26];
  return { w: bw * 2 + 4, h: bh * 2 + 4 };
}

export function getMapSkinShortName(skinNum: number): string {
  const names = [
    'SMB NES',
    'SMB SNES',
    'SML2',
    'SMB3 NES',
    'SMB3 SNES',
    'Demon Returns',
    'Blaster Master',
    'Invisible',
    'Atari',
    'Zelda II',
    'SMW',
    'SMB: Lost Levels',
    'SMB2 NES',
    'SMB2 SNES',
    'SMB Special',
    'Castlevania',
    'SMB: ANN',
  ];
  return names[skinNum] || MAP_SKIN_SETS[skinNum]?.shortName || `Skin ${skinNum}`;
}
