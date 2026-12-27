import { describe, expect, it, vi } from 'vitest';
import { collectPickups } from '../engine/combat';
import { damageEnemy, resolveSourceEnemyDeathVisual } from '../engine/enemies';
import { spawnSourceEnemyDeathClip } from '../engine/effects';
import { assets } from '../engine/assets';
import { createHeroEntity, makeEnemy } from '../engine/levels';
import { createEnemyAmmoPickup } from '../engine/enemyDrops';
import type { GameState } from '../types';

function makeState(
  type: 'link' | 'samus',
  powerupMode: 'modern' | 'classic' = 'modern'
): GameState {
  return {
    player: createHeroEntity(type, 0, 100, 100),
    enemies: [],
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

  it('maps source attack identities to their character-specific Enemy.die clips and timings', () => {
    const target = makeEnemy('goomba', 240, 192);
    const cases = [
      ['link_sword', 'link', 'LinkSimpleGraphics', 0.085],
      ['simon_whip', 'simon', 'SimonSimpleGraphics', 0.1],
      ['samus_beam', 'samus', 'SamusSimpleGraphics', 0.055],
      ['bill_normal_shot', 'bill', 'BillSimpleGraphics', 0.13],
      ['ryu_slash', 'ryu', 'RyuSimpleGraphics', 1 / 30],
      ['megaman_buster', 'megaman', 'MegaManSimpleGraphics', 0.032],
      ['bass_buster', 'bass', 'BassSimpleGraphics', 0.032],
    ] as const;

    for (const [attackId, playerType, clipName, frameInterval] of cases) {
      expect(resolveSourceEnemyDeathVisual(playerType, target, attackId, 100)).toMatchObject({
        clipName,
        startLabel: attackId === 'simon_whip' ? 'destroyFlameStart' : 'enemyExplosionStart',
        endLabel: attackId === 'simon_whip' ? 'destroyFlameEnd' : 'enemyExplosionEnd',
        frameInterval,
        x: target.x,
        y: target.y - target.height / 2,
      });
    }

    expect(resolveSourceEnemyDeathVisual('link', target, 'link_sword', 100)?.sound).toBe('linkKillEnemy');
    expect(resolveSourceEnemyDeathVisual('bill', target, 'bill_normal_shot', 100)?.sound).toBe('billEnemyExplode');
    expect(resolveSourceEnemyDeathVisual('ryu', target, 'ryu_slash', 100)?.sound).toBe('ryuKillEnemy');

    expect(resolveSourceEnemyDeathVisual('mario', target, 'mario_fireball', 100)).toMatchObject({
      clipName: 'StarBurst',
      startLabel: 'start',
      endLabel: 'end',
      frameInterval: 1 / 30,
      x: target.x + 12,
      y: target.y,
    });
    expect(resolveSourceEnemyDeathVisual('link', target, 'link_boomerang', 100)).toBeNull();
    expect(resolveSourceEnemyDeathVisual('link', { ...target, kind: 'bowser' }, 'link_sword', 100)).toBeNull();
  });

  it('spawns four source SamusGuts pieces except for normal and wave beam kills', () => {
    const target = makeEnemy('goomba', 240, 192);
    const missileVisual = resolveSourceEnemyDeathVisual('samus', target, 'samus_missile', 100);
    expect(missileVisual?.samusGuts).toBe(true);
    expect(resolveSourceEnemyDeathVisual('samus', target, 'samus_beam', 100)?.samusGuts).toBe(false);
    expect(resolveSourceEnemyDeathVisual('samus', target, 'samus_wave_beam', 100)?.samusGuts).toBe(false);

    const state = makeState('samus');
    vi.spyOn(assets, 'getClip').mockImplementation((clipName) => {
      if (clipName === 'SamusSimpleGraphics') {
        return { labels: { enemyExplosionStart: 1, enemyExplosionEnd: 2 }, frames: [{}, {}] as never[] };
      }
      if (clipName === 'SamusGuts') {
        return {
          labels: {
            startEnemy_1: 1, endEnemy_1: 3,
            startEnemy_2: 4, endEnemy_2: 6,
            startEnemy_4: 7, endEnemy_4: 9,
            startEnemy_5: 10, endEnemy_5: 12,
          },
          frames: Array.from({ length: 12 }, () => ({})) as never[],
        };
      }
      return null;
    });

    try {
      expect(spawnSourceEnemyDeathClip(state, missileVisual!)).toBe(true);
      const guts = state.effects.filter(effect =>
        effect.kind === 'enemy_death_clip' && effect.deathClipName === 'SamusGuts'
      );
      expect(guts).toHaveLength(4);
      expect(guts.map(piece => [piece.vx, piece.vy, piece.deathClipGravity])).toEqual([
        [300, -200, 500],
        [300, -200, 350],
        [-300, -200, 500],
        [-300, -200, 350],
      ]);
      expect(guts.map(piece => piece.deathClipEndX)).toEqual([350, 350, 130, 130]);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('uses the source Link enemy explosion timeline and hides the defeated sprite', () => {
    const state = makeState('link');
    const target = makeEnemy('goomba', 240, 192);
    target.hp = 1;
    target.maxHp = 1;
    state.enemies.push(target);
    vi.spyOn(assets, 'getClip').mockReturnValue({
      labels: { enemyExplosionStart: 2, enemyExplosionEnd: 4 },
      frames: [{}, {}, {}, {}] as never[],
    });

    try {
      damageEnemy(state, target, target.hp, ['pierce_always'], 100, 'other', 11, 'link_sword');
      expect(target.deathVisualHandled).toBe(true);
      expect(state.enemies).not.toContain(target);
      expect(state.effects).toContainEqual(expect.objectContaining({
        kind: 'enemy_death_clip',
        deathClipName: 'LinkSimpleGraphics',
        deathClipFrameStart: 1,
        deathClipFrameEnd: 3,
        deathClipFrameInterval: 0.085,
        maxAge: 0.255,
      }));
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('keeps Bowser non-hittable throughout the axe bridge sequence', () => {
    const state = makeState('link');
    const bowser = makeEnemy('bowser', 280, 192);
    bowser.hp = 1;
    bowser.bowserBridgePhase = 'breaking';

    damageEnemy(state, bowser, 999, ['pierce_always'], 100);
    expect(bowser.hp).toBe(1);
    expect(bowser.state).toBe('active');

    bowser.bowserBridgePhase = 'falling';
    damageEnemy(state, bowser, 999, ['pierce_always'], 100);
    expect(bowser.hp).toBe(1);
    expect(bowser.state).toBe('active');
  });

  it('uses Bowser.die() world-specific frame and stops horizontal motion', () => {
    const state = makeState('link');
    state.levelId = '3-4';
    const bowser = makeEnemy('bowser', 280, 192);
    bowser.hp = 1;
    bowser.maxHp = 1;
    bowser.vx = 80;

    damageEnemy(state, bowser, 1, ['pierce_always'], 100);

    expect(bowser.state).toBe('dead');
    expect(bowser.bowserDeathLabel).toBe('die_3');
    expect(bowser.vx).toBe(0);
    expect(state.effects.some(effect => effect.kind === 'explosion')).toBe(false);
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
