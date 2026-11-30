/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef } from 'react';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../data/catalog';
import { assets } from '../engine/assets';
import { captureInput, EMPTY_INPUT, InputSnapshot, isJustPressed } from '../engine/input';
import { buildGameStateFromParsedLevel } from '../engine/levels';
import { renderGame } from '../engine/renderer';
import { updateGameState } from '../engine/state';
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
  isPlaytestingEditor?: boolean;
  onModeChange: (next: GameState['mode']) => void;
  onHudSync: (hud: LiveRunHud) => void;
  onStageClear: (score: number, coins: number, lives: number, timeLeft: number) => void;
  onGameOver: (score: number) => void;
  onWarpLevel?: (destLevelId: string) => void;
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
  isPlaytestingEditor = false,
  onModeChange,
  onHudSync,
  onStageClear,
  onGameOver,
  onWarpLevel,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<GameState | null>(null);
  const keysPressedRef = useRef<Record<string, boolean>>({});
  const prevInputRef = useRef<InputSnapshot>(EMPTY_INPUT);

  const callbacksRef = useRef({ onModeChange, onHudSync, onStageClear, onGameOver, onWarpLevel });
  callbacksRef.current = { onModeChange, onHudSync, onStageClear, onGameOver, onWarpLevel };

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const modeRef = useRef(mode);
  modeRef.current = mode;

  // Global keyboard state capture
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) {
        e.preventDefault();
      }
      keysPressedRef.current[e.code] = true;
    };
    const up = (e: KeyboardEvent) => {
      keysPressedRef.current[e.code] = false;
    };
    const blur = () => {
      keysPressedRef.current = {};
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  // Build / rebuild level when level, character, or resetToken changes
  useEffect(() => {
    void assets.ensureLoaded();
    if (!level) return;

    const prevState = stateRef.current;
    const isSameCampaignContinue = prevState && resetToken === 0 && prevState.campaignId === campaignId;

    const built = buildGameStateFromParsedLevel({
      campaignId,
      level,
      areaId: level.mainArea || 'a',
      charId: character,
      settings: settingsRef.current,
      carryScore: isSameCampaignContinue ? prevState.score : 0,
      carryCoins: isSameCampaignContinue ? prevState.coins : 0,
      carryLives: isSameCampaignContinue ? prevState.lives : 5,
      carryPlayer:
        isSameCampaignContinue && prevState.player.type === character
          ? {
              powerTier: prevState.player.powerTier,
              subWeapon: prevState.player.subWeapon,
              unlockedWeapons: prevState.player.unlockedWeapons,
              upgrades: prevState.player.upgrades,
            }
          : undefined,
      isPlaytestingEditor,
    });

    built.mode = modeRef.current;
    stateRef.current = built;

    if (modeRef.current === 'playing') {
      soundManager.setBgm(built.areaType, false);
    }
  }, [campaignId, level, character, resetToken, isPlaytestingEditor]);

  // Sync skin / mode / audio setting changes into running GameState without resetting level progress
  useEffect(() => {
    const st = stateRef.current;
    if (!st) return;
    st.mode = mode;
    st.player.skinNum = settings.perCharSkin[character] ?? 0;

    if (mode === 'playing') {
      soundManager.setVolumes(settings.sfxVolume, settings.bgmVolume);
      soundManager.setBgm(st.player.starTimer > 0 ? 'star' : st.areaType, st.hurryUp);
    } else {
      soundManager.stopAllLoops();
      soundManager.stopBgm();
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
        const currInput = captureInput(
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
                    ammo: st.player.ammo,
                    hp: st.player.hp,
                  },
                  spawnAtPipeNumber: pipeNum,
                  isPlaytestingEditor,
                });
                nextState.checkpoint = st.checkpoint;
                nextState.mode = 'playing';
                stateRef.current = nextState;
                soundManager.setBgm(nextState.areaType, nextState.hurryUp);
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
                const remLives = st.lives - 1;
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
                });
                respawnState.mode = 'playing';
                stateRef.current = respawnState;
                soundManager.setBgm(respawnState.areaType, false);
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

        prevInputRef.current = currInput;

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
            ammo: st.player.ammo,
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
