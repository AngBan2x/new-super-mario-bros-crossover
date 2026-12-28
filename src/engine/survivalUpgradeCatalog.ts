/**
 * Source-backed character upgrade declarations for Survival progression.
 *
 * IDs use canonical pickup strings declared by PickupInfo.as so progression state can share identifiers with the TypeScript pickup runtime.
 */
export interface SurvivalCharacterUpgradeCatalog {
  tiers: readonly (readonly string[])[];
  mushroomUpgrades: readonly string[];
  classicMushroomUpgrades: readonly string[];
  classicFireFlowerUpgrades: readonly string[];
  classicMushroomLossUpgrades?: readonly string[];
  classicFireFlowerLossUpgrades?: readonly string[];
  neverLoseUpgrades: readonly string[];
  restorableUpgrades: readonly string[];
  startWithUpgrades: readonly string[];
  singleUpgrades: readonly string[];
  replaceableUpgrades: Readonly<Record<string, string>>;
  maxTierFallbacks: readonly string[];
}

const empty = (): SurvivalCharacterUpgradeCatalog => ({
  tiers: [],
  mushroomUpgrades: [],
  classicMushroomUpgrades: [],
  classicFireFlowerUpgrades: [],
  neverLoseUpgrades: [],
  restorableUpgrades: [],
  startWithUpgrades: [],
  singleUpgrades: [],
  replaceableUpgrades: {},
  maxTierFallbacks: [],
});

const catalog = (
  tiers: readonly (readonly string[])[],
  options: Partial<Omit<SurvivalCharacterUpgradeCatalog, 'tiers'>> = {}
): SurvivalCharacterUpgradeCatalog => ({
  ...empty(),
  ...options,
  tiers: tiers.map((tier) => [...tier]),
  mushroomUpgrades: [...(options.mushroomUpgrades ?? [])],
  classicMushroomUpgrades: [...(options.classicMushroomUpgrades ?? [])],
  classicFireFlowerUpgrades: [...(options.classicFireFlowerUpgrades ?? [])],
  classicMushroomLossUpgrades: options.classicMushroomLossUpgrades
    ? [...options.classicMushroomLossUpgrades]
    : undefined,
  classicFireFlowerLossUpgrades: options.classicFireFlowerLossUpgrades
    ? [...options.classicFireFlowerLossUpgrades]
    : undefined,
  neverLoseUpgrades: [...(options.neverLoseUpgrades ?? [])],
  restorableUpgrades: [...(options.restorableUpgrades ?? [])],
  startWithUpgrades: [...(options.startWithUpgrades ?? [])],
  singleUpgrades: [...(options.singleUpgrades ?? [])],
  replaceableUpgrades: { ...(options.replaceableUpgrades ?? {}) },
  maxTierFallbacks: [...(options.maxTierFallbacks ?? [])],
});

/** Active declarations only; commented-out historical tier layouts are excluded. */
export const SURVIVAL_CHARACTER_UPGRADE_CATALOGS: Readonly<
  Record<string, SurvivalCharacterUpgradeCatalog>
