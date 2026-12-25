/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import GameCanvas, { LiveRunHud } from './components/GameCanvas';
import InGameMenus from './components/InGameMenus';
import LevelEditor from './components/LevelEditor';
import MobileTouchControls, { useAutoTouchControlsEnabled } from './components/MobileTouchControls';
import { CHAR_ORDER, DEFAULT_SETTINGS, MAP_SKIN_SETS } from './data/catalog';
import { As3MenuAppContext, QueuedGameplayMessage } from './engine/as3Menus';
import { assets, AssetLoadStatus } from './engine/assets';
import { InputSnapshot } from './engine/input';
import { consumeTutorialMessages, formatCheatUnlockMessages } from './engine/tutorials';
import {
  deleteCustomLevel,
  loadCampaignLevels,
  loadCustomLevels,
  saveCustomLevelXml,
} from './engine/levelData';
import {
  applyStatDeltasAndEvaluateUnlocks,
  DEFAULT_GAMEPAD_MAPPINGS,
  DEFAULT_KEY_MAPPINGS,
  loadSavedRunFromStorage,
  loadStatProgress,
  OptionsReturnTarget,
  pickRandomCharacter,
  resolveEffectiveAudioVolumes,
  SavedRunData,
  saveRunToStorage,
  saveStatProgress,
  ScreenRoute,
} from './engine/menuState';
import {
  ActionMappings,
  CampaignId,
  CharacterId,
  GamepadMappings,
  GameSettingsState,
  GameState,
  ParsedLevel,
  StatDelta,
  StatProgressState,
} from './types';
import { soundManager } from './utils/audio';
import { getConnectedGamepads } from './utils/gamepad';

const STORAGE_KEY_CONFIG = 'smbc_key_mappings_v3';
const STORAGE_GP_CONFIG = 'smbc_gp_mappings_v3';
const STORAGE_SETTINGS = 'smbc_settings_v3';
const STORAGE_BEST_SCORE = 'smbc_best_score_v2';

