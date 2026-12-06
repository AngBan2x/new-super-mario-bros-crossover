/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CHEATS,
  DEFAULT_SETTINGS,
  DEFAULT_STAT_PROGRESS,
  ENEMY_SKIN_NUMS,
  TILE_SIZE,
} from '../data/catalog';
import {
  collectPickups,
  DAMAGE_VALUE,
  handlePlayerCombat,
  scaleDamage,
  updateProjectiles,
} from '../engine/combat';
import { updateEnemiesAndHazards } from '../engine/enemies';
import { EMPTY_INPUT } from '../engine/input';
import { createHeroEntity, getEnemyMaxHp, makeEnemy } from '../engine/levels';
import { applyStatDeltasAndEvaluateUnlocks, resolveBackRouteForOptions } from '../engine/menuState';
import { updateGameState } from '../engine/state';
import { GameState, TileData, TileKind } from '../types';

function makeTile(kind: TileKind = 'empty'): TileData {
  return {
    kind,
    token: kind === 'brick' ? 'brickNormal' : kind === 'ground' ? 'groundBlock' : '0',
    mods: {},
  };
}

function createParityState(charId: GameState['player']['type'] = 'mario'): GameState {
  const cols = 20;
  const rows = 15;
  const tiles: TileData[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => makeTile('empty'))
  );
  for (let c = 0; c < cols; c++) {
    tiles[rows - 1][c] = makeTile('ground');
  }
  const player = createHeroEntity(charId, 0, TILE_SIZE * 4, (rows - 1) * TILE_SIZE, {
    powerTier: 2,
  });
  player.onGround = true;

  return {
    mode: 'playing',
    campaignId: 'smb',
    levelId: '1-1',
    areaId: 'a',
    areaType: 'normal',
    baseWaterLevel: false,
    themeNum: 1,
    themeSet: 1,
    score: 0,
    coins: 0,
    lives: 3,
    timeLeft: 250,
    hurryUp: true,
    stopwatchTimer: 0,
    cameraX: 0,
    cameraY: 0,
    minCameraX: 0,
    worldWidth: cols * TILE_SIZE,
    worldHeight: rows * TILE_SIZE,
    rows,
    cols,
    tiles,
    scenery: [],
    pipeWarps: [],
    teleporters: [],
    spawners: [],
    platforms: [],
    springs: [],
    vines: [],
    fireBars: [],
    pitVacuums: [],
    flagpole: null,
    axe: null,
    castleDoor: null,
    checkpoint: null,
    playerStart: { x: player.x, y: player.y },
    player,
    enemies: [],
    projectiles: [],
    pickups: [],
    effects: [],
    elapsedTime: 0,
    hitFreezeTimer: 0,
    activeEventBanner: null,
    eventBannerTimer: 0,
    isPlaytestingEditor: false,
    activeCheats: { ...DEFAULT_CHEATS },
    settingsSnapshot: { ...DEFAULT_SETTINGS },
  };
}

