import type { EnemyEntity, HeroEntity, ProjectileEntity } from '../types';
import { assets, type SpriteFrame } from './assets';

export interface WorldHitRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface EnemyHitboxFrame {
  clip: string;
  label: string | number;
}

/** Apply the same local transform used by drawClipFrame to an extracted SWF rectangle. */
export function transformSpriteHitRect(
  rect: readonly [number, number, number, number],
  originX: number,
  originY: number,
  facing: 1 | -1 = 1,
  scaleY: 1 | -1 = 1,
): WorldHitRect {
  const [x, y, width, height] = rect;
  const x1 = x * facing;
  const x2 = (x + width) * facing;
  const y1 = y * scaleY;
  const y2 = (y + height) * scaleY;
  return {
    left: originX + Math.min(x1, x2),
    top: originY + Math.min(y1, y2),
    right: originX + Math.max(x1, x2),
    bottom: originY + Math.max(y1, y2),
  };
}

/** Flash rectangle intersection treats touching edges as a hit. */
export function worldHitRectsOverlap(a: WorldHitRect, b: WorldHitRect): boolean {
  return a.left <= b.right && a.right >= b.left &&
    a.top <= b.bottom && a.bottom >= b.top;
}

/** Match the clip/frame selected by drawEnemy for enemies carrying SWF hit rectangles. */
export function getEnemyHitboxFrame(enemy: EnemyEntity): EnemyHitboxFrame | null {
  const f2 = Math.floor(enemy.animTimer * 6) % 2;

  if (enemy.kind === 'bowser') {
    return {
      clip: 'Bowser',
      label: enemy.bowserBridgePhase
        ? enemy.bowserBridgeFrame ?? 'fallEnd'
        : enemy.shootTimer < 0.25
          ? 'breatheFire'
          : enemy.vy !== 0
            ? 'jump'
            : f2 === 0 ? 'walkStart' : 'walkEnd',
    };
  }
  if (enemy.kind === 'bowser_fake') {
    return { clip: 'BowserFake', label: enemy.shootTimer < 0.25 ? 'breatheFire' : f2 === 0 ? 'walkStart' : 'walkEnd' };
  }
  if (enemy.kind === 'koopa_green' || enemy.kind === 'parakoopa_green' || enemy.kind === 'parakoopa_green_horiz') {
    return {
      clip: 'KoopaGreen',
      label: enemy.state === 'sliding_shell'
        ? f2 === 0 ? 'shellSpinStart' : 'shellSpinEnd'
        : enemy.state === 'shell'
          ? 'shell'
          : enemy.winged
            ? f2 === 0 ? 'wingStart' : 'wingEnd'
            : f2 === 0 ? 'walkStart' : 'walkEnd',
    };
  }
  if (enemy.kind === 'koopa_red' || enemy.kind === 'parakoopa_red') {
    return {
      clip: 'KoopaRed',
      label: enemy.state === 'sliding_shell'
        ? f2 === 0 ? 'shellSpinStart' : 'shellSpinEnd'
        : enemy.state === 'shell'
          ? 'shell'
          : enemy.winged
            ? f2 === 0 ? 'wingStart' : 'wingEnd'
            : f2 === 0 ? 'walkStart' : 'walkEnd',
    };
  }
  if (enemy.kind === 'hammer_bro') {
    return {
      clip: 'HammerBro',
      label: enemy.shootTimer < 0.28
        ? f2 === 0 ? 'throw-1' : 'throw-2'
        : f2 === 0 ? 'walk-1' : 'walk-2',
    };
  }
  return null;
}

function worldRectFromFrame(
  rect: SpriteFrame['hRect'],
  x: number,
  y: number,
  facing: 1 | -1,
  scaleY: 1 | -1,
): WorldHitRect | null {
  return rect ? transformSpriteHitRect(rect, x, y, facing, scaleY) : null;
}

