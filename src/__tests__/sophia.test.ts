import { describe, expect, it } from 'vitest';
import { createHeroEntity } from '../engine/levels';
import { updateSophiaWaterMovement } from '../engine/physics';
import { EMPTY_INPUT } from '../engine/input';
import { planSophiaPlatformEdgeAction, getSophiaWallPlatformTransition, canSophiaTransitionToCeilingWithinViewport, getSophiaHorizontalSurfaceProbePlan, getSophiaVerticalWallProbePlan, evaluateSophiaVerticalWallClimb, evaluateSophiaHorizontalSurfaceClimb, evaluateSophiaGroundContact, getSophiaRenderTransform, getSophiaBackWheelFrame, getSophiaRenderPose, getSophiaHoverBarFrame, getSophiaWheelFrameDelay, shouldAdvanceSophiaBaseBounce, shouldAnimateSophiaWheels, getSophiaDamagePaletteColumn, getSophiaBulletRotation, getSophiaCannonAim, getSophiaTripleMissileRotation, startSophiaWallTransition, attachSophiaToSurfaceImmediately, detachSophiaFromCeiling, canSophiaTransitionToSurface, SOPHIA_WALL_CLIMB_UPGRADE, SOPHIA_CEILING_CLIMB_UPGRADE, planSophiaWallTransition, beginSophiaWallTransitionOffset, getSophiaGeometry, getSophiaOrientedHitbox, getSophiaWorldHitbox, detachSophiaFromSurface, SOPHIA_MAIN_HITBOX_LOCAL, SOPHIA_VINE_HITBOX_LOCAL, mapSophiaDirectionalInput, recordSophiaSurfaceReposition, setSophiaGeometry, updateSophiaCameraOffset, updateSophiaTangentialVelocity, updateSophiaWallTransitionOffset, finishSophiaWallTransitionOffset, getSophiaWallJumpMotion } from '../engine/sophia';



describe('Sophia base bounce eligibility', () => {
  it('toggles only at the exact horizontal and raised chassis poses', () => {
    expect(shouldAdvanceSophiaBaseBounce(0)).toBe(true);
    expect(shouldAdvanceSophiaBaseBounce(1)).toBe(true);
    expect(shouldAdvanceSophiaBaseBounce(1 / 3)).toBe(false);
    expect(shouldAdvanceSophiaBaseBounce(2 / 3)).toBe(false);
  });
});

describe('Sophia wheel animation eligibility', () => {
  it('uses held tangential input in the air even at zero velocity', () => {
    expect(shouldAnimateSophiaWheels(false, 0, true, false)).toBe(true);
    expect(shouldAnimateSophiaWheels(false, 0, false, false)).toBe(false);
    expect(shouldAnimateSophiaWheels(false, 0, true, true)).toBe(false);
  });

  it('uses residual tangential speed on a surface, not held input', () => {
    expect(shouldAnimateSophiaWheels(true, 1, false, false)).toBe(false);
    expect(shouldAnimateSophiaWheels(true, 4.99, true, false)).toBe(false);
    expect(shouldAnimateSophiaWheels(true, 5, false, false)).toBe(true);
    expect(shouldAnimateSophiaWheels(true, 0, true, false)).toBe(false);
  });
});

describe('Sophia damage palette animation', () => {
  it('cycles the ten original PowerUp palette columns at 30Hz', () => {
    expect(getSophiaDamagePaletteColumn(0)).toBe(0);
    expect(getSophiaDamagePaletteColumn(1 / 30)).toBe(2);
    expect(getSophiaDamagePaletteColumn(9 / 30)).toBe(10);
    expect(getSophiaDamagePaletteColumn(10 / 30)).toBe(1);
    expect(getSophiaDamagePaletteColumn(11 / 30)).toBe(2);
    expect(getSophiaDamagePaletteColumn(-1)).toBe(0);
  });
});

describe('Sophia hover meter frame mapping', () => {
  it('maps the one-based Flash fuel frame to the zero-based extracted frame index', () => {
    expect(getSophiaHoverBarFrame(0)).toBe(0);
    expect(getSophiaHoverBarFrame(1)).toBe(1);
    expect(getSophiaHoverBarFrame(4)).toBe(4);
    expect(getSophiaHoverBarFrame(8)).toBe(8);
    expect(getSophiaHoverBarFrame(8.9)).toBe(8);
    expect(getSophiaHoverBarFrame(0.9)).toBe(0);
  });
});

describe('Sophia jump startup pose', () => {
  it('raises the chassis by four pixels during the original 60ms pre-jump bounce', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.onGround = true;
    player.sophiaJumpStartTimer = 0.06;
    expect(getSophiaRenderPose(player, 0).baseOffsetY).toBe(4);
  });
});

describe('Sophia hover exit transition', () => {
  it('plays the original 60ms hoverTrans wheel frame after deactivation', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.sophiaHoverExitTimer = 0.03;
    expect(getSophiaRenderPose(player, 0).frontWheelFrame).toBe('hoverTrans');
    expect(getSophiaRenderPose(player, 0).backWheelFrame).toBe('hoverTrans');

    player.sophiaHoverExitTimer = 0;
    expect(getSophiaRenderPose(player, 0).frontWheelFrame).toBe('start');
  });
});

describe('Sophia engaged hover pose', () => {
  it('uses hoverTrans once, then static hover wheels after releasing jump', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.onGround = false;
    player.vy = 180;
    player.sophiaHoverEngaged = true;
    player.sophiaHovering = true;
    player.sophiaHoverTransitionTimer = 0.04;
    expect(getSophiaRenderPose(player, 0).frontWheelFrame).toBe('hoverTrans');

    player.sophiaHoverTransitionTimer = 0;
    expect(getSophiaRenderPose(player, 0).frontWheelFrame).toBe('hoverBigFlame');

    player.sophiaHovering = false;
    const releasedPose = getSophiaRenderPose(player, 0);
    expect(releasedPose.frontWheelFrame).toBe('hover');
    expect(releasedPose.backWheelFrame).toBe('hover');
    expect(releasedPose.baseOffsetY).toBe(2);
    expect(releasedPose.frontWheelOffsetX).toBe(0);
    expect(releasedPose.backWheelOffsetX).toBe(0);
  });

  it('keeps wheels at their default x positions while engaged hover aims up', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.sophiaHoverEngaged = true;
    player.sophiaHovering = true;
    player.onGround = false;
    player.vy = 180;
    player.sophiaAimUpProgress = 1;
    const pose = getSophiaRenderPose(player, 0);
    expect(pose.baseOffsetY).toBe(-12);
    expect(pose.frontWheelOffsetX).toBe(0);
    expect(pose.backWheelOffsetX).toBe(0);
  });
});

describe('Sophia hover render pose', () => {
  it('keeps the chassis aligned through the original 50ms up-aim steps while hovering', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.onGround = false;
    player.vy = 180;
    player.sophiaHovering = true;
    player.sophiaAimUpProgress = 1 / 3;
    expect(getSophiaRenderPose(player, 0).baseOffsetY).toBe(-4);
    player.sophiaAimUpProgress = 2 / 3;
    expect(getSophiaRenderPose(player, 0).baseOffsetY).toBe(-8);
    player.sophiaAimUpProgress = 1;
    expect(getSophiaRenderPose(player, 0).baseOffsetY).toBe(-12);
  });
});

describe('Sophia wheel timer', () => {
  it('uses the original 100/70/45ms speed thresholds and 60/30ms water thresholds', () => {
    expect(getSophiaWheelFrameDelay(39.9)).toBe(0.1);
    expect(getSophiaWheelFrameDelay(40)).toBe(0.07);
    expect(getSophiaWheelFrameDelay(120)).toBe(0.045);
    expect(getSophiaWheelFrameDelay(130, true)).toBe(0.06);
    expect(getSophiaWheelFrameDelay(131, true)).toBe(0.03);
  });
});

describe('Sophia cannon shot rotation', () => {
  it('uses the mirrored 90-degree up-shot rotation for a left-facing chassis', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    setSophiaGeometry(player, 'floor', 'floor', -1, false);
    expect(getSophiaBulletRotation(player, {
      x: 0, y: -1, originX: 0, originY: 0, facing: -1, vertical: true,
    })).toBe(90);
  });

  it('keeps the original 90-degree local shot rotation on either vertical wall', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    setSophiaGeometry(player, 'left-wall', 'left-wall', 1, false);
    expect(getSophiaBulletRotation(player, {
      x: 0, y: 1, originX: 0, originY: 0, facing: 1, vertical: true,
    })).toBe(90);
    setSophiaGeometry(player, 'right-wall', 'right-wall', 1, false);
    expect(getSophiaBulletRotation(player, {
      x: 0, y: 1, originX: 0, originY: 0, facing: 1, vertical: true,
    })).toBe(90);
  });
});

