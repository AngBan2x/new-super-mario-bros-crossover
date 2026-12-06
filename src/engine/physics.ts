/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CHAR_META, SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE } from '../data/catalog';
import { GameState, HeroEntity, PickupEntity } from '../types';
import { soundManager } from '../utils/audio';
import {
  spawnBrickDebris,
  spawnCoinPop,
  spawnExplosion,
  spawnFirework,
  spawnScoreEffect,
  spawnStarBurst,
} from './effects';
import { InputSnapshot, isJustPressed } from './input';
import { recordEnemyDefeatedStats } from './enemies';
import { nextUid } from './levels';

export interface PhysicsCallbacks {
  onChangeArea: (destAreaId: string, pipeNum: number) => void;
  onLevelClear: () => void;
  onPlayerDeath: () => void;
}

export function aabbOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

export function isSolidTileKind(kind: string, includeHidden = false, revealed = true): boolean {
  if (!includeHidden && !revealed) return false;
  return (
    kind === 'ground' ||
    kind === 'brick' ||
    kind === 'qblock' ||
    kind === 'hard' ||
    kind === 'pipe_tl' ||
    kind === 'pipe_tr' ||
    kind === 'pipe_bl' ||
    kind === 'pipe_br' ||
    kind === 'pipe_hl' ||
    kind === 'pipe_hr' ||
    kind === 'bridge' ||
    kind === 'blaster' ||
    kind === 'ice_block'
  );
}

export const CORNER_ROUNDING_AMOUNT = 9;

export function isSolidAt(state: GameState, col: number, row: number): boolean {
  if (col < 0 || col >= state.cols) return true;
  if (row < 0) return false;
  if (row >= state.rows) return false;
  const tile = state.tiles[row][col];
  if (!tile || tile.broken) return false;
  if (tile.hidden && !tile.revealed) return false;
  return isSolidTileKind(tile.kind, false, tile.revealed !== false);
}

export function getHeroCrouchHeight(charId: HeroEntity['type']): number {
  switch (charId) {
    case 'samus':
    case 'simon':
    case 'ryu':
    case 'sophia':
      return 31;
    default:
      return 30;
  }
}

export function getHeroHitboxDimensions(p: HeroEntity): { width: number; height: number } {
  const meta = CHAR_META[p.type];
  if (p.morphBall) {
    return { width: meta.baseWidth, height: 26 };
  }
  if (p.crouching || p.slideTimer > 0) {
    return { width: meta.baseWidth, height: getHeroCrouchHeight(p.type) };
  }
  return {
    width: meta.baseWidth,
    height: p.powerTier > 0 ? meta.tallHeight : meta.baseHeight,
  };
}

export function canOccupyBox(
  state: GameState,
  x: number,
  y: number,
  width: number,
  height: number
): boolean {
  const halfW = width / 2;
  const leftCol = Math.floor((x - halfW + 2) / TILE_SIZE);
  const rightCol = Math.floor((x + halfW - 2) / TILE_SIZE);
  const topRow = Math.floor((y - height + 1) / TILE_SIZE);
  const botRow = Math.floor((y - 3) / TILE_SIZE);
  for (let r = topRow; r <= botRow; r++) {
    for (let c = leftCol; c <= rightCol; c++) {
      if (isSolidAt(state, c, r)) {
        return false;
      }
    }
  }
  return true;
}

export type HeroBrickState = 'none' | 'bouncer' | 'breaker';

export function getHeroBrickState(state: GameState, p: HeroEntity): HeroBrickState {
  if (p.type === 'samus' && p.morphBall) return 'none';
  if (p.type === 'sophia' && p.wallRotation !== 0) return 'none';
  if (p.type === 'ryu' && p.wallClinging) return 'none';

  const isBreaker =
    ((p.type === 'mario' || p.type === 'luigi') && p.powerTier > 0) ||
    (p.type === 'megaman' && (p.skinNum === 13 || p.skinNum === 21));

  if (isBreaker || state.activeCheats?.alwaysBreakBricks) {
    return 'breaker';
  }
  return 'bouncer';
}

function getGreenSpringBoostPower(charId: HeroEntity['type']): number {
  switch (charId) {
    case 'mario':
    case 'luigi':
    case 'link':
    case 'ryu':
      return 2750;
    case 'megaman':
    case 'bass':
      return 3000;
    case 'bill':
      return 2150;
    case 'samus':
      return 1750;
    case 'simon':
      return 4250;
    case 'sophia':
      return 3500;
  }
}

function getDefaultSpringPower(charId: HeroEntity['type']): number {
  switch (charId) {
    case 'mario':
    case 'luigi':
    case 'bill':
      return 400;
    case 'samus':
      return 300;
    default:
      return 500;
  }
}

function getRedSpringBoostPower(charId: HeroEntity['type']): number {
  switch (charId) {
    case 'mario':
    case 'luigi':
      return 950;
    case 'bill':
      return 800;
    case 'samus':
      return 700;
    default:
      return 1000;
  }
}

/** Determine exact pickup kind to spawn when hitting a block based on hero state + AS3 PickupInfo. */
export function resolveBlockPickupKind(itemName: string, player: HeroEntity): string {
  const lower = itemName.toLowerCase();
  if (lower === 'coin' || lower === 'multicoin') return 'coin';
  if (lower === 'star') return 'star';
  if (lower === 'oneupmushroom' || lower === '1up') return 'oneUp';
  if (lower === 'poisonmushroom') return 'poisonMushroom';
  if (lower.startsWith('vine')) return 'vine';
  if (lower === 'hammer') return 'hammer';
  if (lower === 'clock') return 'clock';
  if (lower === 'wing') return 'wing';
  if (lower === 'hudsonbee') return 'hudsonBee';
  if (lower === 'atom') return 'atom';
  if (lower === 'explodingrabbit' || lower === 'explodingrabbitpowerup') return 'explodingRabbit';

  if (lower === 'mushroom') {
    if (player.type === 'mario' || player.type === 'luigi') {
      return player.powerTier === 0 ? 'mushroom' : 'fireFlower';
    }
    return 'mushroom';
  }
  if (lower === 'fireflower') {
    if (player.type === 'mario' || player.type === 'luigi') {
      return player.powerTier === 0 ? 'mushroom' : 'fireFlower';
    }
    return 'fireFlower';
  }
  return itemName || 'mushroom';
}

export function spawnPickupFromBlock(state: GameState, itemName: string, col: number, row: number): void {
  const resolved = resolveBlockPickupKind(itemName, state.player);
  const cx = col * TILE_SIZE + TILE_SIZE / 2;
  const topY = row * TILE_SIZE;

  if (resolved === 'coin') {
    state.coins += 1;
    state.score += 200;
    if (state.coins >= 100) {
      state.coins -= 100;
      state.lives += 1;
      soundManager.playSound('1up');
      spawnScoreEffect(state, cx, topY - 12, 0, '1UP');
    } else {
      soundManager.playSound('coin');
    }
    spawnCoinPop(state, cx, topY - 6);
    return;
  }

  if (resolved === 'vine') {
    soundManager.playSound('vine');
    const destMatch = itemName.match(/pTransDest=([^&]+)/i);
    const numMatch = itemName.match(/number=(\d+)/i);
    const color = itemName.toLowerCase().includes('blue') ? 'blue' : 'green';
    state.vines.push({
      id: nextUid('vine'),
      x: cx,
      y: topY,
      topY: topY - 8,
      targetTopY: -TILE_SIZE * 2,
      active: true,
      color,
      dest: destMatch ? destMatch[1] : undefined,
      pipeNum: numMatch ? parseInt(numMatch[1], 10) : 0,
      fromBottom: false,
    });
    return;
  }

  soundManager.playSound('powerupAppear');

  const bounces = resolved === 'star' || resolved === 'clock' || resolved === 'wing';
  const movesHorizontally =
    resolved === 'mushroom' ||
    resolved === 'oneUp' ||
    resolved === 'poisonMushroom' ||
    resolved === 'star';

  const pickup: PickupEntity = {
    id: nextUid('pk'),
    kind: resolved,
    x: cx,
    y: topY,
    vx: movesHorizontally ? 85 : 0,
    vy: bounces ? -240 : 0,
    width: 26,
    height: 28,
    emergeTimer: 0.36,
    emergeStartY: topY + TILE_SIZE,
    bounces,
    gravityScale: movesHorizontally || bounces ? 1 : 0,
    age: 0,
    collected: false,
  };
  state.pickups.push(pickup);
}

