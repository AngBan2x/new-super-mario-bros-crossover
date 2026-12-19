/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it, vi } from 'vitest';
import {
  AS3_DISCLAIMER_TEXT,
  CHAR_SELECT_GRID_ORDER,
  DEFAULT_CHEATS,
  DEFAULT_SETTINGS,
} from '../data/catalog';
import { assets, SpriteClipDef } from '../engine/assets';
import { As3MenuAppContext, createInitialAs3MenuRuntime, onAs3RouteChanged } from '../engine/as3Menus';
import { layoutBitmapText } from '../engine/bitmapFont';
import { drawMessageBox9Slice } from '../engine/bitmapUi';
import { EMPTY_INPUT } from '../engine/input';
import { parseLevelDataXml, serializeAreaToXml } from '../engine/levelData';
import { buildGameStateFromParsedLevel } from '../engine/levels';
import {
  advanceKonamiBuffer,
  advanceTitleCamera,
  KONAMI_ACTION_SEQUENCE,
  KONAMI_CODE_SEQUENCE,
  moveCharSelectGrid,
  pickRandomCharacter,
  resolveBackRouteForOptions,
  resolveEffectiveAudioVolumes,
  stepCursor,
  unlockAllCheats,
} from '../engine/menuState';
import { damagePlayer, hitBlockFromBelow } from '../engine/physics';
import { updateGameState } from '../engine/state';
import { handlePlayerCombat } from '../engine/combat';
import { CharacterId } from '../types';

function makeTestAreaXml(): string {
  const rows: string[][] = Array.from({ length: 15 }, () => Array(20).fill('0'));
  rows[10][3] = 'brick';
  rows[13][2] = 'playerStart';
  rows[14] = Array(20).fill('groundNormal');
  return serializeAreaToXml('1-1', 300, [{ id: 'a', type: 'normal', tokens: rows }]);
}

function makeCheatedState(
  cheatOverrides: Partial<typeof DEFAULT_CHEATS>,
  charId: CharacterId = 'mario'
) {
  const map = parseLevelDataXml(makeTestAreaXml());
  const lv = map.get('1-1')!;
  return buildGameStateFromParsedLevel({
    campaignId: 'smb',
    level: lv,
    areaId: 'a',
    charId,
    settings: {
      ...DEFAULT_SETTINGS,
      cheats: { ...DEFAULT_CHEATS, ...cheatOverrides },
    },
  });
}

describe('Boot flow, CharacterSelect 2x6 grid, and Options routing', () => {
  it('matches the AS3 2x6 CharacterSelectBox portrait layout and wraps navigation on all 4 axes', () => {
    expect(CHAR_SELECT_GRID_ORDER).toEqual([
      'mario',
      'luigi',
      'link',
      'samus',
      'simon',
      'map_skin',
      'megaman',
      'bass',
      'bill',
      'ryu',
      'sophia',
      'random',
    ]);

    // Top row wrap left/right
    expect(moveCharSelectGrid(0, 'left')).toBe(5); // Mario -> Map Skin
    expect(moveCharSelectGrid(5, 'right')).toBe(0); // Map Skin -> Mario
    // Vertical switch between row 0 and row 1 preserving column
    expect(moveCharSelectGrid(3, 'down')).toBe(9); // Samus -> Ryu
    expect(moveCharSelectGrid(11, 'up')).toBe(5); // Random -> Map Skin
  });

  it('unlocks all cheats & level select on full Konami code and ignores partial noise', () => {
    let buf: string[] = [];
    // Inject junk key first, then full Konami code
    buf = advanceKonamiBuffer(buf, 'KeyQ', KONAMI_CODE_SEQUENCE).nextBuffer;
    let matched = false;
    for (const code of KONAMI_CODE_SEQUENCE) {
      const res = advanceKonamiBuffer(buf, code, KONAMI_CODE_SEQUENCE);
      buf = res.nextBuffer;
      matched = res.matched;
    }
    expect(matched).toBe(true);
    expect(buf).toEqual([]);

    let actBuf: string[] = [];
    let actMatched = false;
    for (const act of KONAMI_ACTION_SEQUENCE) {
      const res = advanceKonamiBuffer(actBuf, act, KONAMI_ACTION_SEQUENCE);
      actBuf = res.nextBuffer;
      actMatched = res.matched;
    }
    expect(actMatched).toBe(true);

    const unlocked = unlockAllCheats(DEFAULT_CHEATS);
    expect(unlocked.unlockedAll).toBe(true);
    expect(unlocked.levelSelectUnlocked).toBe(true);
  });

  it('returns Options sub-menus cleanly to start_menu, pause_menu, or char_select', () => {
    expect(resolveBackRouteForOptions('options_sound', 'pause_menu')).toBe('options');
    expect(resolveBackRouteForOptions('options', 'pause_menu')).toBe('pause_menu');
    expect(resolveBackRouteForOptions('options', 'start_menu')).toBe('start_menu');
    expect(resolveBackRouteForOptions('options_map_skin', 'char_select')).toBe('char_select');
    expect(resolveBackRouteForOptions('options_map_skin', 'start_menu')).toBe('options_skins');
  });

  it('computes effective SFX & BGM volumes, cursor wrapping, random hero, and TitleLevel camera loop', () => {
    expect(
      resolveEffectiveAudioVolumes({ ...DEFAULT_SETTINGS, sfxEnabled: false, bgmEnabled: true, bgmVolume: 0.6 })
    ).toEqual({ sfx: 0, bgm: 0.6 });

    expect(stepCursor(0, -1, 5)).toBe(4);
    expect(stepCursor(4, 1, 5)).toBe(0);

    const randHero = pickRandomCharacter('mario');
    expect(randHero).not.toBe('mario');

    expect(advanceTitleCamera(100, 2000, 1.0, 50)).toBe(150);
    // Wraps back to 0 when reaching near world end
    expect(advanceTitleCamera(1460, 2000, 1.0, 50)).toBe(0);
  });
});

