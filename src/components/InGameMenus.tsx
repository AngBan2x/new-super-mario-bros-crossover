/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  CAMPAIGN_LIST,
  CHAR_META,
  CHAR_ORDER,
  CHAR_SELECT_GRID_ORDER,
  DEFAULT_CHEATS,
  MAP_SKIN_SETS,
  SUBWEAPON_LABELS,
} from '../data/catalog';
import { AssetLoadStatus } from '../engine/assets';
import { cycleMegaManClassicWeaponPreference } from '../engine/megaManWeapons';
import { createSurvivalState, getSurvivalFullyUpgradedCharacters, getSurvivalSelectableCharacters } from '../engine/survival';
import type { SurvivalState } from '../engine/survival';
import {
  advanceKonamiBuffer,
  AS3_DISCLAIMER_TEXT,
  DEFAULT_GAMEPAD_MAPPINGS,
  DEFAULT_KEY_MAPPINGS,
  isCharacterIdCell,
  KONAMI_ACTION_SEQUENCE,
  KONAMI_CODE_SEQUENCE,
  moveCharSelectGrid,
  OptionsReturnTarget,
  SavedRunData,
  ScreenRoute,
  stepCursor,
  unlockAllCheats,
} from '../engine/menuState';
import {
  ActionMappings,
  AttackStrength,
  CampaignId,
  CharacterId,
  BillClassicWeaponId,
  ClassicDamageResponse,
  LinkClassicWeaponId,
  CheatSettings,
  Difficulty,
  GameModeOption,
  GamepadMappings,
  GameSettingsState,
  MegaManClassicWeaponId,
  SamusClassicWeaponId,
  RyuClassicWeaponId,
  SimonClassicWeaponId,
  PowerupModeOption,
  SubWeaponId,
} from '../types';
import { soundManager } from '../utils/audio';
import { ConnectedGamepadInfo, getConnectedGamepads } from '../utils/gamepad';
import { LiveRunHud } from './GameCanvas';
import PixelSpritePreview from './PixelSpritePreview';

interface InGameMenusProps {
  route: ScreenRoute;
  optionsReturnTo: OptionsReturnTarget;
  campaignId: CampaignId;
  levelIds: string[];
  selectedLevelId: string;
  selectedChar: CharacterId;
  settings: GameSettingsState;
  keyMappings: ActionMappings;
  gamepadMappings: GamepadMappings;
  assetsStatus: AssetLoadStatus;
  campaignMissing: boolean;
  logoUrl?: string;
  titleLogoUrl?: string;
  hud: LiveRunHud;
  bestScore: number;
  savedRun: SavedRunData | null;
  survivalState: SurvivalState | null;
  nextLevelId: string | null;
  isPlaytestingEditor: boolean;
  isFullscreen: boolean;
  onNavigate: (next: ScreenRoute, optionsReturn?: OptionsReturnTarget) => void;
  onUpdateSettings: (updater: (prev: GameSettingsState) => GameSettingsState) => void;
  onUpdateKeys: (keys: ActionMappings) => void;
  onUpdateGamepad: (gp: GamepadMappings) => void;
  onSelectCampaign: (camp: CampaignId) => void;
  onSelectLevel: (lvId: string) => void;
  onSelectCharacter: (charId: CharacterId) => void;
  onStartNewGame: (charId: CharacterId) => void;
  onLoadSavedGame: () => void;
  onResumeGame: () => void;
  onRestartLevel: () => void;
  onContinueNextLevel: () => void;
  onContinueAfterGameOver: () => void;
  onQuitToTitle: () => void;
  onReturnToEditor: () => void;
  onRetryAssets: () => void;
  onToggleFullscreen: () => void;
}

const PANEL_CLASS =
  'bg-[#080B14]/95 border-2 border-[#E2E8F0] shadow-[0_0_0_2px_#080B14] text-[#F4F6FA]';

const ACTION_LABELS: Record<keyof ActionMappings, string> = {
  left: 'Move Left',
  right: 'Move Right',
  up: 'Aim Up / Pipe',
  down: 'Crouch / Warp',
  jump: 'Jump / Slide',
  attack: 'Attack / Shoot',
  special: 'Special / Secondary Attack',
  run: 'Sprint / Sub',
  start: 'Pause / Start',
  select: 'Cycle Weapon',
};