export function hitBlockFromBelow(state: GameState, col: number, row: number, canBreakBrick: boolean): boolean {
  if (row < 0 || row >= state.rows || col < 0 || col >= state.cols) return false;
  const tile = state.tiles[row][col];
  if (!tile || tile.broken) return false;

  // Reveal invisible block on upward head-hit
  if (tile.hidden && !tile.revealed) {
    tile.revealed = true;
    tile.hidden = false;
  }

  if (tile.kind === 'brick' || tile.kind === 'qblock') {
    // Launch enemies standing directly above bumped block
    const blockLeft = col * TILE_SIZE;
    const blockRight = blockLeft + TILE_SIZE;
    const blockTop = row * TILE_SIZE;
    for (const en of state.enemies) {
      if (en.state === 'dead' || en.state === 'squished') continue;
      if (en.x + en.width / 2 > blockLeft && en.x - en.width / 2 < blockRight && Math.abs(en.y - blockTop) < 10) {
        en.vy = -260;
        en.hp = 0;
        en.state = 'dead';
        en.stateTimer = 0.8;
        en.gravityAffected = true;
        recordEnemyDefeatedStats(state, en);
        soundManager.playSound('kick');
        spawnScoreEffect(state, en.x, en.y - 24, en.scoreValue);
      }
    }

    if (tile.item && (tile.coinsLeft ?? 0) > 0) {
      tile.bumpOffset = -10;
      tile.bumpVel = 80;
      const itemToSpawn = tile.item;
      // Brick.as: MultiCoin has max 15 coins AND 6000ms timer starting on first hit
      if (itemToSpawn.toLowerCase() === 'multicoin' && !tile.multiCoinStarted) {
        tile.multiCoinStarted = true;
        tile.multiCoinTimer = 6.0;
      }
      tile.coinsLeft = (tile.coinsLeft ?? 1) - 1;
      const timerExpired = itemToSpawn.toLowerCase() === 'multicoin' && tile.multiCoinStarted && (tile.multiCoinTimer ?? 0) <= 0;
      if (tile.coinsLeft <= 0 || timerExpired) {
        tile.kind = 'hard';
        tile.used = true;
        tile.token = 'groundBlock';
        tile.variant = 'groundBlock';
        tile.item = undefined;
      }
      spawnPickupFromBlock(state, itemToSpawn, col, row);
      return true;
    }

    if (tile.kind === 'brick') {
      if (canBreakBrick) {
        tile.kind = 'empty';
        tile.broken = true;
        state.statDeltas = state.statDeltas || {};
        state.statDeltas.bricksBroken = (state.statDeltas.bricksBroken ?? 0) + 1;
        soundManager.playSound('brickBreak');
        spawnBrickDebris(state, col * TILE_SIZE + TILE_SIZE / 2, row * TILE_SIZE + TILE_SIZE / 2);
        state.score += 50;
      } else {
        tile.bumpOffset = -9;
        tile.bumpVel = 75;
        soundManager.playSound('bump');
      }
      return true;
    }
  }

  soundManager.playSound('bump');
  return false;
}

export function damagePlayer(state: GameState, sourceX?: number, forceKill = false): void {
  const p = state.player;
  if (p.dead || p.goalState || p.pipeState) return;
  if (!forceKill && (p.invulnTimer > 0 || p.starTimer > 0 || state.activeCheats?.invincible)) return;

  const settings = state.settingsSnapshot;
  const isClassicMode = settings?.powerupMode === 'classic';
  const classicDmg = settings?.classicDamageResponse ?? 'lose_current';
  const modernDmg = settings?.damageResponse ?? 'lose_some';

  const canSurviveHit =
    !forceKill &&
    !(isClassicMode && classicDmg === 'instant_death') &&
    (p.powerTier > 0 || p.hp > 1);

  if (canSurviveHit) {
    if (p.hp > 1) {
      p.hp -= 1;
    }
    if (isClassicMode && classicDmg === 'lose_everything') {
      p.powerTier = 0;
      p.hp = 1;
      p.upgrades = [];
      p.doubleShotLevel = 1;
      p.rapidLevel = 0;
    } else if (!isClassicMode && modernDmg === 'lose_everything') {
      p.powerTier = 0;
      p.hp = 1;
      p.upgrades = [];
      p.doubleShotLevel = 1;
      p.rapidLevel = 0;
    } else if (!isClassicMode && modernDmg === 'keep') {
      // keep tier/upgrades when taking HP hit; Mario/Luigi still drop powerTier if hp === 1
      if ((p.type === 'mario' || p.type === 'luigi') && p.powerTier > 0) {
        p.powerTier = (p.powerTier - 1) as 0 | 1 | 2;
      }
    } else {
      // lose_current (classic) or lose_some (modern)
      if (p.powerTier > 0) {
        p.powerTier = (p.powerTier - 1) as 0 | 1 | 2;
      }
    }

    if (p.powerTier === 0 && (p.type === 'mario' || p.type === 'luigi')) {
      p.height = CHAR_META[p.type].baseHeight;
    }
    p.invulnTimer = 2.5;
    p.wallRotation = 0;
    p.hammerTimer = 0;
    p.vy = -220;
    if (sourceX !== undefined) {
      const isLongKnockback =
        p.type === 'megaman' &&
        (p.skinNum === 24 ||
          Boolean(CHAR_META.megaman.defaultSkins.find((s) => s.skinNum === p.skinNum)?.isProtoMan));
      p.vx = (p.x < sourceX ? -1 : 1) * (isLongKnockback ? 260 : 140);
    }
    soundManager.playSound('powerdown');
    return;
  }

  p.dead = true;
  p.deathTimer = 2.0;
  p.vy = -520;
  p.vx = 0;
  p.crouching = false;
  p.morphBall = false;
  p.wallRotation = 0;
  p.hammerTimer = 0;
  soundManager.stopAllLoops();
  soundManager.stopBgm();
  soundManager.playSound('die');
}

/** Exact FlagPole.as height percentages: 10% / 20% / 40% / 65% / 90% -> 100 / 400 / 800 / 2000 / 5000 */
export function findGoalBonus(flagHeightRatio: number): number {
  if (flagHeightRatio >= 0.9) return 5000;
  if (flagHeightRatio >= 0.65) return 2000;
  if (flagHeightRatio >= 0.4) return 800;
  if (flagHeightRatio >= 0.2) return 400;
  return 100;
}

function getFireworkOffsets(count: number): Array<[number, number]> {
  const TS = TILE_SIZE;
  const all: Array<[number, number]> = [
    [-TS, -TS * 4],
    [-TS * 3, -TS],
    [TS * 3, -TS * 3],
    [TS * 3, 0],
    [0, -TS * 3],
    [-TS * 3, -TS],
  ];
  return all.slice(0, count);
}

