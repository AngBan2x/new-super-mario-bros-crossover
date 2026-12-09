/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CharacterId, HeroEntity, SubWeaponId } from '../types';

export interface CharacterUpgradeSpec {
  tiers: string[][];
  mushroomUpgrades: string[];
  neverLoseUpgrades: string[];
  restorableUpgrades: string[];
  startWithUpgrades: string[];
  singleUpgrades: string[];
  replaceableUpgrades: Record<string, string>;
  canGetMushroomBase: boolean;
  maxTierFallback?: (random: () => number) => string | null;
}

const MEGA_WEAPONS = [
  'UPG_superArm',
  'UPG_metalBlade',
  'UPG_hardKnuckle',
  'UPG_pharaohShot',
  'UPG_chargeKick',
  'UPG_flameBlast',
  'UPG_magmaBazooka',
  'UPG_waterShield',
  'UPG_screwCrusher',
];

const SIMON_SUBWEAPONS = [
  'UPG_dagger',
  'UPG_holyWater',
  'UPG_stopWatch',
  'UPG_cross',
  'UPG_axe',
];

const RYU_SUBWEAPONS = [
  'UPG_shuriken',
  'UPG_artOfFireWheel',
  'UPG_windmillShuriken',
  'UPG_fireDragonBall',
  'UPG_jumpSlash',
];

const BILL_WEAPONS = [
  'UPG_laser',
  'UPG_flare',
  'UPG_machine',
  'UPG_spread',
];

