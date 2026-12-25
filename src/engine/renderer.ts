/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE, resolveAreaTheme } from '../data/catalog';
import {
  EnemyEntity,
  EnemyKind,
  GameSettingsState,
  GameState,
  HeroEntity,
  PickupEntity,
  ProjectileEntity,
  SceneryItem,
  TileData,
} from '../types';
import {
  ANIM_DEL_FAST_MS,
  ANIM_DEL_MIN_FAST_MS,
  ANIM_DEL_MODERATE_MS,
  ANIM_DEL_SLOWEST_MS,
  ANIM_DEL_SLOW_MS,
  animFrameIndex,
  getBrickAnimIndex,
  getBushAnimIndex,
  getCoinAnimIndex,
  getDelayedLoopFrameIndex,
  getFireFlowerAnimIndex,
  getItemBlockAnimIndex,
  getKoopaShellFeetLabel,
  getRyuAttackStepSuffix,
  getStarAnimIndex,
  getWaveAnimIndex,
} from './animTiming';
import { assets } from './assets';
import {
  BACKGROUND_Y_OFS,
  getRisingWaterOffsetY,
  getWaterHazeOffsetY,
  getWaterShiftingCanvas,
  ResolvedBackgroundLayer,
  WATER_HAZE_MASK_RECT,
} from './backgrounds';
import { drawBitmapText, FONT_HUD_TYPE_NORMAL } from './bitmapFont';
import { drawScorePopEffect, drawTopScreenTextHud, getSophiaUpgradeIconFrames } from './bitmapUi';
import { ScreenRoute } from './menuState';
import { PALETTE_TYPE_MAP, readAnimStartFrameDelay } from './paletteSheet';
import {
  getSophiaBackWheelFrame,
  getSophiaDamagePaletteColumn,
  getSophiaHoverBarFrame,
  getSophiaRenderPose,
  getSophiaRenderTransform,
} from './sophia';

export { getSophiaUpgradeIconFrames };

/** BmdInfo.HIDE_TOP_CASTLES: map skins that hide elevated `castleSmall` props above ground row. */
const HIDE_TOP_CASTLES = new Set([3, 5, 6, 9, 10, 12, 13, 15]);

/** Scenery.flag uses ANIM_SLOWEST_TMR (130ms) and alternates flag/flagEnd. */
export function getFlagpoleFlagFrame(elapsedTime: number): 'flag' | 'flagEnd' {
  return Math.floor(Math.max(0, elapsedTime) / 0.13) % 2 === 0 ? 'flag' : 'flagEnd';
}

export interface DrawEnv {
  charId: HeroEntity['type'];
  charSkin: number;
  charVariantCol: number;
  charFlashItem: number;
  charFlashCol: number;
  mapSkin: number;
  enemySkin: number;
  interfaceSkin: number;
  themeNum: number;
  setNum: number;
  enemyThemeNum?: number;
  enemySetNum?: number;
  interfaceThemeNum?: number;
  interfaceSetNum?: number;
  gameBoyFilter: boolean;
}

const MEGAMAN_SUIT_COL: Record<string, number> = {
  rush_coil: 2,
  super_arm: 3,
  metal_blade: 4,
  hard_knuckle: 5,
  pharaoh_shot: 6,
  flame_blast: 8,
  magma_bazooka: 9,
  water_shield: 10,
  screw_crusher: 11,
};

const MEGAMAN_CLASSIC_FLASH_ITEM: Record<string, number> = {
  super_arm: 8,
  metal_blade: 9,
  hard_knuckle: 10,
  pharaoh_shot: 11,
  charge_kick: 12,
  flame_blast: 13,
  magma_bazooka: 5,
  water_shield: 15,
  screw_crusher: 16,
};

export function buildHeroDrawEnv(
  hero: HeroEntity,
  baseEnv: DrawEnv,
  elapsedTime: number,
  disableSkins: boolean,
  classicMode = false
): DrawEnv {
  let charVariantCol = 1;
  if (hero.type === 'mario' || hero.type === 'luigi') {
    charVariantCol = hero.subWeapon === 'fire_flower' || hero.powerTier >= 2 ? 3 : 1;
  } else if (hero.type === 'link') {
    const hasRed =
      hero.upgrades.includes('redRing') ||
      hero.upgrades.includes('UPG_redRing') ||
      (classicMode && hero.powerTier >= 2);
    const hasBlue = hero.upgrades.includes('blueRing') || hero.upgrades.includes('UPG_blueRing');
    charVariantCol = hasRed ? 3 : hasBlue ? 2 : 1;
  } else if (hero.type === 'samus') {
    const hasVaria =
      hero.upgrades.includes('variaSuit') ||
      hero.upgrades.includes('UPG_variaSuit') ||
      (classicMode && hero.powerTier >= 2);
    const missileMode = hero.subWeapon === 'missile';
    charVariantCol = hasVaria ? (missileMode ? 4 : 3) : missileMode ? 2 : 1;
  } else if (hero.type === 'megaman' || hero.type === 'bass') {
    if (hero.subWeapon === 'charge_kick') {
      charVariantCol = hero.dashTimer > 0 ? 7 : 1;
    } else {
      charVariantCol = MEGAMAN_SUIT_COL[hero.subWeapon] ?? 1;
    }
  } else if (hero.type === 'sophia') {
    charVariantCol = 0;
  }

  let charFlashItem = 0;
  let charFlashCol = 0;
  const tick30 = Math.floor(Math.max(0, elapsedTime) * 30);

  if (hero.starTimer > 0) {
    charFlashItem = 3;
    const starStep =
      hero.starTimer <= 2.5 ? Math.floor(Math.max(0, elapsedTime) * 15) : tick30;
    charFlashCol = 1 + (starStep % 4);
  } else if (
    (hero.transitionTimer ?? 0) > 0 &&
    (hero.transitionKind === 'upgrade' || hero.transitionKind === 'bill_electrocute')
  ) {
    charFlashItem = 2;
    charFlashCol = 1 + (tick30 % 4);
  } else if (hero.type === 'sophia' && hero.invulnTimer > 0) {
    const rawCol = getSophiaDamagePaletteColumn(1.25 - hero.invulnTimer);
    if (rawCol > 0) {
      charFlashItem = 2;
      charFlashCol = ((rawCol - 1) % 3) + 2;
    }
  } else if (
    hero.type === 'samus' &&
    !hero.onGround &&
    hero.jumpSpinTimer > 0 &&
    (hero.upgrades.includes('screwAttack') || hero.upgrades.includes('UPG_screwAttack'))
  ) {
    charFlashItem = 4;
    charFlashCol = 1 + (tick30 % 4);
  } else if ((hero.type === 'megaman' || hero.type === 'bass') && hero.chargeTimer > 0.2) {
    charFlashItem =
      hero.subWeapon === 'magma_bazooka'
        ? 5
        : classicMode
          ? (MEGAMAN_CLASSIC_FLASH_ITEM[hero.subWeapon] ?? 4)
          : 4;
    if (hero.chargeTimer >= 0.9) {
      charFlashCol = 4 + (tick30 % 3);
    } else if (hero.chargeTimer >= 0.62) {
      charFlashCol = tick30 % 2 === 1 ? 3 : 0;
    } else if (hero.chargeTimer >= 0.35) {
      charFlashCol = tick30 % 2 === 1 ? 2 : 0;
    } else {
      charFlashCol = tick30 % 2 === 1 ? 1 : 0;
    }
  }

  return {
    ...baseEnv,
    charId: hero.type,
    charSkin: disableSkins ? 0 : hero.skinNum,
    charVariantCol,
    charFlashItem,
    charFlashCol,
  };
}

