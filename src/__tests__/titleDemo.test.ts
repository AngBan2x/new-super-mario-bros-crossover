/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../data/catalog';
import {
  createInitialAs3MenuRuntime,
  handleAs3MenuKeyDown,
  stepAs3MenuTimers,
} from '../engine/as3Menus';
import { buildGameStateFromParsedLevel } from '../engine/levels';
import { DEFAULT_KEY_MAPPINGS } from '../engine/menuState';
import {
  createCharacterSequencer,
  createTitleDemoRuntime,
  stepCharacterSequencer,
  stepTitleDemoSimulation,
  TITLE_GUEST_SPECS,
} from '../engine/titleDemo';
import { ParsedLevel } from '../types';

function makeFlatTestLevel(): ParsedLevel {
  const rows = 15;
  const cols = 180;
  const grid = Array.from({ length: rows }, (_, r) => {
    const rowItems = [];
    for (let c = 0; c < cols; c++) {
      if (r >= 13 && !(c >= 86 && c <= 87)) {
        rowItems.push({ token: 'groundNormal', mods: { _col: c } });
      }
    }
    return rowItems;
  });
  return {
    id: '1-1',
    time: 400,
    mainArea: 'a',
    hwArea: 'a',
    lockedCp: false,
    areas: [
      {
        id: 'a',
        type: 'normal',
        music: 'normal',
        width: cols,
        height: rows,
        grid,
      },
    ],
  } as unknown as ParsedLevel;
}

describe('Wave 2: Boot Logo, Disclaimer & TitleLevel 10-Hero Demo Parity', () => {
  it('gates boot_logo advancement on asset readiness and follows AS3 2800ms -> 4290ms intro cadence', () => {
    const rt = createInitialAs3MenuRuntime(0);
    const onNavigate = vi.fn();
    const stubCtx = {
      onNavigate,
      keyMappings: DEFAULT_KEY_MAPPINGS,
    } as unknown as Parameters<typeof stepAs3MenuTimers>[2];

    // Held while assets not yet loaded
    stepAs3MenuTimers(rt, 'boot_logo', stubCtx, 5000, false);
    expect(rt.bootElapsedMs).toBe(0);
    expect(onNavigate).not.toHaveBeenCalled();

    // Advances once ready
    stepAs3MenuTimers(rt, 'boot_logo', stubCtx, 2800, true);
    expect(onNavigate).toHaveBeenCalledWith('disclaimer');

    stepAs3MenuTimers(rt, 'disclaimer', stubCtx, 4100, true);
    expect(onNavigate).toHaveBeenCalledTimes(1);
    stepAs3MenuTimers(rt, 'disclaimer', stubCtx, 200, true);
    expect(onNavigate).toHaveBeenCalledWith('title');

    // Immediate skip from disclaimer via keyboard
    const skipNav = vi.fn();
    handleAs3MenuKeyDown(
      rt,
      'disclaimer',
      'Space',
      { onNavigate: skipNav, keyMappings: DEFAULT_KEY_MAPPINGS } as unknown as Parameters<typeof handleAs3MenuKeyDown>[3],
      100
    );
    expect(skipNav).toHaveBeenCalledWith('title');
  });

  it('defines all 9 AS3 STATIC_DATA_DCT guest specs and cascades zero-delay CharacterSequencer actions', () => {
    expect(TITLE_GUEST_SPECS.map((g) => g.charId)).toEqual([
      'bass',
      'bill',
      'link',
      'luigi',
      'megaman',
      'ryu',
      'samus',
      'simon',
      'sophia',
    ]);

    const seq = createCharacterSequencer([
      [1, 'pressLftBtn'],
      [0, 'pressUpBtn'],
      [10, 'relLftBtn'],
    ]);
    const in1 = stepCharacterSequencer(seq, 1);
    expect(in1.left).toBe(true);
    expect(in1.up).toBe(true);
    expect(seq.finished).toBe(false);

    stepCharacterSequencer(seq, 10);
    expect(seq.finished).toBe(true);
  });

  it('waits 5000ms before moving lead Mario at <=110px/s and activates Mega Man sequencer at x=567', () => {
    const level = makeFlatTestLevel();
    const state = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level,
      areaId: 'a',
      charId: 'mario',
      settings: DEFAULT_SETTINGS,
    });
    state.mode = 'title';
    const runtime = createTitleDemoRuntime(state, DEFAULT_SETTINGS);
    const startX = state.player.x;

    // First 4 seconds: Mario stands still
    for (let i = 0; i < 240; i++) {
      stepTitleDemoSimulation(state, runtime, DEFAULT_SETTINGS, 1 / 60, false);
    }
    expect(state.player.x).toBe(startX);
    expect(state.player.vx).toBe(0);

    // Mega Man is spawned paused on stage before camera reaches activateX=567
    const megamanRuntime = runtime.guests.find((g) => g.spec.charId === 'megaman');
    expect(megamanRuntime).toBeDefined();
    expect(megamanRuntime?.activated).toBe(false);

    // Advance 3 more seconds (1s remaining wait + 2s running at 110px/s -> past cameraX=35 -> x+532>567)
    for (let i = 0; i < 180; i++) {
      stepTitleDemoSimulation(state, runtime, DEFAULT_SETTINGS, 1 / 60, false);
    }
    expect(state.player.x).toBeGreaterThan(startX + 180);
    expect(Math.abs(state.player.vx)).toBeLessThanOrEqual(110.01);
    expect(megamanRuntime?.activated).toBe(true);
  });
});
