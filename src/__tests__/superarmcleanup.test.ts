import { describe, expect, it } from 'vitest';
import { createHeroEntity, getHeroReconstructionCarry } from '../engine/levels';

describe('Super Arm carry lifecycle', () => {
  it('does not transfer a carried Brick into a newly created hero while preserving weapon unlocks', () => {
    const previous = createHeroEntity('megaman', 0, 100, 200);
    previous.superArmCarry = { variant: 'brown' };
    previous.unlockedWeapons.push('super_arm');
    previous.megaManWeaponEnergy.superArm = 64;

    const next = createHeroEntity('megaman', 0, 120, 200, previous);
    expect(next.superArmCarry).toBeUndefined();
    expect(next.unlockedWeapons).toContain('super_arm');
    expect(next.megaManWeaponEnergy.superArm).toBe(64);
  });
});


describe('Mega Man / Bass hero reconstruction lifecycle', () => {
  it.each(['megaman', 'bass'] as const)('drops Charge Kick slide transients for %s while preserving carried progression', (type) => {
    const previous = createHeroEntity(type, 0, 100, 200);
    previous.slideEndX = 225;
    previous.slideDirection = 1;
    previous.chargeKickActive = true;
    previous.chargeKickSlideStarted = true;
    previous.chargeKickElapsed = 0.12;
    previous.chargeKickHitIds = ['enemy_1'];
    previous.chargeKickGroundHitIds = ['brick_1'];
    previous.superArmCarry = { variant: 'brown' };
    previous.attackButtonsSwapped = true;
    previous.chargeKickSecondaryEnabled = true;
    previous.unlockedWeapons.push('charge_kick');
    previous.megaManWeaponEnergy.chargeKick = 72;

    const rebuilt = createHeroEntity(type, 0, 120, 200, previous);

    expect(rebuilt.slideEndX).toBeUndefined();
    expect(rebuilt.slideDirection).toBeUndefined();
    expect(rebuilt.chargeKickActive).toBeUndefined();
    expect(rebuilt.chargeKickSlideStarted).toBeUndefined();
    expect(rebuilt.chargeKickElapsed).toBeUndefined();
    expect(rebuilt.chargeKickHitIds).toBeUndefined();
    expect(rebuilt.chargeKickGroundHitIds).toEqual([]);
    expect(rebuilt.superArmCarry).toBeUndefined();
    expect(rebuilt.attackButtonsSwapped).toBe(true);
    expect(rebuilt.chargeKickSecondaryEnabled).toBe(true);
    expect(rebuilt.unlockedWeapons).toContain('charge_kick');
    expect(rebuilt.megaManWeaponEnergy.chargeKick).toBe(72);
  });
});


describe('Mega Man / Bass area-transition preferences', () => {
  it.each(['megaman', 'bass'] as const)('preserves Classic control preferences for %s across area reconstruction', (type) => {
    const previous = createHeroEntity(type, 0, 100, 200);
    previous.attackButtonsSwapped = true;
    previous.chargeKickSecondaryEnabled = true;

    const carryPlayer = getHeroReconstructionCarry(previous);
    const next = createHeroEntity(type, 0, 120, 200, carryPlayer);

    expect(carryPlayer.attackButtonsSwapped).toBe(true);
    expect(carryPlayer.chargeKickSecondaryEnabled).toBe(true);
    expect(next.attackButtonsSwapped).toBe(true);
    expect(next.chargeKickSecondaryEnabled).toBe(true);
  });
});


describe('hero reconstruction carries character-specific resources', () => {
  it('preserves Link, Samus, Simon and Ryu resources across area reconstruction', () => {
    const link = createHeroEntity('link', 0, 100, 200);
    link.linkBombAmmo = 7;
    link.linkArrowAmmo = 13;
    const nextLink = createHeroEntity('link', 0, 120, 200, getHeroReconstructionCarry(link));
    expect(nextLink.linkBombAmmo).toBe(7);
    expect(nextLink.linkArrowAmmo).toBe(13);

    const samus = createHeroEntity('samus', 0, 100, 200);
    samus.samusMissileAmmo = 19;
    const nextSamus = createHeroEntity('samus', 0, 120, 200, getHeroReconstructionCarry(samus));
    expect(nextSamus.samusMissileAmmo).toBe(19);

    const simon = createHeroEntity('simon', 0, 100, 200);
    simon.simonHearts = 37;
    const nextSimon = createHeroEntity('simon', 0, 120, 200, getHeroReconstructionCarry(simon));
    expect(nextSimon.simonHearts).toBe(37);

    const ryu = createHeroEntity('ryu', 0, 100, 200);
    ryu.ryuNinjitsuAmmo = 61;
    const nextRyu = createHeroEntity('ryu', 0, 120, 200, getHeroReconstructionCarry(ryu));
    expect(nextRyu.ryuNinjitsuAmmo).toBe(61);
  });
});