> = {
  mario: catalog([['UPG_fireFlower']]),
  luigi: catalog([['UPG_fireFlower']]),
  link: catalog(
    [
      ['UPG_magicBoomerang', 'UPG_bow', 'UPG_redRing', 'UPG_magicSword'],
      ['UPG_bombBag', 'UPG_quiver'],
    ],
    {
      mushroomUpgrades: ['UPG_blueRing'],
      classicMushroomUpgrades: ['UPG_blueRing'],
      classicFireFlowerUpgrades: ['UPG_redRing', 'UPG_magicBoomerang', 'UPG_magicSword', 'UPG_bombBag', 'UPG_quiver'],
      classicMushroomLossUpgrades: ['UPG_blueRing'],
      classicFireFlowerLossUpgrades: ['UPG_redRing', 'UPG_magicBoomerang', 'UPG_magicSword'],
      neverLoseUpgrades: ['UPG_bow', 'UPG_bomb', 'UPG_quiver', 'UPG_bombBag', 'UPG_magicSword'],
      restorableUpgrades: ['UPG_magicBoomerang'],
      maxTierFallbacks: ['REG_arrowAmmo', 'REG_bombAmmo'],
    }
  ),
  megaman: catalog(
    [[
      'UPG_superArm',
      'UPG_metalBlade',
      'UPG_hardKnuckle',
      'UPG_pharaohShot',
      'UPG_chargeKick',
      'UPG_flameBlast',
      'UPG_magmaBazooka',
      'UPG_waterShield',
      'UPG_screwCrusher',
    ]],
    {
      mushroomUpgrades: ['UPG_chargeShot'],
      classicMushroomUpgrades: ['UPG_chargeShot'],
      neverLoseUpgrades: [
        'UPG_rushCoil', 'UPG_superArm', 'UPG_metalBlade', 'UPG_hardKnuckle',
        'UPG_pharaohShot', 'UPG_chargeKick', 'UPG_flameBlast', 'UPG_magmaBazooka',
        'UPG_waterShield', 'UPG_screwCrusher', 'UPG_energyBalancer',
      ],
      restorableUpgrades: [
        'UPG_superArm', 'UPG_metalBlade', 'UPG_hardKnuckle', 'UPG_pharaohShot',
        'UPG_chargeKick', 'UPG_flameBlast', 'UPG_magmaBazooka', 'UPG_waterShield',
        'UPG_screwCrusher',
      ],
      startWithUpgrades: ['UPG_rushCoil'],
      replaceableUpgrades: Object.fromEntries([
        'UPG_superArm', 'UPG_metalBlade', 'UPG_hardKnuckle', 'UPG_pharaohShot',
        'UPG_chargeKick', 'UPG_flameBlast', 'UPG_magmaBazooka', 'UPG_waterShield',
        'UPG_screwCrusher',
      ].map((upgrade) => [upgrade, 'UPG_energyBalancer'])),
      maxTierFallbacks: ['REG_weaponEnergyBig'],
    }
  ),
  bass: catalog(
    [[
      'UPG_superArm',
      'UPG_metalBlade',
      'UPG_hardKnuckle',
      'UPG_pharaohShot',
      'UPG_chargeKick',
      'UPG_flameBlast',
      'UPG_magmaBazooka',
      'UPG_waterShield',
      'UPG_screwCrusher',
    ]],
    {
      classicMushroomUpgrades: ['UPG_chargeShot'],
      neverLoseUpgrades: [
        'UPG_energyBalancer', 'UPG_superArm', 'UPG_metalBlade', 'UPG_hardKnuckle',
        'UPG_pharaohShot', 'UPG_chargeKick', 'UPG_flameBlast', 'UPG_magmaBazooka',
        'UPG_waterShield', 'UPG_screwCrusher',
      ],
      restorableUpgrades: [
        'UPG_superArm', 'UPG_metalBlade', 'UPG_hardKnuckle', 'UPG_pharaohShot',
        'UPG_chargeKick', 'UPG_flameBlast', 'UPG_magmaBazooka', 'UPG_waterShield',
        'UPG_screwCrusher',
      ],
      replaceableUpgrades: Object.fromEntries([
        'UPG_superArm', 'UPG_metalBlade', 'UPG_hardKnuckle', 'UPG_pharaohShot',
        'UPG_chargeKick', 'UPG_flameBlast', 'UPG_magmaBazooka', 'UPG_waterShield',
        'UPG_screwCrusher',
      ].map((upgrade) => [upgrade, 'UPG_energyBalancer'])),
      maxTierFallbacks: ['REG_weaponEnergyBig'],
    }
  ),
  samus: catalog(
    [
      ['UPG_iceBeam', 'UPG_waveBeam', 'UPG_variaSuit', 'UPG_screwAttack'],
      ['UPG_missileExpansion'],
    ],
    {
      mushroomUpgrades: ['UPG_longBeam'],
      classicMushroomUpgrades: ['UPG_longBeam', 'UPG_missile'],
      classicFireFlowerUpgrades: ['UPG_screwAttack', 'UPG_missileExpansion'],
      classicMushroomLossUpgrades: ['UPG_longBeam'],
      classicFireFlowerLossUpgrades: ['UPG_screwAttack'],
      neverLoseUpgrades: ['UPG_missile', 'UPG_morphBall', 'UPG_missileExpansion'],
      restorableUpgrades: ['UPG_screwAttack', 'UPG_highJump', 'UPG_variaSuit'],
      startWithUpgrades: ['UPG_morphBall'],
      singleUpgrades: ['UPG_iceBeam', 'UPG_waveBeam'],
      maxTierFallbacks: ['REG_missileAmmo'],
    }
  ),
  simon: catalog(
    [
      ['UPG_whipLevel3'],
      ['UPG_dagger', 'UPG_holyWater', 'UPG_stopWatch', 'UPG_cross', 'UPG_axe', 'UPG_double'],
    ],
    {
      mushroomUpgrades: ['UPG_whipLevel2'],
      classicMushroomUpgrades: ['UPG_whipLevel2', 'UPG_double'],
      classicFireFlowerUpgrades: ['UPG_whipLevel3', 'UPG_triple'],
      neverLoseUpgrades: [
        'UPG_dagger', 'UPG_holyWater', 'UPG_stopWatch', 'UPG_cross',
        'UPG_axe', 'UPG_double', 'UPG_triple',
      ],
      startWithUpgrades: ['UPG_dagger'],
      singleUpgrades: ['UPG_dagger', 'UPG_holyWater', 'UPG_stopWatch', 'UPG_cross', 'UPG_axe'],
      replaceableUpgrades: { UPG_double: 'UPG_triple' },
    }
  ),
  bill: catalog(
    [['UPG_laser', 'UPG_flare', 'UPG_machine', 'UPG_spread']],
    {
      neverLoseUpgrades: ['UPG_rapid1', 'UPG_rapid2'],
      singleUpgrades: ['UPG_laser', 'UPG_flare', 'UPG_machine', 'UPG_spread'],
      replaceableUpgrades: {
        UPG_laser: 'UPG_rapid1',
        UPG_flare: 'UPG_rapid1',
        UPG_machine: 'UPG_rapid1',
        UPG_spread: 'UPG_rapid1',
        UPG_rapid1: 'UPG_rapid2',
      },
    }
  ),
  ryu: catalog(
    [
      ['UPG_swordExtension'],
      [
        'UPG_shuriken', 'UPG_artOfFireWheel', 'UPG_windmillShuriken',
        'UPG_fireDragonBall', 'UPG_jumpSlash', 'UPG_scroll',
      ],
    ],
    {
      classicMushroomUpgrades: ['UPG_swordExtension'],
      classicFireFlowerUpgrades: ['UPG_scroll'],
      classicFireFlowerLossUpgrades: [],
      neverLoseUpgrades: [
        'UPG_shuriken', 'UPG_artOfFireWheel', 'UPG_windmillShuriken',
        'UPG_fireDragonBall', 'UPG_jumpSlash', 'UPG_scroll',
      ],
      startWithUpgrades: ['UPG_shuriken'],
      singleUpgrades: [
        'UPG_shuriken', 'UPG_artOfFireWheel', 'UPG_windmillShuriken',
        'UPG_fireDragonBall', 'UPG_jumpSlash',
      ],
    }
  ),
  sophia: catalog(
    [['UPG_hover', 'UPG_crusher', 'UPG_wallClimb']],
    {
      mushroomUpgrades: ['UPG_hyper'],
      classicMushroomUpgrades: ['UPG_hyper', 'UPG_hover'],
      classicFireFlowerUpgrades: ['UPG_crusher', 'UPG_wallClimb', 'UPG_ceilingClimb'],
      classicFireFlowerLossUpgrades: ['UPG_crusher', 'UPG_wallClimb', 'UPG_ceilingClimb'],
      neverLoseUpgrades: ['UPG_missile', 'UPG_homingMissile'],
      restorableUpgrades: ['UPG_wallClimb', 'UPG_ceilingClimb', 'UPG_hover'],
      replaceableUpgrades: { UPG_wallClimb: 'UPG_ceilingClimb' },
      maxTierFallbacks: ['REG_homingMissileAmmo', 'REG_missileAmmo'],
    }
  ),
};

