/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { CHAR_SELECT_GRID_ORDER, DEFAULT_CHEATS, DEFAULT_SETTINGS } from '../data/catalog';
import { EMPTY_INPUT } from '../engine/input';
import { parseLevelDataXml, serializeAreaToXml } from '../engine/levelData';
import { buildGameStateFromParsedLevel, makeEnemy } from '../engine/levels';
import {
  advanceKonamiBuffer,
  advanceTitleCamera,
  KONAMI_ACTION_SEQUENCE,
  KONAMI_CODE_SEQUENCE,
  moveCharSelectGrid,
  pickRandomCharacter,
  resolveBackRouteForOptions,
  resolveEffectiveAudioVolumes,
  stepCursor,
  unlockAllCheats,
} from '../engine/menuState';
import { damagePlayer, hitBlockFromBelow } from '../engine/physics';
import { updateCamera } from '../engine/camera';
import { updateGameState } from '../engine/state';
import { applyPickupToHero, handlePlayerCombat } from '../engine/combat';
import { CharacterId } from '../types';

function makeTestAreaXml(): string {
  const rows: string[][] = Array.from({ length: 15 }, () => Array(20).fill('0'));
  rows[10][3] = 'brick';
  rows[13][2] = 'playerStart';
  rows[14] = Array(20).fill('groundNormal');
  return serializeAreaToXml('1-1', 300, [{ id: 'a', type: 'normal', tokens: rows }]);
}

function makeCheatedState(
  cheatOverrides: Partial<typeof DEFAULT_CHEATS>,
  charId: CharacterId = 'mario'
) {
  const map = parseLevelDataXml(makeTestAreaXml());
  const lv = map.get('1-1')!;
  return buildGameStateFromParsedLevel({
    campaignId: 'smb',
    level: lv,
    areaId: 'a',
    charId,
    settings: {
      ...DEFAULT_SETTINGS,
      cheats: { ...DEFAULT_CHEATS, ...cheatOverrides },
    },
  });
}