export const CHARACTER_UPGRADE_SPECS: Record<CharacterId, CharacterUpgradeSpec> = {
  mario: {
    tiers: [['UPG_fireFlower']],
    mushroomUpgrades: [],
    neverLoseUpgrades: [],
    restorableUpgrades: [],
    startWithUpgrades: [],
    singleUpgrades: [],
    replaceableUpgrades: {},
    canGetMushroomBase: true,
  },
  luigi: {
    tiers: [['UPG_fireFlower']],
    mushroomUpgrades: [],
    neverLoseUpgrades: [],
    restorableUpgrades: [],
    startWithUpgrades: [],
    singleUpgrades: [],
    replaceableUpgrades: {},
    canGetMushroomBase: true,
  },
  link: {
    tiers: [
      ['UPG_magicBoomerang', 'UPG_bow', 'UPG_redRing', 'UPG_magicSword'],
      ['UPG_bombBag', 'UPG_quiver'],
    ],
    mushroomUpgrades: ['UPG_blueRing'],
    neverLoseUpgrades: ['UPG_bow', 'UPG_bomb', 'UPG_quiver', 'UPG_bombBag', 'UPG_magicSword'],
    restorableUpgrades: ['UPG_magicBoomerang'],
    startWithUpgrades: [],
    singleUpgrades: [],
    replaceableUpgrades: {},
    canGetMushroomBase: true,
    maxTierFallback: (rng) => (rng() < 0.5 ? 'REG_arrowAmmo' : 'REG_bombAmmo'),
  },
  samus: {
    tiers: [
      ['UPG_iceBeam', 'UPG_waveBeam', 'UPG_variaSuit', 'UPG_screwAttack'],
      ['UPG_missileExpansion'],
    ],
    mushroomUpgrades: ['UPG_longBeam'],
    neverLoseUpgrades: ['UPG_missile', 'UPG_morphBall', 'UPG_missileExpansion'],
    restorableUpgrades: ['UPG_screwAttack', 'UPG_highJump', 'UPG_variaSuit'],
    startWithUpgrades: ['UPG_morphBall'],
    singleUpgrades: ['UPG_iceBeam', 'UPG_waveBeam'],
    replaceableUpgrades: {},
    canGetMushroomBase: true,
    maxTierFallback: () => 'REG_missileAmmo',
  },
  megaman: {
    tiers: [MEGA_WEAPONS],
    mushroomUpgrades: ['UPG_chargeShot'],
    neverLoseUpgrades: [...MEGA_WEAPONS, 'UPG_rushCoil', 'UPG_energyBalancer'],
    restorableUpgrades: [...MEGA_WEAPONS],
    startWithUpgrades: ['UPG_rushCoil'],
    singleUpgrades: [],
    replaceableUpgrades: Object.fromEntries(
      [...MEGA_WEAPONS, 'UPG_rushCoil'].map((w) => [w, 'UPG_energyBalancer'])
    ),
    canGetMushroomBase: true,
    maxTierFallback: () => 'REG_weaponEnergyBig',
  },
  bass: {
    tiers: [MEGA_WEAPONS],
    mushroomUpgrades: [],
    neverLoseUpgrades: [...MEGA_WEAPONS, 'UPG_energyBalancer'],
    restorableUpgrades: [...MEGA_WEAPONS],
    startWithUpgrades: [],
    singleUpgrades: [],
    replaceableUpgrades: Object.fromEntries(
      MEGA_WEAPONS.map((w) => [w, 'UPG_energyBalancer'])
    ),
    canGetMushroomBase: true,
    maxTierFallback: () => 'REG_weaponEnergyBig',
  },
  simon: {
    tiers: [['UPG_whipLevel3'], [...SIMON_SUBWEAPONS, 'UPG_double']],
    mushroomUpgrades: ['UPG_whipLevel2'],
    neverLoseUpgrades: [...SIMON_SUBWEAPONS, 'UPG_double', 'UPG_triple'],
    restorableUpgrades: [],
    startWithUpgrades: ['UPG_dagger'],
    singleUpgrades: [...SIMON_SUBWEAPONS],
    replaceableUpgrades: { UPG_double: 'UPG_triple' },
    canGetMushroomBase: true,
  },
  bill: {
    tiers: [BILL_WEAPONS],
    mushroomUpgrades: [],
    neverLoseUpgrades: ['UPG_rapid1', 'UPG_rapid2'],
    restorableUpgrades: [],
    startWithUpgrades: [],
    singleUpgrades: [...BILL_WEAPONS],
    replaceableUpgrades: {
      UPG_laser: 'UPG_rapid1',
      UPG_flare: 'UPG_rapid1',
      UPG_machine: 'UPG_rapid1',
      UPG_spread: 'UPG_rapid1',
      UPG_rapid1: 'UPG_rapid2',
    },
    canGetMushroomBase: false,
  },
  ryu: {
    tiers: [['UPG_swordExtension'], [...RYU_SUBWEAPONS, 'UPG_scroll']],
    mushroomUpgrades: [],
    neverLoseUpgrades: [...RYU_SUBWEAPONS, 'UPG_scroll'],
    restorableUpgrades: [],
    startWithUpgrades: ['UPG_shuriken'],
    singleUpgrades: [...RYU_SUBWEAPONS],
    replaceableUpgrades: {},
    canGetMushroomBase: true,
  },
  sophia: {
    tiers: [['UPG_hover', 'UPG_crusher', 'UPG_wallClimb']],
    mushroomUpgrades: ['UPG_hyper'],
    neverLoseUpgrades: ['UPG_missile', 'UPG_homingMissile'],
    restorableUpgrades: ['UPG_wallClimb', 'UPG_ceilingClimb', 'UPG_hover'],
    startWithUpgrades: [],
    singleUpgrades: [],
    replaceableUpgrades: { UPG_wallClimb: 'UPG_ceilingClimb' },
    canGetMushroomBase: true,
    maxTierFallback: (rng) => (rng() < 0.5 ? 'REG_homingMissileAmmo' : 'REG_missileAmmo'),
  },
};

