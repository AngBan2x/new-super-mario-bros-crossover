import { describe, expect, it } from 'vitest';
import { buildGameStateFromParsedLevel } from '../engine/levels';
import { captureAreaRuntime, restoreAreaRuntime } from '../engine/areaRuntimeCache';
import { ParsedLevel, TokenModifiers } from '../types';
import { DEFAULT_SETTINGS } from '../data/catalog';

describe('area runtime cache', () => {
  it('restores area-owned mutable entities without replacing the new player or level clock', () => {
    const level = makeTestLevel();
    const settings = structuredClone(DEFAULT_SETTINGS);
    const first = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level,
      areaId: level.mainArea || 'a',
      charId: 'mario',
      settings,
    });
    const cached = captureAreaRuntime(first);

    const enemy = first.enemies[0];
    if (enemy) enemy.x += 37;
    const platform = first.platforms[0];
    if (platform) platform.x += 19;
    first.scenery[0] && (first.scenery[0].animationFrame = 3);

    const rebuilt = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level,
      areaId: level.mainArea || 'a',
      charId: 'mario',
      settings,
    });
    const newPlayer = rebuilt.player;
    const newClock = rebuilt.sceneryAnimation;

    restoreAreaRuntime(rebuilt, cached);

    expect(rebuilt.player).toBe(newPlayer);
    expect(rebuilt.sceneryAnimation).toBe(newClock);
    expect(rebuilt.enemies).toBe(cached.enemies);
    expect(rebuilt.platforms).toBe(cached.platforms);
    expect(rebuilt.scenery).toBe(cached.scenery);
    if (enemy) expect(rebuilt.enemies[0].x).toBe(enemy.x);
    if (platform) expect(rebuilt.platforms[0].x).toBe(platform.x);
  });

  it('rearms cached Piranha plants below their pipes on area re-entry', () => {
    const level = makeTestLevel();
    const state = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level,
      areaId: 'a',
      charId: 'mario',
      settings: structuredClone(DEFAULT_SETTINGS),
    });
    const piranha = {
      ...state.enemies[0],
      kind: 'piranha_green' as const,
      baseY: 192,
      y: 160,
      vy: -80,
      animTimer: 2.1,
    };
    state.enemies = [piranha];
    const cached = captureAreaRuntime(state);

    const rebuilt = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level,
      areaId: 'a',
      charId: 'mario',
      settings: structuredClone(DEFAULT_SETTINGS),
    });
    restoreAreaRuntime(rebuilt, cached);

    expect(rebuilt.enemies[0].animTimer).toBe(0);
    expect(rebuilt.enemies[0].vy).toBe(0);
    expect(rebuilt.enemies[0].y).toBe(192);
  });

  it('rearms grounded Fly enemies with a fresh 150ms takeoff delay', () => {
    const level = makeTestLevel();
    const state = buildGameStateFromParsedLevel({
      campaignId: 'smb', level, areaId: 'a', charId: 'mario',
      settings: structuredClone(DEFAULT_SETTINGS),
    });
    state.enemies = [{
      ...state.enemies[0], kind: 'fly', flyOnGround: true, flyJumpStartY: 180,
      x: 160, y: 192, vx: 81.25, vy: 0, jumpTimer: 0,
    }];
    const cached = captureAreaRuntime(state);
    const rebuilt = buildGameStateFromParsedLevel({
      campaignId: 'smb', level, areaId: 'a', charId: 'mario',
      settings: structuredClone(DEFAULT_SETTINGS),
    });

    restoreAreaRuntime(rebuilt, cached);

    expect(rebuilt.enemies[0].flyOnGround).toBe(true);
    expect(rebuilt.enemies[0].vx).toBe(0);
    expect(rebuilt.enemies[0].vy).toBe(0);
    expect(rebuilt.enemies[0].jumpTimer).toBe(0.15);
  });

  it('rearms stage-start vines and hides the new player until auto-climb begins', () => {
    const level = makeTestLevel();
    const state = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level,
      areaId: 'a',
      charId: 'mario',
      settings: structuredClone(DEFAULT_SETTINGS),
    });
    state.vines = [{
      id: 'starter-vine', x: 160, y: 480, topY: 256, targetTopY: 256,
      active: true, autoClimb: true, autoClimbStarted: true,
    }];
    const cached = captureAreaRuntime(state);

    const rebuilt = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level,
      areaId: 'a',
      charId: 'mario',
      settings: structuredClone(DEFAULT_SETTINGS),
    });
    restoreAreaRuntime(rebuilt, cached);

    expect(rebuilt.vines[0].autoClimbStarted).toBe(false);
    expect(rebuilt.player.vineHidden).toBe(true);
    expect(rebuilt.player.climbingVine).toBe(false);
    expect(rebuilt.player.vineId).toBeUndefined();
  });

  it('does not include transient projectiles or effects in the area cache', () => {
    const level = makeTestLevel();
    const state = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level,
      areaId: level.mainArea || 'a',
      charId: 'mario',
      settings: structuredClone(DEFAULT_SETTINGS),
    });
    state.spawners.push({ kind: 'bulletStart', x: 320, y: 0, timer: 0.73 });
    const cached = captureAreaRuntime(state);
    expect(cached.spawners[0]).toEqual({ kind: 'bulletStart', x: 320, y: 0, timer: 0.73 });
    expect(cached).not.toHaveProperty('projectiles');
    expect(cached).not.toHaveProperty('effects');
    expect(cached).not.toHaveProperty('player');
    expect(cached).not.toHaveProperty('sceneryAnimation');
  });
});


function makeTestLevel(): ParsedLevel {
  const grid = Array.from({ length: 15 }, () =>
    Array.from({ length: 20 }, (_, col) => ({ token: '0', mods: { _col: col } as TokenModifiers & { _col: number } }))
  );
  grid[5][1] = { token: 'playerStart', mods: { _col: 1 } as TokenModifiers & { _col: number } };
  grid[5][4] = { token: 'enemyGoomba', mods: { _col: 4 } as TokenModifiers & { _col: number } };
  return {
    id: '1-1',
    time: 400,
    mainArea: 'a',
    hwArea: 'a',
    lockedCp: false,
    areas: [{ id: 'a', type: 'normal', music: '', width: 20, height: 15, grid }],
  };
}
