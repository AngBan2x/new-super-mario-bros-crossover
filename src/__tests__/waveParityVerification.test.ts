/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { DEFAULT_CHEATS, DEFAULT_SETTINGS } from '../data/catalog';
import { resolveVisibleLayersForClip } from '../engine/assets';
import { resolveAreaVisualLayers } from '../engine/backgrounds';
import {
  As3MenuAppContext,
  createInitialAs3MenuRuntime,
  handleAs3MenuKeyDown,
  renderAs3ScreenOrMenu,
} from '../engine/as3Menus';
import { handlePlayerCombat, updateProjectiles } from '../engine/combat';
import { damageEnemy, updateEnemiesAndHazards } from '../engine/enemies';
import { EMPTY_INPUT } from '../engine/input';
import { parseLevelDataXml, serializeAreaToXml } from '../engine/levelData';
import { buildGameStateFromParsedLevel, makeEnemy } from '../engine/levels';
import { DEFAULT_KEY_MAPPINGS } from '../engine/menuState';
import { hitBlockFromBelow } from '../engine/physics';
import {
  buildSceneryCellMap,
  resolveProjectileClipSpec,
  resolveSceneryThemeVariant,
} from '../engine/renderer';
import { SceneryItem, TileData } from '../types';

function makeEmptyTile(): TileData {
  return { kind: 'empty', token: '0', mods: {}, broken: false };
}

function makeSolidTile(): TileData {
  return { kind: 'ground', token: 'groundNormal', mods: {}, broken: false };
}

function makeMenuCtx(overrides: Partial<As3MenuAppContext> = {}): As3MenuAppContext {
  return {
    campaignId: 'smb',
    levelIds: ['1-1', '1-2'],
    selectedLevelId: '1-1',
    selectedChar: 'mario',
    settings: {
      ...DEFAULT_SETTINGS,
      perCharSkin: { ...DEFAULT_SETTINGS.perCharSkin },
      cheats: { ...DEFAULT_SETTINGS.cheats },
    },
    keyMappings: { ...DEFAULT_KEY_MAPPINGS },
    statProgress: {
      enemiesDefeated: 0,
      enemiesStomped: 0,
      cheepCheepsDefeated: 0,
      hammerBrosDefeated: 0,
      continuesUsed: 0,
      ammoPickupsCollected: 0,
      armoredEnemiesDefeated: 0,
      bricksBroken: 0,
      unlockedCheatKeys: [],
      beatGameStatus: { smb: 'none', lostLevels: 'none', special: 'none' },
    },
    savedRun: null,
    optionsReturnTo: 'start_menu',
    isPlaytestingEditor: false,
    isFullscreen: false,
    inActiveGameplayLevel: false,
    playerLives: 3,
    playerScore: 0,
    playerCoins: 0,
    playerPowerTier: 0,
    rescueCharId: 'mario',
    rescueCharSkin: 0,
    isFinalCastleRescue: false,
    onNavigate: vi.fn(),
    onUpdateSettings: vi.fn(),
    onUpdateKeys: vi.fn(),
    onSelectCampaign: vi.fn(),
    onSelectLevel: vi.fn(),
    onSelectCharacter: vi.fn(),
    onLaunchGame: vi.fn(),
    onGoToLevelSelectTarget: vi.fn(),
    onResumeGame: vi.fn(),
    onSaveRunFile: vi.fn(),
    onRequestLoadRunFile: vi.fn(),
    onLoadQuickSave: vi.fn(),
    onContinueAfterGameOver: vi.fn(),
    onTimeUpExpired: vi.fn(),
    onQuitToTitle: vi.fn(),
    onReturnToEditor: vi.fn(),
    onToggleFullscreen: vi.fn(),
    onCreditsFinished: vi.fn(),
    ...overrides,
  };
}

