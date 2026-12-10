import { describe, expect, it } from 'vitest';
import {
  advanceSceneryAnimationClock,
  advanceSceneryAnimationState,
  createSceneryAnimationClock,
} from '../engine/sceneryAnimation';

describe('shared Scenery animation timers', () => {
  it('starts each Level with the original 130ms and 280ms initial delays', () => {
    const clock = createSceneryAnimationClock();
    expect(clock).toEqual({
      slowestTicks: 0,
      superSlowestTicks: 0,
      slowestRemaining: 0.13,
      superSlowestRemaining: 0.28,
    });
  });

  it('advances the 130ms stream independently of the 280ms stream', () => {
    const clock = createSceneryAnimationClock();
    advanceSceneryAnimationClock(clock, 0.129);
    expect(clock.slowestTicks).toBe(0);
    expect(clock.superSlowestTicks).toBe(0);

    advanceSceneryAnimationClock(clock, 0.001);
    expect(clock.slowestTicks).toBe(1);
    expect(clock.superSlowestTicks).toBe(0);

    advanceSceneryAnimationClock(clock, 0.15);
    expect(clock.slowestTicks).toBe(2);
    expect(clock.superSlowestTicks).toBe(1);
  });

  it('preserves the pending delay when the caller pauses advancement', () => {
    const clock = createSceneryAnimationClock();
    advanceSceneryAnimationClock(clock, 0.05);
    const beforePause = { ...clock };

    // A normal paused GameCanvas does not call advanceSceneryAnimationClock.
    expect(clock).toEqual(beforePause);
    advanceSceneryAnimationClock(clock, 0.079);
    expect(clock.slowestTicks).toBe(0);
    advanceSceneryAnimationClock(clock, 0.001);
    expect(clock.slowestTicks).toBe(1);
  });

  it('continues to advance during freeze when the simulation calls it', () => {
    const clock = createSceneryAnimationClock();
    advanceSceneryAnimationClock(clock, 0.13);
    expect(clock.slowestTicks).toBe(1);
  });

  it('does not move backwards for negative frame deltas', () => {
    const clock = createSceneryAnimationClock();
    advanceSceneryAnimationClock(clock, -1);
    expect(clock).toEqual(createSceneryAnimationClock());
  });
});


describe('active-area Scenery instance animation state', () => {
  it('advances only matching Scenery instances on their assigned shared timer', () => {
    const state = {
      sceneryAnimation: createSceneryAnimationClock(),
      scenery: [
        { token: 'bushGreenLeft', col: 0, row: 0, x: 0, y: 0, mods: {}, animationFrame: 0 },
        { token: 'wavesDayEven', col: 1, row: 0, x: 32, y: 0, mods: {}, animationFrame: 0 },
        { token: 'flag', col: 4, row: 0, x: 128, y: 0, mods: {}, animationFrame: 0 },
        { token: 'wavesNight', col: 2, row: 0, x: 64, y: 0, mods: {}, animationFrame: 7 },
        { token: 'hillSmall', col: 3, row: 0, x: 96, y: 0, mods: {}, animationFrame: 0 },
      ],
      tiles: [[{ kind: 'lava' as const, token: 'lava', mods: {}, animationFrame: 0 }]],
    };

    advanceSceneryAnimationState(state, 0.13);
    expect(state.scenery.map((item) => item.animationFrame)).toEqual([0, 1, 1, 0, 0]);
    expect(state.tiles[0][0].animationFrame).toBe(1);

    advanceSceneryAnimationState(state, 0.15);
    expect(state.scenery.map((item) => item.animationFrame)).toEqual([1, 2, 2, 1, 0]);
    expect(state.tiles[0][0].animationFrame).toBe(2);
  });

  it("keeps an inactive area instance frame unchanged when it is not advanced", () => {
    const inactiveArea = {
      sceneryAnimation: createSceneryAnimationClock(),
      scenery: [{ token: 'wavesNight', col: 0, row: 0, x: 0, y: 0, mods: {}, animationFrame: 5 }],
      tiles: [],
    };
    const savedFrame = inactiveArea.scenery[0].animationFrame;
    // Area caches retain the object array; the inactive area receives no timer dispatch.
    expect(inactiveArea.scenery[0].animationFrame).toBe(savedFrame);
  });
});