export default function App() {
  const [workspace, setWorkspace] = useState<'game' | 'editor'>('game');
  const [route, setRoute] = useState<ScreenRoute>('boot_logo');
  const [optionsReturnTo, setOptionsReturnTo] = useState<OptionsReturnTarget>('start_menu');

  const [campaignId, setCampaignId] = useState<CampaignId>('smb');
  const [levelMap, setLevelMap] = useState<Map<string, ParsedLevel>>(new Map());
  const [titleDemoLevel, setTitleDemoLevel] = useState<ParsedLevel | null>(null);
  const [charSelectLevel, setCharSelectLevel] = useState<ParsedLevel | null>(null);
  const [customLevels, setCustomLevels] = useState<Map<string, ParsedLevel>>(() =>
    loadCustomLevels()
  );
  const [selectedLevelId, setSelectedLevelId] = useState<string>('1-1');
  const [playtestLevel, setPlaytestLevel] = useState<ParsedLevel | null>(null);
  const [selectedChar, setSelectedChar] = useState<CharacterId>('mario');
  const [resetToken, setResetToken] = useState<number>(1);
  const [initialCarry, setInitialCarry] = useState<{
    score: number;
    coins: number;
    lives: number;
    player?: Partial<import('./types').HeroEntity>;
  } | null>(null);

  const [assetsStatus, setAssetsStatus] = useState<AssetLoadStatus>(assets.getStatus());
  const [campaignMissing, setCampaignMissing] = useState<boolean>(false);
  const [savedRun, setSavedRun] = useState<SavedRunData | null>(() => loadSavedRunFromStorage());
  const [statProgress, setStatProgress] = useState<StatProgressState>(() => loadStatProgress());
  const [fallenChars, setFallenChars] = useState<CharacterId[]>([]);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [manualTouchOverride, setManualTouchOverride] = useState<boolean | null>(null);
  const showTouchControls = useAutoTouchControlsEnabled(manualTouchOverride);
  const viewportRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const survivalResumeRef = useRef<boolean>(false);
  const virtualButtonsRef = useRef<Partial<InputSnapshot>>({});
  const pendingSystemMessagesRef = useRef<QueuedGameplayMessage[]>([]);
  const statProgressRef = useRef<StatProgressState>(statProgress);
  statProgressRef.current = statProgress;

  const [bestScore, setBestScore] = useState<number>(() => {
    const saved = localStorage.getItem(STORAGE_BEST_SCORE);
    return saved ? parseInt(saved, 10) || 0 : 0;
  });

  const [hud, setHud] = useState<LiveRunHud>({
    score: 0,
    coins: 0,
    lives: 5,
    timeLeft: 400,
    levelId: '1-1',
    areaId: 'a',
    subWeapon: 'none',
    hp: 1,
    ammo: 0,
    powerTier: 0,
    checkpointReached: false,
    bowserHp: null,
    bowserMaxHp: null,
  });

  const [selectedGamepadIndex, setSelectedGamepadIndex] = useState(-1);

  const [keyMappings, setKeyMappings] = useState<ActionMappings>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_CONFIG);
    if (saved) {
      try {
        return { ...DEFAULT_KEY_MAPPINGS, ...JSON.parse(saved) };
      } catch {
        // ignore invalid stored JSON
      }
    }
    return DEFAULT_KEY_MAPPINGS;
  });

  const [gamepadMappings] = useState<GamepadMappings>(() => {
    const saved = localStorage.getItem(STORAGE_GP_CONFIG);
    if (saved) {
      try {
        return { ...DEFAULT_GAMEPAD_MAPPINGS, ...JSON.parse(saved) };
      } catch {
        // ignore invalid stored JSON
      }
    }
    return DEFAULT_GAMEPAD_MAPPINGS;
  });

  const [settings, setSettings] = useState<GameSettingsState>(() => {
    const saved = localStorage.getItem(STORAGE_SETTINGS);
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as Partial<GameSettingsState>;
        return {
          ...DEFAULT_SETTINGS,
          ...parsed,
          perCharSkin: { ...DEFAULT_SETTINGS.perCharSkin, ...(parsed.perCharSkin || {}) },
          enabledCharacters: {
            ...DEFAULT_SETTINGS.enabledCharacters,
            ...(parsed.enabledCharacters || {}),
          },
          disabledCharSkins: {
            ...DEFAULT_SETTINGS.disabledCharSkins,
            ...(parsed.disabledCharSkins || {}),
          },
          disabledMapSkins: Array.isArray(parsed.disabledMapSkins)
            ? parsed.disabledMapSkins
            : DEFAULT_SETTINGS.disabledMapSkins,
          cheats: { ...DEFAULT_SETTINGS.cheats, ...(parsed.cheats || {}) },
          classicWeapons: { ...DEFAULT_SETTINGS.classicWeapons, ...(parsed.classicWeapons || {}) },
        };
      } catch {
        // ignore invalid stored JSON
      }
    }
    return DEFAULT_SETTINGS;
  });

  // Load extracted sprites & campaign XMLs
  useEffect(() => {
    void assets.ensureLoaded().then(() => {
      const effIf = settings.interfaceSkin < 0 ? settings.mapSkin : settings.interfaceSkin;
      assets.preloadInterfaceSkin(effIf);
      assets.preloadMapSkin(settings.mapSkin);
      setAssetsStatus(assets.getStatus());
    });
    const unsub = assets.subscribe(() => setAssetsStatus(assets.getStatus()));
    return unsub;
  }, []);

  useEffect(() => {
    if (!assets.isReady()) return;
    const effIf = settings.interfaceSkin < 0 ? settings.mapSkin : settings.interfaceSkin;
    assets.preloadInterfaceSkin(effIf);
    assets.preloadMapSkin(settings.mapSkin);
  }, [settings.interfaceSkin, settings.mapSkin, assetsStatus]);

  useEffect(() => {
    if (campaignId === 'custom') {
      const custom = loadCustomLevels();
      setCustomLevels(custom);
      setLevelMap(custom);
      setCampaignMissing(false);
      setSelectedLevelId((prev) => (custom.has(prev) ? prev : custom.keys().next().value || prev));
      return;
    }

    let cancelled = false;
    void loadCampaignLevels(campaignId)
      .then((loaded) => {
        if (cancelled) return;
        setCampaignMissing(false);
        setLevelMap(loaded);
        if (campaignId === 'smb') {
          if (loaded.has('1-1')) setTitleDemoLevel(loaded.get('1-1') || null);
          if (loaded.has('9-1')) setCharSelectLevel(loaded.get('9-1') || null);
        }
        setSelectedLevelId((prev) =>
          loaded.has(prev) && prev !== '9-1'
            ? prev
            : Array.from(loaded.keys()).find((k) => k !== '9-1') || prev
        );
      })
      .catch(() => {
        if (cancelled) return;
        setCampaignMissing(true);
        setLevelMap(new Map());
      });
    return () => {
      cancelled = true;
    };
  }, [campaignId]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_CONFIG, JSON.stringify(keyMappings));
  }, [keyMappings]);

  useEffect(() => {
    localStorage.setItem(STORAGE_GP_CONFIG, JSON.stringify(gamepadMappings));
  }, [gamepadMappings]);

  useEffect(() => {
    localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(settings));
    const vols = resolveEffectiveAudioVolumes(settings);
    soundManager.setVolumes(vols.sfx, vols.bgm);
    soundManager.setAudioOptions({
      sfxEnabled: settings.sfxEnabled,
      bgmEnabled: settings.bgmEnabled,
      coinSoundType: settings.coinSoundType,
      musicConsole: settings.musicConsole,
      musicSet: settings.musicSet,
      charId: selectedChar,
    });
  }, [settings, selectedChar]);

  useEffect(() => {
    saveStatProgress(statProgress);
  }, [statProgress]);

  useEffect(() => {
    if (hud.score > bestScore) {
      setBestScore(hud.score);
      localStorage.setItem(STORAGE_BEST_SCORE, String(hud.score));
    }
  }, [hud.score, bestScore]);

  useEffect(() => {
    const checkPads = () => {
      const active = getConnectedGamepads();
      if (active.length > 0 && selectedGamepadIndex === -1) {
        setSelectedGamepadIndex(active[0].index);
      } else if (active.length === 0) {
        setSelectedGamepadIndex(-1);
      }
    };
    checkPads();
    const t = setInterval(checkPads, 1500);
    return () => clearInterval(t);
  }, [selectedGamepadIndex]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else if (viewportRef.current?.requestFullscreen) {
      void viewportRef.current.requestFullscreen().catch(() => {});
    }
  }, []);

  const levelIds = useMemo(
    () => Array.from(levelMap.keys()).filter((id) => id !== '9-1'),
    [levelMap]
  );

  const currentLevel: ParsedLevel | null = useMemo(() => {
    if (playtestLevel) return playtestLevel;
    return levelMap.get(selectedLevelId) || levelMap.values().next().value || null;
  }, [playtestLevel, levelMap, selectedLevelId]);

  const nextLevelId = useMemo(() => {
    const idx = levelIds.indexOf(selectedLevelId);
    if (idx >= 0 && idx + 1 < levelIds.length) return levelIds[idx + 1];
    return null;
  }, [levelIds, selectedLevelId]);

  const isCharSelectBackdropRoute =
    route === 'char_select' ||
    route === 'disable_chars' ||
    route === 'disable_chars_for_skins' ||
    (route === 'options_char_skin' && optionsReturnTo !== 'pause_menu');

  const canvasMode: GameState['mode'] = useMemo(() => {
    if (workspace === 'editor') return 'editor';
    if (route === 'playing') return 'playing';
    if (route === 'level_clear' || route === 'dungeon_rescue') return 'level_clear';
    if (route === 'game_over') return 'game_over';
    if (
      route === 'time_up' ||
      route === 'pause_menu' ||
      (optionsReturnTo === 'pause_menu' &&
        (route.startsWith('options') || route === 'char_select' || route === 'level_select'))
    ) {
      return 'paused';
    }
    return 'title';
  }, [workspace, route, optionsReturnTo]);

  const activeCanvasLevel = useMemo(() => {
    if (canvasMode === 'title') {
      if (isCharSelectBackdropRoute && charSelectLevel) {
        return charSelectLevel;
      }
      if (titleDemoLevel) {
        return titleDemoLevel;
      }
    }
    return currentLevel;
  }, [canvasMode, isCharSelectBackdropRoute, charSelectLevel, titleDemoLevel, currentLevel]);

  const handleNavigate = useCallback(
    (next: ScreenRoute, optsReturn?: OptionsReturnTarget) => {
      if (optsReturn) setOptionsReturnTo(optsReturn);
      setRoute(next);
    },
    []
  );

  const persistSaveSnapshot = useCallback(
    (lvId: string, charId: CharacterId, score: number, coins: number, lives: number) => {
      const data: SavedRunData = {
        campaignId,
        levelId: lvId,
        character: charId,
        score,
        coins,
        lives: Math.max(1, lives),
        difficulty: settings.difficulty,
        gameMode: settings.gameMode,
        powerupMode: settings.powerupMode,
        mapSkin: settings.mapSkin,
        savedAt: new Date().toISOString(),
      };
      saveRunToStorage(data);
      setSavedRun(data);
    },
    [
      campaignId,
      settings.difficulty,
      settings.gameMode,
      settings.mapSkin,
      settings.powerupMode,
    ]
  );

  const recordStatsAndUnlocks = useCallback(
    (
      delta?: StatDelta,
      event?: Parameters<typeof applyStatDeltasAndEvaluateUnlocks>[2]
    ) => {
      const { next, newlyUnlocked } = applyStatDeltasAndEvaluateUnlocks(
        statProgressRef.current,
        delta,
        event
      );
      statProgressRef.current = next;
      setStatProgress(next);
      if (newlyUnlocked.length > 0) {
        const unlockMsgs = formatCheatUnlockMessages(newlyUnlocked, settings.cheatNotify).map(
          (message) => ({ message, isCheatUnlock: true })
        );
        const tutMsgs = consumeTutorialMessages('cheat', settings.tutorials, keyMappings).map(
          (message) => ({ message })
        );
        if (unlockMsgs.length > 0 || tutMsgs.length > 0) {
          pendingSystemMessagesRef.current.push(...unlockMsgs, ...tutMsgs);
        }
      }
    },
    [keyMappings, settings.cheatNotify, settings.tutorials]
  );

  const launchNewRun = useCallback(
    (
      charId: CharacterId,
      lvId = selectedLevelId,
      carry: { score: number; coins: number; lives: number } | null = null,
      skipPreLevel = false,
      preserveSurvival = false
    ) => {
      soundManager.unlock();
      if (settings.randomMapSkin) {
        setSettings((prev) => ({
          ...prev,
          mapSkin: Math.floor(Math.random() * MAP_SKIN_SETS.length),
        }));
      }
      if (!preserveSurvival) {
        setFallenChars([]);
        survivalResumeRef.current = false;
      }
      const startLives =
        settings.gameMode === 'survival'
          ? Math.max(1, carry?.lives ?? 1)
          : carry?.lives ?? settings.initialLivesCount ?? 3;
      setPlaytestLevel(null);
      setSelectedChar(charId);
      setSelectedLevelId(lvId);
      setInitialCarry(carry ?? { score: 0, coins: 0, lives: startLives });
      setResetToken((t) => t + 1);
      setOptionsReturnTo('start_menu');
      persistSaveSnapshot(lvId, charId, carry?.score ?? 0, carry?.coins ?? 0, startLives);
      setRoute(skipPreLevel ? 'playing' : 'pre_level');
    },
    [
      persistSaveSnapshot,
      selectedLevelId,
      settings.gameMode,
      settings.initialLivesCount,
      settings.randomMapSkin,
    ]
  );

  const handleLoadQuickSave = useCallback(() => {
    if (!savedRun) return;
    soundManager.unlock();
    setCampaignId(savedRun.campaignId);
    setSelectedLevelId(savedRun.levelId);
    setSelectedChar(savedRun.character);
    setSettings((prev) => ({
      ...prev,
      difficulty: savedRun.difficulty,
      gameMode: savedRun.gameMode,
      powerupMode: savedRun.powerupMode,
      mapSkin: savedRun.mapSkin,
    }));
    setInitialCarry({ score: savedRun.score, coins: savedRun.coins, lives: savedRun.lives });
    setResetToken((t) => t + 1);
    setOptionsReturnTo('start_menu');
    setRoute('pre_level');
  }, [savedRun]);

  const handleSaveRunFile = useCallback(() => {
    const snap: SavedRunData = {
      campaignId,
      levelId: selectedLevelId,
      character: selectedChar,
      score: hud.score,
      coins: hud.coins,
      lives: Math.max(1, hud.lives),
      difficulty: settings.difficulty,
      gameMode: settings.gameMode,
      powerupMode: settings.powerupMode,
      mapSkin: settings.mapSkin,
      savedAt: new Date().toISOString(),
    };
    saveRunToStorage(snap);
    setSavedRun(snap);
    try {
      const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `smbc-save-${snap.campaignId}-${snap.levelId}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // Fallback already persisted to localStorage
    }
  }, [
    campaignId,
    hud.coins,
    hud.lives,
    hud.score,
    selectedChar,
    selectedLevelId,
    settings.difficulty,
    settings.gameMode,
    settings.mapSkin,
    settings.powerupMode,
  ]);

  const handleImportSaveFile = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const parsed = JSON.parse(text) as Partial<SavedRunData>;
        if (!parsed.campaignId || !parsed.levelId || !parsed.character) {
          return;
        }
        const loaded: SavedRunData = {
          campaignId: parsed.campaignId,
          levelId: parsed.levelId,
          character: parsed.character,
          score: typeof parsed.score === 'number' ? parsed.score : 0,
          coins: typeof parsed.coins === 'number' ? parsed.coins : 0,
          lives: typeof parsed.lives === 'number' ? Math.max(1, parsed.lives) : 3,
          difficulty: parsed.difficulty || 'normal',
          gameMode: parsed.gameMode || 'standard',
          powerupMode: parsed.powerupMode || 'modern',
          mapSkin: typeof parsed.mapSkin === 'number' ? parsed.mapSkin : 0,
          savedAt: parsed.savedAt || new Date().toISOString(),
        };
        saveRunToStorage(loaded);
        setSavedRun(loaded);
        setCampaignId(loaded.campaignId);
        setSelectedLevelId(loaded.levelId);
        setSelectedChar(loaded.character);
        setSettings((prev) => ({
          ...prev,
          difficulty: loaded.difficulty,
          gameMode: loaded.gameMode,
          powerupMode: loaded.powerupMode,
          mapSkin: loaded.mapSkin,
        }));
        setInitialCarry({
          score: loaded.score,
          coins: loaded.coins,
          lives: loaded.lives,
        });
        setResetToken((t) => t + 1);
        setOptionsReturnTo('start_menu');
        setRoute('pre_level');
      } catch {
        // Ignore malformed upload
      }
    };
    reader.readAsText(file);
  }, []);

  const handleContinueNext = useCallback(() => {
    if (playtestLevel) {
      setPlaytestLevel(null);
      setWorkspace('editor');
      return;
    }
    if (nextLevelId) {
      soundManager.playSound('coin');
      const nextChar =
        settings.gameMode === 'random_char'
          ? pickRandomCharacter(selectedChar, settings)
          : selectedChar;
      if (settings.randomMapSkin) {
        setSettings((prev) => ({
          ...prev,
          mapSkin: Math.floor(Math.random() * MAP_SKIN_SETS.length),
        }));
      }
      setSelectedChar(nextChar);
      setSelectedLevelId(nextLevelId);
      setInitialCarry(null);
      setResetToken(0);
      persistSaveSnapshot(nextLevelId, nextChar, hud.score, hud.coins, hud.lives);
      setRoute('pre_level');
    } else {
      setRoute('title');
    }
  }, [
    hud.coins,
    hud.lives,
    hud.score,
    nextLevelId,
    persistSaveSnapshot,
    playtestLevel,
    selectedChar,
    settings,
  ]);

  // Auto-advance whenever dungeon_rescue transitions into level_clear
  useEffect(() => {
    if (route === 'level_clear') {
      handleContinueNext();
    }
  }, [route, handleContinueNext]);

  const isFinalCastleRescue = useMemo(() => {
    if (campaignId === 'smb' || campaignId === 'special') {
      return selectedLevelId === '8-4' || !nextLevelId;
    }
    if (campaignId === 'lostLevels') {
      return selectedLevelId === 'D-4' || !nextLevelId;
    }
    return !nextLevelId;
  }, [campaignId, selectedLevelId, nextLevelId]);

  const menuAppContext: As3MenuAppContext = useMemo(
    () => ({
      campaignId,
      levelIds,
      selectedLevelId,
      selectedChar,
      settings,
      keyMappings,
      statProgress,
      savedRun,
      optionsReturnTo,
      isPlaytestingEditor: Boolean(playtestLevel),
      isFullscreen,
      inActiveGameplayLevel: canvasMode === 'paused' || canvasMode === 'playing',
      playerLives: hud.lives,
      playerScore: hud.score,
      playerCoins: hud.coins,
      playerPowerTier: canvasMode === 'paused' || canvasMode === 'playing' ? hud.powerTier : settings.startWithMushroom ? 1 : 0,
      currentLevelTime: currentLevel?.time ?? 400,
      rescueCharId: selectedChar,
      rescueCharSkin: settings.perCharSkin[selectedChar] ?? 0,
      isFinalCastleRescue,
      fallenChars,
      onNavigate: handleNavigate,
      onUpdateSettings: setSettings,
      onUpdateKeys: setKeyMappings,
      onSelectCampaign: (camp) => {
        setCampaignId(camp);
        setSelectedLevelId('1-1');
      },
      onSelectLevel: setSelectedLevelId,
      onSelectCharacter: (cid) => {
        setSelectedChar(cid);
        if (optionsReturnTo === 'pause_menu') {
          setResetToken((t) => t + 1);
        }
      },
      onLaunchGame: (cid, skipPreLevel = false) => {
        if (survivalResumeRef.current) {
          survivalResumeRef.current = false;
          launchNewRun(
            cid,
            selectedLevelId,
            { score: hud.score, coins: hud.coins, lives: Math.max(1, hud.lives) },
            skipPreLevel,
            true
          );
        } else {
          launchNewRun(cid, selectedLevelId, null, skipPreLevel, false);
        }
      },
      onReviveSurvivalHero: (cid) => {
        setFallenChars((prev) => prev.filter((c) => c !== cid));
        setHud((prev) => ({ ...prev, lives: Math.max(1, prev.lives - 1) }));
        setInitialCarry((prev) =>
          prev ? { ...prev, lives: Math.max(1, prev.lives - 1) } : prev
        );
      },
      onGoToLevelSelectTarget: (camp, lvId) => {
        setCampaignId(camp);
        launchNewRun(
          selectedChar,
          lvId,
          {
            score: 0,
            coins: 0,
            lives: settings.gameMode === 'survival' ? 1 : settings.initialLivesCount ?? 3,
          },
          false,
          false
        );
      },
      onResumeGame: () => {
        soundManager.playSound('pause');
        setOptionsReturnTo('start_menu');
        setRoute('playing');
      },
      onSaveRunFile: handleSaveRunFile,
      onRequestLoadRunFile: () => {
        fileInputRef.current?.click();
      },
      onLoadQuickSave: handleLoadQuickSave,
      onContinueAfterGameOver: () => {
        setStatProgress((prev) => ({ ...prev, continuesUsed: prev.continuesUsed + 1 }));
        setFallenChars([]);
        survivalResumeRef.current = false;
        launchNewRun(selectedChar, selectedLevelId, {
          score: 0,
          coins: 0,
          lives: settings.gameMode === 'survival' ? 1 : settings.initialLivesCount ?? 3,
        });
      },
      onTimeUpExpired: () => {
        setRoute('pre_level');
      },
      onQuitToTitle: () => {
        if (!playtestLevel) {
          persistSaveSnapshot(selectedLevelId, selectedChar, hud.score, hud.coins, hud.lives);
        }
        setFallenChars([]);
        survivalResumeRef.current = false;
        setPlaytestLevel(null);
        setOptionsReturnTo('start_menu');
        setRoute('title');
      },
      onReturnToEditor: () => {
        setPlaytestLevel(null);
        setWorkspace('editor');
      },
      onToggleFullscreen: toggleFullscreen,
      onCreditsFinished: () => {
        if (
          campaignId === 'smb' ||
          campaignId === 'lostLevels' ||
          campaignId === 'special'
        ) {
          recordStatsAndUnlocks(undefined, {
            campaignBeaten: campaignId,
            beatDifficulty: settings.difficulty,
          });
        }
        setFallenChars([]);
        survivalResumeRef.current = false;
        setOptionsReturnTo('start_menu');
        setRoute('title');
      },
    }),
    [
      campaignId,
      levelIds,
      selectedLevelId,
      selectedChar,
      settings,
      keyMappings,
      statProgress,
      savedRun,
      optionsReturnTo,
      playtestLevel,
      isFullscreen,
      canvasMode,
      hud.lives,
      hud.score,
      hud.coins,
      hud.powerTier,
      isFinalCastleRescue,
      fallenChars,
      handleNavigate,
      launchNewRun,
      handleSaveRunFile,
      handleLoadQuickSave,
      persistSaveSnapshot,
      recordStatsAndUnlocks,
      toggleFullscreen,
    ]
  );

  if (workspace === 'editor') {
    return (
      <div className="min-h-screen bg-[#0B0D12] text-[#F4F6FA] flex flex-col font-sans selection:bg-[#D94814]">
        <main className="flex-1 w-full max-w-[1440px] mx-auto p-4 sm:p-6">
          <LevelEditor
            initialLevel={campaignId === 'custom' ? currentLevel : null}
            customLevels={customLevels}
            onSaveCustomLevel={(id, xml) => {
              saveCustomLevelXml(id, xml);
              const nextCustom = loadCustomLevels();
              setCustomLevels(nextCustom);
              if (campaignId === 'custom') setLevelMap(nextCustom);
            }}
            onDeleteCustomLevel={(id) => {
              deleteCustomLevel(id);
              const nextCustom = loadCustomLevels();
              setCustomLevels(nextCustom);
              if (campaignId === 'custom') setLevelMap(nextCustom);
            }}
            onPlaytestLevel={(parsed) => {
              setPlaytestLevel(parsed);
              setInitialCarry(null);
              setResetToken((t) => t + 1);
              setOptionsReturnTo('start_menu');
              setWorkspace('game');
              setRoute('playing');
            }}
            onClose={() => setWorkspace('game')}
          />
        </main>
      </div>
    );
  }

  return (
    <div
      ref={viewportRef}
      className="h-dvh w-screen bg-black text-[#F4F6FA] overflow-hidden relative flex flex-col font-sans selection:bg-[#D94814] select-none"
    >
      {/* Slim Top Workspace Bar (never overlaps the 16:15 TIME HUD) */}
      <header className="h-9 shrink-0 w-full bg-[#0B0D12] border-b border-white/10 px-3 flex items-center justify-end gap-1.5 z-30">
        <button
          type="button"
          onClick={() => {
            setPlaytestLevel(null);
            setWorkspace('editor');
          }}
          className="h-7 px-2.5 rounded bg-white/5 hover:bg-white/15 border border-white/15 text-white/90 hover:text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
        >
          Level Editor
        </button>
        <button
          type="button"
          onClick={() => setManualTouchOverride((prev) => !(prev ?? showTouchControls))}
          className="h-7 px-2.5 rounded bg-white/5 hover:bg-white/15 border border-white/15 text-white/90 hover:text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
        >
          {showTouchControls ? 'Hide Pad' : 'Touch Pad'}
        </button>
        <button
          type="button"
          onClick={toggleFullscreen}
          className="h-7 px-2.5 rounded bg-white/5 hover:bg-white/15 border border-white/15 text-white/90 hover:text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
        >
          {isFullscreen ? 'Exit Full' : 'Fullscreen'}
        </button>
      </header>

      {/* Centered Full-Height 16:15 Stage below workspace bar */}
      <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden">
        <main className="relative w-[min(100vw,calc((100dvh-2.25rem)*16/15))] h-[min(calc(100dvh-2.25rem),calc(100vw*15/16))] max-w-full max-h-full aspect-[16/15] bg-black overflow-hidden">
        <GameCanvas
          route={route}
          menuAppContext={menuAppContext}
          campaignId={canvasMode === 'title' ? 'smb' : campaignId}
          level={activeCanvasLevel}
          character={canvasMode === 'title' ? 'mario' : selectedChar}
          settings={settings}
          mode={canvasMode}
          keyMappings={keyMappings}
          gamepadMappings={gamepadMappings}
          selectedGamepadIndex={selectedGamepadIndex}
          resetToken={resetToken}
          initialCarry={initialCarry}
          isPlaytestingEditor={Boolean(playtestLevel)}
          suspendKeyboardCapture={false}
          virtualButtonsRef={virtualButtonsRef}
          pendingSystemMessagesRef={pendingSystemMessagesRef}
          onModeChange={(nextMode) => {
            if (nextMode === 'paused') {
              setOptionsReturnTo('pause_menu');
              setRoute('pause_menu');
            } else if (nextMode === 'playing') {
              setOptionsReturnTo('start_menu');
              setRoute('playing');
            }
          }}
          onHudSync={setHud}
          onStageClear={(score, coins, lives, _timeLeft, isCastleGoal) => {
            if (playtestLevel) {
              setPlaytestLevel(null);
              setWorkspace('editor');
              return;
            }
            recordStatsAndUnlocks(undefined, { stageCleared: true, isCastleGoal });
            if (isCastleGoal) {
              setFallenChars([]);
            }
            persistSaveSnapshot(selectedLevelId, selectedChar, score, coins, lives);
            if (isCastleGoal) {
              setRoute('dungeon_rescue');
            } else {
              setRoute('level_clear');
            }
          }}
          onTimeUp={() => {
            setRoute('time_up');
          }}
          onGameOver={() => setRoute('game_over')}
          onWarpLevel={(destLevelId, carry) => {
            if (levelMap.has(destLevelId)) {
              soundManager.playSound('pipe');
              setFallenChars([]);
              if (carry) {
                setHud((prev) => ({
                  ...prev,
                  score: carry.score,
                  coins: carry.coins,
                  lives: carry.lives,
                }));
                setInitialCarry(carry);
              }
              setSelectedLevelId(destLevelId);
              setResetToken(0);
            }
          }}
          onStatDelta={(delta) => recordStatsAndUnlocks(delta)}
          onSurvivalHeroFallen={(fallenCid, score, coins, lives = 1) => {
            const nextFallen = fallenChars.includes(fallenCid)
              ? fallenChars
              : [...fallenChars, fallenCid];
            setFallenChars(nextFallen);
            const aliveSurvivors = CHAR_ORDER.filter(
              (c) => (settings.enabledCharacters?.[c] ?? true) && !nextFallen.includes(c)
            );
            const nextLives = Math.max(1, lives);
            if (aliveSurvivors.length > 0) {
              survivalResumeRef.current = true;
              setHud((prev) => ({ ...prev, score, coins, lives: nextLives }));
              setInitialCarry({ score, coins, lives: nextLives });
              setOptionsReturnTo('start_menu');
              setRoute('char_select');
            } else {
              setRoute('game_over');
            }
          }}
        />

        <InGameMenus
          fileInputRef={fileInputRef}
          assetsStatus={assetsStatus}
          campaignMissing={campaignMissing}
          onImportSaveFile={handleImportSaveFile}
          onRetryAssets={() => {
            void assets.retryLoad();
            if (campaignId !== 'custom') {
              void loadCampaignLevels(campaignId)
                .then((loaded) => {
                  setCampaignMissing(false);
                  setLevelMap(loaded);
                })
                .catch(() => setCampaignMissing(true));
            }
          }}
        />
        </main>
      </div>

      <MobileTouchControls
        visible={showTouchControls}
        virtualButtonsRef={virtualButtonsRef}
      />
    </div>
  );
}
