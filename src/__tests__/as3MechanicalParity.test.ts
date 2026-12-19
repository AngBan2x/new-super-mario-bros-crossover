import { describe, expect, it } from 'vitest';
import { CHAR_META, DEFAULT_SETTINGS, TILE_SIZE } from '../data/catalog';
import {
  ANIM_DEL_FAST_MS,
  ANIM_DEL_MIN_FAST_MS,
  ANIM_DEL_MODERATE_MS,
  ANIM_DEL_RYU_ATTACK_MS,
  ANIM_DEL_SLOW_MS,
  ANIM_DEL_SLOWEST_MS,
  ANIM_DEL_VERY_SLOW_MS,
  getCharacterWalkDelayMs,
  getCoinAnimIndex,
  getFireFlowerAnimIndex,
  getKoopaShellFeetLabel,
  getRyuAttackStepSuffix,
  getStarAnimIndex,
} from '../engine/animTiming';
import { applyPickupToHero, collectPickups, handlePlayerCombat } from '../engine/combat';
import { updateEnemiesAndHazards } from '../engine/enemies';
import { InputSnapshot } from '../engine/input';
import { createHeroEntity, makeEnemy } from '../engine/levels';
import {
  damagePlayer,
  hitBlockFromBelow,
  resolveBlockPickupKind,
  updatePlayerPhysics,
} from '../engine/physics';
import { hasCharUpgrade } from '../engine/upgrades';
import { CharacterId, GameState, TileData, TileKind } from '../types';

const NOOP_CALLBACKS = {
  onChangeArea: () => {},
  onLevelClear: () => {},
  onPlayerDeath: () => {},
};

function emptyInput(overrides: Partial<InputSnapshot> = {}): InputSnapshot {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    attack: false,
    run: false,
    start: false,
    select: false,
    ...overrides,
  };
}

function makeTile(kind: TileKind = 'empty', extra: Partial<TileData> = {}): TileData {
  return {
    kind,
    token: kind === 'brick' ? 'brickNormal' : kind === 'qblock' ? 'itemBlock' : kind === 'ground' ? 'groundBlock' : '0',
    mods: {},
    ...extra,
  };
}

function createTestState(
  charId: CharacterId = 'mario',
  cols = 20,
  rows = 15,
  powerTier: 0 | 1 | 2 = 0
): GameState {
  const tiles: TileData[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => makeTile('empty'))
  );
  for (let c = 0; c < cols; c++) {
    tiles[rows - 1][c] = makeTile('ground');
  }

  const player = createHeroEntity(charId, 0, TILE_SIZE * 5 + 16, (rows - 1) * TILE_SIZE, {
    powerTier,
  });
  player.onGround = true;

  return {
    mode: 'playing',
    campaignId: 'smb',
    levelId: '1-1',
    areaId: 'a',
    areaType: 'normal',
    themeNum: 1,
    themeSet: 1,
    score: 0,
    coins: 0,
    lives: 5,
    timeLeft: 400,
    hurryUp: false,
    stopwatchTimer: 0,
    cameraX: 0,
    cameraY: 0,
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
    settingsSnapshot: DEFAULT_SETTINGS,
  } as GameState;
}

