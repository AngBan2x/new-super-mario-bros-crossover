import { describe, expect, it } from 'vitest';
import { createHeroEntity } from '../engine/levels';
import { updateSophiaCameraOffset } from '../engine/sophia';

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
