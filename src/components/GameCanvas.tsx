/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef } from 'react';
import { CHAR_META, SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE, resolveAreaTheme } from '../data/catalog';
import {
  As3MenuAppContext,
  As3MenuRuntime,
  createInitialAs3MenuRuntime,
  enqueueGameplayMessages,
  getHighlightedCharSelectPreview,
  handleAs3MenuKeyDown,
  handleAs3MenuKeyUp,
  handleAs3MenuPointerDown,
  handleAs3MenuPointerMove,
  onAs3RouteChanged,
  QueuedGameplayMessage,
  renderAs3ScreenOrMenu,
  stepAs3MenuTimers,
} from '../engine/as3Menus';
import { consumeTutorialMessages } from '../engine/tutorials';
import { assets } from '../engine/assets';
import { captureInput, EMPTY_INPUT, InputSnapshot, isJustPressed } from '../engine/input';
import { buildGameStateFromParsedLevel } from '../engine/levels';
import { resolveEffectiveAudioVolumes, ScreenRoute } from '../engine/menuState';
import { resolveActivePlayingBgmTrack } from '../engine/physics';
import { renderGame } from '../engine/renderer';
import { updateGameState, updateLevelClearPresentation } from '../engine/state';
import { initializeHeroUpgrades } from '../engine/upgrades';
import {
  createTitleDemoRuntime,
  stepTitleDemoSimulation,
  TitleDemoRuntime,
} from '../engine/titleDemo';
import {
  ActionMappings,
  CampaignId,
  CharacterId,
  GamepadMappings,
  GameSettingsState,
  GameState,
  HeroEntity,
  ParsedLevel,
  StatDelta,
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
  powerTier: 0 | 1 | 2;
  checkpointReached: boolean;
  bowserHp: number | null;
  bowserMaxHp: number | null;
}

interface GameCanvasProps {
  route: ScreenRoute;
  menuAppContext: As3MenuAppContext;
  campaignId: CampaignId;
  level: ParsedLevel | null;
  character: CharacterId;
  settings: GameSettingsState;
  mode: GameState['mode'];
  keyMappings: ActionMappings;
  gamepadMappings: GamepadMappings;
  selectedGamepadIndex: number;
  resetToken: number;
  initialCarry?: { score: number; coins: number; lives: number; player?: Partial<HeroEntity> } | null;
  isPlaytestingEditor?: boolean;
  suspendKeyboardCapture?: boolean;
  virtualButtonsRef?: React.MutableRefObject<Partial<InputSnapshot>>;
  pendingSystemMessagesRef?: React.MutableRefObject<QueuedGameplayMessage[]>;
  onModeChange: (next: GameState['mode']) => void;
  onHudSync: (hud: LiveRunHud) => void;
  onStageClear: (
    score: number,
    coins: number,
    lives: number,
    timeLeft: number,
    isCastleGoal: boolean
  ) => void;
  onTimeUp: () => void;
  onGameOver: (score: number) => void;
  onWarpLevel?: (
    destLevelId: string,
    carry?: {
      score: number;
      coins: number;
      lives: number;
      player?: Partial<HeroEntity>;
    }
  ) => void;
  onStatDelta?: (delta: StatDelta) => void;
  onSurvivalHeroFallen?: (charId: CharacterId, score: number, coins: number, lives?: number) => void;
}

const BLACK_ONLY_ROUTES = new Set<ScreenRoute>([
  'boot_logo',
  'disclaimer',
  'pre_level',
  'time_up',
  'game_over',
  'credits',
]);

function findGroundYAt(state: GameState, worldX: number): number {
  const col = Math.max(1, Math.min(state.cols - 2, Math.floor(worldX / TILE_SIZE)));
  for (let r = 2; r < state.rows; r++) {
    const t = state.tiles[r]?.[col];
    if (t && t.kind !== 'empty') {
      return r * TILE_SIZE;
    }
  }
  return state.worldHeight - TILE_SIZE * 2;
}

function buildTitleDemoGameState(
  level: ParsedLevel,
  settings: GameSettingsState
): { state: GameState; runtime: TitleDemoRuntime } {
  const titleSettings: GameSettingsState = {
    ...settings,
    difficulty: 'normal',
    mapDifficulty: 'normal',
    goombaReplacementType: 'goomba',
    piranhaSpawnType: 'some',
    enemySpeed: 'normal',
    startWithMushroom: false,
    cheats: {
      ...settings.cheats,
      allHammerBros: false,
      evilHammerBros: false,
      allGroundIsBricks: false,
      alwaysBreakBricks: false,
    },
  };
  const state = buildGameStateFromParsedLevel({
    campaignId: 'smb',
    level,
    areaId: level.mainArea || 'a',
    charId: 'mario',
    settings: titleSettings,
    carryScore: 0,
    carryCoins: 0,
    carryLives: 3,
    isPlaytestingEditor: false,
  });
  state.mode = 'title';
  const runtime = createTitleDemoRuntime(state, settings);
  return { state, runtime };
}

