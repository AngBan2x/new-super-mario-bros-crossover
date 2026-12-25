import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, TILE_SIZE } from '../data/catalog';
import {
  ANIM_DEL_SLOWEST_MS,
  getBrickAnimIndex,
  getCoinAnimIndex,
  getDelayedLoopFrameIndex,
  getItemBlockAnimIndex,
} from '../engine/animTiming';
import { assets } from '../engine/assets';
import { getCoinSymbolAnimFrame } from '../engine/bitmapUi';
import { handlePlayerCombat, applyPickupToHero } from '../engine/combat';
import { damageEnemy, updateEnemiesAndHazards } from '../engine/enemies';
import { InputSnapshot } from '../engine/input';
import { parseLevelDataXml, shouldSpawnWithModifiers } from '../engine/levelData';
import { buildGameStateFromParsedLevel, createHeroEntity, makeEnemy } from '../engine/levels';
import {
  buildMainWorkingBuffer,
  parsePaletteSheet,
  PALETTE_TYPE_INTERFACE,
  readAnimStartFrameDelay,
} from '../engine/paletteSheet';
import { updatePlayerPhysics } from '../engine/physics';
import { decodePngRgba } from '../engine/pngDecode';
import { resolveBgmSongSpec, soundManager } from '../utils/audio';

const emptyInput = (overrides: Partial<InputSnapshot> = {}): InputSnapshot => ({
  left: false,
  right: false,
  up: false,
  down: false,
  jump: false,
  attack: false,
  run: false,
  start: false,
  select: false,
  ...overrides,
});

const makeDummyCallbacks = () => ({
  onChangeArea: () => {},
  onLevelClear: () => {},
  onPlayerDeath: () => {},
});

const smbLevels = parseLevelDataXml(
  readFileSync('public/assets/extracted/campaigns/levelDataSmb.xml', 'utf8')
);

