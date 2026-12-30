import { describe, expect, it } from 'vitest';
import { updateProjectiles } from '../engine/combat';
import { EnemyEntity, GameState, HeroEntity, ProjectileEntity, TileData } from '../types';

function createState() {
  const tiles: TileData[][] = Array.from({ length: 15 }, () =>
    Array.from({ length: 20 }, () => ({ kind: 'empty', token: '0', mods: {} }) as TileData),
  );
  for (let col = 0; col < 20; col++) {
    tiles[14][col] = { kind: 'ground', token: 'groundBlock', mods: {} };
  }
  const player = {
    type: 'megaman', x: 80, y: 400, width: 24, height: 32, facing: 1,
  } as HeroEntity;
  const state = {
    player, projectiles: [] as ProjectileEntity[], enemies: [], pickups: [], effects: [],
    tiles, rows: 15, cols: 20, cameraX: 0, cameraY: 0,
    worldWidth: 640, worldHeight: 480, score: 0, lives: 5,
    activeCheats: undefined, settingsSnapshot: { attackStrength: 'normal' },
  } as unknown as GameState;
  return state;
}

function brickProjectile(x: number, y: number): ProjectileEntity {
  return {
    id: 'super-arm-brick', owner: 'player', kind: 'super_arm_brick',
    attackId: 'megaman_super_arm', x, y, vx: 0, vy: 0,
    width: 32, height: 32, damage: 8, facing: 1,
    age: 0, maxAge: Number.MAX_SAFE_INTEGER, bounces: 0, gravityScale: 0,
    properties: [], pierceStrength: 0,
  };
}

function enemyAt(x: number, y: number) {
  return {
    id: `enemy-${x}-${y}`, kind: 'goomba', state: 'walk',
    x, y, vx: 0, vy: 0, width: 32, height: 32, hp: 20,
    facing: 1, frozenTimer: 0, stoppedTimer: 0, hitFlashTimer: 0,
    armored: false, pierceResistance: 0, fireImmune: false,
    gravityAffected: true, scoreValue: 100, stateTimer: 0,
  } as unknown as EnemyEntity;
}

