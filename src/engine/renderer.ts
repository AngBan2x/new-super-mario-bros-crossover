/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CHAR_META, SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE, hasMegaManDashJump, resolveAreaTheme } from '../data/catalog';
import {
  EnemyEntity,
  GameSettingsState,
  GameState,
  HeroEntity,
  LavaFireBallEntity,
  PickupEntity,
  ProjectileEntity,
  SceneryItem,
  TileData,
} from '../types';
import { assets } from './assets';
import { getMegaManEnergyKey } from './megaManEnergy';
import { getMegaManEnergyBarY, getMegaManWeaponIconFrame } from './megaManWeapons';
import { getSophiaBackWheelFrame, getSophiaDamagePaletteColumn, getSophiaHoverBarFrame, getSophiaRenderPose, getSophiaRenderTransform, getSophiaSelectedAmmo } from './sophia';

/** MegaManSimpleGraphics.TYPE_CHARGE_KICK follows source.nx + 16*scaleX and source.ny - source.height/2. */
export function getMegaManChargeKickGraphicPosition(
  player: Pick<HeroEntity, 'x' | 'y' | 'facing' | 'height'>,
): { x: number; y: number } {
  return {
    x: player.x + 16 * player.facing,
    y: player.y - player.height / 2,
  };
}

/** MegaManSimpleGraphics frames 10–12 loop on its source 80ms animation timer. */
export function getMegaManChargeKickGraphicFrame(elapsed: number): number {
  return 10 + (Math.floor(Math.max(0, elapsed) / 0.08) % 3);
}

/** Ryu's attack clip has six 45ms frames; Sword Extension adds the blade on frames 4–5. */
export function getRyuSwordAttackFrame(
  elapsed: number,
  pose: 'stand' | 'fall' | 'crouch',
): string {
  const suffix = ['Start', '-2', '-3', '-4', '-5', 'End'][
    Math.min(5, Math.floor(Math.max(0, elapsed) / 0.045))
  ];
  return `${pose === 'fall' ? 'fallAttack' : pose === 'crouch' ? 'crouchAttack' : 'attack'}${suffix}`;
}

/** Simon's whip uses three 115ms frames; only the final frame enables contact. */
export function getSimonWhipAttackFrame(
  remaining: number,
  crouching: boolean,
  whipTier: number,
): { label: string; whipLabel: string } {
  const prefix = crouching ? 'crouchAttack' : 'attack';
  if (remaining > 0.23) return { label: `${prefix}Start`, whipLabel: `hang_${whipTier}` };
  if (remaining > 0.115) return { label: `${prefix}-2`, whipLabel: `wave_${whipTier}` };
  return { label: `${prefix}End`, whipLabel: `straight_${whipTier}` };
}

/** Link.changeTunicColor() uses source palette columns 1/2/3 for green/blue/red tunics. */
export function getLinkTunicPaletteColumn(upgrades: readonly string[]): number {
  if (upgrades.includes('UPG_redRing') || upgrades.includes('redRing')) return 3;
  if (upgrades.includes('UPG_blueRing') || upgrades.includes('blueRing')) return 2;
  return 1;
}

/** Samus.flash() advances the four paletteScrewAttack rows at the source 30fps cadence. */
export function getSamusScrewAttackPaletteColumn(elapsed: number): number {
  return 1 + ((Math.floor((Math.max(0, elapsed) + 1e-6) * 30) + 1) % 4);
}

interface DrawEnv {
  charId: HeroEntity['type'];
  charSkin: number;
  charVariantCol: number;
  charFlashPaletteItem?: number;
  charFlashSourcePaletteItem?: number;
  charFlashSourceVariantCol?: number;
  mapSkin: number;
  enemySkin: number;
  interfaceSkin: number;
  themeNum: number;
  setNum: number;
  gameBoyFilter: boolean;
}

/** Scenery.flag advances through its four timeline frames on the shared 130ms timer. */
/**
 * LinkSimpleGraphics.flash() advances the extracted FLASH_GENERAL palette
 * on its own 30ms timer. The first palette update occurs after the first tick.
 */
export function getLinkEnemyExplosionFlashPaletteColumn(
  paletteColumns: readonly number[],
  elapsedSeconds: number,
): number | null {
  if (paletteColumns.length === 0 || elapsedSeconds < 0.03) return null;
  const timerTicks = Math.floor((elapsedSeconds + 1e-8) / 0.03);
  return paletteColumns[timerTicks % paletteColumns.length] ?? null;
}

/**
 * BowserAxe.animate() holds its start label for the palette-defined number
 * of extra 130ms ticks, then advances through its non-empty animation frames.
 * Frame labels are 1-based in the extracted manifest; the return value is 0-based.
 */
export function getBowserAxeLoopFrame(
  elapsedSeconds: number,
  startFrame: number,
  endFrame: number,
  initialFrameDelayTicks: number,
): number {
  const frameCount = Math.max(1, endFrame - startFrame + 1);
  const delayTicks = Math.max(0, Math.floor(initialFrameDelayTicks));
  const timerTicks = Math.max(0, Math.floor((elapsedSeconds + 1e-8) / 0.13));
  const cycleTicks = frameCount + delayTicks;
  const cycleTick = timerTicks % cycleTicks;
  return startFrame - 1 + Math.max(0, cycleTick - delayTicks);
}

export function getFlagpoleFlagFrame(slowestTicks: number): number {
  return 94 + (Math.max(0, Math.floor(slowestTicks)) % 4);
}

/** Resolves Scenery timeline frames using the shared Level timer tick counters. */
export function getAnimatedSceneryFrame(token: string, animationFrame: number): number | null {
  const frame = Math.max(0, Math.floor(animationFrame));

  const bushStarts: Record<string, number> = {
    bushGreenLeft: 1,
    bushGreenMid: 5,
    bushGreenRight: 9,
    bushGreenSmall: 13,
  };
  if (bushStarts[token] !== undefined) return bushStarts[token] + (frame % 4);

  const waveStarts: Record<string, number> = {
    wavesDayOdd: 50,
    wavesDayEven: 58,
    wavesNight: 74,
    wavesLava: 66,
  };
  if (waveStarts[token] !== undefined) return waveStarts[token] + (frame % 8);
  return null;
}

const SOPHIA_UPGRADE_ICON_ORDER = [
  ['UPG_missile', 'missile'],
  ['UPG_homingMissile', 'homingMissile'],
  ['UPG_crusher', 'crusher'],
  ['UPG_hover', 'hover'],
  ['UPG_wallClimb', 'wallClimb'],
  ['UPG_ceilingClimb', 'ceilingClimb'],
] as const;

/** Sophia.ICON_ORDER_ARR from the original HUD, filtered to collected upgrades. */
export function getSophiaUpgradeIconFrames(upgrades: readonly string[]): string[] {
  return SOPHIA_UPGRADE_ICON_ORDER
    .filter(([upgrade]) => upgrades.includes(upgrade))
    .map(([, frame]) => frame);
}