export function renderGame(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  settings: GameSettingsState,
  renderOpts?: { route?: ScreenRoute; nowMs?: number }
): void {
  ctx.imageSmoothingEnabled = false;

  const effectiveMapSkin = settings.disableSkins ? 0 : settings.mapSkin;
  const rawEnemySkin = settings.disableSkins ? 0 : settings.enemySkin;
  const effectiveEnemySkin = rawEnemySkin === 11 ? 1 : rawEnemySkin;
  const effectiveInterfaceSkin = settings.disableSkins
    ? 0
    : settings.interfaceSkin < 0
      ? effectiveMapSkin
      : settings.interfaceSkin;

  const p = state.player;
  const classicMode = (state.settingsSnapshot?.powerupMode ?? settings.powerupMode) === 'classic';
  const resolvedTheme = resolveAreaTheme(
    state.levelId,
    state.areaId,
    state.areaType,
    effectiveMapSkin,
    state.campaignId
  );
  const resolvedEnemyTheme = resolveAreaTheme(
    state.levelId,
    state.areaId,
    state.areaType,
    effectiveEnemySkin,
    state.campaignId
  );
  const resolvedInterfaceTheme = resolveAreaTheme(
    state.levelId,
    state.areaId,
    state.areaType,
    effectiveInterfaceSkin,
    state.campaignId
  );

  const baseEnv: DrawEnv = {
    charId: p.type,
    charSkin: settings.disableSkins ? 0 : p.skinNum,
    charVariantCol: 0,
    charFlashItem: 0,
    charFlashCol: 0,
    mapSkin: effectiveMapSkin,
    enemySkin: effectiveEnemySkin,
    interfaceSkin: effectiveInterfaceSkin,
    themeNum: resolvedTheme.themeNum,
    setNum: resolvedTheme.setNum,
    enemyThemeNum: resolvedEnemyTheme.themeNum,
    enemySetNum: resolvedEnemyTheme.setNum,
    interfaceThemeNum: resolvedInterfaceTheme.themeNum,
    interfaceSetNum: resolvedInterfaceTheme.setNum,
    gameBoyFilter: settings.gameBoyFilter,
  };
  const env = buildHeroDrawEnv(p, baseEnv, state.elapsedTime, settings.disableSkins, classicMode);

  // 1. Sky / Background Color
  ctx.fillStyle = settings.gameBoyFilter ? '#cadc9f' : resolvedTheme.bgColor;
  ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);

  // 2. Parallax & Animated Background Layers (BackgroundInfo.as + WaterShiftingBg)
  const { backgroundLayers, foregroundLayers } = assets.getVisualLayers(
    effectiveMapSkin,
    resolvedTheme.themeNum,
    resolvedTheme.setNum
  );
  for (const layer of backgroundLayers) {
    drawResolvedVisualLayer(ctx, layer, state.cameraX, state.elapsedTime, env);
  }

  ctx.save();
  ctx.translate(-Math.round(state.cameraX), -Math.round(state.cameraY));

  // CastleFlag inserted near the back of the level and raised after flagpole clear
  if (
    state.castleFlag &&
    (state.mode === 'level_clear' ||
      state.mode === 'victory' ||
      state.player.goalState?.phase === 'celebrating' ||
      state.player.goalState?.phase === 'done')
  ) {
    assets.drawClipFrame(
      ctx,
      'CastleFlag',
      Math.floor(state.elapsedTime / 0.13) % 5,
      state.castleFlag.x,
      state.castleFlag.y,
      env
    );
  }

  const minCol = Math.max(0, Math.floor(state.cameraX / TILE_SIZE) - 2);
  const maxCol = Math.min(state.cols - 1, Math.ceil((state.cameraX + SCREEN_WIDTH) / TILE_SIZE) + 2);

  // 3. Original SMBC scenery depth groups
  const sceneryBack: SceneryItem[] = [];
  const sceneryNormal: SceneryItem[] = [];
  const sceneryFront: SceneryItem[] = [];
  const sceneryTop: SceneryItem[] = [];
  for (const sc of state.scenery) {
    const token = sc.token.split('&&')[0];
    const layerableTop =
      (effectiveMapSkin === 1 || effectiveMapSkin === 13) &&
      (token.startsWith('wavesDay') || token === 'wavesLava' || token === 'colorRed');
    if (layerableTop) sceneryTop.push(sc);
    else if (token === 'railing' || token === 'castleSmall' || token === 'castleBig') sceneryFront.push(sc);
    else if (
      token === 'wavesNight' ||
      token === 'colorLightBlue' ||
      token.startsWith('wavesDay') ||
      token === 'wavesLava' ||
      token === 'colorRed' ||
      token.startsWith('cloud') ||
      token.startsWith('hill') ||
      token.startsWith('bush') ||
      token === 'fence' ||
      token.startsWith('tree')
    ) {
      sceneryBack.push(sc);
    } else {
      sceneryNormal.push(sc);
    }
  }
  const sceneryCells = buildSceneryCellMap(state.scenery);
  const drawSceneryGroup = (items: SceneryItem[]) => {
    for (const sc of items) {
      if (sc.x < state.cameraX - 512 || sc.x > state.cameraX + SCREEN_WIDTH + 512) continue;
      drawSceneryItem(ctx, sc, state, env, sceneryCells);
    }
  };
  drawSceneryGroup(sceneryBack);
  drawSceneryGroup(sceneryNormal);

  // 4. Vines
  for (const vine of state.vines) {
    if (!vine.active) continue;
    for (let y = vine.y - TILE_SIZE; y >= vine.topY; y -= TILE_SIZE) {
      assets.drawClipFrame(ctx, 'VineSegment', 0, vine.x, y + TILE_SIZE, env);
    }
  }

  // 5. Flagpole flag (the pole pieces come from Scenery.flagPole / flagPoleTop) & mirrored score
  if (state.flagpole) {
    const fp = state.flagpole;
    assets.drawClipFrame(
      ctx,
      'Scenery',
      getFlagpoleFlagFrame(state.elapsedTime),
      fp.x - TILE_SIZE,
      fp.flagY,
      env
    );
    if (fp.triggered && fp.bonus !== undefined && fp.scoreY !== undefined) {
      drawScorePopEffect(
        ctx,
        String(fp.bonus),
        Math.round(fp.x + 16),
        Math.round(fp.scoreY),
        env.interfaceSkin,
        settings.gameBoyFilter,
        env.interfaceThemeNum,
        env.interfaceSetNum
      );
    }
  }
  drawSceneryGroup(sceneryFront);

  const worldNum = Math.min(8, Math.max(1, parseInt(state.levelId.split('-')[0] || '1', 10) || 1));

  // Original depth order: coins, emerging block pickups, FlyingCoin & behindGround enemies render behind ground tiles.
  for (const pk of state.pickups) {
    if (pk.kind !== 'coin' && pk.emergeTimer <= 0) continue;
    if (pk.x < state.cameraX - 48 || pk.x > state.cameraX + SCREEN_WIDTH + 48) continue;
    drawPickup(ctx, pk, state.elapsedTime, env);
  }
  for (const ef of state.effects) {
    if (ef.kind !== 'coin_pop') continue;
    if (ef.explodedAt !== undefined) {
      const frame = Math.min(7, Math.floor(((ef.age - ef.explodedAt) / 0.3) * 8));
      const ex = ef.explosionX ?? ef.x;
      const ey = ef.explosionY ?? ef.y;
      assets.drawClipFrame(ctx, 'CoinExplosion', frame, ex, ey, env);
    } else {
      assets.drawClipFrame(ctx, 'FlyingCoin', Math.floor(ef.age * 16) % 5, ef.x, ef.y, env);
    }
  }
  for (const en of state.enemies) {
    if (!en.behindGround) continue;
    if (en.x < state.cameraX - 80 || en.x > state.cameraX + SCREEN_WIDTH + 80) continue;
    drawEnemy(ctx, en, state.elapsedTime, env, worldNum);
  }
  // Character.as sets behindGround = true during pipe transitions so pipe tiles mask the hero
  if (p.pipeState && !p.goalHidden && (p.type !== 'sophia' || !p.dead)) {
    drawPlayer(ctx, p, state.elapsedTime, env, classicMode);
  }

  // 6. Tiles (Invisible mode skin 7 hides standard ground/brick until revealed)
  const invisibleSkin = effectiveMapSkin === 7;
  for (let r = 0; r < state.rows; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      const tile = state.tiles[r][c];
      if (!tile || tile.kind === 'empty' || tile.broken) continue;
      if (tile.hidden && !tile.revealed) continue;
      if (invisibleSkin && (tile.kind === 'ground' || tile.kind === 'brick')) continue;
      if ((tile.bumpOffset ?? 0) < 0) continue;
      drawTile(ctx, tile, c, r, state.elapsedTime, env);
    }
  }
  // Bumping bricks / item blocks draw after normal ground
  for (let r = 0; r < state.rows; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      const tile = state.tiles[r][c];
      if (!tile || tile.kind === 'empty' || tile.broken || (tile.bumpOffset ?? 0) >= 0) continue;
      if (tile.hidden && !tile.revealed) continue;
      if (invisibleSkin && (tile.kind === 'ground' || tile.kind === 'brick')) continue;
      drawTile(ctx, tile, c, r, state.elapsedTime, env);
    }
  }

  // 7. Springs
  for (const spr of state.springs) {
    const clip = spr.kind === 'red' ? 'SpringRed' : 'SpringGreen';
    const frame = spr.compressTimer > 0 ? 3 : 0;
    assets.drawClipFrame(ctx, clip, frame, spr.x, spr.y - 32, env);
  }

  // 8. Pully Ropes & Moving Platforms
  for (const plat of state.platforms) {
    const isPully =
      plat.platformType === 'pully' ||
      plat.platformType === 'pully_falling' ||
      plat.platformType === 'Pully';
    if (isPully && plat.ropeX !== undefined && plat.ropeTopY !== undefined) {
      const ropeH = Math.max(0, plat.y - plat.ropeTopY);
      if (ropeH > 0) {
        assets.drawClipFrame(ctx, 'PullyRope', 'pullyRope', plat.ropeX, plat.ropeTopY, {
          ...env,
          scaleY: ropeH / 32,
        });
        assets.drawClipFrame(ctx, 'PullyRopeEnd', 'pink', plat.ropeX, plat.y, env);
      }
    }
    const wTiles = Math.max(2, Math.round(plat.width / TILE_SIZE));
    const baseLabel = wTiles >= 6 ? 'normal-6' : wTiles === 4 ? 'normal-4' : wTiles === 2 ? 'normal-2' : 'normal-3';
    const platFrame = resolveOffsetClipFrame('Platform', baseLabel, animFrameIndex(state.elapsedTime, ANIM_DEL_SLOWEST_MS, 4));
    assets.drawClipFrame(ctx, 'Platform', platFrame, plat.x + plat.width / 2, plat.y + 4, {
      ...env,
      themeTileOffset: true,
    });
  }

  // Emerged power-ups & pickups (after platforms)
  for (const pk of state.pickups) {
    if (pk.kind === 'coin' || pk.emergeTimer > 0) continue;
    if (pk.x < state.cameraX - 48 || pk.x > state.cameraX + SCREEN_WIDTH + 48) continue;
    drawPickup(ctx, pk, state.elapsedTime, env);
  }

  // 9. Bowser Axe (animates start..end before hit, hitStart..hitEnd after triggered)
  if (state.axe) {
    if (state.axe.triggered) {
      const hitFrame = 4 + (Math.floor(state.elapsedTime / 0.12) % 4);
      assets.drawClipFrame(ctx, 'BowserAxe', hitFrame, state.axe.x, state.axe.y, env);
    } else {
      const axeCount = getActiveLoopFrameCount('BowserAxe', env);
      const axeDelay = getMapAnimStartDelay(env.mapSkin, 60);
      const frameIdx = getDelayedLoopFrameIndex(state.elapsedTime, axeCount, axeDelay, ANIM_DEL_SLOWEST_MS);
      assets.drawClipFrame(ctx, 'BowserAxe', frameIdx, state.axe.x, state.axe.y, env);
    }
  }

  // 11. FireBars
  for (const fb of state.fireBars) {
    for (let idx = 0; idx < fb.length; idx++) {
      const bx = fb.x + Math.cos(fb.angle) * idx * 14;
      const by = fb.y + Math.sin(fb.angle) * idx * 14;
      assets.drawClipFrame(ctx, 'FireBarChild', Math.floor(state.elapsedTime * 12) % 4, bx, by + 6, env);
    }
  }

  // 12. Foreground Enemies
  for (const en of state.enemies) {
    if (en.behindGround) continue;
    if (en.x < state.cameraX - 80 || en.x > state.cameraX + SCREEN_WIDTH + 80) continue;
    drawEnemy(ctx, en, state.elapsedTime, env, worldNum);
  }

  // 13a. Attract-mode guest heroes (TitleLevel 10-hero ensemble)
  if (state.mode === 'title' && state.attractHeroes && state.attractHeroes.length > 0) {
    for (const guest of state.attractHeroes) {
      if (guest.x < state.cameraX - 64 || guest.x > state.cameraX + SCREEN_WIDTH + 64) continue;
      const gEnv = buildHeroDrawEnv(guest, baseEnv, state.elapsedTime, settings.disableSkins, classicMode);
      drawPlayer(ctx, guest, state.elapsedTime, gEnv, classicMode);
    }
  }

  // 14. Projectiles
  for (const pr of state.projectiles) {
    drawProjectile(ctx, pr, state.elapsedTime, env);
  }

  // 15. Particle & Score Effects
  for (const ef of state.effects) {
    if (ef.kind === 'coin_pop') continue;
    if (ef.kind === 'sophia_explosion') {
      const frame = Math.min(ef.frameEnd ?? 0, (ef.frameStart ?? 0) + Math.floor(ef.age * 30));
      assets.drawClipFrame(ctx, 'SophiaExplosion', frame, ef.x, ef.y, env);
    } else if (ef.kind === 'text' && ef.text) {
      drawScorePopEffect(
        ctx,
        ef.text,
        Math.round(ef.x),
        Math.round(ef.y),
        env.interfaceSkin,
        settings.gameBoyFilter,
        env.interfaceThemeNum,
        env.interfaceSetNum
      );
    } else if (ef.kind === 'brick') {
      assets.drawClipFrame(
        ctx,
        'BrickPiece',
        state.themeNum === 2 ? 'blue' : 'brown',
        ef.x,
        ef.y,
        {
          ...env,
          rotationDeg: (ef.age * 720) % 360,
        }
      );
    } else if (ef.kind === 'explosion') {
      const expFrame = Math.min(7, 3 + Math.floor(ef.age * 16));
      assets.drawClipFrame(ctx, 'MegaManSimpleGraphics', expFrame, ef.x, ef.y, env);
    } else if (ef.kind === 'firework') {
      const frame = Math.min(3, Math.floor(ef.age / 0.115));
      assets.drawClipFrame(ctx, 'Firework', frame, ef.x, ef.y, env);
    } else if (ef.kind === 'fireball_pop') {
      const popIdx = Math.min(3, Math.floor(ef.age * 24));
      const popLabel = (['blowUp', 'blowUp-2', 'blowUp-3', 'blowUp-4'] as const)[popIdx];
      assets.drawClipFrame(ctx, 'MarioFireBall', popLabel, ef.x, ef.y, env);
    } else if (
      ef.kind === 'star_burst' ||
      ef.kind === 'canon_smoke' ||
      ef.kind === 'bowser_fire_spark'
    ) {
      const clipName =
        ef.clipName ??
        (ef.kind === 'canon_smoke'
          ? 'CanonSmoke'
          : ef.kind === 'bowser_fire_spark'
            ? 'BowserFireBallSpark'
            : 'StarBurst');
      const clipDef = assets.getClip(clipName);
      const total = Math.max(1, clipDef?.frames.length ?? 4);
      const fps = ef.clipFps ?? 30;
      const frame = Math.min(total - 1, Math.floor(ef.age * fps));
      assets.drawClipFrame(ctx, clipName, frame, ef.x, ef.y, env);
    } else if (ef.kind === 'spark') {
      assets.drawClipFrame(ctx, 'StarBurst', Math.min(5, Math.floor(ef.age * 24)), ef.x, ef.y, env);
    }
  }

  // 13b. Primary Player (hidden after touching castle door; Sophia recolors instead of blinking)
  if (!p.pipeState && !p.goalHidden && (p.type !== 'sophia' || !p.dead)) {
    const hideBlink =
      p.type !== 'sophia' &&
      (p.transitionTimer ?? 0) <= 0 &&
      p.invulnTimer > 0 &&
      Math.floor(p.invulnTimer * 18) % 2 === 0;
    if (!hideBlink) {
      drawPlayer(ctx, p, state.elapsedTime, env, classicMode);
    }
  }

  if (typeof window !== 'undefined' && window.location.hash.includes('debug-anchors')) {
    drawEntityAnchorDiagnostics(ctx, p, state.enemies);
  }

  drawSceneryGroup(sceneryTop);

  ctx.restore();

  // 15b. Foreground Pass (WaterHaze, RisingWater, BlendMode.SCREEN overlays above actors)
  for (const layer of foregroundLayers) {
    drawResolvedVisualLayer(ctx, layer, state.cameraX, state.elapsedTime, env);
  }

  // SophiaHoverBar.as is rendered at fixed stage position (30, 100)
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

  // 17. Authentic AS3 TopScreenText HUD (suppressed on TitleLevel & InformativeBlackScreens)
  const route = renderOpts?.route;
  const suppressHud =
    state.mode === 'title' &&
    route !== 'char_select' &&
    route !== 'disable_chars' &&
    route !== 'disable_chars_for_skins' &&
    route !== 'options_char_skin';
  if (!suppressHud) {
    drawTopHud(ctx, state, settings, renderOpts);
  }
}