describe('Boot flow, CharacterSelect 2x6 grid, and Options routing', () => {
  it('defaults Mega Man and Bass Classic Mode weapon preferences to their source settings', () => {
    expect(DEFAULT_SETTINGS.megaManWeapon).toBe('metal_blade');
    expect(DEFAULT_SETTINGS.bassWeapon).toBe('water_shield');
  });

  it('defaults Link and Bill Classic weapon preferences and damage response to source settings', () => {
    expect(DEFAULT_SETTINGS.linkWeapon).toBe('bomb');
    expect(DEFAULT_SETTINGS.billFirstWeapon).toBe('machine_gun');
    expect(DEFAULT_SETTINGS.billSecondWeapon).toBe('spread_gun');
    expect(DEFAULT_SETTINGS.classicDamageResponse).toBe('lose_everything');
  });

  it('uses the selected Link Classic Mushroom weapon', () => {
    const state = makeCheatedState({}, 'link');
    state.settingsSnapshot = { ...DEFAULT_SETTINGS, powerupMode: 'classic', linkWeapon: 'bow_and_arrow' };
    applyPickupToHero(state, 'mushroom');
    expect(state.player.upgrades).toContain('UPG_bow');
    expect(state.player.subWeapon).toBe('bow');
    expect(state.player.upgrades).not.toContain('UPG_bomb');
  });

  it('uses Bill first-weapon preference if the source-inaccessible Mushroom path is invoked', () => {
    const state = makeCheatedState({}, 'bill');
    state.settingsSnapshot = { ...DEFAULT_SETTINGS, powerupMode: 'classic', billFirstWeapon: 'laser_gun' };
    applyPickupToHero(state, 'mushroom');
    expect(state.player.upgrades).toContain('UPG_laser');
    expect(state.player.subWeapon).toBe('laser_gun');
  });

  it('uses Bill second-weapon preference for Classic Fire Flower', () => {
    const state = makeCheatedState({}, 'bill');
    state.settingsSnapshot = { ...DEFAULT_SETTINGS, powerupMode: 'classic', billSecondWeapon: 'flare_gun' };
    applyPickupToHero(state, 'fireFlower');
    expect(state.player.upgrades).toContain('UPG_flare');
    expect(state.player.subWeapon).toBe('flare_gun');
    expect(state.player.upgrades).not.toContain('UPG_spread');
  });

  it('defaults Ryu and Simon Classic start/extra weapon preferences to their source settings', () => {
    expect(DEFAULT_SETTINGS.ryuStartWeapon).toBe('shuriken');
    expect(DEFAULT_SETTINGS.ryuExtraWeapon).toBe('windmill_shuriken');
    expect(DEFAULT_SETTINGS.simonStartWeapon).toBe('axe');
    expect(DEFAULT_SETTINGS.simonExtraWeapon).toBe('cross');
  });

  it('defaults Samus Classic Mode weapon preference to Wave Beam', () => {
    expect(DEFAULT_SETTINGS.samusWeapon).toBe('wave_beam');
  });

  it('uses the selected Samus Classic Mode beam when collecting a Fire Flower', () => {
    const state = makeCheatedState({}, 'samus');
    state.settingsSnapshot = { ...DEFAULT_SETTINGS, powerupMode: 'classic', samusWeapon: 'ice_beam' };
    applyPickupToHero(state, 'fireFlower');
    expect(state.player.upgrades).toContain('iceBeam');
    expect(state.player.upgrades).not.toContain('waveBeam');
  });

  it('defaults the source Attack Strength option to Normal', () => {
    expect(DEFAULT_SETTINGS.attackStrength).toBe('normal');
  });

  it('matches the AS3 2x6 CharacterSelectBox portrait layout and wraps navigation on all 4 axes', () => {
    expect(CHAR_SELECT_GRID_ORDER).toEqual([
      'mario',
      'luigi',
      'link',
      'samus',
      'simon',
      'map_skin',
      'megaman',
      'bass',
      'bill',
      'ryu',
      'sophia',
      'random',
    ]);

    // Top row wrap left/right
    expect(moveCharSelectGrid(0, 'left')).toBe(5); // Mario -> Map Skin
    expect(moveCharSelectGrid(5, 'right')).toBe(0); // Map Skin -> Mario
    // Vertical switch between row 0 and row 1 preserving column
    expect(moveCharSelectGrid(3, 'down')).toBe(9); // Samus -> Ryu
    expect(moveCharSelectGrid(11, 'up')).toBe(5); // Random -> Map Skin
  });

  it('unlocks all cheats & level select on full Konami code and ignores partial noise', () => {
    let buf: string[] = [];
    // Inject junk key first, then full Konami code
    buf = advanceKonamiBuffer(buf, 'KeyQ', KONAMI_CODE_SEQUENCE).nextBuffer;
    let matched = false;
    for (const code of KONAMI_CODE_SEQUENCE) {
      const res = advanceKonamiBuffer(buf, code, KONAMI_CODE_SEQUENCE);
      buf = res.nextBuffer;
      matched = res.matched;
    }
    expect(matched).toBe(true);
    expect(buf).toEqual([]);

    let actBuf: string[] = [];
    let actMatched = false;
    for (const act of KONAMI_ACTION_SEQUENCE) {
      const res = advanceKonamiBuffer(actBuf, act, KONAMI_ACTION_SEQUENCE);
      actBuf = res.nextBuffer;
      actMatched = res.matched;
    }
    expect(actMatched).toBe(true);

    const unlocked = unlockAllCheats(DEFAULT_CHEATS);
    expect(unlocked.unlockedAll).toBe(true);
    expect(unlocked.levelSelectUnlocked).toBe(true);
  });

  it('returns Options sub-menus cleanly to start_menu, pause_menu, or char_select', () => {
    expect(resolveBackRouteForOptions('options_sound', 'pause_menu')).toBe('options');
    expect(resolveBackRouteForOptions('options', 'pause_menu')).toBe('pause_menu');
    expect(resolveBackRouteForOptions('options', 'start_menu')).toBe('start_menu');
    expect(resolveBackRouteForOptions('options_map_skin', 'char_select')).toBe('char_select');
    expect(resolveBackRouteForOptions('options_map_skin', 'start_menu')).toBe('options_skins');
  });

  it('computes effective SFX & BGM volumes, cursor wrapping, random hero, and TitleLevel camera loop', () => {
    expect(
      resolveEffectiveAudioVolumes({ ...DEFAULT_SETTINGS, sfxEnabled: false, bgmEnabled: true, bgmVolume: 0.6 })
    ).toEqual({ sfx: 0, bgm: 0.6 });

    expect(stepCursor(0, -1, 5)).toBe(4);
    expect(stepCursor(4, 1, 5)).toBe(0);

    const randHero = pickRandomCharacter('mario');
    expect(randHero).not.toBe('mario');

    expect(advanceTitleCamera(100, 2000, 1.0, 50)).toBe(150);
    // Wraps back to 0 when reaching near world end
    expect(advanceTitleCamera(1460, 2000, 1.0, 50)).toBe(0);
  });
});