const UPGRADE_ALIASES: Record<string, string> = {
  mushroom: 'UPG_mushroom',
  UPG_mushroom: 'mushroom',
  fireFlower: 'UPG_fireFlower',
  UPG_fireFlower: 'fireFlower',
  hyper: 'UPG_hyper',
  UPG_hyper: 'hyper',
  crusher: 'UPG_crusher',
  UPG_crusher: 'crusher',
  magicSword: 'UPG_magicSword',
  UPG_magicSword: 'magicSword',
  magicShield: 'UPG_magicShield',
  UPG_magicShield: 'magicShield',
  whipLevel2: 'UPG_whipLevel2',
  UPG_whipLevel2: 'whipLevel2',
  whipLevel3: 'UPG_whipLevel3',
  UPG_whipLevel3: 'whipLevel3',
  swordExtension: 'UPG_swordExtension',
  UPG_swordExtension: 'swordExtension',
  jumpSlash: 'UPG_jumpSlash',
  UPG_jumpSlash: 'jumpSlash',
  longBeam: 'UPG_longBeam',
  UPG_longBeam: 'longBeam',
  iceBeam: 'UPG_iceBeam',
  UPG_iceBeam: 'iceBeam',
  waveBeam: 'UPG_waveBeam',
  UPG_waveBeam: 'waveBeam',
  highJump: 'UPG_highJump',
  UPG_highJump: 'highJump',
  screwAttack: 'UPG_screwAttack',
  UPG_screwAttack: 'screwAttack',
  morphBall: 'UPG_morphBall',
  UPG_morphBall: 'morphBall',
  bomb: 'UPG_bomb',
  UPG_bomb: 'bomb',
};

export const UPGRADE_TO_SUBWEAPON: Record<string, SubWeaponId> = {
  UPG_fireFlower: 'fire_flower',
  UPG_shortBoomerang: 'boomerang',
  UPG_magicBoomerang: 'magic_boomerang',
  UPG_bow: 'bow',
  UPG_bomb: 'bomb',
  UPG_superArm: 'super_arm',
  UPG_metalBlade: 'metal_blade',
  UPG_hardKnuckle: 'hard_knuckle',
  UPG_pharaohShot: 'pharaoh_shot',
  UPG_chargeKick: 'charge_kick',
  UPG_flameBlast: 'flame_blast',
  UPG_magmaBazooka: 'magma_bazooka',
  UPG_waterShield: 'water_shield',
  UPG_screwCrusher: 'screw_crusher',
  UPG_rushCoil: 'rush_coil',
  UPG_missile: 'missile',
  UPG_iceBeam: 'ice_beam',
  UPG_waveBeam: 'wave_beam',
  UPG_dagger: 'dagger',
  UPG_axe: 'axe',
  UPG_cross: 'cross',
  UPG_holyWater: 'holy_water',
  UPG_stopWatch: 'stopwatch',
  UPG_machine: 'machine_gun',
  UPG_spread: 'spread_gun',
  UPG_laser: 'laser_gun',
  UPG_flare: 'flare_gun',
  UPG_shuriken: 'shuriken',
  UPG_windmillShuriken: 'windmill_shuriken',
  UPG_artOfFireWheel: 'fire_wheel',
  UPG_fireDragonBall: 'fire_wheel',
};

export function toCanonicalUpgradeKey(key: string): string {
  return key.startsWith('UPG_') || key.startsWith('REG_')
    ? key
    : UPGRADE_ALIASES[key] ?? key;
}

export function hasCharUpgrade(p: HeroEntity, key: string): boolean {
  if (key === 'UPG_mushroom' || key === 'mushroom') {
    return p.powerTier >= 1 || p.upgrades.includes('mushroom') || p.upgrades.includes('UPG_mushroom');
  }
  const alias = UPGRADE_ALIASES[key];
  return p.upgrades.includes(key) || (alias !== undefined && p.upgrades.includes(alias));
}

export function addUpgradeFlag(p: HeroEntity, key: string): void {
  const canonical = toCanonicalUpgradeKey(key);
  if (!p.upgrades.includes(canonical)) p.upgrades.push(canonical);
  const alias = UPGRADE_ALIASES[canonical];
  if (alias && !p.upgrades.includes(alias)) p.upgrades.push(alias);
}

export function removeUpgradeFlag(p: HeroEntity, key: string): void {
  const canonical = toCanonicalUpgradeKey(key);
  const alias = UPGRADE_ALIASES[canonical];
  p.upgrades = p.upgrades.filter((u) => u !== key && u !== canonical && u !== alias);
}

