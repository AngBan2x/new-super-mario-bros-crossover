import { CharacterId } from '../types';

/**
 * Only upgrade pickups with an explicit character-specific applyPickupToHero
 * effect are eligible for the Survival strengthening pipeline.
 *
 * Bundle-only unlocks and catalog entries without an implemented individual
 * pickup effect are deliberately excluded.
 */
const DIRECT_SURVIVAL_UPGRADE_EFFECTS: Readonly<Partial<Record<CharacterId, readonly string[]>>> = {
  mario: ['UPG_fireFlower'],
  luigi: ['UPG_fireFlower'],
  bill: ['UPG_laser', 'UPG_flare', 'UPG_machine', 'UPG_spread'],
  link: ['UPG_magicBoomerang', 'UPG_bow', 'UPG_redRing', 'UPG_magicSword', 'UPG_bombBag', 'UPG_quiver'],
  megaman: ['UPG_superArm', 'UPG_metalBlade', 'UPG_hardKnuckle', 'UPG_pharaohShot', 'UPG_chargeKick', 'UPG_flameBlast', 'UPG_magmaBazooka', 'UPG_waterShield', 'UPG_screwCrusher', 'UPG_energyBalancer'],
  bass: ['UPG_superArm', 'UPG_metalBlade', 'UPG_hardKnuckle', 'UPG_pharaohShot', 'UPG_chargeKick', 'UPG_flameBlast', 'UPG_magmaBazooka', 'UPG_waterShield', 'UPG_screwCrusher', 'UPG_energyBalancer'],
  samus: ['UPG_iceBeam', 'UPG_waveBeam', 'UPG_variaSuit', 'UPG_screwAttack', 'UPG_missileExpansion'],
  simon: ['UPG_whipLevel3', 'UPG_dagger', 'UPG_holyWater', 'UPG_stopWatch', 'UPG_cross', 'UPG_axe', 'UPG_double', 'UPG_triple'],
  ryu: ['UPG_swordExtension', 'UPG_shuriken', 'UPG_artOfFireWheel', 'UPG_windmillShuriken', 'UPG_fireDragonBall', 'UPG_jumpSlash', 'UPG_scroll'],
  sophia: ['UPG_hover', 'UPG_crusher', 'UPG_wallClimb', 'UPG_ceilingClimb'],
};

/** Returns a defensive copy of source-catalog entries with verified direct effects. */
export function getDirectSurvivalUpgradeEffects(character: CharacterId): string[] {
  return [...(DIRECT_SURVIVAL_UPGRADE_EFFECTS[character] ?? [])];
}

/** True only for a character/pickup pair with an explicit runtime effect. */
export function hasDirectSurvivalUpgradeEffect(character: CharacterId, upgrade: string): boolean {
  return DIRECT_SURVIVAL_UPGRADE_EFFECTS[character]?.includes(upgrade) ?? false;
}

/** Records only direct, character-matched Survival pickups after their effect dispatcher runs. */
export function recordDirectSurvivalUpgradePickup(
  character: CharacterId,
  pickup: string,
  obtained: readonly string[],
): string[] {
  if (!hasDirectSurvivalUpgradeEffect(character, pickup) || obtained.includes(pickup)) {
    return [...obtained];
  }
  return [...obtained, pickup];
}