describe('Sophia Triple Missile launch rotation', () => {
  it('keeps horizontal floor shots unrotated', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    setSophiaGeometry(player, 'floor', 'floor', 1, false);
    expect(getSophiaTripleMissileRotation(player, {
      x: 1, y: 0, originX: 0, originY: 0, facing: 1, vertical: false,
    })).toBeUndefined();
  });

  it('preserves the original upward launch orientation instead of following spread velocity', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    setSophiaGeometry(player, 'floor', 'floor', 1, false);
    expect(getSophiaTripleMissileRotation(player, {
      x: 0, y: -1, originX: 0, originY: 0, facing: 1, vertical: true,
    })).toBe(270);
    expect(getSophiaTripleMissileRotation(player, {
      x: 0, y: -1, originX: 0, originY: 0, facing: -1, vertical: true,
    })).toBe(90);
  });

  it('uses SophiaBullet surface rotation for shots while attached to walls', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    setSophiaGeometry(player, 'left-wall', 'left-wall', 1, false);
    expect(getSophiaTripleMissileRotation(player, {
      x: 0, y: 1, originX: 0, originY: 0, facing: 1, vertical: true,
    })).toBe(90);
  });
});

describe('Sophia base and wheel render pose', () => {
  it('lowers both wheels during the jump segment and raises them while falling', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.onGround = false;
    player.jumpRise = true;
    player.vy = -400;
    expect(getSophiaRenderPose(player, 0)).toMatchObject({
      frontWheelFrame: 'start',
      backWheelFrame: 'start',
      syncBackWheelFrame: true,
      wheelOffsetY: 8,
      baseOffsetY: 0,
    });

    player.jumpRise = false;
    player.vy = -100;
    expect(getSophiaRenderPose(player, 0)).toMatchObject({ wheelOffsetY: 8, baseOffsetY: 0 });
    player.vy = 20;
    expect(getSophiaRenderPose(player, 0)).toMatchObject({ wheelOffsetY: 0, baseOffsetY: 2 });
  });

  it('uses the original up-facing base offset on the ground', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.onGround = true;
    player.aimY = -1;
    player.sophiaAimUpProgress = 1;
    expect(getSophiaRenderPose(player, 0).baseOffsetY).toBe(-12);
  });

  it('renders the hover flame frame supplied by the simulation timer', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.onGround = false;
    player.sophiaHovering = true;
    player.sophiaHoverFlameFrame = 'big';
    expect(getSophiaRenderPose(player, 99).frontWheelFrame).toBe('hoverBigFlame');
    player.sophiaHoverFlameFrame = 'small';
    expect(getSophiaRenderPose(player, 0).backWheelFrame).toBe('hoverSmallFlame');
  });

  it('resets Sophia to the water pose during classic underwater jumps', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.inWater = true;
    player.onGround = false;
    player.jumpRise = true;
    player.aimY = -1;
    expect(getSophiaRenderPose(player, 0, true)).toMatchObject({
      baseFrame: 'horz', frontWheelFrame: 'start', backWheelFrame: 'water-1', wheelOffsetY: 0,
    });
  });

  it('keeps the landing bounce pose when Sophia is grounded underwater', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.inWater = true;
    player.onGround = true;
    player.sophiaLandingBounceTimer = 0.06;

    expect(getSophiaRenderPose(player, 0)).toMatchObject({
      baseFrame: 'horz', baseOffsetY: 4, frontWheelFrame: 'start',
    });
  });

  it('keeps the climb chassis offset and land wheels while attached underwater', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.inWater = true;
    player.onGround = true;
    setSophiaGeometry(player, 'left-wall', 'left-wall');

    expect(getSophiaRenderPose(player, 0)).toMatchObject({
      baseFrame: 'horz', baseOffsetY: 2,
    });
    expect(getSophiaRenderPose(player, 0).backWheelFrame).not.toMatch(/^water-/);

    // Once the aim timer advances, the attached climb pose must still respond
    // to Up; the airborne water reset must not pin SophiaBase to horizontal.
    player.aimY = -1;
    player.sophiaAimUpProgress = 1;
    expect(getSophiaRenderPose(player, 0)).toMatchObject({
      baseFrame: 'up', baseOffsetY: -12, frontWheelOffsetX: -6, backWheelOffsetX: 6,
    });
  });

  it('renders the active water wheel frame supplied by the simulation state', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.inWater = true;
    player.onGround = false;
    player.walkFrame = 0;
    expect(getSophiaRenderPose(player, 0).backWheelFrame).toBe('water-1');
    player.walkFrame = 1;
    expect(getSophiaRenderPose(player, 10).backWheelFrame).toBe('water-2');
  });

  it('keeps the back wheel one timeline frame behind the front wheel while rolling', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.onGround = true;
    player.vx = 20;
    player.walkFrame = 2;
    expect(getSophiaRenderPose(player, 0)).toMatchObject({
      frontWheelFrame: 'roll-3',
      backWheelFrame: 'roll-3',
      syncBackWheelFrame: true,
    });
  });
});

describe('Sophia surface camera offset events', () => {
  it('accumulates attach offsets but replaces them on detach', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.screenScrollPosOffset = 5;

    expect(recordSophiaSurfaceReposition(player, 100, 90)).toBe(10);
    expect(player.screenScrollPosOffset).toBe(15);
    expect(player.screenScrollDist).toBe(10);

    expect(recordSophiaSurfaceReposition(player, 100, 92, false)).toBe(8);
    expect(player.screenScrollPosOffset).toBe(8);
    expect(player.screenScrollDist).toBe(8);
  });

  it('uses the original 25ms accumulator instead of one event per 60Hz frame', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    const transition = beginSophiaWallTransitionOffset(player, 100, 80, 200, false);

    updateSophiaWallTransitionOffset(player, 1 / 60);
    expect(player.screenScrollPosOffset).toBe(20);

    updateSophiaWallTransitionOffset(player, 1 / 60);
    expect(player.screenScrollPosOffset).toBeCloseTo(20 + transition.scrollIncrement, 8);
  });

  it('uses 8 normal or 9 inverted frames and compensates existing offset', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    const normal = beginSophiaWallTransitionOffset(player, 100, 80, 200, false);

    expect(normal.frameCount).toBe(8);
    expect(normal.scrollIncrement).toBeCloseTo(100 / 7, 8);
    expect(player.sophiaWallTransitionActive).toBe(true);

    for (let tick = 0; tick < 7; tick++) updateSophiaWallTransitionOffset(player, 0.025);
    expect(player.screenScrollPosOffset).toBeCloseTo(120, 8);
    expect(player.sophiaWallTransitionActive).toBe(true);
    updateSophiaWallTransitionOffset(player, 0.025);
    expect(player.screenScrollPosOffset).toBeUndefined();
    expect(player.sophiaWallTransitionActive).toBe(false);

    player.screenScrollPosOffset = 10;
    const inverted = beginSophiaWallTransitionOffset(player, 100, 80, 200, true);
    expect(inverted.frameCount).toBe(9);
    expect(inverted.scrollIncrement).toBeCloseTo(90 / 8, 8);
    for (let tick = 0; tick < 8; tick++) updateSophiaWallTransitionOffset(player, 0.025);
    expect(player.screenScrollPosOffset).toBeCloseTo(120, 8);
    expect(player.sophiaWallTransitionActive).toBe(true);
    updateSophiaWallTransitionOffset(player, 0.025);
    expect(player.screenScrollPosOffset).toBeUndefined();
    expect(player.sophiaWallTransitionActive).toBe(false);
  });;
});

describe('Sophia camera offset easing', () => {
  it('matches the original easing constants and updates scrollDist', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.screenScrollPosOffset = 10;
    player.screenScrollDist = 10;

    updateSophiaCameraOffset(player, 1 / 60);

    expect(player.screenScrollPosOffset).toBeCloseTo(8.49, 2);
    expect(player.screenScrollDist).toBe(player.screenScrollPosOffset);
  });

  it('holds the offset unchanged during wall transitions', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.screenScrollPosOffset = 10;
    player.screenScrollDist = 10;
    player.sophiaWallTransitionActive = true;

    updateSophiaCameraOffset(player, 1 / 60);

    expect(player.screenScrollPosOffset).toBe(10);
    expect(player.screenScrollDist).toBe(10);
  });

  it('clears offsets once their absolute value falls below 0.5', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.screenScrollPosOffset = 0.4;
    player.screenScrollDist = 0.4;

    updateSophiaCameraOffset(player, 1 / 60);

    expect(player.screenScrollPosOffset).toBeUndefined();
    expect(player.screenScrollDist).toBeCloseTo(0.34, 2);
  });

  it('does not affect other characters', () => {
    const player = createHeroEntity('mario', 0, 100, 100);
    player.screenScrollPosOffset = 10;
    player.screenScrollDist = 10;

    updateSophiaCameraOffset(player, 1 / 60);

    expect(player.screenScrollPosOffset).toBe(10);
    expect(player.screenScrollDist).toBe(10);
  });
});