function drawResolvedVisualLayer(
  ctx: CanvasRenderingContext2D,
  layer: ResolvedBackgroundLayer,
  cameraX: number,
  elapsedTime: number,
  env: DrawEnv
): void {
  let yOffset = BACKGROUND_Y_OFS;
  if (layer.specialType === 'wh') {
    yOffset += getWaterHazeOffsetY(elapsedTime);
  } else if (layer.specialType === 'rw') {
    yOffset += getRisingWaterOffsetY(elapsedTime);
  }

  ctx.save();
  if (layer.specialType === 'wh') {
    ctx.beginPath();
    ctx.rect(
      WATER_HAZE_MASK_RECT.x,
      WATER_HAZE_MASK_RECT.y,
      WATER_HAZE_MASK_RECT.width,
      WATER_HAZE_MASK_RECT.height
    );
    ctx.clip();
  }
  if (layer.blendMode === 'screen') {
    ctx.globalCompositeOperation = 'screen';
  }

  if (layer.clipName) {
    const clip = assets.getClip(layer.clipName);
    const totalFrames = Math.max(1, clip?.frames.length ?? 1);
    const animMs = layer.animSpeedMs > 0 ? layer.animSpeedMs : 120;
    const frameIdx = Math.floor((Math.max(0, elapsedTime) * 1000) / animMs) % totalFrames;
    const bgW = assets.getClipTileWidth(layer.clipName, SCREEN_WIDTH);
    const raw = (cameraX * layer.scrollSpeed) % bgW;
    const offsetX = -(raw < 0 ? raw + bgW : raw);
    for (let x = offsetX; x < SCREEN_WIDTH; x += bgW) {
      assets.drawClipFrame(ctx, layer.clipName, frameIdx, Math.round(x), Math.round(yOffset), env);
    }
  } else if (layer.imageUrl) {
    const bgImg = assets.getImageSync(layer.imageUrl);
    if (bgImg && bgImg.naturalWidth > 0) {
      const source: CanvasImageSource =
        layer.specialType === 'ws' ? getWaterShiftingCanvas(bgImg, elapsedTime) : bgImg;
      const bgW = bgImg.naturalWidth * 2;
      const bgH = bgImg.naturalHeight * 2;
      const raw = (cameraX * layer.scrollSpeed) % bgW;
      const offsetX = -(raw < 0 ? raw + bgW : raw);
      for (let x = offsetX; x < SCREEN_WIDTH; x += bgW) {
        ctx.drawImage(
          source,
          0,
          0,
          bgImg.naturalWidth,
          bgImg.naturalHeight,
          Math.round(x),
          Math.round(yOffset),
          bgW,
          bgH
        );
      }
    }
  }

  ctx.restore();
}

function resolveOffsetClipFrame(clipName: string, startLabel: string, offset: number): string | number {
  const clip = assets.getClip(clipName);
  const startNum = clip?.labels[startLabel];
  if (startNum !== undefined) {
    return Math.max(0, startNum - 1 + offset);
  }
  return startLabel;
}

function getActiveLoopFrameCount(
  clipName: 'Brick' | 'ItemBlock' | 'Coin' | 'BowserAxe',
  env: DrawEnv
): number {
  let count = 4;
  while (count > 1 && assets.isClipFrameEmpty(clipName, count - 1, env)) {
    count--;
  }
  return count;
}

function getMapAnimStartDelay(mapSkin: number, itemNum: number): number {
  const pal = assets.getParsedMainPaletteSync(mapSkin);
  return readAnimStartFrameDelay(pal, itemNum, PALETTE_TYPE_MAP);
}

export function buildSceneryCellMap(scenery: SceneryItem[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const sc of scenery) {
    const base = sc.token.split('&&')[0];
    const key = `${sc.col},${sc.row}`;
    let set = map.get(key);
    if (!set) {
      set = new Set<string>();
      map.set(key, set);
    }
    set.add(base);
  }
  return map;
}

/**
 * Exact AS3 `Level.replaceScenery()` neighbor auto-detection for bushes, railings, and platform stems.
 */
export function resolveSceneryThemeVariant(
  sc: SceneryItem,
  sceneryCells: Map<string, Set<string>>,
  tiles: TileData[][]
): string {
  const t = sc.token.split('&&')[0];
  if (t === 'bushGreen') {
    const hasLeft = sceneryCells.get(`${sc.col - 1},${sc.row}`)?.has('bushGreen') ?? false;
    const hasRight = sceneryCells.get(`${sc.col + 1},${sc.row}`)?.has('bushGreen') ?? false;
    if (hasLeft && hasRight) return 'bushGreenMid';
    if (hasRight) return 'bushGreenLeft';
    if (hasLeft) return 'bushGreenRight';
    return 'bushGreenSmall';
  }
  if (t === 'railing') {
    const hasTokenPrefix = (col: number, row: number, prefix: string): boolean => {
      const set = sceneryCells.get(`${col},${row}`);
      if (!set) return false;
      for (const tok of set) {
        if (tok.includes(prefix)) return true;
      }
      return false;
    };
    const hasLeft = hasTokenPrefix(sc.col - 1, sc.row, 'railing');
    const hasRight = hasTokenPrefix(sc.col + 1, sc.row, 'railing');
    if (hasLeft && hasRight) return 'railingMid';
    if (hasRight) return 'railingLft';
    if (hasLeft) return 'railingRht';
    return 'railing';
  }
  if (t === 'standardPlatformStem') {
    const hasLeft = sceneryCells.get(`${sc.col - 1},${sc.row}`)?.has('standardPlatformStem') ?? false;
    const hasRight = sceneryCells.get(`${sc.col + 1},${sc.row}`)?.has('standardPlatformStem') ?? false;
    const topTile = tiles[sc.row - 1]?.[sc.col];
    const hasGroundAbove = Boolean(
      topTile &&
        topTile.kind !== 'empty' &&
        topTile.kind !== 'lava' &&
        !topTile.broken &&
        (!topTile.hidden || topTile.revealed)
    );
    const topSuffix = hasGroundAbove ? 'Top' : '';
    if (hasLeft && hasRight) return `standardPlatformStemMid${topSuffix}`;
    if (hasRight) return `standardPlatformStemLft${topSuffix}`;
    if (hasLeft) return `standardPlatformStemRht${topSuffix}`;
    return `standardPlatformStemSin${topSuffix}`;
  }
  return t;
}