export default function InGameMenus({
  route,
  optionsReturnTo,
  campaignId,
  levelIds,
  selectedLevelId,
  selectedChar,
  settings,
  keyMappings,
  gamepadMappings,
  assetsStatus,
  campaignMissing,
  logoUrl = '/assets/extracted/images/exploding_rabbit_logo.png',
  titleLogoUrl = '/assets/extracted/images/title_logo.png',
  hud,
  bestScore,
  savedRun,
  survivalState,
  nextLevelId,
  isPlaytestingEditor,
  isFullscreen,
  onNavigate,
  onUpdateSettings,
  onUpdateKeys,
  onUpdateGamepad,
  onSelectCampaign,
  onSelectLevel,
  onSelectCharacter,
  onStartNewGame,
  onLoadSavedGame,
  onResumeGame,
  onRestartLevel,
  onContinueNextLevel,
  onContinueAfterGameOver,
  onQuitToTitle,
  onReturnToEditor,
  onRetryAssets,
  onToggleFullscreen,
}: InGameMenusProps) {
  const [cursor, setCursor] = useState(0);
  const [charGridIdx, setCharGridIdx] = useState(() => {
    const idx = CHAR_SELECT_GRID_ORDER.indexOf(selectedChar);
    return idx >= 0 ? idx : 0;
  });
  const [logoImgOk, setLogoImgOk] = useState(true);
  const [titleImgOk, setTitleImgOk] = useState(true);
  const [logoVisible, setLogoVisible] = useState(false);

  // Remap screen sub-state
  const [remapTab, setRemapTab] = useState<'keyboard' | 'gamepad'>('keyboard');
  const [listeningAction, setListeningAction] = useState<keyof ActionMappings | null>(null);
  const [gamepads, setGamepads] = useState<ConnectedGamepadInfo[]>([]);

  // Skins sub-screen hero tab
  const [skinEditChar, setSkinEditChar] = useState<CharacterId>(selectedChar);

  // Cheats Konami listener
  const [listeningCheatCode, setListeningCheatCode] = useState(false);
  const [konamiCodeBuf, setKonamiCodeBuf] = useState<string[]>([]);
  const [konamiActionBuf, setKonamiActionBuf] = useState<string[]>([]);
  const [cheatBanner, setCheatBanner] = useState<string | null>(null);

  // Reset cursor smoothly when switching menu routes
  useEffect(() => {
    setCursor(0);
    setListeningAction(null);
    setListeningCheatCode(false);
    setCheatBanner(null);
    if (route === 'char_select') {
      const state = survivalState ?? createSurvivalState();
      const fullyUpgraded = getSurvivalFullyUpgradedCharacters(state, settings.powerupMode === 'classic');
      const revivalCandidates = getSurvivalSelectableCharacters(state, true, fullyUpgraded, true);
      const revivalMode = Boolean(state.revivalAvailable && hud.lives >= 1 && revivalCandidates.length > 0);
      const selectable = settings.gameMode === 'survival'
        ? getSurvivalSelectableCharacters(state, revivalMode, fullyUpgraded, true)
        : CHAR_ORDER;
      const currentIndex = CHAR_SELECT_GRID_ORDER.indexOf(selectedChar);
      const firstEligibleIndex = CHAR_SELECT_GRID_ORDER.findIndex((cell) => selectable.includes(cell as CharacterId));
      setCharGridIdx(selectable.includes(selectedChar) && currentIndex >= 0 ? currentIndex : Math.max(0, firstEligibleIndex));
    }
    if (route === 'options_char_skin') {
      setSkinEditChar(selectedChar);
    }
  }, [route, selectedChar, settings.gameMode, settings.powerupMode, survivalState, hud.lives]);

  // Boot splash fade + auto-advance
  useEffect(() => {
    if (route !== 'boot_logo') {
      setLogoVisible(false);
      return;
    }
    const frameId = requestAnimationFrame(() => setLogoVisible(true));
    const timer = window.setTimeout(() => {
      onNavigate('disclaimer');
    }, 2400);
    return () => {
      cancelAnimationFrame(frameId);
      window.clearTimeout(timer);
    };
  }, [route, onNavigate]);

  // Disclaimer auto-advance
  useEffect(() => {
    if (route !== 'disclaimer') return;
    const timer = window.setTimeout(() => {
      onNavigate('title');
    }, 2800);
    return () => window.clearTimeout(timer);
  }, [route, onNavigate]);

  // Pre-level InformativeBlackScreen auto-advance
  useEffect(() => {
    if (route !== 'pre_level') return;
    const timer = window.setTimeout(() => {
      onNavigate('playing');
    }, 1550);
    return () => window.clearTimeout(timer);
  }, [route, onNavigate]);

  // Poll gamepads while in options_buttons
  useEffect(() => {
    if (route !== 'options_buttons') return;
    const refresh = () => setGamepads(getConnectedGamepads());
    refresh();
    const id = window.setInterval(refresh, 1000);
    return () => window.clearInterval(id);
  }, [route]);

  // Gamepad button listener for rebinding
  useEffect(() => {
    if (route !== 'options_buttons' || remapTab !== 'gamepad' || !listeningAction) return;
    let rafId = 0;
    const poll = () => {
      const pads = navigator.getGamepads();
      for (const gp of pads) {
        if (!gp) continue;
        for (let i = 0; i < gp.buttons.length; i++) {
          if (gp.buttons[i].pressed) {
            onUpdateGamepad({ ...gamepadMappings, [listeningAction]: i });
            setListeningAction(null);
            soundManager.playSound('coin');
            return;
          }
        }
      }
      rafId = requestAnimationFrame(poll);
    };
    rafId = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(rafId);
  }, [route, remapTab, listeningAction, gamepadMappings, onUpdateGamepad]);

  // Cheat code Konami listener + keyboard rebind listener + general menu keyboard navigation
  useEffect(() => {
    if (route === 'playing') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      // 1. Key Rebinding Listener
      if (route === 'options_buttons' && remapTab === 'keyboard' && listeningAction) {
        e.preventDefault();
        if (e.code === 'Escape') {
          setListeningAction(null);
          return;
        }
        onUpdateKeys({ ...keyMappings, [listeningAction]: e.code });
        setListeningAction(null);
        soundManager.playSound('coin');
        return;
      }

      // 2. Konami Cheat Listener
      if (route === 'options_cheats' && listeningCheatCode) {
        e.preventDefault();
        if (e.code === 'Escape') {
          setListeningCheatCode(false);
          setKonamiCodeBuf([]);
          setKonamiActionBuf([]);
          return;
        }

        const codeRes = advanceKonamiBuffer(konamiCodeBuf, e.code, KONAMI_CODE_SEQUENCE);
        setKonamiCodeBuf(codeRes.nextBuffer);

        let matchedActionToken: string | null = null;
        if (e.code === keyMappings.up || e.code === 'ArrowUp') matchedActionToken = 'up';
        else if (e.code === keyMappings.down || e.code === 'ArrowDown') matchedActionToken = 'down';
        else if (e.code === keyMappings.left || e.code === 'ArrowLeft') matchedActionToken = 'left';
        else if (e.code === keyMappings.right || e.code === 'ArrowRight') matchedActionToken = 'right';
        else if (e.code === keyMappings.attack) matchedActionToken = 'attack';
        else if (e.code === keyMappings.jump) matchedActionToken = 'jump';

        const actRes = matchedActionToken
          ? advanceKonamiBuffer(konamiActionBuf, matchedActionToken, KONAMI_ACTION_SEQUENCE)
          : { matched: false, nextBuffer: konamiActionBuf };
        if (matchedActionToken) setKonamiActionBuf(actRes.nextBuffer);

        if (codeRes.matched || actRes.matched) {
          soundManager.playSound('1up');
          onUpdateSettings((prev) => ({
            ...prev,
            cheats: unlockAllCheats(prev.cheats),
          }));
          setListeningCheatCode(false);
          setKonamiCodeBuf([]);
          setKonamiActionBuf([]);
          setCheatBanner('ALL CHEATS & LEVEL SELECT UNLOCKED!');
        }
        return;
      }

      // 3. Boot / Disclaimer / Pre-level skip on any key
      if (route === 'boot_logo') {
        e.preventDefault();
        onNavigate('disclaimer');
        return;
      }
      if (route === 'disclaimer') {
        e.preventDefault();
        onNavigate('title');
        return;
      }
      if (route === 'title') {
        e.preventDefault();
        soundManager.unlock();
        soundManager.playSound('cursor');
        onNavigate('start_menu');
        return;
      }
      if (route === 'pre_level') {
        if (e.code === 'Enter' || e.code === 'Space' || e.code === keyMappings.jump || e.code === keyMappings.start) {
          e.preventDefault();
          onNavigate('playing');
        }
        return;
      }

      const isUp = e.code === 'ArrowUp' || e.code === keyMappings.up;
      const isDown = e.code === 'ArrowDown' || e.code === keyMappings.down;
      const isLeft = e.code === 'ArrowLeft' || e.code === keyMappings.left;
      const isRight = e.code === 'ArrowRight' || e.code === keyMappings.right;
      const isConfirm = e.code === 'Enter' || e.code === 'Space' || e.code === keyMappings.jump;
      const isBack = e.code === 'Escape' || e.code === 'Backspace' || e.code === keyMappings.attack;

      // 4. Character Select 2x6 Grid Navigation
      if (route === 'char_select') {
        if (isLeft) {
          e.preventDefault();
          soundManager.playSound('cursor');
          setCharGridIdx((idx) => moveCharSelectGrid(idx, 'left'));
        } else if (isRight) {
          e.preventDefault();
          soundManager.playSound('cursor');
          setCharGridIdx((idx) => moveCharSelectGrid(idx, 'right'));
        } else if (isUp) {
          e.preventDefault();
          soundManager.playSound('cursor');
          setCharGridIdx((idx) => moveCharSelectGrid(idx, 'up'));
        } else if (isDown) {
          e.preventDefault();
          soundManager.playSound('cursor');
          setCharGridIdx((idx) => moveCharSelectGrid(idx, 'down'));
        } else if (isConfirm) {
          e.preventDefault();
          activateCharSelectCell(CHAR_SELECT_GRID_ORDER[charGridIdx]);
        } else if (isBack) {
          e.preventDefault();
          soundManager.playSound('bump');
          onNavigate(optionsReturnTo === 'pause_menu' ? 'pause_menu' : 'new_game');
        }
        return;
      }

      // 5. Game Over Continue Yes/No
      if (route === 'game_over') {
        if (isUp || isDown || isLeft || isRight) {
          e.preventDefault();
          soundManager.playSound('cursor');
          setCursor((c) => stepCursor(c, 1, 2));
        } else if (isConfirm) {
          e.preventDefault();
          if (cursor === 0) onContinueAfterGameOver();
          else onQuitToTitle();
        }
        return;
      }

      // 6. Pause Menu Start key unpause shortcut
      if (route === 'pause_menu' && e.code === keyMappings.start) {
        e.preventDefault();
        onResumeGame();
        return;
      }

      // 7. Standard vertical menu navigation (Start Menu, Options, Pause Menu)
      if (route === 'start_menu') {
        const actions: Array<(() => void) | null> = [
          () => onNavigate('new_game'),
          savedRun ? () => onLoadSavedGame() : null,
          () => onNavigate('options', 'start_menu'),
          ...(settings.cheats.levelSelectUnlocked
            ? [() => onNavigate('level_select', 'start_menu')]
            : []),
          () => onNavigate('links'),
        ];
        if (isUp || isDown) {
          e.preventDefault();
          soundManager.playSound('cursor');
          setCursor((c) => stepCursor(c, isDown ? 1 : -1, actions.length));
          return;
        }
        if (isConfirm) {
          e.preventDefault();
          const fn = actions[cursor];
          if (fn) {
            soundManager.playSound('coin');
            fn();
          }
          return;
        }
      }

      if (route === 'options') {
        const targets: ScreenRoute[] = [
          'options_buttons',
          'options_general',
          'options_sound',
          'options_skins',
          'options_cheats',
        ];
        const total = targets.length + 1;
        if (isUp || isDown) {
          e.preventDefault();
          soundManager.playSound('cursor');
          setCursor((c) => stepCursor(c, isDown ? 1 : -1, total));
          return;
        }
        if (isConfirm) {
          e.preventDefault();
          soundManager.playSound('coin');
          if (cursor < targets.length) onNavigate(targets[cursor], optionsReturnTo);
          else handleBackAction();
          return;
        }
      }

      if (route === 'pause_menu') {
        const actions: Array<() => void> = [
          onResumeGame,
          () => onNavigate('options', 'pause_menu'),
          () => onNavigate('char_select', 'pause_menu'),
          onRestartLevel,
          ...(settings.cheats.levelSelectUnlocked || campaignId === 'custom'
            ? [() => onNavigate('level_select', 'pause_menu')]
            : []),
          ...(isPlaytestingEditor ? [onReturnToEditor] : []),
          onQuitToTitle,
        ];
        if (isUp || isDown) {
          e.preventDefault();
          soundManager.playSound('cursor');
          setCursor((c) => stepCursor(c, isDown ? 1 : -1, actions.length));
          return;
        }
        if (isConfirm) {
          e.preventDefault();
          soundManager.playSound('coin');
          actions[cursor]?.();
          return;
        }
      }

      if (route === 'level_clear' && isConfirm) {
        e.preventDefault();
        onContinueNextLevel();
        return;
      }

      // 8. Back key fallback
      if (isBack) {
        e.preventDefault();
        handleBackAction();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const handleBackAction = () => {
    soundManager.playSound('bump');
    switch (route) {
      case 'start_menu':
        onNavigate('title');
        break;
      case 'new_game':
      case 'links':
        onNavigate('start_menu');
        break;
      case 'level_select':
        onNavigate(optionsReturnTo === 'pause_menu' ? 'pause_menu' : 'new_game');
        break;
      case 'options':
        onNavigate(optionsReturnTo === 'pause_menu' ? 'pause_menu' : 'start_menu');
        break;
      case 'options_buttons':
      case 'options_general':
      case 'options_sound':
      case 'options_skins':
      case 'options_cheats':
        onNavigate('options');
        break;
      case 'options_char_skin':
      case 'options_map_skin':
        onNavigate(optionsReturnTo === 'char_select' ? 'char_select' : 'options_skins');
        break;
      case 'pause_menu':
        onResumeGame();
        break;
      default:
        break;
    }
  };

  const survivalMenuState = settings.gameMode === 'survival' ? survivalState ?? createSurvivalState() : null;
  const survivalFullyUpgraded = survivalMenuState
    ? getSurvivalFullyUpgradedCharacters(survivalMenuState, settings.powerupMode === 'classic')
    : [];
  const survivalRevivalCandidates = survivalMenuState
    ? getSurvivalSelectableCharacters(survivalMenuState, true, survivalFullyUpgraded, true)
    : [];
  const survivalRevivalMode = Boolean(
    survivalMenuState?.revivalAvailable && hud.lives >= 1 && survivalRevivalCandidates.length > 0
  );
  const survivalSelectableCharacters = survivalMenuState
    ? getSurvivalSelectableCharacters(survivalMenuState, survivalRevivalMode, survivalFullyUpgraded, true)
    : CHAR_ORDER;
  const survivalSelectableSet = new Set<CharacterId>(survivalSelectableCharacters);

  const activateCharSelectCell = (cell: (typeof CHAR_SELECT_GRID_ORDER)[number]) => {
    if (cell === 'map_skin') {
      soundManager.playSound('coin');
      onNavigate('options_map_skin', 'char_select');
      return;
    }
    if (cell === 'random') {
      const choices = survivalMenuState ? survivalSelectableCharacters : CHAR_ORDER;
      if (choices.length === 0) return;
      const randChar = choices[Math.floor(Math.random() * choices.length)];
      soundManager.playSound('powerup');
      onSelectCharacter(randChar);
      if (optionsReturnTo === 'pause_menu') {
        onResumeGame();
      } else {
        onStartNewGame(randChar);
      }
      return;
    }
    if (survivalMenuState && !survivalSelectableSet.has(cell)) {
      soundManager.playSound('bump');
      return;
    }
    soundManager.playSound('powerup');
    onSelectCharacter(cell);
    if (optionsReturnTo === 'pause_menu') {
      onResumeGame();
    } else {
      onStartNewGame(cell);
    }
  };

  const cycleCharSkin = (charId: CharacterId, delta: number) => {
    const skins = CHAR_META[charId].defaultSkins;
    if (skins.length <= 1) return;
    const currSkinNum = settings.perCharSkin[charId] ?? 0;
    const currIdx = Math.max(0, skins.findIndex((s) => s.skinNum === currSkinNum));
    const nextSkin = skins[stepCursor(currIdx, delta, skins.length)];
    soundManager.playSound('cursor');
    onUpdateSettings((prev) => ({
      ...prev,
      perCharSkin: { ...prev.perCharSkin, [charId]: nextSkin.skinNum },
    }));
  };

  const toggleCheatFlag = (key: keyof CheatSettings) => {
    soundManager.playSound('coin');
    onUpdateSettings((prev) => ({
      ...prev,
      cheats: { ...prev.cheats, [key]: !prev.cheats[key] },
    }));
  };

  // --- 1. BOOT LOGO ---
  if (route === 'boot_logo') {
    return (
      <div
        onClick={() => onNavigate('disclaimer')}
        className="absolute inset-0 bg-black flex flex-col items-center justify-center p-6 cursor-pointer z-20 select-none"
      >
        <div
          className={`flex flex-col items-center transition-all duration-700 ${
            logoVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
          }`}
        >
          {logoImgOk ? (
            <img
              src={logoUrl}
              alt="Exploding Rabbit"
              onError={() => setLogoImgOk(false)}
              className="w-48 h-48 object-contain"
              style={{ imageRendering: 'pixelated' }}
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="text-center space-y-2">
              <div className="font-arcade text-lg text-[#F5C451] tracking-wider">
                EXPLODING RABBIT
              </div>
              <div className="text-xs text-[#9BA3B4]">Original Flash Game by Jay Pavlina</div>
            </div>
          )}
        </div>
        <span className="mt-6 text-[10px] font-arcade text-[#9BA3B4]/80">
          Click or press any key
        </span>
      </div>
    );
  }

  // --- 2. DISCLAIMER ---
  if (route === 'disclaimer') {
    return (
      <div
        onClick={() => onNavigate('title')}
        className="absolute inset-0 bg-black flex flex-col items-center justify-center p-6 cursor-pointer z-20 select-none"
      >
        <div className={`${PANEL_CLASS} w-[86%] max-w-[430px] p-5 text-center space-y-4`}>
          <p className="text-xs leading-relaxed text-[#F4F6FA]">{AS3_DISCLAIMER_TEXT}</p>
          <p className="text-[10px] font-arcade text-[#F5C451] blink">
            Click or press any key
          </p>
        </div>
      </div>
    );
  }

  // --- 3. TITLE SCREEN (over live scrolling TitleLevel canvas) ---
  if (route === 'title') {
    return (
      <div
        onClick={() => {
          soundManager.unlock();
          soundManager.playSound('cursor');
          onNavigate('start_menu');
        }}
        className="absolute inset-0 flex flex-col items-center justify-between p-4 cursor-pointer z-20 select-none"
      >
        {/* TitleBmp Banner near y=60/480 */}
        <div className="w-full flex justify-center pt-[7%]">
          {titleImgOk ? (
            <img
              src={titleLogoUrl}
              alt="Super Mario Bros. Crossover"
              onError={() => setTitleImgOk(false)}
              className="w-[86%] max-w-[440px] h-auto object-contain drop-shadow-[0_4px_0_rgba(0,0,0,0.85)]"
              style={{ imageRendering: 'pixelated' }}
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="bg-[#080B14]/90 border-2 border-[#F5C451] px-4 py-3 text-center">
              <h1 className="font-arcade text-sm text-[#F5C451] leading-relaxed">
                SUPER MARIO BROS. CROSSOVER
              </h1>
            </div>
          )}
        </div>

        {/* Blinking Prompt centered mid-screen */}
        <div className="text-center px-3 py-1.5 bg-black/55">
          <p className="font-arcade text-[10px] sm:text-xs text-white text-shadow blink leading-relaxed">
            Click screen or press any key to begin
          </p>
        </div>

        {/* Bottom row: Ver 3.1.21 + missing assets extractor tip */}
        <div className="w-full flex flex-col gap-2">
          {(assetsStatus === 'missing' || campaignMissing) && (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`${PANEL_CLASS} p-2.5 text-[11px] flex items-center justify-between gap-2 cursor-default`}
            >
              <div className="min-w-0">
                <div className="text-[#F5C451] font-semibold">Assets not extracted</div>
                <code className="block font-mono text-[10px] text-[#4ADE80] truncate">
                  npm run extract -- /path/to/smbc.swf
                </code>
              </div>
              <button
                type="button"
                onClick={onRetryAssets}
                className="px-2.5 py-1 bg-[#1E2330] hover:bg-[#272D3E] border border-[#3A4154] text-white text-[10px] font-semibold shrink-0 whitespace-nowrap"
              >
                Retry Check
              </button>
            </div>
          )}

          <div className="flex justify-between items-end">
            <span className="font-arcade text-[10px] text-white text-shadow">
              Ver 3.1.21
            </span>
          </div>
        </div>
      </div>
    );
  }

  // --- 4. START MENU (over TitleLevel + TitleBmp) ---
  if (route === 'start_menu') {
    const startItems = [
      { label: 'New Game', action: () => onNavigate('new_game') },
      {
        label: savedRun ? `Load Game (${savedRun.levelId})` : 'Load Game (No Save)',
        disabled: !savedRun,
        action: () => savedRun && onLoadSavedGame(),
      },
      { label: 'Options', action: () => onNavigate('options', 'start_menu') },
      ...(settings.cheats.levelSelectUnlocked
        ? [{ label: 'Level Select', action: () => onNavigate('level_select', 'start_menu') }]
        : []),
      { label: 'Links & Credits', action: () => onNavigate('links') },
    ];

    return (
      <div className="absolute inset-0 flex flex-col items-center justify-between p-4 z-20 select-none bg-black/25">
        <div className="w-full flex justify-center pt-[4%]">
          {titleImgOk && (
            <img
              src={titleLogoUrl}
              alt="Super Mario Bros. Crossover"
              onError={() => setTitleImgOk(false)}
              className="w-[78%] max-w-[390px] h-auto object-contain drop-shadow-[0_4px_0_rgba(0,0,0,0.85)]"
              style={{ imageRendering: 'pixelated' }}
              referrerPolicy="no-referrer"
            />
          )}
        </div>

        <div className={`${PANEL_CLASS} w-[76%] max-w-[340px] p-4 space-y-1.5 mb-[8%]`}>
          <div className="text-[10px] font-arcade text-[#F5C451] pb-2 border-b border-[#272C3A] text-center">
            MAIN MENU
          </div>
          {startItems.map((item, idx) => (
            <button
              key={item.label}
              type="button"
              disabled={item.disabled}
              onMouseEnter={() => setCursor(idx)}
              onClick={() => {
                soundManager.playSound('coin');
                item.action();
              }}
              className={`w-full text-left px-3 py-2 font-arcade text-[10px] flex items-center justify-between transition-colors ${
                item.disabled
                  ? 'text-[#64748B] cursor-not-allowed'
                  : cursor === idx
                    ? 'bg-[#1E2330] text-[#F5C451]'
                    : 'text-[#F4F6FA] hover:bg-[#141720]'
              }`}
            >
              <span>
                {cursor === idx && !item.disabled ? '▶ ' : '  '}
                {item.label}
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  // --- 5. NEW GAME OPTIONS MENU ---
  if (route === 'new_game') {
    const campMeta = CAMPAIGN_LIST.find((c) => c.id === campaignId) || CAMPAIGN_LIST[0];
    const campIdx = CAMPAIGN_LIST.findIndex((c) => c.id === campaignId);
    const diffs: Difficulty[] = ['easy', 'normal', 'hard'];
    const modes: GameModeOption[] = ['standard', 'single_char', 'random_char', 'survival'];
    const modeLabels: Record<GameModeOption, string> = {
      standard: 'Standard',
      single_char: 'Single Char',
      random_char: 'Random Char',
      survival: 'Survival',
    };
    const powerModes: PowerupModeOption[] = ['modern', 'classic'];

    const cycleCampaign = (d: number) => {
      soundManager.playSound('cursor');
      const next = CAMPAIGN_LIST[stepCursor(campIdx, d, CAMPAIGN_LIST.length)];
      onSelectCampaign(next.id);
    };

    const cycleDifficulty = (d: number) => {
      soundManager.playSound('cursor');
      const idx = diffs.indexOf(settings.difficulty);
      onUpdateSettings((prev) => ({
        ...prev,
        difficulty: diffs[stepCursor(idx, d, diffs.length)],
      }));
    };

    const cycleGameMode = (d: number) => {
      soundManager.playSound('cursor');
      const idx = modes.indexOf(settings.gameMode);
      onUpdateSettings((prev) => ({
        ...prev,
        gameMode: modes[stepCursor(idx, d, modes.length)],
      }));
    };

    const cyclePowerupMode = () => {
      soundManager.playSound('cursor');
      const next = powerModes[(powerModes.indexOf(settings.powerupMode) + 1) % powerModes.length];
      onUpdateSettings((prev) => ({ ...prev, powerupMode: next }));
    };

    const cycleStage = (d: number) => {
      if (levelIds.length === 0) return;
      soundManager.playSound('cursor');
      const idx = Math.max(0, levelIds.indexOf(selectedLevelId));
      onSelectLevel(levelIds[stepCursor(idx, d, levelIds.length)]);
    };

    return (
      <div className="absolute inset-0 bg-black/70 flex items-center justify-center p-4 z-20 select-none">
        <div className={`${PANEL_CLASS} w-[92%] max-w-[440px] p-4 space-y-3`}>
          <div className="flex items-center justify-between border-b border-[#272C3A] pb-2">
            <h2 className="font-arcade text-xs text-[#F5C451]">NEW GAME OPTIONS</h2>
            <button
              type="button"
              onClick={() => onNavigate('start_menu')}
              className="text-xs text-[#9BA3B4] hover:text-white"
            >
              Back
            </button>
          </div>

          <div className="space-y-2 text-xs">
            <OptionRow
              label="Map Pack"
              value={campMeta.shortName}
              onPrev={() => cycleCampaign(-1)}
              onNext={() => cycleCampaign(1)}
            />
            <OptionRow
              label="Map Difficulty"
              value={settings.difficulty.toUpperCase()}
              onPrev={() => cycleDifficulty(-1)}
              onNext={() => cycleDifficulty(1)}
            />
            <OptionRow
              label="Game Mode"
              value={modeLabels[settings.gameMode]}
              onPrev={() => cycleGameMode(-1)}
              onNext={() => cycleGameMode(1)}
            />
            <OptionRow
              label="Powerup Mode"
              value={settings.powerupMode === 'modern' ? 'Modern' : 'Classic'}
              onPrev={cyclePowerupMode}
              onNext={cyclePowerupMode}
            />
            <OptionRow
              label="Map Skin"
              value={MAP_SKIN_SETS[settings.mapSkin]?.shortName || 'SMB NES'}
              onPrev={() =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  mapSkin: stepCursor(prev.mapSkin, -1, MAP_SKIN_SETS.length),
                }))
              }
              onNext={() =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  mapSkin: stepCursor(prev.mapSkin, 1, MAP_SKIN_SETS.length),
                }))
              }
            />
            <OptionRow
              label="Starting Stage"
              value={selectedLevelId}
              onPrev={() => cycleStage(-1)}
              onNext={() => cycleStage(1)}
            />
          </div>

          <div className="pt-2 border-t border-[#272C3A] flex gap-2">
            <button
              type="button"
              onClick={() => {
                soundManager.playSound('coin');
                if (settings.gameMode === 'random_char') {
                  const randChar = CHAR_ORDER[Math.floor(Math.random() * CHAR_ORDER.length)];
                  onSelectCharacter(randChar);
                  onStartNewGame(randChar);
                } else {
                  onNavigate('char_select', 'start_menu');
                }
              }}
              className="flex-1 py-2.5 px-4 bg-[#D94814] hover:bg-[#B83B0E] text-white font-arcade text-[10px] transition-colors"
            >
              {settings.gameMode === 'random_char' ? 'Start Random Run' : 'Choose Character →'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('start_menu')}
              className="py-2.5 px-4 bg-[#141720] hover:bg-[#1E2330] border border-[#3A4154] text-xs font-medium"
            >
              Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- 6. GROUPED OPTIONS MENU ---
  if (route === 'options') {
    const items: Array<{ label: string; desc: string; target?: ScreenRoute }> = [
      { label: 'Buttons', desc: 'Keyboard & gamepad bindings', target: 'options_buttons' },
      { label: 'General', desc: 'Display filters, tutorials, upgrades', target: 'options_general' },
      { label: 'Sound', desc: 'SFX & music volume toggles', target: 'options_sound' },
      { label: 'Skins', desc: 'Hero skins, 17 map packs, enemy graphics', target: 'options_skins' },
      { label: 'Cheats', desc: 'Secret code entry & gameplay modifiers', target: 'options_cheats' },
    ];

    return (
      <div className="absolute inset-0 bg-black/75 flex items-center justify-center p-4 z-20 select-none">
        <div className={`${PANEL_CLASS} w-[88%] max-w-[380px] p-4 space-y-2`}>
          <div className="border-b border-[#272C3A] pb-2 flex items-center justify-between">
            <h2 className="font-arcade text-xs text-[#F5C451]">OPTIONS</h2>
            <span className="text-[11px] text-[#9BA3B4]">
              {optionsReturnTo === 'pause_menu' ? 'In-Game' : 'Title'}
            </span>
          </div>

          <div className="space-y-1">
            {items.map((item, idx) => (
              <button
                key={item.label}
                type="button"
                onMouseEnter={() => setCursor(idx)}
                onClick={() => {
                  soundManager.playSound('coin');
                  if (item.target) onNavigate(item.target, optionsReturnTo);
                }}
                className={`w-full text-left px-3 py-2 flex items-center justify-between transition-colors ${
                  cursor === idx ? 'bg-[#1E2330] text-[#F5C451]' : 'text-[#F4F6FA] hover:bg-[#141720]'
                }`}
              >
                <span className="font-arcade text-[10px]">
                  {cursor === idx ? '▶ ' : '  '}
                  {item.label}
                </span>
                <span className="text-[10px] text-[#9BA3B4] truncate ml-2">{item.desc}</span>
              </button>
            ))}
          </div>

          <div className="pt-2 border-t border-[#272C3A]">
            <button
              type="button"
              onClick={handleBackAction}
              className="w-full py-2 bg-[#141720] hover:bg-[#1E2330] border border-[#3A4154] font-arcade text-[10px] text-[#E2E8F0]"
            >
              Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- 6a. OPTIONS: BUTTONS (In-screen keyboard & gamepad mapper) ---
  if (route === 'options_buttons') {
    const actions = Object.keys(keyMappings) as Array<keyof ActionMappings>;
    return (
      <div className="absolute inset-0 bg-black/80 flex items-center justify-center p-3 z-20 select-none">
        <div className={`${PANEL_CLASS} w-[94%] max-w-[460px] p-3.5 space-y-2.5 relative`}>
          <div className="flex items-center justify-between border-b border-[#272C3A] pb-2">
            <h2 className="font-arcade text-[11px] text-[#F5C451]">BUTTONS</h2>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => {
                  setRemapTab('keyboard');
                  setListeningAction(null);
                }}
                className={`px-2.5 py-1 text-[11px] font-medium border ${
                  remapTab === 'keyboard'
                    ? 'border-[#F5C451] bg-[#1E2330] text-[#F5C451]'
                    : 'border-[#272C3A] bg-[#0B0D12] text-[#9BA3B4]'
                }`}
              >
                Keyboard
              </button>
              <button
                type="button"
                onClick={() => {
                  setRemapTab('gamepad');
                  setListeningAction(null);
                }}
                className={`px-2.5 py-1 text-[11px] font-medium border ${
                  remapTab === 'gamepad'
                    ? 'border-[#F5C451] bg-[#1E2330] text-[#F5C451]'
                    : 'border-[#272C3A] bg-[#0B0D12] text-[#9BA3B4]'
                }`}
              >
                Gamepad ({gamepads.length})
              </button>
            </div>
          </div>

          {listeningAction && (
            <div className="absolute inset-0 bg-[#080B14]/95 z-10 flex flex-col items-center justify-center p-4 text-center space-y-3 border-2 border-[#F5C451]">
              <div className="font-arcade text-xs text-[#F5C451]">
                PRESS {remapTab === 'keyboard' ? 'KEY' : 'BUTTON'}
              </div>
              <div className="text-xs text-[#E2E8F0]">
                Rebinding: <strong>{ACTION_LABELS[listeningAction]}</strong>
              </div>
              <button
                type="button"
                onClick={() => setListeningAction(null)}
                className="px-3 py-1.5 border border-[#3A4154] bg-[#141720] text-xs"
              >
                Cancel (Esc)
              </button>
            </div>
          )}

          <div className="max-h-[270px] overflow-y-auto space-y-1.5 pr-1">
            {actions.map((act) => (
              <div
                key={act}
                className="flex items-center justify-between bg-[#0E131F] border border-[#272C3A] px-2.5 py-1.5 text-xs"
              >
                <span className="text-[#E2E8F0]">{ACTION_LABELS[act]}</span>
                <button
                  type="button"
                  disabled={remapTab === 'gamepad' && gamepads.length === 0}
                  onClick={() => setListeningAction(act)}
                  className="px-2.5 py-1 bg-[#141720] hover:bg-[#1E2330] disabled:opacity-45 border border-[#3A4154] font-mono text-[11px] text-[#F5C451] min-w-[104px]"
                >
                  {remapTab === 'keyboard' ? keyMappings[act] : `Btn ${gamepadMappings[act]}`}
                </button>
              </div>
            ))}
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                soundManager.playSound('cursor');
                if (remapTab === 'keyboard') onUpdateKeys(DEFAULT_KEY_MAPPINGS);
                else onUpdateGamepad(DEFAULT_GAMEPAD_MAPPINGS);
              }}
              className="flex-1 py-2 bg-[#141720] hover:bg-[#1E2330] border border-[#3A4154] text-xs"
            >
              Reset Defaults
            </button>
            <button
              type="button"
              onClick={() => onNavigate('options', optionsReturnTo)}
              className="px-5 py-2 bg-[#D94814] hover:bg-[#B83B0E] text-white font-arcade text-[10px]"
            >
              Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- 6b. OPTIONS: GENERAL ---
  if (route === 'options_general') {
    const attackStrengths: AttackStrength[] = ['veryWeak', 'weak', 'normal', 'strong', 'veryStrong'];
    const attackStrengthLabels: Record<AttackStrength, string> = {
      veryWeak: 'Very Weak',
      weak: 'Weak',
      normal: 'Normal',
      strong: 'Strong',
      veryStrong: 'Very Strong',
    };
    const classicWeaponLabels: Record<MegaManClassicWeaponId, string> = {
      super_arm: 'Super Arm',
      metal_blade: 'Metal Blade',
      hard_knuckle: 'Hard Knuckle',
      pharaoh_shot: 'Pharaoh Shot',
      charge_kick: 'Charge Kick',
      flame_blast: 'Flame Blast',
      magma_bazooka: 'Magma Bazooka',
      water_shield: 'Water Shield',
      screw_crusher: 'Screw Crusher',
    };
    const linkWeaponOptions: LinkClassicWeaponId[] = ['bomb', 'bow_and_arrow'];
    const linkWeaponLabels: Record<LinkClassicWeaponId, string> = { bomb: 'Bomb', bow_and_arrow: 'Bow and Arrow' };
    const billWeaponOptions: BillClassicWeaponId[] = ['flare_gun', 'laser_gun', 'machine_gun', 'spread_gun'];
    const billWeaponLabels: Record<BillClassicWeaponId, string> = {
      flare_gun: 'Flare', laser_gun: 'Laser', machine_gun: 'Machine Gun', spread_gun: 'Spread',
    };
    const ryuWeaponOptions: RyuClassicWeaponId[] = ['shuriken', 'windmill_shuriken', 'jump_slash', 'fire_wheel', 'fire_dragon_ball'];
    const ryuWeaponLabels: Record<RyuClassicWeaponId, string> = {
      shuriken: 'Shuriken', windmill_shuriken: 'Windmill Shuriken', jump_slash: 'Jump Slash',
      fire_wheel: 'Art of Fire Wheel', fire_dragon_ball: 'Fire Dragon Ball',
    };
    const simonWeaponOptions: SimonClassicWeaponId[] = ['dagger', 'axe', 'holy_water', 'cross', 'stopwatch'];
    const simonWeaponLabels: Record<SimonClassicWeaponId, string> = {
      dagger: 'Dagger', axe: 'Axe', holy_water: 'Holy Water', cross: 'Cross', stopwatch: 'Stopwatch',
    };
    const classicDamageResponses: ClassicDamageResponse[] = ['instant_death', 'lose_everything', 'lose_current'];
    const classicDamageResponseLabels: Record<ClassicDamageResponse, string> = {
      instant_death: 'Instant Death', lose_everything: 'Lose Everything', lose_current: 'Previous State',
    };
    const cycleLinkWeapon = (direction: -1 | 1) => {
      soundManager.playSound('cursor');
      onUpdateSettings(prev => ({
        ...prev,
        linkWeapon: linkWeaponOptions[stepCursor(linkWeaponOptions.indexOf(prev.linkWeapon), direction, linkWeaponOptions.length)],
      }));
    };
    const cycleBillWeapon = (key: 'billFirstWeapon' | 'billSecondWeapon', direction: -1 | 1) => {
      soundManager.playSound('cursor');
      onUpdateSettings(prev => ({
        ...prev,
        [key]: billWeaponOptions[stepCursor(billWeaponOptions.indexOf(prev[key]), direction, billWeaponOptions.length)],
      }));
    };
    const cycleRyuWeapon = (key: 'ryuStartWeapon' | 'ryuExtraWeapon', direction: -1 | 1) => {
      soundManager.playSound('cursor');
      onUpdateSettings(prev => ({
        ...prev,
        [key]: ryuWeaponOptions[stepCursor(ryuWeaponOptions.indexOf(prev[key]), direction, ryuWeaponOptions.length)],
      }));
    };
    const cycleSimonWeapon = (key: 'simonStartWeapon' | 'simonExtraWeapon', direction: -1 | 1) => {
      soundManager.playSound('cursor');
      onUpdateSettings(prev => ({
        ...prev,
        [key]: simonWeaponOptions[stepCursor(simonWeaponOptions.indexOf(prev[key]), direction, simonWeaponOptions.length)],
      }));
    };
    const cycleClassicDamageResponse = (direction: -1 | 1) => {
      soundManager.playSound('cursor');
      onUpdateSettings(prev => ({
        ...prev,
        classicDamageResponse: classicDamageResponses[stepCursor(classicDamageResponses.indexOf(prev.classicDamageResponse), direction, classicDamageResponses.length)],
      }));
    };
    const samusWeaponOptions: SamusClassicWeaponId[] = ['ice_beam', 'wave_beam'];
    const samusWeaponLabels: Record<SamusClassicWeaponId, string> = {
      ice_beam: 'Ice Beam',
      wave_beam: 'Wave Beam',
    };
    const cycleSamusClassicWeapon = (direction: -1 | 1) => {
      soundManager.playSound('cursor');
      onUpdateSettings((prev) => ({
        ...prev,
        samusWeapon: samusWeaponOptions[stepCursor(samusWeaponOptions.indexOf(prev.samusWeapon), direction, samusWeaponOptions.length)],
      }));
    };
    const cycleClassicWeaponPreference = (key: 'megaManWeapon' | 'bassWeapon', direction: -1 | 1) => {
      soundManager.playSound('cursor');
      onUpdateSettings((prev) => ({
        ...prev,
        [key]: cycleMegaManClassicWeaponPreference(prev[key], direction),
      }));
    };
    const cycleAttackStrength = (delta: number) => {
      soundManager.playSound('cursor');
      const index = attackStrengths.indexOf(settings.attackStrength);
      onUpdateSettings((prev) => ({
        ...prev,
        attackStrength: attackStrengths[stepCursor(index, delta, attackStrengths.length)],
      }));
    };
    return (
      <div className="absolute inset-0 bg-black/80 flex items-center justify-center p-4 z-20 select-none">
        <div className={`${PANEL_CLASS} w-[92%] max-w-[420px] max-h-[90vh] p-4 space-y-3 flex flex-col`}>
          <div className="border-b border-[#272C3A] pb-2 flex items-center justify-between">
            <h2 className="font-arcade text-xs text-[#F5C451]">GENERAL OPTIONS</h2>
          </div>

          <div className="space-y-1.5 text-xs max-h-[70vh] overflow-y-auto pr-1">
            <ToggleRow
              label="Full Screen Mode"
              value={isFullscreen ? 'On' : 'Off'}
              onClick={onToggleFullscreen}
            />
            <OptionRow
              label="Attack Strength"
              value={attackStrengthLabels[settings.attackStrength]}
              onPrev={() => cycleAttackStrength(-1)}
              onNext={() => cycleAttackStrength(1)}
            />
            <ToggleRow
              label="Classic Special Input"
              value={settings.classicSpecialInput ? 'On' : 'Off'}
              onClick={() =>
                onUpdateSettings((p) => ({ ...p, classicSpecialInput: !p.classicSpecialInput }))
              }
            />
            <ToggleRow
              label="Tutorials"
              value={settings.tutorials ? 'On' : 'Off'}
              onClick={() => onUpdateSettings((p) => ({ ...p, tutorials: !p.tutorials }))}
            />
            <ToggleRow
              label="Cheat Notify"
              value={settings.cheatNotify ? 'On' : 'Off'}
              onClick={() => onUpdateSettings((p) => ({ ...p, cheatNotify: !p.cheatNotify }))}
            />
            <ToggleRow
              label="Classic Upgrades"
              value={settings.classicUpgrades ? 'On' : 'Off'}
              onClick={() =>
                onUpdateSettings((p) => ({ ...p, classicUpgrades: !p.classicUpgrades }))
              }
            />
            <ToggleRow
              label="Sophia Classic Weapon"
              value={settings.sophiaWeapon === 'homing_missile' ? 'Homing Missile' : 'Triple Missile'}
              onClick={() =>
                onUpdateSettings((p) => ({
                  ...p,
                  sophiaWeapon: p.sophiaWeapon === 'homing_missile' ? 'triple_missile' : 'homing_missile',
                }))
              }
            />
            <OptionRow
              label="Classic Damage Response"
              value={classicDamageResponseLabels[settings.classicDamageResponse]}
              onPrev={() => cycleClassicDamageResponse(-1)}
              onNext={() => cycleClassicDamageResponse(1)}
            />
            <OptionRow
              label="Link Classic Weapon"
              value={linkWeaponLabels[settings.linkWeapon]}
              onPrev={() => cycleLinkWeapon(-1)}
              onNext={() => cycleLinkWeapon(1)}
            />
            <OptionRow
              label="Bill First Weapon"
              value={billWeaponLabels[settings.billFirstWeapon]}
              onPrev={() => cycleBillWeapon('billFirstWeapon', -1)}
              onNext={() => cycleBillWeapon('billFirstWeapon', 1)}
            />
            <OptionRow
              label="Bill Second Weapon"
              value={billWeaponLabels[settings.billSecondWeapon]}
              onPrev={() => cycleBillWeapon('billSecondWeapon', -1)}
              onNext={() => cycleBillWeapon('billSecondWeapon', 1)}
            />
            <OptionRow
              label="Ryu Start Weapon"
              value={ryuWeaponLabels[settings.ryuStartWeapon]}
              onPrev={() => cycleRyuWeapon('ryuStartWeapon', -1)}
              onNext={() => cycleRyuWeapon('ryuStartWeapon', 1)}
            />
            <OptionRow
              label="Ryu Extra Weapon"
              value={ryuWeaponLabels[settings.ryuExtraWeapon]}
              onPrev={() => cycleRyuWeapon('ryuExtraWeapon', -1)}
              onNext={() => cycleRyuWeapon('ryuExtraWeapon', 1)}
            />
            <OptionRow
              label="Simon Start Weapon"
              value={simonWeaponLabels[settings.simonStartWeapon]}
              onPrev={() => cycleSimonWeapon('simonStartWeapon', -1)}
              onNext={() => cycleSimonWeapon('simonStartWeapon', 1)}
            />
            <OptionRow
              label="Simon Extra Weapon"
              value={simonWeaponLabels[settings.simonExtraWeapon]}
              onPrev={() => cycleSimonWeapon('simonExtraWeapon', -1)}
              onNext={() => cycleSimonWeapon('simonExtraWeapon', 1)}
            />
            <OptionRow
              label="Samus Classic Weapon"
              value={samusWeaponLabels[settings.samusWeapon]}
              onPrev={() => cycleSamusClassicWeapon(-1)}
              onNext={() => cycleSamusClassicWeapon(1)}
            />
            <OptionRow
              label="Mega Man Classic Weapon"
              value={classicWeaponLabels[settings.megaManWeapon]}
              onPrev={() => cycleClassicWeaponPreference('megaManWeapon', -1)}
              onNext={() => cycleClassicWeaponPreference('megaManWeapon', 1)}
            />
            <OptionRow
              label="Bass Classic Weapon"
              value={classicWeaponLabels[settings.bassWeapon]}
              onPrev={() => cycleClassicWeaponPreference('bassWeapon', -1)}
              onNext={() => cycleClassicWeaponPreference('bassWeapon', 1)}
            />
            <ToggleRow
              label="Game Boy Palette"
              value={settings.gameBoyFilter ? 'On' : 'Off'}
              onClick={() => onUpdateSettings((p) => ({ ...p, gameBoyFilter: !p.gameBoyFilter }))}
            />
            <ToggleRow
              label="CRT Scanlines"
              value={settings.crtScanlines ? 'On' : 'Off'}
              onClick={() => onUpdateSettings((p) => ({ ...p, crtScanlines: !p.crtScanlines }))}
            />
          </div>

          <button
            type="button"
            onClick={() => onNavigate('options', optionsReturnTo)}
            className="w-full py-2 bg-[#141720] hover:bg-[#1E2330] border border-[#3A4154] font-arcade text-[10px]"
          >
            Back
          </button>
        </div>
      </div>
    );
  }

  // --- 6c. OPTIONS: SOUND ---
  if (route === 'options_sound') {
    const stepVol = (key: 'sfxVolume' | 'bgmVolume', delta: number) => {
      soundManager.playSound('cursor');
      onUpdateSettings((prev) => ({
        ...prev,
        [key]: Math.max(0, Math.min(1, Math.round((prev[key] + delta) * 20) / 20)),
      }));
    };

    return (
      <div className="absolute inset-0 bg-black/80 flex items-center justify-center p-4 z-20 select-none">
        <div className={`${PANEL_CLASS} w-[92%] max-w-[400px] p-4 space-y-3`}>
          <div className="border-b border-[#272C3A] pb-2">
            <h2 className="font-arcade text-xs text-[#F5C451]">SOUND OPTIONS</h2>
          </div>

          <div className="space-y-2 text-xs">
            <ToggleRow
              label="Sound Effects (SFX)"
              value={settings.sfxEnabled ? 'On' : 'Off'}
              onClick={() => onUpdateSettings((p) => ({ ...p, sfxEnabled: !p.sfxEnabled }))}
            />
            <OptionRow
              label="SFX Volume"
              value={`${Math.round(settings.sfxVolume * 100)}%`}
              onPrev={() => stepVol('sfxVolume', -0.1)}
              onNext={() => stepVol('sfxVolume', 0.1)}
            />
            <ToggleRow
              label="Music (BGM)"
              value={settings.bgmEnabled ? 'On' : 'Off'}
              onClick={() => onUpdateSettings((p) => ({ ...p, bgmEnabled: !p.bgmEnabled }))}
            />
            <OptionRow
              label="Music Volume"
              value={`${Math.round(settings.bgmVolume * 100)}%`}
              onPrev={() => stepVol('bgmVolume', -0.1)}
              onNext={() => stepVol('bgmVolume', 0.1)}
            />
          </div>

          <button
            type="button"
            onClick={() => onNavigate('options', optionsReturnTo)}
            className="w-full py-2 bg-[#141720] hover:bg-[#1E2330] border border-[#3A4154] font-arcade text-[10px]"
          >
            Back
          </button>
        </div>
      </div>
    );
  }

  // --- 6d. OPTIONS: SKINS ---
  if (route === 'options_skins') {
    const enemyLabel =
      settings.enemySkin < 0
        ? 'Match Map'
        : MAP_SKIN_SETS[settings.enemySkin]?.shortName || `Set ${settings.enemySkin}`;
    const ifaceLabel =
      settings.interfaceSkin < 0
        ? 'Match Map'
        : MAP_SKIN_SETS[settings.interfaceSkin]?.shortName || `Set ${settings.interfaceSkin}`;

    return (
      <div className="absolute inset-0 bg-black/80 flex items-center justify-center p-4 z-20 select-none">
        <div className={`${PANEL_CLASS} w-[92%] max-w-[430px] p-4 space-y-3`}>
          <div className="border-b border-[#272C3A] pb-2">
            <h2 className="font-arcade text-xs text-[#F5C451]">SKIN OPTIONS</h2>
          </div>

          <div className="space-y-2 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('options_char_skin', optionsReturnTo)}
              className="w-full flex items-center justify-between bg-[#0E131F] hover:bg-[#1E2330] border border-[#272C3A] px-3 py-2"
            >
              <span>Character Skins</span>
              <span className="text-[#F5C451] font-mono">Customize →</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('options_map_skin', optionsReturnTo)}
              className="w-full flex items-center justify-between bg-[#0E131F] hover:bg-[#1E2330] border border-[#272C3A] px-3 py-2"
            >
              <span>Map Skin (17 Packs)</span>
              <span className="text-[#F5C451] font-mono">
                {MAP_SKIN_SETS[settings.mapSkin]?.shortName} →
              </span>
            </button>

            <ToggleRow
              label="Random Map Skin"
              value={settings.randomMapSkin ? 'On' : 'Off'}
              onClick={() =>
                onUpdateSettings((p) => ({ ...p, randomMapSkin: !p.randomMapSkin }))
              }
            />

            <OptionRow
              label="Enemy Skin"
              value={enemyLabel}
              onPrev={() =>
                onUpdateSettings((p) => ({
                  ...p,
                  enemySkin: p.enemySkin <= -1 ? 15 : p.enemySkin - 1,
                }))
              }
              onNext={() =>
                onUpdateSettings((p) => ({
                  ...p,
                  enemySkin: p.enemySkin >= 15 ? -1 : p.enemySkin + 1,
                }))
              }
            />

            <OptionRow
              label="Interface Skin"
              value={ifaceLabel}
              onPrev={() =>
                onUpdateSettings((p) => ({
                  ...p,
                  interfaceSkin: p.interfaceSkin <= -1 ? 16 : p.interfaceSkin - 1,
                }))
              }
              onNext={() =>
                onUpdateSettings((p) => ({
                  ...p,
                  interfaceSkin: p.interfaceSkin >= 16 ? -1 : p.interfaceSkin + 1,
                }))
              }
            />
          </div>

          <button
            type="button"
            onClick={() => onNavigate('options', optionsReturnTo)}
            className="w-full py-2 bg-[#141720] hover:bg-[#1E2330] border border-[#3A4154] font-arcade text-[10px]"
          >
            Back
          </button>
        </div>
      </div>
    );
  }

  // --- 6e. OPTIONS: CHARACTER SKIN PICKER ---
  if (route === 'options_char_skin') {
    const meta = CHAR_META[skinEditChar];
    const activeSkin = settings.perCharSkin[skinEditChar] ?? 0;

    return (
      <div className="absolute inset-0 bg-black/85 flex items-center justify-center p-3 z-20 select-none">
        <div className={`${PANEL_CLASS} w-[96%] h-[92%] p-3 flex flex-col justify-between gap-2`}>
          <div className="flex items-center justify-between border-b border-[#272C3A] pb-1.5">
            <h2 className="font-arcade text-[10px] text-[#F5C451]">
              CHARACTER SKINS · {meta.name.toUpperCase()}
            </h2>
            <button
              type="button"
              onClick={handleBackAction}
              className="text-xs text-[#9BA3B4] hover:text-white"
            >
              Back
            </button>
          </div>

          {/* Hero selector strip */}
          <div className="grid grid-cols-5 gap-1">
            {CHAR_ORDER.map((cid) => (
              <button
                key={cid}
                type="button"
                onClick={() => {
                  soundManager.playSound('cursor');
                  setSkinEditChar(cid);
                }}
                className={`py-1 px-1 text-[10px] border truncate ${
                  skinEditChar === cid
                    ? 'border-[#F5C451] bg-[#1E2330] text-[#F5C451]'
                    : 'border-[#272C3A] bg-[#0E131F] text-[#CBD2E0]'
                }`}
              >
                {CHAR_META[cid].name}
              </button>
            ))}
          </div>

          <div className="flex-1 flex gap-2 min-h-0">
            {/* Live Preview */}
            <div className="w-[120px] bg-[#0E131F] border border-[#272C3A] p-2 flex flex-col items-center justify-center text-center shrink-0">
              <PixelSpritePreview
                character={skinEditChar}
                skinNum={activeSkin}
                mapSkin={settings.mapSkin}
                gameBoyFilter={settings.gameBoyFilter}
                size={64}
                animate
              />
              <div className="text-[11px] font-semibold text-white mt-2 leading-tight">
                {meta.defaultSkins.find((s) => s.skinNum === activeSkin)?.name || `Skin ${activeSkin}`}
              </div>
              <div className="text-[10px] text-[#9BA3B4] mt-0.5">
                {meta.defaultSkins.find((s) => s.skinNum === activeSkin)?.consoleTag || meta.consoleTag}
              </div>
            </div>

            {/* Skin List */}
            <div className="flex-1 overflow-y-auto space-y-1 pr-1">
              {meta.defaultSkins.map((sk) => {
                const isSel = activeSkin === sk.skinNum;
                return (
                  <button
                    key={sk.skinNum}
                    type="button"
                    onClick={() => {
                      soundManager.playSound('coin');
                      onUpdateSettings((prev) => ({
                        ...prev,
                        perCharSkin: { ...prev.perCharSkin, [skinEditChar]: sk.skinNum },
                      }));
                    }}
                    className={`w-full text-left px-2.5 py-1.5 border text-[11px] flex items-center justify-between ${
                      isSel
                        ? 'border-[#F5C451] bg-[#1E2330] text-[#F5C451]'
                        : 'border-[#272C3A] bg-[#0E131F] text-[#E2E8F0] hover:border-[#4A536B]'
                    }`}
                  >
                    <span className="truncate">{sk.name}</span>
                    <span className="text-[10px] text-[#9BA3B4] ml-2 shrink-0">
                      {sk.consoleTag}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={handleBackAction}
            className="w-full py-1.5 bg-[#D94814] hover:bg-[#B83B0E] text-white font-arcade text-[10px]"
          >
            Done
          </button>
        </div>
      </div>
    );
  }

  // --- 6f. OPTIONS: MAP SKIN PICKER ---
  if (route === 'options_map_skin') {
    return (
      <div className="absolute inset-0 bg-black/85 flex items-center justify-center p-3 z-20 select-none">
        <div className={`${PANEL_CLASS} w-[94%] h-[92%] p-3 flex flex-col justify-between gap-2`}>
          <div className="flex items-center justify-between border-b border-[#272C3A] pb-1.5">
            <h2 className="font-arcade text-[10px] text-[#F5C451]">SELECT MAP SKIN (17 PACKS)</h2>
            <button
              type="button"
              onClick={handleBackAction}
              className="text-xs text-[#9BA3B4] hover:text-white"
            >
              Back
            </button>
          </div>

          <div className="flex-1 overflow-y-auto space-y-1 pr-1">
            {MAP_SKIN_SETS.map((sk) => {
              const isSel = settings.mapSkin === sk.skinNum;
              return (
                <button
                  key={sk.skinNum}
                  type="button"
                  onClick={() => {
                    soundManager.playSound('coin');
                    onUpdateSettings((prev) => ({
                      ...prev,
                      mapSkin: sk.skinNum,
                      randomMapSkin: false,
                    }));
                  }}
                  className={`w-full text-left px-3 py-1.5 border text-xs flex items-center justify-between ${
                    isSel
                      ? 'border-[#F5C451] bg-[#1E2330] text-[#F5C451]'
                      : 'border-[#272C3A] bg-[#0E131F] text-[#E2E8F0] hover:border-[#4A536B]'
                  }`}
                >
                  <span>{sk.name}</span>
                  <span className="font-mono text-[10px] text-[#9BA3B4]">{sk.consoleTag}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleBackAction}
            className="w-full py-1.5 bg-[#D94814] hover:bg-[#B83B0E] text-white font-arcade text-[10px]"
          >
            Done
          </button>
        </div>
      </div>
    );
  }

  // --- 6g. OPTIONS: CHEATS ---
  if (route === 'options_cheats') {
    const cheatRows: Array<{ key: keyof CheatSettings; label: string }> = [
      { key: 'levelSelectUnlocked', label: 'Level Select' },
      { key: 'invincible', label: 'Invincibility' },
      { key: 'infiniteLives', label: 'Infinite Lives' },
      { key: 'infiniteTime', label: 'Infinite Time' },
      { key: 'infiniteAmmo', label: 'Infinite Ammo' },
      { key: 'allWeaponsPierce', label: 'All Weapons Pierce' },
      { key: 'alwaysBreakBricks', label: 'Always Break Bricks' },
      { key: 'everyoneCanStomp', label: 'Everyone Can Stomp' },
      { key: 'waterMode', label: 'Water Mode' },
    ];

    return (
      <div className="absolute inset-0 bg-black/85 flex items-center justify-center p-3 z-20 select-none">
        <div className={`${PANEL_CLASS} w-[94%] h-[92%] p-3 flex flex-col justify-between gap-2`}>
          <div className="flex items-center justify-between border-b border-[#272C3A] pb-1.5">
            <h2 className="font-arcade text-[10px] text-[#F5C451]">CHEAT MENU</h2>
            <button
              type="button"
              onClick={() => onNavigate('options', optionsReturnTo)}
              className="text-xs text-[#9BA3B4] hover:text-white"
            >
              Back
            </button>
          </div>

          {cheatBanner && (
            <div className="bg-[#112A1C] border border-[#4ADE80] px-2.5 py-1.5 text-[11px] text-[#4ADE80] text-center font-semibold">
              {cheatBanner}
            </div>
          )}

          {!settings.cheats.unlockedAll ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-3 space-y-3">
              <p className="text-xs text-[#CBD2E0] max-w-[340px] leading-relaxed">
                Enter the classic Konami Code (<span className="font-mono text-[#F5C451]">↑ ↑ ↓ ↓ ← → ← → B A</span>) to unlock gameplay cheats and Stage Select.
              </p>
              <button
                type="button"
                onClick={() => {
                  setListeningCheatCode((v) => !v);
                  setKonamiCodeBuf([]);
                  setKonamiActionBuf([]);
                }}
                className={`px-4 py-2 border font-arcade text-[10px] ${
                  listeningCheatCode
                    ? 'border-[#F5C451] bg-[#1E2330] text-[#F5C451] blink'
                    : 'border-[#3A4154] bg-[#D94814] text-white'
                }`}
              >
                {listeningCheatCode
                  ? `Listening (${konamiCodeBuf.length}/10)...`
                  : 'Enter Code'}
              </button>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 text-xs">
              {cheatRows.map((row) => (
                <React.Fragment key={row.key}>
                  <ToggleRow
                    label={row.label}
                    value={settings.cheats[row.key] ? 'On' : 'Off'}
                    onClick={() => toggleCheatFlag(row.key)}
                  />
                </React.Fragment>
              ))}
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    cheats: { ...DEFAULT_CHEATS, unlockedAll: true, levelSelectUnlocked: true },
                  }))
                }
                className="w-full py-1.5 mt-1 border border-[#3A4154] bg-[#141720] hover:bg-[#1E2330] text-[11px] text-[#9BA3B4]"
              >
                Disable All Gameplay Cheats
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => onNavigate('options', optionsReturnTo)}
            className="w-full py-1.5 bg-[#141720] hover:bg-[#1E2330] border border-[#3A4154] font-arcade text-[10px]"
          >
            Back
          </button>
        </div>
      </div>
    );
  }

  // --- 7. LEVEL SELECT (Cheat-unlocked or Custom) ---
  if (route === 'level_select') {
    return (
      <div className="absolute inset-0 bg-black/85 flex items-center justify-center p-3 z-20 select-none">
        <div className={`${PANEL_CLASS} w-[94%] h-[92%] p-3 flex flex-col justify-between gap-2`}>
          <div className="flex items-center justify-between border-b border-[#272C3A] pb-1.5">
            <h2 className="font-arcade text-[10px] text-[#F5C451]">LEVEL SELECT</h2>
            <button
              type="button"
              onClick={handleBackAction}
              className="text-xs text-[#9BA3B4] hover:text-white"
            >
              Back
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1">
            {CAMPAIGN_LIST.map((camp) => (
              <button
                key={camp.id}
                type="button"
                onClick={() => {
                  soundManager.playSound('cursor');
                  onSelectCampaign(camp.id);
                }}
                className={`py-1 px-1 text-[10px] border truncate ${
                  campaignId === camp.id
                    ? 'border-[#F5C451] bg-[#1E2330] text-[#F5C451]'
                    : 'border-[#272C3A] bg-[#0E131F] text-[#CBD2E0]'
                }`}
              >
                {camp.shortName}
              </button>
            ))}
          </div>

          <div className="flex-1 grid grid-cols-6 gap-1.5 overflow-y-auto pr-1 content-start">
            {levelIds.map((lvId) => (
              <button
                key={lvId}
                type="button"
                onClick={() => {
                  soundManager.playSound('coin');
                  onSelectLevel(lvId);
                  onNavigate('char_select', optionsReturnTo);
                }}
                className={`py-1.5 border font-mono text-[11px] ${
                  selectedLevelId === lvId
                    ? 'border-[#F5C451] bg-[#1E2330] text-[#F5C451]'
                    : 'border-[#272C3A] bg-[#0E131F] text-[#E2E8F0] hover:border-[#4A536B]'
                }`}
              >
                {lvId}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleBackAction}
            className="w-full py-1.5 bg-[#141720] hover:bg-[#1E2330] border border-[#3A4154] font-arcade text-[10px]"
          >
            Back
          </button>
        </div>
      </div>
    );
  }

  // --- 8. LINKS & CREDITS ---
  if (route === 'links') {
    return (
      <div className="absolute inset-0 bg-black/80 flex items-center justify-center p-4 z-20 select-none">
        <div className={`${PANEL_CLASS} w-[90%] max-w-[420px] p-4 space-y-3 text-xs`}>
          <div className="border-b border-[#272C3A] pb-2">
            <h2 className="font-arcade text-xs text-[#F5C451]">CREDITS &amp; LINKS</h2>
          </div>
          <p className="text-[#E2E8F0] leading-relaxed">
            <strong>Super Mario Bros. Crossover (v3.1.21)</strong> was originally created in ActionScript 3 / Flash by{' '}
            <strong className="text-[#F5C451]">Jay Pavlina (Exploding Rabbit)</strong>.
          </p>
          <p className="text-[#9BA3B4] leading-relaxed">
            Featuring crossover heroes and sprite packs inspired by Super Mario Bros., The Legend of Zelda, Mega Man, Metroid, Castlevania, Contra, Ninja Gaiden, and Blaster Master.
          </p>
          <p className="text-[11px] text-[#9BA3B4] leading-relaxed">
            This HTML5 Canvas + TypeScript web port decodes graphics, levels, and SFX locally from your own copy of the original SWF.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('start_menu')}
            className="w-full py-2 bg-[#D94814] hover:bg-[#B83B0E] text-white font-arcade text-[10px]"
          >
            Back to Menu
          </button>
        </div>
      </div>
    );
  }

  // --- 9. 2x6 CHARACTER SELECT BOX (Authentic AS3 CharacterSelectBox + CharNameBox) ---
  if (route === 'char_select') {
    const activeCell = CHAR_SELECT_GRID_ORDER[charGridIdx];
    const isHero = isCharacterIdCell(activeCell);
    const activeMeta = isHero ? CHAR_META[activeCell] : null;
    const activeSkinNum = isHero ? (settings.perCharSkin[activeCell] ?? 0) : 0;
    const activeSkinDef = activeMeta?.defaultSkins.find((s) => s.skinNum === activeSkinNum) || activeMeta?.defaultSkins[0];

    return (
      <div className="absolute inset-0 bg-[#05070D]/92 flex flex-col items-center justify-center p-3 gap-2.5 z-20 select-none">
        <div className="font-arcade text-[11px] text-[#F5C451] text-shadow">
          {survivalMenuState ? (survivalRevivalMode ? 'REVIVE OR POWER UP · COST 1 LIFE' : 'CHOOSE A SURVIVOR') : 'CHOOSE YOUR HERO'} · STAGE {selectedLevelId}
        </div>

        {/* 2x6 Portrait Box matching AS3 CharacterSelectBox */}
        <div className={`${PANEL_CLASS} p-2.5 w-[94%] max-w-[448px]`}>
          <div className="grid grid-cols-6 gap-1.5">
            {CHAR_SELECT_GRID_ORDER.map((cell, idx) => {
              const selected = idx === charGridIdx;
              if (cell === 'map_skin') {
                return (
                  <button
                    key={cell}
                    type="button"
                    onMouseEnter={() => setCharGridIdx(idx)}
                    onClick={() => activateCharSelectCell(cell)}
                    className={`aspect-square flex flex-col items-center justify-center border-2 p-1 transition-colors ${
                      selected
                        ? 'border-[#F5C451] bg-[#1E2330]'
                        : 'border-[#272C3A] bg-[#0E131F] hover:border-[#4A536B]'
                    }`}
                  >
                    <span className="font-arcade text-[9px] text-[#F5C451] leading-tight text-center">
                      MAP
                      <br />
                      SKIN
                    </span>
                  </button>
                );
              }
              if (cell === 'random') {
                return (
                  <button
                    key={cell}
                    type="button"
                    onMouseEnter={() => setCharGridIdx(idx)}
                    onClick={() => activateCharSelectCell(cell)}
                    className={`aspect-square flex flex-col items-center justify-center border-2 p-1 transition-colors ${
                      selected
                        ? 'border-[#F5C451] bg-[#1E2330]'
                        : 'border-[#272C3A] bg-[#0E131F] hover:border-[#4A536B]'
                    }`}
                  >
                    <span className="font-arcade text-sm text-[#4ADE80]">?</span>
                    <span className="text-[8px] text-[#CBD2E0] mt-0.5">RANDOM</span>
                  </button>
                );
              }

              const meta = CHAR_META[cell];
              const survivalSelectable = !survivalMenuState || survivalSelectableSet.has(cell);
              return (
                <button
                  key={cell}
                  type="button"
                  disabled={!survivalSelectable}
                  onMouseEnter={() => setCharGridIdx(idx)}
                  onClick={() => activateCharSelectCell(cell)}
                  aria-label={`${meta.name}${survivalSelectable ? '' : ' (unavailable)'}`}
                  className={`aspect-square flex items-center justify-center border-2 p-1 transition-colors ${
                    !survivalSelectable
                      ? 'border-[#272C3A] bg-[#0E131F] opacity-35 grayscale cursor-not-allowed'
                      : selected
                        ? 'border-[#F5C451] bg-[#1E2330]'
                        : 'border-[#272C3A] bg-[#0E131F] hover:border-[#4A536B]'
                  }`}
                >
                  <PixelSpritePreview
                    character={cell}
                    skinNum={settings.perCharSkin[cell] ?? 0}
                    mapSkin={settings.mapSkin}
                    gameBoyFilter={settings.gameBoyFilter}
                    size={42}
                    animate={selected}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom CharNameBox */}
        <div className={`${PANEL_CLASS} p-3 w-[94%] max-w-[448px] text-center space-y-1.5`}>
          {activeMeta ? (
            <>
              <div className="font-arcade text-xs text-[#F5C451]">{activeMeta.name.toUpperCase()}</div>
              <div className="text-[11px] text-[#CBD2E0]">
                {activeMeta.originGame} · {activeMeta.consoleTag}
              </div>
              {survivalRevivalMode && survivalMenuState && (
                <div className="font-arcade text-[9px] text-[#4ADE80] pt-0.5">
                  {survivalMenuState.roster[activeMeta.id] === 'fallen'
                    ? 'REVIVE'
                    : survivalFullyUpgraded.includes(activeMeta.id) ? 'FULLY UPGRADED' : 'POWER UP'}
                </div>
              )}
              <div className="flex items-center justify-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => cycleCharSkin(activeMeta.id, -1)}
                  className="px-2 py-0.5 border border-[#3A4154] bg-[#141720] hover:bg-[#1E2330] text-[10px]"
                  aria-label="Previous skin"
                >
                  ◀
                </button>
                <span className="text-[11px] font-mono text-[#4ADE80] min-w-[170px] truncate">
                  {activeSkinDef?.name || 'Classic'} ({activeSkinDef?.consoleTag})
                </span>
                <button
                  type="button"
                  onClick={() => cycleCharSkin(activeMeta.id, 1)}
                  className="px-2 py-0.5 border border-[#3A4154] bg-[#141720] hover:bg-[#1E2330] text-[10px]"
                  aria-label="Next skin"
                >
                  ▶
                </button>
              </div>
              <p className="text-[10px] text-[#9BA3B4] leading-snug pt-0.5">
                {activeMeta.controlsHint}
              </p>
            </>
          ) : activeCell === 'map_skin' ? (
            <>
              <div className="font-arcade text-xs text-[#F5C451]">CHANGE MAP SKIN</div>
              <div className="text-[11px] text-[#CBD2E0]">
                Active: {MAP_SKIN_SETS[settings.mapSkin]?.name}
              </div>
            </>
          ) : (
            <>
              <div className="font-arcade text-xs text-[#4ADE80]">RANDOM CHARACTER</div>
              <div className="text-[11px] text-[#CBD2E0]">
                Launch stage {selectedLevelId} with a surprise hero.
              </div>
            </>
          )}

          <div className="flex gap-2 pt-1.5">
            <button
              type="button"
              onClick={() => activateCharSelectCell(activeCell)}
              className="flex-1 py-1.5 bg-[#D94814] hover:bg-[#B83B0E] text-white font-arcade text-[10px]"
            >
              {activeCell === 'map_skin' ? 'Choose Map Skin' : 'Confirm'}
            </button>
            <button
              type="button"
              onClick={() =>
                onNavigate(optionsReturnTo === 'pause_menu' ? 'pause_menu' : 'new_game')
              }
              className="px-4 py-1.5 bg-[#141720] hover:bg-[#1E2330] border border-[#3A4154] text-xs"
            >
              Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- 10. PRE-LEVEL INFORMATIVE BLACK SCREEN ---
  if (route === 'pre_level') {
    const meta = CHAR_META[selectedChar];
    return (
      <div
        onClick={() => onNavigate('playing')}
        className="absolute inset-0 bg-black flex flex-col items-center justify-center gap-5 p-6 z-20 cursor-pointer select-none"
      >
        <div className="font-arcade text-sm text-white tracking-wider">
          WORLD {selectedLevelId}
        </div>
        <div className="flex items-center gap-4">
          <PixelSpritePreview
            character={selectedChar}
            skinNum={settings.perCharSkin[selectedChar] ?? 0}
            mapSkin={settings.mapSkin}
            gameBoyFilter={settings.gameBoyFilter}
            size={48}
          />
          <span className="font-arcade text-sm text-white tabular-nums">
            × {settings.cheats.infiniteLives ? '∞' : hud.lives}
          </span>
        </div>
        <div className="text-xs text-[#9BA3B4]">
          {meta.name} · {MAP_SKIN_SETS[settings.mapSkin]?.shortName}
        </div>
      </div>
    );
  }

  // --- 11. IN-SCREEN PAUSE MENU ---
  if (route === 'pause_menu') {
    const pauseItems = [
      { label: 'Resume Game', action: onResumeGame },
      { label: 'Options', action: () => onNavigate('options', 'pause_menu') },
      { label: 'Change Character', action: () => onNavigate('char_select', 'pause_menu') },
      { label: 'Restart Level', action: onRestartLevel },
      ...(settings.cheats.levelSelectUnlocked || campaignId === 'custom'
        ? [{ label: 'Level Select', action: () => onNavigate('level_select', 'pause_menu') }]
        : []),
      ...(isPlaytestingEditor
        ? [{ label: 'Back to Editor', action: onReturnToEditor }]
        : []),
      { label: 'Quit Game', action: onQuitToTitle },
    ];

    return (
      <div className="absolute inset-0 bg-black/70 flex items-center justify-center p-4 z-20 select-none">
        <div className={`${PANEL_CLASS} w-[82%] max-w-[330px] p-4 space-y-2`}>
          <div className="border-b border-[#272C3A] pb-2 text-center space-y-1">
            <h2 className="font-arcade text-xs text-[#F5C451]">PAUSED</h2>
            <div className="text-[11px] text-[#9BA3B4]">
              {CHAR_META[selectedChar].name} · World {hud.levelId} ({hud.areaId.toUpperCase()})
            </div>
            <div className="text-[10px] font-mono text-[#CBD2E0]">
              Weapon: {SUBWEAPON_LABELS[hud.subWeapon as SubWeaponId] || 'Standard'}
            </div>
          </div>

          <div className="space-y-1">
            {pauseItems.map((item, idx) => (
              <button
                key={item.label}
                type="button"
                onMouseEnter={() => setCursor(idx)}
                onClick={() => {
                  soundManager.playSound('coin');
                  item.action();
                }}
                className={`w-full text-left px-3 py-1.5 font-arcade text-[10px] transition-colors ${
                  cursor === idx
                    ? 'bg-[#1E2330] text-[#F5C451]'
                    : 'text-[#F4F6FA] hover:bg-[#141720]'
                }`}
              >
                {cursor === idx ? '▶ ' : '  '}
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // --- 12. LEVEL CLEAR ---
  if (route === 'level_clear') {
    return (
      <div className="absolute inset-0 bg-black/85 flex items-center justify-center p-4 z-20 select-none">
        <div className={`${PANEL_CLASS} w-[86%] max-w-[360px] p-5 text-center space-y-4`}>
          <h2 className="font-arcade text-sm text-[#F5C451]">COURSE CLEAR</h2>
          <p className="text-xs text-[#4ADE80]">
            {CHAR_META[selectedChar].name} cleared World {hud.levelId}
          </p>

          <div className="bg-[#0E131F] border border-[#272C3A] p-3 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-[#9BA3B4]">Score</span>
              <span className="font-mono tabular-nums">{hud.score}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#9BA3B4]">Coins</span>
              <span className="font-mono tabular-nums text-[#F5C451]">×{hud.coins}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#9BA3B4]">Time Bonus</span>
              <span className="font-mono tabular-nums">{hud.timeLeft}s</span>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onContinueNextLevel}
              className="flex-1 py-2 bg-[#D94814] hover:bg-[#B83B0E] text-white font-arcade text-[10px]"
            >
              {isPlaytestingEditor
                ? 'Back to Editor'
                : nextLevelId
                  ? `Next: ${nextLevelId}`
                  : 'Finish'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('level_select', 'start_menu')}
              className="px-3 py-2 bg-[#141720] hover:bg-[#1E2330] border border-[#3A4154] text-xs"
            >
              Stages
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- 13. GAME OVER (AS3 Continue? Yes / No) ---
  if (route === 'game_over') {
    return (
      <div className="absolute inset-0 bg-black flex flex-col items-center justify-center p-6 z-20 select-none">
        <div className="text-center space-y-5">
          <h2 className="font-arcade text-lg text-[#E5484D]">GAME OVER</h2>
          <div className="text-xs font-mono text-[#CBD2E0] tabular-nums">
            SCORE: {hud.score} · BEST: {bestScore}
          </div>

          <div className={`${PANEL_CLASS} p-4 w-[240px] mx-auto space-y-2`}>
            <div className="font-arcade text-[10px] text-[#F5C451] pb-1 border-b border-[#272C3A]">
              CONTINUE?
            </div>
            <button
              type="button"
              onMouseEnter={() => setCursor(0)}
              onClick={onContinueAfterGameOver}
              className={`w-full text-left px-3 py-1.5 font-arcade text-[10px] ${
                cursor === 0 ? 'bg-[#1E2330] text-[#F5C451]' : 'text-white'
              }`}
            >
              {cursor === 0 ? '▶ ' : '  '}Yes (World {selectedLevelId})
            </button>
            <button
              type="button"
              onMouseEnter={() => setCursor(1)}
              onClick={onQuitToTitle}
              className={`w-full text-left px-3 py-1.5 font-arcade text-[10px] ${
                cursor === 1 ? 'bg-[#1E2330] text-[#F5C451]' : 'text-white'
              }`}
            >
              {cursor === 1 ? '▶ ' : '  '}No (Title Screen)
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}

function OptionRow({
  label,
  value,
  onPrev,
  onNext,
}: {
  label: string;
  value: string;
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <div className="flex items-center justify-between bg-[#0E131F] border border-[#272C3A] px-2.5 py-1.5">
      <span className="text-[#CBD2E0]">{label}</span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onPrev}
          className="px-2 py-0.5 bg-[#141720] hover:bg-[#1E2330] border border-[#3A4154] text-[10px]"
          aria-label={`Previous ${label}`}
        >
          ◀
        </button>
        <span className="font-mono text-[#F5C451] min-w-[96px] text-center truncate">
          {value}
        </span>
        <button
          type="button"
          onClick={onNext}
          className="px-2 py-0.5 bg-[#141720] hover:bg-[#1E2330] border border-[#3A4154] text-[10px]"
          aria-label={`Next ${label}`}
        >
          ▶
        </button>
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  value,
  onClick,
}: {
  label: string;
  value: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full flex items-center justify-between bg-[#0E131F] hover:bg-[#1E2330] border border-[#272C3A] px-3 py-1.5"
    >
      <span className="text-[#CBD2E0]">{label}</span>
      <span
        className={`font-mono font-semibold ${
          value === 'On' || value === 'Unlocked' ? 'text-[#4ADE80]' : 'text-[#9BA3B4]'
        }`}
      >
        {value}
      </span>
    </button>
  );
}