export function getEnemyWorldHitRects(
  enemy: EnemyEntity,
  frame: SpriteFrame,
): { primary: WorldHitRect | null; secondary: WorldHitRect | null } {
  const flippedY = Boolean(enemy.upsideDown || enemy.state === 'dead');
  const originY = flippedY ? enemy.y - enemy.height : enemy.y;
  const scaleY = flippedY ? -1 : 1;
  return {
    primary: worldRectFromFrame(frame.hRect, enemy.x, originY, enemy.facing, scaleY),
    secondary: worldRectFromFrame(frame.hRect2, enemy.x, originY, enemy.facing, scaleY),
  };
}

/** Return source-extracted primary and secondary rectangles for supported enemy clips. */
export function getEnemySpriteHitRects(enemy: EnemyEntity): {
  primary: WorldHitRect | null;
  secondary: WorldHitRect | null;
} | null {
  const descriptor = getEnemyHitboxFrame(enemy);
  if (!descriptor) return null;
  const frame = assets.getFrame(descriptor.clip, descriptor.label);
  return frame ? getEnemyWorldHitRects(enemy, frame) : null;
}

/** Link's ARect is embedded in each Link SWF frame and changes for thrust poses. */
export function getLinkAttackWorldRectFromFrame(
  player: HeroEntity,
  frame: SpriteFrame,
): WorldHitRect | null {
  return frame.aRect
    ? transformSpriteHitRect(frame.aRect, player.x, player.y, player.facing)
    : null;
}

export function getLinkAttackWorldRect(
  player: HeroEntity,
  frameLabel: string,
): WorldHitRect | null {
  const frame = assets.getFrame('Link', frameLabel);
  return frame ? getLinkAttackWorldRectFromFrame(player, frame) : null;
}


/** Fire Dragon Ball uses the animated SWF frame's hRect and bottom-center render origin. */
export function getRyuFireDragonBallWorldHitRectFromFrame(
  projectile: ProjectileEntity,
  frame: SpriteFrame,
): WorldHitRect | null {
  return frame.hRect
    ? transformSpriteHitRect(frame.hRect, projectile.x, projectile.y + projectile.height / 2, projectile.facing)
    : null;
}

/** Resolve the same inclusive 30fps frame loop used by drawProjectile(). */
export function getRyuFireDragonBallWorldHitRect(projectile: ProjectileEntity): WorldHitRect | null {
  const labels = assets.getClip('RyuProjectile')?.labels;
  const start = labels?.fireDragonBallStart;
  const end = labels?.fireDragonBallEnd;
  if (start === undefined || end === undefined || end < start) return null;
  const frameIndex = start - 1 + Math.floor(projectile.age * 30) % (end - start + 1);
  const frame = assets.getFrame('RyuProjectile', frameIndex);
  return frame ? getRyuFireDragonBallWorldHitRectFromFrame(projectile, frame) : null;
}

/** RyuProjectile's windmill-shuriken hRect from its source SWF frame. */
export function getRyuWindmillWorldHitRectFromFrame(
  projectile: ProjectileEntity,
  frame: SpriteFrame,
): WorldHitRect | null {
  return frame.hRect
    ? transformSpriteHitRect(frame.hRect, projectile.x, projectile.y, projectile.facing)
    : null;
}

export function getRyuWindmillWorldHitRect(projectile: ProjectileEntity): WorldHitRect | null {
  const frame = assets.getFrame('RyuProjectile', 'windmillShurikenStart');
  return frame ? getRyuWindmillWorldHitRectFromFrame(projectile, frame) : null;
}

/** Match the source C_HIT_DCT/L_HIT_DCT entry rule plus Enemy.MIN_HIT_DELAY_TMR. */
export function shouldRyuWindmillDamageEnemy(
  overlappedPreviousFrame: boolean,
  enemyHasSecondaryHitbox: boolean,
  enemyHitDelayTimer: number,
): boolean {
  if (overlappedPreviousFrame) return false;
  return !enemyHasSecondaryHitbox || enemyHitDelayTimer <= 0;
}