function drawSceneryItem(
  ctx: CanvasRenderingContext2D,
  sc: SceneryItem,
  state: GameState,
  env: DrawEnv,
  sceneryCells: Map<string, Set<string>>
): void {
  const t = sc.token.split('&&')[0];
  if (state.areaType === 'castle' && (t === 'castleSmall' || t === 'castleBig')) return;
  if (t.startsWith('sceneryText_')) {
    const drewText = assets.drawClipFrame(ctx, 'Scenery', t, sc.x, sc.y, { ...env, strictLabel: true });
    if (drewText) return;
    const ch = t.replace('sceneryText_', '');
    const txt = ch === 'WelcomeToWarpZone' ? 'WELCOME TO WARP ZONE!' : ch;
    drawBitmapText(ctx, {
      text: txt.toUpperCase(),
      x: Math.round(sc.x),
      y: Math.round(sc.y - 22),
      font: 'hud',
      type: FONT_HUD_TYPE_NORMAL,
      interfaceSkin: env.interfaceSkin,
      gameBoyFilter: settingsGameBoyFallback(env),
      align: 'center',
    });
    return;
  }

  // Level.as: halfwayPoint & gameStateWatch are invisible triggers with no sprite.
  if (t === 'halfwayPoint' || t === 'gameStateWatch') {
    return;
  }

  if (
    t.startsWith('bush') ||
    t.startsWith('tree') ||
    t.startsWith('railing') ||
    t.startsWith('standardPlatformStem') ||
    t === 'fence'
  ) {
    const themeLabel = resolveSceneryThemeVariant(sc, sceneryCells, state.tiles);
    const frameTarget = themeLabel.startsWith('bushGreen')
      ? resolveOffsetClipFrame('SceneryTheme', themeLabel, getBushAnimIndex(state.elapsedTime))
      : themeLabel;
    const drew = assets.drawClipFrame(ctx, 'SceneryTheme', frameTarget, sc.x, sc.y, {
      ...env,
      themeTileOffset: true,
      strictLabel: typeof frameTarget === 'string',
    });
    if (drew) return;
  }

  if (t === 'wavesDay' || t === 'wavesDayEven' || t === 'wavesDayOdd') {
    const baseLabel = t === 'wavesDayOdd' || (t === 'wavesDay' && sc.col % 2 !== 0) ? 'wavesDayOdd' : 'wavesDayEven';
    const waveFrame = resolveOffsetClipFrame('Scenery', baseLabel, getWaveAnimIndex(state.elapsedTime, 8));
    assets.drawClipFrame(ctx, 'Scenery', waveFrame, sc.x, sc.y, env);
    return;
  }
  if (t === 'wavesNight' || t === 'wavesLava') {
    const waveFrame = resolveOffsetClipFrame('Scenery', t, getWaveAnimIndex(state.elapsedTime, 8));
    assets.drawClipFrame(ctx, 'Scenery', waveFrame, sc.x, sc.y, env);
    return;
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
  };
  const label = clipLabelMap[t] || t;
  if (t === 'castleSmall' && sc.y !== SCREEN_HEIGHT - TILE_SIZE * 3 && HIDE_TOP_CASTLES.has(env.mapSkin)) {
    return;
  }
  if (
    (env.mapSkin === 3 || env.mapSkin === 4) &&
    ((t === 'castleSmall' && sc.y === SCREEN_HEIGHT - TILE_SIZE * 3) || t === 'castleBig')
  ) {
    const repImg = assets.getReplacementCastleImage(env.mapSkin, env.gameBoyFilter);
    if (repImg) {
      const natW = repImg instanceof HTMLImageElement ? repImg.naturalWidth : repImg.width;
      const natH = repImg instanceof HTMLImageElement ? repImg.naturalHeight : repImg.height;
      const drawW = natW * 2;
      const drawH = natH * 2;
      const tileOfs = 6;
      let ofsX = t === 'castleSmall' ? -TILE_SIZE * 2 : -TILE_SIZE;
      const ofsY = -(drawH - TILE_SIZE - 64);
      const flipAtStart = sc.x < 300;
      if (flipAtStart) {
        ofsX += drawW / 2 + (t === 'castleSmall' ? TILE_SIZE * 3 : TILE_SIZE * 4) - tileOfs * 2;
      } else {
        ofsX += (t === 'castleSmall' ? TILE_SIZE - tileOfs : TILE_SIZE * 2) - tileOfs;
      }
      ctx.save();
      ctx.translate(Math.round(sc.x + ofsX), Math.round(sc.y + ofsY));
      if (flipAtStart) ctx.scale(-1, 1);
      ctx.drawImage(repImg, 0, 0, natW, natH, 0, 0, drawW, drawH);
      ctx.restore();
      return;
    }
  }
  assets.drawClipFrame(ctx, 'Scenery', label, sc.x, sc.y, { ...env, strictLabel: true });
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
    const lavaFrame = resolveOffsetClipFrame('Scenery', 'wavesLava', getWaveAnimIndex(elapsed, 8));
    assets.drawClipFrame(ctx, 'Scenery', lavaFrame, cx, botY, env);
    return;
  }

  if (tile.used) {
    const blockClip = tile.usedBlockType === 'brick' ? 'Brick' : 'ItemBlock';
    const blockFrame = (tile.bumpOffset ?? 0) < 0
      ? 'hitMoving'
      : tile.usedInvisible ? 'hitRestingInvisible' : 'hitResting';
    assets.drawClipFrame(ctx, blockClip, blockFrame, x, y, env);
    return;
  }

  if (tile.kind === 'qblock') {
    const count = getActiveLoopFrameCount('ItemBlock', env);
    const delay = getMapAnimStartDelay(env.mapSkin, 55);
    const frame = getItemBlockAnimIndex(elapsed, count, delay);
    assets.drawClipFrame(ctx, 'ItemBlock', frame, x, y, env);
    return;
  }

  if (tile.kind === 'brick') {
    const count = getActiveLoopFrameCount('Brick', env);
    const delay = getMapAnimStartDelay(env.mapSkin, 51);
    const frame = getBrickAnimIndex(elapsed, count, delay);
    assets.drawClipFrame(ctx, 'Brick', frame, x, y, env);
    return;
  }

  if (tile.kind === 'ice_block') {
    assets.drawClipFrame(ctx, 'GroundTheme', 'groundBlock', x, y, {
      ...env,
      themeTileOffset: true,
      freezeIce: true,
    });
    return;
  }

  if (tile.kind === 'bridge') {
    assets.drawClipFrame(ctx, 'GroundTheme', 'bowserBridge', x, y, {
      ...env,
      themeTileOffset: true,
    });
    return;
  }

  if (tile.token === 'groundBillBlasterTop') {
    const drewCanon = assets.drawClipFrame(ctx, 'Canon', 0, x, y, env);
    if (drewCanon) return;
  }

  if (tile.kind.startsWith('pipe') || tile.kind === 'blaster') {
    const simpleLabel = tile.variant || tile.token;
    assets.drawClipFrame(ctx, 'SimpleGround', simpleLabel, x, y, env);
    return;
  }

  const variant = tile.variant || 'groundBlock';
  assets.drawClipFrame(ctx, 'GroundTheme', variant, x, y, {
    ...env,
    themeTileOffset: true,
  });
}

function drawPickup(ctx: CanvasRenderingContext2D, pk: PickupEntity, elapsed: number, env: DrawEnv): void {
  if (pk.kind === 'rush_companion') {
    const blinkOut = pk.rushState === 'wait' && (pk.rushTimer ?? 4) < 2.0 && Math.floor(elapsed * 16) % 2 === 0;
    if (blinkOut) return;
    const rushLabel =
      pk.rushState === 'spring'
        ? 'spring'
        : pk.rushState === 'fall'
          ? 'fly'
          : Math.floor(elapsed * 6) % 2 === 0
            ? 'standStart'
            : 'standEnd';
    assets.drawClipFrame(ctx, 'Rush', rushLabel, pk.x, pk.y, env);
    return;
  }

  const emergeDelay = pk.emergeDelay ?? 0;
  const emergeDuration = pk.emergeDuration ?? 0.36;
  const emergeProgress =
    pk.emergeTimer > emergeDelay
      ? Math.max(0, Math.min(1, 1 - (pk.emergeTimer - emergeDelay) / emergeDuration))
      : 1;
  const drawY = pk.emergeTimer > 0 ? pk.emergeStartY - (pk.emergeStartY - pk.y) * emergeProgress : pk.y;
  const frameSlow4 = animFrameIndex(elapsed, ANIM_DEL_SLOW_MS, 4);
  const pickupAlpha = pk.fadeAt !== undefined && pk.age >= pk.fadeAt ? 0.65 : 1;

  if (pk.kind === 'UPG_mushroom') {
    assets.drawClipFrame(ctx, 'Mushroom', 'redStart', pk.x, drawY, { ...env, alpha: pickupAlpha });
    return;
  }
  if (pk.kind === 'UPG_fireFlower' || pk.kind === 'fireFlower') {
    assets.drawClipFrame(ctx, 'FireFlower', getFireFlowerAnimIndex(elapsed, env.themeNum), pk.x, drawY, {
      ...env,
      alpha: pickupAlpha,
    });
    return;
  }

  // AS3 character Pickup clips render UPG_/REG_ identifiers using <CharClass>Pickup + label
  if (pk.kind.startsWith('UPG_') || pk.kind.startsWith('REG_')) {
    const rawLabel = pk.kind.slice(4);
    const clipMap: Record<string, string> = {
      mario: 'MarioBasePickup',
      luigi: 'MarioBasePickup',
      link: 'LinkPickup',
      samus: 'SamusPickup',
      megaman: 'MegaManPickup',
      bass: 'MegaManPickup',
      simon: 'SimonPickup',
      bill: 'BillPickup',
      ryu: 'RyuPickup',
      sophia: 'SophiaPickup',
    };
    let pickupClip = clipMap[env.charId] ?? 'SophiaPickup';
    let label = rawLabel;
    if (pickupClip === 'MarioBasePickup') {
      label = 'fireFlower';
    } else if (pickupClip === 'BillPickup' && (rawLabel === 'rapid1' || rawLabel === 'rapid2')) {
      label = pk.emergeTimer > 0 ? 'rapidSmall' : 'rapid';
    } else if (pickupClip === 'BillPickup' && pk.emergeTimer > 0) {
      label = `${rawLabel}Small`;
    } else if (pickupClip === 'SimonPickup' && rawLabel === 'whipLevel2') {
      label = 'whipLevel3';
    } else if (pickupClip === 'RyuPickup' && rawLabel === 'infiniteJumpSlash') {
      label = 'jumpSlash';
    } else if (pickupClip === 'MegaManPickup' && rawLabel === 'chargeShot') {
      label = 'energyBalancer';
    } else if (pickupClip === 'MegaManPickup' && (rawLabel === 'bassBuster' || rawLabel === 'megaBuster')) {
      pickupClip = 'MegaManProjectile';
      label = rawLabel === 'bassBuster' ? 'bassBuster' : 'megaBusterStart';
    } else if (pickupClip === 'LinkPickup' && rawLabel === 'shortBoomerang') {
      pickupClip = 'LinkBoomerang';
      label = 'yellowStart';
    } else if (pickupClip === 'SophiaPickup' && rawLabel === 'wallJump') {
      label = 'wallClimb';
    }
    assets.drawClipFrame(ctx, pickupClip, label, pk.x, drawY, {
      ...env,
      alpha: pickupAlpha,
    });
    return;
  }

  let clip = 'Mushroom';
  let label: string | number = 'redStart';
  if (pk.kind === 'coin') {
    clip = 'Coin';
    const coinCount = getActiveLoopFrameCount('Coin', env);
    const coinDelay = getMapAnimStartDelay(env.mapSkin, 57);
    label = getCoinAnimIndex(elapsed, coinCount, coinDelay);
  } else if (pk.kind === 'oneUp') {
    clip = 'Mushroom';
    label = 'greenStart';
  } else if (pk.kind === 'poisonMushroom') {
    clip = 'Mushroom';
    label = 'poisonStart';
  } else if (pk.kind === 'star') {
    clip = 'Star';
    label = getStarAnimIndex(elapsed);
  } else if (pk.kind === 'hammer') {
    clip = 'HammerPickup';
    label = frameSlow4;
  } else if (pk.kind === 'clock') {
    clip = 'Clock';
    label = frameSlow4;
  } else if (pk.kind === 'wing') {
    clip = 'Wing';
    label = frameSlow4;
  } else if (pk.kind === 'hudsonBee') {
    clip = 'HudsonBee';
    label = frameSlow4;
  } else if (pk.kind === 'atom') {
    clip = 'Atom';
    label = 0;
  } else if (pk.kind === 'explodingRabbit') {
    clip = 'ExplodingRabbitPowerup';
    label = frameSlow4;
  } else if (pk.kind === 'ammo') {
    clip = 'SimonProjectile';
    label = 'heart';
  }

  assets.drawClipFrame(ctx, clip, label, pk.x, drawY, { ...env, alpha: pickupAlpha });
}