describe('Cheat modifiers integration', () => {
  it('freezes level countdown when infiniteTime cheat is enabled', () => {
    const st = makeCheatedState({ infiniteTime: true });
    const startTime = st.timeLeft;
    updateGameState(st, EMPTY_INPUT, EMPTY_INPUT, 0.5, {
      onChangeArea: () => {},
      onLevelClear: () => {},
      onPlayerDeath: () => {},
    });
    expect(st.timeLeft).toBe(startTime);
  });

  it('prevents damage when invincible cheat is active and allows Small Mario to break bricks when alwaysBreakBricks is active', () => {
    const st = makeCheatedState({ invincible: true, alwaysBreakBricks: true });
    expect(st.player.powerTier).toBe(0);

    damagePlayer(st, st.player.x + 20);
    expect(st.player.dead).toBe(false);
    expect(st.player.invulnTimer).toBe(0);

    const hit = hitBlockFromBelow(st, 3, 10, Boolean(st.activeCheats?.alwaysBreakBricks));
    expect(hit).toBe(true);
    expect(st.tiles[10][3].broken).toBe(true);
  });

  it('preserves weapon ammo when infiniteAmmo cheat is active', () => {
    const st = makeCheatedState({ infiniteAmmo: true }, 'simon');
    st.player.subWeapon = 'dagger';
    const startAmmo = st.player.ammo;
    handlePlayerCombat(st, { ...EMPTY_INPUT, run: true }, EMPTY_INPUT, 0.016);
    expect(st.player.ammo).toBe(startAmmo);
    expect(st.projectiles.length).toBeGreaterThan(0);
  });
});