describe('Sophia geometry and directional mapping', () => {
  const input = { up: true, down: false, left: false, right: false };

  it.each([
    ['floor', { up: true, down: false, left: false, right: false }, 'x', 0],
    ['left-wall', { up: false, down: false, left: true, right: false }, 'y', -1],
    ['ceiling', { up: false, down: true, left: false, right: false }, 'x', 0],
    ['right-wall', { up: false, down: false, left: true, right: false }, 'y', -1],
  ] as const)('maps controls on %s', (orientation, expected, axis, direction) => {
    const mapped = mapSophiaDirectionalInput(input, orientation);
    expect(mapped).toMatchObject({ ...expected, movementAxis: axis, movementDirection: direction });
  });

  it('matches Sophia acceleration, friction and surface speed caps', () => {
    expect(updateSophiaTangentialVelocity(0, { left: false, right: true }, false, 0.1, 185)).toBe(80);
    expect(updateSophiaTangentialVelocity(100, { left: false, right: false }, true, 0.1, 185))
      .toBeCloseTo(100 * Math.pow(0.001, 0.1), 8);
    expect(updateSophiaTangentialVelocity(4, { left: false, right: false }, true, 0.1, 185)).toBe(0);
    expect(updateSophiaTangentialVelocity(4, { left: false, right: true }, true, 0.001, 185)).toBe(0);
    expect(updateSophiaTangentialVelocity(4, { left: false, right: false }, false, 0.001, 185, 5)).toBe(0);
    expect(updateSophiaTangentialVelocity(4, { left: false, right: false }, false, 0.001, 185)).toBe(4);
    expect(updateSophiaTangentialVelocity(180, { left: false, right: true }, false, 0.1, 185)).toBe(185);
  });

  it('maps horizontal aim controls on side walls exactly like Sophia.pressLftBtn/pressRhtBtn', () => {
    expect(mapSophiaDirectionalInput({ up: false, down: false, left: true, right: false }, 'left-wall'))
      .toMatchObject({ up: false, down: true });
    expect(mapSophiaDirectionalInput({ up: false, down: false, left: false, right: true }, 'left-wall'))
      .toMatchObject({ up: true, down: false });
    expect(mapSophiaDirectionalInput({ up: false, down: false, left: true, right: false }, 'right-wall'))
      .toMatchObject({ up: true, down: false });
    expect(mapSophiaDirectionalInput({ up: false, down: false, left: false, right: true }, 'right-wall'))
      .toMatchObject({ up: false, down: true });
  });

  it('uses the surface tangent axis for directional movement', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    setSophiaGeometry(player, 'left-wall', 'left-wall');
    const mapped = mapSophiaDirectionalInput({ up: true, down: false, left: false, right: false }, 'left-wall');
    expect(mapped.movementAxis).toBe('y');
    expect(mapped.movementDirection).toBe(-1);
    expect(getSophiaGeometry(player).vertical).toBe(true);
  });

  it('restores floor support after landing when the airborne detach marker is none', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    setSophiaGeometry(player, 'floor', 'none');
    player.onGround = false;
    expect(getSophiaGeometry(player).support).toBe('none');

    player.onGround = true;
    expect(getSophiaGeometry(player).support).toBe('floor');
  });

  it('continues applying wall-tangent input during the original wall-jump segment', () => {
    const mapped = mapSophiaDirectionalInput({ up: true, down: false, left: false, right: false }, 'left-wall');
    expect(updateSophiaTangentialVelocity(0, mapped, false, 0.1, 185)).toBe(-80);
  });

  it('defaults legacy entities to floor orientation while preserving airborne support state', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    expect(getSophiaGeometry(player)).toMatchObject({
      orientation: 'floor', support: 'none', vertical: false, reverseScaleX: false,
    });

    setSophiaGeometry(player, 'right-wall', 'right-wall', -1, true);
    expect(getSophiaGeometry(player)).toMatchObject({
      orientation: 'right-wall', support: 'right-wall', vertical: true,
      scaleX: -1, reverseScaleX: true,
    });
  });
});




describe('Sophia ceiling detachment', () => {
  it('converts the ceiling HRect back to floor coordinates when groundBelow hits', () => {
    const player = createHeroEntity('sophia', 0, 120, 100);
    setSophiaGeometry(player, 'ceiling', 'ceiling', -1, true);
    player.onGround = true;
    expect(detachSophiaFromCeiling(player)).toBe(true);
    expect(player).toMatchObject({
      x: 120, y: 131, vy: 0, onGround: false,
      sophiaOrientation: 'floor', sophiaSupport: 'none',
      sophiaVertical: false, sophiaReverseScaleX: false, sophiaScaleX: 1, facing: 1,
    });
  });
});

describe('Sophia timed wall transition facing', () => {
  it.each([
    ['floor', 'left-wall'], ['floor', 'right-wall'],
    ['ceiling', 'left-wall'], ['ceiling', 'right-wall'],
    ['left-wall', 'floor'], ['left-wall', 'ceiling'],
    ['right-wall', 'floor'], ['right-wall', 'ceiling'],
  ] as const)('reconstructs the original display scale across %s to %s', (from, to) => {
    for (const facing of [-1, 1] as const) {
      const player = createHeroEntity('sophia', 0, 180, 180);
      player.upgrades.push('UPG_wallClimb', 'UPG_ceilingClimb');
      const sourceReverse = from === 'right-wall' || from === 'ceiling';
      const targetReverse = to === 'right-wall' || to === 'ceiling';
      setSophiaGeometry(player, from, from, facing, sourceReverse);
      expect(startSophiaWallTransition(
        player, to, { left: 128, top: 160, right: 160, bottom: 192 }, false, 1, 8
      )).not.toBeNull();
      player.sophiaLandingBouncePose = true;
      finishSophiaWallTransitionOffset(player);
      expect(player.sophiaLandingBouncePose).toBe(false);
      const expectedFacing = (facing * (sourceReverse ? -1 : 1) * (targetReverse ? -1 : 1)) as 1 | -1;
      expect(player.sophiaScaleX).toBe(expectedFacing);
      expect(player.facing).toBe(expectedFacing);
    }
  });
});

describe('Sophia immediate surface attachment', () => {
  it('attaches from floor to ceiling with the original inverted scale', () => {
    const player = createHeroEntity('sophia', 0, 120, 100);
    player.upgrades.push('UPG_wallClimb', 'UPG_ceilingClimb');
    player.vx = 90;
    setSophiaGeometry(player, 'floor', 'floor');
    expect(attachSophiaToSurfaceImmediately(
      player, 'ceiling', { left: 96, top: 128, right: 128, bottom: 160 }
    )).toBe(true);
    expect(player).toMatchObject({
      x: 120, y: 160, vx: 90, vy: 0, sophiaOrientation: 'ceiling',
      sophiaSupport: 'ceiling', sophiaReverseScaleX: true, sophiaScaleX: 1,
      onGround: true, jumpRise: false,
    });
  });

  it('preserves logical facing when the immediate target wall has no reverseScaleX', () => {
    const player = createHeroEntity('sophia', 0, 180, 180);
    player.upgrades.push('UPG_wallClimb');
    setSophiaGeometry(player, 'right-wall', 'right-wall', 1, true);
    expect(attachSophiaToSurfaceImmediately(
      player, 'left-wall', { left: 128, top: 160, right: 160, bottom: 192 }
    )).toBe(true);
    expect(player.sophiaReverseScaleX).toBe(false);
    expect(player.sophiaScaleX).toBe(1);
    expect(player.facing).toBe(1);
  });

  it.each([
    ['left-wall', 1, false, 'right-wall', 1],
    ['right-wall', 1, true, 'left-wall', 1],
    ['left-wall', -1, false, 'right-wall', -1],
    ['right-wall', -1, true, 'left-wall', -1],
  ] as const)(
    'replays activateAttachToWall scale inversion from %s to %s with platform support',
    (from, scaleX, reverseScaleX, target, expectedScaleX) => {
      const player = createHeroEntity('sophia', 0, 100, 180);
      player.upgrades.push('UPG_wallClimb');
      setSophiaGeometry(player, from, from, scaleX, reverseScaleX);
      const ground = { left: 128, top: 160, right: 192, bottom: 192 };
      expect(attachSophiaToSurfaceImmediately(
        player, target, ground, { id: 'platform-side', x: ground.left, y: ground.top }
      )).toBe(true);
      expect(player.sophiaScaleX).toBe(expectedScaleX);
      expect(player.facing).toBe(expectedScaleX);
      expect(player.x).toBe(target === 'left-wall' ? ground.right : ground.left);
    }
  );

  it('does not restore vertical velocity when attaching to a moving platform side', () => {
    const player = createHeroEntity('sophia', 0, 100, 180);
    player.upgrades.push('UPG_wallClimb');
    player.vy = 120;
    setSophiaGeometry(player, 'left-wall', 'left-wall');
    expect(attachSophiaToSurfaceImmediately(
      player,
      'right-wall',
      { left: 128, top: 160, right: 192, bottom: 192 },
      { id: 'platform-test', x: 128, y: 160 }
    )).toBe(true);
    expect(player.vy).toBe(0);
  });

  it('attaches between opposite walls, preserving tangential velocity and requiring the wall upgrade', () => {
    const player = createHeroEntity('sophia', 0, 100, 180);
    setSophiaGeometry(player, 'left-wall', 'left-wall');
    player.vy = 120;
    const ground = { left: 160, top: 160, right: 192, bottom: 192 };
    expect(attachSophiaToSurfaceImmediately(player, 'right-wall', ground)).toBe(false);
    player.upgrades.push('UPG_wallClimb');
    expect(attachSophiaToSurfaceImmediately(player, 'right-wall', ground)).toBe(true);
    expect(player).toMatchObject({
      x: 160, y: 192, vx: 0, vy: 120, sophiaOrientation: 'right-wall',
      sophiaSupport: 'right-wall', sophiaReverseScaleX: true, sophiaScaleX: 1,
    });
  });
});