function getEnemyVisualSpec(
  kind: EnemyKind,
  en: EnemyEntity,
  elapsed: number,
  worldNum = 1
): { clip: string; label: string | number } {
  const f2 = animFrameIndex(en.animTimer, ANIM_DEL_SLOW_MS, 2);
  const shellSpinF2 = animFrameIndex(en.animTimer, ANIM_DEL_FAST_MS, 2);
  if (kind === 'goomba') {
    return { clip: 'Goomba', label: en.state === 'squished' ? 'die' : f2 === 0 ? 'walkStart' : 'walkEnd' };
  }
  if (kind === 'koopa_green' || kind === 'parakoopa_green' || kind === 'parakoopa_green_horiz') {
    return {
      clip: 'KoopaGreen',
      label:
        en.state === 'sliding_shell'
          ? shellSpinF2 === 0
            ? 'shellSpinStart'
            : 'shellSpinEnd'
          : en.state === 'shell'
            ? getKoopaShellFeetLabel(kind, en.stateTimer, en.animTimer)
            : en.winged
              ? f2 === 0
                ? 'wingStart'
                : 'wingEnd'
              : f2 === 0
                ? 'walkStart'
                : 'walkEnd',
    };
  }
  if (kind === 'koopa_red' || kind === 'parakoopa_red') {
    return {
      clip: 'KoopaRed',
      label:
        en.state === 'sliding_shell'
          ? shellSpinF2 === 0
            ? 'shellSpinStart'
            : 'shellSpinEnd'
          : en.state === 'shell'
            ? getKoopaShellFeetLabel(kind, en.stateTimer, en.animTimer)
            : en.winged
              ? f2 === 0
                ? 'wingStart'
                : 'wingEnd'
              : f2 === 0
                ? 'walkStart'
                : 'walkEnd',
    };
  }
  if (kind === 'beetle') {
    return { clip: 'Beetle', label: en.state === 'shell' || en.state === 'sliding_shell' ? 'shell' : f2 === 0 ? 'walkStart' : 'walkEnd' };
  }
  if (kind === 'spiketop') {
    return { clip: 'SpikeTop', label: f2 === 0 ? 'walkStart' : 'walkEnd' };
  }
  if (kind === 'spiny') {
    return { clip: 'Spiney', label: en.stateTimer > 0 ? (f2 === 0 ? 'ballStart' : 'ballEnd') : f2 === 0 ? 'walkStart' : 'walkEnd' };
  }
  if (kind === 'piranha_green' || kind === 'piranha_green_down') {
    return { clip: 'PiranhaGreen', label: f2 === 0 ? 'open_1' : 'close_1' };
  }
  if (kind === 'piranha_red' || kind === 'piranha_red_down') {
    return { clip: 'PiranhaRed', label: f2 === 0 ? 'open_1' : 'close_1' };
  }
  if (kind === 'cheep_slow') return { clip: 'CheepSlow', label: f2 === 0 ? 'start' : 'end' };
  if (kind === 'cheep_fast') return { clip: 'CheepFast', label: f2 === 0 ? 'start' : 'end' };
  if (kind === 'cheep_flying') return { clip: 'CheepFlying', label: f2 === 0 ? 'start' : 'end' };
  if (kind === 'blooper') return { clip: 'Bloopa', label: en.vy < 0 ? 'stretched' : 'smushed' };
  if (kind === 'lakitu') return { clip: 'Lakitu', label: en.shootTimer < 0.25 ? 'hide' : 'normal' };
  if (kind === 'hammer_bro' || kind === 'hammer_bro_chase') {
    return {
      clip: 'HammerBro',
      label: (en.hammerBroWindupTimer ?? 0) > 0 ? (f2 === 0 ? 'throw-1' : 'throw-2') : f2 === 0 ? 'walk-1' : 'walk-2',
    };
  }
  if (kind === 'bullet_bill') {
    return { clip: 'BulletBill', label: ['flyStart', 'fly-2', 'fly-3', 'fly-4'][animFrameIndex(en.animTimer, ANIM_DEL_MIN_FAST_MS, 4)] };
  }
  if (kind === 'podoboo') return { clip: 'LavaFireBall', label: animFrameIndex(elapsed, ANIM_DEL_MIN_FAST_MS, 3) };
  if (kind === 'bowser') {
    if (en.bowserFallingBridge) {
      return {
        clip: 'Bowser',
        label: Math.floor(en.animTimer * 14) % 2 === 0 ? 'fallStart' : 'fallEnd',
      };
    }
    if (en.state === 'dead') return { clip: 'Bowser', label: `die_${worldNum}` };
    if ((en.bowserPrepareTimer ?? 0) > 0) return { clip: 'Bowser', label: 'prepareFire' };
    if ((en.bowserAfterFireTimer ?? 0) > 0) return { clip: 'Bowser', label: 'breatheFire' };
    if (en.vy !== 0) return { clip: 'Bowser', label: 'jump' };
    return { clip: 'Bowser', label: animFrameIndex(en.animTimer, ANIM_DEL_SLOW_MS, 6) };
  }
  if (kind === 'bowser_fake') {
    if (en.bowserFallingBridge) {
      return {
        clip: 'BowserFake',
        label: Math.floor(en.animTimer * 14) % 2 === 0 ? 'fallStart' : 'fallEnd',
      };
    }
    if (en.state === 'dead') return { clip: 'BowserFake', label: 'die' };
    if ((en.bowserPrepareTimer ?? 0) > 0) return { clip: 'BowserFake', label: 'prepareFire' };
    if ((en.bowserAfterFireTimer ?? 0) > 0) return { clip: 'BowserFake', label: 'breatheFire' };
    if (en.vy !== 0) return { clip: 'BowserFake', label: 'jump' };
    return { clip: 'BowserFake', label: animFrameIndex(en.animTimer, ANIM_DEL_SLOW_MS, 6) };
  }
  if (kind === 'crab') {
    const angry = en.hp <= 400;
    return {
      clip: 'Crab',
      label: angry ? (f2 === 0 ? 'walkStartAngry' : 'walkEndAngry') : f2 === 0 ? 'walkStart' : 'walkEnd',
    };
  }
  if (kind === 'fly') {
    return {
      clip: 'Fly',
      label: en.vy === 0 && en.vx === 0 ? 'stand' : f2 === 0 ? 'flyStart' : 'flyEnd',
    };
  }
  if (kind === 'fire_enemy') return { clip: 'FireEnemy', label: animFrameIndex(en.animTimer, ANIM_DEL_MIN_FAST_MS, 4) };
  if (kind === 'barrel') return { clip: 'Barrel', label: animFrameIndex(en.animTimer, ANIM_DEL_SLOW_MS, 4) };
  if (kind === 'icicle') return { clip: 'Icicle', label: animFrameIndex(en.animTimer, ANIM_DEL_SLOW_MS, 4) };
  return { clip: 'Goomba', label: f2 === 0 ? 'walkStart' : 'walkEnd' };
}