describe('Bowser axe without bridge tiles', () => {
  it('starts the final camera mode immediately when no bridge collapse is needed', () => {
    const st = makeCheatedState({});
    st.player.x = 100;
    st.player.y = 300;
    st.player.vx = 0;
    st.player.vy = 0;
    st.axe = { x: 100, y: 300, triggered: false };

    updateGameState(st, EMPTY_INPUT, EMPTY_INPUT, 1 / 60, {
      onChangeArea: () => {},
      onLevelClear: () => {},
      onPlayerDeath: () => {},
    });

    expect(st.axe.triggered).toBe(true);
    expect(st.player.goalState?.winMusicTrack).toBe('winCastle');
    expect(st.bridgeCollapse).toBeUndefined();
    expect(st.cameraKeepPlayerOnRight).toBe(true);
    expect(st.cameraForceScrollLeft).toBe(true);
  });
});

describe('Bowser axe real-boss registration parity', () => {
  it('does not collapse bridge tiles for BowserFake when no real Bowser is registered', () => {
    const st = makeCheatedState({});
    st.player.x = 100;
    st.player.y = 300;
    st.player.vx = 0;
    st.player.vy = 0;
    st.axe = { x: 100, y: 300, triggered: false };
    st.tiles[10][10].kind = 'bridge';
    const fake = makeEnemy('bowser_fake', 400, 300);
    st.enemies.push(fake);

    updateGameState(st, EMPTY_INPUT, EMPTY_INPUT, 1 / 60, {
      onChangeArea: () => {},
      onLevelClear: () => {},
      onPlayerDeath: () => {},
    });

    expect(st.axe.triggered).toBe(true);
    expect(st.player.goalState?.winMusicTrack).toBe('winCastle');
    expect(st.bridgeCollapse).toBeUndefined();
    expect(fake.state).toBe('active');
  });

  it('drops the real Bowser but leaves a BowserFake untouched after bridge collapse', () => {
    const st = makeCheatedState({});
    st.player.x = 100;
    st.player.y = 300;
    st.player.vx = 0;
    st.player.vy = 0;
    st.axe = { x: 100, y: 300, triggered: false };
    st.tiles[10][10].kind = 'bridge';
    const bowser = makeEnemy('bowser', 400, 300);
    const fake = makeEnemy('bowser_fake', 450, 300);
    st.enemies.push(bowser, fake);

    updateGameState(st, EMPTY_INPUT, EMPTY_INPUT, 1 / 60, {
      onChangeArea: () => {},
      onLevelClear: () => {},
      onPlayerDeath: () => {},
    });
    expect(st.bridgeCollapse?.tiles).toHaveLength(1);

    updateGameState(st, EMPTY_INPUT, EMPTY_INPUT, 0.05, {
      onChangeArea: () => {},
      onLevelClear: () => {},
      onPlayerDeath: () => {},
    });
    expect(st.bridgeCollapse?.tiles).toHaveLength(1);
    expect(bowser.bowserBridgePhase).toBe('breaking');

    updateGameState(st, EMPTY_INPUT, EMPTY_INPUT, 0.025, {
      onChangeArea: () => {},
      onLevelClear: () => {},
      onPlayerDeath: () => {},
    });
    expect(bowser.state).toBe('active');
    expect(bowser.bowserBridgePhase).toBe('falling');
    expect(bowser.gravityAffected).toBe(true);
    expect(bowser.vx).toBe(0);
    expect(fake.state).toBe('active');
  });
});
describe('Mario flagpole camera override', () => {
  it('pins the right scroll threshold to MarioBase after flag delay', () => {
    const st = makeCheatedState({});
    st.player.x = 400;
    st.player.vx = 0;
    st.player.goalState = { phase: 'flag_delay', timer: 0.3, flagY: 0 };
    st.cameraX = 100;

    updateGameState(st, EMPTY_INPUT, EMPTY_INPUT, 1 / 60, {
      onChangeArea: () => {},
      onLevelClear: () => {},
      onPlayerDeath: () => {},
    });

    expect(st.cameraRightScrollOverride).toBeCloseTo(306, 5);
  });
});

