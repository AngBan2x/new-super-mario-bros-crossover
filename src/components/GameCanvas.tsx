/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef } from 'react';
import { CHAR_META, SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE } from '../data/catalog';
import { assets } from '../engine/assets';
import { applyPickupToHero } from '../engine/combat';
import { updateEffects } from '../engine/effects';
import { updateEnemiesAndHazards } from '../engine/enemies';
import { captureInput, EMPTY_INPUT, InputSnapshot, isJustPressed } from '../engine/input';
import { buildGameStateFromParsedLevel, getHeroDeathCarry, getHeroReconstructionCarry } from '../engine/levels';
import { advanceSceneryAnimationState } from '../engine/sceneryAnimation';
import { captureAreaRuntime, restoreAreaRuntime, CachedAreaRuntime } from '../engine/areaRuntimeCache';
import { advanceTitleCamera, resolveEffectiveAudioVolumes } from '../engine/menuState';
import { spawnDebugPickup, updatePlayerPhysics } from '../engine/physics';
import { renderGame } from '../engine/renderer';
import { getSophiaSelectedAmmo } from '../engine/sophia';
import { resolveDebugSophiaPickupKind } from '../utils/debugPickups';
import { updateGameState, updateLevelClearPresentation } from '../engine/state';
import {
  ActionMappings,
  CampaignId,
  CharacterId,
  GamepadMappings,
  GameSettingsState,
  GameState,
  HeroEntity,
  ParsedLevel,
} from '../types';
import { resolveGameplayBgmTrack, soundManager } from '../utils/audio';

// Level.as DT_MAX = 0.045s; keep the simulation's stall cap source-aligned.
const MAX_FRAME_DT = 0.045;

export interface LiveRunHud {
  score: number;
  coins: number;
  lives: number;
  timeLeft: number;
  levelId: string;
  areaId: string;
  subWeapon: string;
  hp: number;
  ammo: number;
  checkpointReached: boolean;
  bowserHp: number | null;
  bowserMaxHp: number | null;
}

interface GameCanvasProps {
  campaignId: CampaignId;
  level: ParsedLevel | null;
  character: CharacterId;
  settings: GameSettingsState;
  mode: GameState['mode'];
  keyMappings: ActionMappings;
  gamepadMappings: GamepadMappings;
  selectedGamepadIndex: number;
  resetToken: number;
  initialCarry?: { score: number; coins: number; lives: number } | null;
  initialPlayerCarry?: Partial<HeroEntity>;
  initialSurvivalUpgradePickups?: readonly string[];
  isPlaytestingEditor?: boolean;
  suspendKeyboardCapture?: boolean;
  onModeChange: (next: GameState['mode']) => void;
  onHudSync: (hud: LiveRunHud) => void;
  onStageClear: (score: number, coins: number, lives: number, timeLeft: number, playerCarry: Partial<HeroEntity>) => void;
  onGameOver: (score: number) => void;
  onRandomCharacterDeath?: (deadCharacter: CharacterId, playerCarry: Partial<HeroEntity>, runStats: { score: number; coins: number; lives: number }) => { character: CharacterId; playerCarry?: Partial<HeroEntity> };
  onSurvivalCharacterDeath?: (deadCharacter: CharacterId, playerCarry: Partial<HeroEntity>, runStats: { score: number; coins: number; lives: number }) => void;
  onWarpLevel?: (destLevelId: string, playerCarry?: Partial<HeroEntity>, runStats?: { score: number; coins: number; lives: number }) => void;
}

