import { describe, expect, it } from 'vitest';
import { makeEnemy } from '../engine/levels';
import { updateFlyBehavior } from '../engine/enemies';

describe('Fly enemy behavior', () => {
  it('uses the original gravity and starts in the airborne state', () => {
    const fly = makeEnemy('fly', 100, 200);
    expect(fly.vx).toBe(0);
    expect(fly.gravityAffected).toBe(true);
    expect(fly.gravity).toBe(560);
    expect(fly.flyOnGround).toBe(false);
    expect(fly.flyJumpStartY).toBe(200);
    expect(fly.jumpTimer).toBe(0.15);
  });

  it('waits 150ms on the ground before jumping toward the player', () => {
    const fly = makeEnemy('fly', 100, 200);
    fly.flyOnGround = true;
    fly.jumpTimer = 0.15;
    updateFlyBehavior(fly, 300, 0.1);
    expect(fly.flyOnGround).toBe(true);
    expect(fly.jumpTimer).toBeCloseTo(0.05);
    expect(fly.vx).toBe(0);

    updateFlyBehavior(fly, 300, 0.05);
    expect(fly.flyOnGround).toBe(false);
    expect(fly.facing).toBe(1);
    expect(fly.vx).toBe(81.25);
    expect(fly.vy).toBe(-240);
    expect(fly.flyJumpStartY).toBe(200);
  });

  it('faces left when the player is to its left', () => {
    const fly = makeEnemy('fly', 100, 200);
    fly.flyOnGround = true;
    fly.jumpTimer = 0;
    updateFlyBehavior(fly, 50, 1 / 60);
    expect(fly.facing).toBe(-1);
    expect(fly.vx).toBe(-81.25);
  });

  it('applies horizontal air friction only while descending below takeoff height', () => {
    const fly = makeEnemy('fly', 100, 220);
    fly.flyJumpStartY = 200;
    fly.vx = 100;
    updateFlyBehavior(fly, 300, 1);
    expect(fly.vx).toBeCloseTo(10);

    fly.y = 180;
    fly.vx = 100;
    updateFlyBehavior(fly, 300, 1);
    expect(fly.vx).toBe(100);
  });
});
