/**
 * Source-backed character upgrade declarations for Survival progression.
 *
 * IDs intentionally retain the ActionScript constant names. They are catalog
 * keys, not claims that a TypeScript pickup effect is implemented.
 */
export interface SurvivalCharacterUpgradeCatalog {
  tiers: readonly (readonly string[])[];
  mushroomUpgrades: readonly string[];
  neverLoseUpgrades: readonly string[];
  restorableUpgrades: readonly string[];
  startWithUpgrades: readonly string[];
  singleUpgrades: readonly string[];
  replaceableUpgrades: Readonly<Record<string, string>>;
}

const empty = (): SurvivalCharacterUpgradeCatalog => ({
  tiers: [],
  mushroomUpgrades: [],
  neverLoseUpgrades: [],
  restorableUpgrades: [],
  startWithUpgrades: [],
  singleUpgrades: [],
  replaceableUpgrades: {},
});

const catalog = (
  tiers: readonly (readonly string[])[],
  options: Partial<Omit<SurvivalCharacterUpgradeCatalog, 'tiers'>> = {}
): SurvivalCharacterUpgradeCatalog => ({
  ...empty(),
  ...options,
  tiers: tiers.map((tier) => [...tier]),
  mushroomUpgrades: [...(options.mushroomUpgrades ?? [])],
  neverLoseUpgrades: [...(options.neverLoseUpgrades ?? [])],
  restorableUpgrades: [...(options.restorableUpgrades ?? [])],
  startWithUpgrades: [...(options.startWithUpgrades ?? [])],
  singleUpgrades: [...(options.singleUpgrades ?? [])],
  replaceableUpgrades: { ...(options.replaceableUpgrades ?? {}) },
});

/** Active declarations only; commented-out historical tier layouts are excluded. */
export const SURVIVAL_CHARACTER_UPGRADE_CATALOGS: Readonly<
  Record<string, SurvivalCharacterUpgradeCatalog>