describe('Priority 1 — Character physics, water speeds, springs, and Ryu wall jump', () => {
  it('enforces AS3 grounded water cap (90) and off-ground swimming 0.68x for Mario/Luigi while keeping non-Mario walk speeds unscaled', () => {
    const swimMario = createTestState('mario');
    swimMario.areaType = 'water';
    swimMario.player.inWater = true;
    swimMario.player.onGround = false;
    swimMario.player.y = 8 * TILE_SIZE;
    swimMario.tiles[14].fill(makeTile('empty'));
    swimMario.player.vx = CHAR_META.mario.walkSpeed;
    for (let i = 0; i < 60; i++) {
      updatePlayerPhysics(swimMario, emptyInput({ right: true }), emptyInput({ right: true }), 1 / 60, NOOP_CALLBACKS);
    }
    expect(swimMario.player.vx).toBeCloseTo(CHAR_META.mario.walkSpeed * 0.68, 1);

    const groundMario = createTestState('mario');
    groundMario.areaType = 'water';
    groundMario.player.inWater = true;
    groundMario.player.onGround = true;
    groundMario.player.vx = CHAR_META.mario.walkSpeed;
    for (let i = 0; i < 60; i++) {
      updatePlayerPhysics(groundMario, emptyInput({ right: true }), emptyInput({ right: true }), 1 / 60, NOOP_CALLBACKS);
    }
    expect(groundMario.player.vx).toBe(90);

    const linkState = createTestState('link');
    linkState.areaType = 'water';
    linkState.player.inWater = true;
    linkState.player.vx = CHAR_META.link.walkSpeed;
    for (let i = 0; i < 60; i++) {
      updatePlayerPhysics(linkState, emptyInput({ right: true }), emptyInput({ right: true }), 1 / 60, NOOP_CALLBACKS);
    }
    expect(linkState.player.vx).toBeCloseTo(CHAR_META.link.walkSpeed, 1);
  });

  it('restricts 1-tile floor gap crossing to fast-running Mario/Luigi (>220) and sliding MegaMan/Bass', () => {
    // Non-Mario/non-sliding hero falls into 1-tile floor gap
    const linkGap = createTestState('link');
    linkGap.tiles[14][6] = makeTile('empty');
    linkGap.player.x = 6 * TILE_SIZE + TILE_SIZE / 2;
    linkGap.player.y = 14 * TILE_SIZE;
    linkGap.player.vy = 120;
    linkGap.player.vx = 250;
    linkGap.player.onGround = false;
    updatePlayerPhysics(linkGap, emptyInput({ right: true }), emptyInput({ right: true }), 1 / 60, NOOP_CALLBACKS);
    expect(linkGap.player.onGround).toBe(false);
    expect(linkGap.player.y).toBeGreaterThan(14 * TILE_SIZE);

    // Fast-running Mario (>220) crosses the 1-tile gap cleanly
    const marioGap = createTestState('mario');
    marioGap.tiles[14][6] = makeTile('empty');
    marioGap.player.x = 6 * TILE_SIZE + TILE_SIZE / 2;
    marioGap.player.y = 14 * TILE_SIZE;
    marioGap.player.vy = 120;
    marioGap.player.vx = 240;
    marioGap.player.onGround = false;
    updatePlayerPhysics(marioGap, emptyInput({ right: true, run: true }), emptyInput({ right: true, run: true }), 1 / 60, NOOP_CALLBACKS);
    expect(marioGap.player.onGround).toBe(true);
    expect(marioGap.player.y).toBe(14 * TILE_SIZE);

    // Sliding Mega Man crosses 1-tile gap when vx >= 150
    const mmGap = createTestState('megaman');
    mmGap.tiles[14][6] = makeTile('empty');
    mmGap.player.x = 6 * TILE_SIZE + TILE_SIZE / 2;
    mmGap.player.y = 14 * TILE_SIZE;
    mmGap.player.vy = 120;
    mmGap.player.vx = 200;
    mmGap.player.slideTimer = 0.25;
    mmGap.player.onGround = false;
    updatePlayerPhysics(mmGap, emptyInput({ right: true }), emptyInput({ right: true }), 1 / 60, NOOP_CALLBACKS);
    expect(mmGap.player.onGround).toBe(true);
    expect(mmGap.player.y).toBe(14 * TILE_SIZE);
  });

  it('launches characters off Red/Green springs using AS3 base 500/1000 powers', () => {
    const state = createTestState('link');
    state.springs.push({
      id: 'spr_green',
      x: state.player.x,
      y: state.player.y,
      width: 24,
      height: 28,
      kind: 'green',
      compressTimer: 0,
    });
    state.player.vy = 200;
    state.player.y = state.player.y - 12;
    state.player.onGround = false;

    const heldJump = emptyInput({ jump: true });
    for (let i = 0; i < 6; i++) {
      updatePlayerPhysics(state, heldJump, heldJump, 1 / 60, NOOP_CALLBACKS);
    }

    expect(state.player.vy).toBeLessThanOrEqual(-850);
  });

  it('allows Ryu to wall-jump off a solid wall and detach via Down + Jump', () => {
    const state = createTestState('ryu');
    state.tiles[12][6] = makeTile('hard');
    state.tiles[13][6] = makeTile('hard');
    state.player.onGround = false;
    state.player.wallClinging = true;
    state.player.wallSide = 1;
    state.player.x = 6 * TILE_SIZE - state.player.width / 2;
    state.player.y = 13 * TILE_SIZE;
    state.player.vy = 0;

    // Pressing away + jump kicks horizontally off the wall
    updatePlayerPhysics(state, emptyInput({ left: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(state.player.wallClinging).toBe(false);
    expect(state.player.vx).toBeLessThan(0);
    expect(state.player.vy).toBeLessThan(0);

    // Re-attach and detach cleanly via Down + Jump without upward wall kick
    state.player.wallClinging = true;
    state.player.wallSide = 1;
    state.player.vy = 0;
    updatePlayerPhysics(state, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(state.player.wallClinging).toBe(false);
    expect(state.player.vy).toBeGreaterThanOrEqual(0);
  });
});

describe('Priority 2 — StatManager pools, stored mushrooms, upgrades, and weapon costs', () => {
  it('skips Mushroom base for Bill in Modern mode and awards Bill upgrades directly', () => {
    const bill = createHeroEntity('bill', 0, 100, 100);
    expect(resolveBlockPickupKind('Mushroom', bill, false, () => 0)).toBe('UPG_laser');
  });

  it('stores restorable upgrades on lose_some damage and restores them when collecting a Mushroom', () => {
    const state = createTestState('samus', 20, 15, 1);
    state.settingsSnapshot = { ...DEFAULT_SETTINGS, powerupMode: 'modern', damageResponse: 'lose_some' };
    const p = state.player;
    applyPickupToHero(state, 'UPG_variaSuit');
    applyPickupToHero(state, 'UPG_missile');
    expect(hasCharUpgrade(p, 'UPG_variaSuit')).toBe(true);
    expect(hasCharUpgrade(p, 'UPG_missile')).toBe(true);

    // Modern Samus lose_some strips Varia Suit into storedUpgrades but keeps neverLose Missile
    p.invulnTimer = 0;
    damagePlayer(state, p.x + 24);
    expect(hasCharUpgrade(p, 'UPG_variaSuit')).toBe(false);
    expect(hasCharUpgrade(p, 'UPG_missile')).toBe(true);
    expect(p.storedUpgrades).toContain('UPG_variaSuit');

    // Spawning Mushroom pops storedUpgrades onto the spawned pickup and restores Varia Suit on collect
    state.tiles[10][6] = makeTile('qblock', { item: 'Mushroom', coinsLeft: 1 });
    hitBlockFromBelow(state, 6, 10, false);
    const spawned = state.pickups[0];
    expect(spawned?.kind).toBe('mushroom');
    expect(spawned?.storedUpgrades).toContain('UPG_variaSuit');

    applyPickupToHero(state, spawned.kind, undefined, spawned);
    expect(hasCharUpgrade(p, 'UPG_variaSuit')).toBe(true);
  });

  it('gives Samus FireBar immunity with UPG_variaSuit (Samus.as:1141)', () => {
    const state = createTestState('samus', 20, 15, 1);
    applyPickupToHero(state, 'UPG_variaSuit');
    state.fireBars.push({
      id: 'fb_1',
      x: state.player.x,
      y: state.player.y - 14,
      angle: Math.PI / 2,
      speed: 0,
      length: 4,
    });
    const prevUpgrades = [...state.player.upgrades];

    updateEnemiesAndHazards(state, 1 / 60);

    expect(state.player.dead).toBe(false);
    expect(state.player.invulnTimer).toBe(0);
    expect(state.player.upgrades).toEqual(prevUpgrades);
  });

  it('applies Link Red Ring sword beam even below full HP and Link Quiver/BombBag maxAmmo = 40', () => {
    const state = createTestState('link', 20, 15, 1);
    const p = state.player;
    p.hp = 1;
    p.maxHp = 2;
    applyPickupToHero(state, 'UPG_redRing');
    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
    expect(state.projectiles.some((pr) => pr.kind === 'sword_beam')).toBe(true);

    applyPickupToHero(state, 'UPG_quiver');
    expect(p.maxAmmo).toBe(40);
    expect(p.ammo).toBe(38);
  });

  it('applies MegaMan Energy Balancer to the lowest non-full weapon bar (StatManager / MegaManBase)', () => {
    const state = createTestState('megaman', 20, 15, 1);
    const p = state.player;
    applyPickupToHero(state, 'UPG_metalBlade');
    applyPickupToHero(state, 'UPG_pharaohShot');
    p.subWeapon = 'metal_blade';
    p.weaponEnergy.metal_blade = 112;
    p.weaponEnergy.pharaoh_shot = 40;
    applyPickupToHero(state, 'UPG_energyBalancer');
    applyPickupToHero(state, 'REG_weaponEnergySmall');
    expect(p.weaponEnergy.pharaoh_shot).toBe(48);
  });

  it('applies Ryu sword extension melee reach (75px) and Jump Slash ninjitsu cost', () => {
    const state = createTestState('ryu', 20, 15, 1);
    const p = state.player;
    p.facing = 1;
    p.ammo = 20;
    applyPickupToHero(state, 'UPG_jumpSlash');
    applyPickupToHero(state, 'UPG_swordExtension');

    // Grounded extended sword reaches 8 + 75 = 83px ahead (default is 48px)
    const farGoomba = makeEnemy('goomba', p.x + 70, p.y);
    farGoomba.vx = 0;
    state.enemies.push(farGoomba);
    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
    expect(farGoomba.state).toBe('dead');

    // Airborne jump slash spends 5 ninjitsu ammo
    p.onGround = false;
    p.attackCooldown = 0;
    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
    expect(p.ammo).toBe(15);
  });
});

describe('Priority 3 — Koopa/Beetle shells, wake stages, streaks, enemy turnaround, and pickups', () => {
  it('enforces 360px/s ground and 190px/s air shell kick speed + 0.25s NO_HIT_SHELL_TMR', () => {
    const state = createTestState('mario');
    const koopa = makeEnemy('koopa_green', state.player.x + 12, state.player.y);
    koopa.state = 'shell';
    koopa.stateTimer = 4.95;
    koopa.shellStage = 1;
    state.enemies.push(koopa);

    // Kick on ground -> 360px/s, kick score 400, noHitShellTimer 0.25s
    updateEnemiesAndHazards(state, 1 / 60);
    expect(koopa.state).toBe('sliding_shell');
    expect(Math.abs(koopa.vx)).toBe(360);
    expect(state.score).toBe(400);
    expect(koopa.noHitShellTimer).toBeCloseTo(0.25 - 0, 1);

    // During NO_HIT_SHELL_TMR (< 0.25s), overlapping player does not take damage or re-stop shell
    state.player.x = koopa.x;
    updateEnemiesAndHazards(state, 1 / 60);
    expect(state.player.dead).toBe(false);
    expect(koopa.state).toBe('sliding_shell');

    // Airborne shell drops to KICK_SPEED_AIR = 190px/s
    koopa.y -= 64;
    koopa.vy = 20;
    updateEnemiesAndHazards(state, 1 / 60);
    expect(Math.abs(koopa.vx)).toBe(190);
  });

  it('awards 500/1000 shell kick points by wake stage and 500..8000 + 1UP on continuous shell kills', () => {
    const state = createTestState('mario');
    const shell = makeEnemy('koopa_green', 8 * TILE_SIZE, 14 * TILE_SIZE);
    shell.state = 'shell';
    shell.stateTimer = 0.2;
    shell.shellStage = 3;
    state.player.x = shell.x - 10;
    state.player.y = shell.y;

    // Spawn 8 goombas lined up to the right of the shell
    state.enemies.push(shell);
    for (let k = 0; k < 8; k++) {
      const g = makeEnemy('goomba', shell.x + 28 + k * 4, shell.y);
      g.vx = 0;
      state.enemies.push(g);
    }

    const startLives = state.lives;
    updateEnemiesAndHazards(state, 1 / 60);
    // Stage 3 kick score = 1000
    expect(state.score).toBe(1000);

    // Advance shell through all 8 stacked goombas
    for (let step = 0; step < 5; step++) {
      updateEnemiesAndHazards(state, 1 / 60);
    }
    // 1000 (kick) + 500 + 800 + 1000 + 2000 + 4000 + 5000 + 8000 = 22300, plus 1UP on 8th kill
    expect(state.score).toBe(22300);
    expect(state.lives).toBe(startLives + 1);
  });

  it('reverses active grounded walkers when bumping each other', () => {
    const state = createTestState('mario');
    const leftGoomba = makeEnemy('goomba', 10 * TILE_SIZE, 14 * TILE_SIZE);
    const rightGoomba = makeEnemy('goomba', 10 * TILE_SIZE + 12, 14 * TILE_SIZE);
    leftGoomba.vx = 65;
    rightGoomba.vx = -65;
    state.enemies.push(leftGoomba, rightGoomba);

    updateEnemiesAndHazards(state, 1 / 60);

    expect(leftGoomba.vx).toBeLessThan(0);
    expect(rightGoomba.vx).toBeGreaterThan(0);
  });

  it('uses AS3 Mushroom gravity (1500 up / 5000 fall, max 340) and flips bounced pickup left of block center', () => {
    const state = createTestState('mario');
    state.player.x = 64;
    state.tiles[10][6] = makeTile('qblock', { item: 'Coin', coinsLeft: 1 });
    state.pickups.push({
      id: 'pk_test',
      kind: 'mushroom',
      x: 6 * TILE_SIZE + 6,
      y: 10 * TILE_SIZE,
      vx: 100,
      vy: 0,
      width: 24,
      height: 24,
      emergeTimer: 0,
      emergeStartY: 10 * TILE_SIZE,
      bounces: true,
      gravityScale: 1,
      age: 0,
      collected: false,
    });

    hitBlockFromBelow(state, 6, 10, false);

    const pk = state.pickups[0];
    expect(pk.vy).toBe(-350);
    expect(pk.vx).toBe(-100);

    // Upward phase uses 1500 px/s^2 gravity; falling phase uses 5000 px/s^2 capped at 340
    collectPickups(state, 0.1);
    expect(pk.vy).toBeCloseTo(-200, 3);
    pk.vy = 10;
    collectPickups(state, 0.1);
    expect(pk.vy).toBe(340);
  });
});

describe('Priority 4 — Exact AS3 AnimationTimers.as delays', () => {
  it('matches AnimationTimers.as rates for Coin, Star, FireFlower (SMW vs standard), and Koopa shellFeet', () => {
    expect(getCoinAnimIndex(ANIM_DEL_SLOWEST_MS / 1000)).toBe(1);
    expect(getStarAnimIndex(ANIM_DEL_FAST_MS / 1000)).toBe(1);

    // FireFlower uses 50ms in SMW (themeNum=10) vs 33.33ms in other skins
    expect(getFireFlowerAnimIndex(ANIM_DEL_MIN_FAST_MS / 1000, 10)).toBe(1);
    expect(getFireFlowerAnimIndex(ANIM_DEL_FAST_MS / 1000, 1)).toBe(1);

    // Koopa alternates shell <-> shellFeet at 115ms once stateTimer <= 1.15s; Beetle stays 'shell'
    expect(getKoopaShellFeetLabel('koopa_green', 2.0, 0.2)).toBe('shell');
    expect(getKoopaShellFeetLabel('koopa_green', 1.1, ANIM_DEL_VERY_SLOW_MS / 1000)).toBe('shellFeet');
    expect(getKoopaShellFeetLabel('beetle', 1.1, ANIM_DEL_VERY_SLOW_MS / 1000)).toBe('shell');
  });

  it('matches per-character walk/run/attack frame timers for Mario, Ryu, Simon, Samus, Link, and Bill', () => {
    expect(getCharacterWalkDelayMs('mario', 0, 30, true, false)).toBe(ANIM_DEL_VERY_SLOW_MS);
    expect(getCharacterWalkDelayMs('mario', 0, 80, true, false)).toBe(ANIM_DEL_SLOW_MS);
    expect(getCharacterWalkDelayMs('mario', 0, 130, true, false)).toBe(ANIM_DEL_MODERATE_MS);
    expect(getCharacterWalkDelayMs('mario', 0, 200, true, false)).toBe(ANIM_DEL_MIN_FAST_MS);
    expect(getCharacterWalkDelayMs('mario', 0, 250, true, false)).toBe(ANIM_DEL_FAST_MS);
    expect(getCharacterWalkDelayMs('simon', 0, 120, true, false)).toBe(ANIM_DEL_VERY_SLOW_MS);
    expect(getCharacterWalkDelayMs('samus', 0, 120, true, false)).toBe(ANIM_DEL_MIN_FAST_MS);
    expect(getCharacterWalkDelayMs('link', 0, 120, true, false)).toBe(ANIM_DEL_SLOW_MS);
    expect(getCharacterWalkDelayMs('bill', 0, 120, false, false)).toBe(ANIM_DEL_MODERATE_MS);
    expect(getCharacterWalkDelayMs('ryu', 0, 120, true, false)).toBe(ANIM_DEL_MODERATE_MS);

    expect(getRyuAttackStepSuffix(0.2, true)).toBe('Start');
    expect(getRyuAttackStepSuffix(0.2 - ANIM_DEL_RYU_ATTACK_MS / 1000, true)).toBe('-2');
    expect(getRyuAttackStepSuffix(0.2 - (ANIM_DEL_RYU_ATTACK_MS * 3) / 1000, true)).toBe('-4');
    expect(getRyuAttackStepSuffix(0.2 - (ANIM_DEL_RYU_ATTACK_MS * 3) / 1000, false)).toBe('-3');
  });
});

describe('Priority 5 — AS3 Hero weapon caps, costs, and Classic Samus missile toggle', () => {
  it('enforces Link bomb 3-shot cap & 1-ammo cost, Simon cross 2-heart cost, and Ryu 1-per-type cap & windmill 5-ammo cost', () => {
    const link = createTestState('link');
    link.player.subWeapon = 'bomb';
    link.player.unlockedWeapons.push('bomb');
    link.player.ammo = 10;
    for (let i = 0; i < 4; i++) {
      link.player.attackCooldown = 0;
      handlePlayerCombat(link, emptyInput({ run: true }), emptyInput(), 1 / 60);
    }
    expect(link.projectiles.filter((p) => p.kind === 'link_bomb')).toHaveLength(3);
    expect(link.player.ammo).toBe(7);

    const simon = createTestState('simon');
    simon.player.subWeapon = 'cross';
    simon.player.unlockedWeapons.push('cross');
    simon.player.ammo = 10;
    handlePlayerCombat(simon, emptyInput({ run: true }), emptyInput(), 1 / 60);
    expect(simon.player.ammo).toBe(8);

    const ryu = createTestState('ryu');
    ryu.player.subWeapon = 'windmill_shuriken';
    ryu.player.unlockedWeapons.push('windmill_shuriken');
    ryu.player.ammo = 20;
    handlePlayerCombat(ryu, emptyInput({ run: true }), emptyInput(), 1 / 60);
    ryu.player.attackCooldown = 0;
    handlePlayerCombat(ryu, emptyInput({ run: true }), emptyInput(), 1 / 60);
    expect(ryu.projectiles.filter((p) => p.kind === 'windmill_shuriken')).toHaveLength(1);
    expect(ryu.player.ammo).toBe(15);
  });

  it('toggles Classic Samus missile mode on Special/Select and caps total active Samus shots at 3', () => {
    const samus = createTestState('samus');
    samus.settingsSnapshot = { ...DEFAULT_SETTINGS, powerupMode: 'classic' };
    samus.player.unlockedWeapons = ['missile'];
    samus.player.subWeapon = 'missile';
    samus.player.ammo = 10;

    // Toggle missile mode via Special ('run')
    handlePlayerCombat(samus, emptyInput({ run: true }), emptyInput(), 1 / 60);
    expect(samus.player.samusMissileMode).toBe(true);

    // Fires 3 missiles max on Attack while toggled on
    for (let i = 0; i < 4; i++) {
      samus.player.attackCooldown = 0;
      handlePlayerCombat(samus, emptyInput({ attack: true }), emptyInput(), 1 / 60);
    }
    expect(samus.projectiles.filter((p) => p.kind === 'missile')).toHaveLength(3);
    expect(samus.player.ammo).toBe(7);

    // Toggle back to beam mode via Select
    handlePlayerCombat(samus, emptyInput({ select: true }), emptyInput(), 1 / 60);
    expect(samus.player.samusMissileMode).toBe(false);
  });

  it('shares Mega Man buster/charge shot cap and uses Bass 3/4-shot cap + 75ms buster cooldown', () => {
    const mm = createTestState('megaman', 20, 15, 0);
    mm.projectiles.push(
      { id: 'c1', owner: 'player', kind: 'mega_charge', x: 100, y: 100, vx: 300, vy: 0, width: 16, height: 16, damage: 200, facing: 1, bounces: 0, gravityScale: 0, properties: [], age: 0, maxAge: 2 },
      { id: 'c2', owner: 'player', kind: 'mega_buster', x: 110, y: 100, vx: 300, vy: 0, width: 10, height: 10, damage: 100, facing: 1, bounces: 0, gravityScale: 0, properties: [], age: 0, maxAge: 2 }
    );
    // Standard Mega Man allows 3 combined shots; 3rd fires, 4th is blocked by cap
    handlePlayerCombat(mm, emptyInput({ attack: true }), emptyInput(), 1 / 60);
    expect(mm.projectiles).toHaveLength(3);
    mm.player.attackCooldown = 0;
    handlePlayerCombat(mm, emptyInput({ attack: true }), emptyInput(), 1 / 60);
    expect(mm.projectiles).toHaveLength(3);

    // Cut Man skin caps at 2 combined shots
    mm.player.skinNum = 13;
    mm.projectiles = mm.projectiles.slice(0, 2);
    mm.player.attackCooldown = 0;
    handlePlayerCombat(mm, emptyInput({ attack: true }), emptyInput(), 1 / 60);
    expect(mm.projectiles).toHaveLength(2);

    const bass = createTestState('bass', 20, 15, 0);
    for (let i = 0; i < 4; i++) {
      bass.player.attackCooldown = 0;
      handlePlayerCombat(bass, emptyInput({ attack: true }), emptyInput(), 1 / 60);
    }
    expect(bass.projectiles).toHaveLength(3);
    bass.projectiles = [];
    bass.player.attackCooldown = 0;
    handlePlayerCombat(bass, emptyInput({ attack: true }), emptyInput(), 1 / 60);
    expect(bass.player.attackCooldown).toBeCloseTo(0.075, 4);
  });
});

