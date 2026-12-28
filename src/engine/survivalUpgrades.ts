/**
 * Pure progression primitives mirroring StatManager's upgrade-tier lifecycle.
 * Character-specific source catalogs and pickup-effect mappings are intentionally
 * supplied by callers; unsupported effects must not be inferred here.
 */
import {
  chooseSurvivalMaxTierFallback,
  SURVIVAL_CHARACTER_UPGRADE_CATALOGS,
} from './survivalUpgradeCatalog';

export interface SurvivalUpgradeSelectionContext {
  /** The original Character.canGetMushroom getter, including Classic power-up mode. */
  canGetMushroom: boolean;
  /** True for MarioBase instances (Mario and Luigi). */
  isMarioBase: boolean;
  /** GameSettings.powerupMode === PowerupMode.Classic. */
  classicPowerupMode: boolean;
  characterId: string;
  /** Runtime-resolved character-specific weapon grants omitted from static catalogs. */
  classicMushroomBonusUpgrades?: readonly string[];
  classicFireFlowerBonusUpgrades?: readonly string[];
  /** Runtime weapon IDs removed by the original Classic Mushroom damage rule. */
  classicMushroomLossBonusUpgrades?: readonly string[];
  /** Runtime weapon IDs removed by the original Classic Fire Flower damage rule. */
  classicFireFlowerLossBonusUpgrades?: readonly string[];
}

export interface SurvivalUpgradeProgress {
  masterTiers: readonly (readonly string[])[];
  available: string[];
  obtained: string[];
  viewed: string[];
  currentTier: number;
  replaceableUpgrades: Readonly<Record<string, string>>;
}

export function createSurvivalUpgradeProgress(
  masterTiers: readonly (readonly string[])[],
  obtained: readonly string[] = [],
  replaceableUpgrades: Readonly<Record<string, string>> = {}
): SurvivalUpgradeProgress {
  const progress: SurvivalUpgradeProgress = {
    masterTiers: masterTiers.map((tier) => [...tier]),
    available: [],
    obtained: [...new Set(obtained)],
    viewed: [],
    currentTier: 0,
    replaceableUpgrades: { ...replaceableUpgrades },
  };
  return setSurvivalUpgradeTier(progress, 0);
}

function resolveUnobtainedUpgrade(progress: SurvivalUpgradeProgress, upgrade: string): string | null {
  const candidate = progress.obtained.includes(upgrade)
    ? progress.replaceableUpgrades[upgrade]
    : upgrade;
  return candidate && !progress.obtained.includes(candidate) ? candidate : null;
}

/** Mirrors StatManager.getNextAvailableTier, including its asymmetric wraparound scan. */
export function getNextSurvivalUpgradeTier(progress: SurvivalUpgradeProgress): number {
  const maxTier = progress.masterTiers.length - 1;
  if (maxTier < 0) return -1;
  let tierStart = progress.currentTier + 1;
  if (tierStart > maxTier) tierStart = 0;

  for (let tier = tierStart; tier <= maxTier; tier += 1) {
    if (progress.masterTiers[tier].some((upgrade) => resolveUnobtainedUpgrade(progress, upgrade))) {
      return tier;
    }
  }
  if (tierStart === 0) return -1;

  // The original AS3 wraparound pass checks only the declared upgrade IDs.
  // Unlike the forward pass above, it does not resolve replacement IDs.
  for (let tier = 0; tier <= tierStart; tier += 1) {
    if (progress.masterTiers[tier].some((upgrade) => !progress.obtained.includes(upgrade))) {
      return tier;
    }
  }
  return -1;
}

/** Mirrors StatManager.setTier: reset viewed candidates and add the new tier. */
export function setSurvivalUpgradeTier(
  progress: SurvivalUpgradeProgress,
  tier: number
): SurvivalUpgradeProgress {
  if (tier < 0 || tier >= progress.masterTiers.length) return progress;
  const available = [...progress.available];
  for (const upgrade of progress.masterTiers[tier]) {
    const candidate = resolveUnobtainedUpgrade(progress, upgrade);
    if (candidate && !available.includes(candidate)) available.push(candidate);
  }
  return { ...progress, currentTier: tier, available, viewed: [] };
}

/**
 * Mirrors getRandomUpgrade's viewed filtering and tier advancement.
 * The random source is injectable so callers can reproduce and test choices.
 */