function drawDebugOverlay(ctx: CanvasRenderingContext2D, state: GameState, frozen: boolean): void {
  const p = state.player;
  const meta = CHAR_META[p.type];
  const nearestSpring = [...state.springs].sort(
    (a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)
  )[0];
  const springDistance = nearestSpring ? Math.hypot(nearestSpring.x - p.x, nearestSpring.y - p.y) : null;
  const effectiveGravity = p.climbingVine || (p.type === 'sophia' && (p.sophiaSupport ?? 'none') !== 'none') || (p.type === 'sophia' && p.inWater)
    ? 0
    : p.inWater ? meta.gravity * (p.type === 'simon' ? 0.5 : 0.34) : p.wallClinging ? 140 : meta.gravity;
  const fallSpeedCap = p.inWater ? (p.type === 'sophia' || p.type === 'simon' ? 250 : 260) : (meta.maxFallSpeed ?? 720);
  const springText = nearestSpring && springDistance !== null && springDistance < 240
    ? `${nearestSpring.kind} d=${springDistance.toFixed(1)} xy=${nearestSpring.x.toFixed(1)},${nearestSpring.y.toFixed(1)} t=${nearestSpring.compressTimer.toFixed(3)} pendingVx=${(nearestSpring.pendingPlayerVx ?? 0).toFixed(1)}`
    : 'none nearby';
  const lines = [
    `DEBUG ${frozen ? 'PAUSED' : 'LIVE'} | F3 panel F4 freeze . step`,
    `${state.campaignId} ${state.levelId}/${state.areaId} ${state.areaType} mode=${state.mode} pipe=${p.pipeState?.phase ?? '-'}:${(p.pipeState?.timer ?? 0).toFixed(3)} | ${p.type} skin=${p.skinNum}`,
    `POS x=${p.x.toFixed(2)} y=${p.y.toFixed(2)} screenX=${(p.x - state.cameraX).toFixed(2)}`,
    `VEL vx=${p.vx.toFixed(2)} vy=${p.vy.toFixed(2)} facing=${p.facing}`,
    `PHYS gBase=${meta.gravity} gNow=${effectiveGravity.toFixed(1)} jump=${meta.jumpPower} fallCap=${fallSpeedCap}`,
    `GROUND=${p.onGround} platform=${p.onPlatform} support=${p.standingPlatformId ?? '-'}`,
    `WATER=${p.inWater} crouch=${p.crouching} wall=${p.wallClinging}:${p.wallSide}`,
    `SPRING boostQueued=${Boolean(p.springBoost)} greenLaunch=${Boolean(p.launchedFromGreenSpring)}`,
    `SPRING NEAR ${springText}`,
    `RYU flip=${Boolean(p.ryuSpringFlipActive)} flipT=${(p.ryuSpringFlipTimer ?? 0).toFixed(3)}`,
    `CAMERA x=${state.cameraX.toFixed(2)} y=${state.cameraY.toFixed(2)} world=${state.worldWidth}x${state.worldHeight}`,
    `TIMERS elapsed=${state.elapsedTime.toFixed(3)} hitFreeze=${state.hitFreezeTimer.toFixed(3)} timeLeft=${state.timeLeft.toFixed(2)}`,
    `PLAYER dead=${p.dead} hp=${p.hp}/${p.maxHp} power=${p.powerTier} invuln=${p.invulnTimer.toFixed(3)}`,
  ];
  const lineHeight = 12;
  const panelHeight = lines.length * lineHeight + 10;
  ctx.save();
  ctx.fillStyle = 'rgba(5, 10, 18, 0.88)';
  ctx.fillRect(5, 5, 390, panelHeight);
  ctx.strokeStyle = '#70e1ff';
  ctx.lineWidth = 1;
  ctx.strokeRect(5.5, 5.5, 389, panelHeight - 1);
  ctx.font = '10px monospace';
  ctx.textBaseline = 'top';
  lines.forEach((line, index) => {
    ctx.fillStyle = index === 0 ? (frozen ? '#ffcf66' : '#8cff9a') : '#f1f5f9';
    ctx.fillText(line, 11, 10 + index * lineHeight);
  });
  ctx.restore();
}

