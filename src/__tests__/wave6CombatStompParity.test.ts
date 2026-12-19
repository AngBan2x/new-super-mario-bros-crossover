/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { DEFAULT_CHEATS, DEFAULT_SETTINGS, TILE_SIZE } from '../data/catalog';
import { handlePlayerCombat } from '../engine/combat';
import { canHeroStomp, isEnemyStompable, updateEnemiesAndHazards } from '../engine/enemies';
import { EMPTY_INPUT, InputSnapshot } from '../engine/input';
import { createHeroEntity, makeEnemy } from '../engine/levels';
import { canInteractWithBlocksOnHeadHit, updatePlayerPhysics } from '../engine/physics';
import { resolvePlayerClipPose } from '../engine/renderer';
import { GameState, HeroEntity, TileData } from '../types';

function mkInput(overrides: Partial<InputSnapshot> = {}): InputSnapshot {
  return { ...EMPTY_INPUT, ...overrides };
}

function mkTile(kind: TileData['kind'] = 'empty'): TileData {
  return { kind, token: kind === 'ground' ? 'groundBlock' : '0', mods: {} };
}

function mkState(charId: HeroEntity['type'] = 'mario'): GameState {
  const cols = 20;
  const rows = 15;
  const tiles: TileData[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => mkTile('empty'))
  );
  for (let c = 0; c < cols; c++) {
    tiles[rows - 1][c] = mkTile('ground');
  }
  const player = createHeroEntity(charId, 0, TILE_SIZE * 5, (rows - 1) * TILE_SIZE);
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
    timeLeft: 400,
    hurryUp: false,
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

const NOOP_CB = {
  onChangeArea: () => {},
  onLevelClear: () => {},
  onPlayerDeath: () => {},
};