function stepCharSelectRoom(
  state: GameState,
  rt: As3MenuRuntime,
  route: ScreenRoute,
  appCtx: As3MenuAppContext,
  settings: GameSettingsState,
  dt: number
): void {
  state.elapsedTime += Math.min(dt, 0.04);
  state.attractHeroes = [];
  state.cameraX = 0;

  const preview = getHighlightedCharSelectPreview(rt, route, appCtx);
  const p = state.player;
  p.invulnTimer = 0;
  p.dead = false;
  p.crouching = false;
  p.morphBall = false;
  p.climbingVine = false;
  p.wallClinging = false;
  p.attackTimer = 0;
  p.shootAnimTimer = 0;
  p.slideTimer = 0;
  p.chargeTimer = 0;
  p.jumpSpinTimer = 0;
  p.transitionTimer = 0;
  p.transitionDuration = 0;
  p.transitionKind = undefined;
  p.liftingPickupKind = undefined;
  p.charSelPose = undefined;
  p.charSelFallen = false;
  p.charSelJason = undefined;

  if (!preview.visible) {
    p.x = -240;
    return;
  }

  const switched = p.type !== preview.charId || p.x < 0;
  if (switched) {
    const meta = CHAR_META[preview.charId];
    p.type = preview.charId;
    p.width = meta.baseWidth;
    p.height = settings.startWithMushroom ? meta.tallHeight : meta.baseHeight;
    p.powerTier = settings.startWithMushroom ? 1 : 0;
    p.upgrades = [];
    initializeHeroUpgrades(p);
    p.x = 64;
    p.y = findGroundYAt(state, 64);
    p.vx = 90;
    p.vy = 0;
    p.onGround = true;
    p.facing = 1;
    state.pickups = [];
    state.projectiles = [];
    state.effects = [];
  }

  p.skinNum =
    route === 'options_char_skin'
      ? Math.max(0, appCtx.settings.perCharSkin[preview.charId] ?? 0)
      : settings.perCharSkin[preview.charId] ?? 0;

  const targetX = 256;
  const groundY = findGroundYAt(state, targetX);

  if (preview.celebrating) {
    const t = preview.celebrateElapsedMs / 1000;
    p.facing = 1;
    p.x = targetX;
    if (p.type === 'mario') {
      const jumpPeak = Math.max(0, Math.sin(Math.min(1, t / 0.42) * Math.PI));
      p.y = groundY - jumpPeak * 58;
      p.vy = t < 0.21 ? -220 : t < 0.42 ? 220 : 0;
      p.onGround = t >= 0.42;
      p.walkFrame = t > 0.55 ? Math.floor(state.elapsedTime * 10) % 4 : 0;
    } else if (p.type === 'luigi') {
      const jumpPeak = Math.max(0, Math.sin(Math.min(1, t / 0.65) * Math.PI));
      p.y = groundY - jumpPeak * 64;
      p.vy = t < 0.32 ? -220 : t < 0.65 ? 220 : 0;
      p.onGround = t >= 0.65;
      p.powerTier = 2;
      p.subWeapon = 'fire_flower';
      p.shootAnimTimer = t > 0.2 && t < 0.8 ? 0.2 : 0;
      p.x = targetX + Math.min(72, t * 72);
      p.walkFrame = Math.floor(state.elapsedTime * 10) % 4;
    } else if (p.type === 'link') {
      p.y = groundY;
      p.vx = 0;
      p.onGround = true;
      p.charSelPose = 'raiseArms';
      p.liftingPickupKind = 'UPG_magicSword';
    } else if (p.type === 'samus') {
      p.vx = 0;
      p.onGround = true;
      p.charSelPose = t > 0.25 ? 'standFront' : 'stand';
      p.y = groundY + Math.max(0, t - 0.35) * 60;
    } else if (p.type === 'megaman') {
      p.vx = 0;
      p.onGround = t < 0.65;
      if (t < 0.65) {
        p.y = groundY;
        p.chargeTimer = 0.7;
        p.charSelPose = t > 0.45 ? 'teleportStart' : 'stand';
      } else {
        p.charSelPose = 'teleportEnd';
        p.y = groundY - (t - 0.65) * 520;
      }
    } else if (p.type === 'bass') {
      if (t < 0.5) {
        p.slideTimer = 0.2;
        p.onGround = true;
        p.y = groundY;
        p.x = targetX + t * 90;
      } else {
        const airT = Math.min(1, (t - 0.5) / 0.85);
        p.x = targetX + 45 + airT * 48;
        p.y = groundY - Math.sin(airT * Math.PI) * 86;
        p.onGround = false;
        p.jumpSpinTimer = 0.4;
      }
    } else if (p.type === 'simon') {
      p.y = groundY;
      p.onGround = true;
      p.vx = 0;
      if (t < 0.85) {
        p.crouching = t > 0.4;
        p.attackTimer = 0.2 - ((t * 0.42) % 0.2);
      } else {
        p.attackTimer = 0;
      }
    } else if (p.type === 'bill') {
      p.y = groundY;
      p.onGround = true;
      p.vx = 0;
      p.charSelPose = Math.floor(t * 36) % 2 === 0 ? 'electrocuteStart' : 'electrocuteEnd';
      p.transitionTimer = 0.5;
      p.transitionDuration = 0.5;
      p.transitionKind = 'bill_electrocute';
    } else if (p.type === 'ryu') {
      p.x = targetX + 18;
      if (t < 0.35) {
        const k = t / 0.35;
        p.y = groundY - k * 48;
        p.onGround = false;
        p.jumpSpinTimer = 0.3;
      } else {
        p.wallClinging = true;
        p.onGround = false;
        p.vy = -120;
        p.y = groundY - 48 - Math.max(0, t - 0.35) * 140;
      }
    } else if (p.type === 'sophia') {
      p.y = groundY;
      p.onGround = true;
      p.vx = 0;
      p.charSelPose = 'open';
      const jT = Math.min(1, t / 0.9);
      p.charSelJason = {
        x: p.x + jT * 10,
        y: p.y - 20 - Math.sin(jT * Math.PI) * 44,
        vy: 0,
      };
    }
    return;
  }

  if (preview.highlightFallen) {
    p.x = targetX;
    p.y = preview.charId === 'sophia' ? groundY - 8 : groundY;
    p.vx = 0;
    p.vy = 0;
    p.onGround = true;
    p.facing = 1;
    p.walkFrame = 0;
    p.charSelFallen = true;
    const fallenPoseMap: Record<CharacterId, string> = {
      mario: 'die_1',
      luigi: 'die_1',
      megaman: 'takeDamage',
      bass: 'takeDamage',
      ryu: 'takeDamage',
      simon: 'dieEnd',
      bill: 'dieEnd',
      link: 'dieDwn',
      samus: 'crouch',
      sophia: 'open',
    };
    p.charSelPose = fallenPoseMap[preview.charId];
    return;
  }

  // AS3 CharacterSelect.as continuous treadmill at center stage
  p.vx = 90;
  p.facing = 1;
  p.onGround = true;
  p.y = groundY;
  p.walkFrame = Math.floor(state.elapsedTime * 10) % 4;
  if (p.x < targetX) {
    p.x = Math.min(targetX, p.x + 90 * dt);
  } else {
    p.x = targetX;
  }
}