function drawEnemy(
  ctx: CanvasRenderingContext2D,
  en: EnemyEntity,
  elapsed: number,
  env: DrawEnv,
  worldNum = 1
): void {
  const flash = en.hitFlashTimer > 0 && Math.floor(en.hitFlashTimer * 30) % 2 === 0;
  if (flash) return;

  const displayKind =
    en.kind === 'bowser_fake' && en.fakeDisguiseKind && en.state !== 'dead'
      ? en.fakeDisguiseKind
      : en.kind;
  const { clip, label } = getEnemyVisualSpec(displayKind, en, elapsed, worldNum);

  const flippedY =
    (en.kind === 'bowser' || en.kind === 'bowser_fake') && en.bowserFallingBridge
      ? false
      : en.upsideDown
        ? en.state !== 'dead'
        : en.state === 'dead';
  const scaleY = flippedY ? -1 : 1;
  const drawY = !en.upsideDown && flippedY ? en.y - en.height : en.y;
  // StatFxFreeze.as: solid ice palette until final 1250ms, then toggle off/on every 40ms.
  const freezeIce =
    en.state === 'frozen' &&
    (en.frozenTimer > 1.25 || Math.floor((Math.max(0, en.frozenTimer) * 1000) / 40) % 2 === 1);

  assets.drawClipFrame(ctx, clip, label, en.x, drawY, {
    ...env,
    facing: en.facing,
    scaleY,
    freezeIce,
  });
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
    ctx.strokeRect(Math.round(x - width / 2) + 0.5, Math.round(y - height) + 0.5, width, height);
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

export interface ResolvedPlayerPose {
  clip: string;
  label: string | number;
  facing: 1 | -1;
  scaleX?: number;
  rotationDeg?: number;
  hiddenSubClips?: string[];
  overrideSubClipFrames?: Record<string, string | number>;
  overrideSubClipOffsets?: Record<string, { x?: number; y?: number }>;
  overrideSubClipRotations?: Record<string, number>;
  hasFeather?: boolean;
  swordExtension?: boolean;
  isWhipping?: boolean;
  isAttacking?: boolean;
  fallbackLabel?: string | number;
}

export function resolvePlayerClipPose(
  p: HeroEntity,
  elapsed: number,
  env: DrawEnv,
  classicMode: boolean
): ResolvedPlayerPose {
  if (p.charSelPose) {
    if (p.type === 'mario' || p.type === 'luigi') {
      return { clip: 'Mario', label: p.charSelPose, facing: p.facing, hasFeather: p.upgrades.includes('capeFeather') };
    }
    if (p.type === 'link') {
      const swordTier = p.upgrades.includes('magicSword') ? 3 : p.powerTier >= 1 ? 2 : 1;
      const shieldTier = p.upgrades.includes('magicShield') ? 2 : 1;
      return {
        clip: 'Link',
        label: p.charSelPose,
        facing: p.facing,
        overrideSubClipFrames: { LinkSword: `sword_${swordTier}`, LinkShield: `side_${shieldTier}` },
      };
    }
    if (p.type === 'samus') return { clip: 'Samus', label: p.charSelPose, facing: p.facing };
    if (p.type === 'megaman' || p.type === 'bass') {
      return {
        clip: 'MegaMan',
        label: p.charSelPose,
        facing: p.facing,
        hiddenSubClips: p.type === 'bass' ? ['MegaManHead', 'head'] : undefined,
      };
    }
    if (p.type === 'bill') return { clip: 'Bill', label: p.charSelPose, facing: p.facing };
    if (p.type === 'simon') return { clip: 'Simon', label: p.charSelPose, facing: p.facing };
    if (p.type === 'ryu') return { clip: 'Ryu', label: p.charSelPose, facing: p.facing };
    if (p.type === 'sophia') {
      return {
        clip: 'Sophia',
        label: 'main',
        facing: p.facing,
        overrideSubClipFrames: {
          SophiaBase: p.charSelPose,
          SophiaFrontWheel: 'start',
          SophiaBackWheel: 'start',
        },
      };
    }
  }

  if ((p.transitionTimer ?? 0) > 0) {
    const dur = Math.max(0.05, p.transitionDuration || 1.0);
    const prog = Math.max(0, Math.min(0.999, 1 - (p.transitionTimer ?? 0) / dur));
    if (p.type === 'mario' || p.type === 'luigi') {
      if (p.transitionKind === 'grow') {
        return { clip: 'Mario', label: 82 + Math.floor(prog * 13), facing: p.facing, fallbackLabel: 'stand_2' };
      }
      if (p.transitionKind === 'shrink') {
        return { clip: 'Mario', label: 96 + Math.floor(prog * 18), facing: p.facing, fallbackLabel: 'stand_1' };
      }
    } else if (p.type === 'link' && p.transitionKind === 'upgrade') {
      const swordTier = p.upgrades.includes('magicSword') ? 3 : p.powerTier >= 1 ? 2 : 1;
      const shieldTier = p.upgrades.includes('magicShield') ? 2 : 1;
      return {
        clip: 'Link',
        label: 'raiseArms',
        facing: p.facing,
        overrideSubClipFrames: { LinkSword: `sword_${swordTier}`, LinkShield: `side_${shieldTier}` },
      };
    } else if (p.type === 'bill' && p.transitionKind === 'bill_electrocute') {
      return {
        clip: 'Bill',
        label: Math.floor(elapsed * 40) % 2 === 0 ? 'electrocuteStart' : 'electrocuteEnd',
        facing: p.facing,
      };
    } else if (
      (p.type === 'megaman' || p.type === 'bass') &&
      (p.transitionKind === 'shrink' || p.transitionKind === 'damage')
    ) {
      return {
        clip: 'MegaMan',
        label: 'takeDamage',
        facing: p.facing,
        hiddenSubClips: p.type === 'bass' ? ['MegaManHead', 'head'] : undefined,
      };
    } else if (p.type === 'simon' && (p.transitionKind === 'shrink' || p.transitionKind === 'damage')) {
      return { clip: 'Simon', label: 'takeDamage', facing: p.facing };
    } else if (p.type === 'ryu' && (p.transitionKind === 'shrink' || p.transitionKind === 'damage')) {
      return { clip: 'Ryu', label: 'takeDamage', facing: p.facing };
    }
  }

  if (p.pipeState) {
    p = {
      ...p,
      onGround: true,
      crouching: false,
      vx: p.pipeState.dir === 'right' ? 50 : 0,
      vy: 0,
      shootAnimTimer: 0,
      attackTimer: 0,
    };
  }

  const walking = p.onGround && Math.abs(p.vx) > 12;
  const shooting = p.shootAnimTimer > 0;
  const climbing = p.climbingVine || p.goalState?.phase === 'sliding' || p.goalState?.phase === 'flag_delay';

  if (p.type === 'mario' || p.type === 'luigi') {
    const tier = p.powerTier >= 1 ? 2 : 1;
    let label: string | number = `stand_${tier}`;
    let fallbackLabel: string | number | undefined;

    if (p.dead) {
      label = 'die_1';
    } else if (climbing) {
      const climbIdx = Math.abs(p.vy) > 5 || p.goalState?.phase === 'sliding'
        ? animFrameIndex(elapsed, ANIM_DEL_SLOW_MS, 2)
        : 0;
      label = climbIdx === 0 ? `climbStart_${tier}` : `climbEnd_${tier}`;
    } else if (p.crouching) {
      label = `crouch_${tier}`;
    } else if (!p.onGround) {
      if (p.inWater) {
        if (p.vy < -20 || Math.abs(p.vx) > 25) {
          const pf = animFrameIndex(elapsed, ANIM_DEL_MODERATE_MS, 8);
          label = pf === 0 ? `paddleFastStart_${tier}` : pf === 7 ? `paddleFastEnd_${tier}` : `paddleFast-${pf + 1}_${tier}`;
        } else {
          label = animFrameIndex(elapsed, ANIM_DEL_SLOWEST_MS, 2) === 0 ? `swimStillStart_${tier}` : `swimStillEnd_${tier}`;
        }
      } else if (p.vy > 0 && !assets.isClipFrameEmpty('Mario', `fallStart_${tier}`, env)) {
        label = animFrameIndex(elapsed, ANIM_DEL_SLOW_MS, 2) === 0 ? `fallStart_${tier}` : `fallEnd_${tier}`;
        fallbackLabel = `jumpStart_${tier}`;
      } else {
        label = animFrameIndex(elapsed, ANIM_DEL_FAST_MS, 2) === 0 ? `jumpStart_${tier}` : `jumpEnd_${tier}`;
      }
    } else if (
      ((p.vx > 40 && p.aimX < 0) || (p.vx < -40 && p.aimX > 0)) &&
      !assets.isClipFrameEmpty('Mario', `skid_${tier}`, env)
    ) {
      label = `skid_${tier}`;
    } else if (walking) {
      const hasWalk4 = !assets.isClipFrameEmpty('Mario', `walk-4_${tier}`, env);
      if (shooting && tier === 2) {
        const wf = (p.walkFrame % 3) + 1;
        label = `walkShoot-${wf}_2`;
      } else {
        const wf = (p.walkFrame % (hasWalk4 ? 4 : 3)) + 1;
        label = `walk-${wf}_${tier}`;
      }
    } else if (shooting && tier === 2) {
      label = 'shoot_2';
    } else if (p.aimY < 0 && !assets.isClipFrameEmpty('Mario', `standUp_${tier}`, env)) {
      label = `standUp_${tier}`;
    }

    return {
      clip: 'Mario',
      label,
      facing: p.facing,
      hasFeather: p.upgrades.includes('capeFeather'),
      fallbackLabel,
    };
  }

  if (p.type === 'megaman' || p.type === 'bass') {
    let label = 'stand';
    const throwing =
      p.attackTimer > 0 &&
      (p.subWeapon === 'metal_blade' ||
        p.subWeapon === 'hard_knuckle' ||
        p.subWeapon === 'screw_crusher' ||
        p.subWeapon === 'water_shield' ||
        p.subWeapon === 'super_arm');
    const aimDiagUp = p.aimY < 0 && p.aimX !== 0;
    const aimUp = p.aimY < 0 && p.aimX === 0;
    const aimDiagDwn = p.aimY > 0 && p.aimX !== 0;

    if (p.dashTimer > 0) {
      label = 'dash';
    } else if (p.slideTimer > 0) {
      label = 'slide';
    } else if (climbing) {
      if (shooting) {
        label = aimDiagDwn ? 'climbShootDiagDwn' : aimUp ? 'climbShootUp' : 'climbShootDiagUp';
      } else {
        label = Math.abs(p.vy) > 5 && animFrameIndex(elapsed, ANIM_DEL_SLOW_MS, 2) === 1 ? 'climbEnd' : 'climbStart';
      }
    } else if (!p.onGround) {
      if (throwing) label = 'jumpThrow';
      else if (shooting) {
        label = aimUp ? 'jumpShootUp' : aimDiagUp ? 'jumpShootDiagUp' : aimDiagDwn ? 'jumpShootDiagDwn' : 'jumpShoot';
      } else {
        label = 'jump';
      }
    } else if (walking) {
      const wf = (p.walkFrame % 4) + 1;
      label = shooting ? `walkShoot-${wf}` : `walk-${wf}`;
    } else if (throwing) {
      label = 'throw';
    } else if (shooting) {
      label = aimUp ? 'shootUp' : aimDiagUp ? 'shootDiagUp' : aimDiagDwn ? 'shootDiagDwn' : 'shoot';
    }

    const armLabel = throwing
      ? label === 'stand' || label === 'throw'
        ? 'standThrow'
        : 'throw'
      : shooting
        ? 'shoot'
        : walking
          ? `walk-${(p.walkFrame % 3) + 1}`
          : 'normal';
    const headFrame = Math.floor(elapsed * 10) % 28 === 0 ? 'closedOpen_1' : 'openClosed_1';

    return {
      clip: 'MegaMan',
      label,
      facing: p.facing,
      hiddenSubClips: p.type === 'bass' ? ['MegaManHead', 'head'] : undefined,
      overrideSubClipFrames: {
        MegaManArm: armLabel,
        MegaManHead: headFrame,
      },
    };
  }

  if (p.type === 'samus') {
    let label = 'stand';
    const upAim = p.aimY < 0;
    if (p.morphBall) {
      label = ['ballStart', 'ball-2', 'ball-3', 'ballEnd'][animFrameIndex(elapsed, ANIM_DEL_MIN_FAST_MS, 4)];
    } else if (climbing) {
      label = Math.abs(p.vy) > 5 && animFrameIndex(elapsed, ANIM_DEL_SLOW_MS, 2) === 1 ? 'climbEnd' : 'climbStart';
    } else if (p.jumpSpinTimer > 0 && !p.onGround) {
      label = ['flipStart', 'flip-2', 'flip-3', 'flipEnd'][animFrameIndex(elapsed, ANIM_DEL_FAST_MS, 4)];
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
    return { clip: 'Samus', label, facing: p.facing };
  }

  if (p.type === 'link') {
    let label = 'stand';
    const isSpinningAir = !p.onGround && p.jumpSpinTimer > 0 && p.attackTimer <= 0;
    if (climbing) {
      label = Math.abs(p.vy) > 5 && animFrameIndex(elapsed, ANIM_DEL_SLOW_MS, 2) === 1 ? 'climbEnd' : 'climbStart';
    } else if (!p.onGround && p.attackTimer > 0) {
      if (p.aimY > 0) {
        label = p.attackTimer > 0.12 ? 'dwnThrustStart' : 'dwnThrustEnd';
      } else if (p.aimY < 0) {
        label = p.attackTimer > 0.12 ? 'upThrustStart' : 'upThrustEnd';
      } else {
        label = p.attackTimer > 0.14 ? 'attackStart' : p.attackTimer > 0.06 ? 'attack-2' : 'attackEndJump';
      }
    } else if (!p.onGround && p.linkThrust) {
      label =
        p.linkThrust === 'down'
          ? (p.linkThrustTimer ?? 0) < 0.08
            ? 'dwnThrustStart'
            : 'dwnThrustEnd'
          : (p.linkThrustTimer ?? 0) < 0.08
            ? 'upThrustStart'
            : 'upThrustEnd';
    } else if (p.attackTimer > 0) {
      if (p.aimY < 0) {
        label = p.attackTimer > 0.14 ? 'attackUpStart' : p.attackTimer > 0.06 ? 'attackUp2' : 'attackUpEnd';
      } else if (p.aimY > 0) {
        label = p.attackTimer > 0.14 ? 'attackDownStart' : p.attackTimer > 0.06 ? 'attackDown2' : 'attackDownEnd';
      } else {
        label = p.attackTimer > 0.14 ? 'attackStart' : p.attackTimer > 0.06 ? 'attack-2' : 'attackEndGround';
      }
    } else if (isSpinningAir) {
      label = animFrameIndex(elapsed, ANIM_DEL_FAST_MS, 4) === 0 ? 'jumpStart' : 'jumpEnd';
    } else if (!p.onGround) {
      label = 'jumpStart';
    } else if (walking) {
      label = ['walkStart', 'walk-2', 'walk-3', 'walkEnd'][p.walkFrame % 4];
    }

    const swordTier = p.upgrades.includes('magicSword') ? 3 : p.powerTier >= 1 ? 2 : 1;
    const shieldTier = p.upgrades.includes('magicShield') ? 2 : 1;
    let shieldPrefix = 'side';
    if (label === 'attackDownStart' || label === 'dwnThrustEnd') shieldPrefix = 'down';
    else if (label === 'attackDown2') shieldPrefix = 'front';
    else if (label === 'attackUpStart' || label === 'upThrustEnd') shieldPrefix = 'up';

    return {
      clip: 'Link',
      label,
      facing: p.facing,
      isAttacking: p.attackTimer > 0,
      overrideSubClipFrames: {
        LinkSword: `sword_${swordTier}`,
        LinkShield: `${shieldPrefix}_${shieldTier}`,
      },
    };
  }

  if (p.type === 'simon') {
    let label = 'stand';
    const whipTier = p.upgrades.includes('whipLevel3') ? 3 : p.powerTier >= 1 ? 2 : 1;
    let whipLabel: string | number = `hang_${whipTier}`;
    const isWhipping = p.attackTimer > 0 && p.shootAnimTimer <= 0;

    if (p.dead) {
      label = animFrameIndex(elapsed, ANIM_DEL_SLOWEST_MS, 2) === 0 ? 'dieStart' : 'dieEnd';
    } else if (climbing) {
      label = Math.abs(p.vy) > 5 && animFrameIndex(elapsed, ANIM_DEL_SLOW_MS, 2) === 1 ? 'climbEnd' : 'climbStart';
    } else if (p.attackTimer > 0) {
      if (isWhipping) {
        const prefix = p.crouching ? 'crouchAttack' : 'attack';
        label = p.attackTimer > 0.16 ? `${prefix}Start` : p.attackTimer > 0.08 ? `${prefix}-2` : `${prefix}End`;
        whipLabel =
          p.attackTimer > 0.16
            ? `hang_${whipTier}`
            : p.attackTimer > 0.08
              ? `wave_${whipTier}`
              : `straight_${whipTier}`;
      } else {
        const prefix = p.crouching ? 'crouchThrow' : 'throw';
        label = p.attackTimer > 0.16 ? `${prefix}Start` : p.attackTimer > 0.08 ? `${prefix}-2` : `${prefix}End`;
      }
    } else if (p.crouching) {
      label = 'crouch';
    } else if (!p.onGround) {
      label = p.vy > 0 ? 'fall' : 'jump';
    } else if (walking) {
      label = ['walkStart', 'walk-2', 'walk-3', 'walkEnd'][p.walkFrame % 4];
    }

    return {
      clip: 'Simon',
      label,
      facing: p.facing,
      isWhipping,
      overrideSubClipFrames: { SimonWhip: whipLabel },
    };
  }

  if (p.type === 'bill') {
    if (p.dead) {
      return {
        clip: 'Bill',
        label: animFrameIndex(elapsed, ANIM_DEL_SLOWEST_MS, 2) === 0 ? 'dieStart' : 'dieEnd',
        facing: p.facing,
      };
    }
    if (climbing) {
      const cl = Math.abs(p.vy) > 5 && animFrameIndex(elapsed, ANIM_DEL_SLOW_MS, 2) === 1 ? 'climbEnd' : 'climbStart';
      return { clip: 'Bill', label: cl, facing: p.facing };
    }
    if (p.crouching) {
      return { clip: 'Bill', label: shooting ? 'crouchShoot' : 'crouch', facing: p.facing };
    }
    if (!p.onGround) {
      if (p.jumpSpinTimer > 0) {
        const jf = ['jumpStart', 'jump-2', 'jump-3', 'jumpEnd'][animFrameIndex(elapsed, ANIM_DEL_MODERATE_MS, 4)];
        return { clip: 'Bill', label: jf, facing: p.facing };
      }
      return {
        clip: 'Bill',
        label: 'main',
        facing: p.facing,
        overrideSubClipFrames: {
          BillLegs: 'fall',
          BillTorso: 'fall',
        },
      };
    }
    const legLabel = walking ? ['walk-1', 'walk-2', 'walk-3', 'walkEnd'][p.walkFrame % 4] : 'stand';
    let torsoLabel = 'normal';
    if (p.aimY < 0 && p.aimX === 0) torsoLabel = shooting ? 'upShoot' : 'up';
    else if (p.aimY < 0) torsoLabel = shooting ? 'diagUpShoot' : 'diagUp';
    else if (p.aimY > 0) torsoLabel = shooting ? 'diagDwnShoot' : 'diagDwn';
    else if (shooting) torsoLabel = 'normalShoot';
    else if (walking) torsoLabel = ['walk-1', 'walk-2', 'walk-3', 'walk-4', 'walk-5', 'walk-6', 'walkEnd'][p.walkFrame % 7];

    const torsoDown = legLabel === 'walk-2' || p.shootAnimTimer > 0.12;
    return {
      clip: 'Bill',
      label: 'main',
      facing: p.facing,
      overrideSubClipFrames: {
        BillLegs: legLabel,
        BillTorso: torsoLabel,
      },
      overrideSubClipOffsets: torsoDown ? { BillTorso: { y: 2 } } : undefined,
    };
  }

  if (p.type === 'ryu') {
    let label = ['standStart', 'stand-2', 'stand-3', 'stand-4', 'standEnd'][animFrameIndex(elapsed, ANIM_DEL_SLOWEST_MS, 5)];
    const hasSwordExt = p.upgrades.includes('swordExtension') || p.upgrades.includes('UPG_swordExtension');
    if (p.dead) {
      label = 'die';
    } else if (p.goalState?.phase === 'sliding' || p.goalState?.phase === 'flag_delay') {
      const cf = ['climbPoleStart', 'climbPole-2', 'climbPoleEnd'][animFrameIndex(elapsed, ANIM_DEL_SLOW_MS, 3)];
      label = cf;
    } else if (p.wallClinging || p.climbingVine) {
      if (Math.abs(p.vy) > 5) {
        label = ['climbStart', 'climb-2', 'climbEnd'][animFrameIndex(elapsed, ANIM_DEL_SLOW_MS, 3)];
      } else {
        label = 'climbStop';
      }
    } else if (p.jumpSlashActive && !p.onGround) {
      label = ['jumpSlashStart', 'jumpSlash-2', 'jumpSlash-3', 'jumpSlash-4', 'jumpSlashEnd'][
        animFrameIndex(elapsed, ANIM_DEL_FAST_MS, 5)
      ];
    } else if (p.attackTimer > 0) {
      const step = getRyuAttackStepSuffix(p.attackTimer, hasSwordExt);
      if (!p.onGround) {
        const hasJumpSlash =
          p.jumpSpinTimer > 0 &&
          (p.upgrades.includes('jumpSlash') ||
            p.upgrades.includes('UPG_jumpSlash') ||
            p.upgrades.includes('infiniteJumpSlash') ||
            p.upgrades.includes('UPG_infiniteJumpSlash'));
        if (hasJumpSlash) {
          label = ['jumpSlashStart', 'jumpSlash-2', 'jumpSlash-3', 'jumpSlash-4', 'jumpSlashEnd'][
            animFrameIndex(elapsed, ANIM_DEL_FAST_MS, 5)
          ];
        } else {
          label = `fallAttack${step}`;
        }
      } else if (p.crouching) {
        label = `crouchAttack${step}`;
      } else {
        label = `attack${step}`;
      }
    } else if (p.crouching) {
      label = 'crouch';
    } else if (!p.onGround) {
      if (p.jumpSpinTimer > 0) {
        label = ['flipStart', 'flip-2', 'flip-3', 'flip-4', 'flipEnd'][animFrameIndex(elapsed, ANIM_DEL_FAST_MS, 5)];
      } else {
        label = 'fall';
      }
    } else if (walking) {
      label = ['walkStart', 'walk-2', 'walk-3', 'walk-4', 'walkEnd'][p.walkFrame % 5];
    }

    return {
      clip: 'Ryu',
      label,
      facing: p.facing,
      swordExtension: hasSwordExt,
    };
  }

  // Sophia III
  const pose = getSophiaRenderPose(p, elapsed, classicMode);
  const transform = getSophiaRenderTransform(p);
  const climbingVine = p.climbingVine;
  const frontWheelFrame = climbingVine ? 'start' : pose.frontWheelFrame;
  let backWheelFrame: string | number = climbingVine ? 'roll-4' : pose.backWheelFrame;
  if (!climbingVine && pose.syncBackWheelFrame) {
    backWheelFrame = getSophiaBackWheelFrame(pose.frontWheelFrame);
  }
  const sophiaFrame: string | number =
    !climbingVine && p.sophiaWallTransitionActive && p.sophiaWallTransitionFrameIndex !== undefined
      ? p.sophiaWallTransitionFrameIndex
      : 'main';

  return {
    clip: 'Sophia',
    label: sophiaFrame,
    facing: transform.facing,
    scaleX: transform.scaleX,
    rotationDeg: transform.rotationDeg,
    overrideSubClipFrames: {
      SophiaBase: climbingVine ? 'horz' : pose.baseFrame,
      SophiaFrontWheel: frontWheelFrame,
      SophiaBackWheel: backWheelFrame,
    },
    overrideSubClipOffsets: climbingVine
      ? {
          SophiaBase: { x: 11, y: -15 },
          SophiaFrontWheel: { x: -9, y: -27 },
          SophiaBackWheel: { x: 23, y: 5 },
        }
      : {
          SophiaBase: { y: pose.baseOffsetY },
          SophiaFrontWheel: { x: pose.frontWheelOffsetX, y: pose.wheelOffsetY },
          SophiaBackWheel: { x: pose.backWheelOffsetX, y: pose.wheelOffsetY },
        },
    overrideSubClipRotations: climbingVine
      ? {
          SophiaBase: -90,
          SophiaFrontWheel: -90,
          SophiaBackWheel: -90,
        }
      : undefined,
  };
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  p: HeroEntity,
  elapsed: number,
  env: DrawEnv,
  classicMode: boolean
): void {
  if (p.vineHidden) return;

  const pose = resolvePlayerClipPose(p, elapsed, env, classicMode);
  const drew = assets.drawClipFrame(ctx, pose.clip, pose.label, p.x, p.y, {
    ...env,
    facing: pose.facing,
    scaleX: pose.scaleX,
    rotationDeg: pose.rotationDeg,
    hiddenSubClips: pose.hiddenSubClips,
    overrideSubClipFrames: pose.overrideSubClipFrames,
    overrideSubClipOffsets: pose.overrideSubClipOffsets,
    overrideSubClipRotations: pose.overrideSubClipRotations,
    hasFeather: pose.hasFeather,
    swordExtension: pose.swordExtension,
    isWhipping: pose.isWhipping,
    isAttacking: pose.isAttacking,
  });
  if (!drew && pose.fallbackLabel !== undefined) {
    assets.drawClipFrame(ctx, pose.clip, pose.fallbackLabel, p.x, p.y, {
      ...env,
      facing: pose.facing,
      hasFeather: pose.hasFeather,
    });
  }

  if (p.pharaohCharging && (p.type === 'megaman' || p.type === 'bass')) {
    const balloonIdx = p.chargeTimer >= 0.9
      ? 47 + (Math.floor(elapsed * 15) % 4)
      : Math.min(46, 42 + Math.floor(p.chargeTimer * 5));
    assets.drawClipFrame(ctx, 'MegaManProjectile', balloonIdx, p.x, p.y - p.height - 14, {
      ...env,
      facing: p.facing,
    });
  }

  if (p.liftingPickupKind) {
    drawPickup(
      ctx,
      {
        id: 'lift',
        kind: p.liftingPickupKind,
        x: p.x,
        y: p.y - p.height - 4,
        vx: 0,
        vy: 0,
        width: 16,
        height: 16,
        emergeTimer: 0,
        emergeStartY: 0,
        bounces: false,
        gravityScale: 0,
        age: elapsed,
        collected: false,
      },
      elapsed,
      { ...env, charFlashItem: 0, charFlashCol: 0 }
    );
  }

  if (p.charSelJason) {
    assets.drawClipFrame(ctx, 'Jason', 'stand', p.charSelJason.x, p.charSelJason.y, {
      ...env,
      charVariantCol: 0,
      charFlashItem: 0,
      charFlashCol: 0,
      facing: 1,
    });
  }

  // Wing air-swim visual aura
  if (p.wingTimer > 0 && (p.wingTimer > 2 || Math.floor(elapsed * 14) % 2 === 0)) {
    assets.drawClipFrame(
      ctx,
      'Wing',
      Math.floor(elapsed * 10) % 4,
      p.x - p.facing * 14,
      p.y - p.height * 0.45,
      { ...env, charVariantCol: 0, charFlashItem: 0, charFlashCol: 0, scaleX: 0.7, scaleY: 0.7 }
    );
  }

  // Active HammerWeapon swing overlay
  const hammerActive = (p.hammerWeaponTimer ?? p.hammerTimer) > 0;
  if (hammerActive && !p.dead) {
    const hammerPose = p.hammerWeaponPose ?? (p.hammerFrame !== 'side' ? 'above' : 'side');
    const hx = hammerPose === 'above' ? p.x : p.x + p.facing * (p.width / 2);
    const hy = hammerPose === 'above' ? p.y - p.height : p.y - 16;
    assets.drawClipFrame(ctx, 'HammerWeapon', hammerPose, hx, hy, {
      ...env,
      charVariantCol: 0,
      charFlashItem: 0,
      charFlashCol: 0,
      facing: p.facing,
    });
  }
}

export function resolveProjectileClipSpec(
  pr: ProjectileEntity,
  elapsed: number
): { clip: string; label: string | number } {
  const f2Fast = animFrameIndex(elapsed, ANIM_DEL_FAST_MS, 2);
  const f3Fast = animFrameIndex(elapsed, ANIM_DEL_FAST_MS, 3);
  const f4Fast = animFrameIndex(elapsed, ANIM_DEL_FAST_MS, 4);
  const f5Mod = animFrameIndex(pr.age, ANIM_DEL_MODERATE_MS, 5);

  if (pr.kind === 'mario_fireball') {
    return { clip: 'MarioFireBall', label: f4Fast };
  }
  if (pr.kind === 'mega_buster') {
    return { clip: 'MegaManProjectile', label: f2Fast === 0 ? 'megaBusterStart' : 'megaBusterEnd' };
  }
  if (pr.kind === 'bass_buster') {
    return { clip: 'MegaManProjectile', label: 'bassBuster' };
  }
  if (pr.kind === 'mega_charge') {
    return { clip: 'MegaManProjectile', label: 5 + f4Fast };
  }
  if (pr.kind === 'mega_charge_weak') {
    return { clip: 'MegaManProjectile', label: f2Fast === 0 ? 'weakChargeStart' : 'weakChargeEnd' };
  }
  if (pr.kind === 'metal_blade') {
    return { clip: 'MegaManProjectile', label: f2Fast === 0 ? 'metalBladeStart' : 'metalBladeEnd' };
  }
  if (pr.kind === 'water_shield_orb') {
    return { clip: 'MegaManProjectile', label: 'waterShield' };
  }
  if (pr.kind === 'pharaoh_shot') {
    if (pr.width >= 30) return { clip: 'MegaManProjectile', label: f2Fast === 0 ? 'pharaohBigStart' : 'pharaohBigEnd' };
    if (pr.width >= 22) return { clip: 'MegaManProjectile', label: 'pharaohMedium' };
    return { clip: 'MegaManProjectile', label: 'pharaohSmall' };
  }
  if (pr.kind === 'flame_blast') {
    if (pr.age > 0.18 && Math.abs(pr.vy) < 25) {
      return { clip: 'MegaManProjectile', label: 25 + animFrameIndex(pr.age, ANIM_DEL_MIN_FAST_MS, 15) };
    }
    return { clip: 'MegaManProjectile', label: 'flameBlastBullet' };
  }
  if (pr.kind === 'magma_bazooka') {
    return { clip: 'MegaManProjectile', label: (pr.width >= 22 ? 12 : 9) + f3Fast };
  }
  if (pr.kind === 'hard_knuckle') {
    if (pr.age < 0.16) return { clip: 'MegaManProjectile', label: 17 + animFrameIndex(pr.age, ANIM_DEL_FAST_MS, 5) };
    return { clip: 'MegaManProjectile', label: f2Fast === 0 ? 'hardKnuckleStart' : 'hardKnuckleEnd' };
  }
  if (pr.kind === 'screw_crusher') {
    return { clip: 'MegaManProjectile', label: f2Fast === 0 ? 'screwCrusherStart' : 'screwCrusherEnd' };
  }
  if (pr.kind === 'bill_normal') return { clip: 'BillBullet', label: 'normal' };
  if (pr.kind === 'bill_red') return { clip: 'BillBullet', label: 'red' };
  if (pr.kind === 'bill_laser') return { clip: 'BillBullet', label: 'laser' };
  if (pr.kind === 'bill_flare') return { clip: 'BillBullet', label: 'flare' };
  if (pr.kind === 'samus_beam') return { clip: 'SamusShot', label: 'normal' };
  if (pr.kind === 'samus_ice') return { clip: 'SamusShot', label: 'ice' };
  if (pr.kind === 'samus_wave') return { clip: 'SamusShot', label: 'wave' };
  if (pr.kind === 'missile') return { clip: 'SamusShot', label: 'missile' };
  if (pr.kind === 'morph_bomb') {
    if (pr.maxAge - pr.age < 0.12) {
      return { clip: 'SamusBomb', label: 4 + animFrameIndex(elapsed, ANIM_DEL_FAST_MS, 3) };
    }
    return { clip: 'SamusBomb', label: f4Fast };
  }
  if (pr.kind === 'dagger') return { clip: 'SimonProjectile', label: 'dagger' };
  if (pr.kind === 'simon_axe') return { clip: 'SimonProjectile', label: f4Fast };
  if (pr.kind === 'simon_cross') return { clip: 'SimonProjectile', label: 4 + f3Fast };
  if (pr.kind === 'holy_water') {
    if (pr.bounces === 0 && Math.abs(pr.vy) > 15) {
      return { clip: 'SimonProjectile', label: 'holyWaterBottle' };
    }
    return { clip: 'SimonProjectile', label: 8 + animFrameIndex(pr.age, ANIM_DEL_MIN_FAST_MS, 9) };
  }
  if (pr.kind === 'boomerang' || pr.kind === 'magic_boomerang') {
    const startIdx = pr.kind === 'magic_boomerang' ? 5 : 0;
    return { clip: 'LinkBoomerang', label: startIdx + f4Fast };
  }
  if (pr.kind === 'arrow') return { clip: 'LinkProjectile', label: 'arrow' };
  if (pr.kind === 'sword_beam') return { clip: 'LinkProjectile', label: f4Fast };
  if (pr.kind === 'link_bomb') {
    if (pr.maxAge - pr.age < 0.45) {
      return { clip: 'LinkProjectile', label: 5 + Math.min(15, Math.floor((0.45 - Math.max(0, pr.maxAge - pr.age)) * 35)) };
    }
    return { clip: 'LinkProjectile', label: 'bomb' };
  }
  if (pr.kind === 'shuriken') return { clip: 'RyuProjectile', label: f4Fast };
  if (pr.kind === 'windmill_shuriken') return { clip: 'RyuProjectile', label: 4 + f4Fast };
  if (pr.kind === 'fire_dragon') return { clip: 'RyuProjectile', label: 8 + f4Fast };
  if (pr.kind === 'fire_wheel') return { clip: 'RyuProjectile', label: 12 + f4Fast };
  if (pr.kind === 'sophia_crusher') return { clip: 'SophiaBullet', label: 8 + f4Fast };
  if (pr.kind === 'sophia_hyper') return { clip: 'SophiaBullet', label: 'hyperStart' };
  if (pr.kind === 'sophia_bullet') return { clip: 'SophiaBullet', label: f2Fast === 0 ? 'normalStart' : 'normalEnd' };
  if (pr.kind === 'sophia_missile' || pr.kind === 'homing_missile') {
    const inactiveHoming = pr.kind === 'homing_missile' && pr.targetEnemyId === undefined;
    const mIdx = inactiveHoming ? 3 : 4 + f3Fast;
    return { clip: 'SophiaBullet', label: mIdx };
  }
  if (pr.kind === 'bowser_fire') return { clip: 'BowserFireBall', label: f3Fast };
  if (pr.kind === 'enemy_hammer' || pr.kind === 'player_hammer') {
    const startIdx = String(pr.id ?? '').startsWith('bh') ? 5 : 0;
    return { clip: 'Hammer', label: startIdx + f5Mod };
  }
  return { clip: '', label: 0 };
}

function drawProjectile(ctx: CanvasRenderingContext2D, pr: ProjectileEntity, elapsed: number, env: DrawEnv): void {
  const { clip, label } = resolveProjectileClipSpec(pr, elapsed);
  if (clip) {
    const isSophiaProjectile =
      pr.kind === 'sophia_bullet' ||
      pr.kind === 'sophia_hyper' ||
      pr.kind === 'sophia_crusher' ||
      pr.kind === 'sophia_missile' ||
      pr.kind === 'homing_missile';
    const renderY = isSophiaProjectile ? pr.y : pr.y + pr.height / 2;
    const projectileEnv = isSophiaProjectile
      ? {
          ...env,
          charVariantCol: 0,
          charFlashItem: pr.age < 0.4 ? 8 : 0,
          charFlashCol: pr.age < 0.4 ? 2 + (Math.floor(pr.age * 30) % 4) : 0,
        }
      : {
          ...env,
          charVariantCol: 0,
          charFlashItem: 0,
          charFlashCol: 0,
        };
    assets.drawClipFrame(ctx, clip, label, pr.x, renderY, {
      ...projectileEnv,
      facing: pr.kind === 'homing_missile' ? 1 : pr.facing,
      rotationDeg: pr.rotationDeg,
    });
  }
}

function settingsGameBoyFallback(env: DrawEnv): boolean {
  return env.gameBoyFilter;
}

function drawTopHud(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  settings: GameSettingsState,
  renderOpts?: { route?: ScreenRoute; nowMs?: number }
): void {
  const p = state.player;
  const cheats = state.activeCheats ?? settings.cheats;
  const effectiveMapSkin = settings.disableSkins ? 0 : settings.mapSkin;
  const effectiveInterfaceSkin = settings.disableSkins
    ? 0
    : settings.interfaceSkin < 0
      ? effectiveMapSkin
      : settings.interfaceSkin;

  const route = renderOpts?.route;
  const isCharSelRoom =
    route === 'char_select' ||
    route === 'disable_chars' ||
    route === 'disable_chars_for_skins' ||
    (state.mode === 'title' && route === 'options_char_skin');

  const resolvedInterfaceTheme = resolveAreaTheme(
    state.levelId,
    state.areaId,
    state.areaType,
    effectiveInterfaceSkin,
    state.campaignId
  );

  drawTopScreenTextHud(ctx, {
    charId: p.type,
    charSkin: settings.disableSkins ? 0 : p.skinNum,
    score: state.score,
    coins: state.coins,
    levelId: state.levelId,
    timeLeft: state.timeLeft,
    powerTier: p.powerTier,
    subWeapon: p.subWeapon,
    ammo: p.ammo,
    upgrades: p.upgrades,
    weaponEnergy:
      p.type === 'megaman' || p.type === 'bass'
        ? cheats.infiniteAmmo
          ? 112
          : p.weaponEnergy[p.subWeapon] ?? 112
        : undefined,
    sophiaMissileAmmo: p.sophiaMissileAmmo,
    sophiaHomingMissileAmmo: p.sophiaHomingMissileAmmo,
    hoverFuel: p.hoverFuel,
    maxHoverFuel: p.maxHoverFuel,
    showTime: !isCharSelRoom && (state.mode === 'playing' || state.mode === 'paused'),
    showTimeLabel: !isCharSelRoom,
    settings,
    mapSkin: effectiveMapSkin,
    interfaceSkin: effectiveInterfaceSkin,
    interfaceThemeNum: resolvedInterfaceTheme.themeNum,
    interfaceSetNum: resolvedInterfaceTheme.setNum,
    nowMs: renderOpts?.nowMs ?? (typeof performance !== 'undefined' ? performance.now() : 0),
  });
}