function getViewedList(p: HeroEntity): string[] {
  const list = p.viewedUpgrades ?? (p.viewedUpgrades = []);
  if (p.type === 'sophia' && p.sophiaViewedUpgrades) {
    for (const item of p.sophiaViewedUpgrades) {
      if (!list.includes(item)) list.push(item);
    }
  }
  return list;
}

function markViewedUpgrade(p: HeroEntity, upg: string): void {
  const list = getViewedList(p);
  if (!list.includes(upg)) list.push(upg);
  if (p.type === 'sophia') {
    const sophiaList = p.sophiaViewedUpgrades ?? (p.sophiaViewedUpgrades = []);
    if (!sophiaList.includes(upg)) sophiaList.push(upg);
  }
}

function clearViewedUpgrades(p: HeroEntity): void {
  p.viewedUpgrades = [];
  if (p.type === 'sophia') {
    p.sophiaViewedUpgrades = [];
  }
}

function getNextAvailableTier(p: HeroEntity, spec: CharacterUpgradeSpec): number {
  const maxTier = spec.tiers.length - 1;
  if (maxTier < 0) return -1;
  const currentTier = p.upgradeTier ?? 0;
  const viewed = getViewedList(p);
  const startTier = currentTier + 1;
  const tierStart = startTier > maxTier ? 0 : startTier;

  for (let t = tierStart; t <= maxTier; t++) {
    for (const raw of spec.tiers[t]) {
      let candidate = raw;
      if (hasCharUpgrade(p, candidate)) {
        candidate = spec.replaceableUpgrades[candidate] ?? candidate;
      }
      if (
        candidate &&
        !hasCharUpgrade(p, candidate) &&
        (t !== currentTier || !viewed.includes(candidate))
      ) {
        return t;
      }
    }
  }
  if (tierStart === 0) return -1;
  for (let t = 0; t <= tierStart && t <= maxTier; t++) {
    for (const raw of spec.tiers[t]) {
      let candidate = raw;
      if (hasCharUpgrade(p, candidate)) {
        candidate = spec.replaceableUpgrades[candidate] ?? candidate;
      }
      if (
        candidate &&
        !hasCharUpgrade(p, candidate) &&
        (t !== currentTier || !viewed.includes(candidate))
      ) {
        return t;
      }
    }
  }
  return -1;
}

function setUpgradeTier(p: HeroEntity, spec: CharacterUpgradeSpec, tierNum: number): void {
  if (tierNum < 0 || tierNum >= spec.tiers.length) return;
  clearViewedUpgrades(p);
  const avail: string[] = [];
  for (const raw of spec.tiers[tierNum]) {
    let candidate = raw;
    if (hasCharUpgrade(p, candidate)) {
      candidate = spec.replaceableUpgrades[candidate] ?? '';
    }
    if (candidate && !hasCharUpgrade(p, candidate) && !avail.includes(candidate)) {
      avail.push(candidate);
    }
  }
  p.upgradeTier = tierNum;
  p.availableUpgrades = avail;
}

function getEligibleTierCandidates(p: HeroEntity, spec: CharacterUpgradeSpec): string[] {
  const viewed = getViewedList(p);
  const tierIdx = p.upgradeTier ?? 0;
  const basePool =
    p.availableUpgrades && p.availableUpgrades.length > 0
      ? p.availableUpgrades
      : spec.tiers[tierIdx] ?? [];

  const resolved: string[] = [];
  for (const raw of basePool) {
    let candidate = raw;
    if (hasCharUpgrade(p, candidate)) {
      const replacement = spec.replaceableUpgrades[candidate];
      if (!replacement || hasCharUpgrade(p, replacement)) continue;
      candidate = replacement;
    }
    if (!hasCharUpgrade(p, candidate) && !viewed.includes(candidate) && !resolved.includes(candidate)) {
      resolved.push(candidate);
    }
  }
  return resolved;
}

/**
 * Exact AS3 `StatManager.getRandomUpgrade()` + `prepareNextUpgrade()` port.
 */