describe('Bowser axe camera boundary', () => {
  it('keeps the axe scroll limit until the bridge collapse has finished', () => {
    const st = makeCheatedState({});
    st.worldWidth = 1200;
    st.player.x = 800;
    st.axe = { x: 600, y: 300, triggered: true };
    st.bridgeCollapse = { tiles: [{ row: 10, col: 10 }], timer: 1 };

    updateCamera(st, 1 / 60);
    expect(st.cameraX).toBe(112);
    expect(st.cameraKeepPlayerOnRight).not.toBe(true);

    st.bridgeCollapse = undefined;
    updateCamera(st, 1 / 60);
    expect(st.cameraKeepPlayerOnRight).toBe(true);
    expect(st.cameraForceScrollLeft).toBe(true);
    expect(st.cameraX).toBeGreaterThan(112);
  });
});

describe('Bowser axe camera transition', () => {
  it('waits for bridge collapse before enabling the final scroll modes', () => {
    const st = makeCheatedState({});
    st.axe = { x: 500, y: 300, triggered: true };
    st.bridgeCollapse = { tiles: [{ row: 10, col: 10 }], timer: 1 };

    updateGameState(st, EMPTY_INPUT, EMPTY_INPUT, 1 / 60, {
      onChangeArea: () => {},
      onLevelClear: () => {},
      onPlayerDeath: () => {},
    });
    expect(st.cameraKeepPlayerOnRight).not.toBe(true);
    expect(st.cameraForceScrollLeft).not.toBe(true);

    st.bridgeCollapse = undefined;
    updateGameState(st, EMPTY_INPUT, EMPTY_INPUT, 1 / 60, {
      onChangeArea: () => {},
      onLevelClear: () => {},
      onPlayerDeath: () => {},
    });

    expect(st.cameraKeepPlayerOnRight).toBe(true);
    expect(st.cameraForceScrollLeft).toBe(true);
  });
});

describe('Teleporter camera recentering', () => {
  it('forces the camera to follow a teleport even when left scrolling is disabled', () => {
    const st = makeCheatedState({});
    st.worldWidth = 1200;
    st.player.x = 816;
    st.player.y = 352;
    st.player.vx = 0;
    st.player.vy = 0;
    st.cameraX = 300;
    st.cameraScrollsLeft = false;
    st.teleporters = [
      { col: 25, row: 10, kind: 'start', number: 1 },
      { col: 2, row: 10, kind: 'end', number: 1 },
    ];

    updateGameState(st, EMPTY_INPUT, EMPTY_INPUT, 1 / 60, {
      onChangeArea: () => {},
      onLevelClear: () => {},
      onPlayerDeath: () => {},
    });

    expect(st.player.x).toBe(80);
    expect(st.cameraX).toBe(0);
    expect(st.cameraScrollsLeft).toBe(false);
    expect(st.cameraForceShiftToPlayer).toBe(false);
  });
});

