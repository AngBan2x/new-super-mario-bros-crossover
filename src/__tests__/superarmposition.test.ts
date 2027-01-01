import { describe, expect, it } from 'vitest';
import {
  getSuperArmArmFrameLabel,
  getSuperArmCarriedBrickPosition,
  getSuperArmParentFrameLabel,
  getSuperArmProjectileCenter,
  shouldReleaseSuperArmRetainedArmFrame,
  setMegaManArmFrame,
  updateSuperArmGroundArmFrame,
  usesNonShootSuperArmCarryFrames,
} from '../engine/superArm';
import { HeroEntity } from '../types';

function player(overrides: Partial<HeroEntity> = {}): HeroEntity {
  return {
    type: 'megaman',
    skinNum: 0,
    x: 100,
    y: 100,
    facing: 1,
    slideEndX: undefined,
    climbingVine: false,
    onGround: true,
    shootAnimTimer: 0,
    vx: 0,
    walkFrame: 0,
    ...overrides,
  } as HeroEntity;
}

describe('Super Arm carried Brick geometry', () => {
  it.each([
    ['stand', player(), 'stand'],
    ['walk', player({ vx: 20, walkFrame: 0 }), 'walk-1'],
    ['jump', player({ onGround: false, vy: -100 }), 'jump'],
    ['jump shoot', player({ onGround: false, shootAnimTimer: 0.1 }), 'jumpShoot'],
    ['ground shoot', player({ shootAnimTimer: 0.1 }), 'shoot'],
  ])('selects the source %s parent frame', (_name, hero, expected) => {
    expect(getSuperArmParentFrameLabel(hero)).toBe(expected);
  });

  it.each([
    { facing: 1 as const, expectedX: 97 },
    { facing: -1 as const, expectedX: 71 },
  ])('mirrors the carried-item X transform for facing $facing', ({ facing, expectedX }) => {
    const position = getSuperArmCarriedBrickPosition(
      player({ facing }),
      { x: 9, y: -23 },
      34,
    );
    expect(position).toEqual({ x: expectedX, y: 21 });
    expect(getSuperArmProjectileCenter(position)).toEqual({
      x: expectedX + 16,
      y: 37,
    });
  });


  it.each([
    ...Array.from({ length: 27 }, (_, skinNum) => ['megaman', skinNum] as const),
    ...Array.from({ length: 27 }, (_, skinNum) => ['bass', skinNum] as const),
  ])('keeps source Super Arm geometry independent of %s skin %i', (type, skinNum) => {
    const hero = player({ type, skinNum });
    expect(getSuperArmParentFrameLabel(hero)).toBe('stand');
    const position = getSuperArmCarriedBrickPosition(hero, { x: 9, y: -23 }, 34);
    expect(position).toEqual({ x: 97, y: 21 });
    expect(getSuperArmProjectileCenter(position)).toEqual({ x: 113, y: 37 });
  });

  it.each([3, 4, 5, 8, 9, 14, 19])(
    'uses original non-shoot carry frames for Mega Man source skin %i',
    (skinNum) => {
      const hero = player({ skinNum, superArmCarry: { variant: 'red' } });
      expect(usesNonShootSuperArmCarryFrames(hero)).toBe(true);
      expect(getSuperArmParentFrameLabel(hero, true, false)).toBe('walk-1');
      expect(getSuperArmParentFrameLabel({ ...hero, onGround: false }, false, false)).toBe('jumpThrow');
    },
  );

  it('keeps shoot carry frames for ordinary Mega Man skins and every Bass skin', () => {
    const ordinaryMegaMan = player({ skinNum: 0, superArmCarry: { variant: 'red' } });
    const protoIndexedBass = player({ type: 'bass', skinNum: 3, superArmCarry: { variant: 'red' } });

    expect(usesNonShootSuperArmCarryFrames(ordinaryMegaMan)).toBe(false);
    expect(getSuperArmParentFrameLabel(ordinaryMegaMan, true, false)).toBe('walkShoot-1');
    expect(getSuperArmParentFrameLabel({ ...ordinaryMegaMan, onGround: false }, false, false)).toBe('jumpShoot');
    expect(usesNonShootSuperArmCarryFrames(protoIndexedBass)).toBe(false);
    expect(getSuperArmParentFrameLabel(protoIndexedBass, true, false)).toBe('walkShoot-1');
    expect(getSuperArmParentFrameLabel({ ...protoIndexedBass, onGround: false }, false, false)).toBe('jumpShoot');
  });


  it.each([
    { type: 'megaman' as const, skinNum: 3, arm: 'throw' as const, grounded: 'throw', airborne: 'jumpThrow' },
    { type: 'megaman' as const, skinNum: 3, arm: 'fist' as const, grounded: 'throw', airborne: 'jumpThrow' },
    { type: 'megaman' as const, skinNum: 3, arm: 'standThrow' as const, grounded: 'throw', airborne: 'jumpThrow' },
    { type: 'megaman' as const, skinNum: 0, arm: 'throw' as const, grounded: 'shoot', airborne: 'jumpShoot' },
    { type: 'bass' as const, skinNum: 3, arm: 'fist' as const, grounded: 'shoot', airborne: 'jumpShoot' },
  ])('selects source custom parent throw labels for $type skin $skinNum with retained $arm arm', ({ type, skinNum, arm, grounded, airborne }) => {
    const base = { type, skinNum, superArmRetainedArmFrame: arm, shootAnimTimer: 0.1 };
    expect(getSuperArmParentFrameLabel(player(base))).toBe(grounded);
    expect(getSuperArmParentFrameLabel(player({ ...base, onGround: false }))).toBe(airborne);
  });

  it('replaces an old Super Arm throw timer and airborne hold when a new source shot starts', () => {
    const hero = player({
      superArmThrowTimer: 0.14,
      superArmAirThrowPose: true,
      superArmRetainedArmFrame: 'throw',
    });
    setMegaManArmFrame(hero, 'fist');
    expect(hero.superArmRetainedArmFrame).toBe('fist');
    expect(hero.superArmThrowTimer).toBe(0);
    expect(hero.superArmAirThrowPose).toBeUndefined();
    expect(getSuperArmArmFrameLabel(hero)).toBe('fist');
  });

  it.each([
    ['shoot', 'shoot'],
    ['throw', 'throw'],
    ['fist', 'fist'],
    ['standThrow', 'standThrow'],
  ] as const)('keeps the explicit source arm pose %s while its shot timer is active', (pose, expected) => {
    const hero = player({ superArmRetainedArmFrame: pose, shootAnimTimer: 0.18 });
    expect(getSuperArmArmFrameLabel(hero)).toBe(expected);
  });

  it('retains the last grounded normal/walk arm frame through jump, vine and slide, then restores on landing', () => {
    const walking = player({ vx: 20, walkFrame: 2 });
    updateSuperArmGroundArmFrame(walking);
    expect(walking.superArmGroundArmFrame).toBe('walk-3');

    const airborne = { ...walking, onGround: false, vy: -120 };
    const climbing = { ...airborne, climbingVine: true };
    const sliding = { ...walking, slideEndX: 180 };

    expect(getSuperArmArmFrameLabel(airborne)).toBe('walk-3');
    expect(getSuperArmArmFrameLabel(climbing)).toBe('walk-3');
    expect(getSuperArmArmFrameLabel(sliding)).toBe('walk-3');

    const landed = { ...airborne, onGround: true, vx: 0 };
    updateSuperArmGroundArmFrame(landed);
    expect(landed.superArmGroundArmFrame).toBe('normal');
    expect(getSuperArmArmFrameLabel(landed)).toBe('normal');
  });

  it('captures the current grounded walk phase and replaces an expired custom attack pose', () => {
    const hero = player({
      vx: 20,
      walkFrame: 1,
      shootAnimTimer: 0,
      superArmRetainedArmFrame: 'throw',
    });
    updateSuperArmGroundArmFrame(hero);
    expect(hero.superArmRetainedArmFrame).toBeUndefined();
    expect(hero.superArmGroundArmFrame).toBe('walk-2');
    expect(getSuperArmArmFrameLabel(hero)).toBe('walk-2');
  });

  it('does not overwrite the retained grounded arm frame while shooting or carrying', () => {
    const shooting = player({
      vx: 20,
      walkFrame: 2,
      shootAnimTimer: 0.1,
      superArmGroundArmFrame: 'walk-1',
    });
    const carrying = player({
      vx: 20,
      walkFrame: 2,
      superArmCarry: { variant: 'red' },
      superArmGroundArmFrame: 'walk-1',
    });
    updateSuperArmGroundArmFrame(shooting);
    updateSuperArmGroundArmFrame(carrying);
    expect(shooting.superArmGroundArmFrame).toBe('walk-1');
    expect(carrying.superArmGroundArmFrame).toBe('walk-1');
  });

  it('retains a thrown arm frame through jump and vine labels until source stand/walk restoration', () => {
    const retained = { superArmRetainedArmFrame: 'throw' as const, shootAnimTimer: 0 };
    const airborne = player({ ...retained, onGround: false });
    const climbing = player({ ...retained, climbingVine: true });
    const standing = player(retained);
    const walking = player({ ...retained, vx: 20, walkFrame: 1 });

    expect(getSuperArmArmFrameLabel(airborne)).toBe('throw');
    expect(getSuperArmArmFrameLabel(climbing)).toBe('throw');
    expect(shouldReleaseSuperArmRetainedArmFrame(airborne)).toBe(false);
    expect(shouldReleaseSuperArmRetainedArmFrame(climbing)).toBe(false);
    expect(shouldReleaseSuperArmRetainedArmFrame(standing)).toBe(true);
    expect(shouldReleaseSuperArmRetainedArmFrame(walking)).toBe(true);
  });

  it('retains the source airborne throw pose after the 200ms timer until landing', () => {
    const protoAir = player({ skinNum: 3, onGround: false, superArmAirThrowPose: true });
    const standardAir = player({ onGround: false, superArmAirThrowPose: true });
    const landed = player({ onGround: true, superArmAirThrowPose: true });

    expect(getSuperArmParentFrameLabel(protoAir)).toBe('jumpThrow');
    expect(getSuperArmArmFrameLabel(protoAir)).toBe('throw');
    expect(getSuperArmParentFrameLabel(standardAir)).toBe('jump');
    expect(getSuperArmArmFrameLabel(standardAir)).toBe('throw');
    expect(getSuperArmParentFrameLabel(landed)).toBe('stand');
    expect(getSuperArmArmFrameLabel(landed)).toBe('normal');
  });

  it.each([
    { walkFrame: 0, parent: 'walk-1', arm: 'walk-1' },
    { walkFrame: 1, parent: 'walk-2', arm: 'walk-2' },
    { walkFrame: 2, parent: 'walk-3', arm: 'walk-3' },
    { walkFrame: 3, parent: 'walk-4', arm: 'walk-2' },
    { walkFrame: 4, parent: 'walk-1', arm: 'walk-1' },
  ])('maps parent $parent to the source arm pose $arm', ({ walkFrame, parent, arm }) => {
    const hero = player({ vx: 20, walkFrame });
    expect(getSuperArmParentFrameLabel(hero)).toBe(parent);
    expect(getSuperArmArmFrameLabel(hero)).toBe(arm);
  });

  it.each([
    { elapsed: 0, expected: 'climbStart' },
    { elapsed: 0.129, expected: 'climbStart' },
    { elapsed: 0.13, expected: 'climbEnd' },
    { elapsed: 0.259, expected: 'climbEnd' },
    { elapsed: 0.26, expected: 'climbStart' },
  ])('loops source vine frames at 130ms (elapsed $elapsed)', ({ elapsed, expected }) => {
    const hero = player({ climbingVine: true, vineAnimElapsed: elapsed });
    expect(getSuperArmParentFrameLabel(hero)).toBe(expected);
  });

  it('uses source Super Arm throw parent and arm frames across skin rules and landing', () => {
    const protoGround = player({ skinNum: 3, shootAnimTimer: 0.2, superArmThrowTimer: 0.2 });
    const protoAir = { ...protoGround, onGround: false };
    const ordinaryGround = player({ shootAnimTimer: 0.2, superArmThrowTimer: 0.2 });
    const ordinaryAir = { ...ordinaryGround, onGround: false };
    const bassGround = player({ type: 'bass', skinNum: 3, shootAnimTimer: 0.2, superArmThrowTimer: 0.2 });
    const bassAir = { ...bassGround, onGround: false };

    expect(getSuperArmParentFrameLabel(protoGround)).toBe('throw');
    expect(getSuperArmArmFrameLabel(protoGround)).toBe('standThrow');
    expect(getSuperArmParentFrameLabel(protoAir)).toBe('jumpThrow');
    expect(getSuperArmArmFrameLabel(protoAir)).toBe('throw');

    expect(getSuperArmParentFrameLabel(ordinaryGround)).toBe('shoot');
    expect(getSuperArmArmFrameLabel(ordinaryGround)).toBe('standThrow');
    expect(getSuperArmParentFrameLabel(ordinaryAir)).toBe('jumpShoot');
    expect(getSuperArmArmFrameLabel(ordinaryAir)).toBe('throw');

    expect(getSuperArmParentFrameLabel(bassGround)).toBe('shoot');
    expect(getSuperArmArmFrameLabel(bassGround)).toBe('standThrow');
    expect(getSuperArmParentFrameLabel(bassAir)).toBe('jumpShoot');
    expect(getSuperArmArmFrameLabel(bassAir)).toBe('throw');
  });

  it('uses pose-specific source arm offsets rather than a player-height approximation', () => {
    const stand = getSuperArmCarriedBrickPosition(player(), { x: 9, y: -23 }, 34);
    const walk = getSuperArmCarriedBrickPosition(player(), { x: 8, y: -27 }, 34);
    const jumpShoot = getSuperArmCarriedBrickPosition(
      player({ onGround: false, shootAnimTimer: 0.1 }),
      { x: 6, y: -39 },
      34,
    );

    expect(stand).toEqual({ x: 97, y: 21 });
    expect(walk).toEqual({ x: 96, y: 17 });
    expect(jumpShoot).toEqual({ x: 94, y: 5 });
  });
});