describe('Sophia wall transition state machine', () => {
  it('starts at the original normal offset and completes after eight 25ms timer events', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.upgrades.push('UPG_wallClimb');
    setSophiaGeometry(player, 'floor', 'floor');
    player.walkFrame = 2;
    player.sophiaWheelTimer = 0.03;
    player.sophiaBaseBounceTimer = 0.1;
    player.sophiaLandingBounceTimer = 0.04;
    player.sophiaBaseBounceOffsetY = 2;
    player.sophiaAimUpProgress = 1;
    player.sophiaAimPoseTimer = 0.05;
    player.sophiaTurnTimer = 0.1;
    const ground = { left: 100, top: 100, right: 132, bottom: 132 };

    const plan = startSophiaWallTransition(player, 'left-wall', ground, false, 1, 8);
    expect(plan).toMatchObject({ x: 132, y: 108, vx: 0, vy: -185, frameCount: 8 });
    expect(player).toMatchObject({
      x: 156, y: 100, vx: 0, vy: 0, sophiaWallTransitionActive: true,
      sophiaWallTransitionFrameIndex: 0, sophiaWallTransitionFramesRemaining: 7,
      walkFrame: 0, sophiaWheelTimer: 0, sophiaBaseBounceTimer: 0,
      sophiaBaseBounceOffsetY: 2, sophiaBaseBounceActive: false,
      sophiaLandingBounceTimer: 0, sophiaAimUpProgress: 1,
      sophiaAimPoseTimer: 0.05, sophiaTurnTimer: 0.1,
    });

    updateSophiaWallTransitionOffset(player, 0.024);
    expect(player.sophiaWallTransitionFrameIndex).toBe(0);
    updateSophiaWallTransitionOffset(player, 0.001);
    expect(player.sophiaWallTransitionFrameIndex).toBe(1);

    for (let i = 0; i < 6; i++) updateSophiaWallTransitionOffset(player, 0.025);
    expect(player.sophiaWallTransitionActive).toBe(true);
    expect(player.sophiaWallTransitionFrameIndex).toBe(7);
    updateSophiaWallTransitionOffset(player, 0.025);

    expect(player).toMatchObject({
      x: 132, y: 108, vx: 0, vy: -185, sophiaOrientation: 'left-wall',
      sophiaSupport: 'left-wall', sophiaVertical: true, sophiaReverseScaleX: false,
      sophiaWallTransitionActive: false, sophiaAimUpProgress: 0,
      sophiaAimPoseTimer: 0, sophiaTurnTimer: 0,
      sophiaBaseBounceTimer: 0, sophiaBaseBounceOffsetY: 2,
      sophiaBaseBounceActive: false, sophiaLandingBounceTimer: 0,
    });
    expect(player.sophiaWallTransition).toBeUndefined();
  });

  it('catches up every elapsed 25ms timer event after a delayed simulation frame', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.upgrades.push('UPG_wallClimb');
    setSophiaGeometry(player, 'floor', 'floor');
    startSophiaWallTransition(
      player, 'left-wall', { left: 100, top: 100, right: 132, bottom: 132 }, false, 1, 8
    );

    updateSophiaWallTransitionOffset(player, 0.05);

    expect(player.sophiaWallTransitionFrameIndex).toBe(2);
    expect(player.sophiaWallTransitionFramesRemaining).toBe(5);
    expect(player.sophiaWallTransitionElapsed).toBeCloseTo(0);
    expect(player.sophiaWallTransitionActive).toBe(true);
  });

  it('requires the correct SWF frame range and upgrade gates before mutating the player', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    setSophiaGeometry(player, 'floor', 'floor');
    const before = { x: player.x, y: player.y, active: player.sophiaWallTransitionActive };
    expect(startSophiaWallTransition(
      player, 'left-wall', { left: 100, top: 100, right: 132, bottom: 132 }, false, 1, 8
    )).toBeNull();
    player.upgrades.push('UPG_wallClimb');
    expect(startSophiaWallTransition(
      player, 'left-wall', { left: 100, top: 100, right: 132, bottom: 132 }, false, 1, 9
    )).toBeNull();
    expect({ x: player.x, y: player.y, active: player.sophiaWallTransitionActive }).toEqual(before);
  });

  it('uses the nine-frame inverted offset and reverses the transition direction', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.upgrades.push('UPG_wallClimb');
    setSophiaGeometry(player, 'floor', 'floor');
    const plan = startSophiaWallTransition(
      player, 'left-wall', { left: 100, top: 100, right: 132, bottom: 132 }, true, 10, 18
    );
    expect(plan).toMatchObject({ x: 132, y: 108, vy: 185, frameCount: 9 });
    expect(player).toMatchObject({ x: 124, sophiaWallTransitionFramesRemaining: 8 });
  });
});

describe('Sophia cannon aim transform', () => {
  it('uses the original SophiaBullet muzzle offsets on each surface', () => {
    const cases = [
      ['floor', { up: false, down: false, left: false, right: false }, 112, 175],
      ['left-wall', { up: false, down: false, left: false, right: false }, 125, 212],
      ['ceiling', { up: false, down: false, left: false, right: false }, 112, 225],
      ['right-wall', { up: false, down: false, left: false, right: false }, 75, 212],
    ] as const;
    for (const [orientation, input, x, y] of cases) {
      const player = createHeroEntity('sophia', 0, 100, 200);
      setSophiaGeometry(player, orientation, orientation, 1, orientation === 'ceiling' || orientation === 'right-wall');
      const aim = getSophiaCannonAim(player, input);
      expect([aim.originX, aim.originY]).toEqual([x, y]);
    }
  });

  it.each([
    ['floor', { up: false, down: false, left: false, right: false }, 1, 0],
    ['floor', { up: true, down: false, left: false, right: false }, 0, -1],
    ['left-wall', { up: false, down: false, left: false, right: false }, 0, 1],
    ['left-wall', { up: false, down: false, left: false, right: true }, 1, 0],
    ['ceiling', { up: false, down: false, left: false, right: false }, 1, 0],
    ['right-wall', { up: false, down: false, left: false, right: false }, 0, 1],
  ] as const)('aims correctly on %s', (orientation, input, x, y) => {
    const player = createHeroEntity('sophia', 0, 100, 200);
    setSophiaGeometry(player, orientation, orientation, 1, orientation === 'ceiling' || orientation === 'right-wall');
    const aim = getSophiaCannonAim(player, input);
    expect([aim.x, aim.y]).toEqual([x, y]);
  });
});

describe('Sophia render transform', () => {
  it.each([
    ['floor', 0, 1, 1],
    ['left-wall', 90, 1, 1],
    ['ceiling', 180, -1, -1],
    ['right-wall', -90, 1, -1],
  ] as const)('renders %s with its original rotation and reverse scale', (orientation, rotationDeg, facing, scaleX) => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    setSophiaGeometry(player, orientation, orientation, facing, scaleX === -1);
    expect(getSophiaRenderTransform(player)).toEqual({ facing, scaleX, rotationDeg });
  });
});

