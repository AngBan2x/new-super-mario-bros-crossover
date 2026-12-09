/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CHAR_META, SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE, resolveAreaTheme } from '../data/catalog';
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
  ANIM_DEL_SLOW_MS,
  animFrameIndex,
  getBushAnimIndex,
  getCoinAnimIndex,
  getFireFlowerAnimIndex,
  getItemBlockAnimIndex,
  getKoopaShellFeetLabel,
  getRyuAttackStepSuffix,
  getStarAnimIndex,
  getWaveAnimIndex,
} from './animTiming';
import { assets } from './assets';
import { drawBitmapText, FONT_HUD_TYPE_NORMAL } from './bitmapFont';
import { drawScorePopEffect, drawTopScreenTextHud, getSophiaUpgradeIconFrames } from './bitmapUi';
import { ScreenRoute } from './menuState';
import {
  getSophiaBackWheelFrame,
  getSophiaDamagePaletteColumn,
  getSophiaHoverBarFrame,
  getSophiaRenderPose,
  getSophiaRenderTransform,
} from './sophia';

export { getSophiaUpgradeIconFrames };

/** Scenery.flag uses ANIM_SLOWEST_TMR (130ms) and alternates flag/flagEnd. */
export function getFlagpoleFlagFrame(elapsedTime: number): 'flag' | 'flagEnd' {
  return Math.floor(Math.max(0, elapsedTime) / 0.13) % 2 === 0 ? 'flag' : 'flagEnd';
}

interface DrawEnv {
  charId: HeroEntity['type'];
  charSkin: number;
  charVariantCol: number;
  mapSkin: number;
  enemySkin: number;
  interfaceSkin: number;
  themeNum: number;
  setNum: number;
  gameBoyFilter: boolean;
}

