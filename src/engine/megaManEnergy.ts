import { HeroEntity, MegaManWeaponEnergyKey, SubWeaponId } from '../types';

export const MEGAMAN_ENERGY_TICK_SECONDS = 0.05;
export const MEGAMAN_ENERGY_PER_TICK = 4;

// Keep the source AMMO_ARR order: Energy Balancer resolves equal reserves by
// the first active ammo entry, after primary/secondary weapon priority.
const WEAPON_KEYS: Partial<Record<SubWeaponId, MegaManWeaponEnergyKey>> = {
  super_arm: 'superArm',
  metal_blade: 'metalBlade',
  hard_knuckle: 'hardKnuckle',
  rush_coil: 'rushCoil',
  pharaoh_shot: 'pharaohShot',
  charge_kick: 'chargeKick',
  flame_blast: 'flameBlast',
  magma_bazooka: 'magmaBazooka',
  water_shield: 'waterShield',
  screw_crusher: 'screwCrusher',
};

const KEY_WEAPONS = Object.entries(WEAPON_KEYS) as Array<[SubWeaponId, MegaManWeaponEnergyKey]>;

export function getMegaManEnergyKey(weapon: SubWeaponId): MegaManWeaponEnergyKey | undefined {
  return WEAPON_KEYS[weapon];
}

export function spendMegaManWeaponEnergy(player: HeroEntity, weapon: SubWeaponId, cost: number): boolean {
  const key = getMegaManEnergyKey(weapon);
  if (!key || !Object.hasOwn(player.megaManWeaponEnergy, key)) return false;
  const current = player.megaManWeaponEnergy[key] ?? 0;
  if (current < cost) return false;
  player.megaManWeaponEnergy[key] = current - cost;
  return true;
}

function chooseRefillTarget(player: HeroEntity): MegaManWeaponEnergyKey | undefined {
  const max = player.megaManWeaponEnergyMax;
  const primary = player.megaManPrimaryEnergyWeapon ?? getMegaManEnergyKey(player.subWeapon);
  if (primary && (player.megaManWeaponEnergy[primary] ?? max) < max) return primary;

  const secondary = getMegaManEnergyKey(player.subWeapon);
  if (secondary && Object.hasOwn(player.megaManWeaponEnergy, secondary) &&
      (player.megaManWeaponEnergy[secondary] ?? max) < max) return secondary;

  if (player.upgrades.some(value => value === 'energyBalancer' || value === 'UPG_energyBalancer')) {
    return KEY_WEAPONS
      .filter(([weapon, key]) => player.unlockedWeapons.includes(weapon) &&
        Object.hasOwn(player.megaManWeaponEnergy, key) &&
        (player.megaManWeaponEnergy[key] ?? max) < max)
      .map(([, key]) => key)
      .sort((a, b) => (player.megaManWeaponEnergy[a] ?? max) - (player.megaManWeaponEnergy[b] ?? max))[0];
  }
  return undefined;
}

function beginNextRefill(player: HeroEntity): void {
  // The original MegaManBase processes simultaneous energy pickups with pop() (LIFO).
  const amount = player.megaManEnergyPickupQueue.pop();
  if (amount === undefined) return;
  const target = chooseRefillTarget(player);
  if (!target) return;
  const current = player.megaManWeaponEnergy[target] ?? 0;
  const ticks = Math.min(Math.ceil(amount / MEGAMAN_ENERGY_PER_TICK),
    Math.ceil((player.megaManWeaponEnergyMax - current) / MEGAMAN_ENERGY_PER_TICK));
  if (ticks <= 0) {
    beginNextRefill(player);
    return;
  }
  player.megaManEnergyRefillWeapon = target;
  player.megaManEnergyRefillTicksRemaining = ticks;
  player.megaManEnergyRefillTimer = MEGAMAN_ENERGY_TICK_SECONDS;
}

export function queueMegaManEnergyPickup(player: HeroEntity, amount: 8 | 40): void {
  if (player.type !== 'megaman' && player.type !== 'bass') return;
  if (player.megaManEnergyRefillWeapon) {
    player.megaManEnergyPickupQueue.push(amount);
    return;
  }
  player.megaManEnergyPickupQueue.push(amount);
  beginNextRefill(player);
}

export function updateMegaManEnergyRefill(player: HeroEntity, dt: number): boolean {
  if (!player.megaManEnergyRefillWeapon) return false;
  if (dt <= 0) return true;
  player.megaManEnergyRefillTimer -= dt;
  while (player.megaManEnergyRefillWeapon && player.megaManEnergyRefillTimer <= 0) {
    const key = player.megaManEnergyRefillWeapon;
    player.megaManWeaponEnergy[key] = Math.min(player.megaManWeaponEnergyMax,
      (player.megaManWeaponEnergy[key] ?? 0) + MEGAMAN_ENERGY_PER_TICK);
    player.megaManEnergyRefillTicksRemaining -= 1;
    if (player.megaManEnergyRefillTicksRemaining <= 0 ||
        (player.megaManWeaponEnergy[key] ?? 0) >= player.megaManWeaponEnergyMax) {
      player.megaManEnergyRefillWeapon = undefined;
      player.megaManEnergyRefillTimer = 0;
      beginNextRefill(player);
    } else {
      player.megaManEnergyRefillTimer += MEGAMAN_ENERGY_TICK_SECONDS;
    }
  }
  return player.megaManEnergyRefillWeapon !== undefined;
}
