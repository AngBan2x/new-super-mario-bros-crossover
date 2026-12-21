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
});