function stepTitleDemo(state: GameState, dt: number): void {
  const stepDt = Math.min(dt, 0.04);
  state.elapsedTime += stepDt;
  advanceSceneryAnimationState(state, stepDt);

  const p = state.player;
  p.invulnTimer = 1;
  p.dead = false;

  // AS3 TitleLevel-style lookahead jump over obstacles & gaps
  const colAhead1 = Math.floor((p.x + 26) / TILE_SIZE);
  const colAhead2 = Math.floor((p.x + 48) / TILE_SIZE);
  const feetRow = Math.floor((p.y - 4) / TILE_SIZE);
  const groundRow = Math.floor((p.y + 8) / TILE_SIZE);
  const blockedAhead =
    Boolean(state.tiles[feetRow]?.[colAhead1] && state.tiles[feetRow][colAhead1].kind !== 'empty') ||
    Boolean(state.tiles[feetRow - 1]?.[colAhead1] && state.tiles[feetRow - 1][colAhead1].kind !== 'empty');
  const pitAhead =
    p.onGround &&
    (!state.tiles[groundRow]?.[colAhead1] || state.tiles[groundRow][colAhead1].kind === 'empty') &&
    (!state.tiles[groundRow]?.[colAhead2] || state.tiles[groundRow][colAhead2].kind === 'empty');

  const demoInput: InputSnapshot = {
    ...EMPTY_INPUT,
    right: true,
    jump: p.onGround && (blockedAhead || pitAhead),
  };

  updatePlayerPhysics(state, demoInput, EMPTY_INPUT, stepDt, {
    onChangeArea: () => {},
    onLevelClear: () => {},
    onPlayerDeath: () => {},
  });
  // Keep capped gentle TitleLevel walk speed (~110-140px/s) & keep runner inside camera viewport
  p.vx = Math.min(p.vx, 135);
  updateEnemiesAndHazards(state, stepDt);
  updateEffects(state, stepDt);

  const prevCam = state.cameraX;
  const nextCam = advanceTitleCamera(prevCam, state.worldWidth, stepDt, 56);
  state.cameraX = nextCam;

  // If runner fell behind screen, fell in pit, or camera looped, reposition cleanly on ground ahead
  if (nextCam < prevCam || p.y > state.worldHeight - 16 || p.x < nextCam + 24 || p.x > nextCam + SCREEN_WIDTH - 48) {
    const safeX = nextCam + 120;
    const col = Math.max(1, Math.min(state.cols - 2, Math.floor(safeX / TILE_SIZE)));
    let landY = state.worldHeight - TILE_SIZE * 2;
    for (let r = 2; r < state.rows; r++) {
      const t = state.tiles[r]?.[col];
      if (t && t.kind !== 'empty') {
        landY = r * TILE_SIZE;
        break;
      }
    }
    p.x = col * TILE_SIZE + TILE_SIZE / 2;
    p.y = landY;
    p.vx = 0;
    p.vy = 0;
    p.dead = false;
  }
}