export function selectAndPrepareNextUpgrade(
  p: HeroEntity,
  classicMode: boolean,
  random: () => number = Math.random
): string {
  const spec = CHARACTER_UPGRADE_SPECS[p.type];
  const canGetMushroom = spec.canGetMushroomBase || classicMode;
  if (canGetMushroom) {
    if (!hasCharUpgrade(p, 'UPG_mushroom')) {
      return 'mushroom';
    }
    if (p.type === 'mario' || p.type === 'luigi' || classicMode) {
      return 'fireFlower';
    }
  }

  let candidates = getEligibleTierCandidates(p, spec);
  if (candidates.length === 0) {
    const nextTier = getNextAvailableTier(p, spec);
    if (nextTier !== -1) {
      setUpgradeTier(p, spec, nextTier);
      candidates = getEligibleTierCandidates(p, spec);
    } else if (spec.maxTierFallback) {
      return spec.maxTierFallback(random) ?? 'mushroom';
    } else {
      return 'mushroom';
    }
  }

  if (candidates.length === 0) {
    return spec.maxTierFallback?.(random) ?? 'mushroom';
  }

  const chosen =
    candidates[Math.min(candidates.length - 1, Math.floor(random() * candidates.length))];
  prepareNextUpgrade(p, chosen);
  return chosen;
}

/**
 * AS3 `StatManager.prepareNextUpgrade(charNum, type)` called on Pickup construction.
 */
export function prepareNextUpgrade(p: HeroEntity, chosen: string): void {
  const spec = CHARACTER_UPGRADE_SPECS[p.type];
  const canonical = toCanonicalUpgradeKey(chosen);
  markViewedUpgrade(p, canonical);
  if (p.availableUpgrades) {
    p.availableUpgrades = p.availableUpgrades.filter((u) => toCanonicalUpgradeKey(u) !== canonical);
  }
  const remaining = getEligibleTierCandidates(p, spec);
  if (remaining.length === 0) {
    const nextTier = getNextAvailableTier(p, spec);
    if (nextTier !== -1) {
      setUpgradeTier(p, spec, nextTier);
    }
  }
}

export function initializeHeroUpgrades(p: HeroEntity, prev?: Partial<HeroEntity>): void {
  const spec = CHARACTER_UPGRADE_SPECS[p.type];
  if (!prev?.upgrades || prev.upgrades.length === 0) {
    for (const startUpg of spec.startWithUpgrades) {
      addUpgradeFlag(p, startUpg);
    }
  }
  if (p.upgradeTier === undefined) {
    p.upgradeTier = 0;
  }
  if (!p.availableUpgrades) {
    setUpgradeTier(p, spec, p.upgradeTier);
  }
  if (p.type === 'link') {
    const baseMax = hasCharUpgrade(p, 'UPG_quiver') || hasCharUpgrade(p, 'UPG_bombBag') ? 40 : 20;
    p.maxAmmo = Math.max(p.maxAmmo, baseMax);
  } else if (p.type === 'ryu') {
    p.maxAmmo = hasCharUpgrade(p, 'UPG_scroll') ? 200 : 99;
  } else if (p.type === 'samus') {
    p.maxAmmo = hasCharUpgrade(p, 'UPG_missileExpansion') ? 99 : 40;
  }
}

export function applySingleExclusionAndReplaceable(p: HeroEntity, upgradeKey: string): void {
  const spec = CHARACTER_UPGRADE_SPECS[p.type];
  const canonical = toCanonicalUpgradeKey(upgradeKey);
  if (spec.singleUpgrades.includes(canonical)) {
    for (const other of spec.singleUpgrades) {
      if (other !== canonical && hasCharUpgrade(p, other)) {
        removeUpgradeFlag(p, other);
        const otherWeapon = UPGRADE_TO_SUBWEAPON[other];
        if (otherWeapon) {
          p.unlockedWeapons = p.unlockedWeapons.filter((w) => w !== otherWeapon);
        }
      }
    }
  }
  addUpgradeFlag(p, canonical);
}

