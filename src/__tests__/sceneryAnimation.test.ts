import { describe, expect, it } from 'vitest';
import {
  advanceSceneryAnimationClock,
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