describe('Sophia chassis bounce and aiming pose', () => {
  it('applies the original two-pixel base bounce while grounded', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.onGround = true;
    player.sophiaBaseBounceOffsetY = 2;
    expect(getSophiaRenderPose(player, 0).baseOffsetY).toBe(2);
  });

  it('prioritizes the original +4px landing bounce over the periodic +2px surface bounce', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.onGround = true;
    player.sophiaLandingBounceTimer = 0.06;
    player.sophiaBaseBounceOffsetY = 2;

    expect(getSophiaRenderPose(player, 0).baseOffsetY).toBe(4);
  });

  it('applies BASE_VERT_OFS_FALL while descending on the floor or attached to a wall', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.onGround = false;
    player.vy = 180;
    player.sophiaBaseBounceOffsetY = 0;
    expect(getSophiaRenderPose(player, 0).baseOffsetY).toBe(2);

    player.vy = -180;
    expect(getSophiaRenderPose(player, 0).baseOffsetY).toBe(0);

    player.sophiaOrientation = 'left-wall';
    player.sophiaSupport = 'left-wall';
    player.sophiaVertical = true;
    player.vy = 0;
    expect(getSophiaRenderPose(player, 0).baseOffsetY).toBe(2);

    player.sophiaSupport = 'none';
    expect(getSophiaRenderPose(player, 0).baseOffsetY).toBe(0);

    player.sophiaSupport = 'left-wall';
    player.sophiaBaseBounceOffsetY = 2;
    expect(getSophiaRenderPose(player, 0).baseOffsetY).toBe(4);
  });

  it('uses the actual falling offset in hover and hover-exit poses', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.onGround = false;
    player.sophiaHovering = true;
    player.vy = -100;
    expect(getSophiaRenderPose(player, 0).baseOffsetY).toBe(0);

    player.vy = 100;
    expect(getSophiaRenderPose(player, 0).baseOffsetY).toBe(2);

    player.sophiaOrientation = 'left-wall';
    player.sophiaSupport = 'left-wall';
    player.sophiaVertical = true;
    player.vy = 0;
    expect(getSophiaRenderPose(player, 0).baseOffsetY).toBe(2);

    player.sophiaHovering = false;
    player.sophiaHoverExitTimer = 0.06;
    expect(getSophiaRenderPose(player, 0).baseOffsetY).toBe(2);
  });

  it('raises floor-jump wheels at the apex even if jumpRise is still active', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.onGround = false;
    player.jumpRise = true;
    player.vy = -1;
    expect(getSophiaRenderPose(player, 0).wheelOffsetY).toBe(8);

    player.vy = 0;
    expect(getSophiaRenderPose(player, 0).wheelOffsetY).toBe(0);
    player.vy = 1;
    expect(getSophiaRenderPose(player, 0).wheelOffsetY).toBe(0);
  });

  it('keeps wheels lowered through side-wall and ceiling jumps', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.onGround = false;
    player.jumpRise = true;
    player.sophiaSupport = 'none';
    player.sophiaOrientation = 'left-wall';
    player.sophiaVertical = true;
    player.vy = 0;
    expect(getSophiaRenderPose(player, 0).wheelOffsetY).toBe(8);

    player.sophiaOrientation = 'ceiling';
    player.sophiaVertical = false;
    player.vy = 180;
    expect(getSophiaRenderPose(player, 0).wheelOffsetY).toBe(8);

    player.sophiaSupport = 'ceiling';
    expect(getSophiaRenderPose(player, 0).wheelOffsetY).toBe(0);
  });

  it('does not apply the floor fall offset to up or diagonal chassis poses', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.onGround = false;
    player.vy = 180;
    player.sophiaAimUpProgress = 1;
    expect(getSophiaRenderPose(player, 0).baseOffsetY).toBe(-12);

    player.sophiaAimUpProgress = 1 / 3;
    expect(getSophiaRenderPose(player, 0).baseOffsetY).toBe(-4);
  });

  it('shows the diagonal chassis immediately while the 50ms move-parts timer is active', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.onGround = false;
    player.sophiaSupport = 'none';
    player.sophiaHoverEngaged = false;
    player.sophiaHovering = false;
    player.sophiaBaseBounceOffsetY = 0;
    player.vy = -1;
    player.sophiaAimUpProgress = 0;
    player.sophiaAimPoseTimer = 0.016;
    expect(getSophiaRenderPose(player, 0).baseFrame).toBe('diag');
    expect(getSophiaRenderPose(player, 0).baseOffsetY).toBe(0);

    player.sophiaAimUpProgress = 1;
    expect(getSophiaRenderPose(player, 0).baseFrame).toBe('diag');
    expect(getSophiaRenderPose(player, 0).baseOffsetY).toBe(-12);
  });

  it('moves the chassis and wheels inward in three 50ms-equivalent steps', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.onGround = true;
    player.sophiaAimUpProgress = 1 / 3;
    expect(getSophiaRenderPose(player, 0)).toMatchObject({
      baseFrame: 'diag',
      baseOffsetY: -4,
      frontWheelOffsetX: -2,
      backWheelOffsetX: 2,
    });
    player.sophiaAimUpProgress = 2 / 3;
    expect(getSophiaRenderPose(player, 0)).toMatchObject({
      baseFrame: 'diag',
      baseOffsetY: -8,
      frontWheelOffsetX: -4,
      backWheelOffsetX: 4,
    });
    player.sophiaAimUpProgress = 1;
    expect(getSophiaRenderPose(player, 0)).toMatchObject({
      baseFrame: 'up',
      baseOffsetY: -12,
      frontWheelOffsetX: -6,
      backWheelOffsetX: 6,
    });
  });

  it('reproduces the two timed chassis turn frames', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.sophiaTurnTimer = 0.1;
    expect(getSophiaRenderPose(player, 0).baseFrame).toBe('turnStart');
    player.sophiaTurnTimer = 0.04;
    expect(getSophiaRenderPose(player, 0).baseFrame).toBe('turn-2');

    // AS3 stops SophiaBase animation while its current label is diag.
    // A direction change must not draw turn frames over the returning pose.
    player.sophiaAimUpProgress = 0.5;
    player.sophiaTurnTimer = 0.1;
    expect(getSophiaRenderPose(player, 0).baseFrame).toBe('diag');
    player.sophiaTurnTimer = 0.04;
    expect(getSophiaRenderPose(player, 0).baseFrame).toBe('diag');

    player.sophiaAimUpProgress = 0;
    player.sophiaTurnTimer = 0.1;
    expect(getSophiaRenderPose(player, 0).baseFrame).toBe('turnStart');
    player.sophiaTurnTimer = 0.04;
    expect(getSophiaRenderPose(player, 0).baseFrame).toBe('turn-2');
  });

  it('moves both wheels inward and raises the chassis when aiming up', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.onGround = true;
    player.aimY = -1;
    player.sophiaAimUpProgress = 1;
    player.sophiaBaseBounceOffsetY = 2;
    expect(getSophiaRenderPose(player, 0)).toMatchObject({
      baseOffsetY: -10,
      frontWheelOffsetX: -6,
      backWheelOffsetX: 6,
    });
  });
});

describe('Sophia surface detachment', () => {
  it('restores the floor registration point after leaving a left wall', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    setSophiaGeometry(player, 'left-wall', 'left-wall');
    detachSophiaFromSurface(player);
    expect(player.x).toBe(119);
    expect(player.y).toBe(115.5);
    expect(getSophiaGeometry(player)).toMatchObject({
      orientation: 'floor', support: 'floor', vertical: false, reverseScaleX: false, scaleX: 1,
    });
    expect(player.onGround).toBe(true);
    expect(player.jumpRise).toBe(false);
    expect(player.screenScrollPosOffset).toBe(-19);
  });

  it('restores horizontal facing when detaching from the ceiling', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    setSophiaGeometry(player, 'ceiling', 'ceiling', 1, true);
    detachSophiaFromSurface(player);
    expect(player.y).toBe(131);
    expect(player.facing).toBe(-1);
    expect(getSophiaGeometry(player)).toMatchObject({
      orientation: 'floor', support: 'floor', reverseScaleX: false, scaleX: -1,
    });
  });

  it('preserves logical facing when detaching from the vertically oriented right wall', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    setSophiaGeometry(player, 'right-wall', 'right-wall', 1, true);
    detachSophiaFromSurface(player, { onGround: false });
    expect(player.x).toBe(81);
    expect(player.y).toBe(115.5);
    expect(player.facing).toBe(1);
    expect(getSophiaGeometry(player)).toMatchObject({
      orientation: 'floor', support: 'none', reverseScaleX: false, scaleX: 1,
    });
    expect(player.onGround).toBe(false);
  });
});

describe('Sophia oriented HRect transform', () => {
  it.each([
    ['floor', { left: 81, top: 69, right: 119, bottom: 100 }],
    ['left-wall', { left: 100, top: 81, right: 131, bottom: 119 }],
    ['ceiling', { left: 81, top: 100, right: 119, bottom: 131 }],
    ['right-wall', { left: 69, top: 81, right: 100, bottom: 119 }],
  ] as const)('rotates local bounds around the registration point on %s', (orientation, expected) => {
    expect(getSophiaOrientedHitbox(100, 100, SOPHIA_MAIN_HITBOX_LOCAL, orientation)).toEqual(expected);
  });

  it('resolves the active hitbox from the player orientation and vine state', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    expect(getSophiaWorldHitbox(player)).toEqual({ left: 81, top: 69, right: 119, bottom: 100 });
    setSophiaGeometry(player, 'left-wall', 'left-wall');
    expect(getSophiaWorldHitbox(player)).toEqual({ left: 100, top: 81, right: 131, bottom: 119 });
    player.climbingVine = true;
    expect(getSophiaWorldHitbox(player)).toEqual({ left: 100, top: 84.5, right: 138, bottom: 115.5 });
  });

  it('uses the extracted SWF bounds for main and vine-climbing frames', () => {
    expect(SOPHIA_MAIN_HITBOX_LOCAL).toEqual({ left: -19, top: -31, right: 19, bottom: 0 });
    expect(SOPHIA_VINE_HITBOX_LOCAL).toEqual({ left: -15.5, top: -38, right: 15.5, bottom: 0 });
    expect(getSophiaOrientedHitbox(100, 100, SOPHIA_VINE_HITBOX_LOCAL, 'floor'))
      .toEqual({ left: 84.5, top: 62, right: 115.5, bottom: 100 });
  });

  it('preserves asymmetric local offsets instead of assuming a centered rectangle', () => {
    const bounds = getSophiaOrientedHitbox(200, 150, {
      left: -12, top: -28, right: 20, bottom: 4,
    }, 'left-wall');

    expect(bounds).toEqual({ left: 196, top: 138, right: 228, bottom: 170 });
  });
});


