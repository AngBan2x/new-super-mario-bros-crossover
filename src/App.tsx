/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Edit3,
  Play,
  RotateCcw,
  Settings,
  Sliders,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import CharacterStats from './components/CharacterStats';
import GameCanvas, { LiveRunHud } from './components/GameCanvas';
import GamepadMapper from './components/GamepadMapper';
import LevelEditor from './components/LevelEditor';
import PixelSpritePreview from './components/PixelSpritePreview';
import {
  CAMPAIGN_LIST,
  CHAR_META,
  CHAR_ORDER,
  DEFAULT_SETTINGS,
  MAP_SKIN_SETS,
  SUBWEAPON_LABELS,
} from './data/catalog';
import { assets, AssetLoadStatus } from './engine/assets';
import {
  deleteCustomLevel,
  loadCampaignLevels,
  loadCustomLevels,
  saveCustomLevelXml,
} from './engine/levelData';
import {
  ActionMappings,
  CampaignId,
  CharacterId,
  Difficulty,
  GamepadMappings,
  GameSettingsState,
  GameState,
  ParsedLevel,
  SubWeaponId,
} from './types';
import { soundManager } from './utils/audio';
import { ConnectedGamepadInfo, getConnectedGamepads } from './utils/gamepad';

const STORAGE_KEY_CONFIG = 'smbc_key_mappings_v3';
const STORAGE_GP_CONFIG = 'smbc_gp_mappings_v3';
const STORAGE_SETTINGS = 'smbc_settings_v3';
const STORAGE_BEST_SCORE = 'smbc_best_score_v2';

type OverlayView =
  | 'none'
  | 'title'
  | 'heroes'
  | 'stages'
  | 'editor';