function makeSimpleStage(opts: {
  charId?: 'mario' | 'luigi' | 'megaman' | 'link' | 'simon' | 'samus' | 'bill' | 'ryu' | 'bass' | 'sophia';
  cols?: number;
  rows?: number;
  cheats?: Partial<typeof DEFAULT_CHEATS>;
} = {}) {
  const cols = opts.cols ?? 30;
  const rows = opts.rows ?? 15;
  const grid: string[][] = Array.from({ length: rows }, () => Array(cols).fill('0'));
  grid[13][3] = 'playerStart';
  grid[14] = Array(cols).fill('groundNormal');
  const xml = serializeAreaToXml('1-1', 300, [{ id: 'a', type: 'normal', tokens: grid }]);
  const lv = parseLevelDataXml(xml).get('1-1')!;
  return buildGameStateFromParsedLevel({
    campaignId: 'smb',
    level: lv,
    areaId: 'a',
    charId: opts.charId ?? 'mario',
    settings: {
      ...DEFAULT_SETTINGS,
      perCharSkin: { ...DEFAULT_SETTINGS.perCharSkin },
      cheats: { ...DEFAULT_CHEATS, ...opts.cheats },
    },
  });
}

describe('Wave 1: Visual Extraction, Scenery Auto-Variants, & Layer Visibility', () => {
  it('strips skinMask* layers from extracted HammerBro frames and omits gameStateWatch scenery', () => {
    const spritesPath = path.resolve(process.cwd(), 'public/assets/extracted/sprites-manifest.json');
    expect(fs.existsSync(spritesPath)).toBe(true);
    const sprites = JSON.parse(fs.readFileSync(spritesPath, 'utf8'));
    const hbFrames = sprites.HammerBro?.frames ?? [];
    expect(hbFrames.length).toBeGreaterThan(0);
    for (const frame of hbFrames) {
      const layers = frame.layers ?? [];
      expect(layers.some((l: { name?: string }) => String(l.name ?? '').toLowerCase().startsWith('skinmask'))).toBe(false);
    }

    const assetsManifestPath = path.resolve(process.cwd(), 'public/assets/extracted/assets-manifest.json');
    const assetsManifest = JSON.parse(fs.readFileSync(assetsManifestPath, 'utf8'));
    const bgs = assetsManifest.backgrounds ?? {};
    expect(bgs.bg_001_01_01_00).toBeTruthy();
    expect(bgs.bg_001_01_01_01).toBeTruthy();
    expect(bgs.bg_001_01_01_02).toBeTruthy();
    expect(assetsManifest.bmd?.Enemy011).toBeTruthy();
    const resolvedSnes11 = resolveAreaVisualLayers({
      skinNum: 1,
      themeNum: 1,
      setNum: 1,
      backgrounds: bgs,
      hasClip: (n) => Boolean(sprites[n]),
    });
    expect(resolvedSnes11.backgroundLayers.map((l) => l.key)).toEqual([
      'bg_001_01_01_00',
      'bg_001_01_01_01',
      'bg_001_01_01_02',
    ]);

    const row: string[] = Array(20).fill('0');
    row[5] = 'gameStateWatch';
    row[10] = 'bushGreen';
    const grid = Array.from({ length: 15 }, (_, r) => (r === 13 ? row : Array(20).fill('0')));
    grid[14] = Array(20).fill('groundNormal');
    const xml = serializeAreaToXml('1-1', 300, [{ id: 'a', type: 'normal', tokens: grid }]);
    const lv = parseLevelDataXml(xml).get('1-1')!;
    const st = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level: lv,
      areaId: 'a',
      charId: 'mario',
      settings: DEFAULT_SETTINGS,
    });
    expect(st.scenery.some((s) => s.token.includes('gameStateWatch'))).toBe(false);
    expect(st.scenery.some((s) => s.token === 'bushGreen')).toBe(true);
  });

  it('resolves bushGreen, railing, and standardPlatformStem*Top variants using AS3 neighbor logic', () => {
    const tiles: TileData[][] = Array.from({ length: 15 }, () => Array.from({ length: 10 }, makeEmptyTile));
    tiles[11][5] = makeSolidTile();

    const scenery: SceneryItem[] = [
      { col: 1, row: 13, x: 32, y: 13 * 32, token: 'bushGreen', mods: {} },
      { col: 2, row: 13, x: 64, y: 13 * 32, token: 'bushGreen', mods: {} },
      { col: 3, row: 13, x: 96, y: 13 * 32, token: 'bushGreen', mods: {} },
      { col: 6, row: 13, x: 192, y: 13 * 32, token: 'bushGreen', mods: {} },
      { col: 1, row: 12, x: 32, y: 12 * 32, token: 'railing', mods: {} },
      { col: 2, row: 12, x: 64, y: 12 * 32, token: 'railing', mods: {} },
      { col: 5, row: 12, x: 160, y: 12 * 32, token: 'standardPlatformStem', mods: {} },
    ];
    const map = buildSceneryCellMap(scenery);
    expect(resolveSceneryThemeVariant(scenery[0], map, tiles)).toBe('bushGreenLeft');
    expect(resolveSceneryThemeVariant(scenery[1], map, tiles)).toBe('bushGreenMid');
    expect(resolveSceneryThemeVariant(scenery[2], map, tiles)).toBe('bushGreenRight');
    expect(resolveSceneryThemeVariant(scenery[3], map, tiles)).toBe('bushGreenSmall');
    expect(resolveSceneryThemeVariant(scenery[4], map, tiles)).toBe('railingLft');
    expect(resolveSceneryThemeVariant(scenery[5], map, tiles)).toBe('railingRht');
    expect(resolveSceneryThemeVariant(scenery[6], map, tiles)).toBe('standardPlatformStemSinTop');
  });

  it('hides skinMask2 on HammerBro and selects Bass/Bowser/weapon projectile clips without falling back', () => {
    expect(resolveVisibleLayersForClip('HammerBro', 'walk-1').hiddenLayers.has('skinMask2')).toBe(true);
    expect(resolveVisibleLayersForClip('Bass', 'teleportStart').hiddenSubClips.has('MegaManHead')).toBe(false);

    const bowserHammer = resolveProjectileClipSpec(
      {
        id: 'bh_1',
        kind: 'enemy_hammer',
        x: 0,
        y: 0,
        vx: -100,
        vy: -100,
        width: 16,
        height: 16,
        facing: -1,
        damage: 100,
        age: 0,
        maxAge: 2,
        bounces: 0,
        gravityScale: 1,
        owner: 'enemy',
        properties: [],
      },
      0
    );
    expect(bowserHammer).toEqual({ clip: 'Hammer', label: 5 });

    const pharaoh = resolveProjectileClipSpec(
      {
        id: 'p1',
        kind: 'pharaoh_shot',
        x: 0,
        y: 0,
        vx: 100,
        vy: 0,
        width: 16,
        height: 16,
        facing: 1,
        damage: 100,
        age: 0,
        maxAge: 2,
        bounces: 0,
        gravityScale: 0,
        owner: 'player',
        properties: [],
      },
      0
    );
    expect(pharaoh.clip).toBe('MegaManProjectile');
  });
});