describe('Sophia ceiling transition viewport guard', () => {
  const ground = { left: 480, top: 320, right: 512, bottom: 352 };

  it('rejects a ceiling transition when the target ground touches the screen bottom', () => {
    expect(canSophiaTransitionToCeilingWithinViewport(
      { ...ground, top: 448, bottom: 480 }, 0, 480, 480
    )).toBe(false);
  });

  it('rejects a target whose right edge lies beyond the visible screen', () => {
    expect(canSophiaTransitionToCeilingWithinViewport(ground, 0, 480, 480)).toBe(false);
  });

  it('allows a target exactly at the right edge after camera scrolling', () => {
    expect(canSophiaTransitionToCeilingWithinViewport(ground, 0, 480, 480)).toBe(false);
    expect(canSophiaTransitionToCeilingWithinViewport(ground, 0, 512, 480)).toBe(true);
    expect(canSophiaTransitionToCeilingWithinViewport(ground, 32, 480, 480)).toBe(true);
  });

  it('allows targets inside the viewport and only rejects the exact bottom boundary', () => {
    expect(canSophiaTransitionToCeilingWithinViewport(
      { ...ground, right: 448, bottom: 479 }, 0, 480, 480
    )).toBe(true);
  });
});

describe('Sophia wall transition destination', () => {
  const ground = { left: 64, top: 96, right: 96, bottom: 128 };

  it.each([
    ['floor', 'left-wall', false, { x: 96, y: 104, vx: 0, vy: -185, reverseScaleX: false, frameCount: 8 }],
    ['floor', 'right-wall', false, { x: 64, y: 104, vx: 0, vy: -185, reverseScaleX: true, frameCount: 8 }],
    ['floor', 'left-wall', true, { x: 96, y: 104, vx: 0, vy: 185, reverseScaleX: false, frameCount: 9 }],
    ['floor', 'right-wall', true, { x: 64, y: 104, vx: 0, vy: 185, reverseScaleX: true, frameCount: 9 }],
    ['ceiling', 'left-wall', false, { x: 96, y: 120, vx: 0, vy: 185, reverseScaleX: false, frameCount: 8 }],
    ['ceiling', 'left-wall', true, { x: 96, y: 120, vx: 0, vy: -185, reverseScaleX: false, frameCount: 9 }],
    ['ceiling', 'right-wall', false, { x: 64, y: 120, vx: 0, vy: 185, reverseScaleX: true, frameCount: 8 }],
    ['ceiling', 'right-wall', true, { x: 64, y: 120, vx: 0, vy: -185, reverseScaleX: true, frameCount: 9 }],
    ['left-wall', 'ceiling', false, { x: 88, y: 128, vx: 185, vy: 0, reverseScaleX: true, frameCount: 8 }],
    ['left-wall', 'ceiling', true, { x: 88, y: 128, vx: -185, vy: 0, reverseScaleX: true, frameCount: 9 }],
    ['right-wall', 'ceiling', false, { x: 72, y: 128, vx: -185, vy: 0, reverseScaleX: true, frameCount: 8 }],
    ['right-wall', 'ceiling', true, { x: 72, y: 128, vx: 185, vy: 0, reverseScaleX: true, frameCount: 9 }],
    ['right-wall', 'floor', false, { x: 72, y: 96, vx: -185, vy: 0, reverseScaleX: false, frameCount: 8 }],
    ['right-wall', 'floor', true, { x: 72, y: 96, vx: 185, vy: 0, reverseScaleX: false, frameCount: 9 }],
    ['left-wall', 'floor', false, { x: 88, y: 96, vx: 185, vy: 0, reverseScaleX: false, frameCount: 8 }],
    ['left-wall', 'floor', true, { x: 88, y: 96, vx: -185, vy: 0, reverseScaleX: false, frameCount: 9 }],
  ] as const)('plans %s to %s (inverted=%s)', (from, to, inverted, expected) => {
    expect(planSophiaWallTransition(from, to, ground, inverted)).toMatchObject({
      orientation: to,
      ...expected,
    });
  });

  it('rejects transitions between surfaces that are not adjacent in the original state machine', () => {
    expect(planSophiaWallTransition('floor', 'ceiling', ground)).toBeNull();
    expect(planSophiaWallTransition('left-wall', 'right-wall', ground)).toBeNull();
  });
});


describe('Sophia surface upgrade requirements', () => {
  it('requires wall climbing for every surface transition', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    expect(canSophiaTransitionToSurface(player, 'left-wall')).toBe(false);
    player.upgrades.push(SOPHIA_WALL_CLIMB_UPGRADE);
    expect(canSophiaTransitionToSurface(player, 'left-wall')).toBe(true);
    expect(canSophiaTransitionToSurface(player, 'floor')).toBe(true);
  });

  it('requires the separate ceiling-climb upgrade only for the ceiling', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.upgrades.push(SOPHIA_WALL_CLIMB_UPGRADE);
    expect(canSophiaTransitionToSurface(player, 'ceiling')).toBe(false);
    player.upgrades.push(SOPHIA_CEILING_CLIMB_UPGRADE);
    expect(canSophiaTransitionToSurface(player, 'ceiling')).toBe(true);
  });

  it('does not grant Sophia upgrades to other characters', () => {
    const player = createHeroEntity('mario', 0, 100, 100);
    player.upgrades.push(SOPHIA_WALL_CLIMB_UPGRADE, SOPHIA_CEILING_CLIMB_UPGRADE);
    expect(canSophiaTransitionToSurface(player, 'left-wall')).toBe(false);
  });
});


describe('Sophia vertical wall grid probes', () => {
  const hitbox = { left: 96, top: 169, right: 128, bottom: 207 };

  it('reproduces the normal and inverted probes on the left wall while moving up', () => {
    expect(getSophiaVerticalWallProbePlan('left-wall', 100, 190, hitbox, -185, -1, false)).toEqual({
      direction: -1,
      directSupport: { x: 96, y: 160 },
      currentContact: { x: 64, y: 160 },
      diagonalContact: { x: 64, y: 128 },
      normalCornerSpace: { x: 128, y: 192 },
      invertedDiagonal: { x: 64, y: 160 },
      invertedSupport: { x: 64, y: 192 },
      invertedGap: { x: 64, y: 128 },
      invertedSideGap: { x: 96, y: 128 },
      invertedTwoTileGap: { x: 128, y: 128 },
      invertedTwoTileBackCheck: { x: 128, y: 160 },
    });
  });

  it('mirrors the probe columns on the right wall while moving down', () => {
    const rightWallHitbox = { ...hitbox, left: 97, right: 128 };
    const plan = getSophiaVerticalWallProbePlan('right-wall', 100, 190, rightWallHitbox, 185, 1, false);
    expect(plan).toMatchObject({
      direction: 1,
      directSupport: { x: 96, y: 192 },
      currentContact: { x: 96, y: 160 },
      diagonalContact: { x: 96, y: 192 },
      normalCornerSpace: { x: 64, y: 160 },
      invertedDiagonal: { x: 128, y: 192 },
      invertedSupport: { x: 128, y: 160 },
      invertedGap: { x: 128, y: 224 },
      invertedSideGap: { x: 96, y: 224 },
      invertedTwoTileGap: { x: 64, y: 224 },
      invertedTwoTileBackCheck: { x: 64, y: 192 },
    });
  });

  it('uses the original scale direction only for zero-velocity probes', () => {
    expect(getSophiaVerticalWallProbePlan('left-wall', 100, 190, hitbox, 0, -1, false)).toBeNull();
    expect(getSophiaVerticalWallProbePlan('left-wall', 100, 190, hitbox, 0, -1, true)?.direction).toBe(-1);
    expect(getSophiaVerticalWallProbePlan('right-wall', 100, 190, hitbox, 0, 1, true)?.direction).toBe(1);
  });
});


describe('Sophia floor and ceiling grid probes', () => {
  it('plans floor-side probes and preserves the zero-speed directional fallback', () => {
    const plan = getSophiaHorizontalSurfaceProbePlan(
      'floor', 100, 192, 0, 1, false,
      { up: false, down: false, left: false, right: true }
    );
    expect(plan).toMatchObject({
      direction: 1,
      allowWallTransition: true,
      directSupport: { x: 96, y: 160 },
      currentContact: null,
      diagonalContact: null,
      falseSupportProbe: { x: 96, y: 128 },
      falseSupportRect: { x: 96, y: 192 },
      normalCornerSpace: { x: 64, y: 128 },
      invertedDiagonal: { x: 96, y: 192 },
      invertedSupport: { x: 64, y: 192 },
    });
  });

  it('plans ceiling-side probes and keeps current/diagonal contact checks separate', () => {
    const plan = getSophiaHorizontalSurfaceProbePlan(
      'ceiling', 100, 192, -185, -1, false,
      { up: true, down: false, left: true, right: false }
    );
    expect(plan).toMatchObject({
      direction: -1,
      allowWallTransition: true,
      directSupport: { x: 64, y: 192 },
      currentContact: { x: 96, y: 160 },
      diagonalContact: { x: 64, y: 160 },
      falseSupportProbe: { x: 64, y: 224 },
      falseSupportRect: { x: 64, y: 160 },
      normalCornerSpace: { x: 96, y: 224 },
      invertedDiagonal: { x: 64, y: 160 },
      invertedSupport: { x: 96, y: 160 },
      invertedGap: { x: 32, y: 160 },
      invertedSecondGap: { x: 32, y: 192 },
      invertedTwoTileGap: { x: 32, y: 224 },
      invertedTwoTileBackCheck: { x: 64, y: 224 },
    });
  });

  it('uses the horizontal direction from scale only in zero-velocity transition checks', () => {
    expect(getSophiaHorizontalSurfaceProbePlan(
      'ceiling', 100, 192, 0, -1, false,
      { up: false, down: false, left: true, right: false }
    )).toBeNull();
    expect(getSophiaHorizontalSurfaceProbePlan(
      'ceiling', 100, 192, 0, -1, true,
      { up: false, down: false, left: true, right: false }
    )?.direction).toBe(-1);
  });
});