export function chooseSurvivalUpgrade(
  progress: SurvivalUpgradeProgress,
  random: () => number = Math.random
): { progress: SurvivalUpgradeProgress; upgrade: string | null } {
  let next = {
    ...progress,
    available: progress.available.filter((upgrade) => !progress.viewed.includes(upgrade)),
  };
  if (next.available.length === 0) {
    const tier = getNextSurvivalUpgradeTier(next);
    if (tier === -1) return { progress: next, upgrade: null };
    next = setSurvivalUpgradeTier(next, tier);
  }
  if (next.available.length === 0) return { progress: next, upgrade: null };
  const index = Math.min(next.available.length - 1, Math.max(0, Math.floor(random() * next.available.length)));
  return { progress: next, upgrade: next.available[index] };
}

/** Mirrors Pickup's call to StatManager.prepareNextUpgrade on spawn. */
export function prepareSurvivalUpgrade(
  progress: SurvivalUpgradeProgress,
  upgrade: string
): SurvivalUpgradeProgress {
  const available = progress.available.filter((candidate) => candidate !== upgrade);
  const viewed = upgrade === 'mushroom' || upgrade === 'fireFlower'
    ? progress.viewed
    : [...new Set([...progress.viewed, upgrade])];
  const next = { ...progress, available, viewed };
  if (available.length > 0) return next;
  return setSurvivalUpgradeTier(next, getNextSurvivalUpgradeTier(next));
}

/** Mirrors addCharUpgrade's available removal and replacement insertion. */
export function recordSurvivalUpgradeObtained(
  progress: SurvivalUpgradeProgress,
  upgrade: string
): SurvivalUpgradeProgress {
  const obtained = [...new Set([...progress.obtained, upgrade])];
  const available = progress.available.filter((candidate) => candidate !== upgrade);
  const replacement = progress.replaceableUpgrades[upgrade];
  if (replacement && !obtained.includes(replacement) && !available.includes(replacement)) {
    available.push(replacement);
  }
  return { ...progress, obtained, available };
}

/**
 * Mirrors StatManager.getRandomUpgrade's complete selection order.
 * Mushroom/Fire Flower are priority pickups; max-tier rewards are selected
 * only after the tier selector reports exhaustion.
 */
export function chooseSurvivalRandomUpgrade(
  progress: SurvivalUpgradeProgress,
  context: SurvivalUpgradeSelectionContext,
  random: () => number = Math.random
): { progress: SurvivalUpgradeProgress; upgrade: string | null } {
  if (context.canGetMushroom) {
    if (!progress.obtained.includes('mushroom')) {
      return { progress, upgrade: 'mushroom' };
    }
    if (context.isMarioBase || context.classicPowerupMode) {
      return { progress, upgrade: 'fireFlower' };
    }
  }

  const selection = chooseSurvivalUpgrade(progress, random);
  if (selection.upgrade !== null) return selection;
  return {
    progress: selection.progress,
    upgrade: chooseSurvivalMaxTierFallback(context.characterId, random),
  };
}

/** Mirrors removeCharUpgrade: removal does not restore tier availability. */
function removeSurvivalUpgradeObtained(
  progress: SurvivalUpgradeProgress,
  upgrade: string
): SurvivalUpgradeProgress {
  return {
    ...progress,
    obtained: progress.obtained.filter((candidate) => candidate !== upgrade),
  };
}

/**
 * Mirrors Character.takeDamage in Classic Mode. The original uses
 * removeWithoutMushroom=true, so neverLoseUpgrades does not protect these IDs.
 */
export function applySurvivalClassicDamageLoss(
  progress: SurvivalUpgradeProgress,
  hadFireFlower: boolean,
  loseEverything: boolean,
  context: SurvivalUpgradeSelectionContext
): SurvivalUpgradeProgress {
  const catalog = SURVIVAL_CHARACTER_UPGRADE_CATALOGS[context.characterId];
  let next = progress;

  const remove = (upgrade: string) => {
    next = removeSurvivalUpgradeObtained(next, upgrade);
  };

  if (hadFireFlower) {
    remove('fireFlower');
    const fireFlowerLosses = [
      ...(catalog?.classicFireFlowerLossUpgrades ?? catalog?.classicFireFlowerUpgrades ?? []),
      ...(context.classicFireFlowerLossBonusUpgrades ?? []),
    ];
    for (const upgrade of fireFlowerLosses) remove(upgrade);
  }

  if (loseEverything || !hadFireFlower) {
    remove('mushroom');
    const mushroomLosses = [
      ...(catalog?.classicMushroomLossUpgrades ?? catalog?.classicMushroomUpgrades ?? []),
      ...(context.classicMushroomLossBonusUpgrades ?? []),
    ];
    for (const upgrade of mushroomLosses) remove(upgrade);
  }

  return next;
}

