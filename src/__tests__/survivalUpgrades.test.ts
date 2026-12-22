import { describe, expect, it } from 'vitest';
import {
  applySurvivalClassicDamageLoss,
  applySurvivalModernDamageLoss,
  restoreSurvivalStoredUpgrades,
  chooseSurvivalRandomUpgrade,
  chooseSurvivalTierStrengtheningUpgrades,
  chooseSurvivalUpgrade,
  createSurvivalUpgradeProgress,
  getNextSurvivalUpgradeTier,
  isSurvivalCharacterFullyUpgraded,
  prepareSurvivalUpgrade,
  recordSurvivalUpgradeObtained,
} from '../engine/survivalUpgrades';

describe('Survival upgrade progression primitives', () => {
  it('offers the next tier after every candidate in the current tier is spawned', () => {
    let progress = createSurvivalUpgradeProgress([['alpha', 'beta'], ['gamma']]);

    const first = chooseSurvivalUpgrade(progress, () => 0);
    expect(first.upgrade).toBe('alpha');
    progress = prepareSurvivalUpgrade(first.progress, first.upgrade!);

    const second = chooseSurvivalUpgrade(progress, () => 0);
    expect(second.upgrade).toBe('beta');
    progress = prepareSurvivalUpgrade(second.progress, second.upgrade!);

    expect(progress.currentTier).toBe(1);
    expect(progress.available).toEqual(['gamma']);
    expect(progress.viewed).toEqual([]);
    expect(chooseSurvivalUpgrade(progress, () => 0).upgrade).toBe('gamma');
  });

  it('filters viewed candidates before choosing and resets viewed state on tier changes', () => {
    const initial = createSurvivalUpgradeProgress([['alpha', 'beta'], ['gamma']]);
    const progress = { ...initial, viewed: ['alpha'] };
    const selected = chooseSurvivalUpgrade(progress, () => 0);
    expect(selected.upgrade).toBe('beta');
    expect(selected.progress.available).toEqual(['beta']);
  });

  it('adds an explicit replacement only after its predecessor is obtained', () => {
    let progress = createSurvivalUpgradeProgress(
      [['wallClimb']],
      [],
      { wallClimb: 'ceilingClimb' }
    );
    expect(progress.available).toEqual(['wallClimb']);
    progress = recordSurvivalUpgradeObtained(progress, 'wallClimb');
    expect(progress.obtained).toContain('wallClimb');
    expect(progress.available).toEqual(['ceilingClimb']);
    expect(isSurvivalCharacterFullyUpgraded(progress)).toBe(false);
  });

  it('does not resolve replacement IDs during the original wraparound tier scan', () => {
    const progress = {
      ...createSurvivalUpgradeProgress(
        [['wallClimb'], ['alpha'], ['beta']],
        ['wallClimb', 'alpha', 'beta'],
        { wallClimb: 'ceilingClimb' }
      ),
      currentTier: 1,
    };

    // The forward scan and AS3's fallback scan both find no remaining tier.
    // The replacement is not considered by the fallback scan in StatManager.
    expect(getNextSurvivalUpgradeTier(progress)).toBe(-1);
  });

  it('returns no next tier after all master candidates have been obtained', () => {
    const progress = createSurvivalUpgradeProgress(
      [['alpha'], ['beta']],
      ['alpha', 'beta']
    );
    expect(getNextSurvivalUpgradeTier(progress)).toBe(-1);
    expect(chooseSurvivalUpgrade(progress).upgrade).toBeNull();
  });

  it('uses Mushroom and Fire Flower ownership for Classic Mode completion', () => {
    const incomplete = createSurvivalUpgradeProgress([['alpha']], ['mushroom']);
    expect(isSurvivalCharacterFullyUpgraded(incomplete, true)).toBe(false);

    const complete = createSurvivalUpgradeProgress(
      [['alpha']],
      ['mushroom', 'fireFlower']
    );
    expect(isSurvivalCharacterFullyUpgraded(complete, true)).toBe(true);
  });

  it('keeps non-Classic completion based on the available-upgrade list', () => {
    const progress = createSurvivalUpgradeProgress(
      [['alpha']],
      ['mushroom', 'fireFlower']
    );
    expect(isSurvivalCharacterFullyUpgraded(progress)).toBe(false);
    expect(isSurvivalCharacterFullyUpgraded({ ...progress, available: [] })).toBe(true);
  });

  it('projects two distinct strengthening pickups across available tiers', () => {
    const initial = createSurvivalUpgradeProgress([['alpha', 'beta'], ['gamma']]);

    const result = chooseSurvivalTierStrengtheningUpgrades(initial, () => 0);

    expect(result.upgrades).toEqual(['alpha', 'beta']);
    expect(result.progress.obtained).toEqual(['alpha', 'beta']);
    expect(result.progress.available).toEqual(['gamma']);
    expect(result.progress.viewed).toEqual([]);
    expect(initial.obtained).toEqual([]);
    expect(initial.available).toEqual(['alpha', 'beta']);
  });

  it('makes a replacement eligible between the two strengthening picks', () => {
    const initial = createSurvivalUpgradeProgress(
      [['wallClimb']],
      [],
      { wallClimb: 'ceilingClimb' }
    );

    const result = chooseSurvivalTierStrengtheningUpgrades(initial, () => 0);

    expect(result.upgrades).toEqual(['wallClimb', 'ceilingClimb']);
    expect(result.progress.obtained).toEqual(['wallClimb', 'ceilingClimb']);
    expect(result.progress.available).toEqual([]);
  });

  it('returns fewer than two picks when no second candidate exists', () => {
    const initial = createSurvivalUpgradeProgress([['onlyUpgrade']]);

    const result = chooseSurvivalTierStrengtheningUpgrades(initial, () => 0);

    expect(result.upgrades).toEqual(['onlyUpgrade']);
    expect(result.progress.obtained).toEqual(['onlyUpgrade']);
    expect(result.progress.available).toEqual([]);
  });

  it('prioritizes Mushroom before tier upgrades when the character can receive it', () => {
    const progress = createSurvivalUpgradeProgress([['tierUpgrade']]);
    const result = chooseSurvivalRandomUpgrade(progress, {
      canGetMushroom: true,
      isMarioBase: false,
      classicPowerupMode: false,
      characterId: 'link',
    }, () => 0);

    expect(result.upgrade).toBe('mushroom');
    expect(result.progress).toBe(progress);
  });

  it('prioritizes Fire Flower after Mushroom for MarioBase characters', () => {
    const progress = createSurvivalUpgradeProgress([['tierUpgrade']], ['mushroom']);
    const result = chooseSurvivalRandomUpgrade(progress, {
      canGetMushroom: true,
      isMarioBase: true,
      classicPowerupMode: false,
      characterId: 'mario',
    });

    expect(result.upgrade).toBe('fireFlower');
  });

  it('prioritizes Fire Flower after Mushroom in Classic power-up mode', () => {
    const progress = createSurvivalUpgradeProgress([['tierUpgrade']], ['mushroom']);
    const result = chooseSurvivalRandomUpgrade(progress, {
      canGetMushroom: true,
      isMarioBase: false,
      classicPowerupMode: true,
      characterId: 'link',
    });

    expect(result.upgrade).toBe('fireFlower');
  });

  it('does not prioritize Fire Flower for other characters in modern power-up mode', () => {
    const progress = createSurvivalUpgradeProgress([['tierUpgrade']], ['mushroom']);
    const result = chooseSurvivalRandomUpgrade(progress, {
      canGetMushroom: true,
      isMarioBase: false,
      classicPowerupMode: false,
      characterId: 'link',
    }, () => 0);

    expect(result.upgrade).toBe('tierUpgrade');
  });

  it('uses character max-tier fallbacks only after tier exhaustion', () => {
    const progress = createSurvivalUpgradeProgress([['tierUpgrade']], ['tierUpgrade']);
    const context = {
      canGetMushroom: false,
      isMarioBase: false,
      classicPowerupMode: false,
      characterId: 'link',
    };

    expect(chooseSurvivalRandomUpgrade(progress, context, () => 0).upgrade).toBe('REG_arrowAmmo');
    expect(chooseSurvivalRandomUpgrade(progress, context, () => 0.99).upgrade).toBe('REG_bombAmmo');
    expect(chooseSurvivalRandomUpgrade(progress, { ...context, characterId: 'megaman' }).upgrade)
      .toBe('REG_weaponEnergyBig');
    expect(chooseSurvivalRandomUpgrade(progress, { ...context, characterId: 'mario' }).upgrade)
      .toBeNull();
  });

  it('records source-defined modern Mushroom bonuses with the Mushroom pickup', () => {
    const initial = createSurvivalUpgradeProgress([['tierUpgrade']]);
    const result = chooseSurvivalTierStrengtheningUpgrades(initial, () => 0, {
      canGetMushroom: true,
      isMarioBase: false,
      classicPowerupMode: false,
      characterId: 'megaman',
    });
    expect(result.upgrades).toEqual(['mushroom', 'tierUpgrade']);
    expect(result.progress.obtained).toEqual(['mushroom', 'UPG_chargeShot', 'tierUpgrade']);
  });

  it('records Classic Mushroom and Fire Flower bundles, including resolved runtime weapons', () => {
    const initial = createSurvivalUpgradeProgress([['tierUpgrade']]);
    const result = chooseSurvivalTierStrengtheningUpgrades(initial, () => 0, {
      canGetMushroom: true,
      isMarioBase: false,
      classicPowerupMode: true,
      characterId: 'sophia',
      classicFireFlowerBonusUpgrades: ['UPG_sophiaClassicWeapon'],
    });
    expect(result.upgrades).toEqual(['mushroom', 'fireFlower']);
    expect(result.progress.obtained).toEqual([
      'mushroom', 'UPG_hyper', 'UPG_hover', 'fireFlower',
      'UPG_crusher', 'UPG_wallClimb', 'UPG_ceilingClimb', 'UPG_sophiaClassicWeapon',
    ]);
  });

  it('applies Link Classic damage losses without removing retained Fire Flower bonuses', () => {
    const progress = createSurvivalUpgradeProgress(
      [['tierUpgrade']],
      [
        'mushroom', 'fireFlower', 'UPG_blueRing', 'UPG_redRing',
        'UPG_magicBoomerang', 'UPG_magicSword', 'UPG_bombBag', 'UPG_quiver',
      ]
    );
    const result = applySurvivalClassicDamageLoss(progress, true, false, {
      canGetMushroom: true,
      isMarioBase: false,
      classicPowerupMode: true,
      characterId: 'link',
    });

    expect(result.obtained).toEqual([
      'mushroom', 'UPG_blueRing', 'UPG_bombBag', 'UPG_quiver',
    ]);
    expect(result.available).toEqual(progress.available);
    expect(result.viewed).toEqual(progress.viewed);
  });

  it('removes both Classic power-up bundles for LoseEverything, including never-lose IDs', () => {
    const progress = createSurvivalUpgradeProgress(
      [['tierUpgrade']],
      ['mushroom', 'fireFlower', 'UPG_blueRing', 'UPG_redRing', 'UPG_magicSword']
    );
    const result = applySurvivalClassicDamageLoss(progress, true, true, {
      canGetMushroom: true,
      isMarioBase: false,
      classicPowerupMode: true,
      characterId: 'link',
    });

    expect(result.obtained).toEqual([]);
  });

  it('uses per-character loss bundles instead of assuming every granted bonus is lost', () => {
    const samus = createSurvivalUpgradeProgress(
      [[]],
      ['mushroom', 'fireFlower', 'UPG_longBeam', 'UPG_missile', 'UPG_screwAttack', 'UPG_missileExpansion', 'UPG_samusClassicWeapon', 'UPG_variaSuit']
    );
    const afterSamusHit = applySurvivalClassicDamageLoss(samus, true, false, {
      canGetMushroom: true,
      isMarioBase: false,
      classicPowerupMode: true,
      characterId: 'samus',
      classicFireFlowerLossBonusUpgrades: ['UPG_samusClassicWeapon'],
    });
    expect(afterSamusHit.obtained).toEqual([
      'mushroom', 'UPG_longBeam', 'UPG_missile', 'UPG_missileExpansion', 'UPG_variaSuit',
    ]);

    const sophia = createSurvivalUpgradeProgress(
      [[]],
      ['mushroom', 'fireFlower', 'UPG_hyper', 'UPG_hover', 'UPG_crusher', 'UPG_wallClimb', 'UPG_ceilingClimb', 'UPG_sophiaClassicWeapon']
    );
    const afterSophiaHit = applySurvivalClassicDamageLoss(sophia, true, false, {
      canGetMushroom: true,
      isMarioBase: false,
      classicPowerupMode: true,
      characterId: 'sophia',
    });
    expect(afterSophiaHit.obtained).toEqual([
      'mushroom', 'UPG_hyper', 'UPG_hover', 'UPG_sophiaClassicWeapon',
    ]);
  });

  it('uses inherited loss bundles and supports an empty override', () => {
    const megaMan = createSurvivalUpgradeProgress([[]], [
      'mushroom', 'fireFlower', 'UPG_chargeShot', 'UPG_classicWeapon',
    ]);
    const afterMegaManHit = applySurvivalClassicDamageLoss(megaMan, true, false, {
      canGetMushroom: true,
      isMarioBase: false,
      classicPowerupMode: true,
      characterId: 'megaman',
      classicFireFlowerLossBonusUpgrades: ['UPG_classicWeapon'],
    });
    expect(afterMegaManHit.obtained).toEqual(['mushroom', 'UPG_chargeShot']);

    const ryu = createSurvivalUpgradeProgress([[]], ['mushroom', 'fireFlower', 'UPG_scroll']);
    const afterRyuHit = applySurvivalClassicDamageLoss(ryu, true, false, {
      canGetMushroom: true,
      isMarioBase: false,
      classicPowerupMode: true,
      characterId: 'ryu',
    });
    expect(afterRyuHit.obtained).toEqual(['mushroom', 'UPG_scroll']);
  });

  it('removes Mushroom and its default bundle when no Fire Flower was active', () => {
    const progress = createSurvivalUpgradeProgress([[]], ['mushroom', 'UPG_chargeShot']);
    const result = applySurvivalClassicDamageLoss(progress, false, false, {
      canGetMushroom: true,
      isMarioBase: false,
      classicPowerupMode: true,
      characterId: 'megaman',
    });
    expect(result.obtained).toEqual([]);
  });

  it('does not record max-tier ammo and energy rewards as permanent upgrades', () => {
    const initial = createSurvivalUpgradeProgress([['tierUpgrade']], ['tierUpgrade']);
    const result = chooseSurvivalTierStrengtheningUpgrades(initial, () => 0, {
      canGetMushroom: false,
      isMarioBase: false,
      classicPowerupMode: false,
      characterId: 'link',
    });

    expect(result.upgrades).toEqual(['REG_arrowAmmo', 'REG_arrowAmmo']);
    expect(result.progress.obtained).toEqual(['tierUpgrade']);
    expect(result.progress.available).toEqual([]);
    expect(result.progress.viewed).toEqual([]);
  });

  it('applies priority pickups sequentially across the two strengthening picks', () => {
    const initial = createSurvivalUpgradeProgress([['tierUpgrade']]);
    const result = chooseSurvivalTierStrengtheningUpgrades(initial, () => 0, {
      canGetMushroom: true,
      isMarioBase: true,
      classicPowerupMode: false,
      characterId: 'mario',
    });

    expect(result.upgrades).toEqual(['mushroom', 'fireFlower']);
    expect(result.progress.obtained).toEqual(['mushroom', 'fireFlower']);
  });

  it('does not mutate the caller progress when choosing a candidate', () => {
    const progress = createSurvivalUpgradeProgress([['alpha', 'beta']]);
    chooseSurvivalUpgrade(progress, () => 0.99);
    expect(progress.available).toEqual(['alpha', 'beta']);
    expect(progress.viewed).toEqual([]);
  });
});


