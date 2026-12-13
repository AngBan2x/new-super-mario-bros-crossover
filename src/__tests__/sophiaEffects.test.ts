import { afterEach, describe, expect, it } from 'vitest';
import { assets } from '../engine/assets';
import { damageEnemy } from '../engine/enemies';
import { updateProjectiles } from '../engine/combat';
import { spawnSophiaExplosion, updateEffects } from '../engine/effects';
import { makeEnemy, createHeroEntity } from '../engine/levels';
import { damagePlayer } from '../engine/physics';
import { GameState } from '../types';

const previousManifest = () => assets.spritesManifest;

function installExplosionManifest(): void {
  assets.spritesManifest = {
    SophiaExplosion: {
      labels: {
        bulletExplodeStart: 2,
        bulletExplodeEnd: 4,
        enemyDieStart: 5,
        enemyDieEnd: 8,
        playerDieStart: 9,
        playerDieEnd: 12,
      },
      frames: Array.from({ length: 12 }, () => ({ layers: [] })),
    },
  } as unknown as typeof assets.spritesManifest;
}

describe('Sophia homing missile orientation', () => {
  it('keeps scaleX positive while rotation tracks a target behind the missile', () => {
    const projectile = {
      id: 'homing-test',
      kind: 'homing_missile',
      x: 100,
      y: 100,
      vx: -10,
      vy: 0,
      width: 18,
      height: 18,
      facing: 1,
      rotationDeg: 0,
      age: 0,
      maxAge: 5,
      damage: 1,
      properties: [],
      targetEnemyId: 'target',
      missileSpeed: 0,
      inactiveTimer: 0,
    };
    const state = {
      player: createHeroEntity('sophia', 0, 500, 400),
      enemies: [{
        id: 'target',
        kind: 'goomba',
        x: 40,
        y: 116,
        width: 32,
        height: 32,
        state: 'active',
        armored: false,
      }],
      projectiles: [projectile],
      cameraX: 0,
      cameraY: 0,
      worldWidth: 640,
      worldHeight: 480,
      rows: 15,
      cols: 20,
      effects: [],
      tiles: Array.from({ length: 15 }, () =>
        Array.from({ length: 20 }, () => ({
          kind: 'empty', broken: false, hidden: false, revealed: false,
        }))
      ),
    } as unknown as GameState;

    updateProjectiles(state, 1 / 60);

    expect(projectile.facing).toBe(1);
    expect(projectile.rotationDeg).toBeCloseTo(180, 0);
  });
});

describe('SophiaExplosion timeline', () => {
  const originalManifest = previousManifest();

  afterEach(() => {
    assets.spritesManifest = originalManifest;
  });

  it('uses each original label range and advances at 30 fps', () => {
    installExplosionManifest();
    const state = { effects: [] } as unknown as GameState;

    expect(spawnSophiaExplosion(state, 'bullet', 10, 20)).toBe(true);
    expect(spawnSophiaExplosion(state, 'enemy', 30, 40)).toBe(true);
    expect(spawnSophiaExplosion(state, 'player', 50, 60)).toBe(true);

    expect(state.effects).toMatchObject([
      { kind: 'sophia_explosion', sophiaExplosionType: 'bullet', x: 10, y: 20, frameStart: 1, frameEnd: 3, maxAge: 3 / 30 },
      { kind: 'sophia_explosion', sophiaExplosionType: 'enemy', x: 30, y: 40, frameStart: 4, frameEnd: 7, maxAge: 4 / 30 },
      { kind: 'sophia_explosion', sophiaExplosionType: 'player', x: 50, y: 60, frameStart: 8, frameEnd: 11, maxAge: 4 / 30 },
    ]);
  });

  it('falls back without inventing frame ranges when the extracted clip labels are missing', () => {
    assets.spritesManifest = {
      SophiaExplosion: { labels: {}, frames: [{ layers: [] }] },
    } as unknown as typeof assets.spritesManifest;
    const state = { effects: [] } as unknown as GameState;

    expect(spawnSophiaExplosion(state, 'bullet', 12, 24)).toBe(false);
    expect(state.effects[0]).toMatchObject({ kind: 'explosion', x: 12, y: 24 });
  });

  it('keeps the enemy in the source death lifecycle and creates the dedicated sequence', () => {
    installExplosionManifest();
    const enemy = makeEnemy('goomba', 120, 160);
    const state = {
      player: createHeroEntity('sophia', 0, 100, 100),
      areaType: 'normal',
      enemies: [enemy],
      effects: [],
      pickups: [],
      score: 0,
    } as unknown as GameState;

    damageEnemy(state, enemy, enemy.hp, [], 100, 'sophia');

    expect(state.enemies).toContain(enemy);
    expect(enemy.state).toBe('dead');
    expect(enemy.deathOffscreen).toBe(true);
    expect(state.effects).toContainEqual(expect.objectContaining({
      kind: 'sophia_explosion',
      sophiaExplosionType: 'enemy',
      x: enemy.x,
      y: enemy.y - enemy.height / 2,
    }));
    expect(state.score).toBe(enemy.scoreValue);
  });

  it('uses the player-death sequence for Sophia instead of the generic death cue', () => {
    installExplosionManifest();
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.hp = 1;
    player.powerTier = 0;
    const state = { player, effects: [] } as unknown as GameState;

    damagePlayer(state);

    expect(player.dead).toBe(true);
    expect(state.effects).toContainEqual(expect.objectContaining({
      kind: 'sophia_explosion',
      sophiaExplosionType: 'player',
      x: player.x,
      y: player.y,
    }));
  });

  it('removes the sequence when its terminal frame duration elapses', () => {
    installExplosionManifest();
    const state = { effects: [] } as unknown as GameState;
    spawnSophiaExplosion(state, 'bullet', 10, 20);

    updateEffects(state, 3 / 30);

    expect(state.effects).toHaveLength(0);
  });
});