describe('Wave 6: AS3 Stomp Eligibility, Contact Attacks, Stomp Sequence & Enemy AI', () => {
  it('enforces Character.canStomp and per-enemy stompable parity across modes and water', () => {
    const mario = mkState('mario');
    expect(canHeroStomp(mario)).toBe(true);
    mario.player.inWater = true;
    expect(canHeroStomp(mario)).toBe(false);
    mario.activeCheats.everyoneCanStomp = true;
    expect(canHeroStomp(mario)).toBe(false); // canStompUnderWater=false precedes everyoneCanStomp in Character.as

    const link = mkState('link');
    expect(canHeroStomp(link)).toBe(false);
    const goomba = makeEnemy('goomba', link.player.x, 14 * TILE_SIZE);
    link.enemies.push(goomba);
    link.player.y = goomba.y - goomba.height + 6;
    link.player.vy = 160;
    link.player.onGround = false;
    const startHp = link.player.hp;
    updateEnemiesAndHazards(link, 1 / 60);
    expect(goomba.state).toBe('active');
    expect(link.player.hp).toBe(1); // AS3 GameSettings.setDefaults() uses classicDamageResponse = lose_everything
    expect(link.player.invulnTimer).toBeGreaterThan(0);

    const linkLoseCurr = mkState('link');
    linkLoseCurr.settingsSnapshot = { ...DEFAULT_SETTINGS, classicDamageResponse: 'lose_current' };
    const goomba2 = makeEnemy('goomba', linkLoseCurr.player.x, 14 * TILE_SIZE);
    linkLoseCurr.enemies.push(goomba2);
    linkLoseCurr.player.y = goomba2.y - goomba2.height + 6;
    linkLoseCurr.player.vy = 160;
    linkLoseCurr.player.onGround = false;
    updateEnemiesAndHazards(linkLoseCurr, 1 / 60);
    expect(linkLoseCurr.player.hp).toBe(startHp - 1);

    // Title mode and everyoneCanStomp allow Link to stomp on land
    const linkTitle = mkState('link');
    linkTitle.mode = 'title';
    expect(canHeroStomp(linkTitle)).toBe(true);

    const linkCheat = mkState('link');
    linkCheat.activeCheats.everyoneCanStomp = true;
    expect(canHeroStomp(linkCheat)).toBe(true);

    // Swimming Cheeps and underwater Bloopers are never stompable
    const waterMario = mkState('mario');
    waterMario.areaType = 'water';
    expect(isEnemyStompable(waterMario, makeEnemy('cheep_slow', 100, 200))).toBe(false);
    expect(isEnemyStompable(waterMario, makeEnemy('cheep_fast', 100, 200))).toBe(false);
    expect(isEnemyStompable(waterMario, makeEnemy('blooper', 100, 200))).toBe(false);
    expect(isEnemyStompable(mkState('mario'), makeEnemy('cheep_flying', 100, 200))).toBe(true);
  });

  it('activates Link airborne passive down-thrust and up-thrust without pressing Attack', () => {
    const downState = mkState('link');
    downState.player.onGround = false;
    downState.player.y = 11 * TILE_SIZE;
    downState.player.vy = 120;
    updatePlayerPhysics(downState, mkInput({ down: true }), mkInput(), 1 / 60, NOOP_CB);
    expect(downState.player.linkThrust).toBe('down');
    expect(
      resolvePlayerClipPose(downState.player, 0.2, {
        charId: 'link',
        charSkin: 0,
        charVariantCol: 1,
        charFlashItem: 0,
        charFlashCol: 0,
        mapSkin: 0,
        enemySkin: 0,
        interfaceSkin: 0,
        themeNum: 1,
        setNum: 1,
        gameBoyFilter: false,
      }, false).label
    ).toContain('dwnThrust');

    // Landing on a Spiny with passive dThrust damages it and bounces Link without taking damage
    const spiny = makeEnemy('spiny', downState.player.x, 14 * TILE_SIZE);
    spiny.hp = 150;
    downState.enemies.push(spiny);
    downState.player.y = spiny.y - spiny.height + 6;
    updateEnemiesAndHazards(downState, 1 / 60);
    expect(downState.player.dead).toBe(false);
    expect(downState.player.vy).toBeLessThan(0);
    expect(spiny.state).toBe('dead');

    // Passive up-thrust hits a Goomba from below safely
    const upState = mkState('link');
    upState.player.onGround = false;
    upState.player.y = 11 * TILE_SIZE;
    upState.player.vy = -120;
    updatePlayerPhysics(upState, mkInput({ up: true }), mkInput(), 1 / 60, NOOP_CB);
    expect(upState.player.linkThrust).toBe('up');
    const goomba = makeEnemy('goomba', upState.player.x, upState.player.y - upState.player.height + 6);
    upState.enemies.push(goomba);
    const startGoombaHp = goomba.hp;
    updateEnemiesAndHazards(upState, 1 / 60);
    expect(upState.player.dead).toBe(false);
    expect(upState.player.invulnTimer).toBe(0);
    expect(goomba.hp).toBe(startGoombaHp - 200);
  });

  it('implements Samus Screw Attack (non-Bowser), Mega Man Charge Kick (350) & Super Arm (800), and Ryu Jump Slash (800) & wall-jump brickState', () => {
    // Samus Screw Attack kills Goomba safely, does NOT destroy Bowser
    const samus = mkState('samus');
    samus.player.upgrades.push('screwAttack');
    samus.player.onGround = false;
    samus.player.jumpSpinTimer = 0.4;
    samus.player.y = 13 * TILE_SIZE;
    const goomba = makeEnemy('goomba', samus.player.x, 13 * TILE_SIZE);
    const bowser = makeEnemy('bowser', samus.player.x + 200, 14 * TILE_SIZE);
    samus.enemies.push(goomba, bowser);
    updateEnemiesAndHazards(samus, 1 / 60);
    expect(goomba.state).toBe('dead');
    expect(samus.player.dead).toBe(false);
    expect(bowser.hp).toBe(bowser.maxHp);

    // Mega Man Charge Kick deals 350 damage and sets flame dash state; Super Arm deals 800
    const mm = mkState('megaman');
    mm.player.subWeapon = 'charge_kick';
    mm.player.unlockedWeapons.push('charge_kick', 'super_arm');
    handlePlayerCombat(mm, mkInput({ run: true }), mkInput(), 1 / 60);
    expect(mm.player.attackSlide).toBe(true);
    expect(mm.player.dashTimer).toBeGreaterThan(0);
    const target = makeEnemy('hammer_bro', mm.player.x + 4, mm.player.y);
    const startHp = target.hp;
    mm.enemies.push(target);
    updateEnemiesAndHazards(mm, 1 / 60);
    expect(target.hp).toBe(startHp - 350);
    expect(mm.player.dead).toBe(false);

    mm.player.subWeapon = 'super_arm';
    mm.player.attackCooldown = 0;
    mm.projectiles = [];
    handlePlayerCombat(mm, mkInput({ run: true }), mkInput(), 1 / 60);
    expect(mm.projectiles[0].damage).toBe(800);

    // Ryu Jump Slash persists mid-air until landing and deals 800 contact damage
    const ryu = mkState('ryu');
    ryu.player.upgrades.push('jumpSlash');
    ryu.player.ammo = 20;
    ryu.player.onGround = false;
    ryu.player.y = 11 * TILE_SIZE;
    handlePlayerCombat(ryu, mkInput({ attack: true }), mkInput(), 1 / 60);
    expect(ryu.player.jumpSlashActive).toBe(true);
    const airBro = makeEnemy('hammer_bro', ryu.player.x, ryu.player.y);
    ryu.enemies.push(airBro);
    updateEnemiesAndHazards(ryu, 1 / 60);
    expect(airBro.state).toBe('dead');
    expect(ryu.player.dead).toBe(false);

    // Ryu wall jump sets brickState = none until landing
    const wallRyu = mkState('ryu');
    wallRyu.player.onGround = false;
    wallRyu.player.wallClinging = true;
    wallRyu.player.wallSide = 1;
    wallRyu.player.y = 10 * TILE_SIZE;
    updatePlayerPhysics(wallRyu, mkInput({ left: true, jump: true }), mkInput({ left: true }), 1 / 60, NOOP_CB);
    expect(canInteractWithBlocksOnHeadHit(wallRyu.player)).toBe(false);
  });

  it('uses exact AS3 STOMP_SEQ, 1UP at 11+, BulletBill combo exclusion, DOUBLE_STOMP, and Blooper MAX_BOTTOM_Y', () => {
    const state = mkState('mario');
    const popped: number[] = [];

    // Verify exact 1..10 stomp sequence + 11th stomp 1UP
    const expected = [100, 200, 400, 500, 800, 1000, 2000, 4000, 5000, 8000];
    for (let k = 0; k < 10; k++) {
      state.score = 0;
      const g = makeEnemy('goomba', state.player.x, 14 * TILE_SIZE);
      state.enemies = [g];
      state.player.y = g.y - g.height + 6;
      state.player.vy = 160;
      state.player.onGround = false;
      updateEnemiesAndHazards(state, 1 / 60);
      popped.push(state.score);
    }
    expect(popped).toEqual(expected);

    // 11th consecutive stomp awards 1UP instead of points
    const livesBefore = state.lives;
    const g11 = makeEnemy('goomba', state.player.x, 14 * TILE_SIZE);
    state.enemies = [g11];
    state.player.y = g11.y - g11.height + 6;
    state.player.vy = 160;
    updateEnemiesAndHazards(state, 1 / 60);
    expect(state.lives).toBe(livesBefore + 1);

    // BulletBill grants 200 and does NOT advance stompCombo
    const bbState = mkState('mario');
    const bb = makeEnemy('bullet_bill', bbState.player.x, 12 * TILE_SIZE);
    bbState.enemies = [bb];
    bbState.player.y = bb.y - bb.height + 6;
    bbState.player.vy = 160;
    bbState.player.onGround = false;
    updateEnemiesAndHazards(bbState, 1 / 60);
    expect(bbState.score).toBe(200);
    expect(bbState.player.stompCombo).toBe(0);

    // First-stomp HammerBro yields 1000 (`HAMMER_BRO_STOMP`)
    const hbState = mkState('mario');
    hbState.activeCheats.everyoneCanStomp = true;
    const hb = makeEnemy('hammer_bro', hbState.player.x, 14 * TILE_SIZE);
    hbState.enemies = [hb];
    hbState.player.y = hb.y - hb.height + 6;
    hbState.player.vy = 160;
    hbState.player.onGround = false;
    updateEnemiesAndHazards(hbState, 1 / 60);
    expect(hbState.score).toBe(1000);

    // Double stomp of 2 overlapping Goombas in one cycle yields 100 + 400 = 500
    const dsState = mkState('mario');
    const d1 = makeEnemy('goomba', dsState.player.x, 14 * TILE_SIZE);
    const d2 = makeEnemy('goomba', dsState.player.x + 2, 14 * TILE_SIZE);
    dsState.enemies = [d1, d2];
    dsState.player.y = d1.y - d1.height + 6;
    dsState.player.vy = 160;
    dsState.player.onGround = false;
    updateEnemiesAndHazards(dsState, 1 / 60);
    expect(dsState.score).toBe(500);

    // Blooper stops sinking past MAX_BOTTOM_Y (368px + overshoot bound)
    const bloopState = mkState('mario');
    bloopState.areaType = 'water';
    const blooper = makeEnemy('blooper', bloopState.player.x + 60, 390);
    blooper.shootTimer = 0;
    bloopState.player.y = 420;
    bloopState.enemies.push(blooper);
    updateEnemiesAndHazards(bloopState, 1 / 60);
    expect(blooper.vy).toBeLessThan(0);
    expect(blooper.y).toBeLessThanOrEqual(392);
  });
});