describe('Survival stored upgrade recovery', () => {
  it('restores saved upgrades and viewed state without restoring the saved tier', () => {
    const initial = createSurvivalUpgradeProgress(
      [['UPG_iceBeam', 'UPG_waveBeam'], ['UPG_variaSuit', 'UPG_screwAttack']],
      ['UPG_missile'],
    );
    const progress = { ...initial, currentTier: 0, viewed: ['UPG_iceBeam'] };
    const restored = restoreSurvivalStoredUpgrades(progress, {
      upgrades: ['UPG_variaSuit', 'UPG_screwAttack'],
      viewed: ['UPG_waveBeam'],
      tier: 1,
    }, 'samus');

    expect(restored.obtained).toEqual(['UPG_missile', 'UPG_variaSuit', 'UPG_screwAttack']);
    expect(restored.viewed).toEqual(['UPG_waveBeam']);
    expect(restored.currentTier).toBe(0);
    expect(restored.available).not.toContain('UPG_variaSuit');
    expect(restored.available).not.toContain('UPG_screwAttack');
  });

  it('applies single-upgrade replacement order while restoring saved upgrades', () => {
    const initial = createSurvivalUpgradeProgress(
      [['UPG_iceBeam', 'UPG_waveBeam']],
      ['UPG_iceBeam'],
    );
    const restored = restoreSurvivalStoredUpgrades(initial, {
      upgrades: ['UPG_waveBeam'],
      viewed: [],
      tier: 0,
    }, 'samus');

    expect(restored.obtained).toEqual(['UPG_waveBeam']);
    expect(restored.available).toContain('UPG_iceBeam');
    expect(restored.available).not.toContain('UPG_waveBeam');
  });

  it('leaves progress unchanged when there is no stored snapshot', () => {
    const initial = createSurvivalUpgradeProgress([['UPG_whipLevel3']], ['UPG_dagger']);
    expect(restoreSurvivalStoredUpgrades(initial, null, 'simon')).toBe(initial);
  });
});

