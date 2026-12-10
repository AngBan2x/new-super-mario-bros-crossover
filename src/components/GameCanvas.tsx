/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef } from 'react';
import { SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE } from '../data/catalog';
import { assets } from '../engine/assets';
import { updateEffects } from '../engine/effects';
import { updateEnemiesAndHazards } from '../engine/enemies';
import { captureInput, EMPTY_INPUT, InputSnapshot, isJustPressed } from '../engine/input';
import { buildGameStateFromParsedLevel } from '../engine/levels';
import { advanceSceneryAnimationState } from '../engine/sceneryAnimation';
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
  ParsedLevel,
} from '../types';
import { soundManager } from '../utils/audio';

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
  isPlaytestingEditor?: boolean;
  suspendKeyboardCapture?: boolean;
  onModeChange: (next: GameState['mode']) => void;
  onHudSync: (hud: LiveRunHud) => void;
  onStageClear: (score: number, coins: number, lives: number, timeLeft: number) => void;
  onGameOver: (score: number) => void;
  onWarpLevel?: (destLevelId: string) => void;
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
  isPlaytestingEditor = false,
  suspendKeyboardCapture = false,
  onModeChange,
  onHudSync,
  onStageClear,
  onGameOver,
  onWarpLevel,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<GameState | null>(null);
  const sceneryAreaCacheRef = useRef(new Map<string, Pick<GameState, 'scenery' | 'tiles'>>());
  const areaVisualCacheKey = (state: Pick<GameState, 'campaignId' | 'levelId' | 'areaId'>) =>
    String(state.campaignId) + ':' + state.levelId + ':' + state.areaId;
  const keysPressedRef = useRef<Record<string, boolean>>({});
  const prevInputRef = useRef<InputSnapshot>(EMPTY_INPUT);

  const callbacksRef = useRef({ onModeChange, onHudSync, onStageClear, onGameOver, onWarpLevel });
  callbacksRef.current = { onModeChange, onHudSync, onStageClear, onGameOver, onWarpLevel };

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const modeRef = useRef(mode);
  modeRef.current = mode;

  const suspendRef = useRef(suspendKeyboardCapture);
  suspendRef.current = suspendKeyboardCapture;

  // Global keyboard state capture for gameplay
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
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
          ? {
              powerTier: prevState.player.powerTier,
              subWeapon: prevState.player.subWeapon,
              unlockedWeapons: prevState.player.unlockedWeapons,
              upgrades: prevState.player.upgrades,
              sophiaViewedUpgrades: prevState.player.sophiaViewedUpgrades,
            }
          : undefined,
      isPlaytestingEditor,
      sceneryWaveVariantCursor: isSameCampaignContinue ? prevState.nextSceneryWaveVariant : 'even',
    });

    const cachedAreaVisuals = isSameCampaignContinue
      ? sceneryAreaCacheRef.current.get(areaVisualCacheKey(built))
      : undefined;
    if (cachedAreaVisuals) {
      built.scenery = cachedAreaVisuals.scenery;
      built.tiles = cachedAreaVisuals.tiles;
      built.nextSceneryWaveVariant = prevState!.nextSceneryWaveVariant;
    }
    built.mode = modeRef.current;
    stateRef.current = built;

    if (modeRef.current === 'playing') {
      const vols = resolveEffectiveAudioVolumes(settingsRef.current);
      soundManager.setVolumes(vols.sfx, vols.bgm);
      soundManager.setBgm(built.areaType, false, built);
    }
  }, [campaignId, level, character, resetToken, isPlaytestingEditor, initialCarry]);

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
      soundManager.setBgm(st.player.starTimer > 0 ? 'star' : st.areaType, st.hurryUp, st);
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
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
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

          if (st.mode === 'playing') {
            if (isJustPressed(currInput, prevInput, 'start')) {
              soundManager.playSound('pause');
              st.mode = 'paused';
              callbacksRef.current.onModeChange('paused');
            } else {
              updateGameState(st, currInput, prevInput, dt, {
                onChangeArea: (destAreaId, pipeNum) => {
                  if (!level) return;
                  if (destAreaId.includes('-') && callbacksRef.current.onWarpLevel) {
                    callbacksRef.current.onWarpLevel(destAreaId);
                    return;
                  }
                  if (!isPlaytestingEditor) {
                    sceneryAreaCacheRef.current.set(areaVisualCacheKey(st), {
                      scenery: st.scenery,
                      tiles: st.tiles,
                    });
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
                    carryPlayer: {
                      powerTier: st.player.powerTier,
                      subWeapon: st.player.subWeapon,
                      unlockedWeapons: st.player.unlockedWeapons,
                      upgrades: st.player.upgrades,
                      sophiaViewedUpgrades: st.player.sophiaViewedUpgrades,
                      ammo: st.player.ammo,
                      sophiaMissileAmmo: st.player.sophiaMissileAmmo,
                      sophiaHomingMissileAmmo: st.player.sophiaHomingMissileAmmo,
                      hp: st.player.hp,
                    },
                    spawnAtPipeNumber: pipeNum,
                    isPlaytestingEditor,
                    sceneryWaveVariantCursor: st.nextSceneryWaveVariant,
                  });
                  const cachedAreaVisuals = !isPlaytestingEditor
                    ? sceneryAreaCacheRef.current.get(areaVisualCacheKey(nextState))
                    : undefined;
                  if (cachedAreaVisuals) {
                    nextState.scenery = cachedAreaVisuals.scenery;
                    nextState.tiles = cachedAreaVisuals.tiles;
                    // Rebuilding an already visited area reuses its Scenery instances;
                    // those constructors do not consume the static day-wave cursor again.
                    nextState.nextSceneryWaveVariant = st.nextSceneryWaveVariant;
                  }
                  nextState.checkpoint = st.checkpoint;
                  nextState.mode = 'playing';
                  stateRef.current = nextState;
                  soundManager.setBgm(nextState.areaType, nextState.hurryUp, nextState);
                },
                onLevelClear: () => {
                  st.mode = 'level_clear';
                  callbacksRef.current.onStageClear(
                    st.score,
                    st.coins,
                    st.lives,
                    Math.ceil(st.timeLeft)
                  );
                },
                onPlayerDeath: () => {
                  if (!level) return;
                  const infiniteLives = Boolean(settingsRef.current.cheats.infiniteLives);
                  const remLives = infiniteLives ? Math.max(1, st.lives) : st.lives - 1;
                  if (remLives <= 0) {
                    st.lives = 0;
                    st.mode = 'game_over';
                    soundManager.playSound('gameOver');
                    callbacksRef.current.onGameOver(st.score);
                    return;
                  }
                  const useCp = Boolean(st.checkpoint?.reached);
                  const respawnArea =
                    useCp && level.hwArea ? level.hwArea : level.mainArea || 'a';
                  const respawnState = buildGameStateFromParsedLevel({
                    campaignId,
                    level,
                    areaId: respawnArea,
                    charId: st.player.type,
                    settings: settingsRef.current,
                    carryScore: st.score,
                    carryCoins: st.coins,
                    carryLives: remLives,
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
          if (activeState?.mode === 'level_clear') {
            updateLevelClearPresentation(activeState, dt);
          }
          prevInputRef.current = currInput;
        }

        // Render frame
        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderGame(ctx, st, settingsRef.current);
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
