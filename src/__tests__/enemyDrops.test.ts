import { describe, expect, it, vi } from 'vitest';
import { collectPickups } from '../engine/combat';
import { damageEnemy } from '../engine/enemies';
import { createHeroEntity, makeEnemy } from '../engine/levels';
import { createEnemyAmmoPickup } from '../engine/enemyDrops';
import type { GameState } from '../types';

function makeState(
  type: 'link' | 'samus',
  powerupMode: 'modern' | 'classic' = 'modern'
): GameState {
  return {
    player: createHeroEntity(type, 0, 100, 100),
    pickups: [],
    effects: [],
    score: 0,
    areaType: 'normal',
    mode: 'playing',
    settingsSnapshot: { powerupMode },
  } as unknown as GameState;
}

const enemy = { x: 240, y: 192, height: 32 };

describe('source-backed Link and Samus enemy drops', () => {
  it('uses the original inclusive 25% drop-rate boundary', () => {
    const state = makeState('link');
    state.player.upgrades = ['bomb'];

    expect(createEnemyAmmoPickup(state, enemy, 0.25)?.kind).toBe('REG_bombAmmo');
    expect(createEnemyAmmoPickup(state, enemy, 0.250001)).toBeNull();
  });

  it('selects Link modern drops from the original bow/bomb table', () => {
    const state = makeState('link');
    state.player.upgrades = ['bow'];

    expect(createEnemyAmmoPickup(state, enemy, 0, 0.499999)?.kind).toBe('REG_arrowAmmo');
    expect(createEnemyAmmoPickup(state, enemy, 0, 0.5)?.kind).toBe('REG_bombAmmo');

    state.player.upgrades = ['bomb'];
    expect(createEnemyAmmoPickup(state, enemy, 0, 0.99)?.kind).toBe('REG_bombAmmo');

    state.player.upgrades = [];
    expect(createEnemyAmmoPickup(state, enemy, 0, 0.99)?.kind).toBe('REG_bombAmmo');
  });

  it('uses Link classic-mode precedence and emits no drops without an eligible upgrade', () => {
    const state = makeState('link', 'classic');
    state.player.upgrades = ['bow', 'bomb'];
    expect(createEnemyAmmoPickup(state, enemy, 0)?.kind).toBe('REG_bombAmmo');

    state.player.upgrades = ['bow'];
    expect(createEnemyAmmoPickup(state, enemy, 0)?.kind).toBe('REG_arrowAmmo');

    state.player.upgrades = [];
    expect(createEnemyAmmoPickup(state, enemy, 0)).toBeNull();
  });

  it('matches Samus modern/classic missile drop eligibility', () => {
    const state = makeState('samus');
    expect(createEnemyAmmoPickup(state, enemy, 0)?.kind).toBe('REG_missileAmmo');

    state.settingsSnapshot!.powerupMode = 'classic';
    state.player.upgrades = [];
    expect(createEnemyAmmoPickup(state, enemy, 0)).toBeNull();

    state.player.upgrades = ['missile'];
    expect(createEnemyAmmoPickup(state, enemy, 0)?.kind).toBe('REG_missileAmmo');
  });

  it('collects Link and Samus enemy ammo drops through their normal pickup handlers', () => {
    const link = makeState('link');
    link.player.upgrades = ['bow'];
    const linkEnemy = { x: link.player.x, y: link.player.y + 16, height: 32 };
    const arrowDrop = createEnemyAmmoPickup(link, linkEnemy, 0, 0);
    expect(arrowDrop).not.toBeNull();
    link.pickups.push(arrowDrop!);
    collectPickups(link, 1 / 60);
    expect(link.player.linkArrowAmmo).toBe(12);
    expect(link.pickups).toHaveLength(0);

    const samus = makeState('samus');
    samus.player.samusMissileAmmo = 0;
    const samusEnemy = { x: samus.player.x, y: samus.player.y + 16, height: 32 };
    const missileDrop = createEnemyAmmoPickup(samus, samusEnemy, 0);
    expect(missileDrop?.kind).toBe('REG_missileAmmo');
    samus.pickups.push(missileDrop!);
    collectPickups(samus, 1 / 60);
    expect(samus.player.samusMissileAmmo).toBe(2);
    expect(samus.player.upgrades).toContain('missile');
    expect(samus.pickups).toHaveLength(0);
  });

  it('routes normal enemy deaths through the source-backed drop table', () => {
    const state = makeState('link');
    state.player.upgrades = ['bow'];
    const target = makeEnemy('goomba', 240, 192);
    vi.spyOn(Math, 'random')
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0.1);

    try {
      damageEnemy(state, target, target.hp, ['pierce_always'], 100, 'other');

      expect(target.state).toBe('dead');
      expect(state.pickups).toHaveLength(1);
      expect(state.pickups[0]?.kind).toBe('REG_arrowAmmo');
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('counts source Enemy.die statistics once and tracks PR_PIERCE_PAS separately', () => {
    const state = makeState('link');
    const normal = makeEnemy('goomba', 240, 192);
    damageEnemy(state, normal, normal.hp, ['pierce_always'], 100, 'other');
    expect(state.numEnemiesDefeated).toBe(1);
    expect(state.numArmoredEnemiesDefeated ?? 0).toBe(0);

    const armored = makeEnemy('goomba', 280, 192);
    armored.armored = true;
    armored.pierceResistance = 5;
    damageEnemy(state, armored, armored.hp, ['pierce_armor'], 100, 'other', 6);
    expect(state.numEnemiesDefeated).toBe(2);
    expect(state.numArmoredEnemiesDefeated).toBe(1);

    damageEnemy(state, armored, armored.hp, ['pierce_armor'], 100, 'other', 6);
    expect(state.numEnemiesDefeated).toBe(2);
    expect(state.numArmoredEnemiesDefeated).toBe(1);
  });

  it('counts armored defeat properties even on the title level but excludes its normal defeat total', () => {
    const state = makeState('link');
    state.mode = 'title';
    const armored = makeEnemy('goomba', 240, 192);
    armored.pierceResistance = 5;

    damageEnemy(state, armored, armored.hp, ['pierce_armor'], 100, 'other', 6);

    expect(state.numEnemiesDefeated ?? 0).toBe(0);
    expect(state.numArmoredEnemiesDefeated).toBe(1);
  });

  it('does not drop items from Bowser or outside active gameplay', () => {
    const state = makeState('link');
    state.player.upgrades = ['bow'];
    expect(createEnemyAmmoPickup(state, { ...enemy, kind: 'bowser' }, 0)).toBeNull();
    expect(createEnemyAmmoPickup(state, { ...enemy, kind: 'bowser_fake' }, 0)).toBeNull();

    state.mode = 'title';
    expect(createEnemyAmmoPickup(state, enemy, 0)).toBeNull();
  });

  it('anchors immediate drops at the defeated enemy and marks Link ammo as boomerang-grabbable', () => {
    const state = makeState('link');
    state.player.upgrades = ['bomb'];
    const pickup = createEnemyAmmoPickup(state, enemy, 0);
    expect(pickup).toMatchObject({
      kind: 'REG_bombAmmo',
      x: 240,
      y: 187,
      boomerangGrabbable: true,
      emergeTimer: 0,
      age: 0,
    });
  });
});