export default function GameCanvas({
  campaignId,
  level,
  character,
  settings,
  mode,
  keyMappings,
  gamepadMappings,
  selectedGamepadIndex,
  resetToken,
  initialCarry = null,
  initialPlayerCarry,
  initialSurvivalUpgradePickups = [],
  isPlaytestingEditor = false,
  suspendKeyboardCapture = false,
  onModeChange,
  onHudSync,
  onStageClear,
  onGameOver,
  onRandomCharacterDeath,
  onSurvivalCharacterDeath,
  onWarpLevel,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<GameState | null>(null);
  const appliedSurvivalUpgradeKeyRef = useRef<string | null>(null);
  const sceneryAreaCacheRef = useRef(new Map<string, CachedAreaRuntime>());
  const areaVisualCacheKey = (state: Pick<GameState, 'campaignId' | 'levelId' | 'areaId'>) =>
    String(state.campaignId) + ':' + state.levelId + ':' + state.areaId;
  const keysPressedRef = useRef<Record<string, boolean>>({});
  const prevInputRef = useRef<InputSnapshot>(EMPTY_INPUT);
  const debugEnabledRef = useRef(new URLSearchParams(window.location.search).has('debug'));
  const debugPanelVisibleRef = useRef(debugEnabledRef.current);
  const debugPausedRef = useRef(false);
  const debugStepRequestedRef = useRef(false);

  const callbacksRef = useRef({ onModeChange, onHudSync, onStageClear, onGameOver, onRandomCharacterDeath, onSurvivalCharacterDeath, onWarpLevel });
  callbacksRef.current = { onModeChange, onHudSync, onStageClear, onGameOver, onRandomCharacterDeath, onSurvivalCharacterDeath, onWarpLevel };

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const modeRef = useRef(mode);
  modeRef.current = mode;

  const suspendRef = useRef(suspendKeyboardCapture);
  suspendRef.current = suspendKeyboardCapture;

  // Global keyboard state capture for gameplay
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (debugEnabledRef.current && !e.repeat && e.code === 'F3') {
        debugPanelVisibleRef.current = !debugPanelVisibleRef.current;
        e.preventDefault();
        return;
      }
      if (debugEnabledRef.current && !e.repeat && e.code === 'F4') {
        debugPausedRef.current = !debugPausedRef.current;
        debugStepRequestedRef.current = false;
        const currentState = stateRef.current;
        if (debugPausedRef.current) {
          soundManager.pauseBgm();
          soundManager.stopAllLoops();
        } else if (currentState?.mode === 'playing') {
          soundManager.resumeBgm();
        }
        e.preventDefault();
        return;
      }
      if (debugEnabledRef.current && debugPausedRef.current && !e.repeat && (e.code === 'Period' || e.code === 'NumpadDecimal')) {
        debugStepRequestedRef.current = true;
        e.preventDefault();
        return;
      }
      if (suspendRef.current) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) {
        e.preventDefault();
      }
      const debugPickupKind = resolveDebugSophiaPickupKind(e.code, e.key);
      const currentState = stateRef.current;
      if (
        window.location.hash.includes('debug-pickups') &&
        !keysPressedRef.current[e.code] &&
        debugPickupKind &&
        currentState?.player.type === 'sophia'
      ) {
        spawnDebugPickup(currentState, debugPickupKind);
        e.preventDefault();
      }
      keysPressedRef.current[e.code] = true;
    };
    const up = (e: KeyboardEvent) => {
      keysPressedRef.current[e.code] = false;
    };
    const clearPressedKeys = () => {
      keysPressedRef.current = {};
      // A blur can happen without a matching keyup. Reset edge detection too,
      // otherwise the next physical press may look continuously held.
      prevInputRef.current = EMPTY_INPUT;
    };
    const visibilityChange = () => {
      if (document.hidden) clearPressedKeys();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clearPressedKeys);
    window.addEventListener('pagehide', clearPressedKeys);
    document.addEventListener('visibilitychange', visibilityChange);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clearPressedKeys);
      window.removeEventListener('pagehide', clearPressedKeys);
      document.removeEventListener('visibilitychange', visibilityChange);
    };
  }, []);

  // Build / rebuild level when level, character, or resetToken changes
  useEffect(() => {
    void assets.ensureLoaded();
    if (!level) return;

    const prevState = stateRef.current;
    const isSameCampaignContinue = prevState && resetToken === 0 && prevState.campaignId === campaignId;
    if (!isSameCampaignContinue || (prevState && prevState.levelId !== level.id)) {
      sceneryAreaCacheRef.current.clear();
    }

    const carryScore = isSameCampaignContinue ? prevState.score : (initialCarry?.score ?? 0);
    const carryCoins = isSameCampaignContinue ? prevState.coins : (initialCarry?.coins ?? 0);
    const carryLives = isSameCampaignContinue ? prevState.lives : (initialCarry?.lives ?? 5);

    const built = buildGameStateFromParsedLevel({
      campaignId,
      level,
      areaId: level.mainArea || 'a',
      charId: character,
      settings: settingsRef.current,
      carryScore,
      carryCoins,
      carryLives,
      carryPlayer:
        isSameCampaignContinue && prevState.player.type === character
          ? getHeroReconstructionCarry(prevState.player)
          : initialPlayerCarry,
      isPlaytestingEditor,
      sceneryWaveVariantCursor: isSameCampaignContinue ? prevState.nextSceneryWaveVariant : 'even',
    });

    const cachedAreaVisuals = isSameCampaignContinue
      ? sceneryAreaCacheRef.current.get(areaVisualCacheKey(built))
      : undefined;
    if (cachedAreaVisuals) {
      restoreAreaRuntime(built, cachedAreaVisuals);
    }
    built.mode = modeRef.current;
    stateRef.current = built;

    if (modeRef.current === 'playing') {
      const vols = resolveEffectiveAudioVolumes(settingsRef.current);
      soundManager.setVolumes(vols.sfx, vols.bgm);
      soundManager.setBgm(built.areaType, false, built);
    }
  }, [campaignId, level, character, resetToken, isPlaytestingEditor, initialCarry, initialPlayerCarry]);

  // Survival strengthening is applied once after the new hero state is built.
  useEffect(() => {
    if (initialSurvivalUpgradePickups.length === 0) {
      appliedSurvivalUpgradeKeyRef.current = null;
      return;
    }
    if (!level) return;
    const key = `${resetToken}:${character}:${initialSurvivalUpgradePickups.join('|')}`;
    if (appliedSurvivalUpgradeKeyRef.current === key) return;
    const currentState = stateRef.current;
    if (!currentState || currentState.levelId !== level.id || currentState.player.type !== character) return;
    for (const pickup of initialSurvivalUpgradePickups) {
      applyPickupToHero(currentState, pickup, false);
    }
    appliedSurvivalUpgradeKeyRef.current = key;
  }, [initialSurvivalUpgradePickups, level, character, resetToken]);

  // Sync skin / mode / cheat / audio setting changes into running GameState without resetting level progress
  useEffect(() => {
    const st = stateRef.current;
    if (!st) return;
    st.mode = mode;
    st.player.skinNum = settings.perCharSkin[character] ?? 0;
    st.settingsSnapshot = settings;
    st.activeCheats = settings.cheats;

    const vols = resolveEffectiveAudioVolumes(settings);
    soundManager.setVolumes(vols.sfx, vols.bgm);

    if (mode === 'playing') {
      soundManager.setBgm(resolveGameplayBgmTrack(st.areaType, st.player.starTimer, st.player.goalState), st.hurryUp, st);
    } else {
      soundManager.stopAllLoops();
      if (mode === 'paused') soundManager.pauseBgm();
      else soundManager.stopBgm();
    }
  }, [mode, settings, character]);

  // Main 60Hz Simulation & Render Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;

    const frame = (now: number) => {
      const dt = Math.min(MAX_FRAME_DT, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const st = stateRef.current;
      const canvas = canvasRef.current;

      if (st && canvas) {
        if (st.mode === 'title') {
          stepTitleDemo(st, dt);
        } else {
          const currInput = suspendRef.current
            ? EMPTY_INPUT
            : captureInput(
                keysPressedRef.current,
                keyMappings,
                selectedGamepadIndex,
                gamepadMappings
              );
          const prevInput = prevInputRef.current;

          const shouldAdvanceSimulation = !debugPausedRef.current || debugStepRequestedRef.current;
          if (st.mode === 'playing') {
            if (isJustPressed(currInput, prevInput, 'start')) {
              soundManager.playSound('pause');
              st.mode = 'paused';
              callbacksRef.current.onModeChange('paused');
            } else if (shouldAdvanceSimulation) {
              const simulationDt = debugPausedRef.current ? 1 / 60 : dt;
              debugStepRequestedRef.current = false;
              updateGameState(st, currInput, prevInput, simulationDt, {
                onChangeArea: (destAreaId, pipeNum) => {
                  if (!level) return;
                  if (destAreaId.includes('-') && callbacksRef.current.onWarpLevel) {
                    callbacksRef.current.onWarpLevel(destAreaId, getHeroReconstructionCarry(st.player), {
                      score: st.score,
                      coins: st.coins,
                      lives: st.lives,
                    });
                    return;
                  }
                  if (!isPlaytestingEditor) {
                    sceneryAreaCacheRef.current.set(areaVisualCacheKey(st), captureAreaRuntime(st));
                  }
                  const nextState = buildGameStateFromParsedLevel({
                    campaignId,
                    level,
                    areaId: destAreaId,
                    charId: st.player.type,
                    settings: settingsRef.current,
                    carryScore: st.score,
                    carryCoins: st.coins,
                    carryLives: st.lives,
                    carryPlayer: getHeroReconstructionCarry(st.player),
                    spawnAtPipeNumber: pipeNum,
                    isPlaytestingEditor,
                    sceneryWaveVariantCursor: st.nextSceneryWaveVariant,
                  });
                  const cachedAreaVisuals = !isPlaytestingEditor
                    ? sceneryAreaCacheRef.current.get(areaVisualCacheKey(nextState))
                    : undefined;
                  if (cachedAreaVisuals) {
                    restoreAreaRuntime(nextState, cachedAreaVisuals);
                    // Original rebuildLevel() reuses areaStatsArr object instances,
                    // then rearms AnimatedObjects, Ground and EnemySpawners.
                    // Restore area-owned runtime collections, but keep the new hero
                    // and level-scoped timers created for this Level reconstruction.
                  }
                  nextState.checkpoint = st.checkpoint;
                  nextState.hurryUp = st.hurryUp;
                  nextState.timeWarningIntro = st.timeWarningIntro;
                  nextState.mode = 'playing';
                  stateRef.current = nextState;
                  // AS3 loadNewArea sets newLev=false, so startLevel() resumes an unchanged main slot at its loop point.
                  soundManager.setBgm(nextState.areaType, nextState.hurryUp, nextState, true);
                },
                onLevelClear: () => {
                  st.mode = 'level_clear';
                  callbacksRef.current.onStageClear(
                    st.score,
                    st.coins,
                    st.lives,
                    Math.ceil(st.timeLeft),
                    getHeroReconstructionCarry(st.player)
                  );
                },
                onPlayerDeath: () => {
                  if (!level) return;
                  const infiniteLives = Boolean(settingsRef.current.cheats.infiniteLives);
                  if (settingsRef.current.gameMode === 'survival' && !infiniteLives) {
                    callbacksRef.current.onSurvivalCharacterDeath?.(st.player.type, getHeroDeathCarry(st.player), {
                      score: st.score,
                      coins: st.coins,
                      lives: st.lives,
                    });
                    st.mode = 'paused';
                    return;
                  }
                  const remLives = infiniteLives ? Math.max(1, st.lives) : st.lives - 1;
                  if (remLives <= 0) {
                    st.lives = 0;
                    st.mode = 'game_over';
                    soundManager.playSound('gameOver');
                    callbacksRef.current.onGameOver(st.score);
                    return;
                  }
                  const randomCharacterResult = settingsRef.current.gameMode === 'random_char'
                    ? callbacksRef.current.onRandomCharacterDeath?.(st.player.type, getHeroDeathCarry(st.player), { score: st.score, coins: st.coins, lives: remLives })
                    : undefined;
                  const respawnCharacter = randomCharacterResult?.character ?? st.player.type;
                  const respawnPlayerCarry = randomCharacterResult ? randomCharacterResult.playerCarry : getHeroDeathCarry(st.player);
                  const useCp = Boolean(st.checkpoint?.reached);
                  const respawnArea =
                    useCp && level.hwArea ? level.hwArea : level.mainArea || 'a';
                  const respawnState = buildGameStateFromParsedLevel({
                    campaignId,
                    level,
                    areaId: respawnArea,
                    charId: respawnCharacter,
                    settings: settingsRef.current,
                    carryScore: st.score,
                    carryCoins: st.coins,
                    carryLives: remLives,
                    carryPlayer: respawnPlayerCarry,
                    spawnAtCheckpoint: useCp,
                    isPlaytestingEditor,
                    sceneryWaveVariantCursor: st.nextSceneryWaveVariant,
                  });
                  respawnState.mode = 'playing';
                  stateRef.current = respawnState;
                  soundManager.setBgm(respawnState.areaType, false, respawnState);
                },
              });
            }
          } else if (st.mode === 'paused') {
            if (isJustPressed(currInput, prevInput, 'start')) {
              soundManager.playSound('pause');
              st.mode = 'playing';
              callbacksRef.current.onModeChange('playing');
            }
          }

          const activeState = stateRef.current;
          if (activeState?.mode === 'level_clear' && shouldAdvanceSimulation) {
            updateLevelClearPresentation(activeState, debugPausedRef.current ? 1 / 60 : dt);
          }
          if (shouldAdvanceSimulation) prevInputRef.current = currInput;
        }

        // Render frame
        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderGame(ctx, st, settingsRef.current);
          if (debugEnabledRef.current && debugPanelVisibleRef.current) {
            drawDebugOverlay(ctx, stateRef.current ?? st, debugPausedRef.current);
          }
        }

        // Throttle React HUD state updates cleanly to ~10Hz
        hudTimer += dt;
        if (hudTimer >= 0.1) {
          hudTimer = 0;
          const bowser = st.enemies.find(
            (e) => (e.kind === 'bowser' || e.kind === 'bowser_fake') && e.state !== 'dead'
          );
          callbacksRef.current.onHudSync({
            score: st.score,
            coins: st.coins,
            lives: st.lives,
            timeLeft: Math.ceil(st.timeLeft),
            levelId: st.levelId,
            areaId: st.areaId,
            subWeapon: st.player.subWeapon,
            hp: st.player.hp,
            ammo: getSophiaSelectedAmmo(st.player) ?? st.player.ammo,
            checkpointReached: Boolean(st.checkpoint?.reached),
            bowserHp: bowser ? bowser.hp : null,
            bowserMaxHp: bowser ? bowser.maxHp : null,
          });
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [campaignId, level, keyMappings, gamepadMappings, selectedGamepadIndex, isPlaytestingEditor]);

  return (
    <canvas
      ref={canvasRef}
      width={SCREEN_WIDTH}
      height={SCREEN_HEIGHT}
      className="w-full h-full block bg-black"
      style={{
        imageRendering: 'pixelated',
        cursor: mode === 'playing' ? 'none' : 'default',
      }}
    />
  );
}