export function getSurvivalCharacterUpgradeCatalog(
  characterId: string
): SurvivalCharacterUpgradeCatalog | null {
  const source = SURVIVAL_CHARACTER_UPGRADE_CATALOGS[characterId];
  if (!source) return null;
  return {
    ...source,
    tiers: source.tiers.map((tier) => [...tier]),
    mushroomUpgrades: [...source.mushroomUpgrades],
    classicMushroomUpgrades: [...source.classicMushroomUpgrades],
    classicFireFlowerUpgrades: [...source.classicFireFlowerUpgrades],
    classicMushroomLossUpgrades: source.classicMushroomLossUpgrades
      ? [...source.classicMushroomLossUpgrades]
      : undefined,
    classicFireFlowerLossUpgrades: source.classicFireFlowerLossUpgrades
      ? [...source.classicFireFlowerLossUpgrades]
      : undefined,
    neverLoseUpgrades: [...source.neverLoseUpgrades],
    restorableUpgrades: [...source.restorableUpgrades],
    startWithUpgrades: [...source.startWithUpgrades],
    singleUpgrades: [...source.singleUpgrades],
    replaceableUpgrades: { ...source.replaceableUpgrades },
    maxTierFallbacks: [...source.maxTierFallbacks],
  };
}

/** Selects the source-defined max-tier reward; null means the original returns no fallback. */
export function chooseSurvivalMaxTierFallback(
  characterId: string,
  random: () => number = Math.random
): string | null {
  const fallbacks = SURVIVAL_CHARACTER_UPGRADE_CATALOGS[characterId]?.maxTierFallbacks ?? [];
  if (fallbacks.length === 0) return null;
  if (fallbacks.length === 1) return fallbacks[0];
  return fallbacks[random() < 0.5 ? 0 : 1] ?? null;
}