describe('Survival Modern damage loss', () => {
  it('keeps tier upgrades for KeepUpgrades while removing Mushroom and its bonuses', () => {
    const initial = createSurvivalUpgradeProgress(
      [['tierUpgrade']], ['mushroom', 'UPG_chargeShot', 'fireFlower', 'tierUpgrade']
    );
    const result = applySurvivalModernDamageLoss(initial, {
      characterId: 'megaman', response: 'keepUpgrades',
      isMarioBase: false, difficultyVeryEasy: false,
    });
    expect(result.progress.obtained).toEqual(['fireFlower', 'tierUpgrade']);
    expect(result.progress.available).toEqual([]);
    expect(result.stored).toBeNull();
  });

  it('also removes Fire Flower for MarioBase characters under KeepUpgrades', () => {
    const initial = createSurvivalUpgradeProgress([['tierUpgrade']], ['mushroom', 'fireFlower']);
    const result = applySurvivalModernDamageLoss(initial, {
      characterId: 'mario', response: 'keepUpgrades',
      isMarioBase: true, difficultyVeryEasy: false,
    });
    expect(result.progress.obtained).toEqual([]);
  });

  it('preserves never-lose upgrades and stores remaining restorable upgrades on LoseSome', () => {
    const initial = createSurvivalUpgradeProgress(
      [['UPG_iceBeam', 'UPG_waveBeam', 'UPG_variaSuit', 'UPG_screwAttack']],
      ['mushroom', 'UPG_longBeam', 'UPG_missile', 'UPG_morphBall',
        'UPG_missileExpansion', 'UPG_variaSuit', 'UPG_screwAttack']
    );
    const result = applySurvivalModernDamageLoss(initial, {
      characterId: 'samus', response: 'loseSomeUpgrades',
      isMarioBase: false, difficultyVeryEasy: false,
    });
    expect(result.progress.obtained).toEqual(['UPG_missile', 'UPG_morphBall', 'UPG_missileExpansion']);
    expect(result.stored?.upgrades).toEqual(['UPG_variaSuit', 'UPG_screwAttack']);
    expect(result.stored?.tier).toBe(0);
    expect(result.progress.currentTier).toBe(0);
    expect(result.progress.viewed).toEqual([]);
  });

  it('applies the Mega Man/Bass pre-loss one-third restorable reduction deterministically', () => {
    const candidates = ['UPG_superArm', 'UPG_metalBlade', 'UPG_hardKnuckle',
      'UPG_pharaohShot', 'UPG_chargeKick', 'UPG_flameBlast'];
    const initial = createSurvivalUpgradeProgress([candidates], candidates);
    const result = applySurvivalModernDamageLoss(initial, {
      characterId: 'megaman', response: 'loseSomeUpgrades',
      isMarioBase: false, difficultyVeryEasy: false,
      removeOneThirdOfRestorableUpgrades: true,
      random: (() => { let call = 0; return () => (call++ % 2 === 0 ? 0 : 0.99); })(),
    });
    // Original AS3 indexes the first count entries, even when random is near 1.
    expect(result.progress.obtained).toEqual([
      'UPG_hardKnuckle', 'UPG_pharaohShot', 'UPG_chargeKick', 'UPG_flameBlast',
    ]);
    expect(result.stored?.upgrades).toEqual([
      'UPG_hardKnuckle', 'UPG_pharaohShot', 'UPG_chargeKick', 'UPG_flameBlast',
    ]);
  });

  it('does not offer replacements merely because LoseSome retained a permanent upgrade', () => {
    const initial = createSurvivalUpgradeProgress(
      [['UPG_superArm', 'UPG_metalBlade']],
      ['UPG_superArm']
    );
    const result = applySurvivalModernDamageLoss(initial, {
      characterId: 'megaman', response: 'loseSomeUpgrades',
      isMarioBase: false, difficultyVeryEasy: false,
    });
    expect(result.progress.obtained).toEqual(['UPG_superArm']);
    expect(result.progress.available).toEqual(['UPG_metalBlade']);
    expect(result.progress.available).not.toContain('UPG_energyBalancer');
  });

  it('resets all upgrades to the character start set on LoseAll', () => {
    const initial = createSurvivalUpgradeProgress(
      [['UPG_whipLevel3'], ['UPG_dagger', 'UPG_holyWater']],
      ['mushroom', 'UPG_whipLevel2', 'UPG_whipLevel3', 'UPG_dagger']
    );
    const result = applySurvivalModernDamageLoss(initial, {
      characterId: 'simon', response: 'loseAllUpgrades',
      isMarioBase: false, difficultyVeryEasy: false,
    });
    expect(result.progress.obtained).toEqual(['UPG_dagger']);
    expect(result.progress.available).toEqual(['UPG_whipLevel3']);
    expect(result.progress.currentTier).toBe(0);
    expect(result.stored).toBeNull();
  });

  it('does not cascade Mushroom bonuses at Very Easy difficulty', () => {
    const initial = createSurvivalUpgradeProgress([['tierUpgrade']], ['mushroom', 'UPG_chargeShot']);
    const result = applySurvivalModernDamageLoss(initial, {
      characterId: 'megaman', response: 'keepUpgrades',
      isMarioBase: false, difficultyVeryEasy: true,
    });
    expect(result.progress.obtained).toEqual(['UPG_chargeShot']);
  });
});