function buildHeroDrawEnv(
  hero: HeroEntity,
  baseEnv: DrawEnv,
  elapsedTime: number,
  disableSkins: boolean
): DrawEnv {
  let charVariantCol = 0;
  if (hero.starTimer > 0) {
    charVariantCol = 2 + (Math.floor(elapsedTime * 18) % 3);
  } else if (hero.powerTier >= 2 && hero.type !== 'sophia') {
    charVariantCol = 1;
  }
  return {
    ...baseEnv,
    charId: hero.type,
    charSkin: disableSkins ? 0 : hero.skinNum,
    charVariantCol,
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
  const effectiveInterfaceSkin = settings.disableSkins ? 0 : settings.interfaceSkin;

  const p = state.player;
  const resolvedTheme = resolveAreaTheme(
    state.levelId,
    state.areaId,
    state.areaType,
    effectiveMapSkin,
    state.campaignId
  );

  const baseEnv: DrawEnv = {
    charId: p.type,
    charSkin: settings.disableSkins ? 0 : p.skinNum,
    charVariantCol: 0,
    mapSkin: effectiveMapSkin,
    enemySkin: effectiveEnemySkin,
    interfaceSkin: effectiveInterfaceSkin,
    themeNum: resolvedTheme.themeNum,
    setNum: resolvedTheme.setNum,
    gameBoyFilter: settings.gameBoyFilter,
  };
  const env = buildHeroDrawEnv(p, baseEnv, state.elapsedTime, settings.disableSkins);

  // 1. Sky / Background Color
  ctx.fillStyle = settings.gameBoyFilter ? '#cadc9f' : resolvedTheme.bgColor;
  ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);

  // 2. Parallax Background Images
  const bgUrls = assets.getBackgroundLayerUrls(
    effectiveMapSkin,
    resolvedTheme.themeNum,
    resolvedTheme.setNum
  );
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

  // CastleFlag inserted near the back of the level and raised after flagpole clear
  if (state.castleFlag && (state.mode === 'level_clear' || state.mode === 'victory')) {
    assets.drawClipFrame(
      ctx,
      'CastleFlag',
      Math.floor(state.elapsedTime * 2) % 2,
      state.castleFlag.x,
      state.castleFlag.y,
      env
    );
  } else if (state.castleDoor && state.castleDoor.castleFlagY !== undefined) {
    const fx = state.castleDoor.x;
    const fy = state.castleDoor.castleFlagY;
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(fx - 1, fy, 2, 20);
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(fx - 14, fy, 13, 10);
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
        ctx.fillStyle = vine.color === 'blue' ? '#38BDF8' : '#16A34A';
        ctx.fillRect(vine.x - 4, y, 8, TILE_SIZE);
      }
    }
  }

  // 5. Flagpole flag (the pole pieces come from Scenery.flagPole / flagPoleTop)
  if (state.flagpole) {
    const fp = state.flagpole;
    const drewFlag = assets.drawClipFrame(
      ctx,
      'Scenery',
      getFlagpoleFlagFrame(state.elapsedTime),
      fp.x - TILE_SIZE,
      fp.flagY,
      env
    );
    if (!drewFlag) {
      const h = fp.bottomY - fp.topY;
      ctx.fillStyle = '#22C55E';
      ctx.fillRect(fp.x - 2, fp.topY + 8, 4, h - 8);
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(fp.x, fp.topY + 6, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(fp.x - TILE_SIZE, fp.flagY, 24, 14);
    }
  }
  drawSceneryGroup(sceneryFront);

  // Original depth order: coins & FlyingCoin & behindGround enemies render behind ground tiles.
  for (const pk of state.pickups) {
    if (pk.kind !== 'coin') continue;
    if (pk.x < state.cameraX - 48 || pk.x > state.cameraX + SCREEN_WIDTH + 48) continue;
    drawPickup(ctx, pk, state.elapsedTime, env);
  }
  for (const ef of state.effects) {
    if (ef.kind !== 'coin_pop') continue;
    const drew = assets.drawClipFrame(ctx, 'FlyingCoin', Math.floor(ef.age * 16) % 5, ef.x, ef.y, env);
    if (!drew) {
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(ef.x - 5, ef.y - 12, 10, 14);
    }
  }
  for (const en of state.enemies) {
    if (!en.behindGround) continue;
    if (en.x < state.cameraX - 80 || en.x > state.cameraX + SCREEN_WIDTH + 80) continue;
    drawEnemy(ctx, en, state.elapsedTime, env);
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
    const drew = assets.drawClipFrame(ctx, clip, frame, spr.x, spr.y - 32, env);
    if (!drew) {
      ctx.fillStyle = spr.kind === 'red' ? '#EF4444' : '#22C55E';
      ctx.fillRect(spr.x - 14, spr.y - (spr.compressTimer > 0 ? 16 : 28), 28, spr.compressTimer > 0 ? 16 : 28);
    }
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
        const drewEnd = assets.drawClipFrame(ctx, 'PullyRopeEnd', 'gray', plat.ropeX, plat.ropeTopY + 12, env);
        if (!drewEnd) {
          ctx.fillStyle = '#CBD5E1';
          ctx.fillRect(plat.ropeX - 6, plat.ropeTopY - 4, 12, 8);
        }
        ctx.fillStyle = '#E2E8F0';
        ctx.fillRect(Math.round(plat.ropeX) - 2, Math.round(plat.ropeTopY), 4, Math.round(ropeH));
      }
    }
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

  // Emerging power-ups & pickups (after platforms)
  for (const pk of state.pickups) {
    if (pk.kind === 'coin') continue;
    if (pk.x < state.cameraX - 48 || pk.x > state.cameraX + SCREEN_WIDTH + 48) continue;
    drawPickup(ctx, pk, state.elapsedTime, env);
  }

  // 9. Bowser Axe
  if (state.axe && !state.axe.triggered) {
    const frameIdx = Math.floor(state.elapsedTime * 8) % 6;
    const drew = assets.drawClipFrame(ctx, 'BowserAxe', frameIdx, state.axe.x, state.axe.y, env);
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

  // 12. Foreground Enemies
  for (const en of state.enemies) {
    if (en.behindGround) continue;
    if (en.x < state.cameraX - 80 || en.x > state.cameraX + SCREEN_WIDTH + 80) continue;
    drawEnemy(ctx, en, state.elapsedTime, env);
  }

  // 13a. Attract-mode guest heroes (TitleLevel 10-hero ensemble)
  const classicMode = (state.settingsSnapshot?.powerupMode ?? settings.powerupMode) === 'classic';
  if (state.attractHeroes && state.attractHeroes.length > 0) {
    for (const guest of state.attractHeroes) {
      if (guest.x < state.cameraX - 64 || guest.x > state.cameraX + SCREEN_WIDTH + 64) continue;
      const gEnv = buildHeroDrawEnv(guest, baseEnv, state.elapsedTime, settings.disableSkins);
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
      drawScorePopEffect(
        ctx,
        ef.text,
        Math.round(ef.x),
        Math.round(ef.y),
        env.interfaceSkin,
        settings.gameBoyFilter
      );
    } else if (ef.kind === 'brick') {
      const drewBrick = assets.drawClipFrame(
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
      if (!drewBrick) {
        ctx.fillStyle = ef.color || '#C84C0C';
        ctx.save();
        ctx.translate(ef.x, ef.y);
        ctx.rotate(ef.age * 12);
        ctx.fillRect(-6, -6, 12, 12);
        ctx.restore();
      }
    } else if (ef.kind === 'explosion') {
      const r = 10 + (ef.age / ef.maxAge) * 24;
      ctx.strokeStyle = ef.color || '#F97316';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (ef.kind === 'firework') {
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

  // 13b. Primary Player (Sophia recolors on damage instead of blinking)
  if (p.type !== 'sophia' || !p.dead) {
    if (p.type === 'sophia' || !(p.invulnTimer > 0 && Math.floor(p.invulnTimer * 18) % 2 === 0)) {
      drawPlayer(ctx, p, state.elapsedTime, env, classicMode);
    }
  }

  if (typeof window !== 'undefined' && window.location.hash.includes('debug-anchors')) {
    drawEntityAnchorDiagnostics(ctx, p, state.enemies);
  }

  drawSceneryGroup(sceneryTop);

  ctx.restore();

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
    const drew = assets.drawClipFrame(ctx, 'SceneryTheme', themeLabel, sc.x, sc.y, {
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
    wavesDay: 'wavesDayEven',
    wavesNight: 'wavesNight',
  };
  const label = clipLabelMap[t] || t;
  const drew = assets.drawClipFrame(ctx, 'Scenery', label, sc.x, sc.y, env);
  if (drew) return;

  if (t.includes('hill')) {
    ctx.fillStyle = '#15803D';
    ctx.beginPath();
    ctx.moveTo(sc.x - 36, sc.y);
    ctx.lineTo(sc.x, sc.y - 44);
    ctx.lineTo(sc.x + 36, sc.y);
    ctx.fill();
  } else if (t.includes('bush')) {
    const bushBob = getBushAnimIndex(state.elapsedTime) % 2;
    ctx.fillStyle = bushBob === 0 ? '#4ADE80' : '#22C55E';
    ctx.fillRect(sc.x - 16, sc.y - 20, 32, 20);
  } else if (t.includes('cloud')) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(sc.x - 24, sc.y - 24, 48, 22);
  } else if (t.includes('castle')) {
    ctx.fillStyle = '#B45309';
    ctx.fillRect(sc.x - 48, sc.y - 96, 96, 96);
    ctx.fillStyle = '#111827';
    ctx.fillRect(sc.x - 12, sc.y - 36, 24, 36);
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
    const drew = assets.drawClipFrame(ctx, 'Scenery', 'wavesLava', cx, botY, env);
    if (!drew) {
      const waveOffset = (getWaveAnimIndex(elapsed) % 2) * 2 - 1;
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(x, y + 6, TILE_SIZE, TILE_SIZE - 6);
      ctx.fillStyle = '#FDBA74';
      ctx.fillRect(x, y + 4 + waveOffset, TILE_SIZE, 4);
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
    const frame = getItemBlockAnimIndex(elapsed);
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

  if (tile.kind === 'ice_block') {
    ctx.fillStyle = '#BAE6FD';
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
    return;
  }

  if (tile.kind === 'bridge') {
    const drew = assets.drawClipFrame(ctx, 'BowserBridge', 'normal', x, y, env);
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
    const drewRush = assets.drawClipFrame(ctx, 'Rush', rushLabel, pk.x, pk.y, env);
    if (!drewRush) {
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(pk.x - 14, pk.y - 20, 28, 20);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(pk.x - 10, pk.y - 16, 20, 8);
    }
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

  // AS3 character Pickup clips render UPG_/REG_ identifiers using <CharClass>Pickup + label
  if (pk.kind.startsWith('UPG_') || pk.kind.startsWith('REG_')) {
    const rawLabel = pk.kind.slice(4);
    const clipMap: Record<string, string> = {
      link: 'LinkPickup',
      samus: 'SamusPickup',
      megaman: 'MegaManPickup',
      bass: 'MegaManPickup',
      simon: 'SimonPickup',
      bill: 'BillPickup',
      ryu: 'RyuPickup',
      sophia: 'SophiaPickup',
    };
    const pickupClip = clipMap[env.charId] ?? 'SophiaPickup';
    let label = rawLabel;
    if (pickupClip === 'BillPickup' && (rawLabel === 'rapid1' || rawLabel === 'rapid2')) {
      label = pk.emergeTimer > 0 ? 'rapidSmall' : 'rapid';
    } else if (pickupClip === 'BillPickup' && pk.emergeTimer > 0) {
      label = `${rawLabel}Small`;
    }
    const drew = assets.drawClipFrame(ctx, pickupClip, label, pk.x, drawY, {
      ...env,
      alpha: pk.fadeAt !== undefined && pk.age >= pk.fadeAt ? 0.65 : 1,
    });
    if (!drew) {
      ctx.fillStyle =
        pk.kind.includes('Missile') || pk.kind.includes('missile') || pk.kind.startsWith('REG_')
          ? '#38BDF8'
          : '#A855F7';
      ctx.fillRect(pk.x - 10, drawY - 10, 20, 20);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1;
      ctx.strokeRect(pk.x - 10, drawY - 10, 20, 20);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(rawLabel.slice(0, 3).toUpperCase(), pk.x, drawY);
    }
    return;
  }

  let clip = 'Mushroom';
  let label: string | number = 'redStart';
  if (pk.kind === 'coin') {
    clip = 'Coin';
    label = getCoinAnimIndex(elapsed);
  } else if (pk.kind === 'oneUp') {
    clip = 'Mushroom';
    label = 'greenStart';
  } else if (pk.kind === 'poisonMushroom') {
    clip = 'Mushroom';
    label = 'poisonStart';
  } else if (pk.kind === 'fireFlower') {
    clip = 'FireFlower';
    label = getFireFlowerAnimIndex(elapsed, env.themeNum);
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

  const drew = assets.drawClipFrame(ctx, clip, label, pk.x, drawY, env);
  if (!drew) {
    ctx.fillStyle =
      pk.kind === 'coin'
        ? '#FACC15'
        : pk.kind === 'oneUp'
          ? '#22C55E'
          : pk.kind === 'ammo'
            ? '#38BDF8'
            : '#EF4444';
    ctx.beginPath();
    ctx.arc(pk.x, drawY - 12, 10, 0, Math.PI * 2);
    ctx.fill();
  }
}

function getEnemyVisualSpec(
  kind: EnemyKind,
  en: EnemyEntity,
  elapsed: number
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
    return { clip: 'HammerBro', label: en.shootTimer < 0.28 ? (f2 === 0 ? 'throw-1' : 'throw-2') : f2 === 0 ? 'walk-1' : 'walk-2' };
  }
  if (kind === 'bullet_bill') {
    return { clip: 'BulletBill', label: ['flyStart', 'fly-2', 'fly-3', 'fly-4'][animFrameIndex(en.animTimer, ANIM_DEL_MIN_FAST_MS, 4)] };
  }
  if (kind === 'podoboo') return { clip: 'LavaFireBall', label: animFrameIndex(elapsed, ANIM_DEL_MIN_FAST_MS, 3) };
  if (kind === 'bowser') {
    return { clip: 'Bowser', label: en.shootTimer < 0.25 ? 'breatheFire' : en.vy !== 0 ? 'jump' : f2 === 0 ? 'walkStart' : 'walkEnd' };
  }
  if (kind === 'bowser_fake') {
    return { clip: 'BowserFake', label: en.shootTimer < 0.25 ? 'breatheFire' : f2 === 0 ? 'walkStart' : 'walkEnd' };
  }
  if (kind === 'crab') {
    const angry = en.hp <= 400;
    return {
      clip: 'Crab',
      label: angry ? (f2 === 0 ? 'walkStartAngry' : 'walkEndAngry') : f2 === 0 ? 'walkStart' : 'walkEnd',
    };
  }
  if (kind === 'fly') return { clip: 'Fly', label: f2 === 0 ? 'flyStart' : 'flyEnd' };
  if (kind === 'fire_enemy') return { clip: 'FireEnemy', label: animFrameIndex(en.animTimer, ANIM_DEL_MIN_FAST_MS, 4) };
  if (kind === 'barrel') return { clip: 'Barrel', label: animFrameIndex(en.animTimer, ANIM_DEL_SLOW_MS, 4) };
  if (kind === 'icicle') return { clip: 'Icicle', label: animFrameIndex(en.animTimer, ANIM_DEL_SLOW_MS, 4) };
  return { clip: 'Goomba', label: f2 === 0 ? 'walkStart' : 'walkEnd' };
}

function drawEnemy(ctx: CanvasRenderingContext2D, en: EnemyEntity, elapsed: number, env: DrawEnv): void {
  const flash = en.hitFlashTimer > 0 && Math.floor(en.hitFlashTimer * 30) % 2 === 0;
  if (flash) return;

  const displayKind =
    en.kind === 'bowser_fake' && en.fakeDisguiseKind && en.state !== 'dead'
      ? en.fakeDisguiseKind
      : en.kind;
  const { clip, label } = getEnemyVisualSpec(displayKind, en, elapsed);

  const flippedY = Boolean(en.upsideDown || en.state === 'dead');
  const scaleY = flippedY ? -1 : 1;
  const drawY = flippedY ? en.y - en.height : en.y;

  let drew = false;
  if (en.kind === 'spiketop' && en.crawlDir && en.crawlDir !== 0 && !flippedY) {
    const rotDeg = en.crawlDir === 1 ? -90 : en.crawlDir === 2 ? 180 : 90;
    ctx.save();
    ctx.translate(Math.round(en.x), Math.round(en.y - en.height / 2));
    ctx.rotate((rotDeg * Math.PI) / 180);
    drew = assets.drawClipFrame(ctx, clip, label, 0, en.height / 2, {
      ...env,
      facing: en.facing,
    });
    ctx.restore();
  } else {
    drew = assets.drawClipFrame(ctx, clip, label, en.x, drawY, {
      ...env,
      facing: en.facing,
      scaleY,
    });
  }

  if (!drew) {
    ctx.fillStyle = en.kind === 'bowser' || en.kind === 'bowser_fake' ? '#16A34A' : en.kind === 'icicle' ? '#7DD3FC' : '#B91C1C';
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

function drawFrozenOverlay(ctx: CanvasRenderingContext2D, en: EnemyEntity): void {
  if (en.state !== 'frozen') return;
  ctx.fillStyle = 'rgba(125, 211, 252, 0.55)';
  ctx.fillRect(en.x - en.width / 2 - 2, en.y - en.height - 2, en.width + 4, en.height + 4);
  ctx.strokeStyle = '#E0F2FE';
  ctx.strokeRect(en.x - en.width / 2 - 2, en.y - en.height - 2, en.width + 4, en.height + 4);
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  p: HeroEntity,
  elapsed: number,
  env: DrawEnv,
  classicMode: boolean
): void {
  if (p.vineHidden) return;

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
    if (!drew && label === `fallStart_${tier}`) {
      drew = assets.drawClipFrame(ctx, 'Mario', `jumpStart_${tier}`, p.x, p.y, {
        ...env,
        facing: p.facing,
        hasFeather: p.upgrades.includes('capeFeather'),
      });
    }
  } else if (p.type === 'megaman' || p.type === 'bass') {
    let label = 'stand';
    if (p.slideTimer > 0) label = 'slide';
    else if (p.climbingVine) label = 'climbStart';
    else if (!p.onGround) label = shooting ? 'jumpShoot' : 'jump';
    else if (walking) {
      const wf = (p.walkFrame % 4) + 1;
      label = shooting ? `walkShoot-${wf}` : `walk-${wf}`;
    } else if (shooting) {
      label = 'shoot';
    }
    const armLabel = shooting ? 'shoot' : walking ? `walk-${(p.walkFrame % 3) + 1}` : 'normal';
    drew = assets.drawClipFrame(ctx, 'MegaMan', label, p.x, p.y, {
      ...env,
      facing: p.facing,
      hiddenSubClips: p.type === 'bass' ? ['MegaManHead', 'head'] : undefined,
      overrideSubClipFrames: {
        MegaManArm: armLabel,
        MegaManHead: 'openClosed_1',
      },
    });
    if (p.pharaohCharging) {
      const r = 10 + Math.min(10, p.chargeTimer * 10);
      ctx.fillStyle = p.chargeTimer >= 0.85 ? '#FACC15' : '#FB923C';
      ctx.beginPath();
      ctx.arc(p.x, p.y - p.height - 14, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.chargeTimer > 0.35 && Math.floor(elapsed * 20) % 2 === 0) {
      ctx.strokeStyle = p.chargeTimer >= 0.9 ? '#FACC15' : '#38BDF8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y - p.height / 2, 22, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (p.type === 'samus') {
    let label = 'stand';
    const upAim = p.aimY < 0;
    if (p.morphBall) {
      label = ['ballStart', 'ball-2', 'ball-3', 'ballEnd'][Math.floor(elapsed * 12) % 4];
    } else if (p.jumpSpinTimer > 0 && !p.onGround) {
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
        const prefix = p.crouching ? 'crouchAttack' : 'attack';
        label = p.attackTimer > 0.16 ? `${prefix}Start` : p.attackTimer > 0.08 ? `${prefix}-2` : `${prefix}End`;
        whipLabel =
          p.attackTimer > 0.18
            ? `hang_${whipTier}`
            : p.attackTimer > 0.11
              ? `wave_${whipTier}`
              : `straight_${whipTier}`;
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
      drew = assets.drawClipFrame(ctx, 'Bill', `jump-${animFrameIndex(elapsed, ANIM_DEL_MODERATE_MS, 2) + 2}`, p.x, p.y, {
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
    let label = 'standStart';
    const hasSwordExt = p.upgrades.includes('swordExtension') || p.upgrades.includes('UPG_swordExtension');
    if (p.wallClinging) label = 'climbStop';
    else if (p.attackTimer > 0) {
      const step = getRyuAttackStepSuffix(p.attackTimer, hasSwordExt);
      if (!p.onGround) {
        label = `fallAttack${step}`;
      } else if (p.crouching) {
        label = `crouchAttack${step}`;
      } else {
        label = `attack${step}`;
      }
    } else if (p.crouching) label = 'crouch';
    else if (!p.onGround) label = `flip-${animFrameIndex(elapsed, ANIM_DEL_FAST_MS, 3) + 2}`;
    else if (walking) label = ['walkStart', 'walk-2', 'walk-3', 'walkEnd'][p.walkFrame % 4];
    drew = assets.drawClipFrame(ctx, 'Ryu', label, p.x, p.y, {
      ...env,
      facing: p.facing,
      swordExtension: hasSwordExt,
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
    });
  }

  if (!drew) {
    ctx.fillStyle = CHAR_META[p.type].accentColor;
    ctx.fillRect(p.x - p.width / 2, p.y - p.height, p.width, p.height);
  }

  // Wing air-swim visual aura
  if (p.wingTimer > 0 && (p.wingTimer > 2 || Math.floor(elapsed * 14) % 2 === 0)) {
    assets.drawClipFrame(
      ctx,
      'Wing',
      Math.floor(elapsed * 10) % 4,
      p.x - p.facing * 14,
      p.y - p.height * 0.45,
      { ...env, scaleX: 0.7, scaleY: 0.7 }
    );
  }

  // Active HammerWeapon swing overlay
  const hammerActive = (p.hammerWeaponTimer ?? p.hammerTimer) > 0;
  if (hammerActive && !p.dead) {
    const pose = p.hammerWeaponPose ?? (p.hammerFrame !== 'side' ? 'above' : 'side');
    const hx = pose === 'above' ? p.x : p.x + p.facing * (p.width / 2);
    const hy = pose === 'above' ? p.y - p.height : p.y - 16;
    const drewH = assets.drawClipFrame(ctx, 'HammerWeapon', pose, hx, hy, {
      ...env,
      facing: p.facing,
    });
    if (!drewH) {
      ctx.fillStyle = '#B45309';
      ctx.fillRect(hx - 10, hy - 14, 20, 14);
    }
  }
}

function drawProjectile(ctx: CanvasRenderingContext2D, pr: ProjectileEntity, elapsed: number, env: DrawEnv): void {
  let clip = '';
  let label: string | number = 0;

  if (pr.kind === 'mario_fireball') {
    clip = 'MarioFireBall';
    label = Math.floor(elapsed * 16) % 4;
  } else if (pr.kind === 'mega_buster') {
    clip = 'MegaManProjectile';
    label = 'megaBusterStart';
  } else if (pr.kind === 'bass_buster') {
    clip = 'MegaManProjectile';
    label = 'bassBuster';
  } else if (pr.kind === 'mega_charge') {
    clip = 'MegaManProjectile';
    label = 'strongChargeStart';
  } else if (pr.kind === 'mega_charge_weak') {
    clip = 'MegaManProjectile';
    label = 'weakChargeStart';
  } else if (pr.kind === 'metal_blade') {
    clip = 'MegaManProjectile';
    label = 'metalBladeStart';
  } else if (pr.kind === 'water_shield_orb') {
    clip = 'MegaManProjectile';
    label = 'waterShield';
  } else if (pr.kind === 'pharaoh_shot') {
    clip = 'MegaManProjectile';
    label = 'strongChargeStart';
  } else if (pr.kind === 'flame_blast') {
    clip = 'MarioFireBall';
    label = Math.floor(elapsed * 16) % 4;
  } else if (pr.kind === 'hard_knuckle') {
    clip = 'MegaManProjectile';
    label = 'strongChargeStart';
  } else if (pr.kind === 'screw_crusher') {
    clip = 'MegaManProjectile';
    label = 'metalBladeStart';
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
    label = pr.kind === 'windmill_shuriken' ? 'windmillShurikenStart' : 'shurikenStart';
  } else if (pr.kind === 'fire_wheel') {
    clip = 'RyuProjectile';
    label = 'fireWheelStart';
  } else if (pr.kind === 'sophia_bullet' || pr.kind === 'sophia_hyper' || pr.kind === 'sophia_crusher') {
    clip = 'SophiaBullet';
    label =
      pr.kind === 'sophia_crusher'
        ? 'crusherStart'
        : pr.kind === 'sophia_hyper'
          ? 'hyperStart'
          : 'normalStart';
  } else if (pr.kind === 'sophia_missile' || pr.kind === 'homing_missile') {
    clip = 'SophiaBullet';
    const inactiveHoming = pr.kind === 'homing_missile' && pr.targetEnemyId === undefined;
    label = inactiveHoming || Math.floor(pr.age * 30) % 2 === 1 ? 'missile' : 'missileFlameStart';
  } else if (pr.kind === 'bowser_fire') {
    clip = 'BowserFireBall';
    label = 'start';
  } else if (pr.kind === 'enemy_hammer' || pr.kind === 'player_hammer') {
    clip = 'Hammer';
    label = 'normalStart';
  }

  let drew = false;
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
          charVariantCol: pr.age < 0.4 ? 2 + (Math.floor(pr.age * 30) % 3) : 0,
        }
      : env;
    drew = assets.drawClipFrame(ctx, clip, label, pr.x, renderY, {
      ...projectileEnv,
      facing: pr.kind === 'homing_missile' ? 1 : pr.facing,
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

  const boss = state.enemies.find(
    (e) =>
      (e.kind === 'bowser' || e.kind === 'bowser_fake') &&
      e.state !== 'dead' &&
      Math.abs(e.x - state.cameraX - SCREEN_WIDTH / 2) < SCREEN_WIDTH
  );

  const route = renderOpts?.route;
  const isCharSelRoom =
    route === 'char_select' ||
    route === 'disable_chars' ||
    route === 'disable_chars_for_skins' ||
    (state.mode === 'title' && route === 'options_char_skin');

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
    bowserHp: boss ? boss.hp : undefined,
    bowserMaxHp: boss ? boss.maxHp : undefined,
    showTime: !isCharSelRoom && (state.mode === 'playing' || state.mode === 'paused'),
    settings,
    mapSkin: effectiveMapSkin,
    interfaceSkin: effectiveInterfaceSkin,
    nowMs: renderOpts?.nowMs ?? (typeof performance !== 'undefined' ? performance.now() : 0),
  });
}
