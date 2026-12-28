import { describe, expect, it } from 'vitest';
import { resolveRuntimeEnemyVitals, resolveSourceEnemyHealth } from '../engine/enemyhealth';
import type { CharacterId, EnemyKind } from '../types';

const marioContext = { playerType: 'mario' as CharacterId };

describe('source enemy health catalog', () => {
  it.each([
    ['goomba', 250],
    ['koopa_green', 600],
    ['koopa_red', 600],
    ['parakoopa_green', 900],
    ['parakoopa_green_horiz', 900],
    ['parakoopa_red', 900],
    ['beetle', 600],
    ['spiketop', 600],
    ['spiny', 350],
    ['piranha_green', 275],
    ['piranha_red', 275],
    ['piranha_green_down', 275],
    ['piranha_red_down', 275],
    ['blooper', 600],
    ['cheep_slow', 300],
    ['cheep_fast', 300],
    ['cheep_flying', 200],
    ['hammer_bro', 800],
    ['hammer_bro_chase', 800],
    ['lakitu', 800],
    ['bullet_bill', 400],
    ['crab', 600],
    ['fly', 350],
    ['barrel', 400],
    ['icicle', 25],
  ] as const satisfies ReadonlyArray<readonly [EnemyKind, number]>)(
    '%s resolves to %i original source health units',
    (kind, sourceHealth) => {
      expect(resolveSourceEnemyHealth(kind, marioContext)).toMatchObject({
        policy: 'finite',
        sourceHealth,
      });
    },
  );

  it('preserves Koopa flying/walking health and ordered transition thresholds', () => {
    expect(resolveSourceEnemyHealth('koopa_green', marioContext)).toMatchObject({
      sourceHealth: 600,
      transition: {
        kind: 'koopa',
        flyingToWalkingAtOrBelow: 600,
        shellAtOrBelow: 200,
        shellRecoverySegmentsMs: [3800, 900, 250],
      },
    });
    expect(resolveSourceEnemyHealth('parakoopa_red', marioContext).sourceHealth).toBe(900);
  });

  it('preserves Crab fireball health override and frozen transition exception', () => {
    expect(resolveSourceEnemyHealth('crab', marioContext)).toMatchObject({
      sourceHealth: 600,
      transition: {
        kind: 'crab',
        marioFireballHealth: 400,
        angryAtOrBelow: 400,
        frozenFireballStillSetsHealth: true,
        frozenSuppressesAngryTransition: true,
      },
    });
  });

  it('resolves Bowser health from MarioBase identity and weapon configuration', () => {
    expect(resolveSourceEnemyHealth('bowser', { playerType: 'mario' }).sourceHealth).toBe(5000);
    expect(resolveSourceEnemyHealth('bowser_fake', { playerType: 'luigi', bowserType: 'Hammer' }).sourceHealth).toBe(5000);
    expect(resolveSourceEnemyHealth('bowser', { playerType: 'link', bowserType: 'Fireball' }).sourceHealth).toBe(2400);
    expect(resolveSourceEnemyHealth('bowser', { playerType: 'link', bowserType: 'Hammer' }).sourceHealth).toBe(3600);
    expect(resolveSourceEnemyHealth('bowser_fake', { playerType: 'samus', bowserType: 'FireballHammer' }).sourceHealth).toBe(4400);
  });

  it('keeps FireEnemy at source default zero health with pierce resistance 11', () => {
    expect(resolveSourceEnemyHealth('fire_enemy', marioContext)).toEqual({
      policy: 'zeroHealthSpecial',
      sourceHealth: 0,
      pierceResistance: 11,
    });
  });
});


describe('runtime enemy health normalization', () => {
  it('converts finite source health to the shared port HP scale', () => {
    expect(resolveRuntimeEnemyVitals('goomba', marioContext)).toEqual({
      policy: 'finite',
      hp: 2.5,
      maxHp: 2.5,
    });
    expect(resolveRuntimeEnemyVitals('parakoopa_red', marioContext)).toMatchObject({
      policy: 'finite',
      hp: 9,
      maxHp: 9,
      transition: { kind: 'koopa' },
    });
    expect(resolveRuntimeEnemyVitals('crab', marioContext)).toMatchObject({
      policy: 'finite',
      hp: 6,
      maxHp: 6,
      transition: { kind: 'crab', marioFireballHealth: 400 },
    });
  });

  it('normalizes Bowser with the selected player and weapon configuration', () => {
    expect(resolveRuntimeEnemyVitals('bowser', {
      playerType: 'mario',
      bowserType: 'Hammer',
    })).toMatchObject({ policy: 'finite', hp: 50, maxHp: 50 });
    expect(resolveRuntimeEnemyVitals('bowser', {
      playerType: 'link',
      bowserType: 'Hammer',
    })).toMatchObject({ policy: 'finite', hp: 36, maxHp: 36 });
  });

  it('keeps FireEnemy outside the finite HP scale', () => {
    expect(resolveRuntimeEnemyVitals('fire_enemy', marioContext)).toEqual({
      policy: 'zeroHealthSpecial',
      sourceHealth: 0,
      pierceResistance: 11,
    });
  });
});