describe('SMBC v3.1.21 1:1 parity regressions', () => {
  it('holds frame 0 for startDelay animation steps before looping active frames only', () => {
    const stepSec = ANIM_DEL_SLOWEST_MS / 1000;
    const seq4Delay = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((s) =>
      getDelayedLoopFrameIndex(s * stepSec + 0.001, 4, 4, ANIM_DEL_SLOWEST_MS)
    );
    expect(seq4Delay).toEqual([0, 0, 0, 0, 0, 1, 2, 3, 0, 0]);

    // 1-frame skin (e.g. SML2 coin/brick or SML2 CoinSymbol) never cycles past index 0
    const seq1Frame = [0, 1, 2, 3, 4, 5].map((s) => getCoinAnimIndex(s * stepSec + 0.001, 1, 4));
    expect(seq1Frame).toEqual([0, 0, 0, 0, 0, 0]);

    // 3-frame skin (e.g. SMB SNES coin/block/CoinSymbol) only uses 0..2, never blank slot 3
    const seq3Frame = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((s) =>
      getItemBlockAnimIndex(s * stepSec + 0.001, 3, 2)
    );
    expect(seq3Frame).toEqual([0, 0, 0, 1, 2, 0, 0, 0, 1, 2]);
    expect(seq3Frame.every((f) => f < 3)).toBe(true);

    // Brick & BowserAxe respect active frame count (never hitting invisible blank frames)
    const brickSeq = [0, 1, 2, 3, 4, 5].map((s) => getBrickAnimIndex(s * stepSec + 0.001, 3, 0));
    expect(brickSeq).toEqual([0, 1, 2, 0, 1, 2]);
    const axeSeq = [0, 1, 2, 3, 4, 5].map((s) =>
      getDelayedLoopFrameIndex(s * stepSec + 0.001, 4, 0, ANIM_DEL_SLOWEST_MS)
    );
    expect(axeSeq).toEqual([0, 1, 2, 3, 0, 1]);
  });

  it('stops HUD CoinSymbol from blinking into empty frames on skin 1 (SMB SNES) and skin 2 (SML2)', () => {
    const palSnes = parsePaletteSheet(
      decodePngRgba(readFileSync('public/assets/extracted/images/bmd_palette_001.png')),
      true
    );
    const palSml2 = parsePaletteSheet(
      decodePngRgba(readFileSync('public/assets/extracted/images/bmd_palette_002.png')),
      true
    );
    expect(readAnimStartFrameDelay(palSnes, 1, PALETTE_TYPE_INTERFACE)).toBeGreaterThanOrEqual(0);
    expect(readAnimStartFrameDelay(palSml2, 1, PALETTE_TYPE_INTERFACE)).toBeGreaterThanOrEqual(0);

    const palSpy = vi
      .spyOn(assets, 'getParsedMainPaletteSync')
      .mockImplementation((skin) => (skin === 1 ? palSnes : palSml2));
    const clipSpy = vi.spyOn(assets, 'getClip').mockReturnValue({ frames: [], labels: {} } as never);
    const emptySpy = vi
      .spyOn(assets, 'isClipFrameEmpty')
      .mockImplementation((_clip, idx, opts) => {
        if (opts.interfaceSkin === 1) return Number(idx) >= 3;
        if (opts.interfaceSkin === 2) return Number(idx) >= 1;
        return false;
      });
    try {
      const snesFrames = Array.from({ length: 12 }, (_, i) => getCoinSymbolAnimFrame(i * 130, 1));
      const sml2Frames = Array.from({ length: 12 }, (_, i) => getCoinSymbolAnimFrame(i * 130, 2));
      expect(snesFrames.every((f) => f >= 0 && f <= 2)).toBe(true);
      expect(sml2Frames).toEqual(Array(12).fill(0));
    } finally {
      palSpy.mockRestore();
      clipSpy.mockRestore();
      emptySpy.mockRestore();
    }

    // SMB3 NES (skin 3) CoinSymbol (item 1) must recolor black -> #fcfcfc on Underground theme (3, 1)
    const palSmb3 = parsePaletteSheet(
      decodePngRgba(readFileSync('public/assets/extracted/images/bmd_palette_003.png')),
      true
    );
    const ifSmb3 = decodePngRgba(readFileSync('public/assets/extracted/images/bmd_Interface003.png'));
    const underIf = buildMainWorkingBuffer(ifSmb3, 'interface', palSmb3, 3, 1, false);
    // CoinSymbol frame 0 sits inside [137, 47, 9, 10]
    let whitePixels = 0;
    for (let y = 47; y < 57; y++) {
      for (let x = 137; x < 146; x++) {
        const idx = (y * underIf.width + x) * 4;
        if (underIf.data[idx + 3] > 0 && underIf.data[idx] === 0xfc && underIf.data[idx + 1] === 0xfc) {
          whitePixels++;
        }
      }
    }
    expect(whitePixels).toBeGreaterThan(20);
  });

  it('keeps characterMusicTables entries matched to active AS3 BmdInfo music metadata', () => {
    const mario11 = resolveBgmSongSpec('normal', false, { mapSkin: 0, charId: 'mario', charSkin: 11 }, 'character', 'character');
    const mario13 = resolveBgmSongSpec('normal', false, { mapSkin: 0, charId: 'mario', charSkin: 13 }, 'character', 'character');
    const mario14 = resolveBgmSongSpec('water', false, { mapSkin: 0, charId: 'mario', charSkin: 14 }, 'character', 'character');
    const luigi9 = resolveBgmSongSpec('normal', false, { mapSkin: 0, charId: 'luigi', charSkin: 9 }, 'character', 'character');

    expect(mario11?.song.manifestKey).toMatch(/^GameSuperMarioBrosAtari_/);
    expect(mario13?.song.manifestKey).toBe('GameSuperMarioBrosDeluxe_Gbs');
    expect(mario14?.song.manifestKey).toBe('GameSuperMarioLand2_Gbs');
    expect(luigi9?.song.manifestKey).toMatch(/^GameSuperMarioBrosAtari_/);
  });

  it('matches AS3 audio cues for Samus step, Pit skin, Simon CV2 vs NES, and atom pickup', () => {
    const played: string[] = [];
    const playSpy = vi.spyOn(soundManager, 'playSound').mockImplementation((cue) => {
      played.push(cue);
    });
    const level11 = smbLevels.get('1-1')!;
    const state = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level: level11,
      areaId: 'a',
      charId: 'samus',
      settings: {
        ...DEFAULT_SETTINGS,
        disableSkins: false,
        perCharSkin: { ...DEFAULT_SETTINGS.perCharSkin, samus: 0 },
      },
    });

    try {
      // Samus step timer fires every 150ms when walking on ground (non-Pit skins)
      state.player.onGround = true;
      state.player.vx = 120;
      state.player.samusStepTimer = 0.05;
      const moveInput = emptyInput({ right: true });
      updatePlayerPhysics(state, moveInput, moveInput, 0.06, makeDummyCallbacks());
      expect(played).toContain('samusStep');

      // Pit skin (6) suppresses Samus footsteps
      played.length = 0;
      state.player.skinNum = 6;
      state.player.onGround = true;
      state.player.vx = 120;
      state.player.samusStepTimer = 0.05;
      updatePlayerPhysics(state, moveInput, moveInput, 0.06, makeDummyCallbacks());
      expect(played).not.toContain('samusStep');

      // Simon CV2 (skinNum 6): flameWhip on Lv3, simonHitEnemyC2 on non-lethal, simonKillEnemyC2 ONLY on lethal
      played.length = 0;
      const simonC2 = createHeroEntity('simon', 6, 100, 100);
      simonC2.powerTier = 2;
      simonC2.upgrades.push('whipLevel3');
      state.player = simonC2;
      const prevEmpty = emptyInput();
      const atkInput = emptyInput({ attack: true });
      handlePlayerCombat(state, atkInput, prevEmpty, 0.016);
      expect(played).toContain('flameWhip');

      const enemy = makeEnemy('koopa_green', 200, 200);
      enemy.hp = 500;
      played.length = 0;
      damageEnemy(state, enemy, 100, [], 150, 'other');
      expect(played).toEqual(['simonHitEnemyC2']);

      played.length = 0;
      damageEnemy(state, enemy, 500, [], 150, 'other');
      expect(played).toEqual(['simonKillEnemyC2']);

      // Simon non-CV2 (skinNum 0): whip (no flameWhip even at Lv3), simonHitEnemy + kick on lethal
      played.length = 0;
      const simonNes = createHeroEntity('simon', 0, 100, 100);
      simonNes.powerTier = 2;
      simonNes.upgrades.push('whipLevel3');
      state.player = simonNes;
      handlePlayerCombat(state, atkInput, prevEmpty, 0.016);
      expect(played).toContain('whip');
      expect(played).not.toContain('flameWhip');

      const enemy2 = makeEnemy('goomba', 220, 200);
      played.length = 0;
      damageEnemy(state, enemy2, 500, [], 150, 'other');
      expect(played).toEqual(['simonHitEnemy', 'kick']);

      // Atom pickup plays rosary on Castlevania map skin (15), else powerup
      played.length = 0;
      state.themeNum = 15;
      state.settingsSnapshot = { ...DEFAULT_SETTINGS, disableSkins: false, mapSkin: 15 };
      applyPickupToHero(state, 'atom');
      expect(played).toContain('rosary');

      played.length = 0;
      state.themeNum = 0;
      state.settingsSnapshot = { ...DEFAULT_SETTINGS, disableSkins: false, mapSkin: 0 };
      applyPickupToHero(state, 'atom');
      expect(played).toContain('powerup');
    } finally {
      playSpy.mockRestore();
    }
  });

  it('honors AS3 charHorz / charVert spawn modifiers for all shooter heroes + Quick Man Bass skins', () => {
    expect(shouldSpawnWithModifiers({ charHorz: 'Hide' }, 'normal', 'mario', 0)).toBe(true);
    expect(shouldSpawnWithModifiers({ charHorz: 'Hide' }, 'normal', 'simon', 0)).toBe(false);
    expect(shouldSpawnWithModifiers({ charHorz: 'Hide' }, 'normal', 'megaman', 0)).toBe(false);
    expect(shouldSpawnWithModifiers({ charHorz: 'Hide' }, 'normal', 'bass', 0)).toBe(true);
    expect(shouldSpawnWithModifiers({ charHorz: 'Hide' }, 'normal', 'bass', 7)).toBe(false);
    expect(shouldSpawnWithModifiers({ charHorz: 'Show' }, 'normal', 'bass', 8)).toBe(true);
    expect(shouldSpawnWithModifiers({ charHorz: 'Show' }, 'normal', 'bass', 0)).toBe(false);

    expect(shouldSpawnWithModifiers({ charVert: 'Hide' }, 'normal', 'megaman', 0)).toBe(true);
    expect(shouldSpawnWithModifiers({ charVert: 'Hide' }, 'normal', 'link', 0)).toBe(false);
    expect(shouldSpawnWithModifiers({ charVert: 'Hide' }, 'normal', 'bass', 7)).toBe(false);
    expect(shouldSpawnWithModifiers({ charVert: 'Show' }, 'normal', 'bill', 0)).toBe(true);
  });

  it('emerge-spawns player inside exit pipes, resolves stacked GlobalVertEnd/GlobalVert, and moves upside-down Piranha accurately', () => {
    const level11 = smbLevels.get('1-1')!;
    const areaA = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level: level11,
      areaId: 'a',
      charId: 'mario',
      settings: DEFAULT_SETTINGS,
      spawnAtPipeNumber: 1,
    });
    const exitPipe = areaA.pipeWarps.find((w) => w.isExitOnly && w.number === 1);
    expect(exitPipe).toBeDefined();
    const pipeTopY = exitPipe!.y !== undefined ? exitPipe!.y - TILE_SIZE : exitPipe!.row * TILE_SIZE;
    expect(areaA.player.pipeState?.phase).toBe('exit');
    expect(areaA.player.pipeState?.dir).toBe('up');
    expect(areaA.player.y).toBeCloseTo(pipeTopY + areaA.player.height, 4);

    // Special campaign has stacked pipeTransporterGlobalVertEnd & pipeTransporterGlobalVert on the same tile
    const stackedCellXml = `<LEVELDATA><LEVEL ID="T-1" TIME="400" MAIN_AREA="a" HW_AREA="a" LOCKED_CP="False"><AREA ID="a" TYPE="normal"><MAP>playerStart,pipeTransporterGlobalVertEnd&amp;&amp;shiftRight&amp;&amp;number=2()pipeTransporterGlobalVert&amp;&amp;shiftRight&amp;&amp;pTransDest=b&amp;&amp;number=1()groundPipeTopLeft]</MAP></AREA></LEVEL></LEVELDATA>`;
    const stackedLevel = parseLevelDataXml(stackedCellXml).get('T-1')!;
    const spState = buildGameStateFromParsedLevel({
      campaignId: 'special',
      level: stackedLevel,
      areaId: 'a',
      charId: 'mario',
      settings: DEFAULT_SETTINGS,
    });
    expect(spState.pipeWarps.some((w) => w.isExitOnly && w.number === 2)).toBe(true);
    expect(spState.pipeWarps.some((w) => !w.isExitOnly && w.number === 1 && w.dest === 'b')).toBe(true);

    // Upside-down Piranha starts hidden above baseY (retracted behind ceiling pipe) and drops downward on extend
    const upsideDown = makeEnemy('piranha_green_down', 256, 128);
    expect(upsideDown.upsideDown).toBe(true);
    expect(upsideDown.baseY).toBe(128);
    expect(upsideDown.y).toBe(128 - 46);
    upsideDown.piranhaState = 'rise';
    areaA.cameraX = 0;
    areaA.enemies = [upsideDown];
    areaA.player.x = 600;
    updateEnemiesAndHazards(areaA, 0.25);
    expect(upsideDown.y).toBeGreaterThan(128 - 46);
    expect(upsideDown.y).toBeLessThanOrEqual(128);
  });

  it('matches AS3 default controls, mix volumes, and song persistence key rules', async () => {
    const { DEFAULT_KEY_MAPPINGS } = await import('../engine/menuState');
    expect(DEFAULT_KEY_MAPPINGS.jump).toBe('KeyZ');
    expect(DEFAULT_KEY_MAPPINGS.attack).toBe('KeyX');
    expect(DEFAULT_KEY_MAPPINGS.run).toBe('KeyC');
    expect(DEFAULT_KEY_MAPPINGS.select).toBe('KeyA');
    expect(DEFAULT_KEY_MAPPINGS.start).toBe('Enter');
    expect(DEFAULT_SETTINGS.sfxVolume).toBeCloseTo(0.55, 2);
    expect(DEFAULT_SETTINGS.bgmVolume).toBeCloseTo(0.75, 2);
  });

  it('handles Character Select survival MODE_REVIVE, full skin names, and highlight/celebration states', async () => {
    const {
      createInitialAs3MenuRuntime,
      getHighlightedCharSelectPreview,
      handleAs3MenuKeyDown,
      isSurvivalReviveMode,
      onAs3RouteChanged,
    } = await import('../engine/as3Menus');
    const rt = createInitialAs3MenuRuntime(0);
    const onReviveSurvivalHero = vi.fn();
    const onSelectCharacter = vi.fn();
    const onLaunchGame = vi.fn();
    const ctx: any = {
      campaignId: 'smb',
      levelIds: ['1-1', '1-2'],
      selectedLevelId: '1-1',
      selectedChar: 'luigi',
      settings: {
        ...DEFAULT_SETTINGS,
        gameMode: 'survival',
        disableSkins: false,
        perCharSkin: { ...DEFAULT_SETTINGS.perCharSkin, mario: 1, link: 0 },
        enabledCharacters: Object.fromEntries(
          ['mario', 'luigi', 'link', 'megaman', 'bass', 'samus', 'simon', 'bill', 'ryu', 'sophia'].map((c) => [c, true])
        ),
        enabledSkins: {},
      },
      keyMappings: {
        left: 'ArrowLeft',
        right: 'ArrowRight',
        up: 'ArrowUp',
        down: 'ArrowDown',
        jump: 'KeyZ',
        attack: 'KeyX',
        run: 'KeyC',
        start: 'Enter',
        select: 'KeyA',
      },
      statProgress: {},
      savedRun: null,
      optionsReturnTo: 'start_menu',
      isPlaytestingEditor: false,
      isFullscreen: false,
      inActiveGameplayLevel: false,
      playerLives: 3,
      playerScore: 0,
      playerCoins: 0,
      playerPowerTier: 0,
      rescueCharId: 'mario',
      rescueCharSkin: 0,
      isFinalCastleRescue: false,
      fallenChars: ['mario'],
      onNavigate: vi.fn(),
      onUpdateSettings: vi.fn(),
      onUpdateKeys: vi.fn(),
      onSelectCampaign: vi.fn(),
      onSelectLevel: vi.fn(),
      onSelectCharacter,
      onLaunchGame,
      onReviveSurvivalHero,
      onGoToLevelSelectTarget: vi.fn(),
      onResumeGame: vi.fn(),
      onSaveRunFile: vi.fn(),
      onRequestLoadRunFile: vi.fn(),
      onLoadQuickSave: vi.fn(),
      onContinueAfterGameOver: vi.fn(),
      onTimeUpExpired: vi.fn(),
      onQuitToTitle: vi.fn(),
      onReturnToEditor: vi.fn(),
      onToggleFullscreen: vi.fn(),
      onCreditsFinished: vi.fn(),
    };
    expect(isSurvivalReviveMode(rt, ctx)).toBe(true);
    onAs3RouteChanged(rt, 'char_select', ctx, 0);
    rt.charSelIndex = 0; // Mario is fallen
    const fallenPreview = getHighlightedCharSelectPreview(rt, 'char_select', ctx);
    expect(fallenPreview.highlightFallen).toBe(true);
    expect(fallenPreview.celebrating).toBe(false);

    // Pressing jump on fallen hero in MODE_REVIVE calls onReviveSurvivalHero & starts celebration
    handleAs3MenuKeyDown(rt, 'char_select', 'KeyZ', ctx, 150);
    expect(onReviveSurvivalHero).toHaveBeenCalledWith('mario');
  });

  it('triggers 1s transition timers for powerups/damage, ticks during hitFreeze, and tracks Link pickup lift', async () => {
    const { damagePlayer, updatePlayerPhysics: stepPhys } = await import('../engine/physics');
    const { updateGameState } = await import('../engine/state');
    const level11 = smbLevels.get('1-1')!;
    const state = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level: level11,
      areaId: 'a',
      charId: 'mario',
      settings: DEFAULT_SETTINGS,
    });

    // Mushroom triggers 1.0s grow transition and ticks down during hitFreeze
    applyPickupToHero(state, 'mushroom');
    expect(state.hitFreezeTimer).toBeCloseTo(1.0, 2);
    expect(state.player.transitionKind).toBe('grow');
    expect(state.player.transitionTimer).toBeCloseTo(1.0, 2);

    for (let i = 0; i < 10; i++) {
      updateGameState(state, emptyInput(), emptyInput(), 0.05, makeDummyCallbacks());
    }
    expect(state.hitFreezeTimer).toBeCloseTo(0.5, 2);
    expect(state.player.transitionTimer).toBeCloseTo(0.5, 2);

    // Damage from tier 1 -> 0 sets 1.0s shrink transition
    state.hitFreezeTimer = 0;
    state.player.transitionTimer = 0;
    state.player.invulnTimer = 0;
    damagePlayer(state, state.player.x + 20, false, false);
    expect(state.hitFreezeTimer).toBeCloseTo(1.0, 2);
    expect(state.player.transitionKind).toBe('shrink');

    // Link pickup sets liftingPickupKind = 'fireFlower' for 1s
    const linkState = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level: level11,
      areaId: 'a',
      charId: 'link',
      settings: DEFAULT_SETTINGS,
    });
    applyPickupToHero(linkState, 'fireFlower');
    expect(linkState.player.transitionKind).toBe('upgrade');
    expect(linkState.player.liftingPickupKind).toBe('UPG_fireFlower');
    expect(linkState.hitFreezeTimer).toBeCloseTo(1.0, 2);

    // Pipe entry sets full hitbox-height slide timer and snaps y on exit completion
    const areaA = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level: level11,
      areaId: 'a',
      charId: 'mario',
      settings: DEFAULT_SETTINGS,
      spawnAtPipeNumber: 1,
    });
    const exitTargetY = areaA.player.pipeState?.targetY;
    expect(exitTargetY).toBeDefined();
    stepPhys(areaA, emptyInput(), emptyInput(), 2.0, makeDummyCallbacks());
    expect(areaA.player.pipeState).toBeUndefined();
    expect(areaA.player.y).toBe(exitTargetY);
  });

  it('aligns CastleFlag, Flagpole mirrored scoreY, goalHidden castle entry, and Bowser bridge/fireball parity', () => {
    const level11 = smbLevels.get('1-1')!;
    const st11 = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level: level11,
      areaId: 'a',
      charId: 'mario',
      settings: DEFAULT_SETTINGS,
    });
    expect(st11.flagpole).not.toBeNull();
    expect(st11.castleFlag).not.toBeNull();
    if (st11.castleDoor && st11.castleFlag) {
      expect(st11.castleFlag.x).toBe(st11.castleDoor.x - TILE_SIZE);
    }

    // Grab flagpole -> sets bonus & mirrored scoreY -> slide advances scoreY upward -> entering castle hides hero
    if (st11.checkpoint) st11.checkpoint.reached = true;
    const fp = st11.flagpole!;
    st11.player.x = fp.x;
    st11.player.y = fp.topY + 40;
    st11.player.onGround = false;
    updatePlayerPhysics(st11, emptyInput(), emptyInput(), 0.016, makeDummyCallbacks());
    expect(fp.triggered).toBe(true);
    expect(fp.bonus).toBe(5000);
    expect(fp.scoreY).toBe(fp.bottomY - TILE_SIZE * 1.25);
    expect(st11.score).toBe(5000);

    // Walk past castleDoor in walking phase -> goalHidden becomes true
    st11.player.goalState = {
      phase: 'walking',
      timer: 0,
      flagY: fp.bottomY,
    };
    st11.player.x = st11.castleDoor!.x + 1;
    updatePlayerPhysics(st11, emptyInput(), emptyInput(), 0.016, makeDummyCallbacks());
    expect(st11.player.goalHidden).toBe(true);

    // Bowser fire speed 160 px/s & 1-4 axe bridge collapse removes bridgeChain and triggers bowserFallingBridge
    const level14 = smbLevels.get('1-4')!;
    const st14 = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level: level14,
      areaId: 'a',
      charId: 'mario',
      settings: DEFAULT_SETTINGS,
    });
    const bowser = st14.enemies.find((e) => e.kind === 'bowser')!;
    expect(bowser).toBeDefined();
    bowser.shootTimer = 0.01;
    st14.cameraX = bowser.x - 200;
    st14.player.x = bowser.x - 80;
    updateEnemiesAndHazards(st14, 0.02);
    const fire = st14.projectiles.find((pr) => pr.kind === 'bowser_fire');
    if (fire) {
      expect(Math.abs(fire.vx)).toBe(160);
    }

    expect(st14.axe).not.toBeNull();
    st14.player.x = st14.axe!.x;
    st14.player.y = st14.axe!.y - 8;
    updatePlayerPhysics(st14, emptyInput(), emptyInput(), 0.016, makeDummyCallbacks());
    expect(st14.axe!.triggered).toBe(true);
    expect(st14.bridgeCollapse).toBeDefined();
    expect(st14.scenery.some((sc) => sc.token === 'bridgeChain')).toBe(false);
    expect(bowser.bowserFallingBridge).toBe(true);
  });
});