/** Mirrors addCharUpgrade's recursive Mushroom/Fire Flower bonus grants. */
function recordSurvivalUpgradeWithBonuses(
  progress: SurvivalUpgradeProgress,
  upgrade: string,
  bonuses: readonly string[]
): SurvivalUpgradeProgress {
  let next = recordSurvivalUpgradeObtained(progress, upgrade);
  for (const bonus of bonuses) next = recordSurvivalUpgradeObtained(next, bonus);
  return next;
}

/**
 * Projects the two sequential Survival strengthening selections.
 *
 * Each selected pickup is removed from the candidate pool and recorded as
 * obtained before the next selection, so replacements can become eligible
 * between picks. This models progression only; it does not apply pickup effects.
 */
export function chooseSurvivalTierStrengtheningUpgrades(
  progress: SurvivalUpgradeProgress,
  random: () => number = Math.random,
  context?: SurvivalUpgradeSelectionContext
): { progress: SurvivalUpgradeProgress; upgrades: string[] } {
  let next = progress;
  const upgrades: string[] = [];

  for (let pick = 0; pick < 2; pick += 1) {
    const selection = context
      ? chooseSurvivalRandomUpgrade(next, context, random)
      : chooseSurvivalUpgrade(next, random);
    if (selection.upgrade === null) {
      next = selection.progress;
      break;
    }

    const isMaxTierFallback = context
      && (SURVIVAL_CHARACTER_UPGRADE_CATALOGS[context.characterId]?.maxTierFallbacks
        .includes(selection.upgrade) ?? false);
    if (!isMaxTierFallback) {
      next = prepareSurvivalUpgrade(selection.progress, selection.upgrade);
      const catalog = context
        ? SURVIVAL_CHARACTER_UPGRADE_CATALOGS[context.characterId]
        : undefined;
      const bonuses = selection.upgrade === 'mushroom'
        ? context?.classicPowerupMode
          ? [...(catalog?.classicMushroomUpgrades ?? []), ...(context.classicMushroomBonusUpgrades ?? [])]
          : catalog?.mushroomUpgrades ?? []
        : selection.upgrade === 'fireFlower' && context?.classicPowerupMode
          ? [...(catalog?.classicFireFlowerUpgrades ?? []), ...(context.classicFireFlowerBonusUpgrades ?? [])]
          : [];
      next = recordSurvivalUpgradeWithBonuses(next, selection.upgrade, bonuses);
    } else {
      next = selection.progress;
    }
    upgrades.push(selection.upgrade);
  }

  return { progress: next, upgrades };
}

/** Mirrors StatManager.charIsFullyUpgraded, including its Classic Mode rule. */
export function isSurvivalCharacterFullyUpgraded(
  progress: SurvivalUpgradeProgress,
  classicMode = false
): boolean {
  if (classicMode) {
    return progress.obtained.includes('mushroom') && progress.obtained.includes('fireFlower');
  }
  return progress.available.length === 0;
}


export type SurvivalModernDamageResponse = 'keepUpgrades' | 'loseSomeUpgrades' | 'loseAllUpgrades';

export interface SurvivalModernDamageContext {
  characterId: string;
  response: SurvivalModernDamageResponse;
  isMarioBase: boolean;
  difficultyVeryEasy: boolean;
  /** MegaManBase's beforeLoseSomeUpgradesCalled hook. */
  removeOneThirdOfRestorableUpgrades?: boolean;
  /** Injected to make the original random pre-removal deterministic in tests. */
  random?: () => number;
}

export interface SurvivalStoredUpgradeProgress {
  upgrades: string[];
  viewed: string[];
  tier: number;
}

/**
 * Mirrors the non-Classic Character.takeDamage / StatManager.removeAllUpgradesForChar
 * progression changes. Pickup side effects (ammo, weapon runtime state and HUD)
 * remain the responsibility of the gameplay integration layer.
 */