describe('Sophia moving-platform edge transitions', () => {
  it('turns from floor to the correct wall only when down is held at the platform edge', () => {
    expect(planSophiaPlatformEdgeAction(
      'floor', 120, 64, 64, 1, { down: true, left: false, right: true }
    )).toEqual({ target: 'left-wall', snapX: null });
    expect(planSophiaPlatformEdgeAction(
      'floor', 68, 64, 64, -1, { down: true, left: true, right: false }
    )).toEqual({ target: 'right-wall', snapX: null });
    expect(planSophiaPlatformEdgeAction(
      'floor', 100, 64, 64, 1, { down: false, left: false, right: true }
    )).toBeNull();
  });

  it('turns from ceiling with the matching horizontal button or snaps at the edge', () => {
    expect(planSophiaPlatformEdgeAction(
      'ceiling', 120, 64, 64, 1, { down: false, left: false, right: true }
    )).toEqual({ target: 'left-wall', snapX: null });
    expect(planSophiaPlatformEdgeAction(
      'ceiling', 120, 64, 64, 1, { down: false, left: false, right: false }
    )).toEqual({ target: null, snapX: 120 });
    expect(planSophiaPlatformEdgeAction(
      'ceiling', 68, 64, 64, -1, { down: false, left: true, right: false }
    )).toEqual({ target: 'right-wall', snapX: null });
    expect(planSophiaPlatformEdgeAction(
      'ceiling', 68, 64, 64, -1, { down: false, left: false, right: false }
    )).toEqual({ target: null, snapX: 72 });
  });

  it('requires exclusive left/right input for a wall-attached platform turn', () => {
    expect(getSophiaWallPlatformTransition({ left: true, right: false })).toBe('floor');
    expect(getSophiaWallPlatformTransition({ left: false, right: true })).toBe('ceiling');
    expect(getSophiaWallPlatformTransition({ left: true, right: true })).toBeNull();
    expect(getSophiaWallPlatformTransition({ left: false, right: false })).toBeNull();
  });
});


describe('Sophia vertical wall climb evaluation', () => {
  const evaluate = (overrides: Partial<Parameters<typeof evaluateSophiaVerticalWallClimb>[0]> = {}) =>
    evaluateSophiaVerticalWallClimb({
      orientation: 'left-wall',
      x: 100,
      y: 190,
      centerY: 190,
      velocityY: -185,
      scaleX: -1,
      checkZeroVelocity: false,
      input: { up: true, down: false, left: true, right: false },
      getVisibleGround: () => null,
      ...overrides,
    });

  it('does not attach to mere adjacency when the direct support probe is empty', () => {
    expect(evaluate()).toMatchObject({
      transition: null, snapY: null, stopVerticalVelocity: false, path: 'none',
    });
  });

  it('uses visible direct support to stop and align Sophia on the wall', () => {
    const result = evaluate({
      getVisibleGround: point => point.x === 100 && point.y === 160
        ? { left: 96, top: 160, right: 128, bottom: 192 }
        : null,
    });
    expect(result).toMatchObject({
      transition: null, snapY: 216, stopVerticalVelocity: true, path: 'normal',
    });
  });

  it('requests a normal corner transition only with exclusive tangential input and enough clearance', () => {
    const getGround = (point: { x: number; y: number }) =>
      point.x === 100 && point.y === 160
        ? { left: 96, top: 160, right: 128, bottom: 192 }
        : null;
    expect(evaluate({ centerY: 200, input: { up: true, down: false, left: true, right: false }, getVisibleGround: getGround }))
      .toMatchObject({ transition: 'ceiling', path: 'normal' });
    expect(evaluate({ input: { up: true, down: true, left: true, right: true }, getVisibleGround: getGround }))
      .toMatchObject({ transition: null, snapY: 216 });
    expect(evaluate({ disallowWallTransition: true, getVisibleGround: getGround }))
      .toMatchObject({ transition: null, snapY: 216 });
  });

  it('keeps false-ground corner gaps distinct from direct wall support', () => {
    const getFalseGround = (point: { x: number; y: number }) =>
      point.x === 132 && point.y === 160
        ? { left: 128, top: 160, right: 160, bottom: 192 }
        : null;
    expect(evaluate({ getVisibleGround: getFalseGround }))
      .toMatchObject({ transition: 'ceiling', snapY: null, path: 'normal' });
    expect(evaluate({ disallowWallTransition: true, getVisibleGround: getFalseGround }))
      .toMatchObject({
        transition: null, snapY: null, stopVerticalVelocity: false,
        falseSupportRect: { left: 100, top: 160, right: 132, bottom: 192 },
        path: 'blocked',
      });
  });

  it('applies the inverted 30px distance threshold and opposite transition direction', () => {
    const getGround = (point: { x: number; y: number }) =>
      point.x === 68 && point.y === 192
        ? { left: 64, top: 192, right: 96, bottom: 224 }
        : null;
    expect(evaluate({ centerY: 200, getVisibleGround: getGround }))
      .toMatchObject({ transition: 'floor', path: 'inverted' });
    expect(evaluate({ centerY: 240, getVisibleGround: getGround }))
      .toMatchObject({ transition: null, snapY: null, path: 'none' });
  });
});



describe('Sophia horizontal floor and ceiling evaluation', () => {
  const evaluate = (overrides: Partial<Parameters<typeof evaluateSophiaHorizontalSurfaceClimb>[0]> = {}) =>
    evaluateSophiaHorizontalSurfaceClimb({
      orientation: 'ceiling', x: 100, y: 192, centerX: 100,
      velocityX: 185, scaleX: 1, checkZeroVelocity: false,
      input: { up: false, down: false, left: false, right: true },
      getVisibleGround: () => null, ...overrides,
    });

  it('snaps ceiling support to the original 24px offset', () => {
    const result = evaluate({
      getVisibleGround: point => point.x === 96 && point.y === 192
        ? { left: 96, top: 192, right: 128, bottom: 224 } : null,
    });
    expect(result).toMatchObject({
      transition: null, snapX: 104, stopHorizontalVelocity: true, path: 'normal',
    });
  });

  it('requires the up button and a clear corner for a normal floor-to-wall turn', () => {
    const getGround = (point: { x: number; y: number }) =>
      point.x === 96 && point.y === 160
        ? { left: 96, top: 160, right: 128, bottom: 192 } : null;
    expect(evaluate({
      orientation: 'floor', y: 192, centerX: 140,
      input: { up: true, down: false, left: false, right: true },
      getVisibleGround: getGround,
    })).toMatchObject({ transition: 'right-wall', path: 'normal' });
    expect(evaluate({
      orientation: 'floor', y: 192, centerX: 140,
      input: { up: false, down: false, left: false, right: true },
      getVisibleGround: getGround,
    })).toMatchObject({ transition: null, path: 'normal' });
  });

  it('uses the platform edge branch before grid support', () => {
    expect(evaluate({
      orientation: 'floor', y: 192, x: 120, platform: { left: 64, width: 64 },
      input: { up: false, down: true, left: false, right: true },
    })).toMatchObject({ transition: 'left-wall', path: 'platform' });
    expect(evaluate({
      orientation: 'ceiling', x: 120, platform: { left: 64, width: 64 },
      input: { up: false, down: false, left: false, right: false },
    })).toMatchObject({ transition: null, snapX: 120, path: 'platform' });
  });
});



