import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, SCREEN_HEIGHT } from '../data/catalog';
import { buildGameStateFromParsedLevel } from '../engine/levels';
import { updateLavaFireBalls } from '../engine/lavafireball';
import { captureAreaRuntime, restoreAreaRuntime } from '../engine/areaRuntimeCache';
import { parseLevelDataXml } from '../engine/levelData';

function makeState() {
  const level = parseLevelDataXml(`
    <LEVELDATA>
      <LEVEL ID="P-1" TIME="400" MAIN_AREA="a" HW_AREA="a" LOCKED_CP="False">
        <AREA ID="a" TYPE="normal">
          <MAP>playerStart,podoboo]</MAP>
        </AREA>
      </LEVEL>
    </LEVELDATA>
  `).get('P-1');
  if (!level) throw new Error('Podoboo fixture level did not parse');
  return buildGameStateFromParsedLevel({
    campaignId: 'smb',
    level,
    areaId: 'a',
    charId: 'mario',
    settings: structuredClone(DEFAULT_SETTINGS),
  });
}

describe('Podoboo LavaFireBall lifecycle', () => {
  it('creates a projectile hazard rather than an enemy', () => {
    const state = makeState();
    expect(state.enemies).toHaveLength(0);
    expect(state.lavaFireBalls).toHaveLength(1);
    expect(state.lavaFireBalls[0]).toMatchObject({
      x: 48,
      y: SCREEN_HEIGHT + 15,
      vy: 0,
      waitTimer: 0.75,
      rising: false,
    });
  });

  it('waits 750ms before launching upward at 700px/s', () => {
    const state = makeState();
    const hazard = state.lavaFireBalls[0];

    updateLavaFireBalls(state, 0.74);
    expect(hazard.waitTimer).toBeCloseTo(0.01);
    expect(hazard.vy).toBe(0);

    updateLavaFireBalls(state, 0.01);
    expect(hazard.waitTimer).toBe(0);
    expect(hazard.vy).toBe(-700);
    expect(hazard.rising).toBe(true);
  });

  it('applies 800px/s² gravity and caps downward velocity at 400px/s', () => {
    const state = makeState();
    const hazard = state.lavaFireBalls[0];
    hazard.waitTimer = 0;
    hazard.vy = -100;
    hazard.y = 300;

    updateLavaFireBalls(state, 0.25);
    expect(hazard.vy).toBe(100);
    expect(hazard.y).toBe(325);
    expect(hazard.rising).toBe(false);

    hazard.vy = 390;
    updateLavaFireBalls(state, 0.1);
    expect(hazard.vy).toBe(400);
  });

  it('resets only after the top edge passes the stage bottom and randomizes the next wait', () => {
    const state = makeState();
    const hazard = state.lavaFireBalls[0];
    hazard.waitTimer = 0;
    hazard.rising = false;
    hazard.vy = 400;
    hazard.y = SCREEN_HEIGHT + 16;

    updateLavaFireBalls(state, 0.01, () => 0.5);
    expect(hazard.y).toBe(SCREEN_HEIGHT + 15);
    expect(hazard.vy).toBe(0);
    expect(hazard.rising).toBe(false);
    expect(hazard.waitTimer).toBe(1.375);
  });

  it('rearms cached LavaFireBalls below the viewport when an area is restored', () => {
    const state = makeState();
    const hazard = state.lavaFireBalls[0];
    hazard.y = 240;
    hazard.vy = 320;
    hazard.waitTimer = 0;
    hazard.rising = true;
    const cached = captureAreaRuntime(state);

    const rebuilt = makeState();
    restoreAreaRuntime(rebuilt, cached);

    expect(rebuilt.lavaFireBalls).toBe(cached.lavaFireBalls);
    expect(hazard.y).toBe(SCREEN_HEIGHT + hazard.height / 2);
    expect(hazard.vy).toBe(0);
    expect(hazard.rising).toBe(false);
    expect(hazard.waitTimer).toBeGreaterThanOrEqual(0.75);
    expect(hazard.waitTimer).toBeLessThan(2);
  });

  it('damages the player on inherited enemy-projectile contact without consuming the hazard', () => {
    const state = makeState();
    const hazard = state.lavaFireBalls[0];
    hazard.x = state.player.x;
    hazard.y = state.player.y - hazard.height / 2;
    hazard.waitTimer = 10;

    updateLavaFireBalls(state, 0);

    expect(state.player.dead).toBe(true);
    expect(state.lavaFireBalls).toHaveLength(1);
  });
});