export default function App() {
  const [overlay, setOverlay] = useState<OverlayView>('title');
  const [mode, setMode] = useState<GameState['mode']>('title');
  const [campaignId, setCampaignId] = useState<CampaignId>('smb');
  const [levelMap, setLevelMap] = useState<Map<string, ParsedLevel>>(new Map());
  const [customLevels, setCustomLevels] = useState<Map<string, ParsedLevel>>(() => loadCustomLevels());
  const [selectedLevelId, setSelectedLevelId] = useState<string>('1-1');
  const [playtestLevel, setPlaytestLevel] = useState<ParsedLevel | null>(null);
  const [selectedChar, setSelectedChar] = useState<CharacterId>('mario');
  const [resetToken, setResetToken] = useState<number>(1);
  const [assetsStatus, setAssetsStatus] = useState<AssetLoadStatus>(assets.getStatus());
  const [campaignMissing, setCampaignMissing] = useState<boolean>(false);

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

  const [isRemappingOpen, setIsRemappingOpen] = useState(false);
  const [connectedControllers, setConnectedControllers] = useState<ConnectedGamepadInfo[]>([]);
  const [selectedGamepadIndex, setSelectedGamepadIndex] = useState(-1);

  const [keyMappings, setKeyMappings] = useState<ActionMappings>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_CONFIG);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {}
    }
    return {
      left: 'ArrowLeft',
      right: 'ArrowRight',
      up: 'ArrowUp',
      down: 'ArrowDown',
      jump: 'KeyX',
      attack: 'KeyZ',
      run: 'ShiftLeft',
      start: 'Enter',
      select: 'Tab',
    };
  });

  const [gamepadMappings, setGamepadMappings] = useState<GamepadMappings>(() => {
    const saved = localStorage.getItem(STORAGE_GP_CONFIG);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {}
    }
    return {
      left: 14,
      right: 15,
      up: 12,
      down: 13,
      jump: 0,
      attack: 2,
      run: 1,
      start: 9,
      select: 8,
    };
  });

  const [settings, setSettings] = useState<GameSettingsState>(() => {
    const saved = localStorage.getItem(STORAGE_SETTINGS);
    if (saved) {
      try {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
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
    soundManager.setVolumes(settings.sfxVolume, settings.bgmVolume);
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
      setConnectedControllers(active);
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

  const launchLevel = (charId: CharacterId, lvId: string, fresh = true) => {
    soundManager.unlock();
    soundManager.playSound('powerup');
    setPlaytestLevel(null);
    setSelectedChar(charId);
    setSelectedLevelId(lvId);
    if (fresh) setResetToken((t) => t + 1);
    setOverlay('none');
    setMode('playing');
  };

  const handleContinueNext = () => {
    if (playtestLevel) {
      setPlaytestLevel(null);
      setOverlay('editor');
      setMode('editor');
      return;
    }
    if (nextLevelId) {
      soundManager.playSound('coin');
      setSelectedLevelId(nextLevelId);
      setResetToken(0); // preserve carry score/lives/powerup
      setOverlay('none');
      setMode('playing');
    } else {
      setOverlay('stages');
      setMode('title');
    }
  };

  const activeCharSkin = settings.perCharSkin[selectedChar] ?? 0;

  return (
    <div className="min-h-screen bg-[#0B0D12] text-[#F4F6FA] flex flex-col font-sans selection:bg-[#D94814]">
      {/* TOP BAR */}
      <header className="bg-[#0B0D12] border-b border-[#272C3A] px-6 py-3 flex items-center justify-between gap-6 select-none">
        <button
          onClick={() => {
            setPlaytestLevel(null);
            setOverlay('title');
            setMode('title');
          }}
          className="text-sm font-arcade text-[#F5C451] tracking-wide whitespace-nowrap hover:text-white transition-colors"
        >
          Super Mario Bros. Crossover
        </button>

        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-[#9BA3B4]">
          <button
            onClick={() => {
              setOverlay('heroes');
              setMode('title');
            }}
            className={`hover:text-white transition-colors ${
              overlay === 'heroes' ? 'text-white underline underline-offset-4' : ''
            }`}
          >
            Heroes (10)
          </button>
          <button
            onClick={() => {
              setOverlay('stages');
              setMode('title');
            }}
            className={`hover:text-white transition-colors ${
              overlay === 'stages' ? 'text-white underline underline-offset-4' : ''
            }`}
          >
            Campaigns &amp; Stages
          </button>
          <button
            onClick={() => {
              setPlaytestLevel(null);
              setOverlay('editor');
              setMode('editor');
            }}
            className={`hover:text-white transition-colors flex items-center gap-1 ${
              overlay === 'editor' ? 'text-white underline underline-offset-4' : ''
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" /> Level Editor
          </button>
          <button
            onClick={() => setIsRemappingOpen(true)}
            className="hover:text-white transition-colors"
          >
            Controls
          </button>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {overlay === 'none' && (mode === 'playing' || mode === 'paused') ? (
            <button
              onClick={() => launchLevel(selectedChar, selectedLevelId, true)}
              className="px-4 py-1.5 bg-[#D94814] hover:bg-[#B83B0E] text-white text-xs font-semibold rounded transition-colors flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Restart
            </button>
          ) : (
            <button
              onClick={() => launchLevel(selectedChar, selectedLevelId, true)}
              className="px-4 py-1.5 bg-[#D94814] hover:bg-[#B83B0E] text-white text-xs font-semibold rounded transition-colors flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" /> Play {selectedLevelId}
            </button>
          )}
        </div>
      </header>

      {/* MAIN WORKSPACE */}
      {overlay === 'editor' ? (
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
              setOverlay('none');
              setResetToken((t) => t + 1);
              setMode('playing');
            }}
            onClose={() => {
              setOverlay('title');
              setMode('title');
            }}
          />
        </main>
      ) : (
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: Fighter Kit & Skins */}
          <section className="lg:col-span-3 space-y-4">
            <CharacterStats
              type={selectedChar}
              skinNum={activeCharSkin}
              mapSkin={settings.mapSkin}
              gameBoyFilter={settings.gameBoyFilter}
              onChangeSkin={(skinNum) =>
                setSettings((prev) => ({
                  ...prev,
                  perCharSkin: { ...prev.perCharSkin, [selectedChar]: skinNum },
                }))
              }
            />

            <div className="bg-[#141720] border border-[#272C3A] p-4 rounded-md text-xs text-[#9BA3B4] space-y-1.5 select-none">
              <div className="font-semibold text-[#F4F6FA]">Quick Tips</div>
              <p>
                <span className="font-mono text-[#F5C451]">{keyMappings.run}</span> runs or fires equipped sub-weapons;{' '}
                <span className="font-mono text-[#F5C451]">{keyMappings.select}</span> cycles sub-weapons;{' '}
                <span className="font-mono text-[#F5C451]">{keyMappings.start}</span> pauses.
              </p>
            </div>
          </section>

          {/* CENTER COLUMN: 512x480 Game Viewport */}
          <section className="lg:col-span-6 flex flex-col items-center">
            <div className="w-full max-w-[640px] bg-[#141720] border-2 border-[#272C3A] rounded-md overflow-hidden shadow-2xl flex flex-col">
              {/* Bowser Boss Strip */}
              {hud.bowserHp !== null && hud.bowserMaxHp !== null && mode === 'playing' && (
                <div className="bg-[#1A0D10] border-b border-[#4A1D24] px-4 py-1.5 flex items-center gap-3">
                  <span className="text-[10px] font-arcade text-[#E5484D]">BOWSER</span>
                  <div className="flex-1 h-2 bg-[#0B0D12] border border-[#4A1D24]">
                    <div
                      className="h-full bg-[#E5484D] transition-all duration-150"
                      style={{ width: `${Math.max(0, (hud.bowserHp / hud.bowserMaxHp) * 100)}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-mono tabular-nums">
                    {hud.bowserHp}/{hud.bowserMaxHp}
                  </span>
                </div>
              )}

              <div className="w-full aspect-[16/15] relative bg-black">
                <GameCanvas
                  campaignId={campaignId}
                  level={currentLevel}
                  character={selectedChar}
                  settings={settings}
                  mode={mode}
                  keyMappings={keyMappings}
                  gamepadMappings={gamepadMappings}
                  selectedGamepadIndex={selectedGamepadIndex}
                  resetToken={resetToken}
                  isPlaytestingEditor={Boolean(playtestLevel)}
                  onModeChange={setMode}
                  onHudSync={setHud}
                  onStageClear={() => setMode('level_clear')}
                  onGameOver={() => setMode('game_over')}
                  onWarpLevel={(destLevelId) => {
                    if (levelMap.has(destLevelId)) {
                      soundManager.playSound('pipe');
                      setSelectedLevelId(destLevelId);
                      setResetToken(0);
                    }
                  }}
                />

                {/* TITLE OVERLAY */}
                {overlay === 'title' && (
                  <div className="absolute inset-0 bg-[#0B0D12]/80 flex flex-col items-center justify-center p-6 text-center z-10">
                    <div className="bg-[#141720] border-2 border-[#D94814] p-6 max-w-md w-full rounded-md shadow-2xl">
                      <h1 className="text-base font-arcade text-[#F5C451] leading-relaxed mb-3">
                        SUPER MARIO BROS. CROSSOVER
                      </h1>
                      <p className="text-xs text-[#CBD2E0] leading-relaxed mb-4">
                        10 playable heroes, 17 visual skin packs, and 117 stages across SMB, The Lost Levels, and SMB Special.
                      </p>

                      {(assetsStatus === 'missing' || campaignMissing) && (
                        <div className="mb-4 p-3 bg-[#1E1418] border border-[#E5484D]/70 rounded text-left text-[11px] text-[#F4F6FA] space-y-1.5">
                          <div className="font-semibold text-[#F5C451]">
                            Game Assets Not Extracted Yet
                          </div>
                          <p className="text-[#CBD2E0] leading-relaxed">
                            Provide your own copy of SMBC (.swf, .exe, or .zip) and run the extractor before playing official campaigns:
                          </p>
                          <code className="block bg-[#0B0D12] border border-[#272C3A] px-2 py-1.5 rounded font-mono text-[10px] text-[#4ADE80] select-all overflow-x-auto whitespace-nowrap">
                            npm run extract -- /path/to/smbc.swf
                          </code>
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[10px] text-[#9BA3B4]">
                              Or test custom stages in the Editor.
                            </span>
                            <button
                              onClick={() => {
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
                              className="px-2.5 py-1 bg-[#1E2330] hover:bg-[#272D3E] border border-[#272C3A] rounded text-[10px] font-medium text-white"
                            >
                              Retry Check
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="space-y-2.5">
                        <button
                          onClick={() => launchLevel(selectedChar, selectedLevelId, true)}
                          disabled={!currentLevel && assetsStatus === 'loading'}
                          className="w-full py-2.5 px-4 bg-[#D94814] hover:bg-[#B83B0E] disabled:opacity-60 text-white font-semibold text-xs rounded transition-colors"
                        >
                          {assetsStatus === 'ready'
                            ? `Start ${CAMPAIGN_LIST.find((c) => c.id === campaignId)?.shortName} (${selectedLevelId})`
                            : assetsStatus === 'missing' || campaignMissing
                              ? currentLevel
                                ? `Play ${selectedLevelId} (Fallback Graphics)`
                                : 'Open Custom Editor or Retry'
                              : 'Loading Assets...'}
                        </button>
                        <div className="grid grid-cols-3 gap-2">
                          <button
                            onClick={() => setOverlay('heroes')}
                            className="py-2 px-2 bg-[#1E2330] hover:bg-[#272D3E] border border-[#272C3A] text-xs font-medium rounded"
                          >
                            10 Heroes
                          </button>
                          <button
                            onClick={() => setOverlay('stages')}
                            className="py-2 px-2 bg-[#1E2330] hover:bg-[#272D3E] border border-[#272C3A] text-xs font-medium rounded"
                          >
                            Campaigns
                          </button>
                          <button
                            onClick={() => {
                              setOverlay('editor');
                              setMode('editor');
                            }}
                            className="py-2 px-2 bg-[#1E2330] hover:bg-[#272D3E] border border-[#272C3A] text-xs font-medium rounded"
                          >
                            Editor
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 10-HERO SELECTION OVERLAY */}
                {overlay === 'heroes' && (
                  <div className="absolute inset-0 bg-[#0B0D12]/95 flex flex-col justify-between p-4 z-10 overflow-y-auto">
                    <div className="flex items-center justify-between pb-2 border-b border-[#272C3A]">
                      <h2 className="text-xs font-arcade text-[#F5C451]">Select Fighter</h2>
                      <button
                        onClick={() => setOverlay('stages')}
                        className="text-xs text-[#9BA3B4] hover:text-white"
                      >
                        Stages →
                      </button>
                    </div>

                    <div className="grid grid-cols-5 gap-2 my-auto py-3">
                      {CHAR_ORDER.map((cid) => {
                        const meta = CHAR_META[cid];
                        const active = selectedChar === cid;
                        return (
                          <button
                            key={cid}
                            onMouseEnter={() => setSelectedChar(cid)}
                            onClick={() => launchLevel(cid, selectedLevelId, true)}
                            className={`flex flex-col items-center p-2 rounded border transition-all ${
                              active
                                ? 'border-[#F5C451] bg-[#1E2330]'
                                : 'border-[#272C3A] bg-[#141720] hover:border-[#4A536B]'
                            }`}
                          >
                            <PixelSpritePreview
                              character={cid}
                              skinNum={settings.perCharSkin[cid] ?? 0}
                              mapSkin={settings.mapSkin}
                              gameBoyFilter={settings.gameBoyFilter}
                              size={40}
                              animate={active}
                            />
                            <span className="text-[11px] font-semibold text-white mt-1.5 truncate w-full text-center">
                              {meta.name}
                            </span>
                            <span className="text-[9px] text-[#9BA3B4] truncate w-full text-center">
                              {meta.consoleTag}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex justify-between items-center pt-2 border-t border-[#272C3A]">
                      <span className="text-xs text-[#CBD2E0]">
                        Selected: <strong className="text-[#F5C451]">{CHAR_META[selectedChar].name}</strong>
                      </span>
                      <button
                        onClick={() => launchLevel(selectedChar, selectedLevelId, true)}
                        className="px-4 py-1.5 bg-[#D94814] hover:bg-[#B83B0E] text-white text-xs font-semibold rounded"
                      >
                        Play {selectedLevelId}
                      </button>
                    </div>
                  </div>
                )}

                {/* CAMPAIGN & WORLD-STAGE PICKER */}
                {overlay === 'stages' && (
                  <div className="absolute inset-0 bg-[#0B0D12]/95 flex flex-col justify-between p-4 z-10 overflow-y-auto">
                    <div>
                      <div className="flex items-center justify-between pb-2 border-b border-[#272C3A]">
                        <h2 className="text-xs font-arcade text-[#F5C451]">Campaign &amp; Stage Select</h2>
                        <button
                          onClick={() => setOverlay('heroes')}
                          className="text-xs text-[#9BA3B4] hover:text-white"
                        >
                          ← Heroes
                        </button>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5 mt-3">
                        {CAMPAIGN_LIST.map((camp) => (
                          <button
                            key={camp.id}
                            onClick={() => setCampaignId(camp.id)}
                            className={`py-1.5 px-2 rounded border text-xs font-medium transition-colors ${
                              campaignId === camp.id
                                ? 'border-[#F5C451] bg-[#1E2330] text-[#F5C451]'
                                : 'border-[#272C3A] bg-[#141720] text-[#CBD2E0] hover:text-white'
                            }`}
                          >
                            {camp.shortName}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5 my-3 max-h-[260px] overflow-y-auto pr-1">
                      {levelIds.map((lvId) => (
                        <button
                          key={lvId}
                          onClick={() => launchLevel(selectedChar, lvId, true)}
                          className={`py-1.5 px-1 rounded border text-[11px] font-mono transition-colors ${
                            selectedLevelId === lvId
                              ? 'border-[#F5C451] bg-[#1E2330] text-[#F5C451]'
                              : 'border-[#272C3A] bg-[#141720] text-[#E2E8F0] hover:border-[#4A536B]'
                          }`}
                        >
                          {lvId}
                        </button>
                      ))}
                    </div>

                    <div className="flex justify-between items-center pt-2 border-t border-[#272C3A]">
                      <span className="text-[11px] text-[#9BA3B4]">
                        {CAMPAIGN_LIST.find((c) => c.id === campaignId)?.subtitle}
                      </span>
                      <button
                        onClick={() => launchLevel(selectedChar, selectedLevelId, true)}
                        className="px-4 py-1.5 bg-[#D94814] hover:bg-[#B83B0E] text-white text-xs font-semibold rounded"
                      >
                        Launch {selectedLevelId}
                      </button>
                    </div>
                  </div>
                )}

                {/* PAUSED */}
                {overlay === 'none' && mode === 'paused' && (
                  <div className="absolute inset-0 bg-[#0B0D12]/85 flex flex-col items-center justify-center p-6 z-10 text-center">
                    <h2 className="text-lg font-arcade text-[#F5C451] mb-2">PAUSED</h2>
                    <p className="text-xs text-[#9BA3B4] mb-5">
                      {CHAR_META[selectedChar].name} · Stage {hud.levelId} (Area {hud.areaId.toUpperCase()})
                    </p>
                    <div className="flex flex-wrap justify-center gap-2.5">
                      <button
                        onClick={() => setMode('playing')}
                        className="px-4 py-2 bg-[#D94814] hover:bg-[#B83B0E] text-white text-xs font-semibold rounded"
                      >
                        Resume
                      </button>
                      <button
                        onClick={() => launchLevel(selectedChar, selectedLevelId, true)}
                        className="px-4 py-2 bg-[#1E2330] border border-[#272C3A] text-white text-xs rounded"
                      >
                        Restart
                      </button>
                      <button
                        onClick={() => setOverlay('heroes')}
                        className="px-4 py-2 bg-[#1E2330] border border-[#272C3A] text-white text-xs rounded"
                      >
                        Switch Hero
                      </button>
                      {playtestLevel && (
                        <button
                          onClick={() => {
                            setPlaytestLevel(null);
                            setOverlay('editor');
                            setMode('editor');
                          }}
                          className="px-4 py-2 bg-[#1E2330] border border-[#272C3A] text-[#F5C451] text-xs rounded"
                        >
                          Back to Editor
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* COURSE CLEAR */}
                {overlay === 'none' && mode === 'level_clear' && (
                  <div className="absolute inset-0 bg-[#0B0D12]/90 flex flex-col items-center justify-center p-6 z-10 text-center">
                    <Trophy className="w-10 h-10 text-[#F5C451] mb-2" />
                    <h2 className="text-lg font-arcade text-[#F5C451] mb-1">COURSE CLEAR</h2>
                    <p className="text-xs text-[#4ADE80] mb-5">
                      {CHAR_META[selectedChar].name} cleared {hud.levelId}
                    </p>
                    <div className="bg-[#141720] border border-[#272C3A] rounded p-4 max-w-[260px] w-full mb-5 space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-[#9BA3B4]">Score</span>
                        <span className="font-mono tabular-nums">{hud.score}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#9BA3B4]">Coins</span>
                        <span className="font-mono tabular-nums text-[#F5C451]">x{hud.coins}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#9BA3B4]">Time Bonus</span>
                        <span className="font-mono tabular-nums">{hud.timeLeft}s</span>
                      </div>
                    </div>
                    <div className="flex gap-2.5">
                      <button
                        onClick={handleContinueNext}
                        className="px-5 py-2 bg-[#D94814] hover:bg-[#B83B0E] text-white text-xs font-semibold rounded"
                      >
                        {playtestLevel ? 'Return to Editor' : nextLevelId ? `Next: ${nextLevelId}` : 'All Stages'}
                      </button>
                      <button
                        onClick={() => setOverlay('stages')}
                        className="px-4 py-2 bg-[#1E2330] border border-[#272C3A] text-xs rounded"
                      >
                        Stage Select
                      </button>
                    </div>
                  </div>
                )}

                {/* GAME OVER */}
                {overlay === 'none' && mode === 'game_over' && (
                  <div className="absolute inset-0 bg-[#0B0D12]/95 flex flex-col items-center justify-center p-6 z-10 text-center">
                    <h2 className="text-xl font-arcade text-[#E5484D] mb-2">GAME OVER</h2>
                    <p className="text-xs text-[#9BA3B4] mb-5">
                      Score: {hud.score} · Best: {bestScore}
                    </p>
                    <div className="flex gap-2.5">
                      <button
                        onClick={() => launchLevel(selectedChar, selectedLevelId, true)}
                        className="px-5 py-2 bg-[#D94814] hover:bg-[#B83B0E] text-white text-xs font-semibold rounded"
                      >
                        Retry {selectedLevelId}
                      </button>
                      <button
                        onClick={() => setOverlay('heroes')}
                        className="px-4 py-2 bg-[#1E2330] border border-[#272C3A] text-xs rounded"
                      >
                        Switch Hero
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom Status Strip */}
              <div className="bg-[#0B0D12] border-t border-[#272C3A] px-4 py-2 flex justify-between items-center text-xs text-[#9BA3B4] select-none">
                <span>
                  {CAMPAIGN_LIST.find((c) => c.id === campaignId)?.shortName} · Stage {hud.levelId} ({hud.areaId.toUpperCase()})
                </span>
                <div className="flex items-center gap-4">
                  {hud.checkpointReached && <span className="text-[#4ADE80]">Checkpoint Active</span>}
                  <span className="text-[#F5C451] font-mono">
                    {SUBWEAPON_LABELS[hud.subWeapon as SubWeaponId] || 'Standard'}
                  </span>
                  <span className="font-mono tabular-nums">Best: {bestScore}</span>
                </div>
              </div>
            </div>
          </section>

          {/* RIGHT COLUMN: 17 Skin Packs, Difficulty, Display, Audio, Input */}
          <section className="lg:col-span-3 space-y-4">
            <div className="bg-[#141720] border border-[#272C3A] p-4 rounded-md space-y-4">
              <h3 className="text-xs font-semibold text-[#F4F6FA] pb-2.5 border-b border-[#272C3A] flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#F5C451]" /> Visual Skins &amp; Options
              </h3>

              {/* Map Skin Pack (All 17 AS3 packs) */}
              <div>
                <label className="text-xs text-[#9BA3B4] block mb-1.5">Map &amp; Theme Pack</label>
                <select
                  value={settings.mapSkin}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, mapSkin: parseInt(e.target.value, 10) }))
                  }
                  className="w-full text-xs bg-[#0B0D12] border border-[#272C3A] text-[#F4F6FA] p-2 rounded outline-none cursor-pointer"
                >
                  {MAP_SKIN_SETS.map((sk) => (
                    <option key={sk.skinNum} value={sk.skinNum}>
                      {sk.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Enemy Skin Override */}
              <div>
                <label className="text-xs text-[#9BA3B4] block mb-1.5">Enemy Graphics Pack</label>
                <select
                  value={settings.enemySkin}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, enemySkin: parseInt(e.target.value, 10) }))
                  }
                  className="w-full text-xs bg-[#0B0D12] border border-[#272C3A] text-[#F4F6FA] p-2 rounded outline-none cursor-pointer"
                >
                  <option value={-1}>Match Map Theme</option>
                  {MAP_SKIN_SETS.slice(0, 16).map((sk) => (
                    <option key={sk.skinNum} value={sk.skinNum}>
                      {sk.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Difficulty */}
              <div>
                <label className="text-xs text-[#9BA3B4] block mb-1.5">Difficulty</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => (
                    <button
                      key={d}
                      onClick={() => setSettings((prev) => ({ ...prev, difficulty: d }))}
                      className={`py-1.5 rounded border text-xs capitalize transition-colors ${
                        settings.difficulty === d
                          ? 'border-[#F5C451] bg-[#1E2330] text-[#F5C451]'
                          : 'border-[#272C3A] bg-[#0B0D12] text-[#9BA3B4] hover:text-white'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              {/* Display Filters */}
              <div className="pt-2 border-t border-[#272C3A] space-y-2.5">
                <label className="flex justify-between items-center cursor-pointer text-xs text-[#CBD2E0]">
                  <span>Game Boy 4-Shade Filter</span>
                  <input
                    type="checkbox"
                    checked={settings.gameBoyFilter}
                    onChange={() =>
                      setSettings((prev) => ({ ...prev, gameBoyFilter: !prev.gameBoyFilter }))
                    }
                    className="accent-[#D94814] w-4 h-4 cursor-pointer"
                  />
                </label>
                <label className="flex justify-between items-center cursor-pointer text-xs text-[#CBD2E0]">
                  <span>CRT Scanlines</span>
                  <input
                    type="checkbox"
                    checked={settings.crtScanlines}
                    onChange={() =>
                      setSettings((prev) => ({ ...prev, crtScanlines: !prev.crtScanlines }))
                    }
                    className="accent-[#D94814] w-4 h-4 cursor-pointer"
                  />
                </label>
              </div>

              {/* Audio Sliders */}
              <div className="pt-2 border-t border-[#272C3A] space-y-2.5">
                <div className="flex justify-between items-center text-xs text-[#CBD2E0]">
                  <span>SFX Volume</span>
                  <button
                    onClick={() =>
                      setSettings((prev) => ({
                        ...prev,
                        sfxVolume: prev.sfxVolume > 0 ? 0 : 0.75,
                      }))
                    }
                    aria-label="Toggle SFX mute"
                  >
                    {settings.sfxVolume > 0 ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5 text-[#E5484D]" />
                    )}
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.sfxVolume}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, sfxVolume: parseFloat(e.target.value) }))
                  }
                  className="w-full h-1.5 bg-[#0B0D12] rounded-lg accent-[#D94814] cursor-pointer"
                />

                <div className="flex justify-between items-center text-xs text-[#CBD2E0]">
                  <span>Music Volume</span>
                  <span className="font-mono text-[11px] text-[#9BA3B4]">
                    {Math.round(settings.bgmVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.bgmVolume}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, bgmVolume: parseFloat(e.target.value) }))
                  }
                  className="w-full h-1.5 bg-[#0B0D12] rounded-lg accent-[#D94814] cursor-pointer"
                />
              </div>
            </div>

            {/* Input Devices */}
            <div className="bg-[#141720] border border-[#272C3A] p-4 rounded-md space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#F4F6FA]">Input Devices</span>
                <span className="text-[#9BA3B4]">
                  {connectedControllers.length > 0 ? 'Gamepad Connected' : 'Keyboard'}
                </span>
              </div>
              {connectedControllers.length > 0 && (
                <select
                  value={selectedGamepadIndex}
                  onChange={(e) => setSelectedGamepadIndex(parseInt(e.target.value, 10))}
                  className="w-full text-xs bg-[#0B0D12] border border-[#272C3A] text-[#F4F6FA] p-2 rounded"
                >
                  {connectedControllers.map((gp) => (
                    <option key={gp.index} value={gp.index}>
                      Controller {gp.index + 1}
                    </option>
                  ))}
                </select>
              )}
              <button
                onClick={() => setIsRemappingOpen(true)}
                className="w-full py-2 px-4 bg-[#1E2330] hover:bg-[#272D3E] border border-[#272C3A] text-xs font-medium rounded flex items-center justify-center gap-2"
              >
                <Settings className="w-3.5 h-3.5 text-[#F5C451]" /> Remap Buttons
              </button>
            </div>
          </section>
        </main>
      )}

      {isRemappingOpen && (
        <GamepadMapper
          keyMappings={keyMappings}
          gamepadMappings={gamepadMappings}
          onUpdateKeys={setKeyMappings}
          onUpdateGamepad={setGamepadMappings}
          onClose={() => setIsRemappingOpen(false)}
        />
      )}

      <footer className="border-t border-[#272C3A] py-3 px-6 text-center text-xs text-[#9BA3B4] select-none">
        Super Mario Bros. Crossover · 10 Heroes · 3 Official Campaigns · 17 Visual Skin Packs
      </footer>
    </div>
  );
}