export function applySurvivalModernDamageLoss(
  progress: SurvivalUpgradeProgress,
  context: SurvivalModernDamageContext
): { progress: SurvivalUpgradeProgress; stored: SurvivalStoredUpgradeProgress | null } {
  const catalog = SURVIVAL_CHARACTER_UPGRADE_CATALOGS[context.characterId];
  const neverLose = new Set(catalog?.neverLoseUpgrades ?? []);
  const restorable = new Set(catalog?.restorableUpgrades ?? []);
  const random = context.random ?? Math.random;
  let next = progress;

  const remove = (upgrade: string, ignoreNeverLose = false) => {
    if (!ignoreNeverLose && neverLose.has(upgrade)) return;
    next = removeSurvivalUpgradeObtained(next, upgrade);
  };

  // removeCharUpgrade returns before cascading when Mushroom is protected.
  if (!neverLose.has('mushroom')) {
    remove('mushroom');
    if (!context.difficultyVeryEasy) {
      for (const upgrade of catalog?.mushroomUpgrades ?? []) remove(upgrade);
    }
  }

  if (context.response === 'keepUpgrades') {
    if (context.isMarioBase) remove('fireFlower');
    return { progress: next, stored: null };
  }

  // MegaManBase removes a random one-third of its restorable upgrades before
  // StatManager stores the remaining restorable subset.
  if (context.response === 'loseSomeUpgrades' && context.removeOneThirdOfRestorableUpgrades) {
    const candidates = next.obtained.filter((upgrade) => restorable.has(upgrade));
    const count = Math.max(1, Math.floor(candidates.length / 3));
    if (candidates.length > 0) {
      const selected = new Set<string>();
      // The AS3 loop indexes with count, not candidates.length. Preserve that
      // observable selection bias rather than silently correcting the original.
      while (selected.size < count) {
        const index = Math.min(count - 1, Math.max(0, Math.floor(random() * count)));
        const upgrade = candidates[index];
        if (upgrade) selected.add(upgrade);
      }
      for (const upgrade of selected) remove(upgrade, true);
    }
  }

  const currentUpgrades = [...next.obtained];
  const retained = context.response === 'loseSomeUpgrades'
    ? currentUpgrades.filter((upgrade) => neverLose.has(upgrade))
    : [];
  const storedUpgrades = context.response === 'loseSomeUpgrades' && !context.isMarioBase
    ? currentUpgrades.filter((upgrade) => restorable.has(upgrade))
    : [];
  const stored = context.response === 'loseSomeUpgrades' && !context.isMarioBase && currentUpgrades.length > 0
    ? { upgrades: storedUpgrades, viewed: [...next.viewed], tier: next.currentTier }
    : null;

  const obtained = context.response === 'loseSomeUpgrades'
    ? retained
    : [...(catalog?.startWithUpgrades ?? [])];
  const available = (next.masterTiers[0] ?? []).flatMap((upgrade) => {
    if (obtained.includes(upgrade)) return [];
    return [upgrade];
  });
  if (context.response === 'loseAllUpgrades') {
    for (const upgrade of obtained) {
      const replacement = next.replaceableUpgrades[upgrade];
      if (replacement && !obtained.includes(replacement) && !available.includes(replacement)) {
        available.push(replacement);
      }
    }
  }

  return {
    progress: {
      ...next,
      obtained,
      available,
      viewed: [],
      currentTier: next.masterTiers.length > 0 ? 0 : -1,
    },
    stored,
  };
}


/**
 * Mirrors Character.fakeMushroomUpgrades / StatManager.addStoredUpgrades.
 * Stored tier is intentionally not restored: the original call is commented out.
 */
export function restoreSurvivalStoredUpgrades(
  progress: SurvivalUpgradeProgress,
  stored: SurvivalStoredUpgradeProgress | null,
  characterId: string
): SurvivalUpgradeProgress {
  if (!stored) return progress;
  const catalog = SURVIVAL_CHARACTER_UPGRADE_CATALOGS[characterId];
  const single = new Set(catalog?.singleUpgrades ?? []);
  let next = { ...progress, viewed: [...stored.viewed] };

  for (const upgrade of stored.upgrades) {
    if (single.has(upgrade)) {
      next = {
        ...next,
        obtained: next.obtained.filter((candidate) => !single.has(candidate) || candidate === upgrade),
      };
    }
    next = recordSurvivalUpgradeObtained(next, upgrade);
  }

  return next;
}
