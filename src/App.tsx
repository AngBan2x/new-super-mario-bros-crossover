/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import GameCanvas, { LiveRunHud } from './components/GameCanvas';
import InGameMenus from './components/InGameMenus';
import LevelEditor from './components/LevelEditor';
import {
  DEFAULT_SETTINGS,
  MAP_SKIN_SETS,
} from './data/catalog';
import { assets, AssetLoadStatus } from './engine/assets';
import {
  deleteCustomLevel,
  loadCampaignLevels,
  loadCustomLevels,
  saveCustomLevelXml,
} from './engine/levelData';
import {
  DEFAULT_GAMEPAD_MAPPINGS,
  DEFAULT_KEY_MAPPINGS,
  loadSavedRunFromStorage,
  OptionsReturnTarget,
  pickRandomCharacter,
  resolveEffectiveAudioVolumes,
  SavedRunData,
  saveRunToStorage,
  ScreenRoute,
} from './engine/menuState';
import {
  ActionMappings,
  CampaignId,
  CharacterId,
  GamepadMappings,
  GameSettingsState,
  GameState,
  HeroEntity,
  ParsedLevel,
} from './types';
import {
  createSurvivalState,
  consumeSurvivalSelection,
  markSurvivalCharacterDead,
  canContinueSurvival,
  openSurvivalRevivalGate,
  isSurvivalRevivalGateLevel,
  restoreLegacySurvivalState,
  restoreSurvivalState,
  getSurvivalContinueLevelId,
  getSurvivalFullyUpgradedCharacters,
  getSurvivalSelectableCharacters,
  clearPendingSurvivalUpgradePickups,
  strengthenSurvivalCharacter,
} from './engine/survival';
import type { SurvivalState } from './engine/survival';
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
  const [customLevels, setCustomLevels] = useState<Map<string, ParsedLevel>>(() => loadCustomLevels());
  const [selectedLevelId, setSelectedLevelId] = useState<string>('1-1');
  const [playtestLevel, setPlaytestLevel] = useState<ParsedLevel | null>(null);
  const [selectedChar, setSelectedChar] = useState<CharacterId>('mario');
  const [resetToken, setResetToken] = useState<number>(1);
  const [initialCarry, setInitialCarry] = useState<{ score: number; coins: number; lives: number } | null>(null);
  const [campaignCharacterStates, setCampaignCharacterStates] = useState<Partial<Record<CharacterId, Partial<HeroEntity>>>>({});
  const [survivalState, setSurvivalState] = useState<SurvivalState | null>(null);
  const [campaignContinuationPending, setCampaignContinuationPending] = useState(false);

  const [assetsStatus, setAssetsStatus] = useState<AssetLoadStatus>(assets.getStatus());
  const [campaignMissing, setCampaignMissing] = useState<boolean>(false);
  const [savedRun, setSavedRun] = useState<SavedRunData | null>(() => loadSavedRunFromStorage());
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const viewportRef = useRef<HTMLDivElement>(null);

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
      } catch {}
    }
    return DEFAULT_KEY_MAPPINGS;
  });

  const [gamepadMappings, setGamepadMappings] = useState<GamepadMappings>(() => {
    const saved = localStorage.getItem(STORAGE_GP_CONFIG);
    if (saved) {
      try {
        return { ...DEFAULT_GAMEPAD_MAPPINGS, ...JSON.parse(saved) };
      } catch {}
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
          cheats: { ...DEFAULT_SETTINGS.cheats, ...(parsed.cheats || {}) },
        };
      } catch {}
    }
    return DEFAULT_SETTINGS;
  });

  // Load extracted sprites & campaign XMLs
  useEffect(() => {
    void assets.ensureLoaded().then(() => setAssetsStatus(assets.getStatus()));
    const unsub = assets.subscribe(() => setAssetsStatus(assets.getStatus()));
    return unsub;
  }, []);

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
        if (campaignId === 'smb' && loaded.has('1-1')) {
          setTitleDemoLevel(loaded.get('1-1') || null);
        }
        setSelectedLevelId((prev) => (loaded.has(prev) ? prev : loaded.keys().next().value || prev));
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
  }, [settings]);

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

  const levelIds = useMemo(() => Array.from(levelMap.keys()), [levelMap]);
  const currentLevel: ParsedLevel | null = useMemo(() => {
    if (playtestLevel) return playtestLevel;
    return levelMap.get(selectedLevelId) || levelMap.values().next().value || null;
  }, [playtestLevel, levelMap, selectedLevelId]);

  const nextLevelId = useMemo(() => {
    const idx = levelIds.indexOf(selectedLevelId);
    if (idx >= 0 && idx + 1 < levelIds.length) return levelIds[idx + 1];
    return null;
  }, [levelIds, selectedLevelId]);

  const canvasMode: GameState['mode'] = useMemo(() => {
    if (workspace === 'editor') return 'editor';
    if (route === 'playing') return 'playing';
    if (route === 'level_clear') return 'level_clear';
    if (route === 'game_over') return 'game_over';
    if (
      route === 'pause_menu' ||
      (optionsReturnTo === 'pause_menu' &&
        (route.startsWith('options') || route === 'char_select' || route === 'level_select'))
    ) {
      return 'paused';
    }
    return 'title';
  }, [workspace, route, optionsReturnTo]);

  const activeCanvasLevel = useMemo(() => {
    if (canvasMode === 'title' && titleDemoLevel) return titleDemoLevel;
    return currentLevel;
  }, [canvasMode, titleDemoLevel, currentLevel]);

  const handleNavigate = useCallback(
    (next: ScreenRoute, optsReturn?: OptionsReturnTarget) => {
      if (optsReturn) setOptionsReturnTo(optsReturn);
      setRoute(next);
    },
    []
  );

  const persistSaveSnapshot = useCallback(
    (lvId: string, charId: CharacterId, score: number, coins: number, lives: number, characterStates = campaignCharacterStates, survivalSnapshot = survivalState) => {
      const data: SavedRunData = {
        campaignId,
        levelId: lvId,
        character: charId,
        score,
        coins,
        lives: settings.gameMode === 'survival' ? Math.max(0, lives) : Math.max(1, lives),
        difficulty: settings.difficulty,
        gameMode: settings.gameMode,
        powerupMode: settings.powerupMode,
        mapSkin: settings.mapSkin,
        characterStates,
        survivalState: survivalSnapshot ?? undefined,
        savedAt: new Date().toISOString(),
      };
      saveRunToStorage(data);
      setSavedRun(data);
    },
    [campaignCharacterStates, campaignId, settings.difficulty, settings.gameMode, settings.mapSkin, settings.powerupMode, survivalState]
  );

  const launchNewRun = useCallback(
    (charId: CharacterId, lvId = selectedLevelId, carry: { score: number; coins: number; lives: number } | null = null) => {
      soundManager.unlock();
      if (settings.randomMapSkin) {
        setSettings((prev) => ({
          ...prev,
          mapSkin: Math.floor(Math.random() * MAP_SKIN_SETS.length),
        }));
      }
      setPlaytestLevel(null);
      setSelectedChar(charId);
      setSelectedLevelId(lvId);
      const carryForStart = carry ?? (campaignContinuationPending ? initialCarry : null);
      const characterStatesForStart = campaignContinuationPending ? campaignCharacterStates : {};
      let nextSurvivalState: SurvivalState | null = null;
      let nextCarry = carryForStart;
      if (settings.gameMode === 'survival') {
        const baseState = campaignContinuationPending && survivalState ? survivalState : createSurvivalState();
        const currentLives = carryForStart?.lives ?? 5;
        const fullyUpgraded = getSurvivalFullyUpgradedCharacters(baseState, settings.powerupMode === 'classic');
        const revivalCandidates = getSurvivalSelectableCharacters(baseState, true, fullyUpgraded, true);
        const revivalMode = baseState.revivalAvailable && currentLives >= 1 && revivalCandidates.length > 0;
        const selection = consumeSurvivalSelection(
          baseState,
          charId,
          currentLives,
          revivalMode,
          fullyUpgraded,
          true,
          settings.cheats.infiniteLives,
        );
        if (!selection) return;
        nextSurvivalState = selection.state;
        if (selection.strengthen) {
          nextSurvivalState = strengthenSurvivalCharacter(nextSurvivalState, charId, {
            characterId: charId,
            canGetMushroom: charId !== 'bill',
            isMarioBase: charId === 'mario' || charId === 'luigi',
            classicPowerupMode: settings.powerupMode === 'classic',
          }).state;
        }
        nextCarry = { score: carryForStart?.score ?? 0, coins: carryForStart?.coins ?? 0, lives: selection.lives };
      }
      setSurvivalState(nextSurvivalState);
      setInitialCarry(nextCarry);
      if (!campaignContinuationPending) setCampaignCharacterStates({});
      setCampaignContinuationPending(false);
      setResetToken((t) => t + 1);
      setOptionsReturnTo('start_menu');
      persistSaveSnapshot(lvId, charId, nextCarry?.score ?? 0, nextCarry?.coins ?? 0, nextCarry?.lives ?? 5, characterStatesForStart, nextSurvivalState);
      setRoute('pre_level');
    },
    [campaignCharacterStates, campaignContinuationPending, initialCarry, persistSaveSnapshot, selectedLevelId, settings.cheats.infiniteLives, settings.gameMode, settings.powerupMode, settings.randomMapSkin, survivalState]
  );

  const handleLoadSavedGame = useCallback(() => {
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
    setCampaignCharacterStates(savedRun.characterStates ?? {});
    setSurvivalState(savedRun.gameMode === 'survival'
      ? savedRun.survivalState
        ? restoreSurvivalState(savedRun.survivalState, savedRun.character, savedRun.characterStates)
        : restoreLegacySurvivalState(savedRun.character, savedRun.characterStates)
      : null);
    setCampaignContinuationPending(false);
    setInitialCarry({ score: savedRun.score, coins: savedRun.coins, lives: savedRun.lives });
    setResetToken((t) => t + 1);
    setOptionsReturnTo('start_menu');
    setRoute('pre_level');
  }, [savedRun]);

  const handleContinueNext = useCallback(() => {
    if (playtestLevel) {
      setPlaytestLevel(null);
      setWorkspace('editor');
      return;
    }
    if (nextLevelId) {
      soundManager.playSound('coin');
      const nextSurvivalState = settings.gameMode === 'survival' && survivalState && isSurvivalRevivalGateLevel(selectedLevelId)
        ? openSurvivalRevivalGate(survivalState)
        : survivalState;
      if (settings.gameMode === 'survival') setSurvivalState(nextSurvivalState);
      if (settings.gameMode === 'standard' || settings.gameMode === 'survival') {
        setSelectedLevelId(nextLevelId);
        setInitialCarry({ score: hud.score, coins: hud.coins, lives: hud.lives });
        setCampaignContinuationPending(true);
        if (settings.gameMode === 'survival') {
          persistSaveSnapshot(nextLevelId, selectedChar, hud.score, hud.coins, hud.lives, campaignCharacterStates, nextSurvivalState);
        }
        setOptionsReturnTo('start_menu');
        setRoute('char_select');
        return;
      }
      const nextChar =
        settings.gameMode === 'random_char' ? pickRandomCharacter(selectedChar) : selectedChar;
      if (settings.randomMapSkin) {
        setSettings((prev) => ({
          ...prev,
          mapSkin: Math.floor(Math.random() * MAP_SKIN_SETS.length),
        }));
      }
      setSelectedChar(nextChar);
      setSelectedLevelId(nextLevelId);
      setInitialCarry(null);
      setResetToken(0); // keep running score/lives/powerup
      persistSaveSnapshot(nextLevelId, nextChar, hud.score, hud.coins, hud.lives, campaignCharacterStates, nextSurvivalState);
      setRoute('pre_level');
    } else {
      setRoute('level_select');
    }
  }, [
    hud.coins,
    hud.lives,
    hud.score,
    nextLevelId,
    persistSaveSnapshot,
    playtestLevel,
    selectedChar,
    campaignCharacterStates,
    survivalState,
    settings.gameMode,
    settings.randomMapSkin,
  ]);

  const logoUrl = assets.assetsManifest?.logo || '/assets/extracted/images/exploding_rabbit_logo.png';
  const titleLogoUrl =
    assets.assetsManifest?.titleLogo ||
    '/assets/extracted/images/title_logo.png';

  return (
    <div className="min-h-screen bg-[#0B0D12] text-[#F4F6FA] flex flex-col font-sans selection:bg-[#D94814]">
      {/* TOP BAR (Single-row 3-zone contract) */}
      <header className="bg-[#0B0D12] border-b border-[#272C3A] px-6 py-3 flex items-center justify-between gap-8 select-none">
        <button
          type="button"
          onClick={() => {
            setPlaytestLevel(null);
            setWorkspace('game');
            setOptionsReturnTo('start_menu');
            setRoute('title');
          }}
          className="text-sm font-arcade text-[#F5C451] tracking-wide whitespace-nowrap shrink-0 hover:text-white transition-colors"
        >
          Super Mario Bros. Crossover
        </button>

        <nav className="flex items-center gap-6 text-xs font-medium text-[#9BA3B4]">
          <button
            type="button"
            onClick={() => setWorkspace('game')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
              workspace === 'game' ? 'text-white underline underline-offset-4' : ''
            }`}
          >
            Game Screen
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaytestLevel(null);
              setWorkspace('editor');
            }}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
              workspace === 'editor' ? 'text-white underline underline-offset-4' : ''
            }`}
          >
            Level Editor
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={toggleFullscreen}
            className="px-4 py-1.5 bg-[#141720] hover:bg-[#1E2330] border border-[#3A4154] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          >
            {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          </button>
        </div>
      </header>

      {/* MAIN WORKSPACE */}
      {workspace === 'editor' ? (
        <main className="flex-1 w-full max-w-[1440px] mx-auto p-6">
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
      ) : (
        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div
            ref={viewportRef}
            className="w-full max-w-[min(82vh*16/15,720px)] aspect-[16/15] relative bg-black border-2 border-[#272C3A] shadow-2xl overflow-hidden"
          >
            <GameCanvas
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
              initialPlayerCarry={campaignCharacterStates[selectedChar]}
              initialSurvivalUpgradePickups={survivalState?.pendingUpgradePickups?.[selectedChar] ?? []}
              isPlaytestingEditor={Boolean(playtestLevel)}
              suspendKeyboardCapture={route !== 'playing'}
              onModeChange={(nextMode) => {
                if (nextMode === 'paused') setRoute('pause_menu');
                else if (nextMode === 'playing') setRoute('playing');
              }}
              onHudSync={setHud}
              onStageClear={(_score, _coins, _lives, _timeLeft, playerCarry) => {
                setHud((prev) => ({ ...prev, score: _score, coins: _coins, lives: _lives, timeLeft: _timeLeft }));
                let nextSurvivalState = settings.gameMode === 'survival' ? survivalState : null;
                if (nextSurvivalState && isSurvivalRevivalGateLevel(selectedLevelId)) {
                  nextSurvivalState = openSurvivalRevivalGate(nextSurvivalState);
                }
                if (nextSurvivalState) {
                  nextSurvivalState = clearPendingSurvivalUpgradePickups(nextSurvivalState, selectedChar);
                }
                if (settings.gameMode === 'survival') setSurvivalState(nextSurvivalState);
                if (!playtestLevel) {
                  const nextCharacterStates = { ...campaignCharacterStates, [selectedChar]: playerCarry };
                  setCampaignCharacterStates(nextCharacterStates);
                  persistSaveSnapshot(selectedLevelId, selectedChar, _score, _coins, _lives, nextCharacterStates, nextSurvivalState);
                }
                setRoute('level_clear');
              }}
              onGameOver={() => setRoute('game_over')}
              onRandomCharacterDeath={(deadCharacter, playerCarry, runStats) => {
                const nextCharacter = pickRandomCharacter(deadCharacter);
                const nextPlayerCarry = campaignCharacterStates[nextCharacter];
                const nextCharacterStates = { ...campaignCharacterStates, [deadCharacter]: playerCarry };
                setCampaignCharacterStates(nextCharacterStates);
                setSelectedChar(nextCharacter);
                persistSaveSnapshot(selectedLevelId, nextCharacter, runStats.score, runStats.coins, runStats.lives, nextCharacterStates);
                return { character: nextCharacter, playerCarry: nextPlayerCarry };
              }}
              onSurvivalCharacterDeath={(deadCharacter, playerCarry, runStats) => {
                if (!survivalState) {
                  setRoute('game_over');
                  return;
                }
                const nextSurvivalState = clearPendingSurvivalUpgradePickups(
                  markSurvivalCharacterDead(survivalState, deadCharacter),
                  deadCharacter,
                );
                const nextCharacterStates = { ...campaignCharacterStates, [deadCharacter]: playerCarry };
                setCampaignCharacterStates(nextCharacterStates);
                setSurvivalState(nextSurvivalState);
                setHud((prev) => ({ ...prev, ...runStats }));
                persistSaveSnapshot(selectedLevelId, deadCharacter, runStats.score, runStats.coins, runStats.lives, nextCharacterStates, nextSurvivalState);
                if (!canContinueSurvival(nextSurvivalState)) {
                  soundManager.playSound('gameOver');
                  setRoute('game_over');
                  return;
                }
                setInitialCarry(runStats);
                setCampaignContinuationPending(true);
                setOptionsReturnTo('start_menu');
                setRoute('char_select');
              }}
              onWarpLevel={(destLevelId, playerCarry, runStats) => {
                if (levelMap.has(destLevelId)) {
                  soundManager.playSound('pipe');
                  setSelectedLevelId(destLevelId);
                  if (settings.gameMode === 'survival' && survivalState && playerCarry && runStats) {
                    const nextSurvivalState = clearPendingSurvivalUpgradePickups(
                      openSurvivalRevivalGate(survivalState),
                      selectedChar,
                    );
                    const nextCharacterStates = { ...campaignCharacterStates, [selectedChar]: playerCarry };
                    setCampaignCharacterStates(nextCharacterStates);
                    setSurvivalState(nextSurvivalState);
                    setInitialCarry(runStats);
                    setCampaignContinuationPending(true);
                    setOptionsReturnTo('start_menu');
                    persistSaveSnapshot(destLevelId, selectedChar, runStats.score, runStats.coins, runStats.lives, nextCharacterStates, nextSurvivalState);
                    setRoute('char_select');
                    return;
                  }
                  setResetToken(0);
                }
              }}
            />

            {/* Bowser Boss Health Bar strictly inside game screen when active */}
            {hud.bowserHp !== null && hud.bowserMaxHp !== null && route === 'playing' && (
              <div className="absolute top-[42px] left-4 right-4 bg-[#1A0D10]/90 border border-[#4A1D24] px-3 py-1 flex items-center gap-2 z-10 pointer-events-none select-none">
                <span className="text-[10px] font-arcade text-[#E5484D]">BOWSER</span>
                <div className="flex-1 h-2 bg-[#0B0D12] border border-[#4A1D24]">
                  <div
                    className="h-full bg-[#E5484D] transition-all duration-150"
                    style={{ width: `${Math.max(0, (hud.bowserHp / hud.bowserMaxHp) * 100)}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono tabular-nums text-white">
                  {hud.bowserHp}/{hud.bowserMaxHp}
                </span>
              </div>
            )}

            <InGameMenus
              route={route}
              optionsReturnTo={optionsReturnTo}
              campaignId={campaignId}
              levelIds={levelIds}
              selectedLevelId={selectedLevelId}
              selectedChar={selectedChar}
              settings={settings}
              keyMappings={keyMappings}
              gamepadMappings={gamepadMappings}
              assetsStatus={assetsStatus}
              campaignMissing={campaignMissing}
              logoUrl={logoUrl}
              titleLogoUrl={titleLogoUrl}
              hud={hud}
              bestScore={bestScore}
              savedRun={savedRun}
              survivalState={survivalState}
              nextLevelId={nextLevelId}
              isPlaytestingEditor={Boolean(playtestLevel)}
              isFullscreen={isFullscreen}
              onNavigate={handleNavigate}
              onUpdateSettings={setSettings}
              onUpdateKeys={setKeyMappings}
              onUpdateGamepad={setGamepadMappings}
              onSelectCampaign={setCampaignId}
              onSelectLevel={setSelectedLevelId}
              onSelectCharacter={(cid) => {
                setSelectedChar(cid);
                if (optionsReturnTo === 'pause_menu') {
                  setResetToken((t) => t + 1);
                }
              }}
              onStartNewGame={(cid) => launchNewRun(cid, selectedLevelId, null)}
              onLoadSavedGame={handleLoadSavedGame}
              onResumeGame={() => {
                soundManager.playSound('pause');
                setOptionsReturnTo('start_menu');
                setRoute('playing');
              }}
              onRestartLevel={() => {
                setInitialCarry(null);
                setResetToken((t) => t + 1);
                setOptionsReturnTo('start_menu');
                setRoute('pre_level');
              }}
              onContinueNextLevel={handleContinueNext}
              onContinueAfterGameOver={() => launchNewRun(selectedChar, settings.gameMode === 'survival' ? getSurvivalContinueLevelId(selectedLevelId) : selectedLevelId, { score: 0, coins: 0, lives: 5 })}
              onQuitToTitle={() => {
                if (!playtestLevel) {
                  persistSaveSnapshot(selectedLevelId, selectedChar, hud.score, hud.coins, hud.lives);
                }
                setPlaytestLevel(null);
                setOptionsReturnTo('start_menu');
                setRoute('title');
              }}
              onReturnToEditor={() => {
                setPlaytestLevel(null);
                setWorkspace('editor');
              }}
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
              onToggleFullscreen={toggleFullscreen}
            />
          </div>
        </main>
      )}
    </div>
  );
}