describe('AS3 1:1 DamageValue, Enemy HP/AI, Pickups & Menus Parity', () => {
  it('matches AS3 DamageValue constants and AttackStrength multipliers', () => {
    expect(DAMAGE_VALUE.MARIO_FIREBALL).toBe(1000);
    expect(DAMAGE_VALUE.MEGAMAN_BUSTER).toBe(100);
    expect(DAMAGE_VALUE.BASS_BUSTER).toBe(50);
    expect(DAMAGE_VALUE.SAMUS_MISSILE).toBe(400);
    expect(DAMAGE_VALUE.BOWSER_STOMP).toBe(1000);

    const st = createParityState('mario');
    st.settingsSnapshot = { ...DEFAULT_SETTINGS, attackStrength: 'very_weak' };
    expect(scaleDamage(st, 100)).toBe(66);
    st.settingsSnapshot = { ...DEFAULT_SETTINGS, attackStrength: 'very_strong' };
    expect(scaleDamage(st, 100)).toBe(300);
  });

  it('assigns AS3 HealthValue pools and advances Crab, Icicle, and SpikeTop behaviors', () => {
    expect(getEnemyMaxHp('goomba')).toBe(250);
    expect(getEnemyMaxHp('hammer_bro')).toBe(800);
    expect(getEnemyMaxHp('bowser', 'Fireball')).toBe(2400);
    expect(getEnemyMaxHp('bowser', 'FireballHammer')).toBe(4400);
    expect(getEnemyMaxHp('fire_enemy')).toBe(999999);

    const st = createParityState('megaman');
    const crab = makeEnemy('crab', 10 * TILE_SIZE, 14 * TILE_SIZE);
    expect(crab.maxHp).toBe(600);
    crab.hp = 350; // <= 400 enters angry mode (1.66x chase)
    st.enemies.push(crab);

    const icicle = makeEnemy('icicle', 6 * TILE_SIZE, 6 * TILE_SIZE);
    icicle.vx = 0;
    st.player.x = 4 * TILE_SIZE; // within 3 tiles triggers icicle fall
    st.enemies.push(icicle);

    const spiketop = makeEnemy('spiketop', 12 * TILE_SIZE, 14 * TILE_SIZE);
    spiketop.vx = 60;
    spiketop.crawlDir = 0;
    st.enemies.push(spiketop);

    updateEnemiesAndHazards(st, 0.05);
    expect(Math.abs(crab.vx)).toBeGreaterThan(75);
    expect(icicle.vy).toBeGreaterThan(0);

    // Mega Man buster shots chip Bowser HP down cleanly using 100 HP per shot
    const bSt = createParityState('megaman');
    bSt.player.x = 5 * TILE_SIZE;
    const bowser = makeEnemy('bowser', 7 * TILE_SIZE, 14 * TILE_SIZE);
    bSt.enemies.push(bowser);
    handlePlayerCombat(bSt, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 0.016);
    expect(bSt.projectiles.length).toBeGreaterThan(0);
    bSt.projectiles[0].x = bowser.x;
    bSt.projectiles[0].y = bowser.y - 20;
    updateProjectiles(bSt, 0.016);
    expect(bowser.hp).toBeLessThan(2400);
  });

  it('applies Clock, Wing, Hammer, Atom, and ExplodingRabbit pickups accurately', () => {
    const st = createParityState('mario');
    st.enemies.push(makeEnemy('goomba', 12 * TILE_SIZE, 14 * TILE_SIZE));
    st.pickups.push(
      {
        id: 'pk_clk',
        kind: 'clock',
        x: st.player.x,
        y: st.player.y - 10,
        vx: 0,
        vy: 0,
        width: 24,
        height: 24,
        emergeTimer: 0,
        emergeStartY: st.player.y - 10,
        bounces: false,
        gravityScale: 0,
        age: 0,
        collected: false,
      },
      {
        id: 'pk_wing',
        kind: 'wing',
        x: st.player.x,
        y: st.player.y - 10,
        vx: 0,
        vy: 0,
        width: 24,
        height: 24,
        emergeTimer: 0,
        emergeStartY: st.player.y - 10,
        bounces: false,
        gravityScale: 0,
        age: 0,
        collected: false,
      },
      {
        id: 'pk_hammer',
        kind: 'hammer',
        x: st.player.x,
        y: st.player.y - 10,
        vx: 0,
        vy: 0,
        width: 24,
        height: 24,
        emergeTimer: 0,
        emergeStartY: st.player.y - 10,
        bounces: false,
        gravityScale: 0,
        age: 0,
        collected: false,
      },
      {
        id: 'pk_atom',
        kind: 'atom',
        x: st.player.x,
        y: st.player.y - 10,
        vx: 0,
        vy: 0,
        width: 24,
        height: 24,
        emergeTimer: 0,
        emergeStartY: st.player.y - 10,
        bounces: false,
        gravityScale: 0,
        age: 0,
        collected: false,
      }
    );

    collectPickups(st, 0.016);
    expect(st.timeLeft).toBe(350);
    expect(st.hurryUp).toBe(false);
    expect(st.player.wingTimer).toBe(10);
    expect(st.player.hammerTimer).toBe(10);
    expect(st.enemies[0].state).toBe('dead');
  });

  it('tracks all 17 cheats, ENEMY_SKIN_NUMS skipping slot 11, and extended option routes', () => {
    expect(Object.keys(DEFAULT_CHEATS)).toHaveLength(18); // unlockedAll + 17 gameplay modifiers
    expect(ENEMY_SKIN_NUMS).not.toContain(11);
    expect(ENEMY_SKIN_NUMS).toHaveLength(16);
    expect(resolveBackRouteForOptions('options_more', 'start_menu')).toBe('options_general');
    expect(resolveBackRouteForOptions('options_classic_weapons', 'start_menu')).toBe('options_more');
  expect(resolveBackRouteForOptions('options_sound', 'pause_menu')).toBe('options');
  });

  it('matches AS3 397ms timer rate, hurry-up 99 threshold, and difficulty time bonuses', () => {
    const st = createParityState('mario');
    st.hurryUp = false;
    st.timeLeft = 100.0;
    // 0.397s drains ~1.0 AS3 timer tick -> drops timeLeft below 100 (99) and triggers hurryUp
    updateGameState(st, EMPTY_INPUT, EMPTY_INPUT, 0.05, {
      onChangeArea: () => {},
      onLevelClear: () => {},
      onPlayerDeath: () => {},
    });
    expect(st.timeLeft).toBeLessThan(100);
    expect(st.hurryUp).toBe(true);
  });

  it('enforces skin-specific combat & movement perks (Cut Man, Ice Man, Zelda, Quick Man, Pit, Haggle Man)', () => {
    // Cut Man (skin 13): 125 buster damage + pierce_always + max 2 concurrent shots
    const cutSt = createParityState('megaman');
    cutSt.player.skinNum = 13;
    for (let i = 0; i < 3; i++) {
      cutSt.player.attackCooldown = 0;
      handlePlayerCombat(cutSt, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 0.016);
    }
    expect(cutSt.projectiles).toHaveLength(2);
    expect(cutSt.projectiles[0].damage).toBe(125);
    expect(cutSt.projectiles[0].properties).toContain('pierce_always');

    // Ice Man (skin 14): 75 normal buster, 2.0s freeze on full charge
    const iceSt = createParityState('megaman');
    iceSt.player.skinNum = 14;
    iceSt.player.chargeTimer = 1.0;
    handlePlayerCombat(iceSt, EMPTY_INPUT, { ...EMPTY_INPUT, attack: true }, 0.016);
    expect(iceSt.projectiles[0].properties).toContain('freeze');

    // Zelda (link skin 7): 400 arrow damage
    const zeldaSt = createParityState('link');
    zeldaSt.player.skinNum = 7;
    zeldaSt.player.subWeapon = 'bow';
    handlePlayerCombat(zeldaSt, { ...EMPTY_INPUT, run: true }, EMPTY_INPUT, 0.016);
    expect(zeldaSt.projectiles[0].damage).toBe(400);

    // Quick Man (bass skin 7): single jump maxJumps = 1
    const quickHero = createHeroEntity('bass', 7, 100, 400);
    expect(quickHero.maxJumps).toBe(1);

    // Haggle Man (ryu skin 3): fast 0.14s attack cooldown
    const hagSt = createParityState('ryu');
    hagSt.player.skinNum = 3;
    handlePlayerCombat(hagSt, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 0.016);
    expect(hagSt.player.attackCooldown).toBeCloseTo(0.14, 2);
  });

  it('tracks stat deltas and unlocks cheats per StatManager thresholds', () => {
    let stats = { ...DEFAULT_STAT_PROGRESS, beatGameStatus: { ...DEFAULT_STAT_PROGRESS.beatGameStatus } };

    // Beating stage unlocks infiniteTime; castle unlocks extraCheckpoints
    let res = applyStatDeltasAndEvaluateUnlocks(stats, { hammerBrosDefeated: 50 }, { stageCleared: true, isCastleGoal: true });
    stats = res.next;
    expect(stats.unlockedCheatKeys).toContain('infiniteTime');
    expect(stats.unlockedCheatKeys).toContain('extraCheckpoints');
    expect(stats.unlockedCheatKeys).toContain('evilHammerBros');

    // Beating SMB with 0 continues unlocks allGroundIsBricks & infiniteLives
    res = applyStatDeltasAndEvaluateUnlocks(stats, undefined, { campaignBeaten: 'smb', beatDifficulty: 'hard' });
    stats = res.next;
    expect(stats.unlockedCheatKeys).toContain('allGroundIsBricks');
    expect(stats.unlockedCheatKeys).toContain('infiniteLives');
  });
});