export function updatePlayerPhysics(
  state: GameState,
  input: InputSnapshot,
  prevInput: InputSnapshot,
  dt: number,
  callbacks: PhysicsCallbacks
): void {
  const p = state.player;
  const meta = CHAR_META[p.type];

  // Update block bump animations & MultiCoin 6000ms timer (Brick.as)
  for (let r = 0; r < state.rows; r++) {
    for (let c = 0; c < state.cols; c++) {
      const tile = state.tiles[r][c];
      if (tile.bumpOffset && tile.bumpOffset < 0) {
        tile.bumpOffset += (tile.bumpVel ?? 75) * dt;
        if (tile.bumpOffset >= 0) {
          tile.bumpOffset = 0;
          tile.bumpVel = 0;
        }
      }
      if (tile.multiCoinStarted && tile.multiCoinTimer && tile.multiCoinTimer > 0) {
        tile.multiCoinTimer = Math.max(0, tile.multiCoinTimer - dt);
      }
    }
  }

  // Update vines growth
  for (const vine of state.vines) {
    if (vine.active && vine.topY > vine.targetTopY) {
      vine.topY = Math.max(vine.targetTopY, vine.topY - 60 * dt);
    }
  }

  // Update Moving Platforms (all 8 Platform.as types including paired Pully)
  const platById = new Map(state.platforms.map((pl) => [pl.id, pl]));
  for (const plat of state.platforms) {
    plat.moved = false;
  }

  for (const plat of state.platforms) {
    const prevPx = plat.x;
    const prevPy = plat.y;
    const pt = plat.platformType;

    if (pt === 'ConstantFall' || pt === 'MoveDown') {
      plat.vy = 110;
      plat.y += plat.vy * dt;
      if (plat.y > state.worldHeight) {
        plat.y = -plat.height;
      }
    } else if (pt === 'ConstantRise' || pt === 'MoveUp') {
      plat.vy = -110;
      plat.y += plat.vy * dt;
      if (plat.y < -plat.height) {
        plat.y = state.worldHeight;
      }
    } else if (pt === 'StepConstantRight' || pt === 'Cloud') {
      if (plat.triggered) {
        plat.vx = 120;
        plat.x += plat.vx * dt;
      }
    } else if (pt === 'WaveHorizontal' || pt === 'MoveHorz') {
      plat.phase += 1.5 * dt;
      plat.x = plat.baseX + Math.sin(plat.phase) * 60;
      plat.vx = (plat.x - prevPx) / Math.max(0.001, dt);
      plat.vy = 0;
    } else if (pt === 'WaveVertical' || pt === 'MoveVert') {
      plat.phase += 1.0 * dt;
      plat.y = plat.baseY + Math.sin(plat.phase) * 150;
      plat.vx = 0;
      plat.vy = (plat.y - prevPy) / Math.max(0.001, dt);
    } else if (pt === 'StepFall') {
      if (plat.charOnPlat) {
        plat.vy = 225;
        plat.y += plat.vy * dt;
      } else {
        plat.vy = 0;
      }
    } else if (pt === 'PullyFalling') {
      plat.vy = Math.min(350, plat.vy + 500 * dt);
      plat.y += plat.vy * dt;
    } else if (pt === 'Pully') {
      const partner = plat.partnerId ? platById.get(plat.partnerId) : undefined;
      if (plat.charOnPlat) {
        if (plat.pullyLoc !== 'bottom') {
          plat.vy = Math.max(-275, Math.min(275, plat.vy + 200 * dt));
          plat.y += plat.vy * dt;
          if (partner && plat.yMid !== undefined && plat.yMin !== undefined && plat.yMax !== undefined) {
            partner.vy = -plat.vy;
            partner.y = plat.yMid + (plat.yMid - plat.y);
            if (plat.y <= plat.yMin || partner.y >= (partner.yMax ?? plat.yMax)) {
              plat.y = plat.yMin;
              partner.y = partner.yMax ?? plat.yMax;
              plat.vy = 0;
              partner.vy = 0;
              plat.pullyLoc = 'top';
              partner.pullyLoc = 'bottom';
            } else if (plat.y >= plat.yMax || partner.y <= (partner.yMin ?? plat.yMin)) {
              plat.y = plat.yMax;
              partner.y = partner.yMin ?? plat.yMin;
              plat.vy = 0;
              partner.vy = 0;
              plat.pullyLoc = 'bottom';
              partner.pullyLoc = 'top';
            } else {
              plat.pullyLoc = 'mid';
              partner.pullyLoc = 'mid';
            }
            partner.moved = true;
          }
        } else {
          // Pulled all the way to bottom -> both drop and award 1000 pts!
          spawnScoreEffect(state, p.x, p.y - p.height, 1000);
          plat.platformType = 'PullyFalling';
          plat.vy = 0;
          if (partner) {
            partner.platformType = 'PullyFalling';
            partner.vy = 0;
          }
        }
      } else if (!plat.moved && (!partner || !partner.charOnPlat) && plat.vy !== 0) {
        plat.vy *= Math.pow(0.0006, dt);
        if (Math.abs(plat.vy) < 20) plat.vy = 0;
        plat.y += plat.vy * dt;
        if (partner && plat.yMid !== undefined && plat.yMin !== undefined && plat.yMax !== undefined) {
          partner.vy = -plat.vy;
          partner.y = plat.yMid + (plat.yMid - plat.y);
          if (plat.y <= plat.yMin) {
            plat.y = plat.yMin;
            partner.y = partner.yMax ?? plat.yMax;
            plat.vy = 0;
            partner.vy = 0;
            plat.pullyLoc = 'top';
            partner.pullyLoc = 'bottom';
          } else if (plat.y >= plat.yMax) {
            plat.y = plat.yMax;
            partner.y = partner.yMin ?? plat.yMin;
            plat.vy = 0;
            partner.vy = 0;
            plat.pullyLoc = 'bottom';
            partner.pullyLoc = 'top';
          }
          partner.moved = true;
        }
      }
    }
    if (plat.ropeTopY !== undefined) {
      plat.ropeHeight = Math.max(0, plat.y - plat.ropeTopY);
    }
    plat.charOnPlat = false;
  }

  // Update springs compress delay and delayed launch
  for (const spr of state.springs) {
    if (spr.compressTimer > 0) {
      spr.compressTimer = Math.max(0, spr.compressTimer - dt);
      if (spr.compressTimer === 0 && spr.pendingLaunch) {
        spr.pendingLaunch = false;
        const useBoost = spr.pendingJumpBoost || input.jump;
        spr.pendingJumpBoost = false;
        if (spr.kind === 'green') {
          p.vy = -(useBoost ? getGreenSpringBoostPower(p.type) : getDefaultSpringPower(p.type));
          if (p.type === 'simon') p.launchedFromGreenSpring = true;
        } else {
          p.vy = -(useBoost ? getRedSpringBoostPower(p.type) : getDefaultSpringPower(p.type));
        }
        p.classicSimonLockedVx = null;
        p.onGround = false;
        p.onPlatform = false;
        soundManager.playSound('spring');
      }
    }
  }

  // Update bridge collapse animation (BowserBridge.as)
  if (state.bridgeCollapse) {
    state.bridgeCollapse.timer -= dt;
    if (state.bridgeCollapse.timer <= 0 && state.bridgeCollapse.tiles.length > 0) {
      const nextTile = state.bridgeCollapse.tiles.shift()!;
      const t = state.tiles[nextTile.row]?.[nextTile.col];
      if (t) {
        t.kind = 'empty';
        t.broken = true;
        spawnBrickDebris(state, nextTile.col * TILE_SIZE + 16, nextTile.row * TILE_SIZE + 16, '#92400E');
        soundManager.playSound('bridgeBreak');
      }
      state.bridgeCollapse.timer = 0.075;
      if (state.bridgeCollapse.tiles.length === 0) {
        for (const en of state.enemies) {
          if (en.kind === 'bowser' || en.kind === 'bowser_fake') {
            en.state = 'dead';
            en.vy = 20;
            en.gravityAffected = true;
            en.stateTimer = 2.0;
            recordEnemyDefeatedStats(state, en);
            soundManager.playSound('bowserFall');
            spawnScoreEffect(state, en.x, en.y - 40, en.scoreValue);
          }
        }
        state.bridgeCollapse = undefined;
      }
    }
  }

  // Death sequence
  if (p.dead) {
    p.deathTimer -= dt;
    p.vy += 1200 * dt;
    p.y += p.vy * dt;
    if (p.deathTimer <= 0) {
      callbacks.onPlayerDeath();
    }
    return;
  }

  // Pipe warp animation
  if (p.pipeState) {
    p.pipeState.timer -= dt;
    const speed = 72;
    if (p.pipeState.phase === 'enter') {
      if (p.pipeState.dir === 'down') p.y += speed * dt;
      else if (p.pipeState.dir === 'right') p.x += speed * dt;
      else if (p.pipeState.dir === 'up') p.y -= speed * dt;
      if (p.pipeState.timer <= 0) {
        const { dest, number } = p.pipeState;
        p.pipeState = undefined;
        callbacks.onChangeArea(dest, number);
      }
    } else {
      if (p.pipeState.dir === 'up') p.y -= speed * dt;
      if (p.pipeState.timer <= 0) {
        p.pipeState = undefined;
      }
    }
    return;
  }

  // Goal / Flagpole / Castle sequence
  if (p.goalState) {
    p.goalState.timer += dt;
    if (p.goalState.phase === 'sliding' && state.flagpole) {
      const slideSpeed = 220;
      p.x = state.flagpole.x - 10;
      p.y = Math.min(state.flagpole.bottomY, p.y + slideSpeed * dt);
      state.flagpole.flagY = Math.min(state.flagpole.bottomY - 24, state.flagpole.flagY + slideSpeed * dt);
      if (p.y >= state.flagpole.bottomY - 2 && state.flagpole.flagY >= state.flagpole.bottomY - 28) {
        p.goalState.phase = 'walking';
        p.goalState.timer = 0;
        p.facing = 1;
        soundManager.playSound('stageClear');
      }
    } else if (p.goalState.phase === 'walking') {
      p.vx = 135;
      p.x += p.vx * dt;
      p.animTimer += dt;
      p.walkFrame = Math.floor(p.animTimer * 10) % 4;
      const targetX = state.castleDoor?.x ?? (state.flagpole ? state.flagpole.x + TILE_SIZE * 5 : p.x + 120);
      if (p.x >= targetX) {
        p.vx = 0;
        const startRemain = Math.max(0, Math.floor(state.timeAtGoalTouch ?? state.timeLeft));
        if (state.activeCheats?.infiniteTime || startRemain <= 0) {
          if (state.castleDoor) {
            state.castleDoor.castleFlagY = (state.castleDoor.castleFlagY ?? state.castleDoor.y) - 36;
          }
          const lastDigit = startRemain % 10;
          if (lastDigit === 1 || lastDigit === 3 || lastDigit === 6) {
            const offsets = getFireworkOffsets(lastDigit);
            state.fireworkQueue = offsets.map(([ox, oy], idx) => ({
              x: targetX + ox,
              y: Math.max(64, p.y - TILE_SIZE * 4 + oy),
              timer: 0.25 + idx * 0.42,
            }));
            spawnFirework(state, targetX + offsets[0][0], Math.max(64, p.y - TILE_SIZE * 4 + offsets[0][1]));
          }
          p.goalState.phase = 'done';
          p.goalState.timer = 0;
          callbacks.onLevelClear();
        } else {
          p.goalState.phase = 'counting';
          p.goalState.timer = 0;
          p.goalState.tickAccum = 0;
          state.timeLeft = startRemain;
          soundManager.playSound('points');
        }
      }
    } else if (p.goalState.phase === 'counting') {
      // StatManager.convertTimeToScore: drain remaining time (~100 ticks/sec, 50 pts/tick)
      if (state.timeLeft > 0) {
        p.goalState.tickAccum = (p.goalState.tickAccum ?? 0) + dt * 110;
        const wholeTicks = Math.floor(p.goalState.tickAccum);
        if (wholeTicks > 0) {
          p.goalState.tickAccum -= wholeTicks;
          const drain = Math.min(state.timeLeft, wholeTicks);
          state.timeLeft = Math.max(0, state.timeLeft - drain);
          state.score += drain * 50;
          if (state.timeLeft > 0 && Math.floor(state.timeLeft) % 6 === 0) {
            soundManager.playSound('points');
          }
        }
        p.goalState.timer = 0;
      } else {
        if (state.castleDoor && state.castleDoor.castleFlagY === undefined) {
          state.castleDoor.castleFlagY = state.castleDoor.y - 36;
          const goalSecs = Math.max(0, Math.floor(state.timeAtGoalTouch ?? 0));
          const lastDigit = goalSecs % 10;
          if (lastDigit === 1 || lastDigit === 3 || lastDigit === 6) {
            const offsets = getFireworkOffsets(lastDigit);
            state.fireworkQueue = offsets.map(([ox, oy], idx) => ({
              x: (state.castleDoor?.x ?? p.x) + ox,
              y: Math.max(64, p.y - TILE_SIZE * 4 + oy),
              timer: 0.12 + idx * 0.36,
            }));
            spawnFirework(
              state,
              (state.castleDoor?.x ?? p.x) + offsets[0][0],
              Math.max(64, p.y - TILE_SIZE * 4 + offsets[0][1])
            );
          }
        }
        const waitDur = state.fireworkQueue && state.fireworkQueue.length > 0 ? 0.8 : 0.22;
        if (p.goalState.timer >= waitDur && (!state.fireworkQueue || state.fireworkQueue.length === 0)) {
          p.goalState.phase = 'done';
          callbacks.onLevelClear();
        }
      }
    } else if (p.goalState.phase === 'bridge_break') {
      if (!state.bridgeCollapse && p.goalState.timer > 0.7) {
        p.vx = 140;
        p.x += p.vx * dt;
        p.animTimer += dt;
        p.walkFrame = Math.floor(p.animTimer * 10) % 4;
        const targetX = state.castleDoor?.x ?? state.worldWidth - TILE_SIZE * 3;
        if (p.x >= targetX || p.goalState.timer > 3.2) {
          p.goalState.phase = 'done';
          callbacks.onLevelClear();
        }
      }
    }
    return;
  }

  // Decrement timers
  if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  if (p.starTimer > 0) {
    p.starTimer = Math.max(0, p.starTimer - dt);
    if (p.starTimer === 0) {
      soundManager.setBgm(state.areaType, state.hurryUp);
    }
  }
  if (p.wingTimer > 0) {
    p.wingTimer = Math.max(0, p.wingTimer - dt);
  }
  if (p.hammerTimer > 0) {
    p.hammerTimer = Math.max(0, p.hammerTimer - dt);
  }
  if (p.attackTimer > 0) p.attackTimer = Math.max(0, p.attackTimer - dt);
  if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);
  if (p.shootAnimTimer > 0) p.shootAnimTimer = Math.max(0, p.shootAnimTimer - dt);
  if (p.slideTimer > 0) p.slideTimer = Math.max(0, p.slideTimer - dt);
  if (p.dashTimer > 0) p.dashTimer = Math.max(0, p.dashTimer - dt);
  if (p.jumpSpinTimer > 0) p.jumpSpinTimer = Math.max(0, p.jumpSpinTimer - dt);

  // Water mode is active in underwater levels, WaterMode cheat, OR during 10s Wing air-swim!
  p.inWater = state.baseWaterLevel || Boolean(state.activeCheats?.waterMode) || p.wingTimer > 0;

  // Facing & Aiming
  const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const classicSimonLocked =
    Boolean(state.activeCheats?.classicSimon) &&
    p.type === 'simon' &&
    !p.onGround &&
    !p.launchedFromGreenSpring &&
    !p.inWater &&
    p.classicSimonLockedVx !== null &&
    p.classicSimonLockedVx !== undefined;

  if (moveDir !== 0 && !p.wallClinging && p.wallRotation === 0 && !classicSimonLocked) {
    p.facing = moveDir as 1 | -1;
  }

  // Bill 8-way aim (allows diagonal downwards when walking!) & Samus/Sophia upward aim
  p.aimX = moveDir !== 0 ? moveDir : p.facing;
  if (input.up && !input.down) {
    p.aimY = -1;
    if (moveDir === 0) p.aimX = 0;
  } else if (input.down && !input.up) {
    if (p.type === 'bill') {
      if (moveDir !== 0 || !p.onGround) {
        p.aimY = 1;
        if (moveDir === 0 && !p.onGround) p.aimX = 0;
      } else {
        p.aimY = 0;
      }
    } else {
      p.aimY = 1;
    }
  } else {
    p.aimY = 0;
  }

  // Crouching / Morph Ball with ceiling headroom enforcement
  const standingHeight = p.powerTier > 0 ? meta.tallHeight : meta.baseHeight;
  const hasStandHeadroom = () => canOccupyBox(state, p.x, p.y, meta.baseWidth, standingHeight);
  const prevSlideTimer = p.slideTimer;

  const isQuickMan = p.type === 'bass' && (p.skinNum === 7 || p.skinNum === 8);
  const isRokkoChan = p.type === 'megaman' && p.skinNum === 11;
  const skinDisableSlide =
    isQuickMan ||
    (p.type === 'megaman' &&
      (p.skinNum === 16 || p.skinNum === 17 || p.skinNum === 25 || p.skinNum === 26));
  const isPit = p.type === 'samus' && (p.skinNum === 6 || p.skinNum === 11);

  const wantsCrouch = input.down && p.onGround && p.type !== 'sophia';
  let forcedCrouch = false;
  if (p.type === 'samus' && p.upgrades.includes('morphBall') && !isPit) {
    if (isJustPressed(input, prevInput, 'down') && p.onGround) {
      p.morphBall = !p.morphBall;
      if (!p.morphBall && !hasStandHeadroom()) {
        p.morphBall = true;
      }
    } else if (isJustPressed(input, prevInput, 'up') && p.morphBall) {
      if (hasStandHeadroom()) {
        p.morphBall = false;
      }
    }
    p.crouching = false;
  } else if (p.type === 'bill') {
    const billWantsCrouch = wantsCrouch && moveDir === 0;
    if (p.crouching && !billWantsCrouch && !hasStandHeadroom()) {
      p.crouching = true;
      forcedCrouch = true;
    } else {
      p.crouching = billWantsCrouch;
    }
  } else {
    if ((p.crouching || prevSlideTimer > 0) && !wantsCrouch) {
      if (!hasStandHeadroom()) {
        p.crouching = true;
        forcedCrouch = true;
      } else {
        p.crouching = false;
      }
    } else {
      p.crouching = wantsCrouch;
    }
  }

  // Physical hitbox width & height matching SWF hRect state (bottom-center anchor)
  const dims = getHeroHitboxDimensions(p);
  p.width = dims.width;
  p.height = dims.height;

  // Vine climbing check
  const nearVine = state.vines.find(
    (v) => v.active && Math.abs(p.x - v.x) < 16 && p.y <= v.y + 8 && p.y >= v.topY - 12
  );
  if (nearVine && (input.up || (input.down && !p.onGround))) {
    p.climbingVine = true;
    p.activeVineId = nearVine.id;
    p.x = nearVine.x;
    p.vx = 0;
    p.wallRotation = 0;
  } else if (!nearVine) {
    p.climbingVine = false;
    p.activeVineId = undefined;
  }

  if (p.climbingVine && nearVine) {
    p.vy = (input.down ? 1 : input.up ? -1 : 0) * 140;
    p.y += p.vy * dt;
    // Check if climbed past top of a destination vine -> warp to bonus area (Vine.as)
    if (p.y - p.height * 0.5 <= Math.max(0, nearVine.targetTopY) && nearVine.dest) {
      p.climbingVine = false;
      p.vy = 0;
      soundManager.playSound('pipe');
      callbacks.onChangeArea(nearVine.dest, nearVine.pipeNum ?? 0);
      return;
    }
    if (isJustPressed(input, prevInput, 'jump')) {
      p.climbingVine = false;
      p.vy = -meta.jumpPower * 0.85;
    }
  } else if (p.type === 'sophia' && p.wallRotation !== 0) {
    // Sophia Wall & Ceiling Climb movement (Sophia.as)
    const wallSpeed = 160;
    if (p.wallRotation === 90 || p.wallRotation === -90) {
      const vertDir = (input.down ? 1 : 0) - (input.up ? 1 : 0);
      p.vx = 0;
      p.vy = vertDir * wallSpeed;
      p.y += p.vy * dt;
      const halfW = p.width / 2;
      const attachCol =
        p.wallRotation === 90
          ? Math.floor((p.x + halfW + 4) / TILE_SIZE)
          : Math.floor((p.x - halfW - 4) / TILE_SIZE);
      const midRow = Math.floor((p.y - p.height / 2) / TILE_SIZE);
      // Reach ceiling if upgraded
      if (p.vy < 0) {
        const headRow = Math.floor((p.y - p.height) / TILE_SIZE);
        const colCenter = Math.floor(p.x / TILE_SIZE);
        if (isSolidAt(state, colCenter, headRow) && p.upgrades.includes('ceilingClimb')) {
          p.wallRotation = 180;
          p.y = (headRow + 1) * TILE_SIZE + p.height;
          p.vy = 0;
        }
      }
      // Reach floor
      if (p.vy > 0) {
        const footRow = Math.floor(p.y / TILE_SIZE);
        const colCenter = Math.floor(p.x / TILE_SIZE);
        if (isSolidAt(state, colCenter, footRow)) {
          p.wallRotation = 0;
          p.y = footRow * TILE_SIZE;
          p.onGround = true;
          p.vy = 0;
        }
      }
      if (!isSolidAt(state, attachCol, midRow)) {
        p.wallRotation = 0;
      }
      if (isJustPressed(input, prevInput, 'jump')) {
        const jumpDir = p.wallRotation === 90 ? -1 : 1;
        p.wallRotation = 0;
        p.vx = jumpDir * 240;
        p.vy = -meta.jumpPower;
        soundManager.playSound('jump');
      }
    } else if (p.wallRotation === 180) {
      // Driving inverted along ceiling
      p.vy = 0;
      p.vx = moveDir * wallSpeed;
      p.x += p.vx * dt;
      const headRow = Math.floor((p.y - p.height - 4) / TILE_SIZE);
      const colCenter = Math.floor(p.x / TILE_SIZE);
      if (!isSolidAt(state, colCenter, headRow) || isJustPressed(input, prevInput, 'jump') || isJustPressed(input, prevInput, 'down')) {
        p.wallRotation = 0;
        p.vy = 40;
      }
    }
  } else {
    // Slide / Dash trigger for MegaMan & Bass (MegaManBase.as SLIDE_SPEED = 300)
    if (
      (p.type === 'megaman' || p.type === 'bass') &&
      !skinDisableSlide &&
      p.onGround &&
      input.down &&
      isJustPressed(input, prevInput, 'jump')
    ) {
      p.slideTimer = 0.34;
      p.vx = p.facing * 300;
    } else if (isRokkoChan && p.slideTimer > 0 && isJustPressed(input, prevInput, 'jump') && !input.down) {
      // Rokko Chan dash-jump leaps at JUMP_PWR_HIGH_JUMP (650)
      p.slideTimer = 0;
      p.vy = -650;
      p.onGround = false;
      p.jumpsRemaining = 0;
      soundManager.playSound('jump');
    }

    // Horizontal Movement
    const isRunning = (p.type === 'mario' || p.type === 'luigi' || p.type === 'ryu' || p.type === 'sophia') && input.run;
    const baseWalk = isQuickMan ? meta.walkSpeed * 1.3 : meta.walkSpeed;
    const maxSpd = p.slideTimer > 0 ? 300 : isRunning ? meta.runSpeed : baseWalk;
    const waterFactor = p.inWater ? 0.68 : 1;

    // Ground stop while attacking or Pit aiming up (Samus.as:496)
    const groundAttackStop =
      p.onGround &&
      ((p.type === 'link' && p.attackTimer > 0) ||
        (p.type === 'simon' && p.attackTimer > 0) ||
        (p.type === 'bass' && p.shootAnimTimer > 0) ||
        (isPit && input.up && !input.down));

    let targetVx =
      groundAttackStop
        ? 0
        : forcedCrouch
          ? moveDir * baseWalk * 0.6 * waterFactor
          : p.crouching && !isPit
            ? 0
            : moveDir * maxSpd * waterFactor;

    if (classicSimonLocked) {
      targetVx = p.classicSimonLockedVx!;
      p.vx = targetVx;
    } else {
      const accel = p.onGround ? (p.type === 'luigi' ? 880 : 1280) : 780;
      if (p.slideTimer <= 0) {
        if (p.vx < targetVx) p.vx = Math.min(targetVx, p.vx + accel * dt);
        else if (p.vx > targetVx) p.vx = Math.max(targetVx, p.vx - accel * dt);
      }
    }

    // Coyote time & Jump buffer
    if (p.onGround || p.onPlatform) {
      p.coyoteTimer = 0.09;
      p.jumpsRemaining = p.maxJumps;
      p.stompCombo = 0;
      p.classicSimonLockedVx = null;
      p.launchedFromGreenSpring = false;
      if (p.type === 'sophia') {
        p.hoverFuel = Math.min(p.maxHoverFuel, p.hoverFuel + 12 * dt);
      }
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    if (isJustPressed(input, prevInput, 'jump')) {
      p.jumpBufferTimer = 0.11;
    } else {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    }

    // Execute Jump / Wall Jump / Wall Climb / Swim
    if (p.jumpBufferTimer > 0 && p.slideTimer <= 0) {
      if (p.inWater) {
        p.jumpBufferTimer = 0;
        const swimPower =
          p.type === 'mario' || p.type === 'luigi'
            ? 200
            : p.type === 'link'
              ? 500
              : p.type === 'ryu'
                ? 400
                : 265;
        p.vy = -swimPower;
        soundManager.playSound('swim');
      } else if (p.wallClinging && p.type === 'ryu') {
        p.jumpBufferTimer = 0;
        p.wallClinging = false;
        p.vy = -meta.jumpPower;
        p.vx = -p.wallSide * 240;
        p.facing = (-p.wallSide) as 1 | -1;
        soundManager.playSound('jump');
      } else if (p.coyoteTimer > 0 || p.jumpsRemaining > 0) {
        if (p.coyoteTimer <= 0) {
          p.jumpsRemaining = Math.max(0, p.jumpsRemaining - 1);
        } else {
          p.jumpsRemaining = Math.max(0, p.maxJumps - 1);
        }
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
        p.onGround = false;
        p.onPlatform = false;

        let jumpVy = meta.jumpPower;
        if ((p.type === 'mario' || p.type === 'luigi') && Math.abs(p.vx) >= 175) {
          jumpVy = 700; // MarioBase.JUMP_PWR_RUN
        } else if (isQuickMan) {
          jumpVy = 650; // MegaManBase.JUMP_PWR_HIGH_JUMP
        } else if (p.type === 'samus') {
          jumpVy = p.upgrades.includes('highJump') ? 580 : 500;
        } else if (p.type === 'megaman') {
          jumpVy = 650;
        } else if (p.type === 'simon' && state.activeCheats?.classicSimon) {
          p.classicSimonLockedVx = moveDir * meta.walkSpeed;
          p.vx = p.classicSimonLockedVx;
        }

        const highJumpBonus = p.upgrades.includes('highJump') && p.type !== 'samus' ? 1.12 : 1;
        p.vy = -jumpVy * highJumpBonus;

        if (p.type === 'samus' && moveDir !== 0 && !p.morphBall) {
          p.jumpSpinTimer = 0.6;
        }
        soundManager.playSound(p.type === 'link' ? 'linkJump' : p.powerTier > 0 ? 'bigJump' : 'jump');
      }
    }

    // Variable jump height cut
    if (!input.jump && p.vy < -180 && !p.inWater) {
      p.vy += meta.gravity * 1.45 * dt;
    }

    // Sophia III Hover Thrusters (Sophia.as: HOVER_MAX = 8 ticks)
    if (p.type === 'sophia' && !p.onGround && input.jump && p.vy > -20 && p.hoverFuel > 0 && p.upgrades.includes('hover')) {
      p.vy -= 1420 * dt;
      p.vy = Math.max(-140, p.vy);
      p.hoverFuel = Math.max(0, p.hoverFuel - 4.2 * dt);
    }

    // Gravity (matching character water gravities)
    let grav = meta.gravity;
    if (p.inWater) {
      if (p.type === 'link' || p.type === 'ryu') grav = 500;
      else if (p.type === 'samus') grav = 400;
      else if (p.type === 'mario' || p.type === 'luigi') grav = 350;
      else grav = meta.gravity * 0.36;
    } else if (p.wallClinging) {
      grav = 0; // Ryu holds position cleanly until pressing up/down!
    }

    if (p.wallClinging && p.type === 'ryu') {
      const climbDir = (input.down ? 1 : 0) - (input.up ? 1 : 0);
      p.vy = climbDir * 120; // Ryu.CLIMB_SPEED = 120
    } else {
      p.vy = Math.min(p.inWater ? 260 : 720, p.vy + grav * dt);
    }

    // Pit Vacuum Zones in water levels (PitVacuum.as: horzPullPwr=400, vertPullPwr=600)
    if (p.inWater && (p.type === 'mario' || p.type === 'luigi') && state.pitVacuums.length > 0) {
      const halfW = p.width / 2;
      for (const pv of state.pitVacuums) {
        if (p.x + halfW >= pv.x && p.x - halfW <= pv.x + pv.width && p.y > state.worldHeight - TILE_SIZE * 3) {
          if (pv.dir === 'left') p.vx -= 400 * dt;
          else if (pv.dir === 'right') p.vx += 400 * dt;
          p.vy += 600 * dt;
          break;
        }
      }
    }

    // Move & Collide X
    p.x += p.vx * dt;
    const halfW = p.width / 2;

    const topRow = Math.floor((p.y - p.height + 3) / TILE_SIZE);
    const botRow = Math.floor((p.y - 3) / TILE_SIZE);

    const prevWallCling = p.wallClinging;
    const prevWallSide = p.wallSide;
    p.wallClinging = false;
    if (p.vx > 0 || (prevWallCling && prevWallSide === 1 && input.right)) {
      const rightCol = Math.floor((p.x + halfW + 0.5) / TILE_SIZE);
      for (let r = topRow; r <= botRow; r++) {
        if (isSolidAt(state, rightCol, r)) {
          p.x = rightCol * TILE_SIZE - halfW - 0.01;
          p.vx = 0;
          if (p.type === 'ryu' && !p.onGround && input.right) {
            p.wallClinging = true;
            p.wallSide = 1;
          } else if (p.type === 'sophia' && p.upgrades.includes('wallClimb') && input.right && !p.inWater) {
            p.wallRotation = 90;
            p.vy = 0;
          }
          break;
        }
      }
    } else if (p.vx < 0 || (prevWallCling && prevWallSide === -1 && input.left)) {
      const leftCol = Math.floor((p.x - halfW - 0.5) / TILE_SIZE);
      for (let r = topRow; r <= botRow; r++) {
        if (isSolidAt(state, leftCol, r)) {
          p.x = (leftCol + 1) * TILE_SIZE + halfW + 0.01;
          p.vx = 0;
          if (p.type === 'ryu' && !p.onGround && input.left) {
            p.wallClinging = true;
            p.wallSide = -1;
          } else if (p.type === 'sophia' && p.upgrades.includes('wallClimb') && input.left && !p.inWater) {
            p.wallRotation = -90;
            p.vy = 0;
          }
          break;
        }
      }
    }

    // Clamp to left edge (or minCameraX if classicScreenScroll cheat!) / world width
    const minLeftBound = state.activeCheats?.classicScreenScroll ? state.minCameraX : 0;
    if (p.x - halfW < minLeftBound) {
      p.x = minLeftBound + halfW;
      if (p.vx < 0) p.vx = 0;
    }
    if (p.x + halfW > state.worldWidth) {
      p.x = state.worldWidth - halfW;
      p.vx = 0;
    }

    // Move & Collide Y
    const prevY = p.y;
    p.y += p.vy * dt;
    p.onGround = false;
    p.onPlatform = false;

    const leftCol = Math.floor((p.x - halfW + 2) / TILE_SIZE);
    const rightCol = Math.floor((p.x + halfW - 2) / TILE_SIZE);

    if (p.vy >= 0) {
      const footRow = Math.floor(p.y / TILE_SIZE);
      for (let c = leftCol; c <= rightCol; c++) {
        if (isSolidAt(state, c, footRow)) {
          p.y = footRow * TILE_SIZE;
          p.vy = 0;
          p.onGround = true;
          p.wallClinging = false;
          break;
        }
      }

      // Level.as:2226 checkCrossSmallGap: running heroes cross 1-tile floor gaps without falling
      if (
        !p.onGround &&
        p.type !== 'sophia' &&
        !p.inWater &&
        Math.abs(p.vx) >= 145 &&
        prevY <= footRow * TILE_SIZE + 4
      ) {
        const curCol = Math.floor(p.x / TILE_SIZE);
        if (isSolidAt(state, curCol - 1, footRow) && isSolidAt(state, curCol + 1, footRow)) {
          p.y = footRow * TILE_SIZE;
          p.vy = 0;
          p.onGround = true;
          p.wallClinging = false;
        }
      }

      // Check moving platforms (one-way top landing & carry)
      if (!p.onGround) {
        for (const plat of state.platforms) {
          const vertSlack = Math.max(4, Math.abs(plat.vy) * dt + 4);
          if (
            p.x + halfW > plat.x &&
            p.x - halfW < plat.x + plat.width &&
            prevY <= plat.y + 12 &&
            p.y >= plat.y - vertSlack
          ) {
            p.y = plat.y;
            p.vy = 0;
            p.onGround = true;
            p.onPlatform = true;
            p.wallClinging = false;
            p.x += plat.vx * dt;
            plat.charOnPlat = true;
            plat.triggered = true;
            break;
          }
        }
      }
    } else if (p.vy < 0) {
      const headRow = Math.floor((p.y - p.height) / TILE_SIZE);
      const candidates: number[] = [];
      for (let c = leftCol; c <= rightCol; c++) {
        const tile = state.tiles[headRow]?.[c];
        if (tile && !tile.broken && (isSolidAt(state, c, headRow) || tile.hidden)) {
          candidates.push(c);
        }
      }

      // AS3 corner rounding nudge (up to CORNER_ROUNDING_AMOUNT = 9px) when grazing outer edge of a single ceiling block
      if (candidates.length === 1 && p.type !== 'sophia') {
        const blkCol = candidates[0];
        const blkLeft = blkCol * TILE_SIZE;
        const blkRight = blkLeft + TILE_SIZE;
        const pLeft = p.x - halfW;
        const pRight = p.x + halfW;
        const rightCornerOverlap = pRight - blkLeft;
        const leftCornerOverlap = blkRight - pLeft;
        const leftNeighbor = state.tiles[headRow]?.[blkCol - 1];
        const rightNeighbor = state.tiles[headRow]?.[blkCol + 1];

        if (
          rightCornerOverlap > 0 &&
          rightCornerOverlap <= CORNER_ROUNDING_AMOUNT &&
          !isSolidAt(state, blkCol - 1, headRow) &&
          !leftNeighbor?.hidden
        ) {
          p.x = blkLeft - halfW - 0.5;
          candidates.length = 0;
        } else if (
          leftCornerOverlap > 0 &&
          leftCornerOverlap <= CORNER_ROUNDING_AMOUNT &&
          !isSolidAt(state, blkCol + 1, headRow) &&
          !rightNeighbor?.hidden
        ) {
          p.x = blkRight + halfW + 0.5;
          candidates.length = 0;
        }
      }

      if (candidates.length > 0) {
        const brickState = getHeroBrickState(state, p);
        p.y = (headRow + 1) * TILE_SIZE + p.height + 0.01;
        p.vy = 20;
        if (brickState !== 'none') {
          const canBreak = brickState === 'breaker';
          if (p.type === 'sophia') {
            for (const c of candidates) {
              hitBlockFromBelow(state, c, headRow, canBreak);
            }
          } else {
            let bestCol = candidates[0];
            let bestDist = Math.abs((bestCol * TILE_SIZE + TILE_SIZE / 2) - p.x);
            for (let i = 1; i < candidates.length; i++) {
              const c = candidates[i];
              const dist = Math.abs((c * TILE_SIZE + TILE_SIZE / 2) - p.x);
              if (dist < bestDist) {
                bestDist = dist;
                bestCol = c;
              }
            }
            hitBlockFromBelow(state, bestCol, headRow, canBreak);
          }
        }
      }
    }

    // Water top ceiling clamp (can't jump out of underwater ceiling unless using Wing air-swim!)
    if (p.inWater && p.wingTimer <= 0 && !state.activeCheats?.waterMode && p.y - p.height < TILE_SIZE * 1.5) {
      p.y = TILE_SIZE * 1.5 + p.height;
      if (p.vy < 0) p.vy = 0;
    }

    // Check Springs (SpringRed & SpringGreen delayed compress launch)
    for (const spr of state.springs) {
      if (
        !spr.pendingLaunch &&
        aabbOverlap(
          p.x - halfW,
          p.y - p.height,
          p.width,
          p.height,
          spr.x - spr.width / 2,
          spr.y - spr.height,
          spr.width,
          spr.height
        ) &&
        p.vy >= 0
      ) {
        p.y = spr.y - spr.height + 6;
        p.vy = 0;
        p.onGround = true;
        spr.compressTimer = 0.08;
        spr.pendingLaunch = true;
        spr.pendingJumpBoost = input.jump;
      }
    }

    // Walk animation step
    if (p.onGround && Math.abs(p.vx) > 15) {
      p.animTimer += dt * (Math.abs(p.vx) / 140);
      p.walkFrame = Math.floor(p.animTimer * 6) % 4;
    } else {
      p.walkFrame = 0;
    }
  }

  // Check Lava Hazard
  const feetCol = Math.floor(p.x / TILE_SIZE);
  const feetRow = Math.floor((p.y - 4) / TILE_SIZE);
  if (state.tiles[feetRow]?.[feetCol]?.kind === 'lava' && !state.activeCheats?.invincible) {
    damagePlayer(state, p.x, true);
    return;
  }

  // Check Bottom Pit / PitTransfer / Cheats.bouncyPits (Character.as:2347,2951)
  if (p.y - p.height > state.worldHeight + 16) {
    const pit = state.teleporters.find((tp) => tp.kind === 'pitStart');
    const pitEnd = pit ? state.teleporters.find((tp) => tp.kind === 'pitEnd' && tp.number === pit.number) : undefined;
    if (pitEnd) {
      p.x = pitEnd.col * TILE_SIZE + TILE_SIZE / 2;
      p.y = (pitEnd.row + 1) * TILE_SIZE;
      p.vy = 0;
      soundManager.playSound('pipe');
    } else if (state.activeCheats?.bouncyPits && !p.climbingVine) {
      p.y = state.worldHeight;
      p.vy = -1000;
      p.wallRotation = 0;
      soundManager.playSound('spring');
    } else {
      damagePlayer(state, p.x, true);
      return;
    }
  }

  // Check Pipe Warps
  for (const warp of state.pipeWarps) {
    if (warp.isExitOnly) continue;
    const wx = warp.col * TILE_SIZE;
    const wy = warp.row * TILE_SIZE;
    if (warp.dir === 'down' && input.down && p.onGround) {
      if (Math.abs(p.x - (wx + TILE_SIZE)) < 22 && Math.abs(p.y - wy) < 10) {
        p.pipeState = { phase: 'enter', dir: 'down', timer: 0.45, dest: warp.dest, number: warp.number };
        soundManager.playSound('pipe');
        return;
      }
    } else if (warp.dir === 'right' && input.right && p.onGround) {
      if (Math.abs(p.x + p.width / 2 - wx) < 16 && Math.abs(p.y - (wy + TILE_SIZE)) < 18) {
        p.pipeState = { phase: 'enter', dir: 'right', timer: 0.45, dest: warp.dest, number: warp.number };
        soundManager.playSound('pipe');
        return;
      }
    }
  }

  // Check Teleporter Checkpoints & Same-Area Teleporters
  for (const tp of state.teleporters) {
    if (tp.kind === 'checkpoint' && !tp.hit) {
      const tx = tp.col * TILE_SIZE;
      const ty = tp.row * TILE_SIZE;
      if (aabbOverlap(p.x - p.width / 2, p.y - p.height, p.width, p.height, tx, ty, TILE_SIZE, TILE_SIZE)) {
        tp.hit = true;
      }
    }
  }

  for (const tp of state.teleporters) {
    if (tp.kind === 'start' || tp.kind === 'startOne') {
      const tx = tp.col * TILE_SIZE;
      const ty = tp.row * TILE_SIZE;
      if (aabbOverlap(p.x - p.width / 2, p.y - p.height, p.width, p.height, tx, ty, TILE_SIZE, TILE_SIZE)) {
        const checkpoints = state.teleporters.filter((c) => c.kind === 'checkpoint' && c.number === tp.number);
        const conditionMet =
          checkpoints.length === 0 ||
          (tp.kind === 'startOne' ? checkpoints.some((c) => c.hit) : checkpoints.every((c) => c.hit));
        if (conditionMet) {
          const dest = state.teleporters.find((d) => d.kind === 'end' && d.number === tp.number);
          if (dest) {
            for (const c of checkpoints) c.hit = false;
            p.x = dest.col * TILE_SIZE + TILE_SIZE / 2;
            p.y = (dest.row + 1) * TILE_SIZE;
            p.vx = 0;
            p.vy = 0;
            soundManager.playSound('pipe');
            break;
          }
        }
      }
    }
  }

  // Check Halfway Checkpoint (honors lockedCheckpoint unless Cheats.extraCheckpoints)
  if (
    state.checkpoint &&
    !state.checkpoint.reached &&
    (!state.checkpoint.locked || state.activeCheats?.extraCheckpoints)
  ) {
    if (p.x >= state.checkpoint.col * TILE_SIZE) {
      state.checkpoint.reached = true;
      soundManager.playSound('checkpoint');
      spawnStarBurst(state, state.checkpoint.col * TILE_SIZE + 16, state.checkpoint.row * TILE_SIZE, '#4ADE80');
      spawnScoreEffect(state, p.x, p.y - p.height - 14, 500, 'CHECKPOINT');
    }
  }

  // Check Flagpole Goal (FlagPole.as)
  if (state.flagpole && !state.flagpole.triggered) {
    if (Math.abs(p.x - state.flagpole.x) < 18 && p.y >= state.flagpole.topY) {
      state.flagpole.triggered = true;
      state.timeAtGoalTouch = Math.max(0, Math.floor(state.timeLeft));
      const ratio = 1 - Math.max(0, Math.min(1, (p.y - state.flagpole.topY) / Math.max(1, state.flagpole.bottomY - state.flagpole.topY)));
      const bonus = findGoalBonus(ratio);
      spawnScoreEffect(state, state.flagpole.x, p.y - 32, bonus);
      soundManager.stopBgm();
      soundManager.playSound('flagpole');
      p.vx = 0;
      p.vy = 0;
      p.wallRotation = 0;
      p.goalState = { phase: 'sliding', timer: 0, flagY: state.flagpole.flagY };
      return;
    }
  }

  // Check Bowser Axe Goal
  if (state.axe && !state.axe.triggered) {
    if (Math.abs(p.x - state.axe.x) < 26 && Math.abs(p.y - state.axe.y) < 38) {
      state.axe.triggered = true;
      soundManager.stopBgm();
      soundManager.playSound('worldClear');
      spawnExplosion(state, state.axe.x, state.axe.y - 16, '#FACC15');

      const bridgeTiles: Array<{ row: number; col: number }> = [];
      for (let c = state.cols - 1; c >= 0; c--) {
        for (let r = 0; r < state.rows; r++) {
          if (state.tiles[r][c]?.kind === 'bridge') {
            bridgeTiles.push({ row: r, col: c });
          }
        }
      }
      state.bridgeCollapse = { tiles: bridgeTiles, timer: 0.05 };
      p.vx = 0;
      p.vy = 0;
      p.wallRotation = 0;
      p.goalState = { phase: 'bridge_break', timer: 0, flagY: 0 };
      return;
    }
  }

  // Smooth Camera Tracking (honors classicScreenScroll lock!)
  const desiredCamX = Math.max(0, Math.min(state.worldWidth - SCREEN_WIDTH, p.x - SCREEN_WIDTH * 0.4));
  let nextCamX = state.cameraX + (desiredCamX - state.cameraX) * Math.min(1, dt * 10);
  if (state.activeCheats?.classicScreenScroll) {
    nextCamX = Math.max(state.minCameraX, nextCamX);
    state.minCameraX = nextCamX;
  }
  state.cameraX = nextCamX;

  const targetCamY = Math.max(0, Math.min(state.worldHeight - SCREEN_HEIGHT, p.y - SCREEN_HEIGHT * 0.65));
  state.cameraY += (targetCamY - state.cameraY) * Math.min(1, dt * 8);
}