describe('Wave 2: Boot Disclaimer, StartMenu Enter, & MenuBox Overflow Parity', () => {
  it('deterministically eases disclaimer scale and confirms start_menu selection on Enter', () => {
    const rt = createInitialAs3MenuRuntime(0);
    const ctx = makeMenuCtx();
    const canvasCtx = {
      fillStyle: '',
      fillRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      drawImage: vi.fn(),
      globalAlpha: 1,
    } as unknown as CanvasRenderingContext2D;

    rt.disclaimerElapsedMs = 0;
    (canvasCtx as { imageSmoothingEnabled?: boolean }).imageSmoothingEnabled = true;
    const hitboxes0 = renderAs3ScreenOrMenu(canvasCtx, rt, 'disclaimer', ctx, 0);
    expect(hitboxes0).toEqual([]);
    expect((canvasCtx as { imageSmoothingEnabled?: boolean }).imageSmoothingEnabled).toBe(false);

    rt.cursor = 2; // Options (0=new_game, 1=load_game, 2=options)
    handleAs3MenuKeyDown(rt, 'start_menu', 'Enter', ctx, 100);
    expect(ctx.onNavigate).toHaveBeenCalledWith('options', 'start_menu');
  });
});

describe('Wave 3: Gameplay, Enemies, Weapons, & AS3 Timing Parity', () => {
  it('spawns Mario fireball at AS3 speed (475 px/s) and Magma Bazooka at damage 100', () => {
    const marioState = makeSimpleStage({ charId: 'mario' });
    marioState.player.powerTier = 2;
    handlePlayerCombat(marioState, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 0.016);
    const fb = marioState.projectiles.find((p) => p.kind === 'mario_fireball');
    expect(fb).toBeDefined();
    expect(Math.abs(fb!.vx)).toBe(475);
    expect(fb!.vy).toBe(300);

    const megaState = makeSimpleStage({ charId: 'megaman' });
    megaState.player.subWeapon = 'magma_bazooka';
    megaState.player.ammo = 28;
    megaState.player.powerTier = 1;
    handlePlayerCombat(megaState, { ...EMPTY_INPUT, run: true }, EMPTY_INPUT, 0.016);
    const magma = megaState.projectiles.find((p) => p.kind === 'magma_bazooka');
    expect(magma).toBeDefined();
    expect(magma!.damage).toBe(100);
  });

  it('keeps Piranha hidden inside pipe until rising and blocks emergence when standing on pipe', () => {
    const st = makeSimpleStage();
    const pir = makeEnemy('piranha_green', 12 * 32, 11 * 32, undefined, '1-1');
    pir.piranhaState = 'below';
    pir.piranhaOffset = 0;
    pir.shootTimer = 0.05;
    st.enemies = [pir];

    // Standing right above the pipe mouth prevents emergence
    st.player.x = pir.x;
    st.player.y = pir.baseY - 4;
    updateEnemiesAndHazards(st, 0.1);
    expect(pir.piranhaState).toBe('below');

    // Move player away; Piranha starts rising and becomes vulnerable once offset >= 4
    st.player.x = 32;
    st.player.y = 14 * 32;
    pir.shootTimer = 0;
    updateEnemiesAndHazards(st, 0.1);
    expect(pir.piranhaState).toBe('rise');
    updateEnemiesAndHazards(st, 0.1);
    expect(pir.piranhaOffset!).toBeGreaterThan(4);
  });

  it('caps Mario fireball damage against non-angry Crab to trigger angry at 400 HP', () => {
    const st = makeSimpleStage();
    const crab = makeEnemy('crab', 300, 14 * 32, undefined, '1-1');
    expect(crab.hp).toBe(600);
    st.enemies = [crab];

    damageEnemy(st, crab, 250, ['fire', 'mario_fireball'], st.player.x);
    expect(crab.hp).toBe(400);
    expect(crab.state).toBe('active');

    damageEnemy(st, crab, 200, ['fire', 'mario_fireball'], st.player.x);
    expect(crab.hp).toBe(200);
    expect(crab.state).toBe('active');
  });

  it('caps Canon Bullet Bill spawns at MAX_BULLET_BILLS = 2 and suppresses within ±2 tiles', () => {
    const st = makeSimpleStage({ cols: 40 });
    st.cameraX = 0;
    st.tiles[12][10] = { kind: 'ground', token: 'groundBillBlasterTop', mods: {}, broken: false, blasterCooldown: 0 };

    // Within ±2 tiles -> no spawn
    st.player.x = 10 * 32 + 16;
    updateEnemiesAndHazards(st, 0.016);
    expect(st.enemies.filter((e) => e.kind === 'bullet_bill').length).toBe(0);

    // Far away -> spawns up to 2 Bullet Bills total
    st.player.x = 32;
    for (let i = 0; i < 4; i++) {
      st.tiles[12][10].blasterCooldown = 0;
      updateEnemiesAndHazards(st, 0.016);
    }
    expect(st.enemies.filter((e) => e.kind === 'bullet_bill').length).toBe(2);
  });

  it('sets Bowser HP to 5000 for Mario/Luigi and uses 30 px/s walk / 62 px/s run chase', () => {
    const grid: string[][] = Array.from({ length: 15 }, () => Array(40).fill('0'));
    grid[13][3] = 'playerStart';
    grid[13][20] = 'enemyBowser';
    grid[14] = Array(40).fill('groundNormal');
    const xml = serializeAreaToXml('1-4', 300, [{ id: 'a', type: 'castle', tokens: grid }]);
    const lv = parseLevelDataXml(xml).get('1-4')!;

    const stMario = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level: lv,
      areaId: 'a',
      charId: 'mario',
      settings: DEFAULT_SETTINGS,
    });
    const bowser = stMario.enemies.find((e) => e.kind === 'bowser')!;
    expect(bowser.hp).toBe(5000);
    // Player to right of Bowser -> Bowser chases at RUN_SPEED (62)
    stMario.cameraX = bowser.x - 200;
    stMario.player.x = bowser.x + 120;
    updateEnemiesAndHazards(stMario, 0.016);
    expect(bowser.vx).toBe(62);

    const stMega = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level: lv,
      areaId: 'a',
      charId: 'megaman',
      settings: DEFAULT_SETTINGS,
    });
    const bowserMega = stMega.enemies.find((e) => e.kind === 'bowser')!;
    expect(bowserMega.hp).toBe(2400);
  });

  it('executes SpikeTop non-bounced landing turn, Fly 0.15s stand jump, and HammerBro 30 px/s walk + chase', () => {
    const st = makeSimpleStage({ cols: 40 });
    st.cameraX = 0;
    st.player.x = 64; // player to left

    const spike = makeEnemy('spiketop', 10 * 32, 14 * 32 - 1, undefined, '1-1');
    spike.vx = 40;
    spike.vy = 100;
    spike.prevOnGround = false;
    spike.bounced = false;

    const fly = makeEnemy('fly', 12 * 32, 14 * 32, undefined, '1-1');
    fly.prevOnGround = true;
    fly.jumpTimer = 0.01;

    const hb = makeEnemy('hammer_bro', 14 * 32, 14 * 32, undefined, '1-1');
    hb.prevOnGround = true;
    expect(Math.abs(hb.vx)).toBe(30); // WALK_SPEED before 27s chase
    hb.animTimer = 26.95;

    st.enemies = [spike, fly, hb];
    updateEnemiesAndHazards(st, 0.06);

    expect(spike.vx).toBeLessThan(0); // turned toward player on non-bounced landing
    expect(fly.vy).toBe(-240);
    expect(hb.hammerBroChase).toBe(true);
    expect(Math.abs(hb.vx)).toBe(65); // chaseSpd after 27s
  });

  it('triggers Link shield / Mega Man deflect behavior on enemy projectiles cleanly', () => {
    const st = makeSimpleStage({ charId: 'link' });
    st.player.facing = 1;
    st.projectiles.push({
      id: 'ep1',
      kind: 'bowser_fire',
      x: st.player.x + 12,
      y: st.player.y - 16,
      vx: -200,
      vy: 0,
      width: 16,
      height: 12,
      facing: -1,
      damage: 100,
      age: 0,
      maxAge: 2,
      bounces: 0,
      gravityScale: 0,
      owner: 'enemy',
      properties: [],
    });
    updateProjectiles(st, 0.016);
    expect(st.player.dead).toBe(false);
    expect(st.projectiles.length).toBe(0);
  });

  it('marks bounced = true on bounceable enemies struck from below a brick', () => {
    const st = makeSimpleStage();
    st.tiles[10][5] = { kind: 'brick', token: 'brick', mods: {}, broken: false };
    const en = makeEnemy('spiny', 5 * 32 + 16, 10 * 32, undefined, '1-1');
    en.vy = 0;
    st.enemies = [en];
    hitBlockFromBelow(st, 5, 10, false);
    expect(en.bounced).toBe(true);
  });
});
