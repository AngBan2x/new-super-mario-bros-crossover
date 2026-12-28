import { describe, expect, it } from 'vitest';
import {
  getEnemyHitboxFrame,
  getEnemyWorldHitRects,
  getLinkAttackWorldRectFromFrame,
  getRyuFireDragonBallWorldHitRectFromFrame,
  getRyuWindmillWorldHitRectFromFrame,
  shouldRyuWindmillDamageEnemy,
  transformSpriteHitRect,
  worldHitRectsOverlap,
} from '../engine/spritehitboxes';
import type { EnemyEntity } from '../types';

function enemy(overrides: Partial<EnemyEntity> = {}): EnemyEntity {
  return {
    id: 'enemy-1',
    kind: 'koopa_green',
    x: 100,
    y: 200,
    vx: 0,
    vy: 0,
    width: 28,
    height: 28,
    facing: 1,
    hp: 1,
    maxHp: 1,
    state: 'active',
    stateTimer: 0,
    frozenTimer: 0,
    hitFlashTimer: 0,
    animTimer: 0,
    baseX: 100,
    baseY: 200,
    winged: false,
    gravityAffected: true,
    shellSpeed: 0,
    shootTimer: 1,
    jumpTimer: 0,
    armored: false,
    fireImmune: false,
    scoreValue: 100,
    ...overrides,
  };
}

describe('source-extracted sprite hitbox transforms', () => {
  it('mirrors the local rectangle around the display-object origin when facing left', () => {
    expect(transformSpriteHitRect([13.55, -19, 25, 12], 100, 200, -1)).toEqual({
      left: 61.45,
      top: 181,
      right: 86.45,
      bottom: 193,
    });
  });

  it('applies the same vertical flip pivot used by upside-down enemy rendering', () => {
    expect(transformSpriteHitRect([14, -61, 30, 27], 100, 152, 1, -1)).toEqual({
      left: 114,
      top: 186,
      right: 144,
      bottom: 213,
    });
  });

  it('projects the extracted Koopa primary and secondary frame rectangles into world space', () => {
    const rects = getEnemyWorldHitRects(enemy(), {
      frame: 3,
      label: 'walkStart',
      hRect: [-14, -28, 28, 28],
      hRect2: [-4, -48, 18, 20],
    });
    expect(rects.primary).toEqual({ left: 86, top: 172, right: 114, bottom: 200 });
    expect(rects.secondary).toEqual({ left: 96, top: 152, right: 114, bottom: 172 });
  });

  it('projects Link ground and thrust ARects from the selected source frame', () => {
    const player = {
      x: 100, y: 200, facing: 1,
    } as import('../types').HeroEntity;
    expect(getLinkAttackWorldRectFromFrame(player, {
      frame: 6, label: 'attackStart', aRect: [13.55, -19, 25, 12],
    })).toEqual({ left: 113.55, top: 181, right: 138.55, bottom: 193 });
    expect(getLinkAttackWorldRectFromFrame(player, {
      frame: 25, label: 'dwnThrustStart', aRect: [-7, -54, 8, 20],
    })).toEqual({ left: 93, top: 146, right: 101, bottom: 166 });
  });

  it('uses the current Fire Dragon Ball SWF hRect at the renderer registration point', () => {
    const projectile = {
      x: 200, y: 150, height: 24, facing: -1,
    } as import('../types').ProjectileEntity;
    expect(getRyuFireDragonBallWorldHitRectFromFrame(projectile, {
      frame: 9, label: 'fireDragonBallStart', hRect: [-12, -12, 24, 24],
    })).toEqual({ left: 188, top: 150, right: 212, bottom: 174 });
    expect(getRyuFireDragonBallWorldHitRectFromFrame(projectile, {
      frame: 9, label: 'fireDragonBallStart',
    })).toBeNull();
  });

  it('uses the extracted 21px windmill-shuriken hit rectangle', () => {
    const projectile = {
      x: 200, y: 150, facing: -1,
    } as import('../types').ProjectileEntity;
    expect(getRyuWindmillWorldHitRectFromFrame(projectile, {
      frame: 5, label: 'windmillShurikenStart', hRect: [-10.45, -10.5, 20.9, 21],
    })).toEqual({ left: 189.55, top: 139.5, right: 210.45, bottom: 160.5 });
  });

  it('matches the Ryu hit-dictionary entry and 250ms secondary-hitbox cooldown', () => {
    expect(shouldRyuWindmillDamageEnemy(false, true, 0)).toBe(true);
    expect(shouldRyuWindmillDamageEnemy(false, true, 0.12)).toBe(false);
    expect(shouldRyuWindmillDamageEnemy(false, false, 0.12)).toBe(true);
    expect(shouldRyuWindmillDamageEnemy(true, true, 0)).toBe(false);
  });

  it('counts touching edges as an intersection, matching Flash hit tests', () => {
    expect(worldHitRectsOverlap(
      { left: 0, top: 0, right: 10, bottom: 10 },
      { left: 10, top: 3, right: 20, bottom: 8 },
    )).toBe(true);
  });

  it('selects the current shell, wing and throw frame for secondary-hitbox clips', () => {
    expect(getEnemyHitboxFrame(enemy({ state: 'shell' }))).toEqual({ clip: 'KoopaGreen', label: 'shell' });
    expect(getEnemyHitboxFrame(enemy({ winged: true, animTimer: 0.2 }))).toEqual({ clip: 'KoopaGreen', label: 'wingEnd' });
    expect(getEnemyHitboxFrame(enemy({ kind: 'hammer_bro', shootTimer: 0.1 }))).toEqual({ clip: 'HammerBro', label: 'throw-1' });
  });

  it('selects Bowser bridge and damage frames before the ordinary walk cycle', () => {
    expect(getEnemyHitboxFrame(enemy({
      kind: 'bowser',
      bowserBridgePhase: 'falling',
      bowserBridgeFrame: 'fallStart',
    }))).toEqual({ clip: 'Bowser', label: 'fallStart' });
    expect(getEnemyHitboxFrame(enemy({ kind: 'bowser_fake', shootTimer: 0.1 }))).toEqual({ clip: 'BowserFake', label: 'breatheFire' });
  });

  it('does not invent sprite frames for enemy kinds without extracted secondary-hitbox clips', () => {
    expect(getEnemyHitboxFrame(enemy({ kind: 'goomba' }))).toBeNull();
  });
});