describe('Sophia ground contact callback decisions', () => {
  it('attaches to an opposite wall only when the outward neighbor is empty', () => {
    expect(evaluateSophiaGroundContact({
      kind: 'side', orientation: 'left-wall', side: 'right', groundVisible: true, canAttachToWall: true,
    })).toMatchObject({ action: 'attach-right-wall', target: 'right-wall' });
    expect(evaluateSophiaGroundContact({
      kind: 'side', orientation: 'left-wall', side: 'right', groundVisible: true,
    })).toMatchObject({ action: 'base' });
    expect(evaluateSophiaGroundContact({
      kind: 'side', orientation: 'left-wall', side: 'right',
      groundVisible: true, adjacentGroundVisible: true, canAttachToWall: true,
    })).toMatchObject({ action: 'base' });
    expect(evaluateSophiaGroundContact({
      kind: 'side', orientation: 'left-wall', side: 'right', groundVisible: false, canAttachToWall: true,
    })).toMatchObject({ action: 'detach' });
  });

  it('keeps side contacts inert during climb and wall-transfer states', () => {
    expect(evaluateSophiaGroundContact({
      kind: 'side', orientation: 'left-wall', side: 'right',
      groundVisible: true, state: 'climb',
    })).toMatchObject({ action: 'ignore' });
    expect(evaluateSophiaGroundContact({
      kind: 'side', orientation: 'left-wall', side: 'right',
      groundVisible: true, state: 'wall-transition',
    })).toMatchObject({ action: 'ignore' });
  });

  it('requires the original conditions before attaching to the ceiling', () => {
    const base = {
      kind: 'above' as const, orientation: 'floor' as const,
      groundVisible: true, velocityY: -185, canAttachToWall: true, canAttachToCeiling: true,
    };
    expect(evaluateSophiaGroundContact(base))
      .toMatchObject({ action: 'attach-ceiling', target: 'ceiling', setJumpRiseFalse: true });
    expect(evaluateSophiaGroundContact({ ...base, downInput: true }))
      .toMatchObject({ action: 'hit-ceiling' });
    expect(evaluateSophiaGroundContact({ ...base, engagedHover: true }))
      .toMatchObject({ action: 'hit-ceiling' });
    expect(evaluateSophiaGroundContact({ ...base, canAttachToCeiling: false, jumped: true }))
      .toMatchObject({ action: 'hit-ceiling', applyCeilingBounce: true, stopVerticalVelocity: false });
    expect(evaluateSophiaGroundContact({
      ...base, canAttachToCeiling: false, jumped: true, underWater: true,
    })).toMatchObject({ applyCeilingBounce: false });
  });

  it('clears platform support only when a non-platform ground replaces it', () => {
    expect(evaluateSophiaGroundContact({
      kind: 'below', orientation: 'floor', groundVisible: true,
      hasPlatformSupport: true, groundIsPlatform: false,
    })).toMatchObject({ action: 'land', clearPlatformSupport: true });
    expect(evaluateSophiaGroundContact({
      kind: 'below', orientation: 'floor', groundVisible: true,
      hasPlatformSupport: true, groundIsPlatform: true,
    })).toMatchObject({ action: 'land', clearPlatformSupport: false });
    expect(evaluateSophiaGroundContact({
      kind: 'above', orientation: 'floor', groundVisible: true,
      attachedPlatformContact: true, groundBottom: 128,
    })).toMatchObject({ action: 'platform-support', snapY: 128 });
  });

  it('detaches from ceilings and uses orientation-specific vertical snaps', () => {
    expect(evaluateSophiaGroundContact({
      kind: 'below', orientation: 'ceiling', groundVisible: true,
    })).toMatchObject({ action: 'detach' });
    expect(evaluateSophiaGroundContact({
      kind: 'below', orientation: 'left-wall', groundVisible: true,
      groundTop: 160, mainHitboxWidth: 38,
    })).toMatchObject({ action: 'snap', snapY: 141, stopVerticalVelocity: true });
    expect(evaluateSophiaGroundContact({
      kind: 'below', orientation: 'floor', groundVisible: true,
    })).toMatchObject({ action: 'land' });
  });
});



describe('Sophia cannon projectile orientation', () => {
  it('keeps ordinary floor shots horizontal and rotates up shots using the original 270/90 angles', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    setSophiaGeometry(player, 'floor', 'floor', 1, false);
    expect(getSophiaBulletRotation(player, {
      x: 1, y: 0, originX: 0, originY: 0, facing: 1, vertical: false,
    })).toBeUndefined();
    expect(getSophiaBulletRotation(player, {
      x: 0, y: -1, originX: 0, originY: 0, facing: 1, vertical: true,
    })).toBe(270);
    expect(getSophiaBulletRotation(player, {
      x: 0, y: -1, originX: 0, originY: 0, facing: -1, vertical: true,
    })).toBe(90);
  });

  it('uses SophiaBullet wall-tangent rotation instead of atan2(velocity)', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    setSophiaGeometry(player, 'left-wall', 'left-wall', 1, false);
    expect(getSophiaBulletRotation(player, {
      x: 0, y: 1, originX: 0, originY: 0, facing: 1, vertical: true,
    })).toBe(90);

    setSophiaGeometry(player, 'right-wall', 'right-wall', 1, false);
    expect(getSophiaBulletRotation(player, {
      x: 0, y: 1, originX: 0, originY: 0, facing: 1, vertical: true,
    })).toBe(90);
  });
});


describe('Sophia wall-jump impulse', () => {
  it('sets the normal impulse and target while preserving vertical wall velocity', () => {
    expect(getSophiaWallJumpMotion('left-wall', 200)).toEqual({ vx: 400, targetX: 330 });
    expect(getSophiaWallJumpMotion('right-wall', 200)).toEqual({ vx: -400, targetX: 70 });
  });
});

describe('Sophia vertical wall transition parity matrix', () => {
  const planFor = (orientation: 'left-wall' | 'right-wall', velocityY: -1 | 1) => {
    const hitbox = getSophiaOrientedHitbox(100, 190, SOPHIA_MAIN_HITBOX_LOCAL, orientation);
    return getSophiaVerticalWallProbePlan(
      orientation, 100, 190, hitbox, velocityY * 185, velocityY, false
    )!;
  };
  const supportAt = (x: number, y: number) => (point: { x: number; y: number }) =>
    point.x === x && point.y === y
      ? { left: x, top: y, right: x + 32, bottom: y + 32 }
      : null;

  it.each([
    ['left-wall', -1, 'floor', { up: true, down: false, left: true, right: false }],
    ['left-wall', 1, 'ceiling', { up: false, down: true, left: false, right: true }],
    ['right-wall', -1, 'floor', { up: true, down: false, left: true, right: false }],
    ['right-wall', 1, 'ceiling', { up: false, down: true, left: false, right: true }],
  ] as const)(
    'uses the inverted %s transition for vertical direction %s',
    (orientation, velocityY, target, input) => {
      const support = planFor(orientation, velocityY).invertedSupport;
      const result = evaluateSophiaVerticalWallClimb({
        orientation, x: 100, y: 190, centerY: support.y + 16,
        velocityY: velocityY * 185, scaleX: velocityY, checkZeroVelocity: false,
        input, getVisibleGround: supportAt(support.x, support.y),
      });
      expect(result).toMatchObject({ transition: target, path: 'inverted' });
    }
  );

  it.each([
    ['left-wall', -1, 'ceiling', { up: true, down: false, left: true, right: false }],
    ['left-wall', 1, 'floor', { up: false, down: true, left: false, right: true }],
    ['right-wall', -1, 'ceiling', { up: true, down: false, left: true, right: false }],
    ['right-wall', 1, 'floor', { up: false, down: true, left: false, right: true }],
  ] as const)(
    'uses the normal %s transition for vertical direction %s',
    (orientation, velocityY, target, input) => {
      const support = planFor(orientation, velocityY).directSupport;
      const result = evaluateSophiaVerticalWallClimb({
        orientation, x: 100, y: 190, centerY: support.y + 40,
        velocityY: velocityY * 185, scaleX: velocityY, checkZeroVelocity: false,
        input, getVisibleGround: supportAt(support.x, support.y),
      });
      expect(result).toMatchObject({ transition: target, path: 'normal' });
    }
  );
});

describe('Sophia wheel phase synchronization', () => {
  it.each([
    ['start', 'roll-4'],
    ['roll-1', 'start'],
    ['roll-3', 'roll-1'],
    ['roll-4', 'roll-3'],
  ])('maps front frame %s to the previous back-wheel frame %s', (front, back) => {
    expect(getSophiaBackWheelFrame(front)).toBe(back);
  });
});


describe('Sophia underwater movement', () => {
  it('accelerates vertically at 900px/s² and applies the 190px/s cap while swimming on the floor', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.inWater = true;
    player.sophiaVertical = false;
    player.vy = 180;

    updateSophiaWaterMovement(player, { ...EMPTY_INPUT, down: true }, 1 / 60);

    expect(player.vy).toBe(190);
    updateSophiaWaterMovement(player, { ...EMPTY_INPUT, up: true }, 1 / 60);
    expect(player.vy).toBeCloseTo(175);
  });

  it('applies direction-specific water friction and the one-pixel neutral drift', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.inWater = true;
    player.vy = 100;
    const initialY = player.y;

    updateSophiaWaterMovement(player, EMPTY_INPUT, 1 / 60);

    expect(player.vy).toBeCloseTo(100 * Math.pow(0.0000001, 1 / 60));
    expect(player.y).toBe(initialY + 1);
  });

  it('does not swim while grounded or during the fixed jump-rise segment', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.inWater = true;
    player.vy = 40;
    player.onGround = true;
    updateSophiaWaterMovement(player, { ...EMPTY_INPUT, up: true }, 1 / 60);
    expect(player.vy).toBe(40);

    player.onGround = false;
    player.jumpRise = true;
    updateSophiaWaterMovement(player, { ...EMPTY_INPUT, up: true }, 1 / 60);
    expect(player.vy).toBe(40);
  });

  it('uses the original 80px/s cap while wall-climbing underwater', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.inWater = true;
    player.wallClinging = true;
    player.onGround = false;
    setSophiaGeometry(player, 'left-wall', 'left-wall', 1, false);
    player.vy = 100;

    updateSophiaWaterMovement(player, { ...EMPTY_INPUT, down: true }, 1 / 60);

    expect(player.vy).toBe(80);
  });
});