describe('Super Arm projectile impact', () => {
  it('breaks into four source-velocity debris pieces on terrain contact', () => {
    const state = createState();
    state.tiles[4][3] = { kind: 'ground', token: 'groundBlock', mods: {} };
    state.projectiles.push(brickProjectile(112, 120));
    updateProjectiles(state, 1 / 60);

    expect(state.projectiles).toHaveLength(4);
    expect(state.projectiles.map((piece) => [piece.vx, piece.vy]).sort((a, b) => a[0] - b[0] || a[1] - b[1])).toEqual([
      [-100, -600], [-100, -300], [100, -600], [100, -300],
    ]);
    expect(state.projectiles.every((piece) => piece.kind === 'super_arm_debris')).toBe(true);
    expect(state.projectiles.every((piece) => piece.width === 16 && piece.height === 16)).toBe(true);
    expect(state.projectiles.every((piece) => piece.gravityScale === 4 / 3)).toBe(true);
  });

  it('applies the source 2.5 HP damage from a debris piece', () => {
    const state = createState();
    const enemy = enemyAt(200, 200);
    state.enemies.push(enemy);
    state.projectiles.push({
      id: 'super-arm-debris-test', owner: 'player', kind: 'super_arm_debris',
      attackId: 'megaman_super_arm_debris', x: 200, y: 200, vx: 0, vy: 0,
      width: 16, height: 16, damage: 2.5, facing: 1,
      age: 0, maxAge: Number.MAX_SAFE_INTEGER, bounces: 0, gravityScale: 0,
      properties: [], pierceStrength: 10,
    });
    updateProjectiles(state, 1 / 60);
    expect(enemy.hp).toBe(17.5);
    expect(state.projectiles).toHaveLength(0);
  });

  it('breaks into debris and consumes the carrier on a susceptible enemy', () => {
    const state = createState();
    const enemy = enemyAt(112, 112);
    state.enemies.push(enemy);
    const brick = brickProjectile(112, 112);
    state.projectiles.push(brick);
    updateProjectiles(state, 1 / 60);

    expect(enemy.hp).toBe(12);
    expect(brick.visible).toBe(false);
    expect(brick.superArmImpactHandled).toBe(true);
    expect(state.projectiles).not.toContain(brick);
    expect(state.projectiles.filter((projectile) => projectile.kind === 'super_arm_debris')).toHaveLength(4);
  });

  it('breaks once but keeps flying after a resistant enemy, then consumes on a susceptible enemy', () => {
    const state = createState();
    const resistantEnemy = enemyAt(112, 112);
    resistantEnemy.pierceResistance = 5;
    state.enemies.push(resistantEnemy);
    const brick = brickProjectile(112, 112);
    state.projectiles.push(brick);
    updateProjectiles(state, 1 / 60);

    expect(resistantEnemy.hp).toBe(20);
    expect(brick.visible).toBe(false);
    expect(brick.superArmImpactHandled).toBe(true);
    expect(state.projectiles.filter((projectile) => projectile.kind === 'super_arm_debris')).toHaveLength(4);
    expect(state.projectiles).toContain(brick);

    state.projectiles = state.projectiles.filter((projectile) => projectile === brick);
    resistantEnemy.x = 500;
    const susceptibleEnemy = enemyAt(brick.x + brick.vx / 60, brick.y + brick.vy / 60 + 16);
    state.enemies.push(susceptibleEnemy);
    updateProjectiles(state, 1 / 60);

    expect(susceptibleEnemy.hp).toBe(12);
    expect(state.projectiles).not.toContain(brick);
    expect(state.projectiles.filter((projectile) => projectile.kind === 'super_arm_debris')).toHaveLength(0);
  });

  it('keeps the carrier alive beyond four seconds while it remains on-screen', () => {
    const state = createState();
    const brick = brickProjectile(200, 200);
    brick.vx = 0;
    brick.vy = 0;
    brick.gravityScale = 0;
    brick.age = 4.25;
    state.projectiles.push(brick);

    updateProjectiles(state, 1 / 60);

    expect(brick.maxAge).toBe(Number.MAX_SAFE_INTEGER);
    expect(state.projectiles).toContain(brick);

    brick.x = state.cameraX - brick.width - 1;
    updateProjectiles(state, 1 / 60);
    expect(state.projectiles).not.toContain(brick);
  });

  it('continues through ordinary solid terrain without a generic impact pop', () => {
    const state = createState();
    state.tiles[4][3] = { kind: 'ground', token: 'groundBlock', mods: {} };
    const debris: ProjectileEntity = {
      id: 'super-arm-debris-ground', owner: 'player', kind: 'super_arm_debris',
      attackId: 'megaman_super_arm_debris', x: 112, y: 136, vx: 0, vy: 0,
      width: 16, height: 16, damage: 2.5, facing: 1,
      age: 0, maxAge: Number.MAX_SAFE_INTEGER, bounces: 0, gravityScale: 0,
      properties: [], pierceStrength: 0,
    };
    state.projectiles.push(debris);

    updateProjectiles(state, 1 / 60);

    expect(state.projectiles).toContain(debris);
    expect(state.effects).toHaveLength(0);
  });

  it('consumes a debris piece on Brick contact', () => {
    const state = createState();
    state.tiles[4][3] = { kind: 'brick', token: 'brick', mods: {} };
    const debris: ProjectileEntity = {
      id: 'super-arm-debris-brick', owner: 'player', kind: 'super_arm_debris',
      attackId: 'megaman_super_arm_debris', x: 112, y: 136, vx: 0, vy: 0,
      width: 16, height: 16, damage: 2.5, facing: 1,
      age: 0, maxAge: Number.MAX_SAFE_INTEGER, bounces: 0, gravityScale: 0,
      properties: [], pierceStrength: 0,
    };
    state.projectiles.push(debris);

    updateProjectiles(state, 1 / 60);

    expect(state.projectiles).not.toContain(debris);
  });

  it('caps damaging debris fall speed at the source 700px/s terminal velocity', () => {
    const state = createState();
    const debris: ProjectileEntity = {
      id: 'super-arm-debris-terminal-speed', owner: 'player', kind: 'super_arm_debris',
      attackId: 'megaman_super_arm_debris', x: 200, y: 200, vx: 0, vy: 695,
      width: 16, height: 16, damage: 2.5, facing: 1,
      age: 0, maxAge: Number.MAX_SAFE_INTEGER, bounces: 0, gravityScale: 4 / 3,
      properties: [], pierceStrength: 0,
    };
    state.projectiles.push(debris);

    updateProjectiles(state, 1 / 60);

    expect(debris.vy).toBe(700);
    expect(debris.y).toBeCloseTo(200 + 700 / 60);
    expect(state.projectiles).toContain(debris);
  });

  it('uses the source zero-strength pierce property for damaging debris', () => {
    const state = createState();
    const armoredEnemy = enemyAt(200, 200);
    armoredEnemy.pierceResistance = 5;
    state.enemies.push(armoredEnemy);
    state.projectiles.push({
      id: 'super-arm-debris-armored', owner: 'player', kind: 'super_arm_debris',
      attackId: 'megaman_super_arm_debris', x: 200, y: 200, vx: 0, vy: 0,
      width: 16, height: 16, damage: 2.5, facing: 1,
      age: 0, maxAge: Number.MAX_SAFE_INTEGER, bounces: 0, gravityScale: 0,
      properties: [], pierceStrength: 0,
    });

    updateProjectiles(state, 1 / 60);

    expect(armoredEnemy.hp).toBe(20);
    expect(state.projectiles).toHaveLength(0);
  });

  it.each(['super_arm_brick', 'super_arm_debris'] as const)(
    'removes %s after it leaves the viewport, independent of maxAge',
    (kind) => {
      const state = createState();
      state.projectiles.push({
        ...brickProjectile(700, 120),
        id: `offscreen-${kind}`,
        kind,
        width: kind === 'super_arm_brick' ? 32 : 16,
        height: kind === 'super_arm_brick' ? 32 : 16,
        age: 0,
        maxAge: Number.MAX_SAFE_INTEGER,
      });

      updateProjectiles(state, 1 / 60);

      expect(state.projectiles).toHaveLength(0);
    },
  );
});