export function renderGame(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  settings: GameSettingsState
): void {
  ctx.imageSmoothingEnabled = false;

  const p = state.player;
  const resolvedTheme = resolveAreaTheme(state.levelId, state.areaId, state.areaType);

  let charVariantCol = 0;
  let charFlashPaletteItem: number | undefined;
  if (p.starTimer > 0) {
    charVariantCol = 2 + (Math.floor(state.elapsedTime * 18) % 3);
  } else if (p.type === 'samus') {
    if (p.samusScrewAttackFlashActive) {
      charVariantCol = getSamusScrewAttackPaletteColumn(p.samusScrewAttackFlashElapsed ?? 0);
      charFlashPaletteItem = 4;
    } else {
      const variaSuit = p.upgrades.includes('variaSuit') || (settings.powerupMode === 'classic' && p.powerTier >= 2);
      charVariantCol = variaSuit ? (p.samusMissileMode ? 4 : 3) : (p.samusMissileMode ? 2 : 1);
    }
  } else if (p.type === 'link') {
    charVariantCol = getLinkTunicPaletteColumn(p.upgrades);
  } else if (p.powerTier >= 2 && p.type !== 'sophia') {
    // Sophia's Fire Flower grants weapon/climb upgrades; it does not recolor
    // the vehicle or its HUD clips. SophiaBullet owns its separate flash palette.
    charVariantCol = 1;
  }

  const env: DrawEnv = {
    charId: p.type,
    charSkin: p.skinNum,
    charVariantCol,
    charFlashPaletteItem,
    mapSkin: settings.mapSkin,
    enemySkin: settings.enemySkin,
    interfaceSkin: settings.interfaceSkin,
    themeNum: state.themeNum,
    setNum: state.themeSet,
    gameBoyFilter: settings.gameBoyFilter,
  };

  // 1. Sky / Background Color
  ctx.fillStyle = settings.gameBoyFilter ? '#cadc9f' : resolvedTheme.bgColor;
  ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);

  // 2. Parallax Background Images
  const bgUrls = assets.getBackgroundLayerUrls(settings.mapSkin, state.themeNum, state.themeSet);
  for (let i = 0; i < bgUrls.length; i++) {
    const bgImg = assets.getImageSync(bgUrls[i]);
    if (bgImg && bgImg.naturalWidth > 0) {
      const parallax = i === 0 ? 0.25 : 0.45;
      const bgW = bgImg.naturalWidth * 2;
      const bgH = bgImg.naturalHeight * 2;
      const offsetX = -((state.cameraX * parallax) % bgW);
      const drawY = Math.max(0, SCREEN_HEIGHT - bgH);
      for (let x = offsetX; x < SCREEN_WIDTH; x += bgW) {
        ctx.drawImage(bgImg, 0, 0, bgImg.naturalWidth, bgImg.naturalHeight, Math.round(x), drawY, bgW, bgH);
      }
    }
  }

  ctx.save();
  ctx.translate(-Math.round(state.cameraX), -Math.round(state.cameraY));

  // The original CastleFlag is inserted near the back of the level and
  // raised after a standard flagpole clear; dungeons/big-castle exits omit it.
  if (state.castleFlag && (state.mode === 'level_clear' || state.mode === 'victory')) {
    assets.drawClipFrame(
      ctx,
      'CastleFlag',
      Math.floor(state.elapsedTime * 2) % 2,
      state.castleFlag.x,
      state.castleFlag.y,
      env
    );
  }

  const minCol = Math.max(0, Math.floor(state.cameraX / TILE_SIZE) - 2);
  const maxCol = Math.min(state.cols - 1, Math.ceil((state.cameraX + SCREEN_WIDTH) / TILE_SIZE) + 2);

  // 3. Original SMBC scenery depth groups.
  const sceneryBack: SceneryItem[] = [];
  const sceneryNormal: SceneryItem[] = [];
  const sceneryFront: SceneryItem[] = [];
  const sceneryTop: SceneryItem[] = [];
  for (const sc of state.scenery) {
    const token = sc.token.split('&&')[0];
    const layerableTop = (settings.mapSkin === 1 || settings.mapSkin === 13) &&
      (token.startsWith('wavesDay') || token === 'wavesLava' || token === 'colorRed');
    if (layerableTop) sceneryTop.push(sc);
    else if (token === 'railing' || token === 'castleSmall' || token === 'castleBig') sceneryFront.push(sc);
    else if (
      token === 'wavesNight' || token === 'colorLightBlue' || token.startsWith('wavesDay') ||
      token === 'wavesLava' || token === 'colorRed' || token.startsWith('cloud') ||
      token.startsWith('hill') || token.startsWith('bush') || token === 'fence' ||
      token.startsWith('tree')
    ) sceneryBack.push(sc);
    else sceneryNormal.push(sc);
  }
  const drawSceneryGroup = (items: SceneryItem[]) => {
    for (const sc of items) {
      if (sc.x < state.cameraX - 160 || sc.x > state.cameraX + SCREEN_WIDTH + 160) continue;
      drawSceneryItem(ctx, sc, state, env);
    }
  };
  drawSceneryGroup(sceneryBack);
  drawSceneryGroup(sceneryNormal);

  // 4. Vines
  for (const vine of state.vines) {
    if (!vine.active) continue;
    for (let y = vine.y - TILE_SIZE; y >= vine.topY; y -= TILE_SIZE) {
      const drew = assets.drawClipFrame(ctx, 'VineSegment', 0, vine.x, y + TILE_SIZE, env);
      if (!drew) {
        ctx.fillStyle = '#16A34A';
        ctx.fillRect(vine.x - 4, y, 8, TILE_SIZE);
      }
    }
  }

  // The original FlagPole pickup is only the 12x300px hit target.
  // The visible pole pieces are Scenery.flagPole/flagPoleTop, already drawn
  // through the normal scenery pass; only its separately attached flag is here.
  if (state.flagpole) {
    const fp = state.flagpole;
    const flagScenery = state.scenery.find((item) => item.token === 'flag');
    const flagFrame = flagScenery?.animationFrame ?? state.sceneryAnimation.slowestTicks;
    const drewFlag = assets.drawClipFrame(ctx, 'Scenery', getFlagpoleFlagFrame(flagFrame), fp.x - TILE_SIZE, fp.flagY, env);
    if (!drewFlag) {
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(fp.x - TILE_SIZE, fp.flagY, 24, 14);
    }
  }
  drawSceneryGroup(sceneryFront);

  // Original depth order: coins are behind ground, unlike emerging power-ups.
  for (const pk of state.pickups) {
    if (pk.kind !== 'coin') continue;
    if (pk.x < state.cameraX - 48 || pk.x > state.cameraX + SCREEN_WIDTH + 48) continue;
    drawPickup(ctx, pk, state.elapsedTime, env);
  }

  // FlyingCoin inherits behindGround in AS3, so coin collection animation stays behind ground.
  for (const ef of state.effects) {
    if (ef.kind !== 'coin_pop') continue;
    if (ef.explodedAt !== undefined) {
      assets.drawClipFrame(
        ctx,
        'CoinExplosion',
        Math.min(1, Math.floor((ef.age - ef.explodedAt) / 0.1)),
        ef.explosionX ?? ef.x,
        ef.explosionY ?? ef.y,
        env
      );
      continue;
    }
    const drew = assets.drawClipFrame(ctx, 'FlyingCoin', Math.floor(ef.age * 16) % 5, ef.x, ef.y, env);
    if (!drew) {
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(ef.x - 5, ef.y - 12, 10, 14);
    }
  }

  // AS3 AnimatedObject.behindGround: Piranha plants render behind pipe/ground tiles.
  for (const en of state.enemies) {
    if (!en.behindGround) continue;
    if (en.x < state.cameraX - 80 || en.x > state.cameraX + SCREEN_WIDTH + 80) continue;
    drawEnemy(ctx, en, state.elapsedTime, env);
  }

  // 6. Tiles (Invisible mode skin 7 hides standard ground/brick until revealed)
  const invisibleSkin = settings.mapSkin === 7;
  for (let r = 0; r < state.rows; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      const tile = state.tiles[r][c];
      if (!tile || tile.kind === 'empty' || tile.broken) continue;
      if (tile.hidden && !tile.revealed) continue;
      if (invisibleSkin && (tile.kind === 'ground' || tile.kind === 'brick')) continue;
      // AS3 Brick.startBounce() moves a bouncing brick/item block into
      // AFTER_GROUND_STG_DCT until it lands. Defer it to the matching pass.
      if ((tile.bumpOffset ?? 0) < 0) continue;
      drawTile(ctx, tile, c, r, state.elapsedTime, env);
    }
  }

  // AS3 AFTER_GROUND_STG_DCT contains both bouncing Ground objects and
  // emerging animated pickups. Draw bumping bricks/blocks after normal ground.
  for (let r = 0; r < state.rows; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      const tile = state.tiles[r][c];
      if (!tile || tile.kind === 'empty' || tile.broken || (tile.bumpOffset ?? 0) >= 0) continue;
      if (tile.hidden && !tile.revealed) continue;
      if (invisibleSkin && (tile.kind === 'ground' || tile.kind === 'brick')) continue;
      drawTile(ctx, tile, c, r, state.elapsedTime, env);
    }
  }

  // BowserBridge.startBreak() replaces each ground tile with its own
  // 50ms MovieClip, so render these behind actors at the original ground depth.
  for (const ef of state.effects) {
    if (ef.kind !== 'bridge_break_clip') continue;
    const interval = ef.bridgeClipFrameInterval ?? 0.05;
    const frame = Math.min(
      ef.bridgeClipFrameEnd ?? 0,
      (ef.bridgeClipFrameStart ?? 0) + Math.floor(ef.age / interval),
    );
    assets.drawClipFrame(ctx, 'BowserBridge', frame, ef.x, ef.y, env);
  }

  // 7. Springs
  for (const spr of state.springs) {
    const clip = spr.kind === 'red' ? 'SpringRed' : 'SpringGreen';
    const frame = spr.pendingPlayerVx !== undefined ? Math.min(4, Math.floor((0.2 - spr.compressTimer) / 0.05)) : 0;
    const drew = assets.drawClipFrame(ctx, clip, frame, spr.x, spr.y - 32, env);
    if (!drew) {
      ctx.fillStyle = spr.kind === 'red' ? '#EF4444' : '#22C55E';
      ctx.fillRect(spr.x - 14, spr.y - (spr.compressTimer > 0 ? 16 : 28), 28, spr.compressTimer > 0 ? 16 : 28);
    }
  }

  // 8. Moving Platforms
  for (const plat of state.platforms) {
    const wTiles = Math.max(2, Math.round(plat.width / TILE_SIZE));
    const frameLabel = wTiles >= 6 ? 'normal-6' : wTiles === 4 ? 'normal-4' : wTiles === 2 ? 'normal-2' : 'normal-3';
    const drew = assets.drawClipFrame(ctx, 'Platform', frameLabel, plat.x + plat.width / 2, plat.y + 4, env);
    if (!drew) {
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(plat.x, plat.y, plat.width, plat.height);
      ctx.fillStyle = '#78350F';
      ctx.fillRect(plat.x, plat.y + 4, plat.width, 4);
    }
  }

  // Original Pickup.exitBrickStart() marks emerging pickups bottomAo.
  // Their layer is after platforms and before ordinary animated actors.
  for (const pk of state.pickups) {
    if (pk.kind === 'coin') continue;
    if (pk.x < state.cameraX - 48 || pk.x > state.cameraX + SCREEN_WIDTH + 48) continue;
    drawPickup(ctx, pk, state.elapsedTime, env);
  }

  // BowserAxe remains in its looping hit animation after touchPlayer()/axeEnd().
  if (state.axe) {
    const clip = assets.getClip('BowserAxe');
    const interval = 0.13; // BowserAxe.mainAnimTmr = AnimationTimers.ANIM_SLOWEST_TMR
    const startLabel = state.axe.triggered ? 'hitStart' : 'start';
    const endLabel = state.axe.triggered ? 'hitEnd' : undefined;
    const startFrame = clip?.labels[startLabel];
    const endFrame = endLabel ? clip?.labels[endLabel] : undefined;
    let frame: string | number;
    if (startFrame === undefined) {
      frame = state.axe.triggered ? 'hitStart' : Math.floor(state.elapsedTime / interval) % 4;
    } else if (state.axe.triggered) {
      frame = startFrame - 1 + (
        Math.floor(((state.elapsedTime - (state.axe.triggeredAt ?? 0)) / interval)) %
        Math.max(1, endFrame === undefined ? 4 : endFrame - startFrame + 1)
      );
    } else {
      let initialEndFrame = Math.min(startFrame + 3, clip?.frames.length ?? startFrame);
      while (initialEndFrame > startFrame) {
        const candidate = clip?.frames[initialEndFrame - 1];
        if ((candidate?.layers?.length ?? 0) > 0 || (candidate?.subClips?.length ?? 0) > 0) break;
        initialEndFrame--;
      }
      const initialDelay = assets.getBowserAxeStartFrameDelay(settings.mapSkin);
      frame = initialDelay === null
        ? startFrame - 1
        : getBowserAxeLoopFrame(state.elapsedTime, startFrame, initialEndFrame, initialDelay);
    }
    const drew = assets.drawClipFrame(ctx, 'BowserAxe', frame, state.axe.x, state.axe.y, env);
    if (!drew) {
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(state.axe.x - 10, state.axe.y - 28, 20, 20);
    }
  }

  // 11. FireBars
  for (const fb of state.fireBars) {
    for (let idx = 0; idx < fb.length; idx++) {
      const bx = fb.x + Math.cos(fb.angle) * idx * 14;
      const by = fb.y + Math.sin(fb.angle) * idx * 14;
      const drew = assets.drawClipFrame(ctx, 'FireBarChild', Math.floor(state.elapsedTime * 12) % 4, bx, by + 6, env);
      if (!drew) {
        ctx.fillStyle = idx % 2 === 0 ? '#F97316' : '#FACC15';
        ctx.beginPath();
        ctx.arc(bx, by, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 12. Ordinary AnimatedObjects are drawn above platforms. Pipe Piranhas
  // retain AnimatedObject.behindGround and are drawn in the pre-ground pass.
  for (const en of state.enemies) {
    if (en.behindGround) continue;
    if (en.x < state.cameraX - 80 || en.x > state.cameraX + SCREEN_WIDTH + 80) continue;
    drawEnemy(ctx, en, state.elapsedTime, env);
  }

  // LavaFireBall is a Projectile subclass in the source, rendered with the
  // ordinary animated-object layer rather than the combat Enemy collection.
  for (const hazard of state.lavaFireBalls ?? []) {
    if (hazard.x < state.cameraX - 80 || hazard.x > state.cameraX + SCREEN_WIDTH + 80) continue;
    drawLavaFireBall(ctx, hazard, env);
  }

  // 14. Projectiles
  for (const pr of state.projectiles) {
    drawProjectile(ctx, pr, state.elapsedTime, env);
  }

  // 15. Particle & Score Effects
  for (const ef of state.effects) {
    if (ef.kind === 'coin_pop' || ef.kind === 'bridge_break_clip') continue;
    if (ef.kind === 'enemy_death_clip') {
      const interval = ef.deathClipFrameInterval ?? 1 / 30;
      const frame = Math.min(
        ef.deathClipFrameEnd ?? 0,
        (ef.deathClipFrameStart ?? 0) + Math.floor(ef.age / interval),
      );
      if (ef.deathClipName) {
        let deathEnv = env;
        if (ef.deathClipName === 'LinkSimpleGraphics' && env.charId === 'link') {
          const paletteColumns = assets.getLinkEnemyExplosionFlashPaletteColumns(env.charSkin);
          const flashColumn = getLinkEnemyExplosionFlashPaletteColumn(paletteColumns, ef.age);
          if (flashColumn !== null) {
            deathEnv = {
              ...env,
              charVariantCol: flashColumn,
              charFlashPaletteItem: 8, // Link.IND_CI_LinkEnemyExplosion
              charFlashSourcePaletteItem: 8,
              charFlashSourceVariantCol: 0,
            };
          }
        }
        assets.drawClipFrame(ctx, ef.deathClipName, frame, ef.x, ef.y, deathEnv);
      }
    } else if (ef.kind === 'sophia_explosion') {
      const frame = Math.min(ef.frameEnd ?? 0, (ef.frameStart ?? 0) + Math.floor(ef.age * 30));
      const drew = assets.drawClipFrame(ctx, 'SophiaExplosion', frame, ef.x, ef.y, env);
      if (!drew) {
        const radius = 8 + Math.min(1, ef.age / ef.maxAge) * 22;
        ctx.strokeStyle = '#F97316';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, radius, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (ef.kind === 'text' && ef.text) {
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000000';
      ctx.fillText(ef.text, Math.round(ef.x) + 1, Math.round(ef.y) + 1);
      ctx.fillStyle = ef.color || '#FFFFFF';
      ctx.fillText(ef.text, Math.round(ef.x), Math.round(ef.y));
    } else if (ef.kind === 'brick') {
      const drewBrick = assets.drawClipFrame(
        ctx,
        'BrickPiece',
        state.themeNum === 2 ? 'blue' : 'brown',
        ef.x,
        ef.y,
        env
      );
      if (!drewBrick) {
        ctx.fillStyle = ef.color || '#C84C0C';
        ctx.fillRect(ef.x - 6, ef.y - 6, 12, 12);
      }
    } else if (ef.kind === 'explosion') {
      const r = 10 + (ef.age / ef.maxAge) * 24;
      ctx.strokeStyle = ef.color || '#F97316';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (ef.kind === 'firework') {
      // Firework.as advances its SWF clip every AnimationTimers.DEL_VERY_SLOW (115ms).
      const frame = Math.min(3, Math.floor(ef.age / 0.115));
      const drew = assets.drawClipFrame(ctx, 'Firework', frame, ef.x, ef.y, env);
      if (!drew) {
        const r = 6 + (ef.age / ef.maxAge) * 38;
        for (let k = 0; k < 8; k++) {
          const a = (Math.PI * 2 * k) / 8;
          ctx.fillStyle = k % 2 === 0 ? '#FDE047' : '#F43F5E';
          ctx.fillRect(ef.x + Math.cos(a) * r - 2, ef.y + Math.sin(a) * r - 2, 5, 5);
        }
      }
    } else if (ef.kind === 'spark' || ef.kind === 'fireball_pop' || ef.kind === 'star_burst') {
      ctx.fillStyle = ef.color || '#FDBA74';
      ctx.fillRect(ef.x - 3, ef.y - 3, 6, 6);
    } else if (ef.kind === 'slash_arc') {
      ctx.strokeStyle = ef.color || '#E2E8F0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      const sgn = ef.scale ?? 1;
      ctx.arc(ef.x, ef.y, 18, sgn > 0 ? -0.9 : Math.PI - 0.9, sgn > 0 ? 0.9 : Math.PI + 0.9);
      ctx.stroke();
    }
  }

  // Sophia's damage response recolors the vehicle; it does not toggle visibility.
  if (p.type !== 'sophia' || !p.dead) {
    if (p.type === 'sophia' || !(p.invulnTimer > 0 && Math.floor(p.invulnTimer * 18) % 2 === 0)) {
      drawPlayer(ctx, p, state.elapsedTime, env, state.settingsSnapshot?.powerupMode === 'classic');
    }
  }
  if (p.hammerWeaponTimer && p.hammerWeaponTimer > 0) {
    const hammerX = p.hammerWeaponPose === 'above'
      ? p.x
      : p.x + p.facing * p.width / 2;
    const hammerY = p.hammerWeaponPose === 'above'
      ? p.y - p.height
      : p.y - 16;
    assets.drawClipFrame(ctx, 'HammerWeapon', p.hammerWeaponPose ?? 'above', hammerX, hammerY, {
      ...env,
      facing: p.facing,
    });
  }

  // Temporary coordinate diagnostics: enable with #debug-anchors in the URL.
  if (window.location.hash.includes('debug-anchors')) {
    drawEntityAnchorDiagnostics(ctx, p, state.enemies);
  }

  // Original Scenery.inFrontOfEverything overlays are drawn above actors.
  drawSceneryGroup(sceneryTop);

  ctx.restore();

  // SophiaHoverBar.as is a foreground HUD clip at the fixed stage position
  // (30, 100). Its nine frames encode remaining hover units (AS3 frames 1..9).
  if (
    p.type === 'sophia' &&
    p.upgrades.includes('UPG_hover') &&
    state.mode !== 'title' &&
    state.mode !== 'editor'
  ) {
    assets.drawClipFrame(ctx, 'SophiaHoverBar', getSophiaHoverBarFrame(p.hoverFuel), 30, 100, {
      ...env,
      charVariantCol: 0,
    });
  }

  // 16. Game Boy tint / CRT Scanline overlay
  if (settings.crtScanlines) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    for (let y = 0; y < SCREEN_HEIGHT; y += 3) {
      ctx.fillRect(0, y, SCREEN_WIDTH, 1);
    }
  }

  // 17. Authentic Retro Top HUD (suppressed on TitleLevel demo matching AS3)
  if (state.mode !== 'title') {
    drawTopHud(ctx, state, env);
  }
}

function drawSceneryItem(
  ctx: CanvasRenderingContext2D,
  sc: SceneryItem,
  state: GameState,
  env: DrawEnv
): void {
  const t = sc.token;
  if (state.areaType === 'castle' && (t === 'castleSmall' || t === 'castleBig')) return;
  if (t.startsWith('sceneryText_')) {
    const drewText = assets.drawClipFrame(ctx, 'Scenery', t, sc.x, sc.y, env);
    if (drewText) return;
    const ch = t.replace('sceneryText_', '');
    const txt = ch === 'WelcomeToWarpZone' ? 'WELCOME TO WARP ZONE!' : ch;
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(txt, sc.x, sc.y - 8);
    return;
  }

  if (t === 'halfwayPoint') {
    ctx.fillStyle = state.checkpoint?.reached ? '#4ADE80' : '#FACC15';
    ctx.fillRect(sc.x - 2, sc.y - 44, 4, 44);
    ctx.fillRect(sc.x - 2, sc.y - 44, 18, 12);
    return;
  }

  if (
    t.startsWith('bush') ||
    t.startsWith('tree') ||
    t.startsWith('railing') ||
    t.startsWith('standardPlatformStem') ||
    t === 'fence'
  ) {
    const themeLabel =
      t === 'bushGreen'
        ? 'bushGreenSmall'
        : t === 'standardPlatformStem'
          ? 'standardPlatformStemMid'
          : t;
    const themeFrame = getAnimatedSceneryFrame(themeLabel, sc.animationFrame ?? 0);
    const drew = assets.drawClipFrame(ctx, 'SceneryTheme', themeFrame ?? themeLabel, sc.x, sc.y, {
      ...env,
      themeTileOffset: true,
    });
    if (drew) return;
  }

  const clipLabelMap: Record<string, string> = {
    castleSmall: 'castleSmall',
    castleBig: 'castleBig',
    hillSmall: 'hillSmall',
    hillMedium: 'hillMedium',
    hillBig: 'hillBig',
    cloudSmall: 'cloudSmall',
    cloudSingle: 'cloudSingle',
    cloudDouble: 'cloudDouble',
    cloudTriple: 'cloudTriple',
    toad: 'toad',
    peach: 'peach',
    bridgeChain: 'bridgeChain',
    poleWhite: 'poleWhite',
    wavesNight: 'wavesNight',
  };
  const label = clipLabelMap[t] || t;
  const animatedFrame = getAnimatedSceneryFrame(label, sc.animationFrame ?? 0);
  const drew = assets.drawClipFrame(ctx, 'Scenery', animatedFrame ?? label, sc.x, sc.y, env);
  if (drew) return;

  // Crisp fallback geometry before/without clip
  if (t.includes('hill')) {
    ctx.fillStyle = '#15803D';
    ctx.beginPath();
    ctx.moveTo(sc.x - 36, sc.y);
    ctx.lineTo(sc.x, sc.y - 44);
    ctx.lineTo(sc.x + 36, sc.y);
    ctx.fill();
  } else if (t.includes('bush')) {
    ctx.fillStyle = '#4ADE80';
    ctx.fillRect(sc.x, sc.y + 12, 32, 20);
  } else if (t.includes('cloud')) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(sc.x - 8, sc.y + 8, 48, 22);
  } else if (t.includes('castle')) {
    ctx.fillStyle = '#B45309';
    ctx.fillRect(sc.x - 32, sc.y - 64, 96, 96);
    ctx.fillStyle = '#111827';
    ctx.fillRect(sc.x + 4, sc.y - 4, 24, 36);
  }
}

function drawTile(
  ctx: CanvasRenderingContext2D,
  tile: TileData,
  col: number,
  row: number,
  elapsed: number,
  env: DrawEnv
): void {
  const x = col * TILE_SIZE;
  const y = row * TILE_SIZE + (tile.bumpOffset || 0);
  const cx = x + TILE_SIZE / 2;
  const botY = y + TILE_SIZE;

  if (tile.kind === 'lava') {
    const lavaFrame = getAnimatedSceneryFrame('wavesLava', tile.animationFrame ?? 0);
    const drew = assets.drawClipFrame(ctx, 'Scenery', lavaFrame ?? 'wavesLava', cx, botY, env);
    if (!drew) {
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(x, y + 6, TILE_SIZE, TILE_SIZE - 6);
      ctx.fillStyle = '#FDBA74';
      ctx.fillRect(x, y + 4 + Math.sin(elapsed * 6 + col) * 2, TILE_SIZE, 4);
    }
    return;
  }

  if (tile.used) {
    const blockClip = tile.usedBlockType === 'brick' ? 'Brick' : 'ItemBlock';
    const blockFrame = (tile.bumpOffset ?? 0) < 0
      ? 'hitMoving'
      : tile.usedInvisible ? 'hitRestingInvisible' : 'hitResting';
    const drew = assets.drawClipFrame(ctx, blockClip, blockFrame, x, y, env);
    if (drew) return;
    ctx.fillStyle = '#78350F';
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
    ctx.strokeStyle = '#451A03';
    ctx.strokeRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
    return;
  }

  if (tile.kind === 'qblock') {
    const frame = Math.floor(elapsed * 5) % 3;
    const drew = assets.drawClipFrame(ctx, 'ItemBlock', frame, x, y, env);
    if (drew) return;
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
    ctx.fillStyle = '#78350F';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('?', cx, y + 23);
    return;
  }

  if (tile.kind === 'brick') {
    const drew = assets.drawClipFrame(ctx, 'Brick', 0, x, y, env);
    if (drew) return;
    ctx.fillStyle = '#B45309';
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
    ctx.strokeStyle = '#1E293B';
    ctx.strokeRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
    return;
  }

  if (tile.kind === 'bridge') {
    const drew = assets.drawClipFrame(ctx, 'GroundTheme', 'bowserBridge', x, y, env);
    if (drew) return;
    ctx.fillStyle = '#92400E';
    ctx.fillRect(x, y, TILE_SIZE, 14);
    return;
  }

  if (tile.token === 'groundBillBlasterTop') {
    const drewCanon = assets.drawClipFrame(ctx, 'Canon', 0, x, y, env);
    if (drewCanon) return;
  }

  if (tile.kind.startsWith('pipe') || tile.kind === 'blaster') {
    const simpleLabel = tile.variant || tile.token;
    const drew = assets.drawClipFrame(ctx, 'SimpleGround', simpleLabel, x, y, env);
    if (drew) return;
    ctx.fillStyle = tile.kind === 'blaster' ? '#334155' : '#16A34A';
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
    ctx.strokeStyle = '#052E16';
    ctx.strokeRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
    return;
  }

  // GroundTheme auto-tiled block
  const variant = tile.variant || 'groundBlock';
  const drew = assets.drawClipFrame(ctx, 'GroundTheme', variant, x, y, {
    ...env,
    themeTileOffset: true,
  });
  if (drew) return;

  ctx.fillStyle = tile.kind === 'hard' ? '#92400E' : '#C84C0C';
  ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
  ctx.strokeStyle = '#451A03';
  ctx.strokeRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
}

function drawPickup(ctx: CanvasRenderingContext2D, pk: PickupEntity, elapsed: number, env: DrawEnv): void {
  const emergeDelay = pk.emergeDelay ?? 0;
  const emergeDuration = pk.emergeDuration ?? 0.36;
  const emergeProgress = pk.emergeTimer > emergeDelay
    ? Math.max(0, Math.min(1, 1 - (pk.emergeTimer - emergeDelay) / emergeDuration))
    : 1;
  const drawY = pk.emergeTimer > 0
    ? pk.emergeStartY - (pk.emergeStartY - pk.y) * emergeProgress
    : pk.y;
  const frame4 = Math.floor(elapsed * 8) % 4;

  // SophiaPickup.as renders every UPG_/REG_ identifier through its own
  // labelled clip; never fall back to the generic red Mushroom for these.
  if (
    env.charId === 'sophia' &&
    (pk.kind.startsWith('UPG_') || pk.kind.startsWith('REG_'))
  ) {
    const label = pk.kind.slice(4);
    const drew = assets.drawClipFrame(ctx, 'SophiaPickup', label, pk.x, drawY, {
      ...env,
      alpha: pk.fadeAt !== undefined && pk.age >= pk.fadeAt ? 0.65 : 1,
    });
    if (!drew) {
      ctx.fillStyle = pk.kind.includes('Missile') || pk.kind.includes('missile') ? '#38BDF8' : '#A855F7';
      ctx.fillRect(pk.x - 10, drawY - 10, 20, 20);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label.slice(0, 3).toUpperCase(), pk.x, drawY);
    }
    return;
  }

  let clip = 'Mushroom';
  let label: string | number = 'redStart';
  if (pk.kind === 'coin') {
    clip = 'Coin';
    label = frame4;
  } else if (pk.kind === 'oneUp') {
    clip = 'Mushroom';
    label = 'greenStart';
  } else if (pk.kind === 'poisonMushroom') {
    clip = 'Mushroom';
    label = 'poisonStart';
  } else if (pk.kind === 'fireFlower') {
    clip = 'FireFlower';
    label = frame4;
  } else if (pk.kind === 'star') {
    clip = 'Star';
    label = frame4;
  } else if (pk.kind === 'hammer') {
    clip = 'HammerPickup';
    label = frame4;
  } else if (pk.kind === 'clock') {
    clip = 'Clock';
    label = frame4;
  } else if (pk.kind === 'wing') {
    clip = 'Wing';
    label = frame4;
  } else if (pk.kind === 'hudsonBee') {
    clip = 'HudsonBee';
    label = frame4;
  } else if (pk.kind === 'atom') {
    clip = 'Atom';
    label = 0;
  } else if (pk.kind === 'explodingRabbit') {
    clip = 'ExplodingRabbitPowerup';
    label = frame4;
  }

  const drew = assets.drawClipFrame(ctx, clip, label, pk.x, drawY, env);
  if (!drew) {
    ctx.fillStyle = pk.kind === 'coin' ? '#FACC15' : pk.kind === 'oneUp' ? '#22C55E' : '#EF4444';
    ctx.beginPath();
    ctx.arc(pk.x, drawY - 12, 10, 0, Math.PI * 2);
    ctx.fill();
  }
}


function drawLavaFireBall(ctx: CanvasRenderingContext2D, hazard: LavaFireBallEntity, env: DrawEnv): void {
  const flippedY = hazard.vy > 0;
  const scaleY = flippedY ? -1 : 1;
  const drawY = hazard.y + (flippedY ? -hazard.height / 2 : hazard.height / 2);
  const drew = assets.drawClipFrame(
    ctx,
    'LavaFireBall',
    Math.floor(hazard.animTimer * 8) % 3,
    hazard.x,
    drawY,
    { ...env, scaleY }
  );
  if (!drew) {
    ctx.fillStyle = '#F97316';
    ctx.fillRect(hazard.x - hazard.width / 2, hazard.y - hazard.height / 2, hazard.width, hazard.height);
  }
}

function drawEnemy(ctx: CanvasRenderingContext2D, en: EnemyEntity, elapsed: number, env: DrawEnv): void {
  if (en.deathVisualHandled) return;
  const flash = en.hitFlashTimer > 0 && Math.floor(en.hitFlashTimer * 30) % 2 === 0;
  if (flash) return;

  const f2 = Math.floor(en.animTimer * 6) % 2;
  let clip = 'Goomba';
  let label: string | number = f2 === 0 ? 'walkStart' : 'walkEnd';

  if (en.kind === 'goomba') {
    clip = 'Goomba';
    label = en.state === 'squished' ? 'die' : f2 === 0 ? 'walkStart' : 'walkEnd';
  } else if (en.kind === 'koopa_green' || en.kind === 'parakoopa_green' || en.kind === 'parakoopa_green_horiz') {
    clip = 'KoopaGreen';
    label =
      en.state === 'sliding_shell'
        ? f2 === 0
          ? 'shellSpinStart'
          : 'shellSpinEnd'
        : en.state === 'shell'
          ? 'shell'
          : en.winged
            ? f2 === 0
              ? 'wingStart'
              : 'wingEnd'
            : f2 === 0
              ? 'walkStart'
              : 'walkEnd';
  } else if (en.kind === 'koopa_red' || en.kind === 'parakoopa_red') {
    clip = 'KoopaRed';
    label =
      en.state === 'sliding_shell'
        ? f2 === 0
          ? 'shellSpinStart'
          : 'shellSpinEnd'
        : en.state === 'shell'
          ? 'shell'
          : en.winged
            ? f2 === 0
              ? 'wingStart'
              : 'wingEnd'
            : f2 === 0
              ? 'walkStart'
              : 'walkEnd';
  } else if (en.kind === 'beetle') {
    clip = 'Beetle';
    label = en.state === 'shell' || en.state === 'sliding_shell' ? 'shell' : f2 === 0 ? 'walkStart' : 'walkEnd';
  } else if (en.kind === 'spiketop') {
    clip = 'SpikeTop';
    label = f2 === 0 ? 'walkStart' : 'walkEnd';
  } else if (en.kind === 'spiny') {
    clip = 'Spiney';
    label = en.stateTimer > 0 ? (f2 === 0 ? 'ballStart' : 'ballEnd') : f2 === 0 ? 'walkStart' : 'walkEnd';
  } else if (en.kind === 'piranha_green' || en.kind === 'piranha_green_down') {
    clip = 'PiranhaGreen';
    label = f2 === 0 ? 'open_1' : 'close_1';
  } else if (en.kind === 'piranha_red' || en.kind === 'piranha_red_down') {
    clip = 'PiranhaRed';
    label = f2 === 0 ? 'open_1' : 'close_1';
  } else if (en.kind === 'cheep_slow') {
    clip = 'CheepSlow';
    label = f2 === 0 ? 'start' : 'end';
  } else if (en.kind === 'cheep_fast') {
    clip = 'CheepFast';
    label = f2 === 0 ? 'start' : 'end';
  } else if (en.kind === 'cheep_flying') {
    clip = 'CheepFlying';
    label = f2 === 0 ? 'start' : 'end';
  } else if (en.kind === 'blooper') {
    clip = 'Bloopa';
    label = en.vy < 0 ? 'stretched' : 'smushed';
  } else if (en.kind === 'lakitu') {
    clip = 'Lakitu';
    label = en.shootTimer < 0.25 ? 'hide' : 'normal';
  } else if (en.kind === 'hammer_bro') {
    clip = 'HammerBro';
    label = en.shootTimer < 0.28 ? (f2 === 0 ? 'throw-1' : 'throw-2') : f2 === 0 ? 'walk-1' : 'walk-2';
  } else if (en.kind === 'bullet_bill') {
    clip = 'BulletBill';
    label = ['flyStart', 'fly-2', 'fly-3', 'fly-4'][Math.floor(en.animTimer * 10) % 4];
  } else if (en.kind === 'bowser') {
    clip = 'Bowser';
    label = en.state === 'dead'
      ? en.bowserDeathLabel ?? 'die_1'
      : en.bowserBridgePhase
        ? (en.bowserBridgeFrame ?? 'fallEnd')
        : en.shootTimer < 0.25
          ? 'breatheFire'
          : en.vy !== 0
            ? 'jump'
            : f2 === 0 ? 'walkStart' : 'walkEnd';
  } else if (en.kind === 'bowser_fake') {
    clip = 'BowserFake';
    label = en.state === 'dead'
      ? en.bowserDeathLabel ?? 'die_1'
      : en.shootTimer < 0.25 ? 'breatheFire' : f2 === 0 ? 'walkStart' : 'walkEnd';
  } else if (en.kind === 'crab') {
    clip = 'Crab';
    label = en.angry
      ? f2 === 0 ? 'walkStartAngry' : 'walkEndAngry'
      : f2 === 0 ? 'walkStart' : 'walkEnd';
  } else if (en.kind === 'fly') {
    clip = 'Fly';
    label = en.flyOnGround ? 'stand' : f2 === 0 ? 'flyStart' : 'flyEnd';
  } else if (en.kind === 'fire_enemy') {
    clip = 'FireEnemy';
    label = Math.floor(en.animTimer * 8) % 4;
  } else if (en.kind === 'barrel') {
    clip = 'Barrel';
    label = Math.floor(en.animTimer * 10) % 4;
  } else if (en.kind === 'icicle') {
    clip = 'Icicle';
    label = Math.floor(en.animTimer * 6) % 4;
  }

  const flippedY = Boolean(en.upsideDown || en.state === 'dead');
  const scaleY = flippedY ? -1 : 1;
  // Clips use bottom-center origin (0,0), so vertical flip must pivot around en.y - en.height
  const drawY = flippedY ? en.y - en.height : en.y;
  const drew = assets.drawClipFrame(ctx, clip, label, en.x, drawY, {
    ...env,
    facing: en.facing,
    scaleY,
  });

  if (!drew) {
    ctx.fillStyle = en.kind === 'bowser' ? '#16A34A' : '#B91C1C';
    ctx.fillRect(en.x - en.width / 2, en.y - en.height, en.width, en.height);
  }

  drawFrozenOverlay(ctx, en);
}

function drawEntityAnchorDiagnostics(
  ctx: CanvasRenderingContext2D,
  player: HeroEntity,
  enemies: EnemyEntity[]
): void {
  ctx.save();
  ctx.lineWidth = 1;
  ctx.font = '10px monospace';
  ctx.textAlign = 'left';

  const drawAnchor = (
    x: number,
    y: number,
    width: number,
    height: number,
    color: string,
    label: string
  ) => {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    // Expected bottom-center collision box.
    ctx.strokeRect(Math.round(x - width / 2) + 0.5, Math.round(y - height) + 0.5, width, height);
    // Crosshair marks the exact world-space origin passed to drawClipFrame().
    ctx.beginPath();
    ctx.moveTo(x - 6, y);
    ctx.lineTo(x + 6, y);
    ctx.moveTo(x, y - 6);
    ctx.lineTo(x, y + 6);
    ctx.stroke();
    ctx.fillText(label, x + 8, y - height - 3);
  };

  drawAnchor(player.x, player.y, player.width, player.height, '#00FFFF', 'PLAYER');

  for (const enemy of enemies) {
    if (enemy.x < player.x - SCREEN_WIDTH || enemy.x > player.x + SCREEN_WIDTH) continue;
    drawAnchor(enemy.x, enemy.y, enemy.width, enemy.height, '#FF40FF', enemy.kind);
  }
  ctx.restore();
}

function drawFrozenOverlay(ctx: CanvasRenderingContext2D, en: EnemyEntity): void {
  if (en.state !== 'frozen') return;
  ctx.fillStyle = 'rgba(125, 211, 252, 0.55)';
  ctx.fillRect(en.x - en.width / 2 - 2, en.y - en.height - 2, en.width + 4, en.height + 4);
  ctx.strokeStyle = '#E0F2FE';
  ctx.strokeRect(en.x - en.width / 2 - 2, en.y - en.height - 2, en.width + 4, en.height + 4);
}

export function getLoopingFrameFromLabels(
  labels: Record<string, number> | undefined,
  startLabel: string,
  endLabel: string,
  elapsed: number,
  frameDurationMs: number,
): string | number {
  const start = labels?.[startLabel];
  const end = labels?.[endLabel];
  if (start === undefined || end === undefined || end < start) return startLabel;
  return start - 1 + Math.floor(elapsed * 1000 / frameDurationMs) % (end - start + 1);
}

function getLoopingClipFrame(
  clipName: string,
  startLabel: string,
  endLabel: string,
  elapsed: number,
  frameDurationMs: number,
): string | number {
  return getLoopingFrameFromLabels(
    assets.getClip(clipName)?.labels,
    startLabel,
    endLabel,
    elapsed,
    frameDurationMs,
  );
}

/** Original MegaManProjectile charge clips: weak defaults to the SWF's 24fps, strong overrides to 30fps. */
export function getMegaManChargeProjectileFrame(
  kind: 'mega_charge' | 'mega_charge_weak',
  elapsed: number,
  labels?: Record<string, number>,
): string | number {
  const isStrong = kind === 'mega_charge';
  return getLoopingFrameFromLabels(
    labels,
    isStrong ? 'strongChargeStart' : 'weakChargeStart',
    isStrong ? 'strongChargeEnd' : 'weakChargeEnd',
    elapsed,
    isStrong ? 1000 / 30 : 1000 / 24,
  );
}

/** Original MegaManProjectile weapon timers: Metal Blade and Screw Crusher use DEL_MODERATE (75ms); Flame Blast's ground burst uses DEL_MIN_FAST (50ms). */
export function getMegaManWeaponProjectileFrame(
  kind: 'metal_blade' | 'screw_crusher' | 'flame_blast',
  elapsed: number,
  labels?: Record<string, number>,
): string | number {
  const timeline = kind === 'metal_blade'
    ? ['metalBladeStart', 'metalBladeEnd', 1000 / 13.3333333333] as const
    : kind === 'screw_crusher'
      ? ['screwCrusherStart', 'screwCrusherEnd', 1000 / 13.3333333333] as const
      : ['flameBlastFlameStart', 'flameBlastFlameEnd', 50] as const;
  return getLoopingFrameFromLabels(labels, timeline[0], timeline[1], elapsed + 1e-7, timeline[2]);
}

function drawPlayer(ctx: CanvasRenderingContext2D, p: HeroEntity, elapsed: number, env: DrawEnv, classicMode: boolean): void {
  if (p.vineHidden) return;

  // Sophia's Fire Flower palette belongs to SophiaBullet, not the vehicle.
  // Her damage response does use Character.palettePowerUp via startReplaceColor,
  // while Star invulnerability retains the animated Star palette from renderGame.
  const playerEnv = p.type === 'sophia'
    ? {
        ...env,
        charVariantCol: p.starTimer > 0
          ? env.charVariantCol
          : p.invulnTimer > 0 ? getSophiaDamagePaletteColumn(1.25 - p.invulnTimer) : 0,
      }
    : env;
  const walking = p.onGround && Math.abs(p.vx) > 12;
  const shooting = p.shootAnimTimer > 0;
  let drew = false;

  if (p.type === 'mario' || p.type === 'luigi') {
    const tier = p.powerTier >= 1 ? 2 : 1;
    let label = `stand_${tier}`;
    if (p.dead) label = 'die_1';
    else if (p.climbingVine || p.goalState?.phase === 'sliding' || p.goalState?.phase === 'flag_delay') label = `climbStart_${tier}`;
    else if (p.crouching) label = `crouch_${tier}`;
    else if (!p.onGround) label = p.inWater ? `paddleFastStart_${tier}` : p.vy < 0 ? `jumpStart_${tier}` : `fallStart_${tier}`;
    else if (walking) {
      const wf = (p.walkFrame % 3) + 1;
      label = shooting && tier === 2 ? `walkShoot-${wf}_2` : `walk-${wf}_${tier}`;
    } else if (shooting && tier === 2) {
      label = 'shoot_2';
    }
    drew = assets.drawClipFrame(ctx, 'Mario', label, p.x, p.y, {
      ...env,
      facing: p.facing,
      hasFeather: p.upgrades.includes('capeFeather'),
    });
    // MarioBase checks fallStart_2 per skin. When it is absent, the original
    // keeps the jump pose instead of switching to a nonexistent frame.
    if (!drew && label === `fallStart_${tier}`) {
      drew = assets.drawClipFrame(ctx, 'Mario', `jumpStart_${tier}`, p.x, p.y, {
        ...env,
        facing: p.facing,
        hasFeather: p.upgrades.includes('capeFeather'),
      });
    }
  } else if (p.type === 'megaman' || p.type === 'bass') {
    let label = 'stand';
    if (p.slideEndX !== undefined) label = hasMegaManDashJump(p.type, p.skinNum) ? 'dash' : 'slide';
    else if (p.climbingVine) label = 'climbStart';
    else if (!p.onGround) label = shooting ? 'jumpShoot' : 'jump';
    else if (walking) {
      const wf = (p.walkFrame % 4) + 1;
      label = shooting ? `walkShoot-${wf}` : `walk-${wf}`;
    } else if (shooting) {
      label = 'shoot';
    }
    const armLabel = p.superArmCarry ? 'superArm' : shooting ? 'shoot' : walking ? `walk-${(p.walkFrame % 3) + 1}` : 'normal';
    drew = assets.drawClipFrame(ctx, 'MegaMan', label, p.x, p.y, {
      ...env,
      facing: p.facing,
      hiddenSubClips: p.type === 'bass' ? ['MegaManHead', 'head'] : undefined,
      overrideSubClipFrames: {
        MegaManArm: armLabel,
        MegaManHead: 'openClosed_1',
      },
    });
    if (p.superArmCarry) {
      const arm = assets.getFrame('MegaMan', label)?.subClips?.find((clip) => clip.clip === 'MegaManArm');
      const armLayers = assets.getFrame('MegaManArm', 'superArm')?.layers ?? [];
      const armHeight = Math.max(0, ...armLayers.map((layer) => layer.uv[3] * 2));
      if (arm) {
        const brickX = p.x - TILE_SIZE / 2 + (Math.abs(arm.x) + 4) * p.facing;
        const brickY = p.y - Math.abs(arm.y) - armHeight - TILE_SIZE + 10;
        assets.drawClipFrame(ctx, 'Brick', 0, brickX, brickY, env);
      }
    }
    if (p.chargeTimer > 0.35 && Math.floor(elapsed * 20) % 2 === 0) {
      ctx.strokeStyle = p.chargeTimer > 0.9 ? '#FACC15' : '#38BDF8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y - p.height / 2, 22, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (p.chargeKickActive && p.slideTimer > 0) {
      const chargeKickFrame = getMegaManChargeKickGraphicFrame(p.chargeKickElapsed ?? 0);
      const chargeKickPosition = getMegaManChargeKickGraphicPosition(p);
      assets.drawClipFrame(
        ctx,
        'MegaManSimpleGraphics',
        chargeKickFrame,
        chargeKickPosition.x,
        chargeKickPosition.y,
        { ...env, facing: p.facing },
      );
    }
  } else if (p.type === 'samus') {
    let label = 'stand';
    const upAim = p.aimY < 0;
    if (p.morphBall) {
      label = ['ballStart', 'ball-2', 'ball-3', 'ballEnd'][Math.floor(elapsed * 12) % 4];
    } else if (p.samusFlipActive && !p.onGround) {
      label = 'flipStart';
    } else if (p.crouching) {
      label = shooting ? 'crouchShoot' : 'crouch';
    } else if (!p.onGround) {
      label = upAim ? (shooting ? 'upJumpShoot' : 'upJump') : shooting ? 'jumpShoot' : 'jump';
    } else if (walking) {
      const wf = (p.walkFrame % 3) + 1;
      label = upAim ? (shooting ? `upWalkShoot-${wf}` : `upWalk-${wf}`) : shooting ? `shootWalk-${wf}` : `walk-${wf}`;
    } else {
      label = upAim ? (shooting ? 'upStandShoot' : 'upStand') : shooting ? 'standShoot' : 'stand';
    }
    drew = assets.drawClipFrame(ctx, 'Samus', label, p.x, p.y, { ...env, facing: p.facing });
  } else if (p.type === 'link') {
    let label = 'stand';
    if (p.climbingVine) label = 'climbStart';
    else if (!p.onGround && p.attackTimer > 0) {
      label =
        p.aimY > 0
          ? p.attackTimer > 0.12
            ? 'dwnThrustStart'
            : 'dwnThrustEnd'
          : p.aimY < 0
            ? p.attackTimer > 0.12
              ? 'upThrustStart'
              : 'upThrustEnd'
            : p.attackTimer > 0.14
              ? 'attackStart'
              : 'attack-2';
    } else if (p.attackTimer > 0) {
      label = p.attackTimer > 0.14 ? 'attackStart' : p.attackTimer > 0.06 ? 'attack-2' : 'attackEndGround';
    } else if (!p.onGround) {
      label = 'jumpStart';
    } else if (walking) {
      label = ['walkStart', 'walk-2', 'walk-3', 'walkEnd'][p.walkFrame % 4];
    }
    const swordLabel = p.upgrades.includes('magicSword') ? 'sword_2' : 'sword_1';
    const shieldLabel = p.upgrades.includes('magicShield') ? 'side_2' : 'side_1';
    drew = assets.drawClipFrame(ctx, 'Link', label, p.x, p.y, {
      ...env,
      facing: p.facing,
      isAttacking: p.attackTimer > 0,
      overrideSubClipFrames: {
        LinkSword: swordLabel,
        LinkShield: shieldLabel,
      },
    });
  } else if (p.type === 'simon') {
    let label = 'stand';
    const whipTier = p.upgrades.includes('whipLevel3') ? 3 : p.powerTier >= 1 ? 2 : 1;
    let whipLabel: string | number = `hang_${whipTier}`;
    const isWhipping = p.attackTimer > 0 && p.shootAnimTimer <= 0;

    if (p.climbingVine) label = 'climbStart';
    else if (p.attackTimer > 0) {
      if (isWhipping) {
        const attackFrame = getSimonWhipAttackFrame(p.attackTimer, p.crouching, whipTier);
        label = attackFrame.label;
        whipLabel = attackFrame.whipLabel;
      } else {
        const prefix = p.crouching ? 'crouchThrow' : 'throw';
        label = p.attackTimer > 0.16 ? `${prefix}Start` : p.attackTimer > 0.08 ? `${prefix}-2` : `${prefix}End`;
      }
    } else if (p.crouching) label = 'crouch';
    else if (!p.onGround) label = 'jump';
    else if (walking) label = ['walkStart', 'walk-2', 'walk-3', 'walkEnd'][p.walkFrame % 4];

    drew = assets.drawClipFrame(ctx, 'Simon', label, p.x, p.y, {
      ...env,
      facing: p.facing,
      isWhipping,
      overrideSubClipFrames: { SimonWhip: whipLabel },
    });
  } else if (p.type === 'bill') {
    if (p.crouching) {
      drew = assets.drawClipFrame(ctx, 'Bill', shooting ? 'crouchShoot' : 'crouch', p.x, p.y, {
        ...env,
        facing: p.facing,
      });
    } else if (!p.onGround) {
      drew = assets.drawClipFrame(ctx, 'Bill', `jump-${(Math.floor(elapsed * 14) % 2) + 2}`, p.x, p.y, {
        ...env,
        facing: p.facing,
      });
    } else {
      const legLabel = walking ? ['walk-1', 'walk-2', 'walk-3'][p.walkFrame % 3] : 'stand';
      let torsoLabel = 'normal';
      if (p.aimY < 0 && p.aimX === 0) torsoLabel = shooting ? 'upShoot' : 'up';
      else if (p.aimY < 0) torsoLabel = shooting ? 'diagUpShoot' : 'diagUp';
      else if (p.aimY > 0) torsoLabel = shooting ? 'diagDwnShoot' : 'diagDwn';
      else torsoLabel = shooting ? 'normalShoot' : 'normal';

      drew = assets.drawClipFrame(ctx, 'Bill', 'main', p.x, p.y, {
        ...env,
        facing: p.facing,
        overrideSubClipFrames: {
          BillLegs: legLabel,
          BillTorso: torsoLabel,
        },
      });
    }
  } else if (p.type === 'ryu') {
    let label: string | number = 'standStart';
    if (p.ryuJumpSlashActive) {
      // Ryu.checkFrame() loops the inclusive source label range on ATTACK_ANIM_TMR (45ms).
      label = getLoopingClipFrame('Ryu', 'jumpSlashStart', 'jumpSlashEnd', p.ryuJumpSlashElapsed ?? 0, 45);
    } else if (p.ryuThrowTimer !== undefined && p.ryuThrowPose) {
      const frameIndex = Math.min(5, Math.floor((0.27 - p.ryuThrowTimer) / 0.045));
      const frames: Record<NonNullable<typeof p.ryuThrowPose>, string[]> = {
        stand: ['throwStart', 'throw-2', 'throw-3', 'throw-4', 'throw-5', 'throwEnd'],
        crouch: ['crouchThrowStart', 'crouchThrow-2', 'crouchThrow-3', 'crouchThrow-4', 'crouchThrow-5', 'crouchThrowEnd'],
        fall: ['fallThrowStart', 'fallThrow-2', 'fallThrow-3', 'fallThrow-4', 'fallThrow-5', 'fallThrowEnd'],
        climb: ['climbThrowStart', 'climbThrow-2', 'climbThrow-3', 'climbThrow-4', 'climbThrow-5', 'climbThrowEnd'],
        climbBackwards: ['climbThrowBackwardsStart', 'climbThrowBackwards-2', 'climbThrowBackwards-3', 'climbThrowBackwards-4', 'climbThrowBackwards-5', 'climbThrowBackwardsEnd'],
      };
      label = frames[p.ryuThrowPose][frameIndex];
    } else if (p.wallClinging) label = 'climbStop';
    else if (p.attackTimer > 0) {
      const elapsed = p.ryuSlashElapsed ?? (0.27 - p.attackTimer);
      label = getRyuSwordAttackFrame(elapsed, !p.onGround ? 'fall' : p.crouching ? 'crouch' : 'stand');
    } else if (p.ryuSpringFlipActive && !p.onGround && !p.onPlatform) {
      // Ryu.checkFrame() loops flipStart..flipEnd for the whole ST_JUMP state;
      // FLIP_TMR's 400ms completion does not stop mainAnimTmr.
      const frame = Math.floor((p.ryuSpringFlipElapsed ?? 0) * 30) % 5;
      label = ['flipStart', 'flip-2', 'flip-3', 'flip-4', 'flipEnd'][frame];
    }
    else if (p.crouching) label = 'crouch';
    else if (!p.onGround) label = `flip-${(Math.floor(elapsed * 14) % 3) + 2}`;
    else if (walking) label = ['walkStart', 'walk-2', 'walk-3', 'walkEnd'][p.walkFrame % 4];
    drew = assets.drawClipFrame(ctx, 'Ryu', label, p.x, p.y, {
      ...env,
      facing: p.facing,
      swordExtension: p.upgrades.includes('UPG_swordExtension') || p.upgrades.includes('swordExtension'),
    });
  } else if (p.type === 'sophia') {
    const pose = getSophiaRenderPose(p, elapsed, classicMode);
    const transform = getSophiaRenderTransform(p);
    const climbingVine = p.climbingVine;
    const frontWheelFrame = climbingVine ? 'start' : pose.frontWheelFrame;
    let backWheelFrame: string | number = climbingVine ? 'roll-4' : pose.backWheelFrame;
    if (!climbingVine && pose.syncBackWheelFrame) {
      backWheelFrame = getSophiaBackWheelFrame(pose.frontWheelFrame);
    }
    const sophiaFrame = !climbingVine && p.sophiaWallTransitionActive && p.sophiaWallTransitionFrameIndex !== undefined
      ? p.sophiaWallTransitionFrameIndex
      : 'main';
    drew = assets.drawClipFrame(ctx, 'Sophia', sophiaFrame, p.x, p.y, {
      ...playerEnv,
      facing: transform.facing,
      scaleX: transform.scaleX,
      rotationDeg: transform.rotationDeg,
      overrideSubClipFrames: {
        SophiaBase: climbingVine ? 'horz' : pose.baseFrame,
        SophiaFrontWheel: frontWheelFrame,
        SophiaBackWheel: backWheelFrame,
      },
      overrideSubClipOffsets: climbingVine ? {
        SophiaBase: { x: 11, y: -15 },
        SophiaFrontWheel: { x: -9, y: -27 },
        SophiaBackWheel: { x: 23, y: 5 },
      } : {
        SophiaBase: { y: pose.baseOffsetY },
        SophiaFrontWheel: { x: pose.frontWheelOffsetX, y: pose.wheelOffsetY },
        SophiaBackWheel: { x: pose.backWheelOffsetX, y: pose.wheelOffsetY },
      },
      overrideSubClipRotations: climbingVine ? {
        SophiaBase: -90,
        SophiaFrontWheel: -90,
        SophiaBackWheel: -90,
      } : undefined,
    });
  }

  if (!drew) {
    ctx.fillStyle = CHAR_META[p.type].accentColor;
    ctx.fillRect(p.x - p.width / 2, p.y - p.height, p.width, p.height);
  }
}

function drawProjectile(ctx: CanvasRenderingContext2D, pr: ProjectileEntity, elapsed: number, env: DrawEnv): void {
  if (pr.visible === false || (pr.kind === 'bill_laser' && pr.laserActive === false)) return;
  let clip = '';
  let label: string | number = 0;

  if (pr.kind === 'super_arm_brick') {
    assets.drawClipFrame(ctx, 'Brick', 0, pr.x - pr.width / 2, pr.y - pr.height / 2, env);
    return;
  } else if (pr.kind === 'super_arm_debris') {
    assets.drawClipFrame(ctx, 'Brick', Math.floor(pr.age * 12) % 2, pr.x - pr.width / 2, pr.y - pr.height / 2, env);
    return;
  } else if (pr.kind === 'mario_fireball') {
    clip = 'MarioFireBall';
    label = Math.floor(elapsed * 16) % 4;
  } else if (pr.kind === 'mega_buster') {
    clip = 'MegaManProjectile';
    label = 'megaBusterStart';
  } else if (pr.kind === 'bass_buster') {
    clip = 'MegaManProjectile';
    label = 'bassBuster';
  } else if (pr.kind === 'mega_charge_weak' || pr.kind === 'mega_charge') {
    clip = 'MegaManProjectile';
    label = getMegaManChargeProjectileFrame(pr.kind, pr.age, assets.getClip(clip)?.labels);
  } else if (pr.kind === 'magma_bazooka') {
    clip = 'MegaManProjectile';
    // Source MegaManProjectile.checkFrame() loops frames 10–12 at ANIM_FAST_TMR (30fps).
    label = 10 + Math.floor(pr.age * 30) % 3;
  } else if (pr.kind === 'magma_bazooka_charge') {
    clip = 'MegaManProjectile';
    // Charged Magma Bazooka loops its source frames 13–15 at the same rate.
    label = 13 + Math.floor(pr.age * 30) % 3;
  } else if (pr.kind === 'hard_knuckle') {
    clip = 'MegaManProjectile';
    label = (pr.startupTimer ?? 0) > 0
      ? 17 + Math.min(4, Math.floor((pr.startupElapsed ?? 0) / 0.032))
      : 22 + Math.floor(Math.max(0, pr.age - 0.16) * 30) % 2;
  } else if (pr.kind === 'metal_blade') {
    clip = 'MegaManProjectile';
    label = getMegaManWeaponProjectileFrame('metal_blade', pr.age, assets.getClip('MegaManProjectile')?.labels);
  } else if (pr.kind === 'screw_crusher') {
    clip = 'MegaManProjectile';
    label = getMegaManWeaponProjectileFrame('screw_crusher', pr.age, assets.getClip('MegaManProjectile')?.labels);
  } else if (pr.kind === 'flame_blast') {
    clip = 'MegaManProjectile';
    label = pr.flameBlastExploded
      ? getMegaManWeaponProjectileFrame('flame_blast', pr.flameBlastElapsed ?? 0, assets.getClip('MegaManProjectile')?.labels)
      : 'flameBlastBullet';
  } else if (pr.kind === 'water_shield_orb') {
    clip = 'MegaManProjectile';
    label = 'waterShield';
  } else if (pr.kind === 'bill_normal') {
    clip = 'BillBullet';
    label = 'normal';
  } else if (pr.kind === 'bill_red') {
    clip = 'BillBullet';
    label = 'red';
  } else if (pr.kind === 'bill_laser') {
    clip = 'BillBullet';
    label = 'laser';
  } else if (pr.kind === 'bill_flare') {
    clip = 'BillBullet';
    label = 'flare';
  } else if (pr.kind === 'samus_beam') {
    clip = 'SamusShot';
    label = 'normal';
  } else if (pr.kind === 'samus_ice') {
    clip = 'SamusShot';
    label = 'ice';
  } else if (pr.kind === 'samus_wave') {
    clip = 'SamusShot';
    label = 'wave';
  } else if (pr.kind === 'missile') {
    clip = 'SamusShot';
    label = 'missile';
  } else if (pr.kind === 'morph_bomb') {
    clip = 'SamusBomb';
    label = Math.floor(elapsed * 12) % 3;
  } else if (pr.kind === 'dagger') {
    clip = 'SimonProjectile';
    label = 'dagger';
  } else if (pr.kind === 'simon_axe') {
    clip = 'SimonProjectile';
    label = Math.floor(elapsed * 14) % 4;
  } else if (pr.kind === 'simon_cross') {
    clip = 'SimonProjectile';
    label = 'crossStart';
  } else if (pr.kind === 'holy_water') {
    clip = 'SimonProjectile';
    label = 'holyWaterFlameStart';
  } else if (pr.kind === 'boomerang' || pr.kind === 'magic_boomerang') {
    clip = 'LinkBoomerang';
    label = pr.kind === 'magic_boomerang' ? 'blueStart' : 'yellowStart';
  } else if (pr.kind === 'arrow') {
    clip = 'LinkProjectile';
    label = 'arrow';
  } else if (pr.kind === 'sword_beam') {
    clip = 'LinkProjectile';
    label = 'shootingSwordStart';
  } else if (pr.kind === 'link_bomb') {
    clip = 'LinkProjectile';
    label = 'bomb';
  } else if (pr.kind === 'shuriken' || pr.kind === 'windmill_shuriken') {
    clip = 'RyuProjectile';
    // RyuProjectile.mainAnimTmr uses ANIM_FAST_TMR (30fps) and loops each source label range.
    label = pr.kind === 'windmill_shuriken'
      ? getLoopingClipFrame('RyuProjectile', 'windmillShurikenStart', 'windmillShurikenEnd', pr.age, 1000 / 30)
      : getLoopingClipFrame('RyuProjectile', 'shurikenStart', 'shurikenEnd', pr.age, 1000 / 30);
  } else if (pr.kind === 'fire_wheel') {
    clip = 'RyuProjectile';
    label = getLoopingClipFrame('RyuProjectile', 'fireWheelStart', 'fireWheelEnd', pr.age, 1000 / 30);
  } else if (pr.kind === 'fire_dragon_ball') {
    clip = 'RyuProjectile';
    // RyuProjectile.checkFrame() loops the inclusive source labels at 30fps.
    label = getLoopingClipFrame('RyuProjectile', 'fireDragonBallStart', 'fireDragonBallEnd', pr.age, 1000 / 30);
  } else if (pr.kind === 'pharaoh_balloon' || pr.kind === 'pharaoh_shot') {
    clip = 'MegaManProjectile';
    if (pr.kind === 'pharaoh_balloon') {
      const animationAge = Math.max(0, pr.age - 0.25);
      const frame = 43 + Math.floor(animationAge * 10);
      label = frame <= 50 ? frame : 53 + Math.floor(animationAge * 10) % 2;
    } else if ((pr.pharaohChargeLevel ?? 0) === 0) {
      label = 51;
    } else if (pr.pharaohChargeLevel === 1) {
      label = 52;
    } else {
      label = 53 + Math.floor(pr.age * 10) % 2;
    }
  } else if (pr.kind === 'sophia_bullet' || pr.kind === 'sophia_hyper' || pr.kind === 'sophia_crusher') {
    clip = 'SophiaBullet';
    label = pr.kind === 'sophia_crusher' ? 'crusherStart' : pr.kind === 'sophia_hyper' ? 'hyperStart' : 'normalStart';
  } else if (pr.kind === 'sophia_missile' || pr.kind === 'homing_missile') {
    clip = 'SophiaBullet';
    const inactiveHoming = pr.kind === 'homing_missile' && pr.targetEnemyId === undefined;
    // SophiaBullet.animate() alternates these labels at ANIM_FAST_TMR (30 fps).
    label = inactiveHoming || Math.floor(pr.age * 30) % 2 === 1 ? 'missile' : 'missileFlameStart';
  } else if (pr.kind === 'bowser_fire') {
    clip = 'BowserFireBall';
    label = 'start';
  } else if (pr.kind === 'enemy_hammer' || pr.kind === 'player_hammer') {
    clip = 'Hammer';
    label = 'normalStart';
  }

  if (pr.billHitTimer !== undefined && clip === 'BillBullet') label = 'end';

  let drew = false;
  if (clip) {
    // SophiaBullet.setDir() stores the muzzle registration point directly;
    // other projectile entities retain the renderer's bottom-center convention.
    const renderY =
      pr.kind === 'sophia_bullet' || pr.kind === 'sophia_hyper' ||
      pr.kind === 'sophia_crusher' || pr.kind === 'sophia_missile' ||
      pr.kind === 'homing_missile' || pr.kind === 'pharaoh_balloon' || pr.kind === 'pharaoh_shot' ||
      pr.kind === 'magma_bazooka' || pr.kind === 'magma_bazooka_charge' || pr.kind === 'flame_blast'
        ? pr.y
        : pr.y + pr.height / 2;
    const isSophiaProjectile =
      pr.kind === 'sophia_bullet' || pr.kind === 'sophia_hyper' ||
      pr.kind === 'sophia_crusher' || pr.kind === 'sophia_missile' ||
      pr.kind === 'homing_missile';
    // Sophia.DEFAULT_PROPS_DCT gives each SophiaBullet StatFxFlash(34ms, 400ms).
    // Reproduce its three-frame general flash on the projectile only; it is not
    // a permanent Fire Flower recolor and does not affect Sophia or the hover HUD.
    const projectileEnv = isSophiaProjectile
      ? {
          ...env,
          charVariantCol: pr.age < 0.4 ? 2 + (Math.floor(pr.age * 30) % 3) : 0,
        }
      : env;
    drew = assets.drawClipFrame(ctx, clip, label, pr.x, renderY, {
      ...projectileEnv,
      // SophiaBullet.setDir() explicitly forces scaleX=1 for homing missiles;
      // their left/right direction is expressed by rotation, never mirroring.
      facing: pr.kind === 'homing_missile' ? 1 : pr.facing,
      scaleX: pr.kind === 'bill_red' ? pr.spreadScale : undefined,
      scaleY: pr.kind === 'bill_red' ? pr.spreadScale : undefined,
      rotationDeg: pr.rotationDeg,
    });
  }
  if (!drew) {
    ctx.fillStyle = pr.owner === 'enemy' ? '#EF4444' : '#FACC15';
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, Math.max(4, pr.width / 2), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTopHud(ctx: CanvasRenderingContext2D, state: GameState, env: DrawEnv): void {
  const p = state.player;
  const meta = CHAR_META[p.type];

  ctx.save();
  ctx.fillStyle = 'rgba(8, 11, 18, 0.72)';
  ctx.fillRect(0, 0, SCREEN_WIDTH, p.type === 'sophia' ? 76 : 40);

  ctx.font = 'bold 12px monospace';
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'top';

  // Left: HERO + SCORE
  ctx.textAlign = 'left';
  ctx.fillText(meta.name.toUpperCase().slice(0, 10), 16, 6);
  ctx.fillText(String(state.score).padStart(6, '0'), 16, 21);

  // Coins
  ctx.fillStyle = '#FACC15';
  ctx.fillText(`COIN x${String(state.coins).padStart(2, '0')}`, 132, 21);
  ctx.fillStyle = '#E2E8F0';
  ctx.fillText(`LIFE x${state.lives}`, 132, 6);

  // World
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('WORLD', 278, 6);
  ctx.fillText(state.levelId, 278, 21);

  // HP / Weapon Resource
  ctx.fillStyle = '#93C5FD';
  const sophiaAmmo = getSophiaSelectedAmmo(p);
  const sophiaAmmoLabel = p.subWeapon === 'sophia_missile' ? 'MSL' : 'HOM';
  const resText =
    p.type === 'mario' || p.type === 'luigi'
      ? p.powerTier === 2
        ? 'FIRE'
        : p.powerTier === 1
          ? 'SUPER'
          : 'SMALL'
      : p.type === 'sophia'
        ? `HP:${p.hp}${sophiaAmmo === undefined ? '' : ` ${sophiaAmmoLabel}:${sophiaAmmo}`}`
        : p.type === 'link'
          ? `HP:${p.hp} B:${p.linkBombAmmo} A:${p.linkArrowAmmo}`
          : p.type === 'samus'
            ? `HP:${p.hp} MSL:${p.samusMissileAmmo}`
            : p.type === 'simon'
              ? `HP:${p.hp} HRT:${p.simonHearts}`
              : p.type === 'ryu'
                ? `HP:${p.hp} NIN:${p.ryuNinjitsuAmmo}`
                : p.type === 'megaman' || p.type === 'bass'
                  ? `HP:${p.hp}`
                  : `HP:${p.hp}  WPN:${p.ammo}`;
  ctx.fillText(resText, 376, 6);
  ctx.fillStyle = '#FDBA74';
  ctx.fillText(p.subWeapon === 'none' ? meta.consoleTag : p.subWeapon.replace('_', ' ').toUpperCase().slice(0, 14), 376, 21);

  if (p.type === 'megaman' || p.type === 'bass') {
    const weaponIconFrame = getMegaManWeaponIconFrame(p.subWeapon);
    if (weaponIconFrame) {
      assets.drawClipFrame(ctx, 'MegaManIcon', weaponIconFrame, 10, 70, { ...env, charVariantCol: 0 });
    }
    const energyKey = getMegaManEnergyKey(p.subWeapon);
    if (energyKey) {
      const energy = p.megaManWeaponEnergy[energyKey] ?? 0;
      assets.drawClipFrame(ctx, 'MegaManEnergyBar', Math.floor(energy / 4), 32, getMegaManEnergyBarY(p), { ...env, charVariantCol: 0 });
    }
  }

  if (p.type === 'sophia') {
    const upgradeFrames = getSophiaUpgradeIconFrames(p.upgrades);
    upgradeFrames.forEach((frame, index) => {
      assets.drawClipFrame(ctx, 'SophiaIcon', frame, 56 + index * 16, 59, {
        ...env,
        charVariantCol: 0,
      });
    });
  }

  // Time
  ctx.textAlign = 'right';
  ctx.fillStyle = state.hurryUp ? '#EF4444' : '#FFFFFF';
  ctx.fillText('TIME', SCREEN_WIDTH - 16, 6);
  ctx.fillText(String(Math.ceil(state.timeLeft)).padStart(3, '0'), SCREEN_WIDTH - 16, 21);
  ctx.restore();
}