describe('AS3 UI, disclaimer, cursor memory, wrapping, and 9-slice MessageBox parity', () => {
  it('matches exact AS3 Disclaimer copy and GameSettings.setDefaults() classicDamageResponse', () => {
    expect(AS3_DISCLAIMER_TEXT).toContain('nonprofit fan game created out of love for retro games');
    expect(AS3_DISCLAIMER_TEXT).toContain('buying their current products.');
    expect(DEFAULT_SETTINGS.classicDamageResponse).toBe('lose_everything');
  });

  it('persists menu cursor positions across options/pause/start menus and resets on title/credits', () => {
    const rt = createInitialAs3MenuRuntime(0);
    const ctx = {} as As3MenuAppContext;

    onAs3RouteChanged(rt, 'start_menu', ctx, 100);
    rt.cursor = 2;
    onAs3RouteChanged(rt, 'options', ctx, 200);
    expect(rt.cursor).toBe(0);
    rt.cursor = 3;
    onAs3RouteChanged(rt, 'options_general', ctx, 300);
    rt.cursor = 4;
    onAs3RouteChanged(rt, 'options', ctx, 400);
    expect(rt.cursor).toBe(3);
    onAs3RouteChanged(rt, 'start_menu', ctx, 500);
    expect(rt.cursor).toBe(2);

    // Credits resets start_menu cursor; title/playing resets pause_menu cursor
    onAs3RouteChanged(rt, 'credits', ctx, 600);
    onAs3RouteChanged(rt, 'start_menu', ctx, 700);
    expect(rt.cursor).toBe(0);

    onAs3RouteChanged(rt, 'pause_menu', ctx, 800);
    rt.cursor = 1;
    onAs3RouteChanged(rt, 'options', ctx, 900);
    onAs3RouteChanged(rt, 'pause_menu', ctx, 1000);
    expect(rt.cursor).toBe(1);
    onAs3RouteChanged(rt, 'playing', ctx, 1100);
    onAs3RouteChanged(rt, 'pause_menu', ctx, 1200);
    expect(rt.cursor).toBe(0);
  });

  it('wraps single unbroken words past textBlockWidth in layoutBitmapText', () => {
    const fontClip: SpriteClipDef = {
      labels: {},
      frames: Array.from({ length: 64 }, (_, i) => ({
        frame: i + 1,
        label: null,
        layers: [{ bmpCid: 127, uv: [0, 0, 8, 8], x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 }],
      })),
    };
    const clipSpy = vi.spyOn(assets, 'getClip').mockReturnValue(fontClip);
    const pngSpy = vi.spyOn(assets, 'getRawInterfacePngSync').mockReturnValue(null);
    try {
      const layout = layoutBitmapText({
        text: 'ABCDEFGHIJKLMNO',
        font: 'menu',
        interfaceSkin: 0,
        multiline: true,
        textBlockWidth: 60,
      });
      const yLines = new Set(layout.glyphs.map((g) => g.y));
      expect(yLines.size).toBeGreaterThan(1);
      expect(layout.glyphs.every((g) => g.x <= 60)).toBe(true);
    } finally {
      clipSpy.mockRestore();
      pngSpy.mockRestore();
    }
  });

  it('crops MessageBoxBackground 9-slice frames tightly while ignoring #6F3198 dividers', () => {
    // 12x12 single cell with opaque 4x4 corner at (0,0) and #6F3198 purple divider pixel at (11,11)
    const width = 12;
    const height = 12;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const i = (y * width + x) * 4;
        data[i] = 255;
        data[i + 1] = 200;
        data[i + 2] = 0;
        data[i + 3] = 255;
      }
    }
    const divIdx = (11 * width + 11) * 4;
    data[divIdx] = 111;
    data[divIdx + 1] = 49;
    data[divIdx + 2] = 152;
    data[divIdx + 3] = 255;

    const msgClip: SpriteClipDef = {
      labels: {},
      frames: Array.from({ length: 9 }, (_, i) => ({
        frame: i + 1,
        label: null,
        layers: [{ bmpCid: 127, uv: [0, 0, 12, 12], x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 }],
      })),
    };
    const drawCalls: Array<[number, number, number, number, number, number, number, number]> = [];
    const mockCtx = {
      imageSmoothingEnabled: true,
      fillStyle: '',
      save: () => {},
      restore: () => {},
      translate: () => {},
      scale: () => {},
      beginPath: () => {},
      rect: () => {},
      clip: () => {},
      fillRect: () => {},
      drawImage: (
        _img: unknown,
        sx: number,
        sy: number,
        sw: number,
        sh: number,
        dx: number,
        dy: number,
        dw: number,
        dh: number
      ) => {
        drawCalls.push([sx, sy, sw, sh, dx, dy, dw, dh]);
      },
    } as unknown as CanvasRenderingContext2D;

    const rawSpy = vi.spyOn(assets, 'getRawInterfacePngSync').mockReturnValue({ width, height, data });
    const sheetSpy = vi.spyOn(assets, 'getStyledSheet').mockReturnValue({} as HTMLCanvasElement);
    const clipSpy = vi.spyOn(assets, 'getClip').mockReturnValue(msgClip);
    try {
      const box = drawMessageBox9Slice(mockCtx, {
        centerX: 256,
        centerY: 240,
        bgWidth: 100,
        bgHeight: 60,
        interfaceSkin: 0,
        gameBoyFilter: false,
      });
      // 4x4 visible bounds scaled *2 => 8px corners/edges (excluding 12x12 padded canvas & #6F3198 divider)
      expect(box.cornerL).toBe(8);
      expect(box.cornerT).toBe(8);
      expect(box.outerW).toBe(116);
      expect(box.outerH).toBe(76);
      expect(drawCalls.length).toBe(8);
      expect(drawCalls.every(([, , sw, sh]) => sw === 4 && sh === 4)).toBe(true);
    } finally {
      rawSpy.mockRestore();
      sheetSpy.mockRestore();
      clipSpy.mockRestore();
    }
  });
});