> = {
  mario: catalog([['MARIO_FIRE_FLOWER']]),
  luigi: catalog([['MARIO_FIRE_FLOWER']]),
  link: catalog(
    [
      ['LINK_MAGIC_BOOMERANG', 'LINK_BOW', 'LINK_RED_RING', 'LINK_MAGIC_SWORD'],
      ['LINK_BOMB_BAG', 'LINK_QUIVER'],
    ],
    {
      mushroomUpgrades: ['LINK_BLUE_RING'],
      neverLoseUpgrades: ['LINK_BOW', 'LINK_BOMB', 'LINK_QUIVER', 'LINK_BOMB_BAG', 'LINK_MAGIC_SWORD'],
      restorableUpgrades: ['LINK_MAGIC_BOOMERANG'],
    }
  ),
  megaMan: catalog(
    [[
      'MM_SUPER_ARM',
      'MM_METAL_BLADE',
      'MM_HARD_KNUCKLE',
      'MM_PHARAOH_SHOT',
      'MM_CHARGE_KICK',
      'MM_FLAME_BLAST',
      'MM_MAGMA_BAZOOKA',
      'MM_WATER_SHIELD',
      'MM_SCREW_CRUSHER',
    ]],
    {
      mushroomUpgrades: ['MM_CHARGE_SHOT'],
      neverLoseUpgrades: [
        'MM_RUSH_COIL', 'MM_SUPER_ARM', 'MM_METAL_BLADE', 'MM_HARD_KNUCKLE',
        'MM_PHARAOH_SHOT', 'MM_CHARGE_KICK', 'MM_FLAME_BLAST', 'MM_MAGMA_BAZOOKA',
        'MM_WATER_SHIELD', 'MM_SCREW_CRUSHER', 'MM_ENERGY_BALANCER',
      ],
      restorableUpgrades: [
        'MM_SUPER_ARM', 'MM_METAL_BLADE', 'MM_HARD_KNUCKLE', 'MM_PHARAOH_SHOT',
        'MM_CHARGE_KICK', 'MM_FLAME_BLAST', 'MM_MAGMA_BAZOOKA', 'MM_WATER_SHIELD',
        'MM_SCREW_CRUSHER',
      ],
      startWithUpgrades: ['MM_RUSH_COIL'],
      replaceableUpgrades: Object.fromEntries([
        'MM_SUPER_ARM', 'MM_METAL_BLADE', 'MM_HARD_KNUCKLE', 'MM_PHARAOH_SHOT',
        'MM_CHARGE_KICK', 'MM_FLAME_BLAST', 'MM_MAGMA_BAZOOKA', 'MM_WATER_SHIELD',
        'MM_SCREW_CRUSHER', 'MM_RUSH_COIL',
      ].map((upgrade) => [upgrade, 'MM_ENERGY_BALANCER'])),
    }
  ),
  bass: catalog(
    [[
      'MM_SUPER_ARM',
      'MM_METAL_BLADE',
      'MM_HARD_KNUCKLE',
      'MM_PHARAOH_SHOT',
      'MM_CHARGE_KICK',
      'MM_FLAME_BLAST',
      'MM_MAGMA_BAZOOKA',
      'MM_WATER_SHIELD',
      'MM_SCREW_CRUSHER',
    ]],
    {
      neverLoseUpgrades: [
        'MM_ENERGY_BALANCER', 'MM_SUPER_ARM', 'MM_METAL_BLADE', 'MM_HARD_KNUCKLE',
        'MM_PHARAOH_SHOT', 'MM_CHARGE_KICK', 'MM_FLAME_BLAST', 'MM_MAGMA_BAZOOKA',
        'MM_WATER_SHIELD', 'MM_SCREW_CRUSHER',
      ],
      restorableUpgrades: [
        'MM_SUPER_ARM', 'MM_METAL_BLADE', 'MM_HARD_KNUCKLE', 'MM_PHARAOH_SHOT',
        'MM_CHARGE_KICK', 'MM_FLAME_BLAST', 'MM_MAGMA_BAZOOKA', 'MM_WATER_SHIELD',
        'MM_SCREW_CRUSHER',
      ],
      replaceableUpgrades: Object.fromEntries([
        'MM_SUPER_ARM', 'MM_METAL_BLADE', 'MM_HARD_KNUCKLE', 'MM_PHARAOH_SHOT',
        'MM_CHARGE_KICK', 'MM_FLAME_BLAST', 'MM_MAGMA_BAZOOKA', 'MM_WATER_SHIELD',
        'MM_SCREW_CRUSHER',
      ].map((upgrade) => [upgrade, 'MM_ENERGY_BALANCER'])),
    }
  ),
  samus: catalog(
    [
      ['SAMUS_ICE_BEAM', 'SAMUS_WAVE_BEAM', 'SAMUS_VARIA_SUIT', 'SAMUS_SCREW_ATTACK'],
      ['SAMUS_MISSILE_CAPACITY'],
    ],
    {
      mushroomUpgrades: ['SAMUS_LONG_BEAM'],
      neverLoseUpgrades: ['SAMUS_MISSILE', 'SAMUS_MORPH_BALL', 'SAMUS_MISSILE_CAPACITY'],
      restorableUpgrades: ['SAMUS_SCREW_ATTACK', 'SAMUS_HIGH_JUMP', 'SAMUS_VARIA_SUIT'],
      startWithUpgrades: ['SAMUS_MORPH_BALL'],
      singleUpgrades: ['SAMUS_ICE_BEAM', 'SAMUS_WAVE_BEAM'],
    }
  ),
  simon: catalog(
    [
      ['SIMON_WHIP_LEVEL_3'],
      ['SIMON_DAGGER', 'SIMON_HOLY_WATER', 'SIMON_STOP_WATCH', 'SIMON_CROSS', 'SIMON_AXE', 'SIMON_DOUBLE'],
    ],
    {
      mushroomUpgrades: ['SIMON_WHIP_LEVEL_2'],
      neverLoseUpgrades: [
        'SIMON_DAGGER', 'SIMON_HOLY_WATER', 'SIMON_STOP_WATCH', 'SIMON_CROSS',
        'SIMON_AXE', 'SIMON_DOUBLE', 'SIMON_TRIPLE',
      ],
      startWithUpgrades: ['SIMON_DAGGER'],
      singleUpgrades: ['SIMON_DAGGER', 'SIMON_HOLY_WATER', 'SIMON_STOP_WATCH', 'SIMON_CROSS', 'SIMON_AXE'],
      replaceableUpgrades: { SIMON_DOUBLE: 'SIMON_TRIPLE' },
    }
  ),
  bill: catalog(
    [['BILL_LASER', 'BILL_FLARE', 'BILL_MACHINE', 'BILL_SPREAD']],
    {
      neverLoseUpgrades: ['BILL_RAPID_1', 'BILL_RAPID_2'],
      singleUpgrades: ['BILL_LASER', 'BILL_FLARE', 'BILL_MACHINE', 'BILL_SPREAD'],
      replaceableUpgrades: {
        BILL_LASER: 'BILL_RAPID_1',
        BILL_FLARE: 'BILL_RAPID_1',
        BILL_MACHINE: 'BILL_RAPID_1',
        BILL_SPREAD: 'BILL_RAPID_1',
        BILL_RAPID_1: 'BILL_RAPID_2',
      },
    }
  ),
  ryu: catalog(
    [
      ['RYU_SWORD_EXTENSION'],
      [
        'RYU_SHURIKEN', 'RYU_ART_OF_FIRE_WHEEL', 'RYU_WINDMILL_SHURIKEN',
        'RYU_FIRE_DRAGON_BALL', 'RYU_JUMP_SLASH', 'RYU_SCROLL',
      ],
    ],
    {
      neverLoseUpgrades: [
        'RYU_SHURIKEN', 'RYU_ART_OF_FIRE_WHEEL', 'RYU_WINDMILL_SHURIKEN',
        'RYU_FIRE_DRAGON_BALL', 'RYU_JUMP_SLASH', 'RYU_SCROLL',
      ],
      startWithUpgrades: ['RYU_SHURIKEN'],
      singleUpgrades: [
        'RYU_SHURIKEN', 'RYU_ART_OF_FIRE_WHEEL', 'RYU_WINDMILL_SHURIKEN',
        'RYU_FIRE_DRAGON_BALL', 'RYU_JUMP_SLASH',
      ],
    }
  ),
  sophia: catalog(
    [['SOPHIA_HOVER', 'SOPHIA_CRUSHER', 'SOPHIA_WALL_CLIMB']],
    {
      mushroomUpgrades: ['SOPHIA_HYPER'],
      neverLoseUpgrades: ['SOPHIA_MISSILE', 'SOPHIA_HOMING_MISSILE'],
      restorableUpgrades: ['SOPHIA_WALL_CLIMB', 'SOPHIA_CEILING_CLIMB', 'SOPHIA_HOVER'],
      replaceableUpgrades: { SOPHIA_WALL_CLIMB: 'SOPHIA_CEILING_CLIMB' },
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
    neverLoseUpgrades: [...source.neverLoseUpgrades],
    restorableUpgrades: [...source.restorableUpgrades],
    startWithUpgrades: [...source.startWithUpgrades],
    singleUpgrades: [...source.singleUpgrades],
    replaceableUpgrades: { ...source.replaceableUpgrades },
  };
}