export default function GameCanvas({
  route,
  menuAppContext,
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
  virtualButtonsRef,
  pendingSystemMessagesRef,
  onModeChange,
  onHudSync,
  onStageClear,
  onTimeUp,
  onGameOver,
  onWarpLevel,
  onStatDelta,
  onSurvivalHeroFallen,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<GameState | null>(null);
  const titleDemoRuntimeRef = useRef<TitleDemoRuntime | null>(null);
  const keysPressedRef = useRef<Record<string, boolean>>({});
  const prevInputRef = useRef<InputSnapshot>(EMPTY_INPUT);
  const as3MenuRuntimeRef = useRef<As3MenuRuntime>(createInitialAs3MenuRuntime());
  const prevRouteRef = useRef<ScreenRoute | null>(null);

  const callbacksRef = useRef({
    onModeChange,
    onHudSync,
    onStageClear,
    onTimeUp,
    onGameOver,
    onWarpLevel,
    onStatDelta,
    onSurvivalHeroFallen,
  });
  callbacksRef.current = {
    onModeChange,
    onHudSync,
    onStageClear,
    onTimeUp,
    onGameOver,
    onWarpLevel,
    onStatDelta,
    onSurvivalHeroFallen,
  };

  const routeRef = useRef(route);
  routeRef.current = route;

  const menuCtxRef = useRef(menuAppContext);
  menuCtxRef.current = menuAppContext;

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const keyMapRef = useRef(keyMappings);
  keyMapRef.current = keyMappings;

  const modeRef = useRef(mode);
  modeRef.current = mode;

  const suspendRef = useRef(suspendKeyboardCapture);
  suspendRef.current = suspendKeyboardCapture;

  const virtualButtonsPropRef = useRef(virtualButtonsRef);
  virtualButtonsPropRef.current = virtualButtonsRef;

  const pendingSysMsgsPropRef = useRef(pendingSystemMessagesRef);
  pendingSysMsgsPropRef.current = pendingSystemMessagesRef;

  // Notify AS3 menu runtime whenever route changes
  useEffect(() => {
    if (prevRouteRef.current !== route) {
      prevRouteRef.current = route;
      onAs3RouteChanged(as3MenuRuntimeRef.current, route, menuCtxRef.current, performance.now());
    }
    if (
      route === 'boot_logo' ||
      route === 'disclaimer' ||
      route === 'title' ||
      route === 'char_select' ||
      route === 'disable_chars' ||
      route === 'disable_chars_for_skins' ||
      route === 'disable_skins'
    ) {
      assets.preloadAllBaseCharacterSheets();
    }
  }, [route]);

  // Preload all active map, enemy, interface, and character skins when settings change
  useEffect(() => {
    const effIface = settings.interfaceSkin < 0 ? settings.mapSkin : settings.interfaceSkin;
    const effEnemy = settings.enemySkin < 0 ? settings.mapSkin : settings.enemySkin;
    void assets.preloadActiveSkins({
      charId: character,
      charSkin: settings.perCharSkin[character] ?? 0,
      mapSkin: settings.mapSkin,
      enemySkin: effEnemy,
      interfaceSkin: effIface,
    });
  }, [settings.interfaceSkin, settings.enemySkin, settings.mapSkin, settings.perCharSkin, character]);

  // Global keyboard listener for both AS3 menus and active gameplay
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if (
        ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)
      ) {
        e.preventDefault();
      }

      const activeRoute = routeRef.current;
      const rt = as3MenuRuntimeRef.current;
      if (activeRoute !== 'editor' && (activeRoute !== 'playing' || rt.modal)) {
        if (suspendRef.current) return;
        const km = keyMapRef.current;
        const allowRepeat =
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'ArrowLeft' ||
          e.code === 'ArrowRight' ||
          e.code === km.up ||
          e.code === km.down ||
          e.code === km.left ||
          e.code === km.right ||
          activeRoute === 'credits';
        if (e.repeat && !allowRepeat) return;
        const handled = handleAs3MenuKeyDown(
          rt,
          activeRoute,
          e.code,
          menuCtxRef.current,
          performance.now()
        );
        if (handled) {
          e.preventDefault();
        }
        return;
      }

      if (suspendRef.current) return;
      keysPressedRef.current[e.code] = true;
    };

    const up = (e: KeyboardEvent) => {
      keysPressedRef.current[e.code] = false;
      const activeRoute = routeRef.current;
      if (activeRoute !== 'playing' && activeRoute !== 'editor') {
        handleAs3MenuKeyUp(as3MenuRuntimeRef.current, e.code, menuCtxRef.current);
      }
    };

    const clearPressedKeys = () => {
      keysPressedRef.current = {};
      prevInputRef.current = EMPTY_INPUT;
      as3MenuRuntimeRef.current.fastForwardKeyDown = false;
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

  const wantTitleDemo =
    mode === 'title' &&
    !BLACK_ONLY_ROUTES.has(route) &&
    route !== 'char_select' &&
    route !== 'disable_chars' &&
    route !== 'disable_chars_for_skins' &&
    route !== 'options_char_skin' &&
    level?.id === '1-1';

  // Build / rebuild level when level, character, resetToken, or title-demo mode changes
  useEffect(() => {
    void assets.ensureLoaded();
    if (!level) return;

    const prevState = stateRef.current;
    const isSameCampaignContinue =
      prevState &&
      resetToken === 0 &&
      prevState.campaignId === campaignId &&
      level.id !== '9-1';

    const carryScore = isSameCampaignContinue ? prevState.score : (initialCarry?.score ?? 0);
    const carryCoins = isSameCampaignContinue ? prevState.coins : (initialCarry?.coins ?? 0);
    const carryLives = isSameCampaignContinue
      ? prevState.lives
      : (initialCarry?.lives ?? settingsRef.current.initialLivesCount ?? 3);

    if (wantTitleDemo) {
      const { state: titleState, runtime: titleRt } = buildTitleDemoGameState(
        level,
        settingsRef.current
      );
      stateRef.current = titleState;
      titleDemoRuntimeRef.current = titleRt;
      return;
    }

    titleDemoRuntimeRef.current = null;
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
              upgradeTier: prevState.player.upgradeTier,
              availableUpgrades: prevState.player.availableUpgrades,
              viewedUpgrades: prevState.player.viewedUpgrades,
              storedUpgrades: prevState.player.storedUpgrades,
              storedViewedUpgrades: prevState.player.storedViewedUpgrades,
              storedUpgradeTier: prevState.player.storedUpgradeTier,
              sophiaViewedUpgrades: prevState.player.sophiaViewedUpgrades,
              doubleShotLevel: prevState.player.doubleShotLevel,
              rapidLevel: prevState.player.rapidLevel,
              maxAmmo: prevState.player.maxAmmo,
            }
          : initialCarry?.player,
      isPlaytestingEditor,
    });

    built.mode = modeRef.current;
    built.attractHeroes = [];
    stateRef.current = built;

    if (modeRef.current === 'playing') {
      const vols = resolveEffectiveAudioVolumes(settingsRef.current);
      soundManager.setVolumes(vols.sfx, vols.bgm);
      soundManager.setAudioOptions({
        sfxEnabled: settingsRef.current.sfxEnabled,
        bgmEnabled: settingsRef.current.bgmEnabled,
        coinSoundType: settingsRef.current.coinSoundType,
        musicConsole: settingsRef.current.musicConsole,
        musicSet: settingsRef.current.musicSet,
        charId: character,
        charSkin: settingsRef.current.perCharSkin[character] ?? 0,
      });
      const resolvedTheme = resolveAreaTheme(
        built.levelId,
        built.areaId,
        built.areaType,
        settingsRef.current.mapSkin,
        campaignId
      );
      soundManager.setMusicContext({
        mapSkin: settingsRef.current.mapSkin,
        themeNum: resolvedTheme.themeNum,
        setNum: resolvedTheme.setNum,
        musicType: resolvedTheme.musicType,
        charId: character,
        charSkin: settingsRef.current.perCharSkin[character] ?? 0,
      });
      if (!built.player.dead && !built.player.goalState) {
        soundManager.setBgm(built.areaType, built.hurryUp);
      }
      if (settingsRef.current.tutorials && level.id !== '9-1') {
        const startMsgs = [
          ...consumeTutorialMessages('firstCharacterStart', true, keyMapRef.current),
          ...consumeTutorialMessages(`${character}Start`, true, keyMapRef.current),
        ];
        if (startMsgs.length > 0) {
          enqueueGameplayMessages(as3MenuRuntimeRef.current, startMsgs, performance.now());
        }
      }
    }
  }, [campaignId, level, character, resetToken, isPlaytestingEditor, initialCarry, wantTitleDemo]);

  // Sync skin / mode / cheat / audio setting changes into running GameState without resetting level progress
  useEffect(() => {
    const st = stateRef.current;
    if (!st) return;
    st.mode = mode;
    if (!wantTitleDemo) {
      titleDemoRuntimeRef.current = null;
      if (st.attractHeroes && st.attractHeroes.length > 0) {
        st.attractHeroes = [];
      }
    }
    st.player.skinNum = settings.perCharSkin[character] ?? 0;
    st.activeCheats = settings.cheats;
    st.settingsSnapshot = settings;

    const resolvedTheme = resolveAreaTheme(
      st.levelId,
      st.areaId,
      st.areaType,
      settings.mapSkin,
      st.campaignId
    );
    st.themeNum = resolvedTheme.themeNum;
    st.themeSet = resolvedTheme.setNum;
    soundManager.setAudioOptions({
      sfxEnabled: settings.sfxEnabled,
      bgmEnabled: settings.bgmEnabled,
      coinSoundType: settings.coinSoundType,
      musicConsole: settings.musicConsole,
      musicSet: settings.musicSet,
      charId: character,
      charSkin: settings.perCharSkin[character] ?? 0,
    });
    soundManager.setMusicContext({
      mapSkin: settings.mapSkin,
      themeNum: resolvedTheme.themeNum,
      setNum: resolvedTheme.setNum,
      musicType: resolvedTheme.musicType,
      charId: character,
      charSkin: settings.perCharSkin[character] ?? 0,
    });

    const vols = resolveEffectiveAudioVolumes(settings);
    soundManager.setVolumes(vols.sfx, vols.bgm);

    if (route === 'boot_logo' || route === 'disclaimer' || route === 'time_up' || mode === 'editor') {
      soundManager.stopAllLoops();
      soundManager.stopBgm();
    } else if (route === 'pre_level') {
      soundManager.stopAllLoops();
      soundManager.setBgm('INTRO_LEVEL', false);
    } else if (route === 'game_over') {
      soundManager.stopAllLoops();
      soundManager.setBgm('GAME_OVER', false);
    } else if (route === 'dungeon_rescue') {
      soundManager.stopAllLoops();
      soundManager.setBgm('WIN_CASTLE', false);
    } else if (route === 'credits') {
      soundManager.stopAllLoops();
      soundManager.setBgm('CREDITS', false);
    } else if (
      route === 'char_select' ||
      route === 'disable_chars' ||
      route === 'disable_chars_for_skins'
    ) {
      soundManager.stopAllLoops();
      if (!as3MenuRuntimeRef.current.charSelChoosingChar) {
        soundManager.setBgm('CHAR_SEL', false);
      }
    } else if (route === 'pause_menu' || mode === 'paused') {
      soundManager.pauseAllLoops();
      if (!as3MenuRuntimeRef.current.enteringCheatCode) {
        soundManager.pauseBgm();
      }
    } else if (mode === 'playing') {
      if (!st.player.dead && !st.player.goalState) {
        soundManager.resumeAllLoops();
        soundManager.resumeBgm();
        soundManager.setBgm(resolveActivePlayingBgmTrack(st), st.hurryUp);
      }
    } else if (route === 'level_clear') {
      soundManager.stopAllLoops();
    } else {
      soundManager.stopAllLoops();
      if (!as3MenuRuntimeRef.current.enteringCheatCode) {
        soundManager.setBgm('TITLE_SCREEN', false);
      }
    }
  }, [mode, route, settings, character]);

  // Main 60Hz Simulation, AS3 Menu Timer & Render Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;

    const frame = (now: number) => {
      const rawDt = Math.max(0.001, (now - lastTime) / 1000);
      const dt = settingsRef.current.lockFrameRate ? Math.min(1 / 60, rawDt) : Math.min(0.05, rawDt);
      lastTime = now;

      const rt = as3MenuRuntimeRef.current;
      const activeRoute = routeRef.current;
      const appCtx = menuCtxRef.current;

      // Drain external cheat-unlock / system notifications + gameplay pickup tutorials into AS3 message box queue
      const pendingSys = pendingSysMsgsPropRef.current?.current;
      if (pendingSys && pendingSys.length > 0 && activeRoute !== 'pre_level' && activeRoute !== 'boot_logo' && activeRoute !== 'disclaimer') {
        enqueueGameplayMessages(rt, pendingSys.splice(0), now);
      }

      // Advance AS3 screen/menu timers (boot splash, disclaimer, title wait, char celebration, rescue, credits)
      if (activeRoute !== 'playing' && activeRoute !== 'editor') {
        const bootReady = assets.isReady();
        stepAs3MenuTimers(rt, activeRoute, appCtx, dt * 1000, bootReady);
      }

      const st = stateRef.current;
      if (st?.pendingTutorials && st.pendingTutorials.length > 0) {
        const tutIds = st.pendingTutorials.splice(0);
        const tutMessages: string[] = [];
        for (const tid of tutIds) {
          tutMessages.push(
            ...consumeTutorialMessages(tid, settingsRef.current.tutorials, keyMapRef.current)
          );
        }
        if (tutMessages.length > 0) {
          enqueueGameplayMessages(rt, tutMessages, now);
        }
      }

      if (rt.modal && activeRoute === 'playing') {
        keysPressedRef.current = {};
      }

      const canvas = canvasRef.current;

      if (canvas) {
        const currInput = suspendRef.current
          ? EMPTY_INPUT
          : captureInput(
              keysPressedRef.current,
              keyMappings,
              selectedGamepadIndex,
              gamepadMappings,
              virtualButtonsPropRef.current?.current
            );
        const prevInput = prevInputRef.current;

        // Forward Gamepad / Touch button edges while in AS3 menu routes or active modal popups
        if (activeRoute !== 'editor' && (activeRoute !== 'playing' || rt.modal) && !suspendRef.current) {
          const km = keyMapRef.current;
          if (isJustPressed(currInput, prevInput, 'left')) {
            handleAs3MenuKeyDown(rt, activeRoute, 'ArrowLeft', appCtx, now);
          } else if (isJustPressed(currInput, prevInput, 'right')) {
            handleAs3MenuKeyDown(rt, activeRoute, 'ArrowRight', appCtx, now);
          } else if (isJustPressed(currInput, prevInput, 'up')) {
            handleAs3MenuKeyDown(rt, activeRoute, 'ArrowUp', appCtx, now);
          } else if (isJustPressed(currInput, prevInput, 'down')) {
            handleAs3MenuKeyDown(rt, activeRoute, 'ArrowDown', appCtx, now);
          } else if (isJustPressed(currInput, prevInput, 'jump')) {
            handleAs3MenuKeyDown(rt, activeRoute, km.jump, appCtx, now);
          } else if (isJustPressed(currInput, prevInput, 'attack')) {
            handleAs3MenuKeyDown(rt, activeRoute, km.attack, appCtx, now);
          } else if (isJustPressed(currInput, prevInput, 'run')) {
            handleAs3MenuKeyDown(rt, activeRoute, km.run, appCtx, now);
          } else if (isJustPressed(currInput, prevInput, 'start')) {
            handleAs3MenuKeyDown(rt, activeRoute, km.start, appCtx, now);
          } else if (isJustPressed(currInput, prevInput, 'select')) {
            handleAs3MenuKeyDown(rt, activeRoute, km.select, appCtx, now);
          }
        }

        if (st) {
          if (
            st.mode === 'title' &&
            (activeRoute === 'char_select' ||
              activeRoute === 'disable_chars' ||
              activeRoute === 'disable_chars_for_skins' ||
              activeRoute === 'options_char_skin')
          ) {
            stepCharSelectRoom(st, rt, activeRoute, appCtx, settingsRef.current, dt);
          } else if (
            st.mode === 'title' &&
            !BLACK_ONLY_ROUTES.has(activeRoute) &&
            level?.id === '1-1'
          ) {
            if (!titleDemoRuntimeRef.current) {
              titleDemoRuntimeRef.current = createTitleDemoRuntime(st, settingsRef.current);
            }
            const pausedByMenu = activeRoute !== 'title' || Boolean(rt.modal);
            stepTitleDemoSimulation(st, titleDemoRuntimeRef.current, settingsRef.current, dt, pausedByMenu);
            rt.titleElapsedMs = titleDemoRuntimeRef.current.waitElapsedMs;
            if (titleDemoRuntimeRef.current.needsReset && level) {
              const { state: resetSt, runtime: resetRt } = buildTitleDemoGameState(
                level,
                settingsRef.current
              );
              stateRef.current = resetSt;
              titleDemoRuntimeRef.current = resetRt;
              rt.titleElapsedMs = 0;
            }
          } else if (st.mode === 'playing' && activeRoute === 'playing') {
            if (rt.modal) {
              // Level simulation stays frozen while Tutorial / Cheat unlock MessageBox is open
            } else if (isJustPressed(currInput, prevInput, 'start')) {
              soundManager.playSound('pause');
              st.mode = 'paused';
              callbacksRef.current.onModeChange('paused');
            } else {
              const flushStats = (targetState: GameState) => {
                const sd = targetState.statDeltas;
                if (!sd) return;
                if (
                  (sd.bricksBroken ?? 0) > 0 ||
                  (sd.enemiesStomped ?? 0) > 0 ||
                  (sd.enemiesDefeated ?? 0) > 0 ||
                  (sd.cheepCheepsDefeated ?? 0) > 0 ||
                  (sd.hammerBrosDefeated ?? 0) > 0 ||
                  (sd.armoredEnemiesDefeated ?? 0) > 0 ||
                  (sd.ammoPickupsCollected ?? 0) > 0
                ) {
                  callbacksRef.current.onStatDelta?.({ ...sd });
                  targetState.statDeltas = {};
                }
              };
              updateGameState(st, currInput, prevInput, dt, {
                onChangeArea: (destAreaId, pipeNum) => {
                  if (!level) return;
                  flushStats(st);
                  if (destAreaId.includes('-') && callbacksRef.current.onWarpLevel) {
                    callbacksRef.current.onWarpLevel(destAreaId, {
                      score: st.score,
                      coins: st.coins,
                      lives: st.lives,
                      player: {
                        powerTier: st.player.powerTier,
                        subWeapon: st.player.subWeapon,
                        unlockedWeapons: st.player.unlockedWeapons,
                        weaponEnergy: st.player.weaponEnergy,
                        upgrades: st.player.upgrades,
                        upgradeTier: st.player.upgradeTier,
                        availableUpgrades: st.player.availableUpgrades,
                        viewedUpgrades: st.player.viewedUpgrades,
                        storedUpgrades: st.player.storedUpgrades,
                        storedViewedUpgrades: st.player.storedViewedUpgrades,
                        storedUpgradeTier: st.player.storedUpgradeTier,
                        sophiaViewedUpgrades: st.player.sophiaViewedUpgrades,
                        doubleShotLevel: st.player.doubleShotLevel,
                        rapidLevel: st.player.rapidLevel,
                        ammo: st.player.ammo,
                        maxAmmo: st.player.maxAmmo,
                        hoverFuel: st.player.hoverFuel,
                        sophiaMissileAmmo: st.player.sophiaMissileAmmo,
                        sophiaHomingMissileAmmo: st.player.sophiaHomingMissileAmmo,
                        hp: st.player.hp,
                      },
                    });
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
                      weaponEnergy: st.player.weaponEnergy,
                      upgrades: st.player.upgrades,
                      upgradeTier: st.player.upgradeTier,
                      availableUpgrades: st.player.availableUpgrades,
                      viewedUpgrades: st.player.viewedUpgrades,
                      storedUpgrades: st.player.storedUpgrades,
                      storedViewedUpgrades: st.player.storedViewedUpgrades,
                      storedUpgradeTier: st.player.storedUpgradeTier,
                      sophiaViewedUpgrades: st.player.sophiaViewedUpgrades,
                      doubleShotLevel: st.player.doubleShotLevel,
                      rapidLevel: st.player.rapidLevel,
                      ammo: st.player.ammo,
                      maxAmmo: st.player.maxAmmo,
                      hoverFuel: st.player.hoverFuel,
                      sophiaMissileAmmo: st.player.sophiaMissileAmmo,
                      sophiaHomingMissileAmmo: st.player.sophiaHomingMissileAmmo,
                      hp: st.player.hp,
                      starTimer: st.player.starTimer,
                      wingTimer: st.player.wingTimer,
                      hammerTimer: st.player.hammerTimer,
                      hammerWeaponTimer: st.player.hammerWeaponTimer,
                      invulnTimer: st.player.invulnTimer,
                    },
                    spawnAtPipeNumber: pipeNum,
                    isPlaytestingEditor,
                  });
                  nextState.checkpoint = st.checkpoint;
                  nextState.timeLeft = st.timeLeft;
                  nextState.hurryUp = st.hurryUp;
                  nextState.stopwatchTimer = st.stopwatchTimer;
                  nextState.bossBgmTrack = st.bossBgmTrack;
                  nextState.mode = 'playing';
                  stateRef.current = nextState;
                  if (nextState.player.pipeState?.phase === 'exit') {
                    soundManager.playSound('pipe');
                  }
                  const nextTheme = resolveAreaTheme(
                    nextState.levelId,
                    nextState.areaId,
                    nextState.areaType,
                    settingsRef.current.mapSkin,
                    campaignId
                  );
                  soundManager.setMusicContext({
                    mapSkin: settingsRef.current.mapSkin,
                    themeNum: nextTheme.themeNum,
                    setNum: nextTheme.setNum,
                    musicType: nextTheme.musicType,
                    charId: st.player.type,
                    charSkin: nextState.player.skinNum,
                  });
                  soundManager.setBgm(
                    st.player.starTimer > 0
                      ? 'star'
                      : nextState.bossBgmTrack || nextState.areaType,
                    nextState.hurryUp
                  );
                },
                onLevelClear: () => {
                  flushStats(st);
                  const isCastleGoal = Boolean(st.axe?.triggered) || st.levelId.endsWith('-4');
                  st.mode = 'level_clear';
                  callbacksRef.current.onStageClear(
                    st.score,
                    st.coins,
                    st.lives,
                    Math.ceil(st.timeLeft),
                    isCastleGoal
                  );
                },
                onPlayerDeath: () => {
                  if (!level) return;
                  flushStats(st);
                  const outOfTime = st.timeLeft <= 0 && !settingsRef.current.cheats.infiniteTime;
                  const infiniteLives = Boolean(settingsRef.current.cheats.infiniteLives);
                  if (settingsRef.current.gameMode === 'survival' && !infiniteLives) {
                    st.mode = 'paused';
                    callbacksRef.current.onSurvivalHeroFallen?.(
                      st.player.type,
                      st.score,
                      st.coins,
                      st.lives
                    );
                    return;
                  }
                  const remLives = infiniteLives ? Math.max(1, st.lives) : st.lives - 1;
                  if (remLives <= 0) {
                    st.lives = 0;
                    st.mode = 'game_over';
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
                  respawnState.mode = outOfTime ? 'paused' : 'playing';
                  stateRef.current = respawnState;
                  if (outOfTime) {
                    callbacksRef.current.onTimeUp();
                    return;
                  }
                  const respawnTheme = resolveAreaTheme(
                    respawnState.levelId,
                    respawnState.areaId,
                    respawnState.areaType,
                    settingsRef.current.mapSkin,
                    campaignId
                  );
                  soundManager.setMusicContext({
                    mapSkin: settingsRef.current.mapSkin,
                    themeNum: respawnTheme.themeNum,
                    setNum: respawnTheme.setNum,
                    musicType: respawnTheme.musicType,
                    charId: st.player.type,
                    charSkin: respawnState.player.skinNum,
                  });
                  soundManager.setBgm(resolveActivePlayingBgmTrack(respawnState), false);
                },
              });
            }
          } else if (st.mode === 'paused' && activeRoute === 'pause_menu' && !rt.modal) {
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
        }

        prevInputRef.current = currInput;

        // Render active canvas scene + AS3 bitmap HUD / UI overlays
        const ctx2d = canvas.getContext('2d');
        if (ctx2d) {
          if (BLACK_ONLY_ROUTES.has(activeRoute) || !st) {
            renderAs3ScreenOrMenu(ctx2d, rt, activeRoute, appCtx, now);
          } else {
            renderGame(ctx2d, st, settingsRef.current, { route: activeRoute, nowMs: now });
            if (activeRoute !== 'playing' || rt.modal) {
              renderAs3ScreenOrMenu(ctx2d, rt, activeRoute, appCtx, now);
            }
          }
        }

        // Throttle React HUD metadata sync cleanly (~10Hz)
        hudTimer += dt;
        if (st && hudTimer >= 0.1) {
          hudTimer = 0;
          const sd = st.statDeltas;
          if (
            sd &&
            ((sd.bricksBroken ?? 0) > 0 ||
              (sd.enemiesStomped ?? 0) > 0 ||
              (sd.enemiesDefeated ?? 0) > 0 ||
              (sd.cheepCheepsDefeated ?? 0) > 0 ||
              (sd.hammerBrosDefeated ?? 0) > 0 ||
              (sd.armoredEnemiesDefeated ?? 0) > 0 ||
              (sd.ammoPickupsCollected ?? 0) > 0)
          ) {
            callbacksRef.current.onStatDelta?.({ ...sd });
            st.statDeltas = {};
          }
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
            ammo:
              st.player.type === 'sophia'
                ? st.player.subWeapon === 'sophia_missile'
                  ? st.player.sophiaMissileAmmo ?? 0
                  : st.player.subWeapon === 'homing_missile'
                    ? st.player.sophiaHomingMissileAmmo ?? 0
                    : 0
                : st.player.ammo,
            powerTier: st.player.powerTier,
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

  const toStageCoords = (e: React.MouseEvent<HTMLCanvasElement>): { x: number; y: number } => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 0, y: 0 };
    return {
      x: ((e.clientX - rect.left) / rect.width) * SCREEN_WIDTH,
      y: ((e.clientY - rect.top) / rect.height) * SCREEN_HEIGHT,
    };
  };

  return (
    <canvas
      ref={canvasRef}
      width={SCREEN_WIDTH}
      height={SCREEN_HEIGHT}
      onMouseMove={(e) => {
        if (
          routeRef.current === 'editor' ||
          (routeRef.current === 'playing' && !as3MenuRuntimeRef.current.modal)
        ) {
          return;
        }
        const { x, y } = toStageCoords(e);
        handleAs3MenuPointerMove(as3MenuRuntimeRef.current, routeRef.current, x, y);
      }}
      onClick={(e) => {
        if (
          routeRef.current === 'editor' ||
          (routeRef.current === 'playing' && !as3MenuRuntimeRef.current.modal)
        ) {
          return;
        }
        soundManager.unlock();
        const { x, y } = toStageCoords(e);
        handleAs3MenuPointerDown(
          as3MenuRuntimeRef.current,
          routeRef.current,
          x,
          y,
          menuCtxRef.current,
          performance.now()
        );
      }}
      className="w-full h-full block bg-black"
      style={{
        imageRendering: 'pixelated',
        cursor: route === 'playing' ? 'none' : 'pointer',
      }}
    />
  );
}