/**
 * Sync weapon/stat flags when upgrades are stripped on damage (Modern or Classic).
 * Returns { storedUpgrades, storedViewedUpgrades, storedUpgradeTier } when `storeUpgrades` is true.
 */
export function stripUpgradesOnDamage(
  p: HeroEntity,
  mode: 'classic' | 'modern',
  response: string,
  difficulty: string,
  classicWeapons?: {
    samus?: SubWeaponId;
    link?: SubWeaponId;
    simonStart?: SubWeaponId;
    simonExtra?: SubWeaponId;
    ryuStart?: SubWeaponId;
    ryuExtra?: SubWeaponId;
  }
): void {
  const spec = CHARACTER_UPGRADE_SPECS[p.type];
  if (mode === 'classic') {
    const hadFireFlower = p.powerTier >= 2 || hasCharUpgrade(p, 'UPG_fireFlower');
    if (hadFireFlower) {
      removeUpgradeFlag(p, 'UPG_fireFlower');
      removeUpgradeFlag(p, 'fireFlower');
      // Remove classicLoseFireFlowerUpgrades
      if (p.type === 'link') {
        for (const u of ['UPG_redRing', 'UPG_magicBoomerang', 'UPG_magicSword']) removeUpgradeFlag(p, u);
      } else if (p.type === 'samus') {
        for (const u of ['UPG_screwAttack', 'UPG_iceBeam', 'UPG_waveBeam']) removeUpgradeFlag(p, u);
        if (classicWeapons?.samus === 'ice_beam' || classicWeapons?.samus === 'wave_beam') {
          p.unlockedWeapons = p.unlockedWeapons.filter((w) => w !== classicWeapons.samus);
        }
      } else if (p.type === 'simon') {
        removeUpgradeFlag(p, 'UPG_whipLevel3');
        removeUpgradeFlag(p, 'UPG_triple');
        p.doubleShotLevel = Math.min(p.doubleShotLevel ?? 1, 2) as 1 | 2 | 3;
      } else if (p.type === 'ryu') {
        removeUpgradeFlag(p, 'UPG_scroll');
        p.maxAmmo = 99;
        p.ammo = Math.min(p.ammo, 99);
      } else if (p.type === 'sophia') {
        for (const u of ['UPG_crusher', 'UPG_wallClimb', 'UPG_ceilingClimb']) removeUpgradeFlag(p, u);
      } else if (p.type === 'bill') {
        p.rapidLevel = 0;
      }
    }
    if (response === 'lose_everything' || !hadFireFlower) {
      removeUpgradeFlag(p, 'UPG_mushroom');
      for (const u of spec.mushroomUpgrades) removeUpgradeFlag(p, u);
      if (p.type === 'link') {
        removeUpgradeFlag(p, 'UPG_blueRing');
        removeUpgradeFlag(p, 'UPG_magicShield');
      } else if (p.type === 'samus') {
        removeUpgradeFlag(p, 'UPG_longBeam');
      } else if (p.type === 'simon') {
        removeUpgradeFlag(p, 'UPG_whipLevel2');
        removeUpgradeFlag(p, 'UPG_double');
        p.doubleShotLevel = 1;
      } else if (p.type === 'ryu') {
        removeUpgradeFlag(p, 'UPG_swordExtension');
      } else if (p.type === 'sophia') {
        removeUpgradeFlag(p, 'UPG_hyper');
        removeUpgradeFlag(p, 'UPG_hover');
      }
    }
    if (response === 'lose_everything') {
      p.upgrades = [];
      p.doubleShotLevel = 1;
      p.rapidLevel = 0;
      for (const startUpg of spec.startWithUpgrades) {
        addUpgradeFlag(p, startUpg);
      }
    }
    return;
  }

  // Modern mode
  removeUpgradeFlag(p, 'UPG_mushroom');
  if (difficulty !== 'very_easy' && difficulty !== 'easy') {
    for (const u of spec.mushroomUpgrades) {
      if (!spec.neverLoseUpgrades.includes(u)) {
        removeUpgradeFlag(p, u);
      }
    }
  } else {
    // Character.as:1325: GameSettings.difficulty != Difficulties.VERY_EASY removes mushroomUpgrades
    if (difficulty !== 'very_easy') {
      for (const u of spec.mushroomUpgrades) {
        if (!spec.neverLoseUpgrades.includes(u)) {
          removeUpgradeFlag(p, u);
        }
      }
    }
  }

  if (response === 'keep') {
    if (p.type === 'mario' || p.type === 'luigi') {
      removeUpgradeFlag(p, 'UPG_fireFlower');
    }
    return;
  }

  const storeUpgrades = response === 'lose_some';
  const currentCanonicals = Array.from(new Set(p.upgrades.map(toCanonicalUpgradeKey)));
  const kept: string[] = [];
  const stored: string[] = [];

  for (const upg of currentCanonicals) {
    if (spec.neverLoseUpgrades.includes(upg)) {
      kept.push(upg);
    }
    if (storeUpgrades && spec.restorableUpgrades.includes(upg)) {
      stored.push(upg);
    }
  }

  if (storeUpgrades && currentCanonicals.length > 0 && p.type !== 'mario' && p.type !== 'luigi') {
    p.storedUpgrades = stored;
    p.storedViewedUpgrades = [...getViewedList(p)];
    p.storedUpgradeTier = p.upgradeTier ?? 0;
  } else {
    p.storedUpgrades = undefined;
    p.storedViewedUpgrades = undefined;
    p.storedUpgradeTier = null;
  }

  p.upgrades = [];
  if (response === 'lose_all') {
    for (const startUpg of spec.startWithUpgrades) {
      addUpgradeFlag(p, startUpg);
    }
    p.doubleShotLevel = 1;
    p.rapidLevel = 0;
    const defSub: SubWeaponId = p.type === 'link' ? 'boomerang' : 'none';
    const startWpn = spec.startWithUpgrades.map((u) => UPGRADE_TO_SUBWEAPON[u]).filter(Boolean) as SubWeaponId[];
    p.unlockedWeapons = startWpn.length > 0 ? startWpn : [defSub];
    p.subWeapon = p.unlockedWeapons[0];
  } else {
    for (const k of kept) {
      addUpgradeFlag(p, k);
    }
    // Sync derived character flags
    if (p.type === 'simon') {
      p.doubleShotLevel = hasCharUpgrade(p, 'UPG_triple') ? 3 : hasCharUpgrade(p, 'UPG_double') ? 2 : 1;
    }
    if (p.type === 'bill') {
      p.rapidLevel = hasCharUpgrade(p, 'UPG_rapid2') ? 2 : hasCharUpgrade(p, 'UPG_rapid1') ? 1 : 0;
    }
    // Filter unlockedWeapons to only weapons corresponding to kept upgrades or defaults
    const allowedWeapons = new Set<SubWeaponId>();
    if (p.type === 'link') allowedWeapons.add('boomerang');
    if (p.type === 'samus') allowedWeapons.add('missile');
    if (p.type === 'sophia') {
      if (p.unlockedWeapons.includes('sophia_missile')) allowedWeapons.add('sophia_missile');
      if (p.unlockedWeapons.includes('homing_missile')) allowedWeapons.add('homing_missile');
    }
    for (const k of kept) {
      const w = UPGRADE_TO_SUBWEAPON[k];
      if (w) allowedWeapons.add(w);
    }
    if (p.type !== 'mario' && p.type !== 'luigi') {
      p.unlockedWeapons = p.unlockedWeapons.filter((w) => allowedWeapons.has(w) || w === 'none');
      if (p.unlockedWeapons.length === 0) p.unlockedWeapons = [p.type === 'link' ? 'boomerang' : 'none'];
      if (!p.unlockedWeapons.includes(p.subWeapon)) {
        p.subWeapon = p.unlockedWeapons[0];
      }
    }
  }

  p.upgradeTier = 0;
  clearViewedUpgrades(p);
  setUpgradeTier(p, spec, 0);
}