describe('Sophia hover thrusters', () => {
  const callbacks = {
    onChangeArea: () => {},
    onLevelClear: () => {},
    onPlayerDeath: () => {},
  };

  it('requires UPG_hover and a second jump press after takeoff', () => {
    const st = makeCheatedState({}, 'sophia');
    st.player.onGround = true;
    st.player.jumpsRemaining = 1;
    const jumpInput = { ...EMPTY_INPUT, jump: true };

    updateGameState(st, jumpInput, EMPTY_INPUT, 1 / 60, callbacks);
    expect(st.player.sophiaJumpReleased).toBe(false);
    expect(st.player.sophiaHovering).toBe(false);

    updateGameState(st, EMPTY_INPUT, jumpInput, 1 / 60, callbacks);
    expect(st.player.sophiaJumpReleased).toBe(true);

    updateGameState(st, jumpInput, EMPTY_INPUT, 1 / 60, callbacks);
    expect(st.player.sophiaHovering).toBe(false);
  });


  it('waits for the next 300ms drain tick when star power expires at zero fuel', () => {
    const st = makeCheatedState({}, 'sophia');
    st.player.onGround = false;
    st.player.y = 200;
    st.player.jumpsRemaining = 0;
    st.player.hoverFuel = 0;
    st.player.starTimer = 0.1;
    st.player.upgrades.push('UPG_hover');
    const jumpInput = { ...EMPTY_INPUT, jump: true };

    updateGameState(st, jumpInput, EMPTY_INPUT, 1 / 60, callbacks);
    expect(st.player.sophiaHovering).toBe(true);

    for (let frame = 0; frame < 10; frame++) {
      updateGameState(st, jumpInput, jumpInput, 1 / 60, callbacks);
    }
    expect(st.player.starTimer).toBe(0);
    expect(st.player.sophiaHovering).toBe(true);

    for (let frame = 0; frame < 10; frame++) {
      updateGameState(st, jumpInput, jumpInput, 1 / 60, callbacks);
    }
    expect(st.player.sophiaHovering).toBe(false);
  });

  it('activates with UPG_hover and consumes one unit every 300ms', () => {
    const st = makeCheatedState({}, 'sophia');
    st.player.onGround = true;
    st.player.jumpsRemaining = 1;
    st.player.upgrades.push('UPG_hover');
    const jumpInput = { ...EMPTY_INPUT, jump: true };

    updateGameState(st, jumpInput, EMPTY_INPUT, 1 / 60, callbacks);
    // Sophia's original BASE_VERT_TMR delays takeoff by 60ms.
    for (let frame = 0; frame < 3; frame++) {
      updateGameState(st, jumpInput, jumpInput, 1 / 60, callbacks);
    }
    updateGameState(st, EMPTY_INPUT, jumpInput, 1 / 60, callbacks);
    updateGameState(st, jumpInput, EMPTY_INPUT, 1 / 60, callbacks);
    expect(st.player.sophiaHovering).toBe(true);

    for (let frame = 0; frame < 20; frame++) {
      updateGameState(st, jumpInput, jumpInput, 1 / 60, callbacks);
    }
    expect(st.player.hoverFuel).toBe(7);

    updateGameState(st, EMPTY_INPUT, jumpInput, 1 / 60, callbacks);
    expect(st.player.sophiaHovering).toBe(false);
  });
});

describe('Sophia surface upgrade pickups', () => {
  it('stores the original wall, ceiling, and hover upgrade identifiers', () => {
    const st = makeCheatedState({}, 'sophia');

    expect(st.player.upgrades).toEqual([]);
    applyPickupToHero(st, 'UPG_wallClimb');
    applyPickupToHero(st, 'UPG_ceilingClimb');
    applyPickupToHero(st, 'UPG_hover');

    expect(st.player.upgrades).toEqual([
      'UPG_wallClimb',
      'UPG_ceilingClimb',
      'UPG_hover',
    ]);
  });
});

describe('Gameplay camera integration', () => {
  it('updates the gameplay camera exactly once per simulation step', () => {
    const st = makeCheatedState({});
    st.player.x = 300;
    st.player.vx = 0;
    st.cameraAutoScroll = true;
    st.cameraAutoScrollSpeed = 60;

    updateGameState(st, EMPTY_INPUT, EMPTY_INPUT, 1 / 60, {
      onChangeArea: () => {},
      onLevelClear: () => {},
      onPlayerDeath: () => {},
    });

    expect(st.cameraX).toBe(45);
  });
});

describe('Cheat modifiers integration', () => {
  it('freezes level countdown when infiniteTime cheat is enabled', () => {
    const st = makeCheatedState({ infiniteTime: true });
    const startTime = st.timeLeft;
    updateGameState(st, EMPTY_INPUT, EMPTY_INPUT, 0.5, {
      onChangeArea: () => {},
      onLevelClear: () => {},
      onPlayerDeath: () => {},
    });
    expect(st.timeLeft).toBe(startTime);
  });

  it('prevents damage when invincible cheat is active and allows Small Mario to break bricks when alwaysBreakBricks is active', () => {
    const st = makeCheatedState({ invincible: true, alwaysBreakBricks: true });
    expect(st.player.powerTier).toBe(0);

    damagePlayer(st, st.player.x + 20);
    expect(st.player.dead).toBe(false);
    expect(st.player.invulnTimer).toBe(0);

    const hit = hitBlockFromBelow(st, 3, 10, Boolean(st.activeCheats?.alwaysBreakBricks));
    expect(hit).toBe(true);
    expect(st.tiles[10][3].broken).toBe(true);
  });

  it('preserves weapon ammo when infiniteAmmo cheat is active', () => {
    const st = makeCheatedState({ infiniteAmmo: true }, 'simon');
    st.player.subWeapon = 'dagger';
    const startAmmo = st.player.ammo;
    handlePlayerCombat(st, { ...EMPTY_INPUT, run: true }, EMPTY_INPUT, 0.016);
    expect(st.player.ammo).toBe(startAmmo);
    expect(st.projectiles.length).toBeGreaterThan(0);
  });
});