describe('Sophia normal missile lifetime', () => {
  it('does not expire an on-screen triple missile by age alone', () => {
    const projectile = {
      id: 'triple-missile-lifetime',
      kind: 'sophia_missile',
      x: 100,
      y: 100,
      vx: 0,
      vy: 0,
      width: 24,
      height: 14,
      damage: 3,
      facing: 1,
      age: 2.7,
      maxAge: 2.8,
      bounces: 0,
      gravityScale: 0,
      properties: [],
      missileAxis: 'x',
      missileDirection: 1,
    };
    const state = {
      player: createHeroEntity('sophia', 0, 500, 400),
      enemies: [],
      projectiles: [projectile],
      cameraX: 0,
      cameraY: 0,
      worldWidth: 640,
      worldHeight: 480,
      rows: 15,
      cols: 20,
      effects: [],
      tiles: Array.from({ length: 15 }, () =>
        Array.from({ length: 20 }, () => ({
          kind: 'empty', broken: false, hidden: false, revealed: false,
        }))
      ),
    } as unknown as GameState;

    updateProjectiles(state, 0.2);

    expect(state.projectiles).toContain(projectile);
    expect(projectile.age).toBeCloseTo(2.9);
    expect(projectile.x).toBeGreaterThan(100);
  });
});


describe('Sophia missile terrain registrations', () => {
  const makeState = (projectile: Record<string, unknown>) => ({
    player: createHeroEntity('sophia', 0, 500, 400),
    enemies: [],
    projectiles: [projectile],
    cameraX: 0,
    cameraY: 0,
    worldWidth: 640,
    worldHeight: 480,
    rows: 15,
    cols: 20,
    effects: [],
    tiles: Array.from({ length: 15 }, (_, row) =>
      Array.from({ length: 20 }, (_, col) => ({
        kind: row === 3 && col === 3 ? 'solid' : 'empty',
        broken: false,
        hidden: false,
        revealed: false,
      }))
    ),
  } as unknown as GameState);

  it('lets a triple missile pass through non-brick ground', () => {
    const projectile = {
      id: 'triple-missile-solid-ground', kind: 'sophia_missile',
      x: 110, y: 110, vx: 0, vy: 0, width: 24, height: 14,
      damage: 3, facing: 1, age: 0, maxAge: 2.8, bounces: 0,
      gravityScale: 0, properties: [], missileAxis: 'x', missileDirection: 1,
    };
    const state = makeState(projectile);

    updateProjectiles(state, 1 / 60);

    expect(state.projectiles).toContain(projectile);
    expect(projectile.x).toBeGreaterThan(110);
  });

  it('lets a homing missile pass through non-brick ground', () => {
    const projectile = {
      id: 'homing-missile-solid-ground', kind: 'homing_missile',
      x: 110, y: 110, vx: 0, vy: 0, width: 18, height: 18,
      damage: 1, facing: 1, age: 0, maxAge: 12, bounces: 0,
      gravityScale: 0, properties: [], missileSpeed: 0,
      inactiveTimer: 0,
    };
    const state = makeState(projectile);

    updateProjectiles(state, 1 / 60);

    expect(state.projectiles).toContain(projectile);
    expect(projectile.inactiveTimer).toBeCloseTo(1 / 60);
  });
});
