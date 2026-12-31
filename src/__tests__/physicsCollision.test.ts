import { describe, expect, it, vi } from 'vitest';
import { spawnBrickDebris, updateEffects } from '../engine/effects';
import { CHAR_META, DEFAULT_SETTINGS, TILE_SIZE } from '../data/catalog';
import { applyPickupToHero, collectPickups, handlePlayerCombat, updateProjectiles } from '../engine/combat';
import { updateCamera } from '../engine/camera';
import { damageEnemy, updateEnemiesAndHazards } from '../engine/enemies';
import { updateGameState, updateLevelClearPresentation } from '../engine/state';
import { InputSnapshot } from '../engine/input';
import { buildGameStateFromParsedLevel, createHeroEntity, getEnemyDimensions, makeEnemy } from '../engine/levels';
import { parseLevelDataXml, serializeAreaToXml } from '../engine/levelData';
import { CORNER_ROUNDING_AMOUNT, canOccupyBox, damagePlayer, findGoalBonus, finishSophiaCeilingJumpOnLanding, getHeroCollisionBounds, getMegaManSmallGapSupportY, hasMegaManSlideCeiling, spawnDebugPickup, spawnPickupFromBlock, canBreakBricksOnHeadHit, canInteractWithBlocksOnHeadHit, getSophiaVisibleGridGround, isSolidAt, hitBlockFromBelow, hitBlockWithProjectile, hitChargeKickGroundBlocks, resolveBlockPickupKind, updateFireBars, updatePlayerPhysics } from '../engine/physics';
import { attachSophiaToSurfaceImmediately, getSophiaGeometry, getSophiaRenderPose, getSophiaRenderTransform, setSophiaGeometry, startSophiaWallTransition } from '../engine/sophia';
import { assets } from '../engine/assets';
import { soundManager } from '../utils/audio';
import { CharacterId, GameState, PickupEntity, ProjectileEntity, SpringEntity, TileData, TileKind } from '../types';

function emptyInput(overrides: Partial<InputSnapshot> = {}): InputSnapshot {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    attack: false,
    special: false,
    run: false,
    start: false,
    select: false,
    ...overrides,
  };
}

function makeTile(kind: TileKind = 'empty', extra: Partial<TileData> = {}): TileData {
  return {
    kind,
    token: kind === 'brick' ? 'brickNormal' : kind === 'qblock' ? 'itemBlock' : kind === 'ground' ? 'groundBlock' : '0',
    mods: {},
    ...extra,
  };
}

function createTestState(
  charId: CharacterId = 'mario',
  cols = 20,
  rows = 15,
  powerTier: 0 | 1 | 2 = 0
): GameState {
  const tiles: TileData[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => makeTile('empty'))
  );
  // Solid floor on bottom row (row = rows - 1)
  for (let c = 0; c < cols; c++) {
    tiles[rows - 1][c] = makeTile('ground');
  }

  const player = createHeroEntity(charId, 0, TILE_SIZE * 5 + 16, (rows - 1) * TILE_SIZE, {
    powerTier,
  });
  player.onGround = true;

  return {
    mode: 'playing',
    campaignId: 'smb',
    levelId: '1-1',
    areaId: 'a',
    areaType: 'normal',
    themeNum: 1,
    themeSet: 1,
    score: 0,
    coins: 0,
    lives: 5,
    timeLeft: 400,
    hurryUp: false,
    stopwatchTimer: 0,
    cameraX: 0,
    cameraY: 0,
    worldWidth: cols * TILE_SIZE,
    worldHeight: rows * TILE_SIZE,
    rows,
    cols,
    tiles,
    scenery: [],
    pipeWarps: [],
    teleporters: [],
    spawners: [],
    platforms: [],
    springs: [],
    vines: [],
    fireBars: [],
    flagpole: null,
    axe: null,
    castleDoor: null,
    checkpoint: null,
    playerStart: { x: player.x, y: player.y },
    player,
    enemies: [],
    projectiles: [],
    pickups: [],
    effects: [],
    elapsedTime: 0,
    hitFreezeTimer: 0,
    activeEventBanner: null,
    eventBannerTimer: 0,
    isPlaytestingEditor: false,
    settingsSnapshot: DEFAULT_SETTINGS,
  } as GameState;
}


function activateTestChargeKickSlide(state: GameState): void {
  const player = state.player;
  player.slideEndX = player.x + 125;
  player.slideDirection = 1;
  player.slideTimer = 125 / 300;
  player.vx = 300;
  player.chargeKickActive = true;
  player.chargeKickSlideStarted = true;
  player.chargeKickElapsed = 0.2;
  player.chargeKickHitIds = ['enemy'];
  player.chargeKickGroundHitIds = ['brick'];
}

function expectChargeKickSlideEnded(state: GameState): void {
  const player = state.player;
  expect(player.slideEndX).toBeUndefined();
  expect(player.slideDirection).toBeUndefined();
  expect(player.slideTimer).toBe(0);
  expect(player.chargeKickActive).toBe(false);
  expect(player.chargeKickSlideStarted).toBe(false);
  expect(player.chargeKickElapsed).toBe(0);
  expect(player.chargeKickHitIds).toEqual([]);
  expect(player.chargeKickGroundHitIds).toEqual([]);
}

describe('Mega Man / Bass Charge Kick slide interruption lifecycle', () => {
  it.each(['megaman', 'bass'] as const)('ends the slide when %s attaches to a vine', character => {
    const state = createTestState(character);
    const player = state.player;
    player.x = 160;
    player.y = 160;
    player.onGround = false;
    activateTestChargeKickSlide(state);
    state.vines.push({ id: 'interrupt-vine', x: 160, y: 200, topY: 50, targetTopY: 50, yStart: 168, active: true });

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.climbingVine).toBe(true);
    expect(player.vineId).toBe('interrupt-vine');
    expectChargeKickSlideEnded(state);
  });

  it.each(['megaman', 'bass'] as const)('ends the slide immediately when %s takes non-fatal damage', character => {
    const state = createTestState(character, 20, 15, 1);
    activateTestChargeKickSlide(state);
    damagePlayer(state, state.player.x + 100);
    expectChargeKickSlideEnded(state);
    expect(state.player.dead).toBe(false);
  });

  it.each(['megaman', 'bass'] as const)('ends the slide immediately when %s dies', character => {
    const state = createTestState(character);
    activateTestChargeKickSlide(state);
    damagePlayer(state, undefined, true);
    expectChargeKickSlideEnded(state);
    expect(state.player.dead).toBe(true);
  });

  it.each([
    { character: 'megaman', dir: 'down', x: 160, y: 448, col: 4, row: 14, input: { down: true } },
    { character: 'bass', dir: 'right', x: 144, y: 448, col: 5, row: 13, input: { right: true } },
  ] as const)('ends the slide when $character enters a $dir pipe', ({ character, x, y, col, row, dir, input }) => {
    const state = createTestState(character);
    const player = state.player;
    player.x = x;
    player.y = y;
    player.onGround = true;
    activateTestChargeKickSlide(state);
    state.pipeWarps.push({ col, row, dir, dest: 'b', number: 1 });

    updatePlayerPhysics(state, emptyInput(input), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.pipeState).toMatchObject({ phase: 'enter', dir, dest: 'b' });
    expectChargeKickSlideEnded(state);
  });

  it.each(['megaman', 'bass'] as const)('ends the slide when %s reaches the flagpole goal', character => {
    const state = createTestState(character);
    const player = state.player;
    player.x = 160;
    player.y = 448;
    player.onGround = true;
    activateTestChargeKickSlide(state);
    state.flagpole = { x: 160, topY: 0, bottomY: 480, flagY: 100, triggered: false };

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.goalState?.phase).toBe('sliding');
    expectChargeKickSlideEnded(state);
  });

  it.each(['megaman', 'bass'] as const)('ends the slide when %s activates the castle axe goal', character => {
    const state = createTestState(character);
    const player = state.player;
    activateTestChargeKickSlide(state);
    state.axe = { x: player.x, y: player.y, triggered: false };

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.goalState?.phase).toBe('walking');
    expect(state.axe?.triggeredAt).toBe(state.elapsedTime);
    expectChargeKickSlideEnded(state);
  });

  it('starts the source bridge sequence only when a live Bowser is present', () => {
    const state = createTestState('mario');
    const player = state.player;
    const bowser = makeEnemy('bowser', 480, 400);
    state.enemies.push(bowser);
    state.tiles[12]![10] = makeTile('bridge');
    state.tiles[12]![11] = makeTile('bridge');
    state.tiles[12]![12] = makeTile('bridge');
    state.axe = { x: player.x, y: player.y, triggered: false };
    vi.spyOn(assets, 'getClip').mockReturnValue({
      labels: { breakStart: 2 },
      frames: [{}, {}, {}, {}] as never[],
    });

    try {
      updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

      expect(player.goalState?.phase).toBe('bridge_break');
      expect(state.bridgeCollapse?.tiles).toHaveLength(3);
      expect(bowser.bowserBridgePhase).toBe('breaking');
      expect(bowser.bowserBridgeFrame).toBe('fallStart');
      expect(bowser.gravityAffected).toBe(false);
      expect(bowser.vx).toBe(0);
      expect(bowser.vy).toBe(0);

      updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.075, NOOP_CALLBACKS);
      updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.075, NOOP_CALLBACKS);
      updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.075, NOOP_CALLBACKS);
      expect(state.bridgeCollapse).toBeUndefined();
      expect(player.goalState?.phase).toBe('walking');
      expect(bowser.bowserBridgePhase).toBe('falling');
      expect(bowser.bowserBridgeFrame).toBe('fallEnd');
      expect(state.effects.filter(effect => effect.kind === 'bridge_break_clip')).toHaveLength(3);
      expect(state.effects.filter(effect => effect.kind === 'bridge_break_clip')).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            bridgeClipFrameStart: 1,
            bridgeClipFrameEnd: 3,
            bridgeClipFrameInterval: 0.05,
          }),
        ]),
      );
      expect(state.effects.find(effect => effect.kind === 'bridge_break_clip')?.maxAge).toBeCloseTo(0.15);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('does not hold the player in bridge-break state when Bowser is already absent', () => {
    const state = createTestState('mario');
    state.axe = { x: state.player.x, y: state.player.y, triggered: false };

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(state.player.goalState?.phase).toBe('walking');
    expect(state.bridgeCollapse).toBeUndefined();
    expect(state.axe?.triggered).toBe(true);
  });

});

const NOOP_CALLBACKS = {
  onChangeArea: () => {},
  onLevelClear: () => {},
  onPlayerDeath: () => {},
};

describe('SpringRed character queue lifecycle', () => {
  it('holds the character, then restores horizontal velocity and launches at brownEnd', () => {
    const state = createTestState('mario');
    const spring: SpringEntity = {
      id: 'spring-test', x: 160, y: 400, width: 28, height: 32,
      kind: 'red' as const, compressTimer: 0,
    };
    state.springs.push(spring);
    state.player.x = 160;
    state.player.y = 368;
    state.player.vx = 90;
    state.player.vy = 0;
    state.player.onGround = false;

    updateGameState(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(spring.compressTimer).toBe(0.2);
    expect(spring.pendingPlayerVx).toBe(90);
    expect(state.player.vx).toBe(0);
    expect(state.player.vy).toBe(0);

    for (let tick = 0; tick < 12 && spring.pendingPlayerVx !== undefined; tick++) {
      updateGameState(state, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);
    }
    expect(spring.pendingPlayerVx).toBeUndefined();
    expect(state.player.vx).toBe(90);
    expect(state.player.vy).toBe(-500);
    expect(state.player.onGround).toBe(false);
  });

  it('applies the original boosted impulse for every playable character', () => {
    const cases: Array<[CharacterId, SpringEntity['kind'], number]> = [
      ['mario', 'red', 1000], ['sophia', 'red', 1000],
      ['mario', 'green', 2750], ['luigi', 'green', 2750],
      ['megaman', 'green', 3000], ['bass', 'green', 3000],
      ['bill', 'green', 2150], ['link', 'green', 2750],
      ['ryu', 'green', 2750], ['samus', 'green', 1750],
      ['simon', 'green', 4250], ['sophia', 'green', 3500],
    ];

    for (const [character, kind, expectedPower] of cases) {
      const state = createTestState(character);
      const spring: SpringEntity = {
        id: 'spring-boost-test', x: 160, y: 400, width: 28, height: 32,
        kind, compressTimer: 0.2, pendingPlayerVx: 75, pendingPlayerX: 160,
      };
      state.springs.push(spring);
      updateGameState(state, { ...emptyInput(), jump: true }, emptyInput(), 0.05, NOOP_CALLBACKS);
      for (let tick = 0; tick < 8 && spring.pendingPlayerVx !== undefined; tick++) {
        updateGameState(state, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);
      }
      expect(state.player.vy, character + '/' + kind).toBe(-expectedPower);
      expect(state.player.vx).toBe(75);
      expect(state.player.springBoost).toBe(false);
      expect(spring.pendingPlayerVx).toBeUndefined();
    }
  });
  it('starts Ryu spring flip for 400ms but does not override an active attack', () => {
    const state = createTestState('ryu');
    const spring: SpringEntity = {
      id: 'ryu-spring', x: 160, y: 400, width: 28, height: 32,
      kind: 'red', compressTimer: 0, pendingPlayerVx: 0, pendingPlayerX: 160,
    };
    state.springs.push(spring);
    updateGameState(state, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);
    expect(state.player.ryuSpringFlipTimer).toBeCloseTo(0.4);
    expect(state.player.ryuSpringFlipActive).toBe(true);
    expect(state.player.ryuSpringFlipElapsed).toBe(0);
    for (let tick = 0; tick < 8; tick++) {
      updateGameState(state, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);
    }
    expect(state.player.ryuSpringFlipTimer).toBeCloseTo(0, 8);
    expect(state.player.ryuSpringFlipActive).toBe(true);
    expect(state.player.ryuSpringFlipElapsed).toBeCloseTo(0.4);

    const landing = createTestState('ryu');
    const landingSpring: SpringEntity = {
      id: 'ryu-landing-spring', x: 160, y: 400, width: 28, height: 32,
      kind: 'red', compressTimer: 0, pendingPlayerVx: 0, pendingPlayerX: 160,
    };
    landing.springs.push(landingSpring);
    updateGameState(landing, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);
    landing.player.y = (landing.rows - 1) * TILE_SIZE;
    landing.player.vy = 200;
    updateGameState(landing, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);
    expect(landing.player.onGround).toBe(true);
    expect(landing.player.ryuSpringFlipActive).toBe(false);
    expect(landing.player.ryuSpringFlipElapsed).toBeUndefined();

    const attacking = createTestState('ryu');
    attacking.player.attackTimer = 0.2;
    const attackSpring: SpringEntity = {
      id: 'ryu-attack-spring', x: 160, y: 400, width: 28, height: 32,
      kind: 'green', compressTimer: 0, pendingPlayerVx: 0, pendingPlayerX: 160,
    };
    attacking.springs.push(attackSpring);
    updateGameState(attacking, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);
    expect(attacking.player.ryuSpringFlipTimer).toBeUndefined();
  });

  it('enables Simon modern movement state after a green spring until landing', () => {
    const state = createTestState('simon');
    const spring: SpringEntity = {
      id: 'simon-green-spring', x: 160, y: 400, width: 28, height: 32,
      kind: 'green', compressTimer: 0, pendingPlayerVx: 0, pendingPlayerX: 160,
    };
    state.settingsSnapshot = { ...DEFAULT_SETTINGS, powerupMode: 'classic' };
    state.springs.push(spring);
    updateGameState(state, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);
    expect(state.player.launchedFromGreenSpring).toBe(true);
    updateGameState(state, emptyInput({ left: true }), emptyInput(), 0.05, NOOP_CALLBACKS);
    expect(state.player.vx).toBe(-150);
    updateGameState(state, emptyInput(), emptyInput({ left: true }), 0.05, NOOP_CALLBACKS);
    expect(state.player.vx).toBe(0);

    state.player.y = (state.rows - 1) * TILE_SIZE;
    state.player.vy = 200;
    state.player.onGround = false;
    updateGameState(state, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);
    expect(state.player.onGround).toBe(true);
    expect(state.player.launchedFromGreenSpring).toBe(false);
  });

  it('uses Simon original gravity and vertical speed limits in air and underwater', () => {
    const air = createTestState('simon');
    air.player.y = 200;
    air.player.onGround = false;
    air.player.vy = -1000;
    updateGameState(air, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);
    expect(air.player.vy).toBeCloseTo(-925, 5);

    const water = createTestState('simon');
    water.areaType = 'water';
    water.player.y = 200;
    water.player.onGround = false;
    water.player.vy = -1000;
    updateGameState(water, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);
    expect(water.player.vy).toBeCloseTo(-962.5, 5);

    const falling = createTestState('simon');
    falling.player.y = 200;
    falling.player.onGround = false;
    falling.player.vy = 1900;
    updateGameState(falling, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);
    expect(falling.player.vy).toBeCloseTo(1975, 5);
  });

  it('lets Fly land on a spring as ordinary ground without activating the character queue', () => {
    const state = createTestState('mario');
    const spring: SpringEntity = {
      id: 'spring-test', x: 160, y: 400, width: 28, height: 32,
      kind: 'red' as const, compressTimer: 0,
    };
    state.springs.push(spring);
    const fly = makeEnemy('fly', 160, 366);
    fly.vy = 150;
    fly.flyOnGround = false;
    state.enemies.push(fly);

    updateGameState(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(fly.y).toBe(368);
    expect(fly.vy).toBe(0);
    expect(fly.flyOnGround).toBe(true);
    expect(fly.jumpTimer).toBe(0.15);
    expect(spring.compressTimer).toBe(0);
    expect(spring.pendingPlayerVx).toBeUndefined();
  });
});
describe('Simon Stopwatch enemy timer pause', () => {
  it('pauses enemy status and combat timers, then resumes them after the Stopwatch expires', () => {
    const state = createTestState('simon');
    state.stopwatchTimer = 0.5;
    const enemy = makeEnemy('goomba', 450, 400);
    enemy.state = 'frozen';
    enemy.frozenTimer = 0.8;
    enemy.stoppedTimer = 0.6;
    enemy.hitFlashTimer = 0.4;
    enemy.ryuHitDelayTimer = 0.3;
    state.enemies.push(enemy);

    updateEnemiesAndHazards(state, 0.1);

    expect(state.stopwatchTimer).toBeCloseTo(0.4);
    expect(enemy.frozenTimer).toBe(0.8);
    expect(enemy.stoppedTimer).toBe(0.6);
    expect(enemy.hitFlashTimer).toBe(0.4);
    expect(enemy.ryuHitDelayTimer).toBe(0.3);

    updateEnemiesAndHazards({ ...state, stopwatchTimer: 0 }, 0.1);

    expect(enemy.frozenTimer).toBeCloseTo(0.7);
    expect(enemy.stoppedTimer).toBeCloseTo(0.5);
    expect(enemy.hitFlashTimer).toBeCloseTo(0.3);
    expect(enemy.ryuHitDelayTimer).toBeCloseTo(0.2);
  });
});

describe('original pickup behavior', () => {
  it('resolves every original campaign ContainedItem identifier to its own pickup', () => {
    const player = createTestState('sophia').player;
    const cases: Array<[string, string]> = [
      ['Coin', 'coin'],
      ['MultiCoin', 'coin'],
      ['Mushroom', 'mushroom'],
      ['OneUpMushroom', 'oneUp'],
      ['PoisonMushroom', 'poisonMushroom'],
      ['Star', 'star'],
      ['Clock', 'clock'],
      ['Wing', 'wing'],
      ['HudsonBee', 'hudsonBee'],
      ['Atom', 'atom'],
      ['ExplodingRabbit', 'explodingRabbit'],
      ['Hammer', 'hammer'],
      ['Vine', 'vine'],
    ];

    for (const [source, expected] of cases) {
      expect(resolveBlockPickupKind(source, player, false), source).toBe(expected);
    }
  });

  it('adds 100 seconds for Clock instead of freezing enemies', () => {
    const state = createTestState('sophia');
    state.timeLeft = 42;
    state.stopwatchTimer = 0;
    state.hurryUp = true;

    applyPickupToHero(state, 'clock');

    expect(state.timeLeft).toBe(142);
    expect(state.stopwatchTimer).toBe(0);
    expect(state.hurryUp).toBe(false);
  });

  it('creates the original attached 10-second HammerWeapon without changing power tier', () => {
    const state = createTestState('sophia');
    state.player.powerTier = 0;

    applyPickupToHero(state, 'hammer');

    expect(state.player.hammerWeaponTimer).toBe(10);
    expect(state.player.hammerWeaponPose).toBe('above');
    expect(state.player.powerTier).toBe(0);
    expect(state.player.upgrades).not.toContain('hammer');
  });

  it('uses the attached HammerWeapon hitbox to kill an enemy above Sophia', () => {
    const state = createTestState('sophia');
    state.player.x = 120;
    state.player.y = 160;
    state.player.height = 48;
    state.player.hammerWeaponTimer = 1;
    state.player.hammerWeaponFrameTimer = 0.075;
    state.player.hammerWeaponPose = 'above';
    const enemy = makeEnemy('goomba', 120, 112);
    state.enemies.push(enemy);

    updateEnemiesAndHazards(state, 1 / 60);

    expect(enemy.state).toBe('dead');
  });

  it('forces the player into water for the original 10-second Wing duration', () => {
    const state = createTestState('sophia');
    state.areaType = 'normal';
    state.player.inWater = false;

    applyPickupToHero(state, 'wing');

    expect(state.player.wingTimer).toBe(10);
    expect(state.player.inWater).toBe(true);
    expect(state.player.upgrades).not.toContain('highJump');
  });

  it('restores normal movement after the 10-second Wing water timer expires', () => {
    const state = createTestState('sophia');
    state.player.wingTimer = 0.05;
    state.player.inWater = true;
    state.areaType = 'normal';

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.1, NOOP_CALLBACKS);

    expect(state.player.wingTimer).toBe(0);
    expect(state.player.inWater).toBe(false);
  });

  it('distinguishes Exploding Rabbit full-powerup from Atom screen-clear', () => {
    const state = createTestState('sophia');
    state.settingsSnapshot = { ...DEFAULT_SETTINGS, classicUpgrades: true, sophiaWeapon: 'triple_missile' };

    applyPickupToHero(state, 'explodingRabbit');

    expect(state.player.powerTier).toBe(2);
    expect(state.player.upgrades).toEqual(expect.arrayContaining([
      'hyper', 'UPG_hover', 'crusher', 'UPG_wallClimb', 'UPG_ceilingClimb',
    ]));
    expect(state.player.unlockedWeapons).toContain('sophia_missile');
    expect(state.player.subWeapon).toBe('sophia_missile');

    const atomState = createTestState('sophia');
    const visibleEnemy = makeEnemy('goomba', 120, 120);
    const offscreenEnemy = makeEnemy('goomba', 720, 120);
    atomState.enemies.push(visibleEnemy, offscreenEnemy);

    applyPickupToHero(atomState, 'atom');

    expect(visibleEnemy.state).toBe('dead');
    expect(offscreenEnemy.state).not.toBe('dead');
  });

  it('full-powers modern Sophia without applying the classic Fire Flower tier', () => {
    const state = createTestState('sophia');
    state.settingsSnapshot = { ...DEFAULT_SETTINGS, classicUpgrades: false, powerupMode: 'modern' };

    applyPickupToHero(state, 'explodingRabbit');

    expect(state.player.powerTier).toBe(1);
    expect(state.player.upgrades).toEqual(expect.arrayContaining([
      'hyper', 'UPG_hover', 'crusher', 'UPG_wallClimb', 'UPG_ceilingClimb',
    ]));
    expect(state.player.unlockedWeapons).not.toContain('sophia_missile');
    expect(state.player.hoverFuel).toBe(state.player.maxHoverFuel);
    expect(state.player.sophiaMissileAmmo).toBe(60);
    expect(state.player.sophiaHomingMissileAmmo).toBe(20);
  });

  it('wraps Sophia to an eligible tier after every available upgrade has been revealed', () => {
    const player = createTestState('sophia').player;
    player.powerTier = 1;

    expect(resolveBlockPickupKind('Mushroom', player, false, () => 0)).toBe('UPG_hover');
    expect(resolveBlockPickupKind('Mushroom', player, false, () => 0)).toBe('UPG_crusher');
    expect(resolveBlockPickupKind('Mushroom', player, false, () => 0)).toBe('UPG_wallClimb');
    expect(player.sophiaViewedUpgrades).toEqual([]);
    expect(player.sophiaAvailableUpgrades).toEqual(['UPG_hover', 'UPG_crusher', 'UPG_wallClimb']);

    expect(resolveBlockPickupKind('Mushroom', player, false, () => 0)).toBe('UPG_hover');
    expect(player.sophiaViewedUpgrades).toEqual(['UPG_hover']);
  });

  it('uses the original modern Sophia upgrade pool for ordinary red Mushroom ItemBlocks', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.powerTier = 1;
    player.upgrades.push('hyper');

    // Brick.addObj() calls Pickup.generateNextUpgrade() for IT_MUSHROOM_RED.
    expect(resolveBlockPickupKind('Mushroom', player, false, () => 0)).toBe('UPG_hover');
    expect(player.sophiaAvailableUpgrades).toEqual(['UPG_crusher', 'UPG_wallClimb']);
    expect(player.sophiaViewedUpgrades).toEqual(['UPG_hover']);
    // A reveal consumes availability immediately, before collection.
    expect(resolveBlockPickupKind('Mushroom', player, false, () => 0)).toBe('UPG_crusher');
    expect(player.sophiaAvailableUpgrades).toEqual(['UPG_wallClimb']);
    expect(player.sophiaViewedUpgrades).toEqual(['UPG_hover', 'UPG_crusher']);
    player.upgrades.push('UPG_hover', 'crusher');
    expect(resolveBlockPickupKind('Mushroom', player, false, () => 0)).toBe('UPG_wallClimb');
    applyPickupToHero(state, 'UPG_wallClimb');
    expect(player.survivalObtainedUpgrades).toContain('UPG_wallClimb');
    expect(player.sophiaAvailableUpgrades).toEqual(['UPG_hover', 'UPG_crusher', 'UPG_ceilingClimb']);
    expect(resolveBlockPickupKind('Mushroom', player, false, () => 0)).toBe('UPG_ceilingClimb');
    applyPickupToHero(state, 'UPG_ceilingClimb');
    expect(resolveBlockPickupKind('Mushroom', player, false, () => 0)).toBe('REG_homingMissileAmmo');
    expect(resolveBlockPickupKind('Mushroom', player, false, () => 0.99)).toBe('REG_missileAmmo');
  });

  it('applies Varia Suit palette upgrade and protects Samus from rotating FireBars', () => {
    const state = createTestState('samus');
    state.player.hp = 2;
    applyPickupToHero(state, 'UPG_variaSuit');
    expect(state.player.upgrades).toContain('variaSuit');

    state.fireBars.push({ id: 'firebar', x: state.player.x, y: state.player.y - 20, angle: 0, speed: 1.65, length: 6 });
    updateFireBars(state, 0.1);

    expect(state.player.hp).toBe(2);
    expect(state.player.invulnTimer).toBe(0);
    expect(state.fireBars[0].angle).toBeCloseTo(0.165);
  });

  it('damages Samus on FireBar contact without Varia Suit', () => {
    const state = createTestState('samus');
    state.player.hp = 2;
    state.fireBars.push({ id: 'firebar', x: state.player.x, y: state.player.y - 20, angle: 0, speed: 1.65, length: 6 });

    updateFireBars(state, 0.1);

    expect(state.player.hp).toBe(1);
    expect(state.player.invulnTimer).toBeGreaterThan(0);
  });

  it('matches Classic Samus missile-mode toggles and primary fire', () => {
    const state = createTestState('samus');
    state.settingsSnapshot = { ...DEFAULT_SETTINGS, powerupMode: 'classic' };
    applyPickupToHero(state, 'UPG_missile');
    state.player.samusMissileAmmo = 2;

    handlePlayerCombat(state, emptyInput({ special: true }), emptyInput(), 1 / 60);
    expect(state.player.samusMissileMode).toBe(true);

    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
    expect(state.projectiles.at(-1)).toMatchObject({
      kind: 'missile',
      attackId: 'samus_missile',
      owner: 'player',
    });
    expect(state.player.samusMissileAmmo).toBe(1);

    handlePlayerCombat(state, emptyInput({ select: true }), emptyInput(), 1 / 60);
    expect(state.player.samusMissileMode).toBe(false);

    state.player.attackCooldown = 0;
    const before = state.projectiles.length;
    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
    expect(state.projectiles).toHaveLength(before + 1);
    expect(state.projectiles.at(-1)?.kind).toBe('samus_beam');
  });

  it('keeps Classic Samus from firing missiles while in Morph Ball', () => {
    const state = createTestState('samus');
    state.settingsSnapshot = { ...DEFAULT_SETTINGS, powerupMode: 'classic' };
    applyPickupToHero(state, 'UPG_missile');
    applyPickupToHero(state, 'UPG_bomb');
    expect(state.player.upgrades).toContain('bomb');
    state.player.samusMissileAmmo = 1;
    state.player.samusMissileMode = true;
    state.player.morphBall = true;

    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);

    expect(state.projectiles.at(-1)?.kind).toBe('morph_bomb');
    expect(state.player.samusMissileAmmo).toBe(1);
  });

  it('wires Samus Screw Attack pickup to the airborne spin hitbox and excludes Bowser', () => {
    const state = createTestState('samus');
    applyPickupToHero(state, 'UPG_screwAttack');
    expect(state.player.upgrades).toContain('screwAttack');
    expect(state.player.survivalObtainedUpgrades ?? []).toContain('UPG_screwAttack');

    state.player.x = 200;
    state.player.y = 200;
    state.player.onGround = false;
    state.player.samusFlipActive = true;
    const goomba = makeEnemy('goomba', 200, 180);
    const koopa = makeEnemy('koopa_green', 200, 180);
    const bowser = makeEnemy('bowser', 200, 180);
    const bowserHp = bowser.hp;
    state.enemies.push(goomba, koopa, bowser);

    handlePlayerCombat(state, emptyInput(), emptyInput(), 1 / 60);

    expect(goomba.state).toBe('dead');
    expect(koopa.state).toBe('dead');
    expect(bowser.hp).toBe(bowserHp);
    expect(bowser.state).toBe('active');

    const starState = createTestState('samus');
    applyPickupToHero(starState, 'UPG_screwAttack');
    starState.player.x = 200;
    starState.player.y = 200;
    starState.player.onGround = false;
    starState.player.samusFlipActive = true;
    starState.player.starTimer = 1;
    const starTarget = makeEnemy('goomba', 200, 180);
    const starTargetHp = starTarget.hp;
    starState.enemies.push(starTarget);
    handlePlayerCombat(starState, emptyInput(), emptyInput(), 1 / 60);
    expect(starTarget.hp).toBe(starTargetHp);
    expect(starTarget.state).toBe('active');
  });

  it('applies mutually exclusive Samus Ice/Wave Beam pickups and records canonical Survival IDs', () => {
    const state = createTestState('samus');

    applyPickupToHero(state, 'UPG_iceBeam');
    expect(state.player.upgrades).toContain('iceBeam');
    expect(state.player.upgrades).not.toContain('waveBeam');
    expect(state.player.survivalObtainedUpgrades).toEqual(['UPG_iceBeam']);

    applyPickupToHero(state, 'UPG_waveBeam');
    expect(state.player.upgrades).toContain('waveBeam');
    expect(state.player.upgrades).not.toContain('iceBeam');
    expect(state.player.survivalObtainedUpgrades).toEqual(['UPG_iceBeam', 'UPG_waveBeam']);
  });
});

describe('Samus Screw Attack flip lifecycle', () => {
  it('activates after rising 60px and ends when descending through that threshold', () => {
    const rising = createTestState('samus');
    rising.player.onGround = false;
    rising.player.y = 239;
    rising.player.vy = -100;
    rising.player.samusFlipStartY = 240;
    updatePlayerPhysics(rising, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(rising.player.samusFlipActive).toBe(true);

    const falling = createTestState('samus');
    falling.player.onGround = false;
    falling.player.y = 241;
    falling.player.vy = 100;
    falling.player.samusFlipStartY = 240;
    falling.player.samusFlipActive = true;
    updatePlayerPhysics(falling, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(falling.player.samusFlipActive).toBe(false);
    expect(falling.player.samusFlipStartY).toBeUndefined();
  });

  it('plays the source Screw Attack sound once at flipStart, including under Star Power', () => {
    const state = createTestState('samus');
    state.player.onGround = false;
    state.player.y = 239;
    state.player.vy = -100;
    state.player.samusFlipStartY = 240;
    state.player.upgrades = ['screwAttack'];
    state.player.starTimer = 1;
    const playSound = vi.spyOn(soundManager, 'playSound');

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(playSound).toHaveBeenCalledTimes(1);
    expect(playSound).toHaveBeenCalledWith('samusScrewAttack');
    playSound.mockRestore();
  });

  it('keeps the Screw Attack palette clock running behind Star Power once started', () => {
    const state = createTestState('samus');
    state.player.onGround = false;
    state.player.y = 200;
    state.player.vy = -100;
    state.player.samusFlipStartY = 240;
    state.player.samusFlipActive = true;
    state.player.samusScrewAttackFlashActive = true;
    state.player.upgrades = ['screwAttack'];

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 30, NOOP_CALLBACKS);
    expect(state.player.samusScrewAttackFlashElapsed).toBeCloseTo(1 / 30);
    state.player.starTimer = 1;
    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 30, NOOP_CALLBACKS);
    expect(state.player.samusScrewAttackFlashElapsed).toBeCloseTo(2 / 30);
  });

  it('keeps Screw Attack active under Star Power and reveals its palette when Star Power ends', () => {
    const state = createTestState('samus');
    state.player.onGround = false;
    state.player.y = 239;
    state.player.vy = -100;
    state.player.samusFlipStartY = 240;
    state.player.upgrades = ['screwAttack'];
    state.player.starTimer = 1;

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(state.player.samusFlipActive).toBe(true);
    expect(state.player.samusScrewAttackFlashActive).toBe(true);
    expect(state.player.samusScrewAttackFlashElapsed).toBeCloseTo(1 / 60);

    state.player.starTimer = 0;
    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(state.player.samusScrewAttackFlashActive).toBe(true);
    expect(state.player.samusScrewAttackFlashElapsed).toBeCloseTo(2 / 60);
  });

  it('preserves Samus flash phase across damage and a later Screw Attack flip', () => {
    const state = createTestState('samus');
    state.player.powerTier = 1;
    state.player.hp = 2;
    state.player.maxHp = 2;
    state.player.samusScrewAttackFlashElapsed = 0.125;
    state.player.samusScrewAttackFlashActive = true;
    state.player.samusFlipActive = true;

    damagePlayer(state, 500);
    expect(state.player.samusScrewAttackFlashElapsed).toBeCloseTo(0.125);

    state.player.onGround = false;
    state.player.y = 239;
    state.player.vy = -100;
    state.player.samusFlipStartY = 240;
    state.player.upgrades = ['screwAttack'];
    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(state.player.samusFlipActive).toBe(true);
    expect(state.player.samusScrewAttackFlashActive).toBe(true);
    expect(state.player.samusScrewAttackFlashElapsed).toBeCloseTo(0.125 + 1 / 60);
  });

  it.each([
    { name: 'Up input', input: { up: true } },
    { name: 'primary fire', input: { attack: true } },
  ])('ends the flip on $name', ({ input }) => {
    const state = createTestState('samus');
    state.player.onGround = false;
    state.player.y = 200;
    state.player.vy = -100;
    state.player.samusFlipStartY = 240;
    state.player.samusFlipActive = true;
    updatePlayerPhysics(state, emptyInput(input), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(state.player.samusFlipActive).toBe(false);
    expect(state.player.samusFlipStartY).toBeUndefined();
  });

  it('ends the flip when the shooting pose is active', () => {
    const state = createTestState('samus');
    state.player.onGround = false;
    state.player.y = 200;
    state.player.vy = -100;
    state.player.samusFlipStartY = 240;
    state.player.samusFlipActive = true;
    state.player.shootAnimTimer = 0.1;
    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(state.player.samusFlipActive).toBe(false);
    expect(state.player.samusFlipStartY).toBeUndefined();
  });
});

describe('Link sword source damage levels', () => {
  it.each([
    { name: 'base sword', skinNum: 0, powerTier: 0, upgrades: [], expectedDamage: 2 },
    { name: 'Mushroom sword', skinNum: 0, powerTier: 1, upgrades: [], expectedDamage: 2.75 },
    { name: 'Magic Sword', skinNum: 0, powerTier: 2, upgrades: ['magicSword'], expectedDamage: 4 },
    { name: 'Zelda NES base sword', skinNum: 4, powerTier: 0, upgrades: [], expectedDamage: 1.5 },
    { name: 'Zelda SNES Mushroom sword', skinNum: 1, powerTier: 1, upgrades: [], expectedDamage: 2.25 },
    { name: 'Zelda GB Magic Sword', skinNum: 5, powerTier: 2, upgrades: ['magicSword'], expectedDamage: 3.5 },
  ])('applies $name damage using the source 100:1 normalization', ({ skinNum, powerTier, upgrades, expectedDamage }) => {
    const state = createTestState('link');
    state.player.x = 200;
    state.player.y = 200;
    state.player.facing = 1;
    state.player.skinNum = skinNum;
    state.player.powerTier = powerTier as 0 | 1 | 2;
    state.player.upgrades = upgrades;
    const target = makeEnemy('goomba', 230, 190);
    target.hp = 10;
    target.maxHp = 10;
    state.enemies.push(target);

    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);

    expect(target.hp).toBeCloseTo(10 - expectedDamage);
  });
});

describe('SWF hRect hitboxes & collision physics', () => {
  it('follows the player at the original center threshold and clamps to world bounds', () => {
    const state = createTestState('mario', 32);
    state.player.x = 300;
    updateCamera(state, 1 / 60);
    expect(state.cameraX).toBe(44);
    expect(state.player.x - state.cameraX).toBe(256);

    state.player.x = 240;
    updateCamera(state, 1 / 60);
    expect(state.cameraX).toBe(0);

    state.player.x = 1200;
    updateCamera(state, 1 / 60);
    expect(state.cameraX).toBe(state.worldWidth - 512);
  });

  it('keeps the original right-only edge and supports 100px/s auto-scroll', () => {
    const state = createTestState('mario', 32);
    state.cameraScrollsLeft = false;
    state.player.x = 250;
    updateCamera(state, 1 / 60);
    expect(state.cameraX).toBe(10);
    state.player.x = 300;
    updateCamera(state, 1 / 60);
    expect(state.cameraX).toBe(60);

    state.cameraAutoScroll = true;
    state.cameraX = 0;
    state.player.x = 100;
    updateCamera(state, 0.5);
    expect(state.cameraX).toBe(50);
    expect(state.player.x).toBe(150);
  });

  it('preserves the original 6px invisible wall at both world edges', () => {
    const leftState = createTestState('mario', 20);
    leftState.player.x = leftState.player.width / 2 + 2;
    leftState.player.vx = -120;
    updatePlayerPhysics(leftState, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(leftState.player.x - leftState.player.width / 2).toBe(6);
    expect(leftState.player.vx).toBe(0);

    const rightState = createTestState('mario', 20);
    rightState.player.x = rightState.worldWidth - rightState.player.width / 2 - 2;
    rightState.player.vx = 120;
    updatePlayerPhysics(rightState, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(rightState.worldWidth - (rightState.player.x + rightState.player.width / 2)).toBe(6);
    expect(rightState.player.vx).toBe(0);
  });

  it('uses remaining-time digits for sequential 1/3/6 fireworks and delays level clear', () => {
    const state = createTestState();
    state.timeLeft = 3;
    state.flagpole = { x: 100, topY: 0, bottomY: 480, flagY: 200, triggered: true };
    state.castleFlag = { x: 220, y: 120, endY: 92 };
    state.player.x = 300;
    state.player.goalState = { phase: 'walking', timer: 0, flagY: 200 };
    let cleared = 0;
    const callbacks = { ...NOOP_CALLBACKS, onLevelClear: () => { cleared++; } };

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, callbacks);
    expect(state.player.goalState?.phase).toBe('time_bonus');
    expect(state.effects.filter((effect) => effect.kind === 'firework')).toHaveLength(0);
    for (let frame = 0; frame < 3; frame++) updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.011, callbacks);
    expect(state.player.goalState?.phase).toBe('celebrating');
    expect(state.timeLeft).toBe(0);
    expect(state.effects.filter((effect) => effect.kind === 'firework')).toHaveLength(1);
    expect(state.effects.find((effect) => effect.kind === 'firework')?.x).toBe(188);
    expect(state.score).toBe(650);

    for (let frame = 0; frame < 25; frame++) updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, callbacks);
    expect(state.effects.filter((effect) => effect.kind === 'firework')).toHaveLength(2);
    for (let frame = 0; frame < 24; frame++) updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, callbacks);
    expect(state.effects.filter((effect) => effect.kind === 'firework')).toHaveLength(3);
    expect(state.score).toBe(1650);
    expect(cleared).toBe(0);

    for (let frame = 0; frame < 24; frame++) updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, callbacks);
    for (let frame = 0; frame < 61; frame++) updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, callbacks);
    expect(state.player.goalState?.phase).toBe('done');
    expect(cleared).toBe(1);
  });

  it('waits for the character win-song duration plus the original 1s tail', () => {
    const state = createTestState('mario');
    state.player.goalState = {
      phase: 'done',
      timer: 0,
      flagY: 0,
      winMusicDelay: 0.25,
      waitForWinMusic: true,
    };
    let cleared = 0;
    const callbacks = { ...NOOP_CALLBACKS, onLevelClear: () => { cleared++; } };
    for (let frame = 0; frame < 5; frame++) updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.05, callbacks);
    expect(state.player.goalState?.winMusicRemaining).toBeCloseTo(6.4, 5);
    for (let frame = 0; frame < 127; frame++) updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.05, callbacks);
    expect(cleared).toBe(0);
    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.05, callbacks);
    expect(cleared).toBe(1);

    const sophia = createTestState('sophia');
    sophia.player.goalState = {
      phase: 'done',
      timer: 0,
      flagY: 0,
      winMusicDelay: 0.25,
      waitForWinMusic: true,
    };
    for (let frame = 0; frame < 5; frame++) updatePlayerPhysics(sophia, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);
    expect(sophia.player.goalState?.winMusicRemaining).toBeCloseTo(4, 5);
  });

  it('attaches Sophia to the ceiling immediately when an upgraded upward jump hits visible ground', () => {
    const state = createTestState('sophia', 20, 15);
    const player = state.player;
    player.x = 176;
    player.y = 200;
    player.vy = -200;
    player.onGround = false;
    player.upgrades.push('UPG_wallClimb', 'UPG_ceilingClimb');
    setSophiaGeometry(player, 'floor', 'floor');
    state.tiles[5][5] = makeTile('ground');

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.sophiaOrientation).toBe('ceiling');
    expect(player.sophiaSupport).toBe('ceiling');
    expect(player.sophiaReverseScaleX).toBe(true);
    expect(player.sophiaScaleX).toBe(1);
    expect(player.y).toBe(192);
    expect(player.vy).toBe(0);
  });

  it('attaches Sophia to a moving platform side and retains its support through a wall-to-floor turn', () => {
    const state = createTestState('sophia', 20, 15);
    const player = state.player;
    player.x = 100;
    player.y = 200;
    player.onGround = false;
    player.upgrades.push('UPG_wallClimb', 'UPG_ceilingClimb');
    setSophiaGeometry(player, 'left-wall', 'left-wall');
    state.platforms.push({
      id: 'platform-test', x: 128, y: 160, width: 64, height: 32,
      vx: 0, vy: 0, baseX: 128, baseY: 160, platformType: 'moving',
      phase: 0, falling: false, triggered: false,
    });
    const previousManifest = assets.spritesManifest;
    assets.spritesManifest = {
      Sophia: {
        labels: { wallTransStart: 1, wallTransEnd: 8, wallTransInvStart: 10, wallTransInvEnd: 18 },
        frames: [],
      },
    } as typeof assets.spritesManifest;

    try {
      updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      expect(player).toMatchObject({
        sophiaOrientation: 'right-wall',
        onPlatform: true,
        standingPlatformId: 'platform-test',
        x: 128,
      });
      // On the right wall, physical Up maps to sophiaLftBtn; AS3 maps that
      // button to WALL_BOTTOM_STR (the floor), not the ceiling.
      updatePlayerPhysics(state, emptyInput({ up: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      expect(player.sophiaWallTransitionActive).toBe(true);
      expect(player.sophiaWallTransition?.orientation).toBe('floor');
      expect(player.sophiaWallTransition?.platformId).toBe('platform-test');
    } finally {
      assets.spritesManifest = previousManifest;
    }
  });

  it('does not start a landing bounce when immediate platform contact chains into a wall transition', () => {
    const state = createTestState('sophia', 20, 15);
    const player = state.player;
    player.x = 100;
    player.y = 200;
    player.onGround = false;
    player.upgrades.push('UPG_wallClimb', 'UPG_ceilingClimb');
    setSophiaGeometry(player, 'left-wall', 'left-wall');
    state.platforms.push({
      id: 'platform-chain', x: 128, y: 160, width: 64, height: 32,
      vx: 0, vy: 0, baseX: 128, baseY: 160, platformType: 'moving',
      phase: 0, falling: false, triggered: false,
    });
    const previousManifest = assets.spritesManifest;
    assets.spritesManifest = {
      Sophia: {
        labels: { wallTransStart: 1, wallTransEnd: 8, wallTransInvStart: 10, wallTransInvEnd: 18 },
        frames: [],
      },
    } as typeof assets.spritesManifest;

    try {
      // The original checkWallsForClimb(true, true) still sees old-orientation
      // Up as sophiaLftBtn, so the platform edge immediately starts WALL_BOTTOM.
      updatePlayerPhysics(state, emptyInput({ up: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      expect(player.sophiaWallTransitionActive).toBe(true);
      expect(player.sophiaWallTransition?.orientation).toBe('floor');
      expect(player.sophiaLandingBounceTimer).toBe(0);
      expect(player.sophiaLandingBouncePose).toBe(true);
      expect(getSophiaRenderPose(player, 0).baseOffsetY).toBe(6);
    } finally {
      assets.spritesManifest = previousManifest;
    }
  });

  it('attaches Sophia to the underside of a moving platform when jumping upward with both upgrades', () => {
    const state = createTestState('sophia', 20, 15);
    const player = state.player;
    player.x = 160;
    player.y = 270;
    player.vy = -600;
    player.onGround = false;
    player.onPlatform = false;
    player.jumpRise = true;
    player.upgrades.push('UPG_wallClimb', 'UPG_ceilingClimb');
    setSophiaGeometry(player, 'floor', 'none');
    state.platforms.push({
      id: 'ceiling-platform',
      x: 128, y: 200, width: 64, height: 32,
      vx: 0, vy: 0, baseX: 128, baseY: 200,
      platformType: 'moving', phase: 0, falling: false, triggered: false,
    });

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.025, NOOP_CALLBACKS);

    expect(player.sophiaOrientation).toBe('ceiling');
    expect(player.sophiaSupport).toBe('ceiling');
    expect(player.onPlatform).toBe(true);
    expect(player.standingPlatformId).toBe('ceiling-platform');
    expect(player.y).toBe(232);
  });

  it('attaches Sophia to the ceiling on an upgraded upward ground contact', () => {
    const state = createTestState('sophia', 20, 15);
    const player = state.player;
    player.x = 176;
    player.y = 200;
    player.vy = -200;
    player.onGround = false;
    player.upgrades.push('UPG_wallClimb', 'UPG_ceilingClimb');
    setSophiaGeometry(player, 'floor', 'floor');
    state.tiles[5][5] = makeTile('ground');

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.sophiaOrientation).toBe('ceiling');
    expect(player.sophiaSupport).toBe('ceiling');
    expect(player.sophiaReverseScaleX).toBe(true);
    expect(player.sophiaScaleX).toBe(1);
    expect(player.y).toBe(192);
    expect(player.vy).toBe(0);
  });

  it('does not attach Sophia to the ceiling while hover remains engaged after button release', () => {
    const state = createTestState('sophia', 20, 15);
    const player = state.player;
    player.x = 176;
    player.y = 200;
    player.vy = -200;
    player.onGround = false;
    player.jumpRise = true;
    player.sophiaHovering = false;
    player.sophiaHoverEngaged = true;
    player.upgrades.push('UPG_wallClimb', 'UPG_ceilingClimb');
    setSophiaGeometry(player, 'floor', 'none');
    state.tiles[5][5] = makeTile('ground');

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.sophiaOrientation).not.toBe('ceiling');
    expect(player.sophiaWallTransitionActive).toBeFalsy();
  });

  it('attaches Sophia to the opposite wall when the outward neighbor is empty', () => {
    const state = createTestState('sophia', 20, 15);
    const player = state.player;
    player.x = 100;
    player.y = 200;
    player.onGround = false;
    player.upgrades.push('UPG_wallClimb');
    player.sophiaJumpTargetX = 180;
    player.sophiaJumpStartTimer = 0.04;
    setSophiaGeometry(player, 'left-wall', 'left-wall');
    state.tiles[5][4] = makeTile('ground');

    // Right is still mapped using the old left-wall orientation during the
    // original immediate checkWallsForClimb(true, true) call.
    updatePlayerPhysics(state, emptyInput({ right: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.sophiaOrientation).toBe('right-wall');
    expect(player.sophiaSupport).toBe('right-wall');
    expect(player.sophiaReverseScaleX).toBe(true);
    expect(player.sophiaLandingBounceTimer).toBe(0.06);
    expect(player.sophiaJumpTargetX).toBeUndefined();
    expect(player.sophiaJumpStartTimer).toBe(0);
    expect(player.sophiaWallTransitionActive).toBeFalsy();
    // The original attachToWall() applies reverseScaleX, then the immediate
    // attach path negates it again: logical facing is preserved on right wall.
    expect(player.sophiaScaleX).toBe(1);
    expect(player.x).toBe(128);
    expect(player.y).toBe(184);
  });

  it('does not attach Sophia to an opposite wall while hover remains engaged after button release', () => {
    const state = createTestState('sophia', 20, 15);
    const player = state.player;
    player.x = 100;
    player.y = 200;
    player.onGround = false;
    player.upgrades.push('UPG_wallClimb');
    player.sophiaHovering = false;
    player.sophiaHoverEngaged = true;
    setSophiaGeometry(player, 'left-wall', 'left-wall');
    state.tiles[5][4] = makeTile('ground');

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.sophiaOrientation).not.toBe('right-wall');
    expect(player.sophiaWallTransitionActive).toBeFalsy();
  });

  it('reattaches a wall-jumping Sophia to the opposite block wall only across an open gap', () => {
    const state = createTestState('sophia', 20, 15);
    const player = state.player;
    player.x = 100;
    player.y = 200;
    player.onGround = false;
    player.upgrades.push('UPG_wallClimb');
    setSophiaGeometry(player, 'left-wall', 'none');
    player.jumpRise = true;
    player.sophiaJumpTargetX = 230;
    player.vx = 400;
    const before = getHeroCollisionBounds(player);
    const contactCol = Math.floor((before.right + 400 / 60) / TILE_SIZE);
    const firstRow = Math.floor((before.top + 3) / TILE_SIZE);
    const lastRow = Math.floor((before.bottom - 3) / TILE_SIZE);
    for (let row = firstRow; row <= lastRow; row++) {
      state.tiles[row][contactCol] = makeTile('ground');
    }

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.sophiaOrientation).toBe('right-wall');
    expect(player.sophiaSupport).toBe('right-wall');
    expect(player.jumpRise).toBe(false);
    expect(player.sophiaJumpTargetX).toBeUndefined();
    expect(player.vx).toBe(0);
  });

  it('detaches Sophia from the ceiling when a visible tile blocks groundBelow', () => {
    const state = createTestState('sophia', 20, 15);
    const player = state.player;
    player.x = 176;
    player.y = 200;
    player.onGround = false;
    setSophiaGeometry(player, 'ceiling', 'ceiling', -1, true);
    state.tiles[7][5] = makeTile('ground');

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.sophiaOrientation).toBe('floor');
    expect(player.sophiaSupport).toBe('none');
    expect(player.sophiaReverseScaleX).toBe(false);
    expect(player.y).toBe(231);
    expect(player.onGround).toBe(true);
    expect(getSophiaGeometry(player).support).toBe('floor');
  });

  it('starts and advances a real Sophia floor-to-wall transition from the physics loop', () => {
    const state = createTestState('sophia', 20, 15);
    const player = state.player;
    player.x = 176;
    player.y = 448;
    player.vx = 185;
    player.onGround = true;
    player.upgrades.push('UPG_wallClimb');
    // A previous airborne detach may leave the explicit marker at none;
    // grounded floor support must still permit the next wall check.
    setSophiaGeometry(player, 'floor', 'none');

    state.tiles[13][6] = makeTile('ground');
    const previousManifest = assets.spritesManifest;
    assets.spritesManifest = {
      Sophia: {
        labels: {
          wallTransStart: 1,
          wallTransEnd: 8,
          wallTransInvStart: 10,
          wallTransInvEnd: 18,
        },
        frames: [],
      },
    } as typeof assets.spritesManifest;

    try {
      updatePlayerPhysics(
        state,
        emptyInput({ right: true, up: true }),
        emptyInput(),
        1 / 60,
        NOOP_CALLBACKS
      );
      expect(player.sophiaWallTransitionActive).toBe(true);
      expect(player.sophiaWallTransitionFrameIndex).toBe(0);
      expect(player.x).toBe(168);

      const transitionX = player.x;
      updatePlayerPhysics(
        state,
        emptyInput({ right: true, up: true }),
        emptyInput(),
        0.025,
        NOOP_CALLBACKS
      );
      expect(player.x).toBe(transitionX);
      expect(player.sophiaWallTransitionFrameIndex).toBe(1);
    } finally {
      assets.spritesManifest = previousManifest;
    }
  });

  it('uses the original 2s no-firework and 3.5s dungeon clear delays', () => {
    const normal = createTestState();
    normal.timeLeft = 2;
    normal.flagpole = { x: 100, topY: 0, bottomY: 480, flagY: 200, triggered: true };
    normal.player.x = 300;
    normal.player.goalState = { phase: 'walking', timer: 0, flagY: 200 };
    let normalCleared = 0;
    const normalCallbacks = { ...NOOP_CALLBACKS, onLevelClear: () => { normalCleared++; } };
    updatePlayerPhysics(normal, emptyInput(), emptyInput(), 1 / 60, normalCallbacks);
    updatePlayerPhysics(normal, emptyInput(), emptyInput(), 0.011, normalCallbacks);
    updatePlayerPhysics(normal, emptyInput(), emptyInput(), 0.011, normalCallbacks);
    expect(normal.player.goalState?.phase).toBe('celebrating');
    expect(normal.effects.filter((effect) => effect.kind === 'firework')).toHaveLength(0);
    for (let frame = 0; frame < 39; frame++) updatePlayerPhysics(normal, emptyInput(), emptyInput(), 0.05, normalCallbacks);
    expect(normalCleared).toBe(0);
    updatePlayerPhysics(normal, emptyInput(), emptyInput(), 0.1, normalCallbacks);
    expect(normalCleared).toBe(1);

    const dungeon = createTestState();
    dungeon.axe = { x: 400, y: 400, triggered: true };
    dungeon.player.x = dungeon.worldWidth - TILE_SIZE * 3 + 1;
    dungeon.player.goalState = { phase: 'walking', timer: 0, flagY: 0 };
    let dungeonCleared = 0;
    const dungeonCallbacks = { ...NOOP_CALLBACKS, onLevelClear: () => { dungeonCleared++; } };
    updatePlayerPhysics(dungeon, emptyInput(), emptyInput(), 1 / 60, dungeonCallbacks);
    expect(dungeon.player.goalState?.celebrationDuration).toBe(3.5);
    for (let frame = 0; frame < 69; frame++) updatePlayerPhysics(dungeon, emptyInput(), emptyInput(), 0.05, dungeonCallbacks);
    expect(dungeonCleared).toBe(0);
    updatePlayerPhysics(dungeon, emptyInput(), emptyInput(), 0.1, dungeonCallbacks);
    expect(dungeonCleared).toBe(1);
  });

  it('raises the castle flag at the original 90px/s after gameplay ends', () => {
    const state = createTestState();
    state.mode = 'level_clear';
    state.castleFlag = { x: 300, y: 100, endY: 73 };
    updateLevelClearPresentation(state, 0.1);
    expect(state.castleFlag.y).toBeCloseTo(95.5, 5);
    for (let frame = 0; frame < 5; frame++) updateLevelClearPresentation(state, 0.05);
    expect(state.castleFlag.y).toBe(73);
  });

  it('matches Bowser framing and keeps the player at the right edge during exits', () => {
    const exitState = createTestState('mario', 32);
    exitState.axe = { x: 1000, y: 100, triggered: true };
    exitState.player.goalState = { phase: 'entering', timer: 0, flagY: 0 };
    exitState.player.vx = 0;
    exitState.player.x = 1000;
    updateCamera(exitState, 1 / 60);
    expect(exitState.cameraX).toBeCloseTo(511.5, 5);
    expect(exitState.cameraRightScrollPosition).toBeCloseTo(488.5, 5);
    updateCamera(exitState, 1 / 60);
    expect(exitState.player.x - exitState.cameraX).toBe(488);
    expect(exitState.cameraRightScrollPosition).toBeCloseTo(486, 5);

    const bossState = createTestState('mario', 32);
    bossState.player.x = 100;
    bossState.enemies.push(makeEnemy('bowser', 350, 100));
    updateCamera(bossState, 1 / 60);
    expect(bossState.cameraX).toBeCloseTo(150 / 60, 5);
    expect(bossState.cameraPlayerUncentered).toBe(true);
  });

  it('honors per-player camera offsets, persistent Bowser recentering and forced shifts', () => {
    const offsetState = createTestState('mario', 32);
    offsetState.player.x = 300;
    offsetState.player.screenScrollPosOffset = 20;
    updateCamera(offsetState, 1 / 60);
    expect(offsetState.cameraX).toBe(64);

    const recenterState = createTestState('mario', 32);
    recenterState.cameraPlayerUncentered = true;
    recenterState.cameraLeftScrollPosition = 51.2;
    recenterState.cameraX = 100;
    recenterState.player.x = 150;
    updateCamera(recenterState, 0.1);
    expect(recenterState.cameraLeftScrollPosition).toBeCloseTo(66.2, 5);
    expect(recenterState.cameraX).toBeCloseTo(83.8, 5);
    updateCamera(recenterState, 0.1);
    expect(recenterState.cameraLeftScrollPosition).toBeCloseTo(81.2, 5);
    expect(recenterState.cameraX).toBeCloseTo(68.8, 5);

    const forcedState = createTestState('mario', 32);
    forcedState.cameraScrollsLeft = false;
    forcedState.cameraForceShiftToPlayer = true;
    forcedState.player.x = 300;
    updateCamera(forcedState, 1 / 60);
    expect(forcedState.cameraX).toBe(60);
    expect(forcedState.cameraScrollsLeft).toBe(false);
    expect(forcedState.cameraForceShiftToPlayer).toBe(false);

    const axeClampState = createTestState('mario', 32);
    axeClampState.axe = { x: 700, y: 100, triggered: false };
    axeClampState.player.x = 1200;
    updateCamera(axeClampState, 1 / 60);
    expect(axeClampState.cameraX).toBe(212);
    axeClampState.axe.triggered = true;
    axeClampState.cameraX = 0;
    updateCamera(axeClampState, 1 / 60);
    expect(axeClampState.cameraX).toBe(512);
  });

  it('preserves the original behind-ground layer for pipe Piranhas', () => {
    expect(makeEnemy('piranha_green', 100, 100).behindGround).toBe(true);
    expect(makeEnemy('piranha_red', 100, 100).behindGround).toBe(true);
    expect(makeEnemy('goomba', 100, 100).behindGround).toBe(false);
  });

  it('starts with only the original default subweapon loadout', () => {
    expect(createHeroEntity('link', 0, 0, 0).subWeapon).toBe('boomerang');
    for (const character of ['megaman', 'bass', 'samus', 'sophia'] as const) {
      expect(createHeroEntity(character, 0, 0, 0).subWeapon).toBe('none');
    }
    const ryu = createHeroEntity('ryu', 0, 0, 0);
    expect(ryu.subWeapon).toBe('shuriken');
    expect(ryu.unlockedWeapons).toContain('shuriken');
    expect(ryu.upgrades).toContain('UPG_shuriken');
    expect(createHeroEntity('simon', 0, 0, 0).subWeapon).toBe('dagger');
  });

  it('initializes Link with separate source-backed bomb and arrow reserves', () => {
    const link = createHeroEntity('link', 0, 0, 0);
    expect({
      bombs: link.linkBombAmmo,
      bombCapacity: link.linkBombAmmoMax,
      arrows: link.linkArrowAmmo,
      arrowCapacity: link.linkArrowAmmoMax,
    }).toEqual({ bombs: 3, bombCapacity: 20, arrows: 10, arrowCapacity: 20 });

    const nextLevel = createHeroEntity('link', 0, 0, 0, link);
    expect(nextLevel.linkBombAmmo).toBe(3);
    expect(nextLevel.linkArrowAmmo).toBe(10);
  });

  it('spends Link bombs and arrows from their independent reserves at source costs', () => {
    const state = createTestState('link');
    state.player.subWeapon = 'bomb';
    state.player.ammo = 0;
    handlePlayerCombat(state, emptyInput({ run: true }), emptyInput(), 1 / 60);

    expect(state.projectiles.map(projectile => projectile.kind)).toEqual(['link_bomb']);
    expect(state.player.linkBombAmmo).toBe(2);
    expect(state.player.linkArrowAmmo).toBe(10);
    expect(state.player.ammo).toBe(0);

    state.player.attackCooldown = 0;
    state.player.subWeapon = 'bow';
    handlePlayerCombat(state, emptyInput({ run: true }), emptyInput(), 1 / 60);

    expect(state.projectiles.map(projectile => projectile.kind)).toEqual(['link_bomb', 'arrow']);
    expect(state.player.linkBombAmmo).toBe(2);
    expect(state.player.linkArrowAmmo).toBe(9);
  });

  it('does not launch Link bombs when the bomb reserve is empty', () => {
    const state = createTestState('link');
    state.player.subWeapon = 'bomb';
    state.player.linkBombAmmo = 0;

    handlePlayerCombat(state, emptyInput({ run: true }), emptyInput(), 1 / 60);

    expect(state.projectiles).toHaveLength(0);
    expect(state.player.linkBombAmmo).toBe(0);
    expect(state.player.linkArrowAmmo).toBe(10);
  });

  it('initializes Samus, Simon and Ryu from their original ammo tables', () => {
    const samus = createHeroEntity('samus', 0, 0, 0);
    const simon = createHeroEntity('simon', 0, 0, 0);
    const ryu = createHeroEntity('ryu', 0, 0, 0);
    expect([samus.samusMissileAmmo, samus.samusMissileAmmoMax]).toEqual([8, 40]);
    expect([simon.simonHearts, simon.simonHeartsMax]).toEqual([15, 99]);
    expect([ryu.ryuNinjitsuAmmo, ryu.ryuNinjitsuAmmoMax]).toEqual([50, 99]);

    expect(createHeroEntity('simon', 0, 0, 0, undefined, 'classic').simonHearts).toBe(10);
    expect(createHeroEntity('ryu', 0, 0, 0, undefined, 'classic').ryuNinjitsuAmmo).toBe(25);
  });

  it('spends Samus missiles, Simon hearts and Ryu ninjitsu from independent source-backed reserves', () => {
    const samus = createTestState('samus');
    samus.player.subWeapon = 'missile';
    handlePlayerCombat(samus, emptyInput({ run: true }), emptyInput(), 1 / 60);
    expect(samus.projectiles.map(projectile => projectile.kind)).toEqual(['missile']);
    expect(samus.player.samusMissileAmmo).toBe(7);

    const simon = createTestState('simon');
    simon.player.subWeapon = 'cross';
    handlePlayerCombat(simon, emptyInput({ run: true }), emptyInput(), 1 / 60);
    expect(simon.projectiles.map(projectile => projectile.kind)).toEqual(['simon_cross']);
    expect(simon.player.simonHearts).toBe(13);
    simon.projectiles = [];
    simon.player.attackCooldown = 0;
    simon.player.subWeapon = 'stopwatch';
    handlePlayerCombat(simon, emptyInput({ run: true }), emptyInput(), 1 / 60);
    expect(simon.player.simonHearts).toBe(8);
    expect(simon.stopwatchTimer).toBe(3);

    const ryu = createTestState('ryu');
    ryu.player.subWeapon = 'shuriken';
    handlePlayerCombat(ryu, emptyInput({ run: true }), emptyInput(), 0);
    handlePlayerCombat(ryu, emptyInput(), emptyInput(), 0.05);
    expect(ryu.projectiles.map(projectile => projectile.kind)).toEqual(['shuriken']);
    expect(ryu.player.ryuNinjitsuAmmo).toBe(47);
    handlePlayerCombat(ryu, emptyInput(), emptyInput(), 0.25);
    ryu.player.attackCooldown = 0;
    ryu.player.subWeapon = 'windmill_shuriken';
    handlePlayerCombat(ryu, emptyInput({ run: true }), emptyInput(), 0);
    handlePlayerCombat(ryu, emptyInput(), emptyInput(), 0.05);
    expect(ryu.player.ryuNinjitsuAmmo).toBe(42);
    handlePlayerCombat(ryu, emptyInput(), emptyInput(), 0.25);
    ryu.player.attackCooldown = 0;
    ryu.player.subWeapon = 'fire_wheel';
    handlePlayerCombat(ryu, emptyInput({ run: true }), emptyInput(), 0);
    handlePlayerCombat(ryu, emptyInput(), emptyInput(), 0.05);
    expect(ryu.projectiles.filter(projectile => projectile.kind === 'fire_wheel')).toHaveLength(1);
    expect(ryu.player.ryuNinjitsuAmmo).toBe(37);
  });

  it('matches Simon Cross distance-triggered acceleration and straight-line return', () => {
    const state = createTestState('simon');
    state.player.x = 100;
    state.player.y = 200;
    state.worldWidth = 2000;
    state.projectiles = [{
      id: 'simon-cross-physics', owner: 'player', kind: 'simon_cross',
      x: 122, y: 150, vx: 200, vy: 0, width: 24, height: 24,
      damage: 2, facing: 1, age: 0, maxAge: 2.3, bounces: 0,
      gravityScale: 0, properties: [], returning: false,
      simonCrossTurnX: 320, simonCrossDirection: 1,
    }];

    updateProjectiles(state, 0.5);
    expect(state.projectiles[0]).toMatchObject({
      x: 222, vx: 200, returning: false,
    });
    updateProjectiles(state, 0.6);
    expect(state.projectiles[0]).toMatchObject({
      x: 342, vx: 200, simonCrossAccelerationStarted: true, returning: false,
    });
    updateProjectiles(state, 0.1);
    expect(state.projectiles[0]).toMatchObject({ vx: 130, returning: false });
    updateProjectiles(state, 0.2);
    expect(state.projectiles[0]).toMatchObject({ vx: -10, returning: true, facing: -1 });
    expect(state.projectiles[0].vy).toBe(0);
  });

  it('keeps Simon Cross on a horizontal return path and destroys it on Simon collision', () => {
    const state = createTestState('simon');
    state.player.x = 100;
    state.player.y = 200;
    state.projectiles = [{
      id: 'simon-cross-return', owner: 'player', kind: 'simon_cross',
      x: 160, y: 150, vx: -200, vy: 0, width: 24, height: 24,
      damage: 2, facing: -1, age: 0.8, maxAge: 2.3, bounces: 0,
      gravityScale: 0, properties: [], returning: true,
      simonCrossTurnX: 320, simonCrossDirection: 1,
      simonCrossAccelerationStarted: true,
    }];
    updateProjectiles(state, 0.1);
    expect(state.projectiles[0]).toMatchObject({ x: 140, y: 150, vx: -270, vy: 0 });
    state.projectiles[0].x = state.player.x + 10;
    state.projectiles[0].y = state.player.y - state.player.height / 2;
    updateProjectiles(state, 1 / 60);
    expect(state.projectiles).toHaveLength(0);
  });

  it('forces Simon Cross to reverse at the horizontal stage boundary', () => {
    const state = createTestState('simon');
    state.player.x = 100;
    state.worldWidth = 200;
    state.projectiles = [{
      id: 'simon-cross-boundary', owner: 'player', kind: 'simon_cross',
      x: 180, y: 150, vx: 200, vy: 0, width: 24, height: 24,
      damage: 2, facing: 1, age: 0, maxAge: 2.3, bounces: 0,
      gravityScale: 0, properties: [], returning: false,
      simonCrossTurnX: 320, simonCrossDirection: 1,
    }];
    updateProjectiles(state, 0.1);
    expect(state.projectiles[0]).toMatchObject({
      x: 200, vx: -200, returning: true, facing: -1,
    });
  });

  it('preserves typed character ammo reserves and capacities across level rebuilds', () => {
    const samus = createHeroEntity('samus', 0, 0, 0);
    samus.samusMissileAmmo = 17;
    samus.samusMissileAmmoMax = 99;
    const nextSamus = createHeroEntity('samus', 0, 0, 0, samus);
    expect([nextSamus.samusMissileAmmo, nextSamus.samusMissileAmmoMax]).toEqual([17, 99]);

    const simon = createHeroEntity('simon', 0, 0, 0);
    simon.simonHearts = 42;
    const nextSimon = createHeroEntity('simon', 0, 0, 0, simon);
    expect(nextSimon.simonHearts).toBe(42);

    const ryu = createHeroEntity('ryu', 0, 0, 0);
    ryu.ryuNinjitsuAmmo = 88;
    ryu.ryuNinjitsuAmmoMax = 200;
    const nextRyu = createHeroEntity('ryu', 0, 0, 0, ryu);
    expect([nextRyu.ryuNinjitsuAmmo, nextRyu.ryuNinjitsuAmmoMax]).toEqual([88, 200]);
  });

  it('collects character-specific ammo pickups into the correct capped reserve', () => {
    const link = createTestState('link');
    applyPickupToHero(link, 'REG_bombAmmo');
    applyPickupToHero(link, 'REG_arrowAmmo');
    expect([link.player.linkBombAmmo, link.player.linkArrowAmmo]).toEqual([5, 12]);
    expect(link.player.unlockedWeapons).toContain('bomb');

    link.player.linkBombAmmo = 19;
    applyPickupToHero(link, 'REG_bombAmmo');
    expect(link.player.linkBombAmmo).toBe(20);

    const samus = createTestState('samus');
    applyPickupToHero(samus, 'REG_missileAmmo');
    expect(samus.player.samusMissileAmmo).toBe(10);
    expect(samus.player.unlockedWeapons).toContain('missile');

    const simon = createTestState('simon');
    applyPickupToHero(simon, 'REG_heartSmall');
    applyPickupToHero(simon, 'REG_heartBig');
    expect(simon.player.simonHearts).toBe(21);

    const ryu = createTestState('ryu');
    applyPickupToHero(ryu, 'REG_ninjitsuAmmoSmall');
    applyPickupToHero(ryu, 'REG_ninjitsuAmmoBig');
    expect(ryu.player.ryuNinjitsuAmmo).toBe(65);
    expect(link.effects).toHaveLength(0);
    expect(samus.effects).toHaveLength(0);
    expect(simon.effects).toHaveLength(0);
    expect(ryu.effects).toHaveLength(0);
  });

  it('applies original ammo capacity upgrades for Link, Samus and Ryu', () => {
    const link = createTestState('link');
    applyPickupToHero(link, 'UPG_bombBag');
    applyPickupToHero(link, 'UPG_quiver');
    expect([link.player.linkBombAmmoMax, link.player.linkArrowAmmoMax]).toEqual([40, 40]);

    const samus = createTestState('samus');
    applyPickupToHero(samus, 'UPG_missileExpansion');
    expect(samus.player.samusMissileAmmoMax).toBe(99);

    const ryu = createTestState('ryu');
    applyPickupToHero(ryu, 'UPG_scroll');
    expect(ryu.player.ryuNinjitsuAmmoMax).toBe(200);

    const nextRyu = createHeroEntity('ryu', 0, 0, 0, ryu.player);
    expect(nextRyu.ryuNinjitsuAmmoMax).toBe(200);
  });

  describe('Mega Man/Bass Special weapon-selection input', () => {
    it.each(['megaman', 'bass'] as const)('%s cycles forward on Special without firing the selected weapon', character => {
      const state = createTestState(character);
      state.settingsSnapshot = { ...DEFAULT_SETTINGS, powerupMode: 'modern' };
      state.player.unlockedWeapons = ['metal_blade', 'pharaoh_shot'];

      handlePlayerCombat(state, emptyInput({ special: true }), emptyInput(), 1 / 60);

      expect(state.player.subWeapon).toBe('metal_blade');
      expect(state.projectiles).toHaveLength(0);
    });
  });

  describe('Mega Man projectile source off-screen lifetime', () => {
    it.each(['metal_blade', 'screw_crusher'] as const)('%s has no arbitrary age expiry and is removed outside the viewport', weapon => {
      const state = createTestState('megaman');
      state.player.onGround = true;
      state.player.subWeapon = weapon;
      if (weapon === 'metal_blade') state.player.megaManWeaponEnergy.metalBlade = 16;
      else state.player.megaManWeaponEnergy.screwCrusher = 16;
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      const projectile = state.projectiles.find(pr => pr.kind === weapon)!;
      expect(projectile.maxAge).toBe(Number.MAX_SAFE_INTEGER);
      projectile.age = 2;
      projectile.vx = 0;
      projectile.vy = 0;
      projectile.gravityScale = 0;
      updateProjectiles(state, 1 / 60);
      expect(state.projectiles).toContain(projectile);

      projectile.x = state.cameraX - projectile.width;
      updateProjectiles(state, 1 / 60);
      expect(state.projectiles).not.toContain(projectile);
    });
  });

  describe('Mega Man/Bass resistant-enemy deflection parity', () => {
    it.each(['mega_buster', 'bass_buster', 'pharaoh_shot'] as const)(
      '%s reverses and stops hitting after a target rejects piercing',
      kind => {
        const character = kind === 'bass_buster' ? 'bass' : 'megaman';
        const state = createTestState(character);
        const projectile: ProjectileEntity = {
          id: `deflect-${kind}`, owner: 'player', kind,
          x: 200, y: 180, vx: 450, vy: 0, width: 16, height: 12,
          damage: 1, facing: 1, age: 0, maxAge: Number.MAX_SAFE_INTEGER,
          bounces: 0, gravityScale: 0, properties: [],
        };
        const enemy = makeEnemy('goomba', 208, 196);
        enemy.pierceResistance = 1;
        const initialHp = enemy.hp;
        state.projectiles.push(projectile);
        state.enemies.push(enemy);

        updateProjectiles(state, 1 / 60);
        expect(enemy.hp).toBe(initialHp);
        expect(projectile.vx).toBe(-450);
        expect(projectile.vy).toBe(-350);
        expect(projectile.stopHit).toBe(true);
        expect(state.projectiles).toContain(projectile);

        const deflectedPosition = { x: projectile.x, y: projectile.y };
        updateProjectiles(state, 1 / 60);
        expect(enemy.hp).toBe(initialHp);
        expect(projectile.x).toBeLessThan(deflectedPosition.x);
      },
    );
  });

  describe('Mega Man Metal Blade vertical deflection parity', () => {
    it('chooses the source horizontal direction when a vertical blade hits a resistant enemy', () => {
      const state = createTestState('megaman');
      const projectile: ProjectileEntity = {
        id: 'metal-blade-vertical-deflect', owner: 'player', kind: 'metal_blade',
        x: 200, y: 180, vx: 0, vy: 0, width: 16, height: 16,
        damage: 1.5, facing: 1, age: 0, maxAge: Number.MAX_SAFE_INTEGER,
        bounces: 0, gravityScale: 0, properties: [],
      };
      const enemy = makeEnemy('goomba', 208, 196);
      enemy.pierceResistance = 1;
      const initialHp = enemy.hp;
      state.projectiles.push(projectile);
      state.enemies.push(enemy);

      updateProjectiles(state, 1 / 60);
      expect(enemy.hp).toBe(initialHp);
      expect(projectile.vx).toBe(-450);
      expect(projectile.vy).toBe(-350);
      expect(projectile.metalBladeStopHit).toBe(true);
      expect(state.projectiles).toContain(projectile);
    });
  });

  describe('Mega Man/Bass source projectile off-screen lifetime', () => {
    it.each([
      ['Mega Man Buster', 'mega_buster', 'megaman'],
      ['Bass Buster', 'bass_buster', 'bass'],
      ['weak charge', 'mega_charge_weak', 'megaman'],
      ['full charge', 'mega_charge', 'megaman'],
      ['Pharaoh Shot', 'pharaoh_shot', 'megaman'],
    ] as const)('%s uses the source off-screen lifetime', (_label, kind, character) => {
      const state = createTestState(character);
      if (kind === 'pharaoh_shot') {
        state.player.subWeapon = 'pharaoh_shot';
        state.player.megaManWeaponEnergy.pharaohShot = 20;
        handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      } else if (kind === 'mega_charge_weak' || kind === 'mega_charge') {
        state.player.upgrades.push('chargeShot');
        const held = emptyInput({ attack: true });
        handlePlayerCombat(state, held, emptyInput(), 0);
        state.projectiles = [];
        handlePlayerCombat(state, held, held, kind === 'mega_charge' ? 1.45 : 0.8);
        handlePlayerCombat(state, emptyInput(), held, 0);
      } else {
        handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      }

      const projectile = state.projectiles.find(candidate => candidate.kind === kind);
      expect(projectile).toBeDefined();
      expect(projectile?.maxAge).toBe(Number.MAX_SAFE_INTEGER);
      if (!projectile) return;
      projectile.x = 200;
      projectile.y = 180;
      projectile.vx = 0;
      projectile.vy = 0;
      projectile.age = 2;

      updateProjectiles(state, 1 / 60);
      expect(state.projectiles).toContain(projectile);

      projectile.x = state.cameraX - projectile.width;
      updateProjectiles(state, 1 / 60);
      expect(state.projectiles).not.toContain(projectile);
    });

    it('keeps an attached Pharaoh Balloon alive beyond the old 30-second timeout', () => {
      const state = createTestState('megaman');
      state.player.subWeapon = 'pharaoh_shot';
      state.player.megaManWeaponEnergy.pharaohShot = 20;
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      const balloon = state.projectiles.find(projectile => projectile.kind === 'pharaoh_balloon');
      expect(balloon?.maxAge).toBe(Number.MAX_SAFE_INTEGER);
      if (!balloon) return;

      balloon.age = 31;
      updateProjectiles(state, 1 / 60);
      expect(state.projectiles).toContain(balloon);
    });
  });

  describe('Mega Man Magma Bazooka off-screen lifetime', () => {
    it.each(['magma_bazooka', 'magma_bazooka_charge'] as const)('%s remains until leaving the viewport', kind => {
      const state = createTestState('megaman');
      state.player.subWeapon = 'magma_bazooka';
      state.player.megaManWeaponEnergy.magmaBazooka = 20;
      if (kind === 'magma_bazooka') {
        handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      } else {
        handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
        handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput({ attack: true }), 1.45);
        handlePlayerCombat(state, emptyInput(), emptyInput({ attack: true }), 1 / 60);
      }
      const projectiles = state.projectiles.filter(pr => pr.kind === kind);
      expect(projectiles).toHaveLength(3);
      for (const projectile of projectiles) {
        expect(projectile.maxAge).toBe(Number.MAX_SAFE_INTEGER);
        projectile.age = 2;
        projectile.vx = 0;
        projectile.vy = 0;
        projectile.gravityScale = 0;
      }
      updateProjectiles(state, 1 / 60);
      expect(projectiles.every(projectile => state.projectiles.includes(projectile))).toBe(true);
      for (const projectile of projectiles) projectile.x = state.cameraX - projectile.width;
      updateProjectiles(state, 1 / 60);
      expect(projectiles.every(projectile => !state.projectiles.includes(projectile))).toBe(true);
    });
  });

  describe('Mega Man Magma Bazooka source launch vectors', () => {
    it.each([-1, 1] as const)('launches the three normal trajectories with source speeds when facing %s', facing => {
      const state = createTestState('megaman');
      state.player.x = 160;
      state.player.y = 448;
      state.player.facing = facing;
      state.player.subWeapon = 'magma_bazooka';
      state.player.megaManWeaponEnergy.magmaBazooka = 20;

      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);

      const projectiles = state.projectiles.filter(pr => pr.kind === 'magma_bazooka');
      expect(projectiles).toHaveLength(3);
      expect(projectiles.map(pr => [pr.vx, pr.vy]).sort((a, b) => a[1] - b[1])).toEqual([
        [facing * 337.5, -337.5],
        [facing * 450, 0],
        [facing * 337.5, 337.5],
      ]);
      expect(projectiles.every(pr => pr.damage === 1 && pr.properties.length === 0)).toBe(true);
    });
  });

  describe('Mega Man charged Magma Bazooka contact parity', () => {
    const fireChargedVolley = () => {
      const state = createTestState('megaman');
      state.player.subWeapon = 'magma_bazooka';
      state.player.megaManWeaponEnergy.magmaBazooka = 20;
      const held = emptyInput({ attack: true });
      handlePlayerCombat(state, held, emptyInput(), 1 / 60);
      for (let frame = 0; frame < 87; frame++) {
        handlePlayerCombat(state, held, held, 1 / 60);
      }
      handlePlayerCombat(state, emptyInput(), held, 1 / 60);
      const chargedProjectiles = state.projectiles.filter(pr => pr.kind === 'magma_bazooka_charge');
      expect(chargedProjectiles).toHaveLength(3);
      state.projectiles = [chargedProjectiles[1]];
      return { state, projectile: chargedProjectiles[1] };
    };

    it('passes through a defeated enemy and continues to the next target', () => {
      const { state, projectile } = fireChargedVolley();
      const defeated = makeEnemy('goomba', projectile.x + 7.5, projectile.y + 16);
      defeated.hp = 1;
      const nextTarget = makeEnemy('goomba', projectile.x + 7.5, projectile.y + 16);
      nextTarget.hp = 100;
      state.enemies.push(defeated, nextTarget);

      updateProjectiles(state, 1 / 60);

      expect(defeated.hp).toBeLessThanOrEqual(0);
      expect(nextTarget.hp).toBeLessThan(100);
      expect(state.projectiles).not.toContain(projectile);
    });

    it('is consumed by an enemy that survives the charged hit', () => {
      const { state, projectile } = fireChargedVolley();
      const survivor = makeEnemy('goomba', projectile.x + 7.5, projectile.y + 16);
      survivor.hp = 100;
      state.enemies.push(survivor);

      updateProjectiles(state, 1 / 60);

      expect(survivor.hp).toBeLessThan(100);
      expect(state.projectiles).not.toContain(projectile);
    });
  });

  describe('Mega Man and Bass Water Shield lifecycle', () => {
    const beginWaterShield = (character: 'megaman' | 'bass', facing: -1 | 1 = 1) => {
      const state = createTestState(character);
      state.player.subWeapon = 'water_shield';
      state.player.facing = facing;
      state.player.megaManWeaponEnergy.waterShield = 20;
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      return state;
    };

    it.each(['megaman', 'bass'] as const)('%s creates eight source-registered orbs with one 16-energy debit', character => {
      const state = beginWaterShield(character);
      const orbs = state.projectiles.filter(projectile => projectile.kind === 'water_shield_orb');
      expect(orbs).toHaveLength(8);
      expect(state.player.megaManWeaponEnergy.waterShield).toBe(4);
      expect(orbs[0]).toMatchObject({ damage: 2.75, orbitRadius: 45, orbitAngle: 0, visible: true, stopHit: false, properties: [] });
      expect(orbs.slice(1).every(orb => orb.visible === false && orb.stopHit === true)).toBe(true);
    });

    it('mirrors the initial orbit and angular direction when facing left', () => {
      const state = beginWaterShield('megaman', -1);
      const orbs = state.projectiles.filter(projectile => projectile.kind === 'water_shield_orb');
      expect(orbs[0]).toMatchObject({ orbitAngle: -Math.PI, orbitDirection: -1, visible: true });
      expect(orbs[4]).toMatchObject({ orbitAngle: 0, orbitDirection: -1, visible: true });
      expect(orbs[7].visible).toBe(false);
    });

    it('rotates hidden orbs until the source angle threshold makes them hittable', () => {
      const state = beginWaterShield('megaman');
      const orbs = state.projectiles.filter(projectile => projectile.kind === 'water_shield_orb');
      expect(orbs[7].visible).toBe(false);
      updateProjectiles(state, 0.2);
      expect(orbs[7].visible).toBe(true);
      expect(orbs[7].stopHit).toBe(false);
      expect(orbs[0].orbitAngle).toBeCloseTo(0.8);
    });

    it('does not expand while any orb is hidden, then expands around the captured center without another debit', () => {
      const state = beginWaterShield('megaman');
      const orbs = state.projectiles.filter(projectile => projectile.kind === 'water_shield_orb');
      const energy = state.player.megaManWeaponEnergy.waterShield;
      state.player.attackCooldown = 0;
      handlePlayerCombat(state, emptyInput(), emptyInput({ attack: true }), 1 / 60);
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      expect(orbs.every(orb => !orb.waterShieldExpanding)).toBe(true);
      updateProjectiles(state, 1.5);
      state.player.attackCooldown = 0;
      handlePlayerCombat(state, emptyInput(), emptyInput({ attack: true }), 1 / 60);
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      expect(orbs.every(orb => orb.waterShieldExpanding)).toBe(true);
      updateProjectiles(state, 1 / 24);
      expect(orbs[0].orbitRadius).toBeCloseTo(50);
      expect(state.player.megaManWeaponEnergy.waterShield).toBe(energy);
    });
  });

  describe('Mega Man and Bass Pharaoh Balloon lifecycle', () => {
    const beginPharaohShot = (character: 'megaman' | 'bass') => {
      const state = createTestState(character);
      state.player.subWeapon = 'pharaoh_shot';
      state.player.unlockedWeapons.push('pharaoh_shot');
      state.player.megaManWeaponEnergy.pharaohShot = 20;
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      return state;
    };

    it.each(['megaman', 'bass'] as const)('%s creates a delayed balloon after the 4-energy Pharaoh Shot', character => {
      const state = beginPharaohShot(character);
      expect(state.player.megaManWeaponEnergy.pharaohShot).toBe(16);
      expect(state.projectiles.map(projectile => projectile.kind)).toEqual(['pharaoh_shot', 'pharaoh_balloon']);
      const balloon = state.projectiles[1];
      expect(balloon).toMatchObject({
        visible: false, pharaohAttached: true, pharaohChargeLevel: 0,
        x: state.player.x, y: state.player.y - state.player.height - 30,
      });
      updateProjectiles(state, 0.25);
      expect(balloon.visible).toBe(true);
      expect(balloon.pharaohChargeLevel).toBe(0);
    });

    it('cancels a low-charge balloon without spending its 8-energy launch cost', () => {
      const state = beginPharaohShot('megaman');
      updateProjectiles(state, 0.5);
      const balloon = state.projectiles.find(projectile => projectile.kind === 'pharaoh_balloon');
      expect(balloon?.pharaohChargeLevel).toBe(0);
      handlePlayerCombat(state, emptyInput(), emptyInput({ attack: true }), 1 / 60);
      expect(state.projectiles.some(projectile => projectile.kind === 'pharaoh_balloon')).toBe(false);
      expect(state.player.megaManWeaponEnergy.pharaohShot).toBe(16);
    });

    it('launches a medium balloon for 8 energy with the source 2-HP damage tier', () => {
      const state = beginPharaohShot('bass');
      updateProjectiles(state, 0.75);
      const balloon = state.projectiles.find(projectile => projectile.kind === 'pharaoh_balloon');
      expect(balloon?.pharaohChargeLevel).toBe(1);
      handlePlayerCombat(state, emptyInput(), emptyInput({ attack: true }), 1 / 60);
      const shot = state.projectiles.find(projectile => projectile.kind === 'pharaoh_shot' && projectile.pharaohChargeLevel === 1);
      expect(shot).toMatchObject({ damage: 2, vx: 450, visible: true });
      expect(state.player.stopWhileShootingTimer).toBe(0.2);
      expect(state.player.megaManWeaponEnergy.pharaohShot).toBe(8);
    });

    it('keeps a released Pharaoh Shot alive until it leaves the viewport', () => {
      const state = beginPharaohShot('megaman');
      updateProjectiles(state, 1.05);
      handlePlayerCombat(state, emptyInput(), emptyInput({ attack: true }), 1 / 60);
      const shot = state.projectiles.find(projectile =>
        projectile.kind === 'pharaoh_shot' && projectile.pharaohChargeLevel === 2,
      );
      expect(shot?.maxAge).toBe(Number.MAX_SAFE_INTEGER);
      if (!shot) return;

      shot.x = state.cameraX + 200;
      shot.y = state.cameraY + 180;
      shot.vx = 0;
      shot.vy = 0;
      shot.age = 2;
      updateProjectiles(state, 1 / 60);
      expect(state.projectiles).toContain(shot);

      shot.x = state.cameraX - shot.width;
      updateProjectiles(state, 1 / 60);
      expect(state.projectiles).not.toContain(shot);
    });

    it('reaches FULL only after the balloon advances beyond source frame 50', () => {
      const state = beginPharaohShot('megaman');
      const balloon = state.projectiles.find(projectile => projectile.kind === 'pharaoh_balloon');
      if (!balloon) throw new Error('Pharaoh Balloon was not created');

      updateProjectiles(state, 0.25);
      updateProjectiles(state, 0.49);
      expect(balloon.pharaohChargeLevel).toBe(0);
      updateProjectiles(state, 0.01);
      expect(balloon.pharaohChargeLevel).toBe(1);
      expect(balloon.damage).toBe(2);

      updateProjectiles(state, 0.29);
      expect(balloon.pharaohChargeLevel).toBe(1);
      updateProjectiles(state, 0.01);
      expect(balloon.pharaohChargeLevel).toBe(2);
      expect(balloon.damage).toBe(4);
    });

    it('launches a full balloon for 8 energy with source 4-HP damage', () => {
      const state = beginPharaohShot('megaman');
      updateProjectiles(state, 1.05);
      const balloon = state.projectiles.find(projectile => projectile.kind === 'pharaoh_balloon');
      expect(balloon?.pharaohChargeLevel).toBe(2);
      handlePlayerCombat(state, emptyInput(), emptyInput({ attack: true }), 1 / 60);
      expect(state.projectiles.find(projectile => projectile.kind === 'pharaoh_shot' && projectile.pharaohChargeLevel === 2))
        .toMatchObject({ damage: 4, vx: 450 });
      expect(state.player.megaManWeaponEnergy.pharaohShot).toBe(8);
    });

    it('uses the original Pharaoh Shot muzzle registration and diagonal 0.75 speed scaling', () => {
      const state = createTestState('megaman');
      state.player.subWeapon = 'pharaoh_shot';
      state.player.megaManWeaponEnergy.pharaohShot = 8;
      handlePlayerCombat(state, emptyInput({ attack: true, up: true }), emptyInput(), 1 / 60);
      expect(state.projectiles[0]).toMatchObject({
        kind: 'pharaoh_shot',
        x: state.player.x + 38,
        y: state.player.y - 26,
        vx: 337.5,
        vy: -337.5,
      });
    });

    it('keeps the visible balloon above the player and within the source 20px horizontal leash', () => {
      const state = beginPharaohShot('megaman');
      const balloon = state.projectiles.find(projectile => projectile.kind === 'pharaoh_balloon')!;
      updateProjectiles(state, 0.25);
      state.player.x += 40;
      state.player.y -= 10;
      state.player.vx = 100;
      updateProjectiles(state, 0.1);
      expect(Math.abs(balloon.x - state.player.x)).toBeLessThanOrEqual(20);
      expect(balloon.y).toBe(state.player.y - state.player.height - 30);
    });

    it('grants defeat-only pass-through to FULL shots, but not MEDIUM shots', () => {
      const makeChargedShot = (charge: 1 | 2): ProjectileEntity => ({
        id: `pharaoh-charge-${charge}`, owner: 'player', kind: 'pharaoh_shot',
        attackId: 'megaman_pharaoh_shot',
        x: 200, y: 200, vx: 0, vy: 0, width: 32, height: 32,
        damage: charge === 2 ? 4 : 2, facing: 1, age: 0, maxAge: 2,
        bounces: 0, gravityScale: 0, properties: charge === 2 ? ['pierce_on_defeat'] : [], pharaohChargeLevel: charge,
      });
      const full = createTestState('megaman');
      const defeated = makeEnemy('goomba', 200, 216);
      defeated.hp = 1;
      defeated.maxHp = 1;
      const survivor = makeEnemy('goomba', 200, 216);
      survivor.hp = 8;
      survivor.maxHp = 8;
      full.enemies.push(defeated, survivor);
      const fullShot = makeChargedShot(2);
      full.projectiles.push(fullShot);
      updateProjectiles(full, 1 / 60);
      expect(defeated.hp).toBe(0);
      expect(survivor.hp).toBeCloseTo(6.5);
      expect(full.projectiles).not.toContain(fullShot);

      const medium = createTestState('megaman');
      const mediumDefeated = makeEnemy('goomba', 200, 216);
      mediumDefeated.hp = 1;
      mediumDefeated.maxHp = 1;
      const untouched = makeEnemy('goomba', 200, 216);
      untouched.hp = 8;
      untouched.maxHp = 8;
      medium.enemies.push(mediumDefeated, untouched);
      const mediumShot = makeChargedShot(1);
      medium.projectiles.push(mediumShot);
      updateProjectiles(medium, 1 / 60);
      expect(mediumDefeated.hp).toBe(0);
      expect(untouched.hp).toBe(8);
      expect(medium.projectiles).not.toContain(mediumShot);
    });

    it('defers a valid release until the source slide state ends', () => {
      const state = beginPharaohShot('megaman');
      updateProjectiles(state, 0.75);
      const balloon = state.projectiles.find(projectile => projectile.kind === 'pharaoh_balloon')!;
      state.player.slideTimer = 0.5;
      handlePlayerCombat(state, emptyInput(), emptyInput({ attack: true }), 1 / 60);
      expect(balloon.pharaohReleasePending).toBe(true);
      expect(balloon.kind).toBe('pharaoh_balloon');
      expect(state.player.megaManWeaponEnergy.pharaohShot).toBe(16);
      state.player.slideTimer = 0;
      updateProjectiles(state, 1 / 60);
      expect(balloon.kind).toBe('pharaoh_shot');
      expect(balloon.damage).toBe(2);
      expect(state.player.megaManWeaponEnergy.pharaohShot).toBe(8);
    });

    it('passes through a defeated susceptible enemy while retaining the attached balloon', () => {
      const state = beginPharaohShot('megaman');
      const balloon = state.projectiles.find(projectile => projectile.kind === 'pharaoh_balloon')!;
      updateProjectiles(state, 0.25);
      const defeated = makeEnemy('goomba', balloon.x + 10, balloon.y + 16);
      defeated.hp = 1;
      defeated.maxHp = 1;
      const survivor = makeEnemy('goomba', balloon.x + 10, balloon.y + 16);
      survivor.hp = 8;
      survivor.maxHp = 8;
      state.enemies.push(defeated, survivor);
      updateProjectiles(state, 1 / 60);
      expect(defeated.hp).toBe(0);
      expect(survivor.hp).toBeLessThan(8);
      expect(survivor.hp).toBeGreaterThan(0);
      expect(balloon.pharaohAttached).toBe(true);
      expect(balloon.pharaohStopHit).not.toBe(true);
    });

    it('deflects an attached balloon on enemy contact with the source vertical impulse', () => {
      const state = beginPharaohShot('bass');
      const balloon = state.projectiles.find(projectile => projectile.kind === 'pharaoh_balloon')!;
      updateProjectiles(state, 0.25);
      const enemy = makeEnemy('goomba', balloon.x + 10, balloon.y + 16);
      enemy.armored = true;
      enemy.pierceResistance = 5;
      state.enemies.push(enemy);
      updateProjectiles(state, 1 / 60);
      expect(balloon.pharaohAttached).toBe(false);
      expect(balloon.pharaohDetached).toBe(true);
      expect(balloon.vy).toBe(-350);
      expect(balloon.vx).toBe(-450);
    });

    it('respects the one-active-projectile cap without charging for a suppressed initial shot', () => {
      const state = createTestState('megaman');
      state.player.subWeapon = 'pharaoh_shot';
      state.player.megaManWeaponEnergy.pharaohShot = 20;
      state.projectiles.push({
        id: 'existing-megaman-projectile', owner: 'player', kind: 'mega_buster',
        x: state.player.x, y: state.player.y - 20, vx: 300, vy: 0,
        width: 16, height: 16, damage: 1, facing: 1,
        age: 0, maxAge: 1, bounces: 0, gravityScale: 0, properties: [],
      });
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      expect(state.projectiles.map(projectile => projectile.kind)).toEqual(['mega_buster', 'pharaoh_balloon']);
      expect(state.player.megaManWeaponEnergy.pharaohShot).toBe(20);
      expect(state.player.shootAnimTimer).toBe(0);
    });

    it('does not create a balloon unless 8 energy remains after the initial shot', () => {
      const state = createTestState('megaman');
      state.player.subWeapon = 'pharaoh_shot';
      state.player.megaManWeaponEnergy.pharaohShot = 8;
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      expect(state.projectiles.map(projectile => projectile.kind)).toEqual(['pharaoh_shot']);
      expect(state.player.megaManWeaponEnergy.pharaohShot).toBe(4);
    });
  });

  describe('Mega Man/Bass source shooting movement guards', () => {
    it('blocks grounded movement and slide initiation during stopWhileShooting attacks', () => {
      const state = createTestState('megaman');
      state.player.subWeapon = 'metal_blade';
      state.player.megaManWeaponEnergy.metalBlade = 20;
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      expect(state.player.stopWhileShootingTimer).toBe(0.2);

      updatePlayerPhysics(state, emptyInput({ left: true, down: true, jump: true }), emptyInput(), 0.05, NOOP_CALLBACKS);
      expect(state.player.vx).toBe(0);
      expect(state.player.slideEndX).toBeUndefined();
      expect(state.player.stopWhileShootingTimer).toBeCloseTo(0.15, 6);

      for (let frame = 0; frame < 4; frame++) {
        updatePlayerPhysics(state, emptyInput({ left: true }), emptyInput(), 0.05, NOOP_CALLBACKS);
      }
      expect(state.player.stopWhileShootingTimer).toBeCloseTo(0, 6);
      expect(state.player.vx).toBeLessThan(0);
    });

    it('does not apply the grounded movement lock to source stopWalking=false weapons', () => {
      const state = createTestState('megaman');
      state.player.subWeapon = 'magma_bazooka';
      state.player.megaManWeaponEnergy.magmaBazooka = 20;
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      expect(state.player.stopWhileShootingTimer).toBeUndefined();
    });

    it('locks Bass grounded movement only while rapid-fire remains held', () => {
      const state = createTestState('bass');
      state.player.subWeapon = 'none';
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      updatePlayerPhysics(state, emptyInput({ attack: true, left: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      expect(state.player.vx).toBe(0);

      updatePlayerPhysics(state, emptyInput({ left: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      expect(state.player.vx).toBeLessThan(0);

      state.player.attackButtonsSwapped = true;
      state.player.vx = 0;
      updatePlayerPhysics(state, emptyInput({ special: true, left: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      expect(state.player.vx).toBe(0);
    });
  });

  describe('Mega Man Screw Crusher source launch and deflection', () => {
    it.each([
      { facing: 1 as const, launchVx: 150, deflectedVx: -150 },
      { facing: -1 as const, launchVx: -150, deflectedVx: 150 },
    ])('matches the source launch vector and one-time resistant-target deflection when facing $facing', ({ facing, launchVx, deflectedVx }) => {
      const state = createTestState('megaman');
      const player = state.player;
      player.x = 160;
      player.y = 448;
      player.facing = facing;
      player.subWeapon = 'screw_crusher';
      player.megaManWeaponEnergy.screwCrusher = 16;

      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      const projectile = state.projectiles.find(pr => pr.kind === 'screw_crusher')!;
      expect(projectile).toMatchObject({
        x: player.x + 48 * facing,
        y: player.y - player.height / 2,
        vx: launchVx,
        vy: -562.5,
        gravityScale: 1.25,
        damage: 1.75,
      });

      projectile.vy = 0;
      projectile.gravityScale = 0;
      const resistant = makeEnemy('goomba', projectile.x + launchVx / 60, projectile.y);
      resistant.pierceResistance = 1;
      const resistantHp = resistant.hp;
      state.enemies.push(resistant);

      updateProjectiles(state, 1 / 60);
      expect(resistant.hp).toBe(resistantHp);
      expect(projectile.vx).toBe(deflectedVx);
      expect(projectile.vy).toBe(-350);
      expect(projectile.screwCrusherStopHit).toBe(true);
      expect(state.projectiles).toContain(projectile);

      const laterTarget = makeEnemy('goomba', projectile.x, projectile.y);
      const laterTargetHp = laterTarget.hp;
      state.enemies.push(laterTarget);
      updateProjectiles(state, 1 / 60);
      expect(laterTarget.hp).toBe(laterTargetHp);
    });

    it('deflects from ordinary solid terrain, not only breakable blocks', () => {
      const state = createTestState('megaman');
      state.player.x = 160;
      state.player.y = 448;
      state.player.facing = 1;
      state.player.subWeapon = 'screw_crusher';
      state.player.megaManWeaponEnergy.screwCrusher = 16;
      state.tiles[12][6] = makeTile('ground');

      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      const projectile = state.projectiles.find(pr => pr.kind === 'screw_crusher')!;
      updateProjectiles(state, 1 / 60);

      expect(projectile.screwCrusherStopHit).toBe(true);
      expect(projectile.vx).toBe(-150);
      expect(projectile.vy).toBe(-350);
      expect(state.projectiles).toContain(projectile);
    });
  });

  describe('Mega Man Hard Knuckle source startup', () => {
    it('uses source spawn offsets, hitbox, damage and airborne stopUpdate window', () => {
      const state = createTestState('megaman');
      const player = state.player;
      player.x = 160;
      player.y = 448;
      player.onGround = false;
      player.subWeapon = 'hard_knuckle';
      player.megaManWeaponEnergy.hardKnuckle = 16;

      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      const projectile = state.projectiles.find(pr => pr.kind === 'hard_knuckle')!;
      expect(projectile).toMatchObject({
        x: 198, y: 414, vx: 0, vy: 0, width: 16, height: 12,
        damage: 8, startupTimer: 0.16, startupElapsed: 0, pierceStrength: 10, properties: [],
      });
      expect(player.hardKnuckleStopUpdateTimer).toBe(0.16);
      expect(player.stopWhileShootingTimer).toBe(0.2);
      expect(player.megaManWeaponEnergy.hardKnuckle).toBe(8);
    });

    it('uses the Proto Man, Game Boy and Rokko-Chan source y offsets', () => {
      const cases = [
        { skinNum: 2, onGround: true, offset: 19 },
        { skinNum: 3, onGround: false, offset: 31 },
        { skinNum: 11, onGround: true, offset: 22 },
        { skinNum: 11, onGround: false, offset: 32 },
      ];
      for (const entry of cases) {
        const state = createTestState('megaman');
        state.player.x = 160;
        state.player.y = 448;
        state.player.skinNum = entry.skinNum;
        state.player.onGround = entry.onGround;
        state.player.subWeapon = 'hard_knuckle';
        state.player.megaManWeaponEnergy.hardKnuckle = 16;
        handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
        expect(state.projectiles.find(pr => pr.kind === 'hard_knuckle')?.y).toBe(448 - entry.offset);
      }
    });

    it('freezes an airborne player for 160ms while shoot timers continue', () => {
      const state = createTestState('megaman');
      const player = state.player;
      player.x = 200;
      player.y = 200;
      player.vx = 100;
      player.vy = 50;
      player.onGround = false;
      player.hardKnuckleStopUpdateTimer = 0.16;
      player.stopWhileShootingTimer = 0.2;
      player.shootAnimTimer = 0.2;

      for (let frame = 0; frame < 3; frame++) {
        updatePlayerPhysics(state, emptyInput({ left: true }), emptyInput(), 0.04, NOOP_CALLBACKS);
        expect(player.x).toBe(200);
        expect(player.y).toBe(200);
      }
      expect(player.hardKnuckleStopUpdateTimer).toBeCloseTo(0.04);
      expect(player.stopWhileShootingTimer).toBeCloseTo(0.08);
      expect(player.shootAnimTimer).toBeCloseTo(0.08);

      updatePlayerPhysics(state, emptyInput({ left: true }), emptyInput(), 0.04, NOOP_CALLBACKS);
      expect(player.hardKnuckleStopUpdateTimer).toBe(0);
      expect(player.x).not.toBe(200);
    });

    it('waits for the appearance animation before accelerating and responding to vertical aim', () => {
      const state = createTestState('megaman');
      state.player.x = 160;
      state.player.y = 448;
      state.player.onGround = true;
      state.player.subWeapon = 'hard_knuckle';
      state.player.megaManWeaponEnergy.hardKnuckle = 16;
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      const projectile = state.projectiles.find(pr => pr.kind === 'hard_knuckle')!;
      const startX = projectile.x;
      const startY = projectile.y;

      updateProjectiles(state, 0.08, emptyInput({ up: true }));
      expect(projectile.startupTimer).toBeCloseTo(0.08);
      expect(projectile.x).toBe(startX);
      expect(projectile.y).toBe(startY);
      updateProjectiles(state, 0.08, emptyInput({ up: true }));
      expect(projectile.startupTimer).toBe(0);
      expect(projectile.x).toBe(startX);
      updateProjectiles(state, 0.08, emptyInput({ up: true }));
      expect(projectile.vx).toBeGreaterThan(0);
      expect(projectile.vy).toBe(-50);
      expect(projectile.x).toBeGreaterThan(startX);
      expect(projectile.y).toBeLessThan(startY);
    });

    it.each([
      { facing: 1 as const, expectedVx: 350 },
      { facing: -1 as const, expectedVx: -350 },
    ])('caps horizontal acceleration at 350px/s in the facing direction ($facing)', ({ facing, expectedVx }) => {
      const state = createTestState('megaman');
      state.player.x = 160;
      state.player.y = 448;
      state.player.facing = facing;
      state.player.onGround = true;
      state.player.subWeapon = 'hard_knuckle';
      state.player.megaManWeaponEnergy.hardKnuckle = 16;
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      const projectile = state.projectiles.find(pr => pr.kind === 'hard_knuckle')!;
      const startX = 256;
      projectile.x = startX;
      projectile.startupTimer = 0;
      projectile.stopHit = false;

      for (let frame = 0; frame < 60; frame++) {
        updateProjectiles(state, 1 / 60);
      }

      expect(projectile.vx).toBe(expectedVx);
      expect((projectile.x - startX) * facing).toBeGreaterThan(0);
    });

    it('gives up input priority over down input for the source vertical aim', () => {
      const state = createTestState('megaman');
      state.player.onGround = true;
      state.player.subWeapon = 'hard_knuckle';
      state.player.megaManWeaponEnergy.hardKnuckle = 16;
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      const projectile = state.projectiles.find(pr => pr.kind === 'hard_knuckle')!;
      projectile.startupTimer = 0;
      projectile.stopHit = false;

      updateProjectiles(state, 1 / 60, emptyInput({ up: true, down: true }));

      expect(projectile.vy).toBe(-50);
    });

    it('blocks enemy contact throughout appearance and enables it only after the 160ms source delay', () => {
      const state = createTestState('megaman');
      state.player.x = 160;
      state.player.y = 448;
      state.player.onGround = true;
      state.player.subWeapon = 'hard_knuckle';
      state.player.megaManWeaponEnergy.hardKnuckle = 16;
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      const projectile = state.projectiles.find(pr => pr.kind === 'hard_knuckle')!;
      const enemy = makeEnemy('goomba', projectile.x, projectile.y + 16);
      const initialHp = enemy.hp;
      state.enemies.push(enemy);

      expect(projectile.stopHit).toBe(true);
      updateProjectiles(state, 0.08);
      expect(enemy.hp).toBe(initialHp);
      expect(projectile.stopHit).toBe(true);

      updateProjectiles(state, 0.08);
      expect(projectile.startupTimer).toBe(0);
      expect(projectile.stopHit).toBe(false);
      expect(enemy.hp).toBeLessThan(initialHp);
    });

    it('keeps flying after a resistant target and can hit the next susceptible enemy', () => {
      const state = createTestState('megaman');
      state.player.x = 160;
      state.player.y = 448;
      state.player.onGround = true;
      state.player.subWeapon = 'hard_knuckle';
      state.player.megaManWeaponEnergy.hardKnuckle = 16;
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      const projectile = state.projectiles.find(pr => pr.kind === 'hard_knuckle')!;
      const resistant = makeEnemy('goomba', projectile.x, projectile.y + 16);
      resistant.pierceResistance = 11;
      const susceptible = makeEnemy('goomba', projectile.x, projectile.y + 16);
      const resistantHp = resistant.hp;
      const susceptibleHp = susceptible.hp;
      state.enemies.push(resistant, susceptible);

      updateProjectiles(state, 0.16);
      expect(resistant.hp).toBe(resistantHp);
      expect(susceptible.hp).toBe(susceptibleHp);
      expect(projectile.hitIds).toContain(resistant.id);
      expect(state.projectiles).toContain(projectile);

      updateProjectiles(state, 1 / 60);
      expect(susceptible.hp).toBeLessThan(susceptibleHp);
      expect(state.projectiles).not.toContain(projectile);
    });

    it('has no arbitrary age expiry and is removed only after leaving the viewport', () => {
      const state = createTestState('megaman');
      state.player.subWeapon = 'hard_knuckle';
      state.player.megaManWeaponEnergy.hardKnuckle = 16;
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      const projectile = state.projectiles.find(pr => pr.kind === 'hard_knuckle')!;
      projectile.startupTimer = 0;
      projectile.stopHit = false;
      projectile.age = 2;
      updateProjectiles(state, 1 / 60);
      expect(state.projectiles).toContain(projectile);

      projectile.x = state.cameraX - projectile.width;
      updateProjectiles(state, 1 / 60);
      expect(state.projectiles).not.toContain(projectile);
    });

    it('enforces the source one-non-default-projectile limit without spending more energy', () => {
      const state = createTestState('megaman');
      state.player.onGround = true;
      state.player.subWeapon = 'hard_knuckle';
      state.player.megaManWeaponEnergy.hardKnuckle = 16;
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      expect(state.projectiles.filter(pr => pr.kind === 'hard_knuckle')).toHaveLength(1);
      expect(state.player.megaManWeaponEnergy.hardKnuckle).toBe(8);

      state.player.attackCooldown = 0;
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      expect(state.projectiles.filter(pr => pr.kind === 'hard_knuckle')).toHaveLength(1);
      expect(state.player.megaManWeaponEnergy.hardKnuckle).toBe(8);
      expect(state.player.shootAnimTimer).toBe(0);
    });
  });

  describe('source Mega Man/Bass slide jump', () => {
    it('does not treat the initial Down+Jump slide press as a second jump', () => {
      const state = createTestState('megaman');
      updatePlayerPhysics(state, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      expect(state.player.slideEndX).toBeDefined();
      expect(state.player.vy).toBeGreaterThan(-100);
    });

    it('ends Charge Kick graphic state immediately when Mega Man jumps out after releasing Down', () => {
      const state = createTestState('megaman');
      state.player.subWeapon = 'charge_kick';
      state.player.megaManWeaponEnergy.chargeKick = 8;
      updatePlayerPhysics(state, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      handlePlayerCombat(state, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60);
      expect(state.player.chargeKickActive).toBe(true);
      expect(state.player.chargeKickSlideStarted).toBe(true);

      updatePlayerPhysics(state, emptyInput({ down: true }), emptyInput({ down: true, jump: true }), 1 / 60, NOOP_CALLBACKS);
      updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput({ down: true }), 1 / 60, NOOP_CALLBACKS);

      expect(state.player.slideEndX).toBeUndefined();
      expect(state.player.slideTimer).toBe(0);
      expect(state.player.vy).toBeLessThan(-600);
      expect(state.player.chargeKickActive).toBe(false);
      expect(state.player.chargeKickSlideStarted).toBe(false);
      expect(state.player.chargeKickElapsed).toBe(0);
      expect(state.player.chargeKickHitIds).toEqual([]);
      expect(state.player.chargeKickGroundHitIds).toEqual([]);
    });

    it('does not buffer a standard Mega Man slide jump while Down remains held', () => {
      const state = createTestState('megaman');
      updatePlayerPhysics(state, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      updatePlayerPhysics(state, emptyInput({ down: true }), emptyInput({ down: true, jump: true }), 1 / 60, NOOP_CALLBACKS);
      updatePlayerPhysics(state, emptyInput({ down: true, jump: true }), emptyInput({ down: true }), 1 / 60, NOOP_CALLBACKS);
      expect(state.player.slideEndX).toBeDefined();
      expect(state.player.jumpBufferTimer).toBe(0);
    });

    it('uses source high-jump and water high-jump impulses for slide exits', () => {
      const waterMegaMan = createTestState('megaman');
      waterMegaMan.areaType = 'water';
      updatePlayerPhysics(waterMegaMan, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      updatePlayerPhysics(waterMegaMan, emptyInput({ down: true }), emptyInput({ down: true, jump: true }), 1 / 60, NOOP_CALLBACKS);
      updatePlayerPhysics(waterMegaMan, emptyInput({ jump: true }), emptyInput({ down: true }), 1 / 60, NOOP_CALLBACKS);
      expect(waterMegaMan.player.vy).toBeLessThan(-500);
      expect(waterMegaMan.player.vy).toBeGreaterThan(-560);

      const waterRokko = createTestState('megaman');
      waterRokko.player.skinNum = 11;
      waterRokko.areaType = 'water';
      updatePlayerPhysics(waterRokko, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      updatePlayerPhysics(waterRokko, emptyInput({ down: true }), emptyInput({ down: true, jump: true }), 1 / 60, NOOP_CALLBACKS);
      updatePlayerPhysics(waterRokko, emptyInput({ down: true, jump: true }), emptyInput({ down: true }), 1 / 60, NOOP_CALLBACKS);
      expect(waterRokko.player.vy).toBeLessThan(-600);
    });

    it('lets Bass dash-jump while Down is held and preserves its air double jump', () => {
      const state = createTestState('bass');
      updatePlayerPhysics(state, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      updatePlayerPhysics(state, emptyInput({ down: true }), emptyInput({ down: true, jump: true }), 1 / 60, NOOP_CALLBACKS);
      updatePlayerPhysics(state, emptyInput({ down: true, jump: true }), emptyInput({ down: true }), 1 / 60, NOOP_CALLBACKS);
      expect(state.player.slideEndX).toBeUndefined();
      expect(state.player.vy).toBeLessThan(-600);
      expect(state.player.jumpsRemaining).toBe(1);
    });

    it('lets Quick Man Bass jump out of a slide but does not grant an air double jump', () => {
      const state = createTestState('bass');
      state.player.skinNum = 7;
      state.player.subWeapon = 'charge_kick';
      state.player.megaManWeaponEnergy.chargeKick = 8;
      updatePlayerPhysics(state, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      updatePlayerPhysics(state, emptyInput({ down: true }), emptyInput({ down: true, jump: true }), 1 / 60, NOOP_CALLBACKS);
      expect(state.player.slideEndX).toBeDefined();
      expect(state.player.inWater).toBe(false);
      updatePlayerPhysics(state, emptyInput({ down: true, jump: true }), emptyInput({ down: true }), 1 / 60, NOOP_CALLBACKS);
      expect(state.player.slideEndX).toBeUndefined();
      expect(state.player.vy).toBeLessThan(-600);
      expect(state.player.jumpsRemaining).toBe(0);
    });

    it('allows Bass to use its source air double jump while the slide state is airborne', () => {
      const state = createTestState('bass');
      updatePlayerPhysics(state, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      updatePlayerPhysics(state, emptyInput({ down: true }), emptyInput({ down: true, jump: true }), 1 / 60, NOOP_CALLBACKS);
      state.player.onGround = false;
      state.player.onPlatform = false;
      state.player.y -= 12;
      state.player.jumpsRemaining = 1;
      updatePlayerPhysics(state, emptyInput({ down: true, jump: true }), emptyInput({ down: true }), 1 / 60, NOOP_CALLBACKS);
      expect(state.player.slideEndX).toBeUndefined();
      expect(state.player.vy).toBeLessThan(-500);
      expect(state.player.vy).toBeGreaterThan(-560);
      expect(state.player.jumpsRemaining).toBe(0);
    });

    it('does not jump out while a low ceiling blocks clearance or jump later after it clears', () => {
      const state = createTestState('megaman');
      for (let col = 5; col <= 10; col++) state.tiles[12][col] = makeTile('ground');
      updatePlayerPhysics(state, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      updatePlayerPhysics(state, emptyInput({ down: true }), emptyInput({ down: true, jump: true }), 1 / 60, NOOP_CALLBACKS);
      updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput({ down: true }), 1 / 60, NOOP_CALLBACKS);
      expect(state.player.slideEndX).toBeDefined();
      expect(state.player.jumpBufferTimer).toBe(0);

      for (let col = 5; col <= 10; col++) state.tiles[12][col] = makeTile('empty');
      updatePlayerPhysics(state, emptyInput(), emptyInput({ jump: true }), 1 / 60, NOOP_CALLBACKS);
      expect(state.player.slideEndX).toBeDefined();
    });
  });

  describe('source Mega Man/Bass slide hRects', () => {
    it.each([
      ['megaman', 16], ['megaman', 17], ['megaman', 25], ['megaman', 26],
      ['bass', 7], ['bass', 8],
    ] as const)('%s source skin %i disables the ordinary slide but allows Charge Kick override', (character, skinNum) => {
      const ordinary = createTestState(character);
      ordinary.player.skinNum = skinNum;
      updatePlayerPhysics(ordinary, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      expect(ordinary.player.slideEndX).toBeUndefined();
      expect(ordinary.player.vy).toBeLessThan(0);

      const chargeKick = createTestState(character);
      chargeKick.player.skinNum = skinNum;
      chargeKick.player.subWeapon = 'charge_kick';
      chargeKick.player.megaManWeaponEnergy.chargeKick = 4;
      updatePlayerPhysics(chargeKick, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      expect(chargeKick.player.slideEndX).toBeDefined();
      expect(chargeKick.player.vx).toBe(300);
    });

    it('uses the 27x30 slide-frame hRect for Mega Man skins without dash jump', () => {
      const state = createTestState('megaman');
      state.player.x = 160;
      state.player.y = 448;
      state.player.slideEndX = 285;
      expect(getHeroCollisionBounds(state.player)).toEqual({ left: 146.5, top: 418, right: 173.5, bottom: 448 });
    });

    it('uses the 27x48 dash-frame hRect for Rokko-Chan and standard Bass', () => {
      const rokko = createTestState('megaman');
      rokko.player.skinNum = 11;
      rokko.player.x = 160;
      rokko.player.y = 448;
      rokko.player.slideEndX = 285;
      expect(getHeroCollisionBounds(rokko.player)).toEqual({ left: 146.5, top: 400, right: 173.5, bottom: 448 });

      const bass = createTestState('bass');
      bass.player.x = 160;
      bass.player.y = 448;
      bass.player.slideEndX = 285;
      expect(getHeroCollisionBounds(bass.player)).toEqual({ left: 146.5, top: 400, right: 173.5, bottom: 448 });
    });

    it('uses the 27x30 slide-frame hRect for both Quick Man Bass skins', () => {
      for (const skinNum of [7, 8]) {
        const state = createTestState('bass');
        state.player.skinNum = skinNum;
        state.player.x = 160;
        state.player.y = 448;
        state.player.slideEndX = 285;
        expect(getHeroCollisionBounds(state.player)).toEqual({ left: 146.5, top: 418, right: 173.5, bottom: 448 });
      }
    });
  });

  describe('Mega Man/Bass small-gap slide recovery', () => {
    it.each(['megaman', 'bass'] as const)('%s recovers support across a one-column gap', character => {
      const state = createTestState(character);
      const player = state.player;
      player.x = 176;
      player.y = 448;
      player.slideEndX = 300;
      state.tiles[14][5] = makeTile('empty');

      expect(getMegaManSmallGapSupportY(state, player)).toBe(448);
    });

    it.each([-1, 1] as const)('uses the same two-column support rule when facing %s', facing => {
      const state = createTestState('megaman');
      const player = state.player;
      player.x = 176;
      player.y = 448;
      player.facing = facing;
      player.slideEndX = 300;
      state.tiles[14][5] = makeTile('empty');

      expect(getMegaManSmallGapSupportY(state, player)).toBe(448);
    });

    it('accepts a left-column SpringRed as Ground support when the right column has ordinary Ground', () => {
      const state = createTestState('megaman');
      const player = state.player;
      player.x = 176;
      player.y = 448;
      player.slideEndX = 300;
      state.tiles[14][5] = makeTile('empty');
      state.springs.push({
        id: 'small-gap-left-red-spring',
        x: 144,
        y: 480,
        width: 28,
        height: 32,
        kind: 'red',
        compressTimer: 0,
      });

      expect(getMegaManSmallGapSupportY(state, player)).toBe(448);
    });

    it('requires both neighboring columns to have solid Ground at the exact same height', () => {
      const state = createTestState('megaman');
      const player = state.player;
      player.x = 176;
      player.y = 448;
      player.slideEndX = 300;
      state.tiles[14][5] = makeTile('empty');
      state.tiles[14][6] = makeTile('empty');
      state.platforms.push({
        id: 'small-gap-platform-only',
        x: 192,
        y: 448,
        width: 32,
        height: 8,
        vx: 0,
        vy: 0,
        baseX: 192,
        baseY: 448,
        platformType: 'Static',
        phase: 0,
        falling: false,
        triggered: false,
      });

      expect(getMegaManSmallGapSupportY(state, player)).toBeUndefined();
      state.tiles[14][6] = makeTile('ground');
      player.y = 448.5;
      expect(getMegaManSmallGapSupportY(state, player)).toBeUndefined();
    });

    it('does not recover across either level boundary', () => {
      const state = createTestState('megaman');
      const player = state.player;
      player.slideEndX = 300;
      player.y = 448;

      player.x = 48;
      expect(getMegaManSmallGapSupportY(state, player)).toBeUndefined();

      player.x = state.cols * TILE_SIZE - 16;
      expect(getMegaManSmallGapSupportY(state, player)).toBeUndefined();
    });

    it('hands off to a right-column SpringRed launch instead of treating it as ordinary floor', () => {
      const state = createTestState('megaman');
      const player = state.player;
      player.x = 176;
      player.y = 448;
      player.slideEndX = 300;
      player.slideDirection = 1;
      player.slideTimer = 125 / 300;
      player.vx = 300;
      player.chargeKickActive = true;
      state.tiles[14][5] = makeTile('empty');
      state.tiles[14][6] = makeTile('empty');
      state.springs.push({
        id: 'small-gap-red-spring',
        x: 208,
        y: 480,
        width: 28,
        height: 32,
        kind: 'red',
        compressTimer: 0,
      });

      updatePlayerPhysics(state, emptyInput(), emptyInput(), 0, NOOP_CALLBACKS);

      expect(state.springs[0].pendingPlayerVx).toBe(300);
      expect(state.springs[0].pendingPlayerX).toBe(176);
      expect(state.springs[0].compressTimer).toBe(0.2);
      expect(player.y).toBe(448);
      expect(player.vx).toBe(0);
      expect(player.vy).toBe(0);
      expect(player.onGround).toBe(false);
      expect(player.slideEndX).toBeUndefined();
      expect(player.chargeKickActive).toBe(false);
    });

    it('restores floor contact before Charge Kick is ended on a one-column gap', () => {
      const state = createTestState('megaman');
      const player = state.player;
      player.x = 176;
      player.y = 448;
      player.slideEndX = 300;
      player.slideDirection = 1;
      player.slideTimer = 125 / 300;
      player.vx = 300;
      player.chargeKickActive = true;
      state.tiles[14][5] = makeTile('empty');

      updatePlayerPhysics(state, emptyInput(), emptyInput(), 0, NOOP_CALLBACKS);

      expect(player.onGround).toBe(true);
      expect(player.y).toBe(448);
      expect(player.vy).toBe(0);
      expect(player.slideEndX).toBe(300);
      expect(player.chargeKickActive).toBe(true);
    });
  });

  describe('Mega Man/Bass source slide travel', () => {
    it.each(['megaman', 'bass'] as const)('%s travels exactly 125px at 300px/s, including in water', character => {
      const state = createTestState(character);
      const player = state.player;
      player.x = 200;
      player.inWater = true;
      const startX = player.x;

      updatePlayerPhysics(state, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      expect(player.vx).toBe(300);
      expect(player.slideEndX).toBe(startX + 125);
      player.chargeKickActive = true;
      player.chargeKickSlideStarted = true;
      player.chargeKickElapsed = 0.2;
      player.chargeKickHitIds = ['enemy'];
      player.chargeKickGroundHitIds = ['brick'];

      for (let frame = 0; frame < 100 && player.slideEndX !== undefined; frame++) {
        updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);
      }

      // Source checkState() exits only after nx crosses (not merely reaches) slideEndX.
      expect(player.x).toBeGreaterThan(startX + 125);
      expect(player.x).toBeLessThanOrEqual(startX + 140);
      expect(player.slideTimer).toBe(0);
      expect(player.slideEndX).toBeUndefined();
      expect(player.slideDirection).toBeUndefined();
      expect(player.vx).toBe(0);
      expect(player.chargeKickActive).toBe(false);
      expect(player.chargeKickSlideStarted).toBe(false);
      expect(player.chargeKickElapsed).toBe(0);
      expect(player.chargeKickHitIds).toEqual([]);
      expect(player.chargeKickGroundHitIds).toEqual([]);
    });

    it('treats a SpringRed ground object as overhead slide obstruction using its source hit rectangle', () => {
      const state = createTestState('megaman');
      state.player.x = 176;
      state.springs.push({
        id: 'slide-ceiling-spring',
        x: 160,
        y: 416,
        width: 28,
        height: 32,
        kind: 'red',
        compressTimer: 0,
      });

      expect(hasMegaManSlideCeiling(state, state.player)).toBe(true);
    });

    it('does not treat a SpringRed outside the source horizontal hit rectangle as a ceiling', () => {
      const state = createTestState('megaman');
      state.player.x = 176;
      state.springs.push({
        id: 'slide-ceiling-spring-outside-x',
        x: 145,
        y: 416,
        width: 28,
        height: 32,
        kind: 'red',
        compressTimer: 0,
      });

      expect(hasMegaManSlideCeiling(state, state.player)).toBe(false);
    });

    it('uses SpringRed bottom-Y coordinates when checking overhead clearance', () => {
      const state = createTestState('megaman');
      state.player.x = 176;
      state.springs.push({
        id: 'slide-ceiling-spring-bottom-y',
        x: 160,
        y: 450,
        width: 28,
        height: 32,
        kind: 'red',
        compressTimer: 0,
      });

      expect(hasMegaManSlideCeiling(state, state.player)).toBe(true);
    });

    it.each([1, -1] as const)('keeps ST_SLIDE active when the player reaches the exact endpoint (%s)', direction => {
      const state = createTestState('megaman');
      const player = state.player;
      player.x = 200;
      player.facing = direction;
      player.onGround = true;
      player.slideDirection = direction;
      player.slideEndX = player.x + direction * 5;
      player.slideTimer = 1 / 60;
      player.vx = direction * 300;

      updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

      expect(player.x).toBe(200 + direction * 5);
      expect(player.slideEndX).toBe(200 + direction * 5);
      expect(player.slideDirection).toBe(direction);
      expect(player.vx).toBe(direction * 300);
    });

    it('continues past the nominal endpoint until a low ceiling clears', () => {
      const state = createTestState('megaman');
      const player = state.player;
      player.x = 176;
      // Match the source overhead band with a continuous row of solid Ground tiles.
      for (let col = 5; col <= 10; col++) state.tiles[12][col] = makeTile('ground');
      expect(isSolidAt(state, 5, 12)).toBe(true);
      expect(hasMegaManSlideCeiling(state, player)).toBe(true);

      updatePlayerPhysics(state, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      const nominalEnd = player.slideEndX!;
      for (let frame = 0; frame < 100 && player.slideEndX !== undefined; frame++) {
        updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);
      }

      expect(player.x).toBeGreaterThan(nominalEnd);
      expect(player.slideEndX).toBeUndefined();
      expect(player.slideTimer).toBe(0);
      expect(player.vx).toBe(0);
    });

    it('keeps the source 125px distance when sliding left', () => {
      const state = createTestState('megaman');
      const player = state.player;
      player.x = 320;
      player.facing = -1;
      const startX = player.x;

      updatePlayerPhysics(state, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      expect(player.vx).toBe(-300);
      for (let frame = 0; frame < 100 && player.slideEndX !== undefined; frame++) {
        updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      }

      expect(player.x).toBeLessThan(startX - 125);
      expect(player.x).toBeGreaterThanOrEqual(startX - 140);
      expect(player.slideTimer).toBe(0);
      expect(player.vx).toBe(0);
    });
  });

  it.each(['megaman', 'bass'] as const)('%s cancels a slide on opposite input without changing facing when there is no overhead obstruction', character => {
    const state = createTestState(character);
    const player = state.player;
    player.x = 200;
    updatePlayerPhysics(state, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(player.slideEndX).toBeDefined();
    expect(player.facing).toBe(1);
    player.chargeKickActive = true;
    player.chargeKickSlideStarted = true;
    player.chargeKickElapsed = 0.2;
    player.chargeKickHitIds = ['enemy'];
    player.chargeKickGroundHitIds = ['brick'];

    updatePlayerPhysics(state, emptyInput({ left: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(player.slideEndX).toBeUndefined();
    expect(player.slideDirection).toBeUndefined();
    expect(player.slideTimer).toBe(0);
    expect(player.vx).toBe(0);
    // MegaManBase.movePlayer() only changes scaleX on an actual low-ceiling reversal.
    expect(player.facing).toBe(1);
    expect(player.chargeKickActive).toBe(false);
    expect(player.chargeKickSlideStarted).toBe(false);
    expect(player.chargeKickElapsed).toBe(0);
    expect(player.chargeKickHitIds).toEqual([]);
    expect(player.chargeKickGroundHitIds).toEqual([]);
  });

  it('ends Charge Kick when the slide leaves the ground and enters the jump state', () => {
    const state = createTestState('megaman');
    const player = state.player;
    player.x = 176;
    player.subWeapon = 'charge_kick';
    player.megaManWeaponEnergy.chargeKick = 8;

    updatePlayerPhysics(state, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    handlePlayerCombat(state, emptyInput(), emptyInput(), 1 / 60);
    expect(player.slideEndX).toBeDefined();
    expect(player.chargeKickActive).toBe(true);

    state.tiles[state.rows - 1][5] = makeTile('empty');
    state.tiles[state.rows - 1][6] = makeTile('empty');
    player.vy = 1;
    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.onGround).toBe(false);
    expect(player.slideEndX).toBeUndefined();
    expect(player.slideDirection).toBeUndefined();
    expect(player.slideTimer).toBe(0);
    expect(player.chargeKickActive).toBe(false);
    expect(player.chargeKickSlideStarted).toBe(false);
  });

  it.each(['megaman', 'bass'] as const)('moves a falling %s slide below nearby Ground before ending the slide', character => {
    const state = createTestState(character);
    const player = state.player;
    player.x = 176;
    player.y = 448;
    player.onGround = true;
    player.vx = 0;
    player.vy = 0;
    player.slideEndX = 300;
    player.slideDirection = 1;
    player.slideTimer = 0.1;
    state.tiles[12][5] = makeTile('ground');
    for (const col of [4, 5, 6, 7]) state.tiles[state.rows - 1][col] = makeTile('empty');

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.onGround).toBe(false);
    expect(player.y).toBe(character === 'bass' ? 464 : 446);
    expect(player.slideEndX).toBeUndefined();
    expect(player.slideTimer).toBe(0);
  });

  it('uses the SpringRed hitbox bottom when separating a falling slide', () => {
    const state = createTestState('megaman');
    const player = state.player;
    player.x = 176;
    player.y = 448;
    player.onGround = true;
    player.vx = 0;
    player.vy = 0;
    player.slideEndX = 300;
    player.slideDirection = 1;
    player.slideTimer = 0.1;
    state.springs.push({
      id: 'fall-slide-spring', x: 160, y: 416, width: 28, height: 32,
      kind: 'red', compressTimer: 0,
    });
    for (const col of [4, 5, 6, 7]) state.tiles[state.rows - 1][col] = makeTile('empty');

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.onGround).toBe(false);
    expect(player.y).toBe(446);
    expect(player.slideEndX).toBeUndefined();
  });

  it.each(['megaman', 'bass'] as const)(
    '%s does not restart horizontal motion after a wall stop while the low ceiling remains',
    (character) => {
      const state = createTestState(character);
      const player = state.player;
      player.x = 176;
      for (let col = 5; col <= 10; col++) state.tiles[12][col] = makeTile('ground');
      state.tiles[13][6] = makeTile('ground');

      updatePlayerPhysics(state, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      expect(player.slideEndX).toBeDefined();
      expect(player.vx).toBe(0);
      const wallStoppedX = player.x;

      state.tiles[13][6] = makeTile('empty');
      updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      expect(player.x).toBe(wallStoppedX);
      expect(player.vx).toBe(0);
      expect(player.slideEndX).toBeDefined();
      player.chargeKickActive = true;
      player.chargeKickSlideStarted = true;
      player.chargeKickElapsed = 0.2;
      player.chargeKickHitIds = ['enemy'];
      player.chargeKickGroundHitIds = ['brick'];

      for (let col = 5; col <= 10; col++) state.tiles[12][col] = makeTile('empty');
      updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      expect(player.slideEndX).toBeUndefined();
      expect(player.vx).toBe(0);
      expect(player.chargeKickActive).toBe(false);
      expect(player.chargeKickSlideStarted).toBe(false);
      expect(player.chargeKickElapsed).toBe(0);
      expect(player.chargeKickHitIds).toEqual([]);
      expect(player.chargeKickGroundHitIds).toEqual([]);
    }
  );

  it.each(['megaman', 'bass'] as const)(
    '%s reverses a slide under a low ceiling and stops when the ceiling clears',
    (character) => {
      const state = createTestState(character);
      state.player.x = 176;
      for (let col = 5; col <= 10; col++) state.tiles[12][col] = makeTile('ground');
      updatePlayerPhysics(state, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);

      updatePlayerPhysics(state, emptyInput({ left: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      expect(state.player.facing).toBe(-1);
      expect(state.player.slideDirection).toBe(-1);
      expect(state.player.slideStopPending).toBe(true);

      for (let col = 5; col <= 10; col++) state.tiles[12][col] = makeTile('empty');
      updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      expect(state.player.slideEndX).toBeUndefined();
      expect(state.player.slideStopPending).toBe(false);
      expect(state.player.vx).toBe(0);
    }
  );

  describe('Mega Man/Bass source slide-disabled skins', () => {
    it.each([
      ['megaman', 16], ['megaman', 17], ['megaman', 25], ['megaman', 26],
      ['bass', 7], ['bass', 8],
    ] as const)('%s source skin %i jumps instead of sliding without Charge Kick', (character, skinNum) => {
      const state = createTestState(character);
      state.player.skinNum = skinNum;

      updatePlayerPhysics(state, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);

      expect(state.player.slideEndX).toBeUndefined();
      expect(state.player.vy).toBeLessThan(0);
    });

    it('allows a disabled skin to slide only with an active, funded Charge Kick slot', () => {
      const primary = createTestState('bass');
      primary.player.skinNum = 7;
      primary.player.subWeapon = 'charge_kick';
      primary.player.megaManWeaponEnergy.chargeKick = 4;
      updatePlayerPhysics(primary, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      expect(primary.player.slideEndX).toBe(primary.player.x + 120);

      const secondary = createTestState('megaman');
      secondary.player.skinNum = 16;
      secondary.player.chargeKickSecondaryEnabled = true;
      secondary.player.megaManWeaponEnergy.chargeKick = 4;
      updatePlayerPhysics(secondary, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      expect(secondary.player.slideEndX).toBe(secondary.player.x + 120);

      const unfunded = createTestState('bass');
      unfunded.player.skinNum = 7;
      unfunded.player.subWeapon = 'charge_kick';
      unfunded.player.megaManWeaponEnergy.chargeKick = 3;
      updatePlayerPhysics(unfunded, emptyInput({ down: true, jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      expect(unfunded.player.slideEndX).toBeUndefined();
      expect(unfunded.player.vy).toBeLessThan(0);
    });
  });

  describe('Bill individual weapon pickups', () => {
    it('unlocks each canonical weapon and applies source weapon priority', () => {
      const state = createTestState('bill');
      const pickups = [
        ['UPG_flare', 'flare_gun', 'flare_gun'],
        ['UPG_laser', 'laser_gun', 'laser_gun'],
        ['UPG_spread', 'spread_gun', 'spread_gun'],
        ['UPG_machine', 'machine_gun', 'machine_gun'],
      ] as const;
      for (const [pickup, weapon, selected] of pickups) {
        applyPickupToHero(state, pickup);
        expect(state.player.upgrades).toContain(pickup);
        expect(state.player.unlockedWeapons).toContain(weapon);
        expect(state.player.subWeapon).toBe(selected);
      }
    });

    it('does not let a lower-priority direct pickup replace the active bundle weapon', () => {
      const state = createTestState('bill');
      applyPickupToHero(state, 'mushroom');
      expect(state.player.subWeapon).toBe('machine_gun');
      applyPickupToHero(state, 'UPG_flare');
      expect(state.player.subWeapon).toBe('machine_gun');
    });
  });

  it.each(['megaman', 'bass'] as const)('%s applies Energy Balancer without changing weapon selection', character => {
    const state = createTestState(character);
    const selectedWeapon = state.player.subWeapon;
    applyPickupToHero(state, 'UPG_energyBalancer');
    expect(state.player.upgrades).toContain('UPG_energyBalancer');
    expect(state.player.upgrades).toContain('energyBalancer');
    expect(state.player.subWeapon).toBe(selectedWeapon);
  });

  describe('Mega Man/Bass direct weapon pickups', () => {
  it.each(['megaman', 'bass'] as const)('%s applies each remaining source weapon pickup without changing the selected weapon', character => {
    const pickups = [
      ['UPG_metalBlade', 'metal_blade'],
      ['UPG_hardKnuckle', 'hard_knuckle'],
      ['UPG_pharaohShot', 'pharaoh_shot'],
      ['UPG_flameBlast', 'flame_blast'],
      ['UPG_magmaBazooka', 'magma_bazooka'],
      ['UPG_waterShield', 'water_shield'],
      ['UPG_screwCrusher', 'screw_crusher'],
    ] as const;
    const state = createTestState(character);
    for (const [pickup, weapon] of pickups) {
      applyPickupToHero(state, pickup);
      expect(state.player.upgrades).toContain(pickup);
      expect(state.player.unlockedWeapons).toContain(weapon);
    }
    expect(state.player.subWeapon).toBe('none');
  });

  });

  describe('Mega Man/Bass Charge Kick', () => {
    it.each(['megaman', 'bass'] as const)('%s unlocks Charge Kick from its source upgrade pickup', character => {
      const state = createTestState(character);
      applyPickupToHero(state, 'UPG_chargeKick');
      expect(state.player.upgrades).toContain('UPG_chargeKick');
      expect(state.player.unlockedWeapons).toContain('charge_kick');
      expect(state.player.subWeapon).toBe('charge_kick');
    });

    it.each(['megaman', 'bass'] as const)('%s activates the source Charge Kick on slide for 4 energy', character => {
      const state = createTestState(character);
      state.player.subWeapon = 'charge_kick';
      state.player.megaManWeaponEnergy.chargeKick = 8;
      state.player.slideTimer = 0.5;

      handlePlayerCombat(state, emptyInput(), emptyInput(), 1 / 60);

      expect(state.player).toMatchObject({ chargeKickSlideStarted: true, chargeKickActive: true });
      expect(state.player.megaManWeaponEnergy.chargeKick).toBe(4);
    });

    it('breaks overlapping Brick ground targets with source Charge Kick damage once per slide contact', () => {
      const state = createTestState('megaman');
      const brick = makeTile('brick');
      state.tiles[5][6] = brick;
      state.player.x = 6 * TILE_SIZE + 16;
      state.player.y = 5 * TILE_SIZE + 16;
      state.player.chargeKickActive = true;
      state.player.slideTimer = 0.5;

      expect(hitChargeKickGroundBlocks(state, state.player)).toBe(1);
      expect(brick.broken).toBe(true);
      expect(hitChargeKickGroundBlocks(state, state.player)).toBe(0);
    });

    it('bounces an ItemBlock touched by an active Charge Kick instead of breaking it', () => {
      const state = createTestState('bass');
      const itemBlock = makeTile('qblock', { item: 'mushroom' });
      state.tiles[5][6] = itemBlock;
      state.player.x = 6 * TILE_SIZE + 16;
      state.player.y = 5 * TILE_SIZE + 16;
      state.player.chargeKickActive = true;
      state.player.slideTimer = 0.5;

      expect(hitChargeKickGroundBlocks(state, state.player)).toBe(1);
      expect(itemBlock.kind).toBe('hard');
      expect(itemBlock.bumpVel).toBe(-150);
      expect(hitChargeKickGroundBlocks(state, state.player)).toBe(0);
    });

    it('re-hits an empty ItemBlock only after the Charge Kick leaves and re-enters contact', () => {
      const state = createTestState('megaman');
      const itemBlock = makeTile('qblock');
      state.tiles[5][6] = itemBlock;
      state.player.x = 6 * TILE_SIZE + 16;
      state.player.y = 5 * TILE_SIZE + 16;
      state.player.chargeKickActive = true;
      state.player.slideTimer = 0.5;

      expect(hitChargeKickGroundBlocks(state, state.player)).toBe(1);
      expect(hitChargeKickGroundBlocks(state, state.player)).toBe(0);
      state.player.x = 10 * TILE_SIZE + 16;
      expect(hitChargeKickGroundBlocks(state, state.player)).toBe(0);
      state.player.x = 6 * TILE_SIZE + 16;
      expect(hitChargeKickGroundBlocks(state, state.player)).toBe(1);
    });

    it('filters non-attackable Ground surfaces from the Charge Kick hit path', () => {
      const state = createTestState('megaman');
      const ground = makeTile('ground');
      state.tiles[5][6] = ground;
      state.player.x = 6 * TILE_SIZE + 16;
      state.player.y = 5 * TILE_SIZE + 16;
      state.player.chargeKickActive = true;
      state.player.slideTimer = 0.5;

      expect(hitChargeKickGroundBlocks(state, state.player)).toBe(0);
      expect(ground.kind).toBe('ground');
      expect(ground.hitCount).toBeUndefined();
    });

    it('does not attack ground blocks outside an active Charge Kick slide', () => {
      const state = createTestState('megaman');
      const brick = makeTile('brick');
      state.tiles[5][6] = brick;
      state.player.x = 6 * TILE_SIZE + 16;
      state.player.y = 5 * TILE_SIZE + 16;
      state.player.slideTimer = 0.5;

      expect(hitChargeKickGroundBlocks(state, state.player)).toBe(0);
      expect(brick.broken).toBeUndefined();
    });

    it('does not activate or spend energy when the selected weapon is unaffordable', () => {
      const state = createTestState('megaman');
      state.player.subWeapon = 'charge_kick';
      state.player.megaManWeaponEnergy.chargeKick = 0;
      state.player.slideTimer = 0.5;

      handlePlayerCombat(state, emptyInput(), emptyInput(), 1 / 60);

      expect(state.player.chargeKickActive).toBe(false);
      expect(state.player.megaManWeaponEnergy.chargeKick).toBe(0);
    });

    it('damages an overlapping enemy once and protects the sliding player from contact damage', () => {
      const state = createTestState('megaman');
      const enemy = makeEnemy('goomba', state.player.x, state.player.y);
      enemy.hp = 10;
      enemy.maxHp = 10;
      enemy.vx = 0;
      enemy.gravityAffected = false;
      state.enemies.push(enemy);
      state.player.subWeapon = 'charge_kick';
      state.player.megaManWeaponEnergy.chargeKick = 8;
      state.player.slideTimer = 0.5;

      handlePlayerCombat(state, emptyInput(), emptyInput(), 1 / 60);
      updateEnemiesAndHazards(state, 1 / 60);
      expect(enemy.hp).toBeCloseTo(6.5);
      expect(state.player.invulnTimer).toBe(0);

      updateEnemiesAndHazards(state, 1 / 60);
      expect(enemy.hp).toBeCloseTo(6.5);
      expect(state.player.invulnTimer).toBe(0);
    });

    it('clears the attack state when the slide ends', () => {
      const state = createTestState('bass');
      state.player.subWeapon = 'charge_kick';
      state.player.megaManWeaponEnergy.chargeKick = 8;
      state.player.slideTimer = 0.5;
      handlePlayerCombat(state, emptyInput(), emptyInput(), 1 / 60);
      state.player.slideTimer = 0;

      handlePlayerCombat(state, emptyInput(), emptyInput(), 1 / 60);

      expect(state.player.chargeKickActive).toBe(false);
      expect(state.player.chargeKickSlideStarted).toBe(false);
    });
  });

  const advanceRyuFireDragonBallThrow = (state: ReturnType<typeof createTestState>) => {
    for (let frame = 0; frame < 3; frame++) {
      handlePlayerCombat(state, emptyInput(), emptyInput(), 1 / 60);
    }
  };

  it('unlocks Ryu Fire Dragon Ball and fires it on the source second throw frame', () => {
    const state = createTestState('ryu');
    applyPickupToHero(state, 'UPG_fireDragonBall');
    expect(state.player.upgrades).toContain('UPG_fireDragonBall');
    expect(state.player.unlockedWeapons).toContain('fire_dragon_ball');
    expect(state.player.subWeapon).toBe('fire_dragon_ball');

    state.player.ryuNinjitsuAmmo = 20;
    handlePlayerCombat(state, emptyInput({ run: true }), emptyInput(), 1 / 60);
    expect(state.player.ryuNinjitsuAmmo).toBe(20);
    expect(state.projectiles).toHaveLength(0);
    expect(state.player.ryuThrowTimer).toBeCloseTo(0.27);
    handlePlayerCombat(state, emptyInput(), emptyInput(), 1 / 60);
    handlePlayerCombat(state, emptyInput(), emptyInput(), 1 / 60);
    expect(state.projectiles).toHaveLength(0);
    expect(state.player.ryuNinjitsuAmmo).toBe(20);
    handlePlayerCombat(state, emptyInput(), emptyInput(), 1 / 60);
    expect(state.player.ryuNinjitsuAmmo).toBe(15);
    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0]).toMatchObject({
      kind: 'fire_dragon_ball', attackId: 'ryu_fire_dragon_ball',
      vx: 450, vy: 450, width: 24, height: 24, damage: 4, pierceStrength: 6,
    });
  });

  it('uses the source left-facing crouch and wall-climb muzzle offsets', () => {
    const crouching = createTestState('ryu');
    applyPickupToHero(crouching, 'UPG_fireDragonBall');
    crouching.player.facing = -1;
    crouching.player.crouching = true;
    handlePlayerCombat(crouching, emptyInput({ run: true }), emptyInput(), 1 / 60);
    advanceRyuFireDragonBallThrow(crouching);
    expect(crouching.projectiles[0]).toMatchObject({
      x: crouching.player.x - 26, y: crouching.player.y - 32, vx: -450,
    });

    const falling = createTestState('ryu');
    applyPickupToHero(falling, 'UPG_fireDragonBall');
    falling.player.facing = -1;
    falling.player.onGround = false;
    handlePlayerCombat(falling, emptyInput({ run: true }), emptyInput(), 1 / 60);
    advanceRyuFireDragonBallThrow(falling);
    expect(falling.projectiles[0]).toMatchObject({
      x: falling.player.x - 26, y: falling.player.y - 42, vx: -450,
    });

    const climbing = createTestState('ryu');
    applyPickupToHero(climbing, 'UPG_fireDragonBall');
    climbing.player.facing = -1;
    climbing.player.wallClinging = true;
    climbing.player.onGround = false;
    handlePlayerCombat(climbing, emptyInput({ run: true }), emptyInput(), 1 / 60);
    advanceRyuFireDragonBallThrow(climbing);
    expect(climbing.projectiles[0]).toMatchObject({
      x: climbing.player.x - 20, y: climbing.player.y - 45, vx: -450,
    });

    const backwardsClimbing = createTestState('ryu');
    applyPickupToHero(backwardsClimbing, 'UPG_fireDragonBall');
    backwardsClimbing.player.facing = -1;
    backwardsClimbing.player.wallClinging = true;
    backwardsClimbing.player.onGround = false;
    handlePlayerCombat(backwardsClimbing, emptyInput({ run: true, right: true }), emptyInput(), 1 / 60);
    advanceRyuFireDragonBallThrow(backwardsClimbing);
    expect(backwardsClimbing.projectiles[0]).toMatchObject({
      x: backwardsClimbing.player.x + 40, y: backwardsClimbing.player.y - 45, vx: 450,
    });
  });

  it('normalizes original UPG_ pickup identifiers from level XML', () => {
    const mario = createTestState('mario').player;
    const link = createTestState('link').player;
    expect(resolveBlockPickupKind('UPG_mushroom', mario)).toBe('mushroom');
    expect(resolveBlockPickupKind('UPG_fireFlower', mario)).toBe('mushroom');
    mario.powerTier = 1;
    expect(resolveBlockPickupKind('UPG_fireFlower', mario)).toBe('fireFlower');
    expect(resolveBlockPickupKind('UPG_fireFlower', link)).toBe('fireFlower');
    expect(resolveBlockPickupKind('UPG_oneUpMushroom', mario)).toBe('oneUp');
  });

  it('converts duplicate Mushroom pickups to Fire Flower for Sophia in classic-upgrades mode', () => {
    const sophia = createTestState('sophia').player;
    expect(resolveBlockPickupKind('Mushroom', sophia, true)).toBe('mushroom');

    sophia.powerTier = 1;
    expect(resolveBlockPickupKind('Mushroom', sophia, true)).toBe('fireFlower');
    // Modern mode delegates ordinary red Mushroom blocks to the available
    // Sophia upgrade pool through Pickup.generateNextUpgrade().
    expect(resolveBlockPickupKind('Mushroom', sophia, false, () => 0)).toBe('UPG_hover');
  });

  it('supports the original crouch jump for Mario and Luigi', () => {
    for (const character of ['mario', 'luigi'] as const) {
      const state = createTestState(character);
      const p = state.player;
      const crouchInput = emptyInput({ down: true, jump: true });
      updatePlayerPhysics(state, crouchInput, emptyInput(), 1 / 60, NOOP_CALLBACKS);

      expect(p.vy).toBeLessThan(0);
      expect(p.onGround).toBe(false);
      expect(p.crouchJump).toBe(true);
      expect(p.crouching).toBe(true);
      expect(p.height).toBe(30);

      // The crouch pose/hitbox remains active while the jump is airborne.
      updatePlayerPhysics(state, crouchInput, crouchInput, 1 / 60, NOOP_CALLBACKS);
      expect(p.vy).toBeLessThan(0);
      expect(p.crouching).toBe(true);
      expect(p.height).toBe(30);
    }
  });

  it('does not allow a fresh jump after walking off a solid tile', () => {
    const state = createTestState('mario', 20, 15, 0);
    const floorRow = state.rows - 1;
    const playerCol = 5;
    state.tiles[floorRow][playerCol] = makeTile('empty');
    state.player.x = playerCol * TILE_SIZE + TILE_SIZE / 2;
    state.player.onGround = true;
    state.player.vx = 0;

    // First frame: leave the edge without pressing jump.
    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(state.player.onGround).toBe(false);
    expect(state.player.jumpsRemaining).toBe(0);

    // A jump press while falling must not be treated as a coyote jump.
    const fallingVelocity = state.player.vy;
    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(state.player.vy).toBeGreaterThanOrEqual(fallingVelocity);
    expect(state.player.jumpsRemaining).toBe(0);
  });

  it('uses the original ceiling displacement and applies gravity after a held-jump headbutt', () => {
    for (const character of ['mario', 'luigi'] as const) {
      const state = createTestState(character, 20, 15, 0);
      state.tiles[10][5] = makeTile('qblock', { item: 'Coin', coinsLeft: 1 });
      const p = state.player;
      p.x = 5 * TILE_SIZE + TILE_SIZE / 2;
      p.y = 11 * TILE_SIZE + p.height - 2;
      p.vy = -220;
      p.onGround = false;
      p.jumpRise = true;
      p.jumpTargetY = p.y - 100;
      p.jumpMinY = p.y - 38;

      updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput({ jump: true }), 1 / 60, NOOP_CALLBACKS);
      expect(p.vy).toBe(100);
      expect(p.jumpRise).toBe(false);

      const beforeRelease = p.vy;
      updatePlayerPhysics(state, emptyInput({ jump: false }), emptyInput({ jump: true }), 1 / 60, NOOP_CALLBACKS);
      expect(p.vy).toBeGreaterThan(beforeRelease);
      expect(p.vy).toBeCloseTo(100 + CHAR_META[character].gravity / 60, 5);
    }
  });

  it('clamps variable-height jump at the crossed apex without a one-frame downward snap', () => {
    for (const character of ['mario', 'luigi'] as const) {
      const state = createTestState(character);
      const p = state.player;
      p.onGround = false;
      p.y = 383;
      p.vy = -300;
      p.jumpRise = true;
      p.jumpTargetY = 300;
      p.jumpMinY = 380;

      updatePlayerPhysics(state, emptyInput({ jump: false }), emptyInput({ jump: true }), 1 / 60, NOOP_CALLBACKS);
      expect(p.y).toBe(380);
      expect(p.jumpRise).toBe(false);
    }
  });

  it('does not snap Mario or Luigi downward when jump is released after minimum height', () => {
    for (const character of ['mario', 'luigi'] as const) {
      const state = createTestState(character);
      const p = state.player;
      p.onGround = false;
      p.y = 375;
      p.vy = -300;
      p.jumpRise = true;
      p.jumpTargetY = 300;
      p.jumpMinY = 380;

      updatePlayerPhysics(state, emptyInput({ jump: false }), emptyInput({ jump: true }), 1 / 60, NOOP_CALLBACKS);

      expect(p.jumpRise).toBe(false);
      expect(p.y).toBeLessThan(375);
      expect(p.y).not.toBe(380);
      expect(p.vy).toBeLessThan(0);
    }
  });

  it('restores normal gravity immediately after headbutting a block while jump is held', () => {
    for (const character of ['mario', 'luigi'] as const) {
      const state = createTestState(character, 20, 15, 0);
      state.tiles[10][5] = makeTile('qblock', { item: 'Coin', coinsLeft: 1 });
      const p = state.player;
      p.x = 5 * TILE_SIZE + TILE_SIZE / 2;
      p.y = 11 * TILE_SIZE + p.height - 2;
      p.vy = -220;
      p.onGround = false;
      p.jumpRise = true;
      p.jumpTargetY = p.y - 100;
      p.jumpMinY = p.y - 38;
      p.jumpReleased = false;

      // Contact the block while the jump button remains held.
      updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput({ jump: true }), 1 / 60, NOOP_CALLBACKS);
      expect(state.tiles[10][5].used).toBe(true);
      expect(p.jumpRise).toBe(false);
      expect(p.jumpTargetY).toBeUndefined();
      expect(p.jumpMinY).toBeUndefined();

      const reboundVelocity = p.vy;
      updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput({ jump: true }), 1 / 60, NOOP_CALLBACKS);
      expect(p.vy).toBeGreaterThan(reboundVelocity);
    }
  });

  it('matches SWF hRect dimensions across heroes and enemies', () => {
    expect(CHAR_META.mario).toMatchObject({ baseWidth: 26, baseHeight: 30, tallHeight: 56 });
    expect(CHAR_META.link).toMatchObject({ baseWidth: 27, baseHeight: 30 });
    expect(CHAR_META.megaman).toMatchObject({ baseWidth: 27, baseHeight: 48 });
    expect(CHAR_META.samus).toMatchObject({ baseWidth: 27, baseHeight: 62 });
    expect(CHAR_META.simon).toMatchObject({ baseWidth: 27, baseHeight: 60 });
    expect(CHAR_META.simon).toMatchObject({ walkSpeed: 150, runSpeed: 150, jumpPower: 565, gravity: 1500, maxFallSpeed: 2000 });
    expect(CHAR_META.bill).toMatchObject({ baseWidth: 27, baseHeight: 63 });
    expect(CHAR_META.ryu).toMatchObject({ baseWidth: 27, baseHeight: 54 });
    expect(CHAR_META.sophia).toMatchObject({ baseWidth: 38, baseHeight: 31 });

    expect(getEnemyDimensions('goomba')).toEqual({ width: 28, height: 30 });
    expect(getEnemyDimensions('koopa_green')).toEqual({ width: 28, height: 28, shellHeight: 26 });
    expect(getEnemyDimensions('hammer_bro')).toEqual({ width: 20, height: 36 });
    expect(getEnemyDimensions('bowser')).toEqual({ width: 29, height: 48 });
    expect(getEnemyDimensions('lakitu')).toEqual({ width: 32, height: 32 });
    expect(getEnemyDimensions('bullet_bill')).toEqual({ width: 32, height: 28 });
    expect(getEnemyDimensions('blooper')).toEqual({ width: 30, height: 48 });
  });

  it('prevents tall Mario and Morph Ball Samus from standing up inside a 1-tile ceiling tunnel', () => {
    const state = createTestState('mario', 20, 15, 1);
    const floorY = 14 * TILE_SIZE;
    // Place ceiling 1 tile (32px) above floor on col 5 (row 12 is ceiling; row 13 is 32px tunnel)
    state.tiles[12][5] = makeTile('brick');
    state.player.x = 5 * TILE_SIZE + 16;
    state.player.y = floorY;
    state.player.crouching = true;
    state.player.height = 30;

    // Headroom check confirms tall Mario (56px) cannot occupy this spot
    expect(canOccupyBox(state, state.player.x, state.player.y, 26, 56)).toBe(false);

    // Release Down: Mario stays crouched instead of clipping into row 12
    updatePlayerPhysics(state, emptyInput(), emptyInput({ down: true }), 1 / 60, NOOP_CALLBACKS);
    expect(state.player.crouching).toBe(true);
    expect(state.player.height).toBe(30);

    // Now test Samus Morph Ball under the same 1-tile tunnel
    const samusState = createTestState('samus', 20, 15, 1);
    samusState.tiles[12][5] = makeTile('brick');
    samusState.player.x = 5 * TILE_SIZE + 16;
    samusState.player.y = floorY;
    samusState.player.upgrades = ['morphBall'];
    samusState.player.morphBall = true;
    samusState.player.height = 26;

    // Pressing Up tries to unmorph, but ceiling keeps Morph Ball engaged
    updatePlayerPhysics(samusState, emptyInput({ up: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(samusState.player.morphBall).toBe(true);
    expect(samusState.player.height).toBe(26);
  });

  it('hits only the single closest overhead block and applies 9px ceiling corner rounding', () => {
    // 1. Two adjacent question blocks: hitting center closer to col 5 triggers only col 5
    const state = createTestState('mario', 20, 15, 0);
    state.tiles[10][5] = makeTile('qblock', { item: 'Coin', coinsLeft: 1 });
    state.tiles[10][6] = makeTile('qblock', { item: 'Coin', coinsLeft: 1 });
    // Center at 6*32 - 3 = 189 (overlaps col 5 [160..192] and col 6 [192..224] via halfW=13, closest center is col 5 at 176)
    state.player.x = 6 * TILE_SIZE - 3;
    state.player.y = 11 * TILE_SIZE + state.player.height - 2;
    state.player.vy = -220;
    state.player.onGround = false;

    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput({ jump: true }), 1 / 60, NOOP_CALLBACKS);
    expect(state.tiles[10][5].used).toBe(true);
    expect(state.tiles[10][6].used).toBeUndefined();

    // 2. Corner rounding nudge when grazing <= 9px into a single block with open neighbor
    const cornerState = createTestState('mario', 20, 15, 0);
    cornerState.tiles[10][6] = makeTile('brick');
    // Player right edge = blkLeft + 5px (<= CORNER_ROUNDING_AMOUNT=9)
    cornerState.player.x = 6 * TILE_SIZE - cornerState.player.width / 2 + (CORNER_ROUNDING_AMOUNT - 4);
    cornerState.player.y = 11 * TILE_SIZE + cornerState.player.height - 1;
    cornerState.player.vy = -240;
    cornerState.player.onGround = false;

    updatePlayerPhysics(cornerState, emptyInput({ jump: true }), emptyInput({ jump: true }), 1 / 60, NOOP_CALLBACKS);
    expect(cornerState.player.x + cornerState.player.width / 2).toBeLessThanOrEqual(6 * TILE_SIZE);
    expect(cornerState.player.vy).toBeLessThan(0);
    expect(cornerState.tiles[10][6].bumpOffset ?? 0).toBe(0);
  });

  it('moves paired Pully platforms in opposite directions and releases both at the bottom', () => {
    const state = createTestState('mario');
    const upper = {
      id: 'pulley_upper', x: 120, y: 200, width: 96, height: 16,
      vx: 0, vy: 0, baseX: 120, baseY: 200, platformType: 'Pully',
      phase: 0, falling: false, triggered: false, pulleyPartnerId: 'pulley_lower',
      pulleyYMin: 100, pulleyYMid: 250, pulleyYMax: 400, pulleyLoc: 'mid' as const,
    };
    const lower = {
      ...upper, id: 'pulley_lower', x: 320, y: 300, baseX: 320, baseY: 300,
      pulleyPartnerId: 'pulley_upper',
    };
    state.platforms.push(upper, lower);
    state.player.x = 150;
    state.player.y = 198;
    state.player.vy = 120;
    state.player.onGround = false;

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(state.player.onPlatform).toBe(true);
    expect(upper.y).toBeGreaterThan(200);
    expect(lower.y).toBeLessThan(300);
    expect(upper.vy).toBeGreaterThan(0);
    expect(lower.vy).toBeLessThan(0);

    const bottomState = createTestState('mario');
    const topSide = { ...upper, y: 200, vy: 0, pulleyLoc: 'top' as const };
    const bottomSide = {
      ...lower, y: 300, vy: 0, pulleyLoc: 'bottom' as const,
    };
    bottomState.platforms.push(topSide, bottomSide);
    bottomState.player.x = 350;
    bottomState.player.y = 298;
    bottomState.player.vy = 120;
    bottomState.player.onGround = false;
    updatePlayerPhysics(bottomState, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(topSide.platformType).toBe('PullyFalling');
    expect(bottomSide.platformType).toBe('PullyFalling');
    expect(bottomState.score).toBe(1000);
  });

  it('uses the original boss camera and Bowser axe scroll boundaries', () => {
    const bossState = createTestState('mario');
    bossState.player.x = 400;
    bossState.cameraX = 0;
    bossState.enemies.push(makeEnemy('bowser', 480, 300));
    updatePlayerPhysics(bossState, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    updateCamera(bossState, 1 / 60);
    expect(bossState.cameraPlayerUncentered).toBe(true);
    expect(bossState.cameraX).toBeCloseTo(150 / 60, 5);

    const axeState = createTestState('mario');
    axeState.worldWidth = 1200;
    axeState.player.x = 1000;
    axeState.axe = { x: 800, y: 400, triggered: false };
    updatePlayerPhysics(axeState, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    updateCamera(axeState, 1 / 60);
    expect(axeState.cameraX).toBe(312);

    const classicState = createTestState('mario');
    classicState.worldWidth = 1200;
    classicState.cameraX = 300;
    classicState.cameraScrollsLeft = false;
    classicState.player.x = 100;
    updatePlayerPhysics(classicState, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    updateCamera(classicState, 1 / 60);
    expect(classicState.cameraX).toBe(300);

    const recoveryState = createTestState('mario');
    recoveryState.cameraPlayerUncentered = true;
    recoveryState.player.x = 300;
    updatePlayerPhysics(recoveryState, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    updateCamera(recoveryState, 1 / 60);
    expect(recoveryState.cameraPlayerUncentered).toBe(false);
    expect(recoveryState.cameraX).toBe(44);

    const autoState = createTestState('mario');
    autoState.worldWidth = 1200;
    autoState.cameraX = 10;
    autoState.player.x = 300;
    autoState.cameraAutoScroll = true;
    updatePlayerPhysics(autoState, emptyInput(), emptyInput(), 0.1, NOOP_CALLBACKS);
    updateCamera(autoState, 0.1);
    expect(autoState.cameraX).toBe(54);
    expect(autoState.player.x).toBe(310);
  });

  it('awards the original flagpole height scores at exact height thresholds', () => {
    expect(findGoalBonus(0.9)).toBe(5000);
    expect(findGoalBonus(0.65)).toBe(2000);
    expect(findGoalBonus(0.4)).toBe(800);
    expect(findGoalBonus(0.2)).toBe(400);
    expect(findGoalBonus(0.199)).toBe(100);
  });

  it('triggers Sophia flagpole contact from the vehicle hitbox before its center reaches the pole', () => {
    const state = createTestState('sophia');
    const p = state.player;
    state.flagpole = {
      x: 240,
      topY: state.worldHeight - TILE_SIZE * 3 - 300,
      bottomY: state.worldHeight - TILE_SIZE * 3,
      flagY: 100,
      triggered: false,
    };
    p.x = 220;
    p.y = 400;
    p.vx = 0;
    p.vy = 0;
    p.onGround = true;
    p.sophiaHovering = true;
    p.sophiaHoverEngaged = true;
    p.sophiaHoverTransitionTimer = 0.04;

    const bounds = getHeroCollisionBounds(p);
    expect(p.x).toBe(state.flagpole.x - 20);
    expect(bounds.right).toBeGreaterThan(state.flagpole.x - 6);

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(state.flagpole.triggered).toBe(true);
    expect(state.flagpole.flagY).toBe(100);
    expect(p.goalState?.phase).toBe('sliding');
    expect(p.sophiaHovering).toBe(false);
    expect(p.sophiaHoverEngaged).toBe(false);
    expect(p.sophiaHoverTransitionTimer).toBe(0);
    expect(p.sophiaHoverExitTimer).toBe(0);
  });

  it('keeps the flag moving from the pole top while Sophia lands before it stops', () => {
    const state = createTestState('sophia');
    const p = state.player;
    const poleBottomY = state.worldHeight - TILE_SIZE * 3;
    const flagStopY = poleBottomY - TILE_SIZE * 1.25;
    state.flagpole = {
      x: p.x,
      topY: poleBottomY - 300,
      bottomY: poleBottomY,
      flagY: 200,
      triggered: true,
    };
    p.y = state.worldHeight - TILE_SIZE - 10;
    p.onGround = false;
    p.goalState = { phase: 'sliding', timer: 0, flagY: 200 };

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.1, NOOP_CALLBACKS);

    expect(state.flagpole.flagY).toBe(222);
    expect(p.y).toBe(state.worldHeight - TILE_SIZE);
    expect(p.onGround).toBe(true);
    expect(p.goalState?.phase).toBe('sliding');

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.6, NOOP_CALLBACKS);

    expect(state.flagpole.flagY).toBe(flagStopY);
    expect(p.y).toBe(state.worldHeight - TILE_SIZE);
    expect(p.onGround).toBe(true);
    expect(p.goalState?.phase).toBe('flag_delay');
  });

  it('waits the original 300ms after the flagpole slide before walking', () => {
    const state = createTestState('mario');
    const p = state.player;
    // This fixture needs a real floor: the original resumes gravity after the
    // flag delay, so an empty test map would let the player fall out of the stage.
    for (const tile of state.tiles[state.rows - 1]) {
      tile.kind = 'ground';
      tile.broken = false;
    }
    const initialX = p.x;
    const poleBottomY = state.worldHeight - TILE_SIZE * 3;
    const flagStopY = poleBottomY - TILE_SIZE * 1.25;
    p.y = state.worldHeight - TILE_SIZE;
    p.vy = 0;
    state.flagpole = {
      x: initialX,
      topY: poleBottomY - 300,
      bottomY: poleBottomY,
      flagY: flagStopY,
      triggered: true,
    };
    state.castleDoor = { x: initialX + 200, y: 0 };
    p.goalState = { phase: 'sliding', timer: 0, flagY: flagStopY };

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(p.goalState?.phase).toBe('flag_delay');
    expect(p.x).toBe(initialX);
    expect(p.y).toBe(state.worldHeight - TILE_SIZE);
    expect(p.facing).toBe(-1);

    for (let frame = 0; frame < 5; frame++) {
      updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);
    }
    expect(p.goalState?.phase).toBe('flag_delay');
    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);
    expect(p.goalState?.phase).toBe('walking');
    expect(p.goalState?.winMusicDelay).toBe(0.25);
    expect(p.facing).toBe(1);

    for (let frame = 0; frame < 30; frame++) {
      updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    }
    expect(p.x).toBeGreaterThan(initialX);
    expect(p.vx).toBeGreaterThan(0);
  });

  it('applies character-specific damage impulses instead of a generic knockback', () => {
    const cases = [
      { character: 'mario', vx: 0, vy: 0, invuln: 2.5 },
      { character: 'luigi', vx: 0, vy: 0, invuln: 2.5 },
      { character: 'link', vx: -500, vy: 0, invuln: 1.25 },
      { character: 'samus', vx: -185, vy: -250, invuln: 1.25 },
      { character: 'simon', vx: -565, vy: -300, invuln: 1.25 },
      { character: 'ryu', vx: -150, vy: -385, invuln: 1.25 },
      { character: 'megaman', vx: -80, vy: 0, invuln: 1.25 },
      { character: 'bass', vx: -80, vy: 0, invuln: 1.25 },
      { character: 'sophia', vx: -1000, vy: 0, invuln: 1.25 },
      { character: 'bill', vx: 0, vy: 0, invuln: 1.25 },
    ] as const;

    for (const item of cases) {
      const state = createTestState(item.character, 20, 15, 1);
      state.player.onGround = true;
      state.player.vx = 0;
      state.player.vy = 0;
      damagePlayer(state, state.player.x + 100);
      expect(state.player.vx).toBe(item.vx);
      expect(state.player.vy).toBe(item.vy);
      expect(state.player.invulnTimer).toBe(item.invuln);
    }
  });

  it('detaches Sophia from an attached wall when damage is taken', () => {
    const state = createTestState('sophia', 20, 15, 1);
    const player = state.player;
    player.x = 100;
    player.y = 100;
    player.onGround = false;
    setSophiaGeometry(player, 'left-wall', 'left-wall');
    damagePlayer(state, player.x + 100);

    expect(player.sophiaOrientation).toBe('floor');
    expect(player.sophiaSupport).toBe('floor');
    expect(player.onGround).toBe(true);
    expect(player.x).toBe(119);
    expect(player.y).toBe(115.5);
    expect(player.invulnTimer).toBe(1.25);
  });

  it('cancels an in-progress Sophia wall transfer before applying damage', () => {
    const state = createTestState('sophia', 20, 15, 1);
    const player = state.player;
    player.upgrades.push('UPG_wallClimb');
    setSophiaGeometry(player, 'floor', 'floor');
    expect(startSophiaWallTransition(
      player, 'left-wall',
      { left: 64, top: 96, right: 96, bottom: 128 },
      false, 1, 8
    )).not.toBeNull();

    damagePlayer(state, player.x + 100);

    expect(player.sophiaWallTransitionActive).toBeFalsy();
    expect(player.sophiaWallTransition).toBeUndefined();
    expect(player.sophiaOrientation).toBe('floor');
    expect(player.sophiaSupport).toBe('none');
    expect(player.onGround).toBe(false);
  });

  it('uses the original motion constants and activation rules for moving platforms', () => {
    const dt = 1 / 60;
    const cases: Array<{
      type: string;
      x?: number;
      y?: number;
      expectedX?: number;
      expectedY?: number;
      triggered?: boolean;
    }> = [
      { type: 'ConstantFall', y: 200, expectedY: 200 + 110 * dt },
      { type: 'ConstantRise', y: 200, expectedY: 200 - 110 * dt },
      { type: 'StepFall', y: 200, expectedY: 200, triggered: false },
      { type: 'StepFall', y: 200, expectedY: 200 + 225 * dt, triggered: true },
      { type: 'StepConstantRight', x: 100, expectedX: 100, triggered: false },
      { type: 'StepConstantRight', x: 100, expectedX: 100 + 120 * dt, triggered: true },
    ];

    for (const item of cases) {
      const state = createTestState();
      const platform = {
        id: 'platform_motion',
        x: item.x ?? 100,
        y: item.y ?? 200,
        width: 96,
        height: 16,
        vx: 0,
        vy: 0,
        baseX: item.x ?? 100,
        baseY: item.y ?? 200,
        platformType: item.type,
        phase: 0,
        falling: false,
        triggered: item.triggered ?? false,
      };
      state.platforms.push(platform);
      updatePlayerPhysics(state, emptyInput(), emptyInput(), dt, NOOP_CALLBACKS);

      if ('expectedY' in item) expect(platform.y).toBeCloseTo(item.expectedY, 5);
      if ('expectedX' in item) expect(platform.x).toBeCloseTo(item.expectedX, 5);
    }

    const wrapState = createTestState();
    const fallingPlatform = {
      id: 'fall_wrap', x: 100, y: wrapState.worldHeight + 1, width: 96, height: 16,
      vx: 0, vy: 0, baseX: 100, baseY: wrapState.worldHeight + 1,
      platformType: 'ConstantFall', phase: 0, falling: false, triggered: false,
    };
    const risingPlatform = {
      ...fallingPlatform, id: 'rise_wrap', y: -9, baseY: -9, platformType: 'ConstantRise',
    };
    wrapState.platforms.push(fallingPlatform, risingPlatform);
    updatePlayerPhysics(wrapState, emptyInput(), emptyInput(), dt, NOOP_CALLBACKS);
    expect(fallingPlatform.y).toBe(-8);
    expect(risingPlatform.y).toBe(wrapState.worldHeight);

    const carryState = createTestState('mario');
    const moving = {
      id: 'step_constant_right', x: 100, y: 200, width: 96, height: 16,
      vx: 0, vy: 0, baseX: 100, baseY: 200, platformType: 'StepConstantRight',
      phase: 0, falling: false, triggered: false,
    };
    carryState.platforms.push(moving);
    carryState.player.x = 150;
    carryState.player.y = 198;
    carryState.player.vy = 120;
    carryState.player.onGround = false;
    updatePlayerPhysics(carryState, emptyInput(), emptyInput(), dt, NOOP_CALLBACKS);
    expect(moving.x).toBeCloseTo(100 + 120 * dt, 5);
    expect(carryState.player.x).toBeCloseTo(150 + 120 * dt, 5);
    updatePlayerPhysics(carryState, emptyInput(), emptyInput(), dt, NOOP_CALLBACKS);
    expect(carryState.player.x).toBeCloseTo(150 + 240 * dt, 5);

    const fallingState = createTestState('mario', 20, 15, 0);
    const falling = {
      id: 'step_fall_carry', x: 100, y: 200, width: 96, height: 16,
      vx: 0, vy: 0, baseX: 100, baseY: 200, platformType: 'StepFall',
      phase: 0, falling: false, triggered: false,
    };
    fallingState.platforms.push(falling);
    fallingState.player.x = 150;
    fallingState.player.y = 198;
    fallingState.player.vy = 120;
    updatePlayerPhysics(fallingState, emptyInput(), emptyInput(), dt, NOOP_CALLBACKS);
    expect(fallingState.player.onPlatform).toBe(true);
    expect(falling.y).toBeCloseTo(200 + 225 * dt, 5);
    updatePlayerPhysics(fallingState, emptyInput(), emptyInput(), dt, NOOP_CALLBACKS);
    expect(fallingState.player.y).toBeCloseTo(falling.y, 5);

    const waveState = createTestState();
    const horizontal = {
      id: 'wave_horizontal', x: 100, y: 200, width: 96, height: 16,
      vx: 0, vy: 0, baseX: 100, baseY: 200, platformType: 'WaveHorizontal',
      phase: 0, falling: false, triggered: false,
    };
    const vertical = {
      ...horizontal, id: 'wave_vertical', platformType: 'WaveVertical',
    };
    waveState.platforms.push(horizontal, vertical);
    updatePlayerPhysics(waveState, emptyInput(), emptyInput(), dt, NOOP_CALLBACKS);
    expect(horizontal.x).toBeCloseTo(100, 5);
    expect(vertical.y).toBeCloseTo(200, 5);
    updatePlayerPhysics(waveState, emptyInput(), emptyInput(), dt, NOOP_CALLBACKS);
    expect(horizontal.x).toBeCloseTo(100 + Math.sin(1.5 * dt) * 60, 5);
    expect(vertical.y).toBeCloseTo(200 + Math.sin(dt) * 150, 5);
  });

  it('uses Sophia rotated HRect bounds for tangential wall collisions', () => {
    const state = createTestState('sophia');
    const player = state.player;
    setSophiaGeometry(player, 'left-wall', 'left-wall');
    player.x = 6 * TILE_SIZE;
    player.y = 8 * TILE_SIZE + 5;
    player.onGround = false;
    player.vx = 0;
    player.vy = 185;
    // The rotated HRect is [x, x + 31] by [y - 19, y + 19].
    // A block below and in front of the wall path stops its lower edge at y=9*32.
    state.tiles[7][5] = makeTile('ground');
    state.tiles[8][5] = makeTile('ground');
    state.tiles[9][6] = makeTile('ground');
    state.tiles[10][6] = makeTile('ground');
    state.tiles[9][6] = makeTile('ground');

    updatePlayerPhysics(state, emptyInput({ down: true }), emptyInput(), 0.1, NOOP_CALLBACKS);

    expect(player.y).toBeCloseTo(9 * TILE_SIZE - 19, 5);
    expect(player.vy).toBe(0);
    expect(player.onGround).toBe(false);
  });


  it('resolves upward tangential contact on Sophia right walls with the mirrored HRect', () => {
    const state = createTestState('sophia');
    const player = state.player;
    setSophiaGeometry(player, 'right-wall', 'right-wall');
    player.x = 6 * TILE_SIZE;
    player.y = 9 * TILE_SIZE + 27;
    player.onGround = false;
    player.vx = 0;
    player.vy = -185;
    // Right-wall orientation mirrors the HRect to [x - 31, x].
    // Keep visible support to the right of the rotated HRect while the
    // separate block above tests the leading-edge collision.
    state.tiles[9][6] = makeTile('ground');
    state.tiles[10][6] = makeTile('ground');
    state.tiles[8][5] = makeTile('ground');

    updatePlayerPhysics(state, emptyInput({ up: true }), emptyInput(), 0.1, NOOP_CALLBACKS);

    expect(player.y).toBeCloseTo(9 * TILE_SIZE + 19, 5);
    expect(player.vy).toBe(0);
    expect(player.onGround).toBe(false);
  });

  it('detaches Sophia when all three wall-support probes are empty', () => {
    const state = createTestState('sophia');
    const player = state.player;
    setSophiaGeometry(player, 'left-wall', 'left-wall');
    player.x = 6 * TILE_SIZE;
    player.y = 8 * TILE_SIZE;
    player.onGround = false;
    player.vx = 0;
    player.vy = 0;
    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(player.sophiaOrientation).toBe('floor');
    expect(player.sophiaSupport).toBe('floor');
    expect(player.x).toBeCloseTo(6 * TILE_SIZE + 19, 5);
    expect(player.y).toBeCloseTo(8 * TILE_SIZE + 15.5, 5);
    expect(player.onGround).toBe(true);
  });

  it('keeps player grounded on downward moving platforms without stutter', () => {
    const state = createTestState('mario', 20, 15, 0);
    state.platforms.push({
      id: 'plat_down',
      x: 4 * TILE_SIZE,
      y: 10 * TILE_SIZE,
      width: 3 * TILE_SIZE,
      height: 16,
      vx: 0,
      vy: 75,
      baseX: 4 * TILE_SIZE,
      baseY: 10 * TILE_SIZE,
      platformType: 'MoveDown',
      phase: 0,
      falling: false,
      triggered: false,
    });
    state.player.x = 5 * TILE_SIZE;
    state.player.y = 10 * TILE_SIZE;
    state.player.vy = 0;

    for (let f = 0; f < 5; f++) {
      updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
      expect(state.player.onPlatform).toBe(true);
      expect(state.player.onGround).toBe(true);
    }
  });

  it('uses multi-row enemy wall collision, Red Koopa ledge turn, kicked-shell brick break, and shell wakeup hRect', () => {
    const state = createTestState('mario', 20, 15, 0);
    state.player.x = TILE_SIZE;
    // Place floating brick only at top half of tall Bowser (row 12) while col 8 row 13 is empty
    state.tiles[12][8] = makeTile('brick');
    const bowser = makeEnemy('bowser', 7 * TILE_SIZE + 18, 14 * TILE_SIZE);
    bowser.vx = 100;
    // Prevent random jump during 1-frame step
    bowser.jumpTimer = 10;
    bowser.shootTimer = 10;
    state.enemies.push(bowser);

    // Move a tall Hammer Bro (36px tall) toward a high wall tile at row 12 (28px above floor -> only caught by topRow scan!)
    const hbro = makeEnemy('hammer_bro_chase', 7 * TILE_SIZE + 20, 14 * TILE_SIZE);
    hbro.vx = 80;
    hbro.shootTimer = 10;
    state.enemies.push(hbro);
    // For hammer_bro_chase, AI overrides x slightly toward player; let's test direct koopa_red + wall + ledge:
    state.enemies.length = 0;

    const koopa = makeEnemy('koopa_red', 6 * TILE_SIZE + 10, 14 * TILE_SIZE);
    // Floor pit at col 5 row 14 so Red Koopa walking left hits ledge and turns right
    state.tiles[14][5] = makeTile('empty');
    koopa.x = 6 * TILE_SIZE + 14;
    koopa.vx = -65;
    koopa.vy = 0;
    state.enemies.push(koopa);

    updateEnemiesAndHazards(state, 1 / 60);
    expect(koopa.vx).toBeGreaterThan(0);

    // Kicked shell breaks brick at row 13, col 10 horizontally
    const shell = makeEnemy('koopa_green', 9 * TILE_SIZE + 18, 14 * TILE_SIZE);
    shell.state = 'sliding_shell';
    shell.vx = 310;
    state.tiles[13][10] = makeTile('brick');
    state.enemies = [shell];

    updateEnemiesAndHazards(state, 1 / 60);
    expect(state.tiles[13][10].broken).toBe(true);
    expect(shell.vx).toBeLessThan(0);

    // Shell wakeup restores native 28px height instead of old 44px bug
    shell.state = 'shell';
    shell.stateTimer = 0.01;
    updateEnemiesAndHazards(state, 0.05);
    expect(shell.state).toBe('active');
    expect(shell.height).toBe(28);
  });

  it.each(['link_bomb', 'morph_bomb'] as const)('%s explosions damage enemies without damaging bricks or item blocks', kind => {
    const state = createTestState('mario', 20, 15, 0);
    const brick = makeTile('brick');
    const itemBlock = makeTile('qblock', { item: 'Mushroom', coinsLeft: 1 });
    state.tiles[5][5] = brick;
    state.tiles[5][6] = itemBlock;
    const enemy = makeEnemy('goomba', 5 * TILE_SIZE + 16, 5 * TILE_SIZE + 16);
    state.enemies.push(enemy);
    state.projectiles.push({
      id: `${kind}-explosion-parity`, owner: 'player', kind,
      x: 5 * TILE_SIZE + 16, y: 5 * TILE_SIZE + 16,
      vx: 0, vy: 0, width: 22, height: 22, damage: 4,
      facing: 1, age: 0.99, maxAge: 1, bounces: 0,
      gravityScale: 0, properties: ['explosive', 'pierce_armor'],
    });

    updateProjectiles(state, 0.02);

    expect(brick.kind).toBe('brick');
    expect(brick.broken).toBeFalsy();
    expect(brick.hitCount ?? 0).toBe(0);
    expect(itemBlock.kind).toBe('qblock');
    expect(itemBlock.used).toBeFalsy();
    expect(itemBlock.coinsLeft).toBe(1);
    expect(state.pickups).toHaveLength(0);
    expect(enemy.hp).toBeLessThan(enemy.maxHp);
  });

  it('lets a kicked Koopa shell activate an item block just like the original Brick subclass collision', () => {
    const state = createTestState('mario', 20, 15, 0);
    const shell = makeEnemy('koopa_green', 9 * TILE_SIZE + 18, 14 * TILE_SIZE);
    shell.state = 'sliding_shell';
    shell.vx = 310;
    const block = makeTile('qblock', { item: 'Coin', coinsLeft: 1 });
    state.tiles[13][10] = block;
    state.enemies.push(shell);

    updateEnemiesAndHazards(state, 1 / 60);

    expect(block.used).toBe(true);
    expect(block.kind).toBe('hard');
    expect(state.coins).toBe(1);
    expect(shell.vx).toBeLessThan(0);
  });

  it('keeps invincibility-cheat contact separate from star-power enemy defeat', () => {
    const state = createTestState('mario', 20, 15, 0);
    const goomba = makeEnemy('goomba', state.player.x, state.player.y);
    state.enemies.push(goomba);
    state.activeCheats = { ...DEFAULT_SETTINGS.cheats, invincible: true };
    const initialHp = goomba.hp;

    updateEnemiesAndHazards(state, 1 / 60);

    expect(state.player.dead).toBe(false);
    expect(goomba.hp).toBe(initialHp);
    expect(goomba.state).toBe('active');
    expect(state.effects.some((effect) => effect.kind === 'star_burst')).toBe(false);
  });
  it('uses direct defeat and source star score instead of normal attack damage', () => {
    const state = createTestState('mario', 20, 15, 0);
    const beetle = makeEnemy('beetle', state.player.x, state.player.y);
    state.enemies.push(beetle);
    beetle.frozenTimer = 2;
    beetle.stoppedTimer = 1;
    beetle.hitFlashTimer = 0.1;
    state.player.starTimer = 1;

    updateEnemiesAndHazards(state, 0);

    expect(beetle.state).toBe('dead');
    expect(beetle.hp).toBe(0);
    expect(beetle.frozenTimer).toBe(0);
    expect(beetle.stoppedTimer).toBe(0);
    expect(beetle.hitFlashTimer).toBe(0);
    expect(state.score).toBe(200);
    expect(state.effects.some((effect) => effect.kind === 'star_burst')).toBe(true);
    expect(state.effects.some((effect) => effect.kind === 'text' && effect.text === '200')).toBe(true);
  });

  it('treats waterMode as water for stomping and direct death', () => {
    const stompState = createTestState('mario', 20, 15, 0);
    stompState.activeCheats = {
      ...DEFAULT_SETTINGS.cheats,
      everyoneCanStomp: true,
      waterMode: true,
    };
    const blooper = makeEnemy('blooper', stompState.player.x, stompState.player.y);
    blooper.animTimer = 0;
    stompState.enemies.push(blooper);
    stompState.player.y = blooper.y - blooper.height + 10;
    stompState.player.vy = 180;
    stompState.player.onGround = false;

    updateEnemiesAndHazards(stompState, 0);

    expect(blooper.state).toBe('active');
    expect(stompState.player.dead).toBe(true);

    const deathState = createTestState('mario', 20, 15, 0);
    deathState.activeCheats = { ...DEFAULT_SETTINGS.cheats, waterMode: true };
    const goomba = makeEnemy('goomba', deathState.player.x, deathState.player.y);
    deathState.enemies.push(goomba);
    deathState.player.starTimer = 1;

    updateEnemiesAndHazards(deathState, 0);

    expect(goomba.state).toBe('dead');
    expect(goomba.vx).toBe(0);
  });

  it('keeps direct Enemy.die() entities until they leave the viewport', () => {
    const state = createTestState('mario', 20, 15, 0);
    const goomba = makeEnemy('goomba', 300, 100);
    state.enemies.push(goomba);
    state.player.x = goomba.x;
    state.player.y = goomba.y;
    state.player.starTimer = 1;

    updateEnemiesAndHazards(state, 0);

    expect(goomba.state).toBe('dead');
    expect(goomba.deathOffscreen).toBe(true);

    updateEnemiesAndHazards(state, 0.75);
    expect(state.enemies).toContain(goomba);

    updateEnemiesAndHazards(state, 0.1);
    expect(state.enemies).not.toContain(goomba);
  });

  it('uses the original zero horizontal death impulse in water', () => {
    const state = createTestState('mario', 20, 15, 0);
    state.areaType = 'water';
    const goomba = makeEnemy('goomba', state.player.x, state.player.y);
    state.enemies.push(goomba);
    state.player.starTimer = 1;

    updateEnemiesAndHazards(state, 0);

    expect(goomba.state).toBe('dead');
    expect(goomba.vx).toBe(0);
    expect(goomba.vy).toBe(-200);
  });

  it('uses direct shell defeats and the original escalating shell-hit score sequence', () => {
    const state = createTestState('mario', 20, 15, 0);
    const targets = Array.from({ length: 8 }, (_, index) =>
      makeEnemy('goomba', 300 + index, 420)
    );
    const shell = makeEnemy('koopa_green', 320, 420);
    shell.state = 'sliding_shell';
    shell.vx = 0;
    shell.shellEnemyHits = 0;
    state.enemies = [...targets, shell];

    updateEnemiesAndHazards(state, 1 / 60);

    expect(targets.every((enemy) => enemy.state === 'dead')).toBe(true);
    expect(targets.every((enemy) => enemy.vx === 100)).toBe(true);
    expect(shell.shellEnemyHits).toBe(8);
    expect(state.score).toBe(21300);
    expect(state.lives).toBe(6);
    expect(state.effects.filter((effect) => effect.kind === 'text').map((effect) => effect.text))
      .toEqual(['500', '800', '1000', '2000', '4000', '5000', '8000', '1UP']);
  });

  it('uses the original stomp score ladder and grants a life at the 1UP threshold', () => {
    const state = createTestState('mario', 20, 15, 0);
    for (let hit = 0; hit < 11; hit++) {
      const goomba = makeEnemy('goomba', 10 * TILE_SIZE, 14 * TILE_SIZE);
      state.enemies.push(goomba);
      state.player.x = goomba.x;
      state.player.y = goomba.y - goomba.height + 10;
      state.player.vy = 180;
      state.player.onGround = false;

      updateEnemiesAndHazards(state, 1 / 60);

      expect(goomba.state).toBe('squished');
    }

    expect(state.score).toBe(22000);
    expect(state.lives).toBe(6);
    expect(state.effects.some((effect) => effect.kind === 'text' && effect.text === '1UP')).toBe(true);
  });

  it('uses direct defeat for Bullet Bill and Hammer Bro stomps, without counting Bullet Bill in the chain', () => {
    const billState = createTestState('mario', 20, 15, 0);
    const bill = makeEnemy('bullet_bill', 10 * TILE_SIZE, 14 * TILE_SIZE);
    billState.enemies.push(bill);
    billState.player.x = bill.x;
    billState.player.y = bill.y - bill.height + 10;
    billState.player.vy = 180;
    billState.player.onGround = false;

    updateEnemiesAndHazards(billState, 1 / 60);

    expect(bill.state).toBe('dead');
    expect(bill.vx).toBe(0);
    expect(bill.vy).toBe(0);
    expect(billState.player.stompCombo).toBe(0);
    expect(billState.score).toBe(200);

    const broState = createTestState('mario', 20, 15, 0);
    const bro = makeEnemy('hammer_bro', 10 * TILE_SIZE, 14 * TILE_SIZE);
    broState.enemies.push(bro);
    broState.player.x = bro.x;
    broState.player.y = bro.y - bro.height + 10;
    broState.player.vy = 180;
    broState.player.onGround = false;

    updateEnemiesAndHazards(broState, 1 / 60);

    expect(bro.state).toBe('dead');
    expect(bro.hp).toBe(0);
    expect(bro.vx).toBe(0);
    expect(bro.vy).toBe(0);
    expect(broState.score).toBe(1000);
  });

  it('honors character stomp capability, the cheat override and underwater restrictions', () => {
    const makeStompAttempt = (charId: CharacterId, everyoneCanStomp: boolean, areaType: 'normal' | 'water') => {
      const state = createTestState(charId, 20, 15, 0);
      state.areaType = areaType;
      const goomba = makeEnemy('goomba', 10 * TILE_SIZE, 14 * TILE_SIZE);
      goomba.animTimer = 0;
      state.enemies.push(goomba);
      state.player.x = goomba.x;
      state.player.y = goomba.y - goomba.height + 10;
      state.player.vy = 180;
      state.player.onGround = false;
      state.activeCheats = { ...DEFAULT_SETTINGS.cheats, everyoneCanStomp };
      updateEnemiesAndHazards(state, 0);
      return { state, goomba };
    };

    const noCheat = makeStompAttempt('megaman', false, 'normal');
    expect(noCheat.goomba.state).toBe('active');
    expect(noCheat.state.player.dead).toBe(true);

    const withCheat = makeStompAttempt('megaman', true, 'normal');
    expect(withCheat.goomba.state).toBe('squished');
    expect(withCheat.state.player.dead).toBe(false);

    const underwater = makeStompAttempt('mario', true, 'water');
    expect(underwater.goomba.state).toBe('active');
    expect(underwater.state.player.dead).toBe(true);
  });

  it('keeps Crab non-stompable even when everyoneCanStomp is enabled', () => {
    const state = createTestState('mario', 20, 15, 0);
    const crab = makeEnemy('crab', 10 * TILE_SIZE, 14 * TILE_SIZE);
    state.enemies.push(crab);
    state.player.x = crab.x;
    state.player.y = crab.y - crab.height + 10;
    state.player.vy = 180;
    state.player.onGround = false;
    state.activeCheats = { ...DEFAULT_SETTINGS.cheats, everyoneCanStomp: true };

    updateEnemiesAndHazards(state, 1 / 60);

    expect(crab.state).toBe('active');
    expect(state.player.dead).toBe(true);
  });

  it('directly defeats Bloopa, Lakitu and flying Cheeps when stomped', () => {
    const cases = [
      ['blooper', 1000],
      ['lakitu', 800],
      ['cheep_flying', 200],
    ] as const;

    for (const [kind, expectedScore] of cases) {
      const state = createTestState('mario', 20, 15, 0);
      const enemy = makeEnemy(kind, 10 * TILE_SIZE, 14 * TILE_SIZE);
      state.enemies.push(enemy);
      state.player.x = enemy.x;
      enemy.animTimer = 0;
      state.player.y = kind === 'lakitu'
        ? 84 - enemy.height + 10
        : enemy.y - enemy.height + 10;
      state.player.vy = 180;
      state.player.onGround = false;

      updateEnemiesAndHazards(state, 0);

      expect(enemy.state, kind).toBe('dead');
      expect(enemy.hp).toBe(0);
      expect(enemy.vx).toBe(0);
      expect(enemy.vy).toBe(0);
      expect(state.score).toBe(expectedScore);
    }
  });

  it('keeps source non-stompable enemy classes immune to the everyoneCanStomp cheat', () => {
    const kinds = [
      'barrel',
      'fire_enemy',
      'spiny',
      'cheep_slow',
      'cheep_fast',
      'piranha_green',
      'bowser',
      'bowser_fake',
      'icicle',
    ] as const;

    for (const kind of kinds) {
      const state = createTestState('mario', 20, 15, 0);
      const enemy = makeEnemy(kind, 10 * TILE_SIZE, 14 * TILE_SIZE);
      state.enemies.push(enemy);
      state.player.x = enemy.x;
      enemy.animTimer = 0;
      state.player.y = enemy.y - enemy.height + 10;
      state.player.vy = 180;
      state.player.onGround = false;
      state.activeCheats = { ...DEFAULT_SETTINGS.cheats, everyoneCanStomp: true };

      updateEnemiesAndHazards(state, 0);

      expect(enemy.state, kind).toBe('active');
      expect(state.player.dead, kind).toBe(true);
    }
  });

  it('uses the original 4.95-second Koopa shell recovery after a stomp', () => {
    const state = createTestState('mario', 20, 15, 0);
    const koopa = makeEnemy('koopa_green', 10 * TILE_SIZE, 14 * TILE_SIZE);
    state.enemies.push(koopa);
    state.player.x = koopa.x;
    state.player.y = koopa.y - koopa.height + 10;
    state.player.vy = 180;
    state.player.onGround = false;

    updateEnemiesAndHazards(state, 0);

    expect(koopa.state).toBe('shell');
    expect(koopa.stateTimer).toBeCloseTo(4.95);
    expect(koopa.height).toBe(getEnemyDimensions('koopa_green').shellHeight);
  });

  it('does not allow stomping Fly, whose original stompable flag is false', () => {
    const state = createTestState('mario', 20, 15, 0);
    const fly = makeEnemy('fly', 10 * TILE_SIZE, 14 * TILE_SIZE);
    state.enemies.push(fly);
    state.player.x = fly.x;
    state.player.y = fly.y - fly.height + 10;
    state.player.vy = 180;
    state.player.onGround = false;

    updateEnemiesAndHazards(state, 1 / 60);

    expect(fly.state).toBe('active');
    expect(state.player.dead).toBe(true);
    expect(state.player.vy).toBe(-520);
  });

  it('applies STOMP_PADDING=15 for downward stomps, AABB projectile collisions, and melee brick breaks', () => {
    const state = createTestState('mario', 20, 15, 0);
    const goomba = makeEnemy('goomba', 10 * TILE_SIZE, 14 * TILE_SIZE);
    state.enemies.push(goomba);

    // Player descending onto goomba top within 12px of top edge (within STOMP_PADDING=15)
    state.player.x = goomba.x;
    state.player.y = goomba.y - goomba.height + 10;
    state.player.vy = 180;
    state.player.onGround = false;
    updateEnemiesAndHazards(state, 1 / 60);
    expect(goomba.state).toBe('squished');
    expect(goomba.stateTimer).toBeCloseTo(0.75);
    expect(state.player.vy).toBeLessThan(0);

    // Projectile AABB check: fireball overlapping vertical wall at left/right edge pops instead of passing center pixel
    const wallState = createTestState('mario', 20, 15, 2);
    wallState.tiles[10][8] = makeTile('hard');
    wallState.projectiles.push({
      id: 'fb_test',
      owner: 'player',
      kind: 'mario_fireball',
      x: 8 * TILE_SIZE - 4, // center is in col 7, right half overlaps col 8!
      y: 10 * TILE_SIZE + 16,
      vx: 300,
      vy: 0,
      width: 16,
      height: 16,
      damage: 1,
      facing: 1,
      age: 0,
      maxAge: 2,
      bounces: 6,
      gravityScale: 0,
      properties: ['fire'],
    });
    updateProjectiles(wallState, 1 / 60);
    expect(wallState.projectiles).toHaveLength(0);

    // A non-Bill player projectile can damage ordinary bricks and item blocks.
    const projectileBlockState = createTestState('simon', 20, 15, 0);
    projectileBlockState.tiles[10][8] = makeTile('brick');
    projectileBlockState.projectiles.push({
      id: 'bill_block_test',
      owner: 'player',
      kind: 'dagger',
      x: 8 * TILE_SIZE - 4,
      y: 10 * TILE_SIZE + 16,
      vx: 0,
      vy: 0,
      width: 16,
      height: 16,
      damage: 1,
      facing: 1,
      age: 0,
      maxAge: 2,
      bounces: 0,
      gravityScale: 0,
      properties: [],
    });
    updateProjectiles(projectileBlockState, 1 / 60);
    expect(projectileBlockState.tiles[10][8].broken).toBeUndefined();
    expect(projectileBlockState.tiles[10][8].hitCount).toBe(100);
    expect(projectileBlockState.projectiles).toHaveLength(0);
    projectileBlockState.projectiles.push({
      id: 'bill_block_test_second',
      owner: 'player',
      kind: 'dagger',
      x: 8 * TILE_SIZE - 4,
      y: 10 * TILE_SIZE + 16,
      vx: 0,
      vy: 0,
      width: 16,
      height: 16,
      damage: 1,
      facing: 1,
      age: 0,
      maxAge: 2,
      bounces: 0,
      gravityScale: 0,
      properties: [],
    });
    updateProjectiles(projectileBlockState, 1 / 60);
    expect(projectileBlockState.tiles[10][8].broken).toBe(true);

    const itemBlockState = createTestState('simon', 20, 15, 0);
    itemBlockState.tiles[10][8] = makeTile('qblock', { item: 'Coin', coinsLeft: 1 });
    itemBlockState.projectiles.push({
      id: 'bill_qblock_test',
      owner: 'player',
      kind: 'dagger',
      x: 8 * TILE_SIZE - 4,
      y: 10 * TILE_SIZE + 16,
      vx: 0,
      vy: 0,
      width: 16,
      height: 16,
      damage: 1,
      facing: 1,
      age: 0,
      maxAge: 2,
      bounces: 0,
      gravityScale: 0,
      properties: [],
    });
    updateProjectiles(itemBlockState, 1 / 60);
    expect(itemBlockState.tiles[10][8].used).toBe(true);

    // Link's boomerang turns back on enemy contact without reducing HP.
    const boomerangState = createTestState('link', 20, 15, 0);
    const boomerangTarget = makeEnemy('goomba', 8 * TILE_SIZE, 14 * TILE_SIZE);
    const targetHp = boomerangTarget.hp;
    boomerangState.enemies.push(boomerangTarget);
    boomerangState.projectiles.push({
      id: 'link_boomerang_test',
      owner: 'player',
      kind: 'boomerang',
      x: boomerangTarget.x,
      y: boomerangTarget.y - boomerangTarget.height / 2,
      vx: 0,
      vy: 0,
      width: 22,
      height: 22,
      damage: 1,
      facing: 1,
      age: 0,
      maxAge: 2,
      bounces: 0,
      gravityScale: 0,
      properties: ['pierce_always'],
    });
    updateProjectiles(boomerangState, 1 / 60);
    expect(boomerangTarget.hp).toBe(targetHp);
    expect(boomerangState.projectiles[0]?.returning).toBe(true);

    // Link sword slash breaks brick directly in front
    const linkState = createTestState('link', 20, 15, 0);
    linkState.player.x = 5 * TILE_SIZE;
    linkState.player.y = 14 * TILE_SIZE;
    linkState.player.facing = 1;
    linkState.tiles[13][5] = makeTile('brick'); // covers [160..192, 416..448], Link sword covers x+8=168..202
    handlePlayerCombat(linkState, emptyInput({ attack: true }), emptyInput(), 1 / 60);
    expect(linkState.tiles[13][5].broken).toBe(true);

    // Melee attacks also register hidden ItemBlocks in the original ground collision list.
    const hiddenItemState = createTestState('link', 20, 15, 0);
    hiddenItemState.player.x = 5 * TILE_SIZE;
    hiddenItemState.player.y = 14 * TILE_SIZE;
    hiddenItemState.player.facing = 1;
    const hiddenItemBlock = makeTile('qblock', {
      item: 'Mushroom', coinsLeft: 1, hidden: true, revealed: false,
    });
    hiddenItemState.tiles[13][5] = hiddenItemBlock;
    handlePlayerCombat(hiddenItemState, emptyInput({ attack: true }), emptyInput(), 1 / 60);
    expect(hiddenItemBlock.hidden).toBe(false);
    expect(hiddenItemBlock.revealed).toBe(true);
    expect(hiddenItemBlock.kind).toBe('hard');
    expect(hiddenItemState.pickups.map(pickup => pickup.kind)).toEqual(['mushroom']);
  });
});


describe('high-speed vertical tile landing', () => {
  it('lands on the first crossed solid tile instead of tunneling through it', () => {
    const state = createTestState('simon');
    const player = state.player;
    player.x = 5 * TILE_SIZE + TILE_SIZE / 2;
    player.y = 5 * TILE_SIZE;
    player.vx = 0;
    player.vy = 2000;
    player.onGround = false;
    player.onPlatform = false;
    player.launchedFromGreenSpring = true;
    state.tiles[6][5] = makeTile('ground');

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);

    expect(player.y).toBe(6 * TILE_SIZE);
    expect(player.vy).toBe(0);
    expect(player.onGround).toBe(true);
  });
});

describe('Sophia damage response', () => {
  it('uses the original 2,500ms death timer for normal and pit deaths', () => {
    const normal = createTestState('sophia');
    normal.player.hp = 1;
    damagePlayer(normal);
    expect(normal.player.dead).toBe(true);
    expect(normal.player.deathTimer).toBe(2.5);

    const pit = createTestState('sophia');
    damagePlayer(pit, undefined, true, true);
    expect(pit.player.dead).toBe(true);
    expect(pit.player.deathTimer).toBe(2.5);
    expect(pit.player.vx).toBe(0);
    expect(pit.player.vy).toBe(0);
    expect(pit.effects).toHaveLength(0);
  });

  it('keeps Sophia stationary during death and distinguishes normal forced death from a pit', () => {
    const normal = createTestState('sophia');
    normal.player.x = 120;
    normal.player.y = 220;
    damagePlayer(normal, undefined, true);
    expect(normal.player.vy).toBe(0);
    expect(normal.effects.length).toBeGreaterThan(0);
    updatePlayerPhysics(normal, emptyInput(), emptyInput(), 0.1, NOOP_CALLBACKS);
    expect(normal.player.x).toBe(120);
    expect(normal.player.y).toBe(220);

    const pit = createTestState('sophia');
    pit.player.x = 120;
    pit.player.y = 220;
    damagePlayer(pit, undefined, true, true);
    expect(pit.effects).toHaveLength(0);
    updatePlayerPhysics(pit, emptyInput(), emptyInput(), 0.1, NOOP_CALLBACKS);
    expect(pit.player.x).toBe(120);
    expect(pit.player.y).toBe(220);
  });

  it('applies the stationary damage impulse while airborne on the floor orientation', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.y = 260;
    player.onGround = false;
    player.hp = 2;
    player.vx = 0;

    damagePlayer(state, player.x + 20);

    expect(player.vx).toBe(-1000);
    expect(player.invulnTimer).toBe(1.25);
    expect(player.sophiaLandingBounceTimer).toBe(0.06);
  });
});

describe('Sophia hover flame timer', () => {
  it('alternates big/small flames every 25ms after hoverTrans and pauses during the transition', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.y = 260;
    player.onGround = false;
    setSophiaGeometry(player, 'floor', 'none');
    player.sophiaHovering = true;
    player.sophiaHoverEngaged = true;
    player.sophiaHoverTransitionTimer = 0.06;
    player.sophiaHoverFlameTimer = 0.025;
    player.sophiaHoverFlameFrame = 'big';
    player.sophiaHoverDrainTimer = 0.3;
    player.jumpRise = false;

    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput({ jump: true }), 0.025, NOOP_CALLBACKS);
    expect(player.sophiaHoverTransitionTimer).toBeCloseTo(0.035);
    expect(player.sophiaHoverFlameFrame).toBe('big');

    player.sophiaHoverTransitionTimer = 0;
    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput({ jump: true }), 0.025, NOOP_CALLBACKS);
    expect(player.sophiaHoverFlameFrame).toBe('small');

    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput({ jump: true }), 0.025, NOOP_CALLBACKS);
    expect(player.sophiaHoverFlameFrame).toBe('big');
  });
});

describe('Sophia wheel animation state', () => {
  it('keeps ground wheel animation running while residual surface velocity remains', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.onGround = true;
    setSophiaGeometry(player, 'floor', 'floor');
    player.vx = 100;
    player.walkFrame = 0;
    player.sophiaWheelTimer = 0;

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.1, NOOP_CALLBACKS);

    expect(player.walkFrame).not.toBe(0);
  });

  it('freezes surface wheel frames as soon as residual speed falls below the original threshold', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.onGround = true;
    setSophiaGeometry(player, 'floor', 'floor');
    player.vx = 4.99;
    player.walkFrame = 2;
    player.sophiaWheelTimer = 0.04;

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);

    expect(player.vx).toBe(0);
    expect(player.walkFrame).toBe(2);
    expect(player.sophiaWheelTimer).toBe(0);
  });

  it('stops both surface wheel clips after Sophia friction brings her to rest', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.onGround = true;
    setSophiaGeometry(player, 'floor', 'floor');
    player.vx = 185;

    for (let frame = 0; frame < 60; frame += 1) {
      updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    }
    expect(player.vx).toBe(0);
    const stoppedFrame = player.walkFrame;

    for (let frame = 0; frame < 30; frame += 1) {
      updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    }
    expect(player.walkFrame).toBe(stoppedFrame);
    expect(player.sophiaWheelTimer).toBe(0);
  });

  it('freezes airborne wheel frames after tangential input is released', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.y = 260;
    player.onGround = false;
    player.vx = 180;
    player.vy = 0;
    player.walkFrame = 2;
    player.sophiaWheelTimer = 0;

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);

    expect(player.walkFrame).toBe(2);
  });

  it('animates airborne wheels only while one tangential direction is held', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.y = 260;
    player.onGround = false;
    player.vx = 180;
    player.vy = 0;
    player.walkFrame = 0;
    player.sophiaWheelTimer = 0;

    updatePlayerPhysics(state, emptyInput({ right: true }), emptyInput(), 0.05, NOOP_CALLBACKS);

    expect(player.walkFrame).toBe(1);
  });

  it('keeps airborne wheel animation running when a wall collision zeros tangential speed', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.x = 304;
    player.y = 260;
    player.onGround = false;
    player.vx = 0;
    state.tiles[7][10] = makeTile('ground');

    updatePlayerPhysics(state, emptyInput({ right: true }), emptyInput(), 0.05, NOOP_CALLBACKS);

    expect(player.vx).toBe(0);
    expect(player.walkFrame).toBe(1);
  });

  it('advances the airborne water wheel on the original 60ms slow-speed cadence', () => {
    const state = createTestState('sophia');
    state.areaType = 'water';
    state.player.y = 260;
    state.player.onGround = false;
    setSophiaGeometry(state.player, 'floor', 'none');
    state.player.jumpRise = false;
    state.player.vx = 0;

    updatePlayerPhysics(state, emptyInput({ right: true }), emptyInput(), 0.06, NOOP_CALLBACKS);

    expect(state.player.walkFrame).toBe(1);
  });

  it('keeps the normal speed-based wheel cadence during an underwater jump rise', () => {
    const state = createTestState('sophia');
    state.areaType = 'water';
    state.player.y = 260;
    state.player.onGround = false;
    setSophiaGeometry(state.player, 'floor', 'none');
    state.player.jumpRise = true;
    state.player.vx = 40;

    updatePlayerPhysics(state, emptyInput({ right: true }), emptyInput(), 0.06, NOOP_CALLBACKS);

    expect(state.player.walkFrame).toBe(0);
  });
});

describe('Sophia facing synchronization', () => {
  it('updates the local render scale when movement reverses after surface state initialization', () => {
    const state = createTestState('sophia');
    const player = state.player;
    setSophiaGeometry(player, 'floor', 'floor', -1, false);
    player.facing = -1;

    updatePlayerPhysics(state, emptyInput({ right: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.facing).toBe(1);
    expect(player.sophiaScaleX).toBe(1);
    expect(getSophiaRenderTransform(player).facing).toBe(1);
  });
});

describe('Sophia moving-platform support', () => {
  it('lands a wall-jumping Sophia on a platform top using the rotated HRect width', () => {
    const state = createTestState('sophia', 20, 15);
    const player = state.player;
    player.x = 240;
    player.y = 180;
    player.vy = 100;
    player.onGround = false;
    player.onPlatform = false;
    player.upgrades.push('UPG_wallClimb');
    setSophiaGeometry(player, 'left-wall', 'left-wall');
    state.platforms.push({
      id: 'wall-jump-landing', x: 200, y: 200, width: 80, height: 16,
      vx: 0, vy: 0, baseX: 200, baseY: 200, platformType: 'moving',
      phase: 0, falling: false, triggered: false,
    });

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);

    expect(player.sophiaOrientation).toBe('left-wall');
    expect(player.y).toBe(181);
    expect(player.vy).toBe(0);
    expect(player.onPlatform).toBe(true);
    expect(player.standingPlatformId).toBe('wall-jump-landing');
  });

  it('attaches a wall-jumping Sophia to the crossed side of a StepFall platform and keeps controls active', () => {
    const state = createTestState('sophia', 20, 15);
    const player = state.player;
    const platform = {
      id: 'step-fall-side-contact', x: 200, y: 200, width: 80, height: 16,
      vx: 0, vy: 0, baseX: 200, baseY: 200, platformType: 'StepFall',
      phase: 0, falling: false, triggered: false,
    };
    state.platforms.push(platform);
    player.x = 168;
    player.y = 208;
    player.vx = 400;
    player.vy = 0;
    player.onGround = false;
    player.onPlatform = false;
    player.jumpRise = true;
    player.sophiaJumpTargetX = 300;
    player.upgrades.push('UPG_wallClimb');
    setSophiaGeometry(player, 'left-wall', 'none');

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);

    expect(player.sophiaOrientation).toBe('right-wall');
    expect(player.sophiaSupport).toBe('right-wall');
    expect(player.onPlatform).toBe(true);
    expect(player.standingPlatformId).toBe(platform.id);
    expect(player.sophiaJumpTargetX).toBeUndefined();
    expect(platform.triggered).toBe(true);

    const yAfterAttach = player.y;
    const platformYAfterAttach = platform.y;
    updatePlayerPhysics(state, emptyInput({ down: true }), emptyInput(), 0.05, NOOP_CALLBACKS);

    expect(platform.y).toBeGreaterThan(platformYAfterAttach);
    expect(player.sophiaOrientation).toBe('right-wall');
    expect(player.y).toBeGreaterThan(yAfterAttach + (platform.y - platformYAfterAttach));
  });

  it('attaches a right-wall jump to the right face of a StepFall platform', () => {
    const state = createTestState('sophia', 20, 15);
    const player = state.player;
    const platform = {
      id: 'step-fall-left-side-contact', x: 200, y: 200, width: 80, height: 16,
      vx: 0, vy: 0, baseX: 200, baseY: 200, platformType: 'StepFall',
      phase: 0, falling: false, triggered: false,
    };
    state.platforms.push(platform);
    player.x = 312;
    player.y = 208;
    player.vx = -400;
    player.vy = 0;
    player.onGround = false;
    player.onPlatform = false;
    player.jumpRise = true;
    player.sophiaJumpTargetX = 182;
    player.upgrades.push('UPG_wallClimb');
    setSophiaGeometry(player, 'right-wall', 'none');

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);

    expect(player.sophiaOrientation).toBe('left-wall');
    expect(player.sophiaSupport).toBe('left-wall');
    expect(player.onPlatform).toBe(true);
    expect(player.standingPlatformId).toBe(platform.id);
    expect(player.sophiaJumpTargetX).toBeUndefined();
    expect(platform.triggered).toBe(true);
  });

  it('preserves Sophia tangential position when attaching to a platform side after a wall jump', () => {
    const state = createTestState('sophia', 20, 15);
    const player = state.player;
    player.x = 180;
    player.y = 247;
    player.upgrades.push('UPG_wallClimb');
    setSophiaGeometry(player, 'left-wall', 'left-wall');

    const attached = attachSophiaToSurfaceImmediately(
      player,
      'right-wall',
      { left: 200, top: 200, right: 280, bottom: 216 },
      { id: 'falling-platform-side', x: 200, y: 200 }
    );

    expect(attached).toBe(true);
    expect(player.sophiaOrientation).toBe('right-wall');
    expect(player.x).toBe(200);
    expect(player.y).toBe(247);
    expect(player.vy).toBe(0);
    expect(player.standingPlatformId).toBe('falling-platform-side');
    expect(getSophiaRenderTransform(player)).toMatchObject({ rotationDeg: -90, facing: 1, scaleX: -1 });
  });

  it('mirrors the render scale when attaching from a right wall to a platform left wall', () => {
    const state = createTestState('sophia', 20, 15);
    const player = state.player;
    player.x = 220;
    player.y = 247;
    player.upgrades.push('UPG_wallClimb');
    setSophiaGeometry(player, 'right-wall', 'right-wall');

    expect(attachSophiaToSurfaceImmediately(
      player,
      'left-wall',
      { left: 200, top: 200, right: 280, bottom: 216 },
      { id: 'falling-platform-left-side', x: 200, y: 200 }
    )).toBe(true);

    expect(player.sophiaOrientation).toBe('left-wall');
    expect(getSophiaRenderTransform(player)).toMatchObject({ rotationDeg: 90, facing: -1, scaleX: 1 });
  });

  it('does not re-snap wall-oriented Sophia to the same falling platform every frame', () => {
    const state = createTestState('sophia', 20, 15);
    const player = state.player;
    const platform = {
      id: 'wall-jump-step-fall', x: 200, y: 200, width: 80, height: 16,
      vx: 0, vy: 0, baseX: 200, baseY: 200, platformType: 'StepFall',
      phase: 0, falling: true, triggered: true,
    };
    state.platforms.push(platform);
    player.x = 240;
    player.y = 181;
    player.vy = 0;
    player.onGround = false;
    player.onPlatform = true;
    player.standingPlatformId = platform.id;
    player.standingPlatformX = platform.x;
    player.standingPlatformY = platform.y;
    setSophiaGeometry(player, 'left-wall', 'left-wall');

    updatePlayerPhysics(state, emptyInput({ down: true }), emptyInput(), 0.05, NOOP_CALLBACKS);

    expect(platform.y).toBeGreaterThan(200);
    expect(player.y).toBeGreaterThan(181 + (platform.y - 200));
    expect(player.vy).toBeGreaterThan(0);
    expect(player.sophiaOrientation).toBe('left-wall');
    const firstFrameY = player.y;
    const firstPlatformY = platform.y;

    updatePlayerPhysics(state, emptyInput({ down: true }), emptyInput({ down: true }), 0.05, NOOP_CALLBACKS);

    expect(platform.y).toBeGreaterThan(firstPlatformY);
    expect(player.y).toBeGreaterThan(firstFrameY + (platform.y - firstPlatformY));
    expect(player.vy).toBeGreaterThan(0);
  });

  it('releases Sophia from a falling platform when the vertical chassis contacts solid ground', () => {
    const state = createTestState('sophia', 20, 15);
    const player = state.player;
    const platform = {
      id: 'step-fall-under-wall', x: 160, y: 400, width: 64, height: 16,
      vx: 0, vy: 225, baseX: 160, baseY: 400, platformType: 'StepFall',
      phase: 0, falling: true, triggered: true,
    };
    state.platforms.push(platform);
    player.x = 176;
    player.y = 430;
    player.vy = 0;
    player.onGround = false;
    player.onPlatform = true;
    player.standingPlatformId = platform.id;
    player.standingPlatformX = platform.x;
    player.standingPlatformY = platform.y;
    setSophiaGeometry(player, 'right-wall', 'right-wall', 1, true);

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.y).toBe(429);
    expect(player.onPlatform).toBe(false);
    expect(player.standingPlatformId).toBeUndefined();
    // groundBelow() returns after this vertical snap; checkState reevaluates
    // the now-unattached wall support on the following frame.
    expect(player.sophiaOrientation).toBe('right-wall');

    updatePlayerPhysics(state, emptyInput({ up: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.sophiaOrientation).toBe('floor');
    expect(player.onGround).toBe(true);
    expect(player.onPlatform).toBe(false);

    const groundedX = player.x;
    updatePlayerPhysics(state, emptyInput({ right: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(player.x).toBeGreaterThan(groundedX);
  });

  it('keeps platforms moving and carries the transition target during a wall transfer', () => {
    const state = createTestState('sophia', 20, 15);
    const phase = 1;
    const platform = {
      id: 'sophia_transition_platform',
      x: 100 + Math.sin(phase) * 60,
      y: 300,
      width: 96,
      height: 16,
      vx: 0,
      vy: 0,
      baseX: 100,
      baseY: 300,
      platformType: 'WaveHorizontal',
      phase,
      falling: false,
      triggered: false,
    };
    state.platforms.push(platform);
    const player = state.player;
    player.upgrades.push('UPG_wallClimb');
    player.onGround = true;
    player.onPlatform = true;
    player.standingPlatformId = platform.id;
    player.standingPlatformX = platform.x;
    player.standingPlatformY = platform.y;
    setSophiaGeometry(player, 'floor', 'floor');
    expect(startSophiaWallTransition(
      player,
      'left-wall',
      { left: platform.x, top: platform.y, right: platform.x + platform.width, bottom: platform.y + platform.height },
      false,
      1,
      8,
      { id: platform.id, x: platform.x, y: platform.y }
    )).not.toBeNull();
    const startX = player.x;
    const targetX = player.sophiaWallTransition!.x;

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.025, NOOP_CALLBACKS);
    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.025, NOOP_CALLBACKS);

    expect(platform.x).toBeGreaterThan(100 + Math.sin(phase) * 60);
    expect(player.x).toBeGreaterThan(startX);
    expect(player.sophiaWallTransition!.x).toBeGreaterThan(targetX);
    expect(player.onPlatform).toBe(true);
  });

  it('retains and follows a moving platform after attaching to its side', () => {
    const state = createTestState('sophia', 20, 15);
    const phase = 1;
    const platform = {
      id: 'sophia_side_platform',
      x: 100 + Math.sin(phase) * 60,
      y: 200,
      width: 96,
      height: 16,
      vx: 0,
      vy: 0,
      baseX: 100,
      baseY: 200,
      platformType: 'WaveHorizontal',
      phase,
      falling: false,
      triggered: false,
    };
    state.platforms.push(platform);
    const player = state.player;
    player.x = platform.x + platform.width - 8;
    player.y = platform.y + 8;
    player.vx = 0;
    player.vy = 0;
    player.onGround = false;
    player.onPlatform = true;
    player.standingPlatformId = platform.id;
    player.standingPlatformX = platform.x;
    player.standingPlatformY = platform.y;
    setSophiaGeometry(player, 'left-wall', 'left-wall');

    const startX = player.x;
    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.025, NOOP_CALLBACKS);
    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.025, NOOP_CALLBACKS);

    expect(platform.x).toBeGreaterThan(100 + Math.sin(phase) * 60);
    expect(player.x).toBeCloseTo(startX + platform.x - (100 + Math.sin(phase) * 60), 5);
    expect(player.onPlatform).toBe(true);
    expect(player.standingPlatformId).toBe(platform.id);
  });
});

describe('Hero collision bounds', () => {
  it('uses the oriented SWF HRect for Sophia and the standard AABB for other heroes', () => {
    const sophia = createTestState('sophia').player;
    sophia.x = 100;
    sophia.y = 100;
    setSophiaGeometry(sophia, 'ceiling', 'ceiling');
    expect(getHeroCollisionBounds(sophia)).toEqual({
      left: 81, top: 100, right: 119, bottom: 131,
    });

    const mario = createTestState('mario').player;
    mario.x = 100;
    mario.y = 100;
    expect(getHeroCollisionBounds(mario)).toEqual({
      left: 100 - mario.width / 2,
      top: 100 - mario.height,
      right: 100 + mario.width / 2,
      bottom: 100,
    });
  });
});

describe('Sophia exact grid support lookup', () => {
  it('returns only visible solid tiles at exact Ground dictionary coordinates', () => {
    const state = createTestState();
    const tile = makeTile('ground');
    state.tiles[4][3] = tile;

    expect(getSophiaVisibleGridGround(state, { x: 96, y: 128 })).toBe(tile);
    expect(getSophiaVisibleGridGround(state, { x: 97, y: 128 })).toBeNull();
    expect(getSophiaVisibleGridGround(state, { x: 96, y: 129 })).toBeNull();
  });

  it('does not treat hidden, broken, fluid, or out-of-area tiles as visible support', () => {
    const state = createTestState();
    state.tiles[4][3] = makeTile('ground', { hidden: true, revealed: false });
    expect(getSophiaVisibleGridGround(state, { x: 96, y: 128 })).toBeNull();

    state.tiles[4][3].revealed = true;
    expect(getSophiaVisibleGridGround(state, { x: 96, y: 128 })).toBe(state.tiles[4][3]);

    state.tiles[4][3].broken = true;
    expect(getSophiaVisibleGridGround(state, { x: 96, y: 128 })).toBeNull();

    state.tiles[4][3] = makeTile('lava');
    expect(getSophiaVisibleGridGround(state, { x: 96, y: 128 })).toBeNull();
    expect(getSophiaVisibleGridGround(state, { x: -32, y: 128 })).toBeNull();
  });
});


describe('Sophia oriented jump integration', () => {
  it('waits for the original 60ms base-bounce timer before Sophia takes off', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.y = 448;
    player.onGround = true;

    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput(), 0.025, NOOP_CALLBACKS);
    expect(player.sophiaJumpStartTimer).toBeCloseTo(0.035, 6);
    expect(player.vy).toBe(0);

    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput({ jump: true }), 0.025, NOOP_CALLBACKS);
    expect(player.sophiaJumpStartTimer).toBeCloseTo(0.01, 6);
    expect(player.vy).toBe(0);

    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput({ jump: true }), 0.025, NOOP_CALLBACKS);
    expect(player.sophiaJumpStartTimer).toBe(0);
    expect(player.vy).toBe(-400);
    expect(player.jumpRise).toBe(true);
  });

  it('still jumps when the button is released during the 60ms pre-jump bounce', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.onGround = true;

    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput(), 0.025, NOOP_CALLBACKS);
    updatePlayerPhysics(state, emptyInput(), emptyInput({ jump: true }), 0.025, NOOP_CALLBACKS);
    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.025, NOOP_CALLBACKS);

    expect(player.vy).toBe(-400);
    expect(player.sophiaJumpStartTimer).toBe(0);
    expect(player.sophiaJumpReleased).toBe(true);
  });

  it('does not give Sophia a generic airborne double jump or swim-jump', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.onGround = false;
    player.y = 300;
    player.jumpsRemaining = 1;
    player.vy = 75;

    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(player.sophiaJumpStartTimer).toBe(0);
    expect(player.vy).toBeGreaterThan(75);

    state.areaType = 'water';
    player.inWater = true;
    player.vy = 75;
    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(player.vy).not.toBe(-265);
  });


  it('jumps away from a left wall and detaches after the original 130px horizontal segment', () => {
    const state = createTestState('sophia');
    const player = state.player;
    state.tiles[6][4] = makeTile('ground');
    state.tiles[7][4] = makeTile('ground');
    player.x = 160;
    player.y = 240;
    player.vy = 80;
    player.jumpsRemaining = 1;
    setSophiaGeometry(player, 'left-wall', 'left-wall');

    for (let frame = 0; frame < 3; frame++) {
      updatePlayerPhysics(
        state,
        emptyInput({ jump: true }),
        emptyInput({ jump: frame > 0 }),
        0.025,
        NOOP_CALLBACKS
      );
    }
    expect(player.vx).toBe(400);
    expect(player.vy).toBeGreaterThan(0);
    expect(player.jumpRise).toBe(true);
    expect(player.sophiaJumpTargetX).toBe(290);
    expect(player.sophiaOrientation).toBe('left-wall');

    for (let frame = 1; frame < 13; frame++) {
      updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput({ jump: true }), 0.025, NOOP_CALLBACKS);
    }
    expect(player.sophiaOrientation).toBe('floor');
    expect(player.jumpRise).toBe(false);
    expect(player.x).toBeCloseTo(309, 5);
  });

  it('jumps away from a right wall in the opposite horizontal direction', () => {
    const state = createTestState('sophia');
    const player = state.player;
    state.tiles[6][10] = makeTile('ground');
    state.tiles[7][10] = makeTile('ground');
    player.x = 320;
    player.y = 240;
    player.jumpsRemaining = 1;
    setSophiaGeometry(player, 'right-wall', 'right-wall');

    for (let frame = 0; frame < 3; frame++) {
      updatePlayerPhysics(
        state,
        emptyInput({ jump: true }),
        emptyInput({ jump: frame > 0 }),
        0.025,
        NOOP_CALLBACKS
      );
    }
    expect(player.vx).toBe(-400);
    expect(player.sophiaJumpTargetX).toBe(190);
    for (let frame = 1; frame < 13; frame++) {
      updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput({ jump: true }), 0.025, NOOP_CALLBACKS);
    }
    expect(getSophiaGeometry(player).orientation).toBe('floor');
    expect(player.jumpRise).toBe(false);
    expect(player.x).toBeCloseTo(171, 5);
  });

  it('jumps downward from the ceiling and detaches after the original 82px segment', () => {
    const state = createTestState('sophia');
    const player = state.player;
    for (const col of [6, 7, 8]) state.tiles[5][col] = makeTile('ground');
    player.x = 240;
    player.y = 200;
    player.jumpsRemaining = 1;
    setSophiaGeometry(player, 'ceiling', 'ceiling');

    for (let frame = 0; frame < 3; frame++) {
      updatePlayerPhysics(
        state,
        emptyInput({ jump: true }),
        emptyInput({ jump: frame > 0 }),
        0.025,
        NOOP_CALLBACKS
      );
    }
    expect(player.vy).toBe(400);
    expect(player.jumpRise).toBe(true);
    expect(player.jumpTargetY).toBe(282);

    for (let frame = 1; frame < 9; frame++) {
      updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput({ jump: true }), 0.025, NOOP_CALLBACKS);
    }
    expect(player.sophiaOrientation).toBe('floor');
    expect(player.jumpRise).toBe(false);
    expect(player.y).toBeCloseTo(313, 5);
    expect(player.vy).toBe(400);
  });

  it('jumps from a moving-platform support using the floor jump and releases the platform', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.x = 240;
    player.y = 240;
    player.onPlatform = true;
    player.standingPlatformId = 'sophia-jump-platform';
    player.standingPlatformX = 208;
    player.standingPlatformY = 240;

    for (let frame = 0; frame < 2; frame++) {
      updatePlayerPhysics(
        state,
        emptyInput({ jump: true }),
        emptyInput({ jump: frame > 0 }),
        0.025,
        NOOP_CALLBACKS
      );
    }
    updatePlayerPhysics(
      state,
      emptyInput({ jump: true }),
      emptyInput({ jump: true }),
      0.025,
      NOOP_CALLBACKS
    );

    expect(player.vy).toBe(-400);
    // The platform advances once more during the final 25ms startup frame;
    // the player then rises 10px in that same frame before this assertion.
    expect(player.jumpTargetY).toBeCloseTo(player.y - 72, 5);
    expect(player.onPlatform).toBe(false);
    expect(player.standingPlatformId).toBeUndefined();
    expect(player.standingPlatformX).toBeUndefined();
    expect(player.standingPlatformY).toBeUndefined();
  });

  it('lets a neutral base-bounce timer finish one final tick after movement stops', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.onGround = true;
    player.vx = 0;
    player.sophiaBaseBounceActive = true;
    player.sophiaBaseBounceTimer = 0.14;
    player.sophiaBaseBounceOffsetY = 0;

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.02, NOOP_CALLBACKS);
    expect(player.sophiaBaseBounceActive).toBe(true);
    expect(player.sophiaBaseBounceOffsetY).toBe(2);

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.016, NOOP_CALLBACKS);
    expect(player.sophiaBaseBounceActive).toBe(false);
    expect(player.sophiaBaseBounceOffsetY).toBe(0);
  });

  it('stops a base-bounce timer immediately when the stationary chassis is already bounced', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.onGround = true;
    player.vx = 0;
    player.sophiaBaseBounceActive = true;
    player.sophiaBaseBounceTimer = 0.05;
    player.sophiaBaseBounceOffsetY = 2;

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.016, NOOP_CALLBACKS);
    expect(player.sophiaBaseBounceActive).toBe(false);
    expect(player.sophiaBaseBounceOffsetY).toBe(0);
  });

  it('stops the periodic base-bounce timer when Sophia becomes airborne', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.onGround = false;
    player.sophiaSupport = 'none';
    player.vy = 100;
    player.sophiaBaseBounceActive = true;
    player.sophiaBaseBounceTimer = 0.05;
    player.sophiaBaseBounceOffsetY = 0;

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.016, NOOP_CALLBACKS);
    expect(player.sophiaBaseBounceActive).toBe(false);
    expect(player.sophiaBaseBounceOffsetY).toBe(0);
  });

  it('starts the original 60ms +4px chassis bounce when Sophia lands', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.onGround = false;
    player.onPlatform = false;
    player.sophiaSupport = 'none';
    player.sophiaOrientation = 'floor';
    player.y = 435;
    player.vy = 500;
    player.upgrades.push('UPG_hover');
    player.sophiaHovering = true;
    player.sophiaHoverEngaged = true;
    player.sophiaJumpReleased = false;
    player.jumpRise = true;

    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput(), 0.05, NOOP_CALLBACKS);

    expect(player.onGround).toBe(true);
    expect(player.sophiaHovering).toBe(false);
    expect(player.sophiaHoverEngaged).toBe(false);
    expect(player.sophiaJumpReleased).toBe(true);
    expect(player.jumpRise).toBe(false);
    expect(player.jumpTargetY).toBeUndefined();
    expect(player.sophiaLandingBounceTimer).toBeCloseTo(0.06, 6);
  });

  it('uses Sophia’s 130px jump segment when jumping upward underwater', () => {
    const state = createTestState('sophia');
    const player = state.player;
    state.areaType = 'water';
    player.x = 240;
    player.y = 240;
    player.onGround = true;

    for (let frame = 0; frame < 3; frame++) {
      updatePlayerPhysics(
        state,
        emptyInput({ jump: true }),
        emptyInput({ jump: frame > 0 }),
        0.025,
        NOOP_CALLBACKS
      );
    }

    expect(player.vy).toBe(-400);
    expect(player.jumpTargetY).toBe(111);
  });

  it('keeps Sophia’s 82px underwater jump segment when Down is held', () => {
    const state = createTestState('sophia');
    const player = state.player;
    state.areaType = 'water';
    player.x = 240;
    player.y = 240;
    player.onGround = true;

    for (let frame = 0; frame < 3; frame++) {
      updatePlayerPhysics(
        state,
        emptyInput({ down: true, jump: true }),
        emptyInput({ down: true, jump: frame > 0 }),
        0.025,
        NOOP_CALLBACKS
      );
    }

    expect(player.vy).toBe(-400);
    expect(player.jumpTargetY).toBeCloseTo(158.5625);
  });

  it('uses the original Sophia gravity and passive fall-speed limits', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.onGround = false;
    player.y = 300;
    player.vy = 0;

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(CHAR_META.sophia.gravity).toBe(1050);
    expect(CHAR_META.sophia.maxFallSpeed).toBe(500);
    expect(player.vy).toBeCloseTo(1050 / 60, 5);
  });

  it('keeps Sophia buoyant underwater and applies the original swim input and speed cap', () => {
    const upState = createTestState('sophia');
    upState.areaType = 'water';
    upState.player.y = 240;
    upState.player.onGround = false;
    updatePlayerPhysics(upState, emptyInput({ up: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(upState.player.vy).toBeCloseTo(-900 / 60, 5);

    const downState = createTestState('sophia');
    downState.areaType = 'water';
    downState.player.y = 240;
    downState.player.onGround = false;
    updatePlayerPhysics(downState, emptyInput({ down: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(downState.player.vy).toBeCloseTo(900 / 60, 5);

    const neutralState = createTestState('sophia');
    neutralState.areaType = 'water';
    neutralState.player.y = 240;
    neutralState.player.onGround = false;
    updatePlayerPhysics(neutralState, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(neutralState.player.vy).toBe(0);
    expect(neutralState.player.y).toBe(241);

    const capState = createTestState('sophia');
    capState.areaType = 'water';
    capState.player.y = 240;
    capState.player.onGround = false;
    capState.player.vy = 300;
    updatePlayerPhysics(capState, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(capState.player.vy).toBe(190);
  });

  it('applies Sophia’s strong post-jump friction after release, but gentle friction while held', () => {
    const heldState = createTestState('sophia');
    const releasedState = createTestState('sophia');
    for (const state of [heldState, releasedState]) {
      state.player.y = 448;
      state.player.onGround = true;
    }

    updatePlayerPhysics(heldState, emptyInput({ jump: true }), emptyInput(), 0.025, NOOP_CALLBACKS);
    updatePlayerPhysics(releasedState, emptyInput({ jump: true }), emptyInput(), 0.025, NOOP_CALLBACKS);
    for (let frame = 0; frame < 11; frame++) {
      updatePlayerPhysics(
        heldState,
        emptyInput({ jump: true }),
        emptyInput({ jump: true }),
        0.025,
        NOOP_CALLBACKS
      );
      updatePlayerPhysics(
        releasedState,
        emptyInput({ jump: false }),
        emptyInput({ jump: frame === 0 }),
        0.025,
        NOOP_CALLBACKS
      );
    }

    expect(heldState.player.jumpRise).toBe(false);
    expect(releasedState.player.jumpRise).toBe(false);
    expect(Math.abs(releasedState.player.vy)).toBeLessThan(Math.abs(heldState.player.vy));
  });

  it('uses Sophia’s 82px floor jump target instead of the generic free-flight jump', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.x = 240;
    player.y = 448;
    player.onGround = true;

    for (let frame = 0; frame < 3; frame++) {
      updatePlayerPhysics(
        state,
        emptyInput({ jump: true }),
        emptyInput({ jump: frame > 0 }),
        0.025,
        NOOP_CALLBACKS
      );
    }
    expect(player.vy).toBe(-400);
    expect(player.jumpRise).toBe(true);
    expect(player.jumpTargetY).toBe(366);

    for (let frame = 1; frame < 9; frame++) {
      updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput({ jump: true }), 0.025, NOOP_CALLBACKS);
    }
    expect(player.y).toBe(366);
    expect(player.jumpRise).toBe(false);
    expect(getSophiaGeometry(player).orientation).toBe('floor');
  });
});


describe('Sophia upgrade pickup mapping', () => {
  it('activates Crusher from the original UPG_crusher pickup key', () => {
    const state = createTestState('sophia');
    applyPickupToHero(state, 'UPG_crusher');
    expect(state.player.upgrades).toContain('crusher');

    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0].kind).toBe('sophia_crusher');
    expect(state.projectiles[0].damage).toBe(3);
  });

  it('maps the original Sophia missile and homing-missile upgrades to selectable weapons', () => {
    const state = createTestState('sophia');
    applyPickupToHero(state, 'UPG_missile');
    expect(state.player.subWeapon).toBe('sophia_missile');
    expect(state.player.unlockedWeapons).toContain('sophia_missile');
    applyPickupToHero(state, 'UPG_homingMissile');
    expect(state.player.subWeapon).toBe('sophia_missile');
    expect(state.player.unlockedWeapons).toContain('homing_missile');
  });
});


describe('Sophia secondary missile behavior', () => {
  it('launches the original three-projectile spread and spends one missile unit', () => {
    const state = createTestState('sophia');
    state.player.subWeapon = 'sophia_missile';

    handlePlayerCombat(state, emptyInput({ run: true }), emptyInput(), 1 / 60);

    expect(state.projectiles).toHaveLength(3);
    expect(state.projectiles.map(projectile => projectile.kind)).toEqual(['sophia_missile', 'sophia_missile', 'sophia_missile']);
    expect(state.projectiles.map(projectile => projectile.vy)).toEqual([-120, 0, 120]);
    expect(state.projectiles.every(projectile => projectile.vx === 0)).toBe(true);
    expect(state.player.sophiaMissileAmmo).toBe(6);
    expect(state.player.ammo).toBe(0);
  });

  it('selects the nearest visible eligible enemy for a homing missile', () => {
    const state = createTestState('sophia');
    state.player.subWeapon = 'homing_missile';
    const far = makeEnemy('goomba', 400, 420);
    const near = makeEnemy('goomba', 250, 420);
    state.enemies.push(far, near);

    handlePlayerCombat(state, emptyInput({ run: true }), emptyInput(), 1 / 60);

    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0].targetEnemyId).toBe(near.id);
    expect(state.player.sophiaHomingMissileAmmo).toBe(2);
    expect(state.player.ammo).toBe(0);
    updateProjectiles(state, 1 / 60);
    expect(state.projectiles[0].missileSpeed).toBeGreaterThan(0);
    expect(state.projectiles[0].vx).toBeGreaterThan(0);
  });

  it('preserves the original homing-target iteration-order quirk', () => {
    const state = createTestState('sophia');
    state.player.subWeapon = 'homing_missile';
    const far = makeEnemy('goomba', 500, 420);
    const nearest = makeEnemy('goomba', 220, 420);
    const laterWithinInitialDistance = makeEnemy('goomba', 320, 420);
    state.enemies.push(far, nearest, laterWithinInitialDistance);

    handlePlayerCombat(state, emptyInput({ run: true }), emptyInput(), 1 / 60);

    expect(state.projectiles[0].targetEnemyId).toBe(laterWithinInitialDistance.id);
  });

  it('targets frozen enemies and retargets shells like the original Enemy stopHit rule', () => {
    const state = createTestState('sophia');
    state.player.subWeapon = 'homing_missile';
    const frozen = makeEnemy('goomba', 220, 420);
    frozen.state = 'frozen';
    frozen.frozenTimer = 3;
    const shell = makeEnemy('goomba', 320, 420);
    shell.state = 'shell';
    state.enemies.push(frozen, shell);

    handlePlayerCombat(state, emptyInput({ run: true }), emptyInput(), 1 / 60);

    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0].targetEnemyId).toBe(frozen.id);

    frozen.state = 'dead';
    updateProjectiles(state, 1 / 60);

    expect(state.projectiles[0].targetEnemyId).toBe(shell.id);
  });

  it('rotates a homing missile toward its target rather than along its momentum', () => {
    const state = createTestState('sophia');
    const target = makeEnemy('goomba', 300, 320);
    state.enemies.push(target);
    state.projectiles.push({
      id: 'homing-bearing', owner: 'player', kind: 'homing_missile',
      x: 250, y: 400, vx: -200, vy: 0, width: 24, height: 14,
      damage: 3, facing: -1, age: 0, maxAge: 12, bounces: 0,
      gravityScale: 0, properties: [], targetEnemyId: target.id,
      missileSpeed: 120, inactiveTimer: 0,
    });

    updateProjectiles(state, 1 / 60);

    const expectedBearing = Math.atan2(target.y - target.height / 2 - 400, target.x - 250) * 180 / Math.PI;
    expect(state.projectiles[0].rotationDeg).toBeCloseTo(expectedBearing);
  });

  it('continues coasting on-screen after a homing missile loses its target', () => {
    const state = createTestState('sophia');
    state.projectiles.push({
      id: 'homing-inactive-coast', owner: 'player', kind: 'homing_missile',
      x: 250, y: 400, vx: 100, vy: -20, width: 24, height: 14,
      damage: 3, facing: 1, age: 0, maxAge: 12, bounces: 0,
      gravityScale: 0, properties: [], targetEnemyId: 'missing-target',
      missileSpeed: 120, inactiveTimer: 0,
    });

    updateProjectiles(state, 0.1);

    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0].targetEnemyId).toBeUndefined();
    expect(state.projectiles[0].vx).toBe(100);
    expect(state.projectiles[0].vy).toBe(-20);
    expect(state.projectiles[0].x).toBeCloseTo(260);
    expect(state.projectiles[0].y).toBeCloseTo(398);
    expect(state.projectiles[0].inactiveTimer).toBeCloseTo(0.1);
  });

  it('keeps a homing missile active beyond the generic projectile lifetime while its target remains valid', () => {
    const state = createTestState('sophia');
    const target = makeEnemy('goomba', 500, 420);
    state.enemies.push(target);
    state.projectiles.push({
      id: 'homing-lifetime', owner: 'player', kind: 'homing_missile',
      x: 100, y: 420, vx: 0, vy: 0, width: 24, height: 14,
      damage: 3, facing: 1, age: 12.1, maxAge: 12, bounces: 0,
      gravityScale: 0, properties: ['explosive', 'pierce_armor'],
      targetEnemyId: target.id, missileSpeed: 0, inactiveTimer: 0,
    });

    updateProjectiles(state, 1 / 60);

    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0].age).toBeGreaterThan(12);
    expect(state.projectiles[0].targetEnemyId).toBe(target.id);
  });

  it('keeps a homing missile alive outside the viewport while its target remains valid', () => {
    const state = createTestState('sophia');
    const target = makeEnemy('goomba', 500, 420);
    state.enemies.push(target);
    state.projectiles.push({
      id: 'homing-offscreen', owner: 'player', kind: 'homing_missile',
      x: 625, y: 420, vx: 0, vy: 0, width: 24, height: 14,
      damage: 3, facing: 1, age: 0, maxAge: 12, bounces: 0,
      gravityScale: 0, properties: ['explosive', 'pierce_armor'],
      targetEnemyId: target.id, missileSpeed: 0, inactiveTimer: 0,
    });

    updateProjectiles(state, 1 / 60);

    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0].targetEnemyId).toBe(target.id);
  });

  it('does not create a bomb-radius attack when a Sophia missile hits a normal enemy', () => {
    const state = createTestState('sophia');
    const target = makeEnemy('goomba', 250, 420);
    const nearby = makeEnemy('goomba', 290, 420);
    state.enemies.push(target, nearby);
    state.projectiles.push({
      id: 'sophia-hit', owner: 'player', kind: 'homing_missile',
      x: 250, y: 405, vx: 0, vy: 0, width: 24, height: 14,
      damage: 3, facing: 1, age: 0, maxAge: 12, bounces: 0,
      gravityScale: 0, properties: ['explosive', 'pierce_armor'],
      targetEnemyId: target.id, missileSpeed: 0, inactiveTimer: 0,
    });

    updateProjectiles(state, 1 / 60);

    expect(target.state).toBe('dead');
    expect(nearby.state).toBe('active');
    expect(nearby.hp).toBe(nearby.maxHp);
    expect(state.projectiles).toHaveLength(0);
  });

  it('lets the standard Sophia missile strength 10 penetrate resistance-5 armor', () => {
    const state = createTestState('sophia');
    const armored = makeEnemy('goomba', 250, 420);
    armored.armored = true;
    armored.hp = 10;
    armored.maxHp = 10;
    state.enemies.push(armored);
    state.projectiles.push({
      id: 'sophia-armored-hit', owner: 'player', kind: 'sophia_missile',
      x: 250, y: 405, vx: 0, vy: 0, width: 24, height: 14,
      damage: 3, facing: 1, age: 0, maxAge: 2.8, bounces: 0,
      gravityScale: 0, properties: ['explosive'], pierceStrength: 10,
      missileAxis: 'x', missileDirection: 1,
    });

    updateProjectiles(state, 1 / 60);

    expect(armored.hp).toBe(7);
    expect(state.projectiles).toHaveLength(0);
    expect(state.effects.some(effect => effect.kind === 'explosion')).toBe(false);
  });

  it('lets homing missiles ignore active Brick blocks', () => {
    const state = createTestState('sophia');
    const target = makeEnemy('goomba', 400, 420);
    state.enemies.push(target);
    state.tiles[12][6] = makeTile('brick');
    state.projectiles.push({
      id: 'homing-brick', owner: 'player', kind: 'homing_missile',
      x: 208, y: 400, vx: 0, vy: 0, width: 24, height: 14,
      damage: 3, facing: 1, age: 0, maxAge: 12, bounces: 0,
      gravityScale: 0, properties: ['explosive', 'pierce_armor'],
      targetEnemyId: target.id, missileSpeed: 0, inactiveTimer: 0,
    });

    updateProjectiles(state, 1 / 60);

    expect(state.projectiles).toHaveLength(1);
    expect(state.tiles[12][6].broken).toBeUndefined();
  });

  it('lets homing missiles pass through ordinary non-Brick ground', () => {
    const state = createTestState('sophia');
    const target = makeEnemy('goomba', 400, 420);
    state.enemies.push(target);
    state.tiles[12][5] = makeTile('ground');
    state.projectiles.push({
      id: 'homing-ground', owner: 'player', kind: 'homing_missile',
      x: 176, y: 400, vx: 0, vy: 0, width: 24, height: 14,
      damage: 3, facing: 1, age: 0, maxAge: 12, bounces: 0,
      gravityScale: 0, properties: ['explosive', 'pierce_armor'],
      targetEnemyId: target.id, missileSpeed: 0, inactiveTimer: 0,
    });

    updateProjectiles(state, 1 / 60);

    expect(state.projectiles).toHaveLength(1);
    expect(state.effects.some(effect => effect.kind === 'explosion')).toBe(false);
  });

  it('lets Triple Missiles pass through ordinary non-Brick ground', () => {
    const state = createTestState('sophia');
    state.tiles[12][5] = makeTile('ground');
    state.projectiles.push({
      id: 'triple-terrain', owner: 'player', kind: 'sophia_missile',
      x: 176, y: 400, vx: 0, vy: 0, width: 24, height: 14,
      damage: 3, facing: 1, age: 0, maxAge: 2.8, bounces: 0,
      gravityScale: 0, properties: ['explosive', 'pierce_armor'],
      missileAxis: 'x', missileDirection: 1,
    });

    updateProjectiles(state, 1 / 60);

    expect(state.projectiles).toHaveLength(1);
    expect(state.tiles[12][5].broken).toBeUndefined();
    expect(state.effects.some(effect => effect.kind === 'explosion')).toBe(false);
  });

  it('does not spend homing missile ammo when no eligible enemy is visible', () => {
    const state = createTestState('sophia');
    state.player.subWeapon = 'homing_missile';
    state.enemies.push(makeEnemy('goomba', 900, 420));

    handlePlayerCombat(state, emptyInput({ run: true }), emptyInput(), 1 / 60);

    expect(state.projectiles).toHaveLength(0);
    expect(state.player.sophiaHomingMissileAmmo).toBe(3);
    expect(state.player.ammo).toBe(0);
  });
});


describe('Sophia primary shot upgrades', () => {
  it('prioritizes Crusher over Hyper and uses the dedicated Crusher projectile', () => {
    const state = createTestState('sophia');
    state.player.upgrades.push('hyper', 'crusher');

    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);

    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0].kind).toBe('sophia_crusher');
    expect(state.projectiles[0].damage).toBe(3);
    expect(state.projectiles[0].properties).toEqual([]);
  });
});


describe('Sophia special weapon state restrictions', () => {
  it('does not launch secondary missiles during wall transitions or vine climbing', () => {
    const state = createTestState('sophia');
    state.player.subWeapon = 'sophia_missile';
    state.player.sophiaWallTransitionActive = true;
    handlePlayerCombat(state, emptyInput({ run: true }), emptyInput(), 1 / 60);
    expect(state.projectiles).toHaveLength(0);
    expect(state.player.ammo).toBe(0);

    state.player.sophiaWallTransitionActive = false;
    state.player.climbingVine = true;
    state.player.attackCooldown = 0;
    handlePlayerCombat(state, emptyInput({ run: true }), emptyInput(), 1 / 60);
    expect(state.projectiles).toHaveLength(0);
    expect(state.player.ammo).toBe(0);
  });
});


describe('Sophia dedicated missile ammunition', () => {
  it('tracks missile and homing ammunition independently and respects their caps', () => {
    const state = createTestState('sophia');
    expect(state.player.sophiaMissileAmmo).toBe(9);
    expect(state.player.sophiaHomingMissileAmmo).toBe(3);

    applyPickupToHero(state, 'REG_missileAmmo');
    applyPickupToHero(state, 'REG_homingMissileAmmo');
    expect(state.player.sophiaMissileAmmo).toBe(15);
    expect(state.player.sophiaHomingMissileAmmo).toBe(5);
    expect(state.player.ammo).toBe(0);

    state.player.sophiaMissileAmmo = 59;
    state.player.sophiaHomingMissileAmmo = 19;
    applyPickupToHero(state, 'REG_missileAmmo');
    applyPickupToHero(state, 'REG_homingMissileAmmo');
    expect(state.player.sophiaMissileAmmo).toBe(60);
    expect(state.player.sophiaHomingMissileAmmo).toBe(20);
  });
});


describe('Sophia missile pickup weapon selection parity', () => {
  it('adds ammo to the picked missile family without switching the selected weapon', () => {
    const state = createTestState('sophia');
    applyPickupToHero(state, 'REG_missileAmmo');
    expect(state.player.subWeapon).toBe('sophia_missile');

    applyPickupToHero(state, 'REG_homingMissileAmmo');
    expect(state.player.sophiaMissileAmmo).toBe(15);
    expect(state.player.sophiaHomingMissileAmmo).toBe(5);
    expect(state.player.subWeapon).toBe('sophia_missile');

    state.player.subWeapon = 'homing_missile';
    applyPickupToHero(state, 'REG_missileAmmo');
    expect(state.player.sophiaMissileAmmo).toBe(21);
    expect(state.player.sophiaHomingMissileAmmo).toBe(5);
    expect(state.player.subWeapon).toBe('homing_missile');
  });

  it('keeps the selected missile when the other permanent missile upgrade is acquired', () => {
    const state = createTestState('sophia');
    applyPickupToHero(state, 'UPG_missile');
    applyPickupToHero(state, 'UPG_homingMissile');

    expect(state.player.unlockedWeapons).toContain('sophia_missile');
    expect(state.player.unlockedWeapons).toContain('homing_missile');
    expect(state.player.subWeapon).toBe('sophia_missile');
  });
});

describe('Sophia classic power-up mapping', () => {
  it('maps Mushroom and Fire Flower to the original classic upgrade sets', () => {
    const state = createTestState('sophia');
    applyPickupToHero(state, 'mushroom');
    expect(state.player.upgrades).toContain('hyper');
    expect(state.player.upgrades).toContain('UPG_hover');

    applyPickupToHero(state, 'fireFlower');
    expect(state.player.upgrades).toContain('crusher');
    expect(state.player.upgrades).toContain('UPG_wallClimb');
    expect(state.player.upgrades).toContain('UPG_ceilingClimb');
    expect(state.player.subWeapon).toBe('sophia_missile');
    expect(state.player.unlockedWeapons).toContain('sophia_missile');
  });

  it('uses the configured classic weapon for Sophia Fire Flower upgrades and duplicate ammo', () => {
    const state = createTestState('sophia');
    state.settingsSnapshot = {
      ...DEFAULT_SETTINGS,
      classicUpgrades: true,
      sophiaWeapon: 'homing_missile',
    };

    applyPickupToHero(state, 'fireFlower');
    expect(state.player.subWeapon).toBe('homing_missile');
    expect(state.player.unlockedWeapons).toContain('homing_missile');
    expect(state.player.unlockedWeapons).not.toContain('sophia_missile');

    applyPickupToHero(state, 'fireFlower');
    expect(state.player.sophiaHomingMissileAmmo).toBe(7);
    expect(state.player.sophiaMissileAmmo).toBe(9);
  });

  it('caps duplicate classic triple-missile Fire Flower ammo at the original maximum', () => {
    const state = createTestState('sophia');
    state.settingsSnapshot = {
      ...DEFAULT_SETTINGS,
      classicUpgrades: true,
      sophiaWeapon: 'triple_missile',
    };
    state.player.sophiaMissileAmmo = 55;

    applyPickupToHero(state, 'fireFlower');
    applyPickupToHero(state, 'fireFlower');

    expect(state.player.subWeapon).toBe('sophia_missile');
    expect(state.player.sophiaMissileAmmo).toBe(60);
    expect(state.player.sophiaHomingMissileAmmo).toBe(3);
  });

  it('removes only Fire Flower upgrades on damage while preserving permanent missile weapons', () => {
    const state = createTestState('sophia');
    applyPickupToHero(state, 'fireFlower');
    applyPickupToHero(state, 'UPG_homingMissile');
    damagePlayer(state);

    expect(state.player.upgrades).not.toContain('crusher');
    expect(state.player.upgrades).not.toContain('UPG_wallClimb');
    expect(state.player.upgrades).not.toContain('UPG_ceilingClimb');
    expect(state.player.unlockedWeapons).toContain('sophia_missile');
    expect(state.player.unlockedWeapons).toContain('homing_missile');
  });
});


describe('Sophia missile infinite-ammo cheat', () => {
  it('launches a triple spread without decrementing its dedicated ammo pool', () => {
    const state = createTestState('sophia');
    state.player.subWeapon = 'sophia_missile';
    state.player.sophiaMissileAmmo = 0;
    state.activeCheats = { ...DEFAULT_SETTINGS.cheats, infiniteAmmo: true };

    handlePlayerCombat(state, emptyInput({ run: true }), emptyInput(), 1 / 60);

    expect(state.projectiles).toHaveLength(3);
    expect(state.player.sophiaMissileAmmo).toBe(0);
  });
});


describe('Sophia wall-transition input lock', () => {
  it('does not move, turn, or change aim while the original wall-transfer clip is playing', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.upgrades.push('UPG_wallClimb');
    setSophiaGeometry(player, 'floor', 'floor', 1, false);
    player.facing = 1;
    player.aimX = 1;
    player.aimY = 0;

    const plan = startSophiaWallTransition(
      player,
      'left-wall',
      { left: 100, top: 100, right: 132, bottom: 132 },
      false,
      1,
      8
    );
    expect(plan).not.toBeNull();
    const before = {
      x: player.x,
      y: player.y,
      facing: player.facing,
      aimX: player.aimX,
      aimY: player.aimY,
    };

    updatePlayerPhysics(state, emptyInput({ left: true }), emptyInput(), 0.01, NOOP_CALLBACKS);

    expect(player.sophiaWallTransitionActive).toBe(true);
    expect(player.x).toBe(before.x);
    expect(player.y).toBe(before.y);
    expect(player.vx).toBe(0);
    expect(player.vy).toBe(0);
    expect(player.facing).toBe(before.facing);
    expect(player.aimX).toBe(before.aimX);
    expect(player.aimY).toBe(before.aimY);
  });

  it('ends a ceiling jump when the rotated vehicle hitbox lands on a block', () => {
    const state = createTestState('sophia');
    const player = state.player;
    setSophiaGeometry(player, 'ceiling', 'none', 1, true);
    player.x = 176;
    player.y = 200;
    player.vx = 0;
    player.vy = 400;
    player.onGround = false;
    player.jumpRise = true;
    player.jumpTargetY = player.y + 82;

    const before = getHeroCollisionBounds(player);
    const contactRow = Math.floor((before.bottom + 20 + 0.01) / TILE_SIZE);
    const firstCol = Math.floor((before.left + 2) / TILE_SIZE);
    const lastCol = Math.floor((before.right - 2) / TILE_SIZE);
    for (let col = firstCol; col <= lastCol; col++) {
      state.tiles[contactRow][col].kind = 'ground';
    }

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);

    expect(player.jumpRise).toBe(false);
    expect(player.jumpTargetY).toBeUndefined();
    expect(player.sophiaOrientation).toBe('floor');
    expect(player.sophiaSupport).toBe('floor');
    expect(player.onGround).toBe(true);
  });
});

describe('Sophia vertical pipe entry', () => {
  it('stops the hover exit wheel transition when entering a vertical pipe', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.x = 160;
    player.y = 448;
    player.onGround = true;
    player.sophiaHoverExitTimer = 0.06;
    player.sophiaLandingBounceTimer = 0.05;
    player.sophiaWheelTimer = 0.03;
    player.walkFrame = 2;
    state.pipeWarps.push({ col: 4, row: 14, dir: 'down', dest: 'b', number: 1 });

    updatePlayerPhysics(state, emptyInput({ down: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.pipeState).toMatchObject({ phase: 'enter', dir: 'down', dest: 'b' });
    expect(player.sophiaHoverExitTimer).toBe(0);
    expect(player.sophiaHoverTransitionTimer).toBe(0);
    expect(player.sophiaWheelTimer).toBe(0);
    expect(player.walkFrame).toBe(0);
    expect(player.sophiaLandingBounceTimer).toBeCloseTo(0.05 - 1 / 60, 8);

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.02, NOOP_CALLBACKS);
    expect(player.sophiaLandingBounceTimer).toBeCloseTo(0.05 - 1 / 60, 8);
  });
});

describe('Sophia pipe-entry eligibility', () => {
  it.each([
    { dir: 'down' as const, orientation: 'left-wall' as const, support: 'left-wall' as const, col: 4, row: 14, x: 160, y: 448, button: 'down' as const },
    { dir: 'right' as const, orientation: 'right-wall' as const, support: 'right-wall' as const, col: 5, row: 13, x: 144, y: 448, button: 'right' as const },
  ])('rejects $dir pipe entry while Sophia is attached to a wall', ({ dir, orientation, support, col, row, x, y, button }) => {
    const state = createTestState('sophia');
    const player = state.player;
    player.x = x;
    player.y = y;
    player.onGround = true;
    setSophiaGeometry(player, orientation, support);
    state.pipeWarps.push({ col, row, dir, dest: 'b', number: 1 });

    updatePlayerPhysics(state, emptyInput({ [button]: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.pipeState).toBeUndefined();
  });

  it.each([
    { dir: 'down' as const, col: 4, row: 14, x: 160, y: 448, button: 'down' as const },
    { dir: 'right' as const, col: 5, row: 13, x: 144, y: 448, button: 'right' as const },
  ])('rejects $dir pipe entry during a wall transition', ({ dir, col, row, x, y, button }) => {
    const state = createTestState('sophia');
    const player = state.player;
    player.x = x;
    player.y = y;
    player.onGround = true;
    player.sophiaWallTransitionActive = true;
    state.pipeWarps.push({ col, row, dir, dest: 'b', number: 1 });

    updatePlayerPhysics(state, emptyInput({ [button]: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.pipeState).toBeUndefined();
  });
});

describe('Sophia wheel animation pause', () => {
  it('freezes the current wheel frame while stationary instead of rewinding', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.onGround = true;
    player.vx = 0;
    player.walkFrame = 2;
    player.sophiaWheelTimer = 0.03;

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.walkFrame).toBe(2);
    expect(player.sophiaWheelTimer).toBe(0);
  });
});

describe('Sophia flagpole pose reset', () => {
  function makeFlagpoleContactState() {
    const state = createTestState('sophia');
    state.flagpole = { x: 160, topY: 100, bottomY: 384, flagY: 100, triggered: false };
    state.player.x = 160;
    state.player.y = 200;
    state.player.onGround = false;
    state.player.upgrades.push('UPG_hover');
    state.player.vx = 0;
    state.player.vy = 0;
    return state;
  }

  it('forces the chassis horizontal and freezes the existing wheel frame when hover was not engaged', () => {
    const state = makeFlagpoleContactState();
    const player = state.player;
    player.sophiaAimUpProgress = 1;
    player.sophiaAimPoseTimer = 0.04;
    player.sophiaTurnTimer = 0.08;
    player.sophiaBaseBounceTimer = 0.03;
    player.sophiaBaseBounceOffsetY = 2;
    player.walkFrame = 2;

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.goalState?.phase).toBe('sliding');
    expect(player.sophiaAimUpProgress).toBe(0);
    expect(player.sophiaAimPoseTimer).toBe(0);
    expect(player.sophiaTurnTimer).toBe(0);
    expect(player.sophiaBaseBounceOffsetY).toBe(0);
    expect(player.walkFrame).toBe(2);
    expect(player.sophiaHoverExitTimer).toBe(0);
    expect(getSophiaRenderPose(player, 0).baseFrame).toBe('horz');
  });

  it('replaces the hover-exit frame immediately when engaged hover is interrupted', () => {
    const state = makeFlagpoleContactState();
    const player = state.player;
    player.sophiaHovering = true;
    player.sophiaHoverEngaged = true;
    player.walkFrame = 3;

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.goalState?.phase).toBe('sliding');
    expect(player.sophiaHovering).toBe(false);
    expect(player.sophiaHoverEngaged).toBe(false);
    expect(player.sophiaHoverExitTimer).toBe(0);
    expect(player.walkFrame).toBe(0);
    expect(getSophiaRenderPose(player, 0).frontWheelFrame).toBe('start');
  });
});

describe('Sophia flagpole sequence', () => {
  it('keeps the inherited left-edge pole anchor and right-facing pose', () => {
    const state = createTestState('sophia');
    const poleBottomY = state.worldHeight - TILE_SIZE * 3;
    const flagStopY = poleBottomY - TILE_SIZE * 1.25;
    const player = state.player;
    state.flagpole = {
      x: 240,
      topY: poleBottomY - 300,
      bottomY: poleBottomY,
      flagY: flagStopY,
      triggered: true,
    };
    setSophiaGeometry(player, 'left-wall', 'left-wall');
    player.sophiaScaleX = -1;
    player.aimY = -1;
    player.goalState = { phase: 'sliding', timer: 0, flagY: flagStopY };
    player.y = state.worldHeight - TILE_SIZE;

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.goalState?.phase).toBe('flag_delay');
    expect(player.sophiaOrientation).toBe('floor');
    expect(player.y).toBe(state.worldHeight - TILE_SIZE);
    expect(player.sophiaScaleX).toBe(1);
    expect(player.aimY).toBe(0);
    expect(player.x).toBe(state.flagpole.x - 6);
    expect(player.facing).toBe(1);

    for (let frame = 0; frame < 7; frame++) {
      updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);
    }
    expect(player.goalState?.phase).toBe('walking');
    expect(player.facing).toBe(1);
  });
});


describe('Sophia full flagpole progression', () => {
  it('descends, resumes its automatic walk, and reaches the castle sequence', () => {
    const state = createTestState('sophia');
    const player = state.player;
    for (const tile of state.tiles[state.rows - 1]) {
      tile.kind = 'ground';
      tile.broken = false;
    }
    const poleBottomY = state.worldHeight - TILE_SIZE * 3;
    const flagStopY = poleBottomY - TILE_SIZE * 1.25;
    const startX = 160;
    player.x = startX;
    player.y = state.worldHeight - TILE_SIZE;
    player.onGround = true;
    state.flagpole = {
      x: startX + 6,
      topY: poleBottomY - 300,
      bottomY: poleBottomY,
      flagY: 100,
      triggered: true,
    };
    state.castleDoor = { x: startX + 180, y: player.y };
    player.goalState = { phase: 'sliding', timer: 0, flagY: 100 };
    state.timeLeft = 1;
    let cleared = 0;
    const callbacks = { ...NOOP_CALLBACKS, onLevelClear: () => { cleared++; } };

    for (let frame = 0; frame < 1800 && cleared === 0; frame++) {
      updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, callbacks);
    }

    expect(state.flagpole.flagY).toBe(flagStopY);
    expect(player.x).toBeGreaterThan(state.flagpole.x);
    expect(player.goalState?.phase).toBe('done');
    expect(cleared).toBe(1);
  });
});

describe('SMB 1-1 flagpole progression', () => {
  it.each(['mario', 'luigi', 'sophia'] as const)(
    'completes the %s flagpole walk and level-clear callback with the original base-block geometry',
    (charId) => {
    // Mirrors the original 1-1 flagpole base: a flagpole block over the
    // two-row ground, followed by the castle and level-exit markers.
    const rows = Array.from({ length: 15 }, () => Array(20).fill('0'));
    rows[2][10] = 'flagPoleTop';
    for (let row = 3; row <= 11; row++) rows[row][10] = 'flagPole';
    rows[12][2] = 'playerStart';
    rows[12][10] = 'groundFlagPoleBlock';
    rows[12][15] = 'castleSmall';
    rows[12][16] = 'levelExit';
    rows[13].fill('groundNormal');
    rows[14].fill('groundNormal');
    const xml = serializeAreaToXml('1-1', 400, [{ id: 'a', type: 'normal', tokens: rows }]);
    const level = parseLevelDataXml(xml).get('1-1');
    expect(level).toBeDefined();
    const state = buildGameStateFromParsedLevel({
      campaignId: 'smb', level: level!, areaId: 'a', charId, settings: DEFAULT_SETTINGS,
    });
    const player = state.player;
    expect(state.flagpole).not.toBeNull();
    player.x = state.flagpole!.x - (charId === 'sophia' ? 6 : 0);
    player.y = state.playerStart.y;
    player.onGround = true;
    player.goalState = { phase: 'sliding', timer: 0, flagY: state.flagpole!.flagY };
    state.timeLeft = 1;
    let cleared = 0;
    const callbacks = { ...NOOP_CALLBACKS, onLevelClear: () => { cleared++; } };

    for (let frame = 0; frame < 1800 && cleared === 0; frame++) {
      updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, callbacks);
    }

    expect(player.x).toBeGreaterThan(state.flagpole!.x + 100);
    expect(player.y).toBeCloseTo(416, 0);
    expect(player.goalState?.phase).toBe('done');
    expect(cleared).toBe(1);
    }
  );
});

describe('Sophia automatic flagpole walk', () => {
  it('moves right after the flagpole delay without physical input', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.goalState = { phase: 'walking', timer: 0, flagY: 0 };
    player.onGround = true;
    player.vx = 0;
    const startX = player.x;

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);

    expect(player.vx).toBeGreaterThan(0);
    expect(player.x).toBeGreaterThan(startX);
    expect(player.facing).toBe(1);
  });
});


describe('Sophia wall transition animation timers', () => {
  it('continues an existing move-parts timer and other independent timers during transition', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.upgrades.push('UPG_wallClimb');
    player.sophiaAimUpProgress = 1 / 3;
    player.sophiaAimPoseTimer = 0.04;
    player.sophiaTurnTimer = 0.1;
    player.invulnTimer = 0.1;
    player.starTimer = 0.1;
    const plan = startSophiaWallTransition(
      player, 'left-wall', { left: 100, top: 100, right: 132, bottom: 132 }, false, 1, 8
    );
    expect(plan).not.toBeNull();

    updatePlayerPhysics(state, emptyInput({ up: true }), emptyInput({ up: true }), 0.016, NOOP_CALLBACKS);

    expect(player.sophiaAimUpProgress).toBeCloseTo(2 / 3);
    expect(player.sophiaAimPoseTimer).toBeCloseTo(0.006);
    expect(getSophiaRenderPose(player, 0).baseFrame).toBe('diag');
    expect(player.sophiaTurnTimer).toBeCloseTo(0.084);
    expect(player.invulnTimer).toBeCloseTo(0.084);
    expect(player.starTimer).toBeCloseTo(0.084);
  });

  it('ignores new directional presses during a wall transition but still processes releases', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.upgrades.push('UPG_wallClimb');
    startSophiaWallTransition(
      player, 'left-wall', { left: 100, top: 100, right: 132, bottom: 132 }, false, 1, 8
    );

    updatePlayerPhysics(state, emptyInput({ right: true }), emptyInput(), 0.016, NOOP_CALLBACKS);
    expect(player.sophiaAimPoseTimer).toBe(0);
    expect(player.sophiaAimUpProgress).toBe(0);

    player.sophiaAimUpProgress = 1;
    updatePlayerPhysics(state, emptyInput(), emptyInput({ right: true }), 0.05, NOOP_CALLBACKS);
    expect(player.sophiaAimUpProgress).toBeCloseTo(2 / 3);
  });

  it('re-presses held directions after the transition remaps Sophia controls', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.upgrades.push('UPG_wallClimb');
    player.sophiaBaseBounceOffsetY = 2;
    expect(startSophiaWallTransition(
      player, 'left-wall', { left: 100, top: 100, right: 132, bottom: 132 }, false, 1, 8
    )).not.toBeNull();

    updatePlayerPhysics(state, emptyInput({ right: true }), emptyInput({ right: true }), 0.2, NOOP_CALLBACKS);
    expect(player.sophiaWallTransitionActive).toBeFalsy();
    expect(player.sophiaDirectionSyncPending).toBe(true);
    expect(player.sophiaBaseBounceOffsetY).toBe(2);

    updatePlayerPhysics(state, emptyInput({ right: true }), emptyInput({ right: true }), 0.016, NOOP_CALLBACKS);
    expect(player.sophiaDirectionSyncPending).toBe(false);
    expect(player.aimY).toBe(-1);
    expect(player.sophiaAimPoseTimer).toBeCloseTo(0.016);
  });
});

describe('Sophia aim pose timer parity', () => {
  it('shows diag immediately when releasing the fully raised pose', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.onGround = true;
    player.sophiaAimUpProgress = 1;
    player.aimY = -1;

    updatePlayerPhysics(state, emptyInput(), emptyInput({ up: true }), 0.016, NOOP_CALLBACKS);

    expect(player.sophiaAimPoseTimer).toBeCloseTo(0.016);
    expect(player.sophiaAimUpProgress).toBe(1);
    expect(getSophiaRenderPose(player, 0).baseFrame).toBe('diag');
    expect(getSophiaRenderPose(player, 0).baseOffsetY).toBe(-12);
  });

  it('starts a direction turn while returning from the raised UP pose', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.onGround = true;
    player.facing = 1;
    player.sophiaScaleX = 1;
    player.sophiaAimUpProgress = 1;
    player.aimY = -1;

    updatePlayerPhysics(state, emptyInput({ left: true }), emptyInput({ up: true }), 0.016, NOOP_CALLBACKS);

    expect(player.sophiaScaleX).toBe(-1);
    expect(player.sophiaTurnTimer).toBeCloseTo(0.104, 6);
    expect(player.sophiaAimPoseTimer).toBeCloseTo(0.016, 6);
    expect(getSophiaRenderPose(player, 0).baseFrame).toBe('diag');
  });

  it('shows diag immediately on up press and completes a short tap on the first 50ms tick', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.onGround = true;
    player.sophiaAimUpProgress = 0;

    updatePlayerPhysics(state, emptyInput({ up: true }), emptyInput(), 0.016, NOOP_CALLBACKS);
    expect(player.sophiaAimPoseTimer).toBeCloseTo(0.016);
    expect(getSophiaRenderPose(player, 0).baseFrame).toBe('diag');

    updatePlayerPhysics(state, emptyInput(), emptyInput({ up: true }), 0.035, NOOP_CALLBACKS);
    expect(player.sophiaAimUpProgress).toBe(0);
    expect(player.sophiaAimPoseTimer).toBe(0);
    expect(getSophiaRenderPose(player, 0).baseFrame).toBe('horz');
  });
});

describe('Sophia hover and projectile parity regressions', () => {
  it('refuses Sophia wall-hover detachment when the floor pose is blocked', () => {
    const state = createTestState('sophia');
    const player = state.player;
    setSophiaGeometry(player, 'left-wall', 'none', 1, false);
    player.x = 100;
    player.y = 100;
    player.onGround = false;
    player.sophiaJumpReleased = true;
    player.upgrades.push('UPG_hover');
    // The original prospective floor HRect's right-top corner is obstructed.
    state.tiles[2][4] = makeTile('ground');

    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.sophiaHovering).toBe(false);
    expect(player.sophiaHoverEngaged).toBe(false);
  });

  it('detaches Sophia from a wall into an airborne floor pose when hover engages', () => {
    const state = createTestState('sophia');
    const player = state.player;
    setSophiaGeometry(player, 'left-wall', 'none', 1, false);
    player.x = 100;
    player.y = 100;
    player.onGround = false;
    player.sophiaJumpReleased = true;
    player.upgrades.push('UPG_hover');

    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.sophiaHovering).toBe(true);
    expect(player.sophiaHoverEngaged).toBe(true);
    expect(getSophiaGeometry(player)).toMatchObject({
      orientation: 'floor',
      support: 'none',
      vertical: false,
    });
    expect(player.onGround).toBe(false);
  });

  it('ends the fixed jump-rise phase when the second jump press engages hover', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.y = 300;
    player.onGround = false;
    player.jumpsRemaining = 0;
    player.sophiaJumpReleased = true;
    player.upgrades.push('UPG_hover');
    player.jumpRise = true;
    player.jumpTargetY = 218;
    player.vy = -200;

    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.sophiaHovering).toBe(true);
    expect(player.jumpRise).toBe(false);
    expect(player.jumpTargetY).toBeUndefined();
    expect(player.vy).toBe(-100);
  });

  it('cancels an in-flight horizontal turn when up-aim starts', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.sophiaTurnTimer = 0.08;
    player.sophiaAimUpProgress = 1 / 3;
    player.sophiaScaleX = 1;
    player.facing = 1;

    updatePlayerPhysics(state, emptyInput({ up: true, left: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.sophiaTurnTimer).toBe(0);
    expect(player.sophiaAimUpProgress).toBe(1 / 3);
  });

  it('keeps the diag pose visible while the stopped base turn timer advances', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.sophiaAimUpProgress = 1 / 3;
    player.sophiaScaleX = 1;
    player.facing = 1;

    updatePlayerPhysics(state, emptyInput({ left: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.sophiaTurnTimer).toBeCloseTo(0.12 - 1 / 60, 5);
    expect(player.facing).toBe(-1);
    expect(player.sophiaScaleX).toBe(-1);
    expect(getSophiaRenderPose(player, 0).baseFrame).toBe('diag');

    player.sophiaAimUpProgress = 0;
    player.sophiaAimPoseTimer = 0;
    expect(getSophiaRenderPose(player, 0).baseFrame).toBe('turnStart');
  });

  it('catches up the original turn frame after the 50ms aim-pose transition', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.sophiaAimUpProgress = 1 / 3;
    player.sophiaAimPoseTimer = 0;
    player.sophiaScaleX = 1;
    player.facing = 1;

    const turning = emptyInput({ left: true });
    updatePlayerPhysics(state, turning, emptyInput(), 0.05, NOOP_CALLBACKS);
    expect(player.sophiaAimUpProgress).toBe(0);
    expect(getSophiaRenderPose(player, 0).baseFrame).toBe('turnStart');

    updatePlayerPhysics(state, turning, turning, 0.05, NOOP_CALLBACKS);
    expect(getSophiaRenderPose(player, 0).baseFrame).toBe('turn-2');

    updatePlayerPhysics(state, turning, turning, 0.05, NOOP_CALLBACKS);
    expect(getSophiaRenderPose(player, 0).baseFrame).toBe('horz');
  });

  it('updates facing from held tangential input even while the base is fully raised', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.sophiaAimUpProgress = 1;
    player.sophiaScaleX = 1;
    player.facing = 1;

    updatePlayerPhysics(state, emptyInput({ left: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(player.facing).toBe(-1);
    expect(player.sophiaScaleX).toBe(-1);
    // A fully raised base suppresses the turn timer even after the direction edge.
    expect(player.sophiaTurnTimer).toBe(0);

    // The held direction remains authoritative as the base returns from "up".
    player.sophiaAimPoseTimer = 0.05;
    updatePlayerPhysics(state, emptyInput({ left: true }), emptyInput({ left: true }), 1 / 60, NOOP_CALLBACKS);
    expect(player.sophiaAimUpProgress).toBeCloseTo(2 / 3, 12);
    expect(player.facing).toBe(-1);
    expect(player.sophiaScaleX).toBe(-1);
  });

  it('updates facing from tangential input while up-aim remains held', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.sophiaAimUpProgress = 1;
    player.sophiaScaleX = 1;
    player.facing = 1;
    player.sophiaTurnTimer = 0.08;

    updatePlayerPhysics(state, emptyInput({ left: true, up: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.facing).toBe(-1);
    expect(player.sophiaScaleX).toBe(-1);
    // SophiaPressUpBtn() stops BASE_TURN_TMR while the base is in the up pose.
    expect(player.sophiaTurnTimer).toBe(0);
  });

  it('turns Sophia in both tangential directions on either side wall while aiming', () => {
    const leftWallUp = createTestState('sophia');
    leftWallUp.player.sophiaOrientation = 'left-wall';
    leftWallUp.player.sophiaVertical = true;
    leftWallUp.player.wallClinging = true;
    leftWallUp.player.sophiaScaleX = 1;
    leftWallUp.player.facing = 1;
    // Physical Up moves upward; Right is remapped to Sophia's up-aim pose.
    updatePlayerPhysics(
      leftWallUp,
      emptyInput({ up: true, right: true }),
      emptyInput({ up: true, right: true }),
      1 / 60,
      NOOP_CALLBACKS
    );
    expect(leftWallUp.player.facing).toBe(-1);
    expect(leftWallUp.player.sophiaScaleX).toBe(-1);

    const rightWallDown = createTestState('sophia');
    rightWallDown.player.sophiaOrientation = 'right-wall';
    rightWallDown.player.sophiaVertical = true;
    rightWallDown.player.wallClinging = true;
    rightWallDown.player.sophiaScaleX = -1;
    rightWallDown.player.facing = -1;
    // Physical Down moves downward; Left is remapped to Sophia's up-aim pose.
    updatePlayerPhysics(
      rightWallDown,
      emptyInput({ down: true, left: true }),
      emptyInput({ down: true, left: true }),
      1 / 60,
      NOOP_CALLBACKS
    );
    expect(rightWallDown.player.facing).toBe(1);
    expect(rightWallDown.player.sophiaScaleX).toBe(1);
  });

  it('stops hover on jump-button release and does not spend fuel immediately on activation', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.onGround = false;
    player.jumpsRemaining = 0;
    player.sophiaJumpReleased = true;
    player.upgrades.push('UPG_hover');
    player.hoverFuel = 8;
    player.sophiaHoverDrainTimer = 0;

    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(player.sophiaHovering).toBe(true);
    expect(player.sophiaHoverEngaged).toBe(true);
    expect(player.hoverFuel).toBe(8);

    updatePlayerPhysics(state, emptyInput(), emptyInput({ jump: true }), 1 / 60, NOOP_CALLBACKS);
    expect(player.sophiaHovering).toBe(false);
    expect(player.sophiaHoverEngaged).toBe(true);
    expect(player.hoverFuel).toBe(8);

    // Floor orientation allows another press during the same airborne phase.
    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(player.sophiaHovering).toBe(true);
    expect(player.sophiaHoverTransitionTimer).toBe(0);
  });

  it('deactivates Sophia hover and releases the jump state when damaged', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.powerTier = 1;
    player.sophiaHovering = true;
    player.sophiaHoverEngaged = true;
    player.sophiaHoverTransitionTimer = 0.04;
    player.sophiaJumpReleased = false;

    damagePlayer(state);

    expect(player.sophiaHovering).toBe(false);
    expect(player.sophiaHoverEngaged).toBe(false);
    expect(player.sophiaHoverTransitionTimer).toBe(0);
    expect(player.sophiaJumpReleased).toBe(true);
  });

  it('releases a stuck Sophia jump after focus loss clears the input edge', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.y = 300;
    player.onGround = false;
    player.sophiaJumpReleased = false;
    player.sophiaHovering = true;
    player.sophiaHoverEngaged = true;
    player.upgrades.push('UPG_hover');

    // Blur clears both current and previous keyboard snapshots.
    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(player.sophiaJumpReleased).toBe(true);
    expect(player.sophiaHovering).toBe(false);

    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(player.sophiaHovering).toBe(true);
  });

  it('auto-climbs the stage-start vine from the original two-tile bottom offset', () => {
    const state = createTestState('sophia');
    const player = state.player;
    const targetTopY = state.worldHeight - TILE_SIZE * 5;
    player.x = 160;
    player.onGround = false;
    player.vineHidden = true;
    state.vines.push({
      id: 'stage-vine',
      x: 160,
      y: state.worldHeight,
      topY: state.worldHeight,
      targetTopY,
      active: true,
      autoClimb: true,
    });

    for (let frame = 0; frame < 200; frame++) {
      updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    }
    expect(player.vineHidden).toBe(false);
    expect(player.climbingVine).toBe(true);
    expect(player.vineId).toBe('stage-vine');
    expect(player.vineAutoClimb).toBe(false);
    expect(player.y).toBe(targetTopY + player.height);
    expect(player.vy).toBe(0);
  });

  it('restarts the stage-start vine handoff when a cached vine is already fully grown', () => {
    const state = createTestState('sophia');
    const player = state.player;
    const targetTopY = state.worldHeight - TILE_SIZE * 5;
    player.vineHidden = true;
    state.vines.push({
      id: 'restored-stage-vine',
      x: 160,
      y: state.worldHeight,
      topY: targetTopY,
      targetTopY,
      active: true,
      autoClimb: true,
      autoClimbStarted: false,
    });

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.vineHidden).toBe(false);
    expect(player.climbingVine).toBe(true);
    expect(player.vineId).toBe('restored-stage-vine');
    expect(state.vines[0].autoClimbStarted).toBe(true);
  });

  it('uses the original 130px/s vine climb speed and stops without directional input', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.x = 160;
    player.y = 160;
    player.onGround = false;
    state.vines.push({ id: 'vine', x: 160, y: 200, topY: 50, targetTopY: 50, yStart: 168, active: true });

    updatePlayerPhysics(state, emptyInput({ up: true }), emptyInput(), 0.1, NOOP_CALLBACKS);
    expect(player.climbingVine).toBe(true);
    expect(player.vineId).toBe('vine');
    expect(player.y).toBe(147);
    expect(player.vy).toBe(-130);

    updatePlayerPhysics(state, emptyInput(), emptyInput({ up: true }), 0.1, NOOP_CALLBACKS);
    expect(player.vy).toBe(0);
  });

  it('detaches Sophia from a wall and resets surface timers when entering a vine', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.x = 160;
    player.y = 240;
    player.sophiaOrientation = 'left-wall';
    player.sophiaVertical = true;
    player.sophiaSupport = 'left-wall';
    player.wallClinging = true;
    player.wallSide = -1;
    player.sophiaBaseBounceTimer = 0.1;
    player.sophiaTurnTimer = 0.12;
    player.sophiaAimPoseTimer = 0.05;
    player.sophiaHovering = true;
    player.sophiaHoverEngaged = true;
    state.vines.push({ id: 'wall-vine', x: 160, y: 300, topY: 100, targetTopY: 100, active: true });

    updatePlayerPhysics(state, emptyInput({ up: true }), emptyInput(), 0.01, NOOP_CALLBACKS);

    expect(player.climbingVine).toBe(true);
    expect(player.sophiaOrientation).toBe('floor');
    expect(player.sophiaSupport).toBe('none');
    expect(player.wallClinging).toBe(false);
    expect(player.wallSide).toBe(0);
    expect(player.sophiaBaseBounceTimer).toBe(0);
    expect(player.sophiaTurnTimer).toBe(0);
    expect(player.sophiaAimPoseTimer).toBe(0);
    expect(player.sophiaHovering).toBe(false);
    expect(player.sophiaHoverEngaged).toBe(false);
  });

  it('exits a vine only after horizontal input is released and pressed again', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.x = 160;
    player.y = 240;
    player.onGround = false;
    state.vines.push({ id: 'exit-vine', x: 160, y: 300, topY: 100, targetTopY: 100, active: true });

    updatePlayerPhysics(state, emptyInput({ up: true }), emptyInput(), 0.01, NOOP_CALLBACKS);
    updatePlayerPhysics(state, emptyInput({ right: true }), emptyInput(), 0.01, NOOP_CALLBACKS);
    expect(player.climbingVine).toBe(true);
    updatePlayerPhysics(state, emptyInput(), emptyInput({ right: true }), 0.01, NOOP_CALLBACKS);
    expect(player.vineExitPending).toBe(true);
    updatePlayerPhysics(state, emptyInput({ right: true }), emptyInput(), 0.01, NOOP_CALLBACKS);

    expect(player.climbingVine).toBe(false);
    expect(player.vineId).toBeUndefined();
    expect(player.x).toBeGreaterThan(160);
  });

  it('transfers through a vine destination when Sophia climbs beyond the world top', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.x = 160;
    player.y = 5;
    player.onGround = false;
    player.climbingVine = true;
    player.vineId = 'destination-vine';
    state.vines.push({
      id: 'destination-vine', x: 160, y: 100, topY: -64, targetTopY: -64,
      active: true, vineDest: '2-1', vineExitNumber: 3,
    });
    let destination = '';
    let exitNumber = 0;
    const callbacks = {
      ...NOOP_CALLBACKS,
      onChangeArea: (areaId: string, pipeNum: number) => {
        destination = areaId;
        exitNumber = pipeNum;
      },
    };

    updatePlayerPhysics(state, emptyInput({ up: true }), emptyInput(), 0.1, callbacks);

    expect(destination).toBe('2-1');
    expect(exitNumber).toBe(3);
    expect(player.climbingVine).toBe(false);
    expect(player.vineId).toBeUndefined();
  });

  it('does not jump or engage hover while Sophia is climbing a vine', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.x = 160;
    player.y = 240;
    player.onGround = false;
    player.climbingVine = true;
    player.vineId = 'sophia-vine';
    player.sophiaJumpReleased = true;
    player.upgrades.push('UPG_hover');
    state.vines.push({
      id: 'sophia-vine',
      x: 160,
      y: 300,
      topY: 200,
      targetTopY: 200,
      active: true,
    });

    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.climbingVine).toBe(true);
    expect(player.sophiaHovering).toBe(false);
    expect(player.sophiaJumpStartTimer).toBe(0);
  });

  it('does not re-engage hover on a wall before landing after the first engagement', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.x = 176;
    player.y = 200;
    player.onGround = false;
    setSophiaGeometry(player, 'left-wall', 'left-wall');
    state.tiles[5][4] = makeTile('ground');
    player.sophiaHoverEngaged = true;
    player.sophiaJumpReleased = true;
    player.upgrades.push('UPG_hover');
    player.hoverFuel = 8;

    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.sophiaHovering).toBe(false);
    expect(player.sophiaHoverEngaged).toBe(true);
  });

  it('pauses and resumes the partially elapsed Sophia hover drain interval', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.onGround = false;
    player.jumpsRemaining = 0;
    player.sophiaJumpReleased = true;
    player.upgrades.push('UPG_hover');
    player.sophiaHoverDrainTimer = 0.1;

    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(player.sophiaHovering).toBe(true);
    expect(player.sophiaHoverDrainTimer).toBeCloseTo(0.1 - 1 / 60, 5);

    updatePlayerPhysics(state, emptyInput(), emptyInput({ jump: true }), 1 / 60, NOOP_CALLBACKS);
    expect(player.sophiaHovering).toBe(false);
    expect(player.sophiaHoverDrainTimer).toBeCloseTo(0.1 - 1 / 60, 5);

    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    expect(player.sophiaHovering).toBe(true);
    expect(player.sophiaHoverDrainTimer).toBeCloseTo(0.1 - 2 / 60, 5);
  });

  it('resets Sophia jump and hover state when damage invokes landOnGround', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.powerTier = 1;
    player.hp = 2;
    player.invulnTimer = 0;
    player.jumpRise = true;
    player.jumpTargetY = player.y - 82;
    player.sophiaJumpTargetX = player.x + 130;
    player.sophiaJumpStartTimer = 0.04;
    player.sophiaJumpReleased = false;
    player.sophiaHovering = true;
    player.sophiaHoverEngaged = true;

    damagePlayer(state, player.x + 20);

    expect(player.sophiaJumpStartTimer).toBe(0);
    expect(player.sophiaHovering).toBe(false);
    expect(player.sophiaHoverEngaged).toBe(false);
    expect(player.jumpRise).toBe(false);
    expect(player.jumpTargetY).toBeUndefined();
    expect(player.sophiaJumpTargetX).toBeUndefined();
    expect(player.sophiaJumpReleased).toBe(true);
    expect(player.sophiaLandingBounceTimer).toBe(0.06);
    expect(player.sophiaHoverExitTimer).toBe(0.06);
  });

  it('uses classic Sophia pickup bundles whenever the global powerup mode is classic', () => {
    const state = createTestState('sophia');
    state.settingsSnapshot = { ...DEFAULT_SETTINGS, classicUpgrades: false, powerupMode: 'classic' };
    state.player.powerTier = 1;
    const block = makeTile('qblock', { item: 'Mushroom', coinsLeft: 1 });
    state.tiles[5][6] = block;

    hitBlockFromBelow(state, 6, 5, false);

    expect(state.pickups[0]?.kind).toBe('fireFlower');
    applyPickupToHero(state, 'fireFlower');
    expect(state.player.upgrades).toEqual(expect.arrayContaining([
      'crusher', 'UPG_wallClimb', 'UPG_ceilingClimb',
    ]));
    expect(state.player.unlockedWeapons).toContain('sophia_missile');
  });

  it('maps every original campaign ItemBlock pickup identifier to its runtime pickup kind', () => {
    const player = createTestState('sophia').player;
    const cases: Array<[string, string]> = [
      ['Mushroom', 'mushroom'],
      ['PoisonMushroom', 'poisonMushroom'],
      ['OneUpMushroom', 'oneUp'],
      ['MultiCoin', 'coin'],
      ['Coin', 'coin'],
      ['Star', 'star'],
      ['Clock', 'clock'],
      ['HudsonBee', 'hudsonBee'],
      ['Vine', 'vine'],
      ['Wing', 'wing'],
      ['Hammer', 'hammer'],
      ['Atom', 'atom'],
      ['ExplodingRabbit', 'explodingRabbit'],
    ];

    for (const [sourceId, runtimeKind] of cases) {
      expect(resolveBlockPickupKind(sourceId, player, true), sourceId).toBe(runtimeKind);
    }
  });

  it('advances Sophia from a duplicate Mushroom to the classic Fire Flower upgrade set', () => {
    const state = createTestState('sophia');
    state.player.powerTier = 1;
    const block = makeTile('qblock', { item: 'Mushroom', coinsLeft: 1 });
    state.tiles[5][6] = block;
    expect(hitBlockFromBelow(state, 6, 5, false)).toBe(true);

    expect(state.pickups[0]?.kind).toBe('fireFlower');
    applyPickupToHero(state, state.pickups[0].kind);
    expect(state.player.upgrades).toEqual(expect.arrayContaining([
      'crusher', 'UPG_wallClimb', 'UPG_ceilingClimb',
    ]));
    expect(state.player.unlockedWeapons).toContain('sophia_missile');
  });

  it('matches FlyingCoin launch, explosion, and delayed 200-point score from coin blocks', () => {
    const state = createTestState('mario');
    const block = makeTile('qblock', { item: 'Coin', coinsLeft: 1 });
    state.tiles[5][6] = block;
    state.player.x = 64;
    hitBlockFromBelow(state, 6, 5, false);

    const coin = state.effects.find(effect => effect.kind === 'coin_pop');
    expect(state.coins).toBe(1);
    expect(coin).toBeDefined();
    expect(coin?.x).toBe(6 * TILE_SIZE + TILE_SIZE / 2);
    expect(coin?.y).toBe(5 * TILE_SIZE + TILE_SIZE / 2);
    expect(coin?.vy).toBe(-620);
    expect(coin?.maxAge).toBeCloseTo(0.63);
    const initialY = coin!.y;
    expect(state.score).toBe(0);

    for (let frame = 0; frame < 6; frame++) updateEffects(state, 0.05);
    updateEffects(state, 0.04);
    expect(coin?.explodedAt).toBeCloseTo(0.34);
    expect(coin?.explosionY).toBeLessThan(initialY - 100);
    expect(state.score).toBe(0);

    for (let frame = 0; frame < 6; frame++) updateEffects(state, 0.05);
    expect(state.score).toBe(200);
    expect(state.effects.some(effect => effect.kind === 'text' && effect.text === '200')).toBe(true);
  });

  it('delays block pickup emergence until the bounce ends, then rises at the original 40px/s', () => {
    const state = createTestState('mario');
    const block = makeTile('qblock', { item: 'Mushroom', coinsLeft: 1 });
    state.tiles[5][6] = block;
    state.player.x = 64;
    hitBlockFromBelow(state, 6, 5, false);

    const pickup = state.pickups[0];
    expect(pickup.emergeTimer).toBeCloseTo(1.1);
    expect(pickup.emergeDelay).toBeCloseTo(0.3);
    expect(pickup.emergeDuration).toBeCloseTo(0.8);
    expect(pickup.emergeStartY - pickup.y).toBe(TILE_SIZE);

    collectPickups(state, 0.3);
    expect(pickup.emergeTimer).toBeCloseTo(0.8);
    collectPickups(state, 0.4);
    expect(pickup.emergeTimer).toBeCloseTo(0.4);
    collectPickups(state, 0.4);
    expect(pickup.emergeTimer).toBe(0);
  });

  it('matches original BrickPiece spawn positions, launch speeds, gravity and off-screen lifetime', () => {
    const state = createTestState('mario');
    spawnBrickDebris(state, 6 * TILE_SIZE + 16, 5 * TILE_SIZE + 16);
    const pieces = state.effects.filter(effect => effect.kind === 'brick');
    expect(pieces).toHaveLength(4);
    expect(pieces.map(({ x, y, vx, vy }) => ({ x, y, vx, vy }))).toEqual([
      { x: 6 * TILE_SIZE + 8, y: 5 * TILE_SIZE + 8, vx: -100, vy: -600 },
      { x: 6 * TILE_SIZE + 24, y: 5 * TILE_SIZE + 8, vx: 100, vy: -600 },
      { x: 6 * TILE_SIZE + 8, y: 5 * TILE_SIZE + 24, vx: -100, vy: -300 },
      { x: 6 * TILE_SIZE + 24, y: 5 * TILE_SIZE + 24, vx: 100, vy: -300 },
    ]);
    expect(pieces.every(piece => piece.destroyOffScreen && piece.maxAge === 6)).toBe(true);

    updateEffects(state, 0.1);
    expect(pieces[0].vy).toBe(-440);
    expect(pieces[0].y).toBe(5 * TILE_SIZE + 8 - 60);
  });

  it('only affects enemies actually standing on the block, not enemies passing above it', () => {
    const state = createTestState('mario');
    const block = makeTile('qblock', { item: 'Coin', coinsLeft: 1 });
    state.tiles[5][6] = block;
    state.player.x = 64;
    const standing = makeEnemy('goomba', 6 * TILE_SIZE + 16, 5 * TILE_SIZE);
    const airborne = makeEnemy('goomba', 6 * TILE_SIZE + 16, 5 * TILE_SIZE - 8);
    airborne.vy = 40;
    state.enemies.push(standing, airborne);

    hitBlockFromBelow(state, 6, 5, false);

    expect(standing.state).toBe('dead');
    expect(standing.vy).toBe(-200);
    expect(standing.vx).toBe(100);
    expect(state.effects.some(effect => effect.kind === 'star_burst')).toBe(true);
    expect(state.effects.some(effect => effect.kind === 'text' && effect.text === '100')).toBe(true);
    expect(airborne.state).toBe('active');
    expect(airborne.hp).toBe(2.5);
  });

  it('uses the original 6.25% Sophia drop chance when an empty Brick breaks', () => {
    const state = createTestState('sophia');
    state.settingsSnapshot = { ...DEFAULT_SETTINGS, powerupMode: 'modern' };
    const brick = makeTile('brick', { coinsLeft: 0 });
    state.tiles[5][6] = brick;
    const random = vi.spyOn(Math, 'random');
    random.mockReturnValueOnce(0.05).mockReturnValueOnce(0.1);

    hitBlockFromBelow(state, 6, 5, true);

    expect(brick.broken).toBe(true);
    expect(state.pickups).toHaveLength(1);
    expect(state.pickups[0].kind).toBe('REG_missileAmmo');
    random.mockRestore();
  });

  it('applies source AttackStrength truncation to projectile brick damage', () => {
    const weak = createTestState('mario');
    const strong = createTestState('mario');
    weak.settingsSnapshot = { ...DEFAULT_SETTINGS, attackStrength: 'veryWeak' };
    strong.settingsSnapshot = { ...DEFAULT_SETTINGS, attackStrength: 'strong' };
    weak.tiles[5][6] = makeTile('brick');
    strong.tiles[5][6] = makeTile('brick');

    hitBlockWithProjectile(weak, 6, 5, 125);
    hitBlockWithProjectile(strong, 6, 5, 125);

    expect(weak.tiles[5][6].hitCount).toBe(82);
    expect(strong.tiles[5][6].hitCount).toBe(218);
    expect(weak.tiles[5][6].broken).toBeUndefined();
    expect(strong.tiles[5][6].broken).toBe(true);
  });

  it('applies the same Sophia brick-drop rule to projectile breaks', () => {
    const state = createTestState('sophia');
    state.settingsSnapshot = { ...DEFAULT_SETTINGS, powerupMode: 'modern' };
    const brick = makeTile('brick', { coinsLeft: 0 });
    state.tiles[5][6] = brick;
    const random = vi.spyOn(Math, 'random');
    random.mockReturnValueOnce(0.05).mockReturnValueOnce(0.1);

    hitBlockWithProjectile(state, 6, 5, 125);

    expect(brick.broken).toBe(true);
    expect(state.pickups).toHaveLength(1);
    expect(state.pickups[0].kind).toBe('REG_missileAmmo');
    random.mockRestore();
  });

  it('applies Sophia enemy ammo drops when a block bounce kills a supported enemy', () => {
    const state = createTestState('sophia');
    state.settingsSnapshot = { ...DEFAULT_SETTINGS, powerupMode: 'modern' };
    const block = makeTile('qblock', { item: 'Coin', coinsLeft: 1 });
    state.tiles[5][6] = block;
    const goomba = makeEnemy('goomba', 6 * TILE_SIZE + 16, 5 * TILE_SIZE);
    state.enemies.push(goomba);
    const random = vi.spyOn(Math, 'random');
    random.mockReturnValueOnce(0.1).mockReturnValueOnce(0.1);

    hitBlockFromBelow(state, 6, 5, false);

    expect(state.pickups).toHaveLength(1);
    expect(state.pickups[0].kind).toBe('REG_missileAmmo');
    random.mockRestore();
  });

  it('uses enemy-specific Brick.gBounceHit reactions for hazards and Koopas', () => {
    const state = createTestState('mario');
    const block = makeTile('qblock', { item: 'Coin', coinsLeft: 1 });
    state.tiles[5][6] = block;
    state.player.x = 64;
    const spiny = makeEnemy('spiny', 6 * TILE_SIZE + 16, 5 * TILE_SIZE);
    const koopa = makeEnemy('koopa_green', 6 * TILE_SIZE + 16, 5 * TILE_SIZE);
    const crab = makeEnemy('crab', 6 * TILE_SIZE + 16, 5 * TILE_SIZE);
    crab.vx = -65;
    state.enemies.push(spiny, koopa, crab);

    hitBlockFromBelow(state, 6, 5, false);

    expect(spiny.state).toBe('active');
    expect(spiny.vy).toBe(-350);
    expect(spiny.gravity).toBe(1500);
    expect(koopa.state).toBe('shell');
    expect(koopa.height).toBe(getEnemyDimensions('koopa_green').shellHeight);
    expect(koopa.stateTimer).toBeCloseTo(4.95);
    expect(koopa.vy).toBe(-350);
    expect(crab.angry).toBe(true);
    expect(Math.abs(crab.vx)).toBeCloseTo(65 * 1.66);
  });

  it('makes a crab angry but keeps it alive on its first Mario fireball hit', () => {
    const state = createTestState('mario');
    state.player.x = 100;
    const crab = makeEnemy('crab', 200, 160);
    crab.vx = 40;

    damageEnemy(state, crab, 1, ['fire'], 180, 'other', 0, 'mario_fireball');

    expect(crab.hp).toBe(4);
    expect(crab.state).toBe('active');
    expect(crab.angry).toBe(true);
    expect(crab.vx).toBeCloseTo(-40 * 1.66);
    expect(crab.facing).toBe(-1);
  });

  it('applies normal damage to a crab for non-Mario attacks and subsequent attacks', () => {
    const state = createTestState('mario');
    const crab = makeEnemy('crab', 200, 160);

    damageEnemy(state, crab, 0.25, [], 180);
    expect(crab.hp).toBeCloseTo(5.75);
    expect(crab.angry).toBeUndefined();

    damageEnemy(state, crab, 0.25, ['fire'], 180, 'other', 0, 'mario_fireball');
    expect(crab.hp).toBe(4);
    expect(crab.angry).toBe(true);

    damageEnemy(state, crab, 0.25, [], 180);
    expect(crab.hp).toBeCloseTo(3.75);
  });

  it('retains the crab fireball health override while frozen without entering angry state', () => {
    const state = createTestState('mario');
    const crab = makeEnemy('crab', 200, 160);
    crab.frozenTimer = 1;
    crab.state = 'frozen';
    crab.vx = 0;

    damageEnemy(state, crab, 1, ['fire'], 180, 'other', 0, 'mario_fireball');

    expect(crab.hp).toBe(4);
    expect(crab.angry).toBeUndefined();
    expect(crab.state).toBe('frozen');
    expect(crab.vx).toBe(0);
  });

  it('uses the original 150px/s impulse and 1000px/s² gravity for block bounce', () => {
    const state = createTestState('mario');
    const block = makeTile('qblock', { item: 'Coin', coinsLeft: 1 });
    state.tiles[5][6] = block;
    state.player.x = 64;
    hitBlockFromBelow(state, 6, 5, false);
    expect(block.bumpOffset).toBe(0);
    expect(block.bumpVel).toBe(-150);

    for (let frame = 0; frame < 9; frame++) {
      updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, {
        onChangeArea: () => {}, onLevelClear: () => {}, onPlayerDeath: () => {},
      });
    }
    expect(block.bumpOffset).toBeLessThan(-9);
    expect(block.bumpOffset).toBeGreaterThan(-12.6);

    for (let frame = 9; frame < 24; frame++) {
      updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, {
        onChangeArea: () => {}, onLevelClear: () => {}, onPlayerDeath: () => {},
      });
    }
    expect(block.bumpOffset).toBe(0);
    expect(block.bumpVel).toBe(0);
  });

  it('activates the same item-block contents and bump motion from below and from projectiles', () => {
    const fromBelow = createTestState('sophia');
    const fromProjectile = createTestState('sophia');
    const belowBlock = makeTile('qblock', { item: 'Mushroom', coinsLeft: 1 });
    const projectileBlock = makeTile('qblock', { item: 'Mushroom', coinsLeft: 1 });
    fromBelow.tiles[5][6] = belowBlock;
    fromProjectile.tiles[5][6] = projectileBlock;

    expect(hitBlockFromBelow(fromBelow, 6, 5, false)).toBe(true);
    expect(hitBlockWithProjectile(fromProjectile, 6, 5, 100)).toBe(true);

    expect(fromBelow.pickups.map(pickup => pickup.kind)).toEqual(['mushroom']);
    expect(fromProjectile.pickups.map(pickup => pickup.kind)).toEqual(['mushroom']);
    for (const block of [belowBlock, projectileBlock]) {
      expect(block.kind).toBe('hard');
      expect(block.used).toBe(true);
      expect(block.item).toBeUndefined();
      expect(block.bumpOffset).toBe(0);
      expect(block.bumpVel).toBe(-150);
    }
  });

  it('preserves the original Brick vs ItemBlock resting art and invisible hit state', () => {
    const itemBlockState = createTestState('mario');
    const invisibleItemBlock = makeTile('qblock', { item: 'Mushroom', coinsLeft: 1, hidden: true, revealed: false });
    itemBlockState.tiles[5][6] = invisibleItemBlock;
    hitBlockFromBelow(itemBlockState, 6, 5, false);
    expect(invisibleItemBlock.usedBlockType).toBe('qblock');
    expect(invisibleItemBlock.usedInvisible).toBe(true);
    expect(invisibleItemBlock.used).toBe(true);
    expect(invisibleItemBlock.bumpVel).toBe(-150);

    const brickState = createTestState('mario');
    const coinBrick = makeTile('brick', { item: 'Coin', coinsLeft: 1 });
    brickState.tiles[5][6] = coinBrick;
    hitBlockFromBelow(brickState, 6, 5, false);
    expect(coinBrick.usedBlockType).toBe('brick');
    expect(coinBrick.used).toBe(true);
  });

  it('matches the original 15-coin limit for MultiCoin blocks', () => {
    const state = createTestState('mario');
    const block = makeTile('qblock', { item: 'MultiCoin', coinsLeft: 15 });
    state.tiles[5][6] = block;

    for (let hit = 0; hit < 15; hit++) {
      expect(hitBlockFromBelow(state, 6, 5, false)).toBe(true);
    }

    expect(state.coins).toBe(15);
    expect(block.coinsLeft).toBe(0);
    expect(block.kind).toBe('hard');
    expect(block.used).toBe(true);
    expect(block.item).toBeUndefined();
  });

  it('finishes a MultiCoin block on the first hit after its six-second window expires', () => {
    const state = createTestState('mario');
    const block = makeTile('brick', { item: 'MultiCoin' });
    state.tiles[5][6] = block;
    state.player.x = 64;
    hitBlockFromBelow(state, 6, 5, false);
    expect(block.multiCoinTimer).toBe(6);

    const callbacks = { onChangeArea: () => {}, onLevelClear: () => {}, onPlayerDeath: () => {} };
    updatePlayerPhysics(state, emptyInput(), emptyInput(), 6, callbacks);
    expect(block.multiCoinLastHit).toBe(true);
    expect(block.coinsLeft).toBe(14);

    hitBlockFromBelow(state, 6, 5, false);
    expect(state.coins).toBe(2);
    expect(block.kind).toBe('hard');
    expect(block.used).toBe(true);
  });

  it('dispenses multi-coin block contents identically for head and projectile hits', () => {
    const fromBelow = createTestState('sophia');
    const fromProjectile = createTestState('sophia');
    const belowBlock = makeTile('brick', { item: 'MultiCoin', coinsLeft: 3 });
    const projectileBlock = makeTile('brick', { item: 'MultiCoin', coinsLeft: 3 });
    fromBelow.tiles[5][6] = belowBlock;
    fromProjectile.tiles[5][6] = projectileBlock;

    hitBlockFromBelow(fromBelow, 6, 5, false);
    hitBlockWithProjectile(fromProjectile, 6, 5, 100);

    expect(fromBelow.coins).toBe(fromProjectile.coins);
    expect(belowBlock.coinsLeft).toBe(2);
    expect(projectileBlock.coinsLeft).toBe(2);
    expect(belowBlock.used).toBeFalsy();
    expect(projectileBlock.used).toBeFalsy();
    expect(belowBlock.bumpOffset).toBe(projectileBlock.bumpOffset);
    expect(belowBlock.bumpVel).toBe(projectileBlock.bumpVel);
  });

  it('applies Sophia normal-shot brick damage using the original 125 health threshold', () => {
    const state = createTestState('sophia');
    const brick = makeTile('brick');
    state.tiles[5][6] = brick;
    const shot = () => ({
      id: `sophia-shot-brick-${state.elapsedTime}`, owner: 'player' as const, kind: 'sophia_bullet' as const,
      x: 200, y: 176, vx: 450, vy: 0, width: 18, height: 14,
      damage: 1, facing: 1 as const, age: 0, maxAge: 1, bounces: 0,
      gravityScale: 0, properties: [],
    });

    state.projectiles.push(shot());
    updateProjectiles(state, 1 / 60);
    expect(brick.kind).toBe('brick');
    expect(brick.hitCount).toBe(100);
    expect(state.projectiles).toHaveLength(0);

    state.projectiles.push(shot());
    updateProjectiles(state, 1 / 60);
    expect(brick.kind).toBe('empty');
    expect(brick.broken).toBe(true);
    expect(state.projectiles).toHaveLength(0);
  });

  it('matches original BRICK_NONE states that disable head-hit block collision', () => {
    const hero = (type: Parameters<typeof createHeroEntity>[0], skinNum = 0) =>
      createHeroEntity(type, skinNum, 0, 0);
    const samusBall = hero('samus');
    samusBall.morphBall = true;
    const ryuClimbing = hero('ryu');
    ryuClimbing.wallClinging = true;
    const sophiaHovering = hero('sophia');
    sophiaHovering.sophiaHoverEngaged = true;
    const sophiaWater = hero('sophia');
    sophiaWater.inWater = true;
    const sophiaWall = hero('sophia');
    sophiaWall.sophiaOrientation = 'left-wall';
    const sophiaTransition = hero('sophia');
    sophiaTransition.sophiaWallTransitionActive = true;

    expect(canInteractWithBlocksOnHeadHit(samusBall)).toBe(false);
    expect(canInteractWithBlocksOnHeadHit(ryuClimbing)).toBe(false);
    expect(canInteractWithBlocksOnHeadHit(sophiaHovering)).toBe(false);
    expect(canInteractWithBlocksOnHeadHit(sophiaWater)).toBe(false);
    expect(canInteractWithBlocksOnHeadHit(sophiaWall)).toBe(false);
    expect(canInteractWithBlocksOnHeadHit(sophiaTransition)).toBe(false);
    expect(canInteractWithBlocksOnHeadHit(hero('mario'))).toBe(true);
    expect(canInteractWithBlocksOnHeadHit(hero('sophia'))).toBe(true);
  });

  it('matches original character-specific brick-breaking states for head impacts', () => {
    const hero = (type: Parameters<typeof createHeroEntity>[0], skinNum = 0, powerTier: 0 | 1 | 2 = 0) => ({
      ...createHeroEntity(type, skinNum, 0, 0), powerTier,
    });

    expect(canBreakBricksOnHeadHit(hero('mario'))).toBe(false);
    expect(canBreakBricksOnHeadHit(hero('mario', 0, 1))).toBe(true);
    expect(canBreakBricksOnHeadHit(hero('luigi', 0, 2))).toBe(true);
    expect(canBreakBricksOnHeadHit(hero('megaman', 13))).toBe(true);
    expect(canBreakBricksOnHeadHit(hero('megaman', 21))).toBe(true);
    expect(canBreakBricksOnHeadHit(hero('megaman', 0, 2))).toBe(false);
    for (const type of ['samus', 'simon', 'ryu', 'sophia', 'link', 'bill', 'bass'] as const) {
      expect(canBreakBricksOnHeadHit(hero(type, 0, 2))).toBe(false);
    }
    expect(canBreakBricksOnHeadHit(hero('samus'), true)).toBe(true);
  });

  it('applies the original 125-point brick threshold to non-Sophia projectiles', () => {
    const state = createTestState('sophia');
    const brick = makeTile('brick');
    state.tiles[5][6] = brick;
    const shot = (id: string) => ({
      id, owner: 'player' as const, kind: 'mega_buster' as const,
      x: 200, y: 176, vx: 450, vy: 0, width: 16, height: 12,
      damage: 1, facing: 1 as const, age: 0, maxAge: 1, bounces: 0,
      gravityScale: 0, properties: [],
    });

    state.projectiles.push(shot('generic-brick-shot-1'));
    updateProjectiles(state, 1 / 60);
    expect(brick.kind).toBe('brick');
    expect(brick.hitCount).toBe(100);

    state.projectiles.push(shot('generic-brick-shot-2'));
    updateProjectiles(state, 1 / 60);
    expect(brick.kind).toBe('empty');
    expect(brick.broken).toBe(true);
    expect(brick.hitCount).toBe(200);
  });

  it('changes Holy Water attack identity from bottle to flame on ground impact', () => {
    const state = createTestState('simon');
    state.tiles[5][6] = makeTile('ground');
    const projectile: ProjectileEntity = {
      id: 'holy-water-phase-transition', owner: 'player', kind: 'holy_water',
      attackId: 'simon_holy_water', x: 208, y: 150, vx: 0, vy: 400,
      width: 16, height: 12, damage: 2, facing: 1, age: 0, maxAge: 2,
      bounces: 0, gravityScale: 0.7, properties: ['fire', 'pierce_armor'],
    };
    state.projectiles.push(projectile);

    updateProjectiles(state, 1 / 60);

    expect(projectile.attackId).toBe('simon_holy_water_flame');
    expect(projectile.vx).toBe(0);
    expect(projectile.vy).toBe(0);
  });

  it.each(['mario_fireball', 'holy_water'] as const)('%s ignores visible and invisible Brick blocks', kind => {
    const state = createTestState('mario');
    const visibleBlock = makeTile('qblock', { item: 'Mushroom', coinsLeft: 1 });
    const hiddenBlock = makeTile('qblock', {
      item: 'Mushroom', coinsLeft: 1, hidden: true, revealed: false,
    });
    state.tiles[5][6] = visibleBlock;
    state.tiles[5][7] = hiddenBlock;
    const projectile = {
      id: `ignore-block-${kind}`, owner: 'player' as const, kind,
      x: 200, y: 176, vx: 0, vy: 100, width: 16, height: 12,
      damage: 1, facing: 1 as const, age: 0, maxAge: 2, bounces: 6,
      gravityScale: 0, properties: kind === 'mario_fireball' ? ['fire' as const] : ['fire' as const, 'pierce_armor' as const],
    };
    state.projectiles.push(projectile);

    updateProjectiles(state, 1 / 60);

    expect(state.projectiles).toContain(projectile);
    expect(visibleBlock.kind).toBe('qblock');
    expect(visibleBlock.used).toBeFalsy();
    expect(hiddenBlock.hidden).toBe(true);
    expect(hiddenBlock.used).toBeFalsy();
    expect(state.pickups).toHaveLength(0);
    if (kind === 'mario_fireball') expect(projectile.bounces).toBe(6);
  });

  it.each(['mega_buster', 'sophia_bullet'] as const)('lets %s projectiles activate invisible item blocks', kind => {
    const state = createTestState('sophia');
    const block = makeTile('qblock', {
      item: 'Mushroom', coinsLeft: 1, hidden: true, revealed: false,
    });
    state.tiles[5][6] = block;
    state.projectiles.push({
      id: `hidden-block-${kind}`, owner: 'player', kind,
      x: 200, y: 176, vx: 450, vy: 0, width: 16, height: 12,
      damage: 1, facing: 1, age: 0, maxAge: 1, bounces: 0,
      gravityScale: 0, properties: [],
    });

    updateProjectiles(state, 1 / 60);

    expect(block.hidden).toBe(false);
    expect(block.revealed).toBe(true);
    expect(block.kind).toBe('hard');
    expect(block.used).toBe(true);
    expect(state.pickups.map(pickup => pickup.kind)).toEqual(['mushroom']);
  });

  it('releases item-block contents when hit by a generic player projectile', () => {
    const state = createTestState('sophia');
    const block = makeTile('qblock', { item: 'UPG_hover', coinsLeft: 1 });
    state.tiles[5][6] = block;
    state.projectiles.push({
      id: 'generic-item-block-shot', owner: 'player', kind: 'mega_buster',
      x: 200, y: 176, vx: 450, vy: 0, width: 16, height: 12,
      damage: 1, facing: 1, age: 0, maxAge: 1, bounces: 0,
      gravityScale: 0, properties: [],
    });

    updateProjectiles(state, 1 / 60);

    expect(block.kind).toBe('hard');
    expect(block.used).toBe(true);
    expect(state.pickups.map(pickup => pickup.kind)).toEqual(['UPG_hover']);
  });

  it('lets Triple Missiles damage bricks while preserving their original penetration', () => {
    const state = createTestState('sophia');
    const brick = makeTile('brick');
    state.tiles[5][6] = brick;
    state.projectiles.push({
      id: 'sophia-triple-brick', owner: 'player', kind: 'sophia_missile',
      x: 200, y: 176, vx: 425, vy: 0, width: 24, height: 18,
      damage: 1, facing: 1, age: 0, maxAge: 1, bounces: 0,
      gravityScale: 0, properties: [],
    });

    updateProjectiles(state, 1 / 60);

    expect(brick.kind).toBe('empty');
    expect(brick.broken).toBe(true);
    expect(brick.hitCount).toBe(400);
    expect(state.projectiles).toHaveLength(0);
  });

  it.each([2, 3])('lets Sophia Hyper/Crusher damage %i break a brick in one shot', damage => {
    const state = createTestState('sophia');
    const brick = makeTile('brick');
    state.tiles[5][6] = brick;
    state.projectiles.push({
      id: `sophia-enhanced-shot-${damage}`, owner: 'player', kind: 'sophia_bullet',
      x: 200, y: 176, vx: 450, vy: 0, width: 18, height: 14,
      damage, facing: 1, age: 0, maxAge: 1, bounces: 0,
      gravityScale: 0, properties: [],
    });

    updateProjectiles(state, 1 / 60);

    expect(brick.kind).toBe('empty');
    expect(brick.hitCount).toBe(damage * 100);
    expect(state.projectiles).toHaveLength(0);
  });

  it('clears Sophia ceiling-jump state when a solid surface interrupts the downward jump', () => {
    const state = createTestState('sophia');
    const player = state.player;
    setSophiaGeometry(player, 'ceiling', 'ceiling');
    player.onGround = false;
    player.jumpRise = true;
    player.jumpTargetY = player.y + 82;
    player.sophiaJumpTargetX = player.x + 130;
    player.sophiaJumpStartTimer = 0.04;
    player.sophiaJumpReleased = false;
    player.vy = 400;

    finishSophiaCeilingJumpOnLanding(player);

    expect(player.sophiaOrientation).toBe('floor');
    expect(player.onGround).toBe(true);
    expect(player.jumpRise).toBe(false);
    expect(player.jumpTargetY).toBeUndefined();
    expect(player.sophiaJumpTargetX).toBeUndefined();
    expect(player.sophiaJumpStartTimer).toBe(0);
    expect(player.sophiaJumpReleased).toBe(true);
    expect(player.vy).toBe(0);
  });

  it('makes Sophia cannon shots bounce item blocks and release their contained pickup', () => {
    const state = createTestState('sophia');
    const block = makeTile('qblock', { item: 'UPG_hover', coinsLeft: 1 });
    state.tiles[5][6] = block;
    state.projectiles.push({
      id: 'sophia-shot', owner: 'player', kind: 'sophia_bullet',
      x: 200, y: 176, vx: 450, vy: 0, width: 18, height: 14,
      damage: 1, facing: 1, age: 0, maxAge: 1, bounces: 0,
      gravityScale: 0, properties: [],
    });

    updateProjectiles(state, 1 / 60);

    expect(state.projectiles).toHaveLength(0);
    expect(block.kind).toBe('hard');
    expect(block.used).toBe(true);
    expect(block.item).toBeUndefined();
    expect(block.bumpOffset).toBe(0);
    expect(block.bumpVel).toBe(-150);
    expect(state.pickups).toHaveLength(1);
    expect(state.pickups[0]?.kind).toBe('UPG_hover');
  });
});

describe('Sophia hover recharge timer parity', () => {
  it('pauses and resumes the partially elapsed recharge interval while hovering', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.onGround = false;
    player.jumpsRemaining = 0;
    player.sophiaHoverEngaged = true;
    player.sophiaJumpReleased = true;
    player.upgrades.push('UPG_hover');
    player.hoverFuel = 4;
    player.sophiaHoverRechargeTimer = 1;

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 0.25, NOOP_CALLBACKS);
    expect(player.sophiaHoverRechargeTimer).toBeCloseTo(0.75, 5);

    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput(), 0.1, NOOP_CALLBACKS);
    expect(player.sophiaHovering).toBe(true);
    expect(player.sophiaHoverRechargeTimer).toBeCloseTo(0.75, 5);

    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput({ jump: true }), 0.1, NOOP_CALLBACKS);
    expect(player.sophiaHoverRechargeTimer).toBeCloseTo(0.75, 5);

    updatePlayerPhysics(state, emptyInput(), emptyInput({ jump: true }), 0.1, NOOP_CALLBACKS);
    expect(player.sophiaHovering).toBe(false);
    expect(player.sophiaHoverRechargeTimer).toBeCloseTo(0.65, 5);
  });

  it('stops hover at zero fuel but keeps the engaged wheel pose until landing', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.x = 200;
    player.y = 100;
    player.vy = 0;
    player.onGround = false;
    player.sophiaSupport = 'none';
    player.sophiaOrientation = 'floor';
    player.jumpsRemaining = 0;
    player.sophiaJumpReleased = true;
    player.upgrades.push('UPG_hover');
    player.hoverFuel = 1;
    player.sophiaHoverDrainTimer = 0.3;

    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput(), 0.2, NOOP_CALLBACKS);
    expect(player.sophiaHovering).toBe(true);
    expect(player.hoverFuel).toBe(1);

    updatePlayerPhysics(state, emptyInput({ jump: true }), emptyInput({ jump: true }), 0.2, NOOP_CALLBACKS);
    expect(player.sophiaHovering).toBe(false);
    expect(player.hoverFuel).toBe(0);
    expect(player.sophiaHoverEngaged).toBe(true);
    expect(player.sophiaHoverDrainTimer).toBeCloseTo(0.3, 5);
  });

  it('recharges Sophia hover to its exact maximum and resets the recharge interval', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.x = 200;
    player.y = 100;
    player.vy = 0;
    player.onGround = false;
    player.sophiaSupport = 'none';
    player.sophiaOrientation = 'floor';
    player.jumpRise = true;
    player.jumpTargetY = -10000;
    player.hoverFuel = 0;
    player.sophiaHoverRechargeTimer = 2;

    for (let frame = 0; frame < 8 * 120 + 15; frame += 1) {
      updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);
    }

    expect(player.hoverFuel, `recharge timer=${player.sophiaHoverRechargeTimer}, y=${player.y}, dead=${player.dead}`).toBe(player.maxHoverFuel);
    expect(player.sophiaHoverRechargeTimer).toBeCloseTo(2, 5);
  });

  it('fully deactivates Sophia hover and starts the exit pose on water entry', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.x = 200;
    player.y = 100;
    player.onGround = false;
    player.sophiaSupport = 'none';
    player.sophiaOrientation = 'floor';
    state.areaType = 'water';
    player.sophiaHovering = true;
    player.sophiaHoverEngaged = true;
    player.sophiaHoverTransitionTimer = 0.02;
    player.sophiaHoverDrainTimer = 0.12;

    updatePlayerPhysics(state, emptyInput(), emptyInput(), 1 / 60, NOOP_CALLBACKS);

    expect(player.sophiaHovering).toBe(false);
    expect(player.sophiaHoverEngaged).toBe(false);
    expect(player.sophiaHoverTransitionTimer).toBe(0);
    expect(player.sophiaHoverExitTimer).toBe(0.06);
    expect(player.sophiaHoverDrainTimer).toBeCloseTo(0.12, 5);
  });
});


describe('Sophia debug ammo full simulation tick', () => {
  const callbacks = {
    onChangeArea: () => {},
    onLevelClear: () => {},
    onPlayerDeath: () => {},
  };

  it('collects debug ammo on Sophia after physics resolves a moving-platform wall contact', () => {
    const state = createTestState('sophia');
    const player = state.player;
    player.x = 100;
    player.y = 200;
    player.onGround = false;
    player.sophiaMissileAmmo = 0;
    player.sophiaHomingMissileAmmo = 0;
    player.unlockedWeapons = [];
    player.subWeapon = 'none';
    player.upgrades.push('UPG_wallClimb', 'UPG_ceilingClimb');
    setSophiaGeometry(player, 'left-wall', 'left-wall');
    state.platforms.push({
      id: 'ammo-platform', x: 128, y: 160, width: 64, height: 32,
      vx: 0, vy: 0, baseX: 128, baseY: 160, platformType: 'moving',
      phase: 0, falling: false, triggered: false,
    });
    spawnDebugPickup(state, 'REG_missileAmmo');
    updateGameState(state, emptyInput(), emptyInput(), 1 / 60, callbacks);
    expect(player.sophiaMissileAmmo).toBe(6);
    expect(state.pickups).toHaveLength(0);
  });

  it('collects keyboard-style ammo pickups during the next complete game update', () => {
    const state = createTestState('sophia');
    state.player.sophiaMissileAmmo = 0;
    state.player.sophiaHomingMissileAmmo = 0;
    state.player.unlockedWeapons = [];
    state.player.subWeapon = 'none';
    spawnDebugPickup(state, 'REG_missileAmmo');
    expect(state.pickups).toHaveLength(1);
    updateGameState(state, emptyInput(), emptyInput(), 1 / 60, callbacks);
    expect(state.player.sophiaMissileAmmo).toBe(6);
    expect(state.player.subWeapon).toBe('sophia_missile');
    expect(state.pickups).toHaveLength(0);
  });
});


describe('Mario fireball ground collision axis', () => {
  it('destroys on a side impact instead of bouncing from a shallow floor overlap', () => {
    const state = createTestState('mario', 20, 15, 2);
    state.tiles[3][3] = makeTile('ground');
    const fireball = {
      id: 'fireball-side-impact', owner: 'player' as const, kind: 'mario_fireball' as const,
      x: 80, y: 93.5, vx: 200, vy: -41, width: 16, height: 16,
      damage: 1, facing: 1 as const, age: 0, maxAge: 2, bounces: 6,
      gravityScale: 0.85, properties: ['fire'] as ['fire'],
    };
    state.projectiles.push(fireball);

    updateProjectiles(state, 0.05);

    expect(state.projectiles).toHaveLength(0);
  });
});


describe('Mario fireball floor bounce regression', () => {
  it('still bounces when descending onto a floor tile from above', () => {
    const state = createTestState('mario', 20, 15, 2);
    state.tiles[3][3] = makeTile('ground');
    const fireball = {
      id: 'fireball-floor-impact', owner: 'player' as const, kind: 'mario_fireball' as const,
      x: 112, y: 85, vx: 0, vy: 100, width: 16, height: 16,
      damage: 1, facing: 1 as const, age: 0, maxAge: 2, bounces: 6,
      gravityScale: 0, properties: ['fire'] as ['fire'],
    };
    state.projectiles.push(fireball);

    updateProjectiles(state, 0.05);

    expect(state.projectiles).toHaveLength(1);
    expect(fireball.vy).toBe(-310);
    expect(fireball.bounces).toBe(5);
  });
});


describe('Link boomerang source trajectory', () => {
  it('starts the yellow boomerang return after its source-defined 150px range, not a fixed age', () => {
    const state = createTestState('link', 20, 15, 0);
    state.player.x = 80;
    state.player.y = 14 * TILE_SIZE;
    const boomerang = {
      id: 'yellow-range-turn', owner: 'player' as const, kind: 'boomerang',
      x: 80, y: 14 * TILE_SIZE - 16, vx: 300, vy: 0,
      width: 22, height: 22, damage: 1, facing: 1 as const,
      age: 0, maxAge: 3, bounces: 0, gravityScale: 0,
      properties: ['pierce_always'] as ['pierce_always'],
      returning: false, boomerangStartX: 80, boomerangStartY: 14 * TILE_SIZE - 16,
      boomerangTurnDistance: 150, boomerangFollowAcceleration: 25,
      boomerangFrictionStarted: false,
    };
    state.projectiles.push(boomerang);

    updateProjectiles(state, 0.6);
    expect(boomerang.returning).toBe(false);
    expect(boomerang.x).toBeCloseTo(260, 5);

    updateProjectiles(state, 0.1);
    expect(boomerang.boomerangFrictionStarted).toBe(true);
    expect(boomerang.returning).toBe(true);
  });
});


describe('Link boomerang enemy stop parity', () => {
  it('stops Bowser for three seconds without damaging it and reverses the boomerang', () => {
    const state = createTestState('link', 20, 15);
    const bowser = makeEnemy('bowser', 300, 14 * TILE_SIZE);
    const hp = bowser.hp;
    const boomerang: ProjectileEntity = {
      id: 'bowser-boomerang-stop', owner: 'player', kind: 'boomerang',
      x: bowser.x, y: bowser.y - bowser.height / 2, vx: 300, vy: 0,
      width: 22, height: 22, damage: 1, facing: 1, age: 0, maxAge: 5,
      bounces: 0, gravityScale: 0, properties: ['pierce_always'], returning: false,
    };
    state.enemies.push(bowser);
    state.projectiles.push(boomerang);

    updateProjectiles(state, 0.01);

    expect(bowser.hp).toBe(hp);
    expect(bowser.stoppedTimer).toBe(3);
    expect(boomerang.returning).toBe(true);
    expect(boomerang.vx).toBe(-300);
  });

  it('pauses enemy AI and attacks while stopped, then resumes when the timer expires', () => {
    const state = createTestState('link', 20, 15);
    const bowser = makeEnemy('bowser', 300, 14 * TILE_SIZE);
    bowser.stoppedTimer = 0.5;
    bowser.shootTimer = 0.1;
    bowser.jumpTimer = 100;
    const startX = bowser.x;
    state.enemies.push(bowser);

    updateEnemiesAndHazards(state, 0.25);
    expect(bowser.x).toBe(startX);
    expect(bowser.shootTimer).toBe(0.1);
    expect(state.projectiles).toHaveLength(0);
    expect(bowser.stoppedTimer).toBeCloseTo(0.25);

    updateEnemiesAndHazards(state, 0.3);
    expect(bowser.stoppedTimer).toBe(0);
    expect(state.projectiles.length).toBeGreaterThan(0);
  });
});

describe('Link boomerang pickup and stage-boundary parity', () => {
  it('reverses at each of the four stage boundaries and begins returning', () => {
    const state = createTestState('link', 20, 15);
    const centerY = state.player.y - state.player.height / 2;
    const cases = [
      { id: 'left', x: 6, y: centerY, vx: -400, vy: 0, expected: 'x-positive' },
      { id: 'right', x: state.worldWidth - 6, y: centerY, vx: 400, vy: 0, expected: 'x-negative' },
      { id: 'top', x: state.player.x, y: 6, vx: 0, vy: -400, expected: 'y-positive' },
      { id: 'bottom', x: state.player.x, y: state.worldHeight - 6, vx: 0, vy: 400, expected: 'y-negative' },
    ] as const;

    for (const boundary of cases) {
      const boomerang: ProjectileEntity = {
        id: `magic-boundary-${boundary.id}`, owner: 'player', kind: 'magic_boomerang',
        x: boundary.x, y: boundary.y, vx: boundary.vx, vy: boundary.vy,
        width: 22, height: 22, damage: 2, facing: 1,
        age: 0, maxAge: 5, bounces: 0, gravityScale: 0, properties: [],
        returning: false, boomerangStartX: state.player.x, boomerangStartY: centerY,
        boomerangTurnDistance: 270, boomerangFollowAcceleration: 60,
      };
      state.projectiles.push(boomerang);
      updateProjectiles(state, 0.01);
      expect(boomerang.returning, boundary.id).toBe(true);
      if (boundary.expected === 'x-positive') expect(boomerang.vx).toBeGreaterThan(0);
      if (boundary.expected === 'x-negative') expect(boomerang.vx).toBeLessThan(0);
      if (boundary.expected === 'y-positive') expect(boomerang.vy).toBeGreaterThan(0);
      if (boundary.expected === 'y-negative') expect(boomerang.vy).toBeLessThan(0);
      state.projectiles = [];
    }
  });

  it('captures only grabbable pickups and prevents normal player collection', () => {
    const state = createTestState('link', 20, 15);
    const y = state.player.y - state.player.height / 2;
    const boomerang: ProjectileEntity = {
      id: 'pickup-capture', owner: 'player' as const, kind: 'boomerang',
      x: state.player.x + 10, y, vx: 0, vy: 0, width: 22, height: 22,
      damage: 1, facing: 1 as const, age: 0, maxAge: 5, bounces: 0,
      gravityScale: 0, properties: [], returning: false,
      boomerangStartX: state.player.x, boomerangStartY: y,
      boomerangTurnDistance: 150, boomerangFollowAcceleration: 25,
    };
    const coin: PickupEntity = {
      id: 'captured-coin', kind: 'coin', x: boomerang.x, y, vx: 0, vy: 0,
      width: 22, height: 22, emergeTimer: 0, emergeStartY: y, bounces: false,
      gravityScale: 0, age: 0, collected: false, boomerangGrabbable: true,
    };
    const vine: PickupEntity = { ...coin, id: 'non-grabbable-vine', kind: 'vine', x: state.player.x + 200, boomerangGrabbable: false };
    state.pickups.push(coin, vine);
    state.projectiles.push(boomerang);

    updateProjectiles(state, 0.01);
    collectPickups(state, 0.01);

    expect(coin.boomerangCapturedBy).toBe(boomerang.id);
    expect(vine.boomerangCapturedBy).toBeUndefined();
    expect(state.pickups).toContain(vine);
    expect(state.pickups).toContain(coin);
    expect(state.coins).toBe(0);
  });

  it('does not mark NON_ and pipe transporter pickups as grabbable', () => {
    const state = createTestState('link', 20, 15);
    spawnPickupFromBlock(state, 'NON_vine', 4, 4);
    spawnPickupFromBlock(state, 'REG_pipeTransporter', 5, 4);
    expect(state.pickups.every(pickup => !pickup.boomerangGrabbable)).toBe(true);
  });

  it('delivers captured pickups to Link when the returning boomerang reaches him', () => {
    const state = createTestState('link', 20, 15);
    const y = state.player.y - state.player.height / 2;
    const boomerang: ProjectileEntity = {
      id: 'pickup-delivery', owner: 'player' as const, kind: 'boomerang',
      x: state.player.x, y, vx: 0, vy: 0, width: 22, height: 22,
      damage: 1, facing: 1 as const, age: 0, maxAge: 5, bounces: 0,
      gravityScale: 0, properties: [], returning: true,
      boomerangStartX: state.player.x + 100, boomerangStartY: y,
      boomerangTurnDistance: 150, boomerangFollowAcceleration: 25,
    };
    const coin: PickupEntity = {
      id: 'delivery-coin', kind: 'coin', x: boomerang.x, y, vx: 0, vy: 0,
      width: 22, height: 22, emergeTimer: 0, emergeStartY: y, bounces: false,
      gravityScale: 0, age: 0, collected: false, boomerangGrabbable: true,
      boomerangCapturedBy: boomerang.id,
    };
    state.pickups.push(coin);
    state.projectiles.push(boomerang);

    updateProjectiles(state, 0.01);

    expect(state.coins).toBe(1);
    expect(state.pickups).not.toContain(coin);
    expect(state.projectiles).not.toContain(boomerang);
  });
});


describe('Bill projectile lifecycle', () => {
  it('uses the original 6x6 hit rectangle for all five Bill weapon modes', () => {
    const cases: GameState['player']['subWeapon'][] = [
      'none', 'machine_gun', 'spread_gun', 'laser_gun', 'flare_gun',
    ];
    for (const subWeapon of cases) {
      const state = createTestState('bill');
      state.player.subWeapon = subWeapon;
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      expect(state.projectiles.length).toBeGreaterThan(0);
      expect(state.projectiles.every((projectile) => projectile.width === 6 && projectile.height === 6)).toBe(true);
    }
  });

  it.each(['brick', 'qblock'] as const)('passes through %s without triggering its block handler', (kind) => {
    const state = createTestState('bill', 20, 15, 0);
    state.tiles[10][8] = makeTile(kind, kind === 'qblock' ? { item: 'Coin', coinsLeft: 1 } : {});
    const shot = {
      id: 'bill-passthrough-block-test',
      owner: 'player' as const,
      kind: 'bill_normal',
      x: 8 * TILE_SIZE + TILE_SIZE / 2,
      y: 10 * TILE_SIZE + TILE_SIZE / 2,
      vx: 0,
      vy: 0,
      width: 6,
      height: 6,
      damage: 1,
      facing: 1 as const,
      age: 0,
      maxAge: 2,
      bounces: 0,
      gravityScale: 0,
      properties: [],
    };
    state.projectiles.push(shot);

    updateProjectiles(state, 1 / 60);

    expect(state.tiles[10][8].hitCount).toBeUndefined();
    expect(state.tiles[10][8].broken).toBeUndefined();
    expect(state.tiles[10][8].used).toBeUndefined();
    expect(state.projectiles).toContain(shot);
  });

  it('uses the source 6x6 hit rectangle and off-screen destruction instead of generic max-age expiry', () => {
    const state = createTestState('bill', 20, 15, 0);
    const shot = {
      id: 'bill-lifetime-test',
      owner: 'player' as const,
      kind: 'bill_normal',
      x: 200,
      y: 200,
      vx: 0,
      vy: 0,
      width: 6,
      height: 6,
      damage: 1,
      facing: 1 as const,
      age: 0,
      maxAge: 0.01,
      bounces: 0,
      gravityScale: 0,
      properties: [],
    };
    state.projectiles.push(shot);

    updateProjectiles(state, 0.02);
    expect(state.projectiles).toContain(shot);

    shot.x = -20;
    updateProjectiles(state, 0);
    expect(state.projectiles).not.toContain(shot);
  });

  it('freezes after an enemy hit and destroys after the source 50 ms timer', () => {
    const state = createTestState('bill', 20, 15, 0);
    const enemy = makeEnemy('goomba', 8 * TILE_SIZE, 10 * TILE_SIZE + 16);
    state.enemies.push(enemy);
    const shot = {
      id: 'bill-hit-cleanup-test',
      owner: 'player' as const,
      kind: 'bill_normal',
      x: enemy.x,
      y: enemy.y - enemy.height / 2,
      vx: 288,
      vy: 0,
      width: 6,
      height: 6,
      damage: 1,
      facing: 1 as const,
      age: 0,
      maxAge: 2,
      bounces: 0,
      gravityScale: 0,
      properties: [],
    };
    state.projectiles.push(shot);
    const hpBefore = enemy.hp;

    updateProjectiles(state, 0.01);

    expect(enemy.hp).toBeLessThan(hpBefore);
    expect(state.projectiles).toContain(shot);
    expect(shot.vx).toBe(0);
    expect(shot.vy).toBe(0);
    expect(state.projectiles[0].billHitTimer).toBeCloseTo(0.05);

    updateProjectiles(state, 0.049);
    expect(state.projectiles).toContain(shot);
    updateProjectiles(state, 0.001);
    expect(state.projectiles).not.toContain(shot);
  });
});

describe('Bill projectile speed, Rapid upgrades, and firing limits', () => {
  function seedProjectiles(state: GameState, count: number, owner: 'player' | 'enemy' = 'player'): void {
    for (let i = 0; i < count; i++) {
      state.projectiles.push({
        id: `seed-${owner}-${i}`,
        owner,
        kind: 'bill_normal',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        width: 8,
        height: 8,
        damage: 1,
        facing: 1,
        age: 0,
        maxAge: 10,
        bounces: 0,
        gravityScale: 0,
        properties: [],
      });
    }
  }

  it.each([
    ['none', 'bill_normal', 345.6, 0.18],
    ['machine_gun', 'bill_red', 378, 0.11],
    ['spread_gun', 'bill_red', 399.6, 0.18],
    ['laser_gun', 'bill_laser', 399.6, 0.28],
    ['flare_gun', 'bill_flare', 253.8, 0.18],
  ] as const)('uses original %s projectile speed scaling without changing cadence', (weapon, kind, expectedSpeed, expectedCooldown) => {
    const state = createTestState('bill');
    state.player.subWeapon = weapon;
    state.player.rapidLevel = 2;
    state.player.aimX = 1;
    state.player.aimY = 0;

    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);

    const fired = state.projectiles.find((projectile) => projectile.kind === kind);
    expect(fired).toBeDefined();
    expect(Math.hypot(fired!.vx, fired!.vy)).toBeCloseTo(expectedSpeed, 5);
    expect(state.player.attackCooldown).toBeCloseTo(expectedCooldown, 5);
  });

  it('limits normal and machine-gun projectiles to their original simultaneous caps', () => {
    const normal = createTestState('bill');
    normal.player.subWeapon = 'none';
    normal.player.aimX = 1;
    seedProjectiles(normal, 4);
    handlePlayerCombat(normal, emptyInput({ attack: true }), emptyInput(), 1 / 60);
    expect(normal.projectiles).toHaveLength(4);

    const machine = createTestState('bill');
    machine.player.subWeapon = 'machine_gun';
    machine.player.aimX = 1;
    seedProjectiles(machine, 6);
    handlePlayerCombat(machine, emptyInput({ attack: true }), emptyInput(), 1 / 60);
    expect(machine.projectiles).toHaveLength(6);
  });

  it('recreates Bill spread velocity offsets and per-update scale growth', () => {
    const state = createTestState('bill');
    state.player.subWeapon = 'spread_gun';
    state.player.aimX = 1;

    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);

    const shots = state.projectiles.filter((projectile) => projectile.kind === 'bill_red');
    expect(shots).toHaveLength(5);
    expect(shots.map((shot) => shot.vx)).toEqual([333, 333, 333, 333, 333]);
    expect(shots.map((shot) => shot.vy)).toEqual([0, 60, -60, -120, 120]);
    expect(shots.map((shot) => shot.x)).toEqual([state.player.x + 35, state.player.x + 29, state.player.x + 29, state.player.x + 23, state.player.x + 23]);
    expect(shots.every((shot) => shot.y === state.player.y - 45)).toBe(true);
    expect(shots.map((shot) => shot.spreadScale)).toEqual([1, 1, 1, 1, 1]);

    updateProjectiles(state, 0);
    expect(shots.map((shot) => shot.spreadScale)).toEqual([1.018, 1.018, 1.018, 1.018, 1.018]);
    for (let i = 0; i < 40; i++) updateProjectiles(state, 0);
    expect(shots.every((shot) => shot.spreadScale === 1.6)).toBe(true);
  });

  it.each([
    ['standing right', 1, 0, true, false, 0, false, 35, -45],
    ['standing left', -1, 0, true, false, 0, false, -35, -45],
    ['aiming up', 0, -1, true, false, 0, false, 9, -93],
    ['aiming diagonal up right', 1, -1, true, false, 0, false, 27, -69],
    ['aiming diagonal up left', -1, -1, true, false, 0, false, -27, -69],
    ['aiming diagonal down right', 1, 1, true, false, 0, false, 30, -26],
    ['aiming diagonal down left', -1, 1, true, false, 0, false, -30, -26],
    ['crouching', 1, 0, true, false, 0, true, 36, -15],
    ['Game Boy skin 2 standing', 1, 0, true, false, 2, false, 33, -34],
    ['Game Boy skin 5 standing', 1, 0, true, false, 5, false, 33, -34],
    ['Game Boy skin 12 standing', 1, 0, true, false, 12, false, 33, -34],
    ['Game Boy skin 13 standing', 1, 0, true, false, 13, false, 33, -34],
    ['jumped horizontal', 1, 0, false, true, 0, false, 25, -25],
    ['falling horizontal', 1, 0, false, false, 0, false, 25, -45],
    ['jumped straight down', 0, 1, false, true, 0, false, 0, 0],
    ['falling while aiming down', 0, 1, false, false, 0, false, 25, -45],
  ])('uses source muzzle registration for %s', (_name, aimX, aimY, onGround, billJumped, skinNum, crouching, offsetX, offsetY) => {
    const state = createTestState('bill');
    state.player.subWeapon = 'none';
    state.player.aimX = aimX;
    state.player.aimY = aimY;
    state.player.facing = aimX < 0 ? -1 : 1;
    state.player.onGround = onGround;
    state.player.billJumped = billJumped;
    state.player.skinNum = skinNum;
    state.player.crouching = crouching;

    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);

    const shot = state.projectiles.find((projectile) => projectile.kind === 'bill_normal');
    expect(shot).toBeDefined();
    expect(shot!.x).toBe(state.player.x + offsetX);
    expect(shot!.y).toBe(state.player.y + offsetY);
  });

  it('matches source armor-piercing properties: only the flare pierces armored enemies', () => {
    const fire = (subWeapon: GameState['player']['subWeapon']) => {
      const state = createTestState('bill');
      state.player.subWeapon = subWeapon;
      state.player.aimX = 1;
      state.player.aimY = 0;
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      return state.projectiles.map((projectile) => projectile.properties);
    };

    expect(fire('none')).toEqual([[]]);
    expect(fire('machine_gun')).toEqual([[]]);
    expect(fire('spread_gun')).toEqual([[], [], [], [], []]);
    expect(fire('laser_gun')).toEqual([['pierce_always'], ['pierce_always'], ['pierce_always'], ['pierce_always']]);
    expect(fire('flare_gun')).toEqual([['pierce_armor']]);
  });

  it('assigns source PR_PIERCE_AGG strengths to each Bill weapon mode', () => {
    const strengths = (subWeapon: GameState['player']['subWeapon']) => {
      const state = createTestState('bill');
      state.player.subWeapon = subWeapon;
      state.player.aimX = 1;
      state.player.aimY = 0;
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      return state.projectiles.map((projectile) => projectile.pierceStrength);
    };

    expect(strengths('none')).toEqual([0]);
    expect(strengths('machine_gun')).toEqual([0]);
    expect(strengths('spread_gun')).toEqual([0, 0, 0, 0, 0]);
    expect(strengths('laser_gun')).toEqual([0, 0, 0, 0]);
    expect(strengths('flare_gun')).toEqual([6]);
  });

  it('uses source Bill piercing strengths against armored and FireEnemy resistance', () => {
    const hit = (enemyKind: 'beetle' | 'fire_enemy', projectileKind: 'bill_normal' | 'bill_flare') => {
      const state = createTestState('bill');
      const enemy = makeEnemy(enemyKind, 250, 420);
      enemy.hp = 3;
      enemy.maxHp = 3;
      state.enemies.push(enemy);
      state.projectiles.push({
        id: `bill-${enemyKind}-${projectileKind}`, owner: 'player', kind: projectileKind,
        x: 250, y: 405, vx: 0, vy: 0, width: 6, height: 6,
        damage: projectileKind === 'bill_flare' ? 2 : 1,
        facing: 1, age: 0, maxAge: 1.3, bounces: 0, gravityScale: 0,
        properties: projectileKind === 'bill_flare' ? ['pierce_armor'] : [],
        pierceStrength: projectileKind === 'bill_flare' ? 6 : 0,
        ...(projectileKind === 'bill_flare' ? { flareCenterX: 218, flareCenterY: 405, flareAngle: 0, flareRotationDirection: 1 as const } : {}),
      });
      updateProjectiles(state, 1 / 60);
      return { enemy, projectile: state.projectiles[0] };
    };

    const ordinaryShotVsBeetle = hit('beetle', 'bill_normal');
    expect(ordinaryShotVsBeetle.enemy.hp).toBe(3);
    expect(ordinaryShotVsBeetle.projectile.billHitTimer).toBeDefined();

    const directState = createTestState('bill');
    const directBeetle = makeEnemy('beetle', 250, 420);
    directBeetle.hp = 3;
    damageEnemy(directState, directBeetle, 2, ['pierce_armor'], 250, 'other', 6);
    expect(directBeetle.pierceResistance).toBe(5);
    expect(directBeetle.hp).toBe(1);

    const flareVsBeetle = hit('beetle', 'bill_flare');
    expect(flareVsBeetle.enemy.pierceResistance).toBe(5);
    expect(flareVsBeetle.projectile.pierceStrength).toBe(6);
    expect(flareVsBeetle.enemy.hp).toBe(1);
    expect(flareVsBeetle.projectile.billHitTimer).toBeDefined();

    const ordinaryShotVsFireEnemy = hit('fire_enemy', 'bill_normal');
    expect(ordinaryShotVsFireEnemy.enemy.hp).toBe(3);

    const flareVsFireEnemy = hit('fire_enemy', 'bill_flare');
    expect(flareVsFireEnemy.enemy.hp).toBe(3);
  });

  it('uses Enemy.die() motion and offscreen cleanup for ordinary projectile kills', () => {
    const state = createTestState('mario');
    const enemy = makeEnemy('goomba', 300, 100);
    enemy.hp = 1;
    state.enemies.push(enemy);
    state.player.x = 100;

    damageEnemy(state, enemy, 1, [], 500, 'other', 0);

    expect(enemy.state).toBe('dead');
    expect(enemy.deathOffscreen).toBe(true);
    expect(enemy.vx).toBe(100);
    expect(enemy.vy).toBe(-200);

    updateEnemiesAndHazards(state, 0.75);
    expect(state.enemies).toContain(enemy);
    updateEnemiesAndHazards(state, 0.1);
    expect(state.enemies).not.toContain(enemy);
  });

  it('keeps Sophia projectile deaths in the source death lifecycle', () => {
    const state = createTestState('sophia');
    const enemy = makeEnemy('goomba', state.player.x, state.player.y);
    enemy.hp = 1;
    state.enemies.push(enemy);

    damageEnemy(state, enemy, 1, [], 250, 'sophia', 0);

    expect(enemy.state).toBe('dead');
    expect(enemy.deathOffscreen).toBe(true);
    expect(state.enemies).toContain(enemy);
    expect(state.effects.some((effect) => effect.kind === 'explosion' || effect.kind === 'sophia_explosion')).toBe(true);
  });

  it('applies numeric piercing thresholds for strengths 0, 6, 10 and 11', () => {
    const cases = [
      { strength: 0, armoredHp: 3, fireEnemyHp: 3 },
      { strength: 6, armoredHp: 2, fireEnemyHp: 3 },
      { strength: 10, armoredHp: 2, fireEnemyHp: 3 },
      { strength: 11, armoredHp: 2, fireEnemyHp: 2 },
    ];

    for (const testCase of cases) {
      const state = createTestState();
      const beetle = makeEnemy('beetle', 250, 420);
      const fireEnemy = makeEnemy('fire_enemy', 300, 420);
      beetle.hp = 3;
      fireEnemy.hp = 3;
      damageEnemy(state, beetle, 1, [], 250, 'other', testCase.strength);
      damageEnemy(state, fireEnemy, 1, [], 300, 'other', testCase.strength);
      expect(beetle.hp, `Beetle at strength ${testCase.strength}`).toBe(testCase.armoredHp);
      expect(fireEnemy.hp, `FireEnemy at strength ${testCase.strength}`).toBe(testCase.fireEnemyHp);
    }
  });

  it('preserves numeric piercing strength through Link and Samus bomb explosions', () => {
    const linkState = createTestState('link');
    const beetle = makeEnemy('beetle', 250, 420);
    const fireEnemy = makeEnemy('fire_enemy', 280, 420);
    for (const enemy of [beetle, fireEnemy]) {
      enemy.hp = 10;
      enemy.maxHp = 10;
    }
    linkState.enemies.push(beetle, fireEnemy);
    linkState.projectiles.push({
      id: 'link-bomb-pierce', owner: 'player', kind: 'link_bomb',
      x: 250, y: 405, vx: 0, vy: 0, width: 22, height: 22,
      damage: 4, facing: 1, age: 1.24, maxAge: 1.25, bounces: 0,
      gravityScale: 0, properties: ['explosive'], pierceStrength: 10,
    });

    updateProjectiles(linkState, 0.02);

    expect(beetle.hp).toBe(6);
    expect(fireEnemy.hp).toBe(10);

    const samusState = createTestState('samus');
    const armored = makeEnemy('beetle', 250, 420);
    armored.hp = 10;
    armored.maxHp = 10;
    samusState.enemies.push(armored);
    samusState.projectiles.push({
      id: 'samus-bomb-no-pierce', owner: 'player', kind: 'morph_bomb',
      x: 250, y: 405, vx: 0, vy: 0, width: 16, height: 16,
      damage: 3, facing: 1, age: 0.74, maxAge: 0.75, bounces: 0,
      gravityScale: 0, properties: ['explosive'], pierceStrength: 0,
    });

    updateProjectiles(samusState, 0.02);

    expect(armored.hp).toBe(10);
  });

  it('maps Bill damage values to the source DamageValue scale at Normal attack strength', () => {
    const fire = (subWeapon: GameState['player']['subWeapon']) => {
      const state = createTestState('bill');
      state.player.subWeapon = subWeapon;
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
      return state.projectiles.map((projectile) => projectile.damage);
    };

    expect(fire('none')).toEqual([1]);
    expect(fire('machine_gun')).toEqual([1.25]);
    expect(fire('spread_gun')).toEqual([1.25, 1.25, 1.25, 1.25, 1.25]);
    expect(fire('laser_gun')).toEqual([1, 1, 1, 1]);
    expect(fire('flare_gun')).toEqual([2]);
  });

  it('adds only the spread shots that fit below the ten-projectile cap', () => {
    const state = createTestState('bill');
    state.player.subWeapon = 'spread_gun';
    state.player.aimX = 1;
    seedProjectiles(state, 8);

    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);

    expect(state.projectiles).toHaveLength(10);
    expect(state.projectiles.slice(8).every((projectile) => projectile.kind === 'bill_red')).toBe(true);
  });

  it('moves Bill flare centers linearly and orbits visible flares at 32px using the source radian speed', () => {
    const state = createTestState('bill');
    state.player.subWeapon = 'flare_gun';
    state.player.aimX = 1;
    state.player.aimY = 0;

    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
    const flare = state.projectiles.find((projectile) => projectile.kind === 'bill_flare');
    expect(flare).toBeDefined();
    const centerX = flare!.flareCenterX!;
    const centerY = flare!.flareCenterY!;
    expect(flare!.flareAngle).toBe(-1);
    expect(flare!.flareRotationDirection).toBe(1);

    updateProjectiles(state, 0.1);
    expect(flare!.flareCenterX).toBeCloseTo(centerX + flare!.vx * 0.1, 8);
    expect(flare!.flareCenterY).toBeCloseTo(centerY + flare!.vy * 0.1, 8);
    expect(flare!.flareAngle).toBeCloseTo(1.2, 8);
    expect(Math.hypot(flare!.x - flare!.flareCenterX!, flare!.y - flare!.flareCenterY!)).toBeCloseTo(32, 8);

    const left = createTestState('bill');
    left.player.subWeapon = 'flare_gun';
    left.player.facing = -1;
    left.player.aimX = -1;
    handlePlayerCombat(left, emptyInput({ attack: true }), emptyInput(), 1 / 60);
    const leftFlare = left.projectiles.find((projectile) => projectile.kind === 'bill_flare');
    expect(leftFlare?.flareAngle).toBeCloseTo(-Math.PI / 2, 8);
    expect(leftFlare?.flareRotationDirection).toBe(-1);
  });

  it('limits flare pairs to three visible orbiting flares until center entities are modeled', () => {
    const state = createTestState('bill');
    state.player.subWeapon = 'flare_gun';
    state.player.aimX = 1;
    seedProjectiles(state, 3);

    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);

    expect(state.projectiles).toHaveLength(3);
  });

  it('clears existing player projectiles before creating a laser volley', () => {
    const state = createTestState('bill');
    state.player.subWeapon = 'laser_gun';
    state.player.aimX = 1;
    seedProjectiles(state, 2);
    seedProjectiles(state, 1, 'enemy');

    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);

    const laserSegments = state.projectiles.filter((projectile) => projectile.owner === 'player');
    expect(laserSegments).toHaveLength(4);
    expect(laserSegments.filter((projectile) => projectile.laserActive)).toHaveLength(1);
    expect(laserSegments.filter((projectile) => projectile.laserActive === false)).toHaveLength(3);
    expect(state.projectiles.filter((projectile) => projectile.owner === 'enemy')).toHaveLength(1);
  });

  it('stages Bill laser segments at source spacing and activates them only at the 6px threshold', () => {
    const state = createTestState('bill');
    state.player.subWeapon = 'laser_gun';
    state.player.aimX = 1;

    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);

    const segments = state.projectiles.filter((projectile) => projectile.kind === 'bill_laser');
    expect(segments).toHaveLength(4);
    const leaderX = segments[0].x;
    expect(segments.map((segment) => leaderX - segment.x)).toEqual([0, 26, 52, 78]);
    expect(segments.map((segment) => segment.laserActive)).toEqual([true, false, false, false]);

    updateProjectiles(state, 0.05);
    expect(segments.map((segment) => segment.laserActive)).toEqual([true, false, false, false]);
    updateProjectiles(state, 0.02);
    expect(segments.map((segment) => segment.laserActive)).toEqual([true, true, false, false]);
  });

  it('uses 18px spacing for diagonal Bill laser segments', () => {
    const state = createTestState('bill');
    state.player.subWeapon = 'laser_gun';
    state.player.aimX = 1;
    state.player.aimY = -1;

    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);

    const segments = state.projectiles.filter((projectile) => projectile.kind === 'bill_laser');
    expect(segments).toHaveLength(4);
    expect(segments.slice(1).map((segment) => [segments[0].x - segment.x, segments[0].y - segment.y]))
      .toEqual([[18, -18], [36, -36], [54, -54]]);
  });

  it('pauses 50ms after the initial shot plus six timer shots, then starts a fresh burst', () => {
    const state = createTestState('bill');
    state.player.subWeapon = 'machine_gun';
    state.player.aimX = 1;
    const heldInput = emptyInput({ attack: true });

    for (let shot = 1; shot <= 7; shot++) {
      state.player.attackCooldown = 0;
      state.projectiles.length = 0;
      handlePlayerCombat(state, heldInput, emptyInput(), 0);
      expect(state.player.billMachineBurstShots).toBe(shot);
    }

    state.projectiles.length = 0;
    state.player.attackCooldown = 0;
    handlePlayerCombat(state, heldInput, heldInput, 0);
    expect(state.player.billMachinePauseTimer).toBeCloseTo(0.05, 5);
    expect(state.projectiles).toHaveLength(0);

    handlePlayerCombat(state, heldInput, heldInput, 0.05);
    expect(state.player.billMachineBurstShots).toBe(0);
    state.player.attackCooldown = 0;
    handlePlayerCombat(state, heldInput, heldInput, 0);
    expect(state.projectiles).toHaveLength(1);
    expect(state.player.billMachineBurstShots).toBe(1);
  });

  it('allows an immediate machine-gun shot when attack is re-pressed during the 50ms reset delay', () => {
    const state = createTestState('bill');
    state.player.subWeapon = 'machine_gun';
    state.player.aimX = 1;
    state.player.billMachineBurstShots = 7;
    state.player.billMachinePauseTimer = 0.05;
    state.player.attackCooldown = 0.11;

    handlePlayerCombat(state, emptyInput(), emptyInput(), 0.01);
    expect(state.player.attackCooldown).toBe(0);
    expect(state.player.billMachineBurstShots).toBe(7);

    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 0);

    expect(state.projectiles).toHaveLength(1);
    expect(state.player.billMachineBurstShots).toBe(1);
    expect(state.player.billMachinePauseTimer).toBeCloseTo(0.04, 5);
  });

  it('resets a partial machine-gun burst when attack is released', () => {
    const state = createTestState('bill');
    state.player.subWeapon = 'machine_gun';
    state.player.billMachineBurstShots = 4;

    handlePlayerCombat(state, emptyInput(), emptyInput(), 1 / 60);

    expect(state.player.billMachineBurstShots).toBe(0);
  });

  it('resets the machine-gun burst counter when the six-projectile cap is reached', () => {
    const state = createTestState('bill');
    state.player.subWeapon = 'machine_gun';
    state.player.billMachineBurstShots = 7;
    state.player.aimX = 1;
    seedProjectiles(state, 6);

    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);

    expect(state.player.billMachineBurstShots).toBe(0);
    expect(state.player.billMachinePauseTimer ?? 0).toBe(0);
    expect(state.projectiles).toHaveLength(6);
  });
});

  it('unlocks Ryu weapons and selects them using the source priority', () => {
    const state = createTestState('ryu');
    expect(state.player.subWeapon).toBe('shuriken');
    applyPickupToHero(state, 'UPG_windmillShuriken');
    expect(state.player.subWeapon).toBe('shuriken');
    expect(state.player.unlockedWeapons).toContain('windmill_shuriken');
    applyPickupToHero(state, 'UPG_jumpSlash');
    expect(state.player.subWeapon).toBe('jump_slash');
    expect(state.player.upgrades).toContain('jumpSlash');
    applyPickupToHero(state, 'UPG_fireDragonBall');
    expect(state.player.subWeapon).toBe('fire_dragon_ball');
    expect(state.player.unlockedWeapons).toContain('fire_dragon_ball');
    applyPickupToHero(state, 'UPG_artOfFireWheel');
    expect(state.player.subWeapon).toBe('fire_wheel');
    expect(state.player.unlockedWeapons).toContain('fire_wheel');
  });

  it('raises Ryu Ninjitsu capacity to the source Scroll maximum without changing selection', () => {
    const state = createTestState('ryu');
    applyPickupToHero(state, 'UPG_scroll');
    expect(state.player.ryuNinjitsuAmmoMax).toBe(200);
    expect(state.player.subWeapon).toBe('shuriken');
  });

describe.each(['mario', 'luigi'] as const)('%s Fire Flower direct pickup', character => {
  it('applies the source Fire Flower power and records the canonical upgrade', () => {
    const state = createTestState(character);
    applyPickupToHero(state, 'UPG_fireFlower');
    expect(state.player.powerTier).toBe(2);
    expect(state.player.subWeapon).toBe('fire_flower');
    expect(state.player.unlockedWeapons).toContain('fire_flower');
    expect(state.player.upgrades).toContain('UPG_fireFlower');
    expect(state.player.upgrades).toContain('fireFlower');
  });
});

it('rejects the character-specific Fire Flower upgrade for unrelated characters', () => {
  const state = createTestState('link');
  applyPickupToHero(state, 'UPG_fireFlower');
  expect(state.player.powerTier).toBe(0);
  expect(state.player.upgrades).not.toContain('UPG_fireFlower');
});

it('grants Link the source Blue Ring from Mushroom without granting Magic Shield', () => {
  const state = createTestState('link');
  applyPickupToHero(state, 'mushroom');
  expect(state.player.upgrades).toContain('UPG_blueRing');
  expect(state.player.upgrades).toContain('blueRing');
  expect(state.player.upgrades).not.toContain('magicShield');
});

describe('Link Red Ring', () => {
  it('records the canonical upgrade without changing sword or subweapon selection', () => {
    const state = createTestState('link');
    const selectedWeapon = state.player.subWeapon;
    applyPickupToHero(state, 'UPG_redRing');
    expect(state.player.upgrades).toContain('UPG_redRing');
    expect(state.player.upgrades).toContain('redRing');
    expect(state.player.subWeapon).toBe(selectedWeapon);
  });
});

describe('Ryu Sword Extension', () => {
  it('records the canonical pickup and enables the source sword-wave alias', () => {
    const state = createTestState('ryu');
    applyPickupToHero(state, 'UPG_swordExtension');
    expect(state.player.upgrades).toContain('UPG_swordExtension');
    expect(state.player.upgrades).toContain('swordExtension');
    expect(state.player.subWeapon).toBe('shuriken');
    expect(state.player.unlockedWeapons).toContain('shuriken');
    expect(state.player.upgrades).toContain('UPG_shuriken');
    expect(state.player.ryuNinjitsuAmmoMax).toBe(99);
  });

  it('extends the grounded attack rectangle to the source 75px sword-wave hitbox', () => {
    const state = createTestState('ryu');
    state.player.x = 200;
    state.player.y = 200;
    state.player.onGround = true;
    const enemy = makeEnemy('goomba', 280, 180);
    enemy.hp = 10;
    enemy.maxHp = 10;
    state.enemies.push(enemy);

    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
    expect(enemy.hp).toBe(10);

    applyPickupToHero(state, 'UPG_swordExtension');
    state.player.attackCooldown = 0;
    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
    expect(enemy.hp).toBe(10);
    handlePlayerCombat(state, emptyInput(), emptyInput({ attack: true }), 0.05);
    expect(enemy.hp).toBeLessThan(10);
  });

  it('uses the source 79x32 crouching sword-wave rectangle', () => {
    const state = createTestState('ryu');
    applyPickupToHero(state, 'UPG_swordExtension');
    state.player.x = 200;
    state.player.y = 200;
    state.player.onGround = true;
    state.player.crouching = true;
    const enemy = makeEnemy('goomba', 285, 192);
    enemy.hp = 10;
    enemy.maxHp = 10;
    state.enemies.push(enemy);

    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
    expect(enemy.hp).toBe(10);
    handlePlayerCombat(state, emptyInput(), emptyInput({ attack: true }), 0.05);
    expect(enemy.hp).toBeLessThan(10);
  });
});

describe('Ryu windmill-shuriken secondary-hitbox cooldown', () => {
  it('re-hits a secondary-hitbox enemy only after leaving contact and the 250ms delay expires', () => {
    const state = createTestState('ryu', 20, 15);
    const koopa = makeEnemy('koopa_green', 300, 14 * TILE_SIZE);
    koopa.hp = 20;
    koopa.maxHp = 20;
    koopa.armored = false;
    koopa.pierceResistance = 0;
    koopa.shootTimer = 1;
    koopa.vx = 0;
    koopa.stoppedTimer = 5;
    state.enemies.push(koopa);

    const windmill: ProjectileEntity = {
      id: 'ryu-windmill-hrect2',
      owner: 'player',
      kind: 'windmill_shuriken',
      x: 304,
      y: koopa.y - 42,
      vx: 0,
      vy: 0,
      width: 22,
      height: 22,
      damage: 3,
      facing: 1,
      age: 0,
      maxAge: 5,
      bounces: 0,
      gravityScale: 0,
      properties: ['pierce_always'],
      pierceStrength: 6,
    };
    state.projectiles.push(windmill);

    const getFrame = vi.spyOn(assets, 'getFrame').mockImplementation((clip, label) => {
      if (clip === 'RyuProjectile' && label === 'windmillShurikenStart') {
        return { frame: 5, label: 'windmillShurikenStart', hRect: [-10.45, -10.5, 20.9, 21] };
      }
      if (clip === 'KoopaGreen' && (label === 'walkStart' || label === 'walkEnd')) {
        return {
          frame: 1,
          label: 'walkStart',
          hRect: [-14, -28, 28, 28],
          hRect2: [-4, -48, 18, 20],
        };
      }
      return null;
    });

    try {
      const startingHp = koopa.hp;
      updateProjectiles(state, 0.01);
      expect(koopa.hp).toBe(startingHp - 3);
      expect(koopa.ryuHitDelayTimer).toBeCloseTo(0.25);
      expect(windmill.hitIds).toContain(koopa.id);

      // Continuous overlap is one contact, not one hit per simulation frame.
      updateProjectiles(state, 0.01);
      expect(koopa.hp).toBe(startingHp - 3);

      // Leave for one frame, then re-enter before the source 250ms delay expires.
      windmill.x = 400;
      updateProjectiles(state, 0.01);
      expect(windmill.hitIds).toEqual([]);
      updateEnemiesAndHazards(state, 0.1);
      windmill.x = 304;
      updateProjectiles(state, 0.01);
      expect(koopa.hp).toBe(startingHp - 3);

      // Leave again, let the enemy timer expire, then re-enter.
      windmill.x = 400;
      updateProjectiles(state, 0.01);
      updateEnemiesAndHazards(state, 0.16);
      expect(koopa.ryuHitDelayTimer).toBe(0);
      windmill.x = 304;
      updateProjectiles(state, 0.01);
      expect(koopa.hp).toBe(startingHp - 6);
      expect(koopa.ryuHitDelayTimer).toBeCloseTo(0.25);
    } finally {
      getFrame.mockRestore();
    }
  });
});


describe('Ryu Fire Dragon Ball conditional piercing', () => {
  const fireDragonBall = (id: string, x: number): ProjectileEntity => ({
    id, owner: 'player', kind: 'fire_dragon_ball', attackId: 'ryu_fire_dragon_ball',
    x, y: 200, vx: 0, vy: 0, width: 24, height: 24, damage: 4,
    facing: 1, age: 0, maxAge: 2, bounces: 0, gravityScale: 0,
    properties: [], pierceStrength: 6,
  });

  it('continues after defeating a target, then stops at the first survivor', () => {
    const state = createTestState('ryu');
    const defeated = makeEnemy('goomba', 200, 200);
    const survivor = makeEnemy('hammer_bro', 200, 200);
    survivor.hp = 8;
    survivor.maxHp = 8;
    state.enemies.push(defeated, survivor);
    const projectile = fireDragonBall('ryu-fire-dragon-ball-pass-through', 200);
    state.projectiles.push(projectile);

    updateProjectiles(state, 1 / 60);

    expect(defeated.hp).toBe(0);
    expect(survivor.hp).toBe(4);
    expect(state.projectiles).not.toContain(projectile);
  });

  it('does not pierce FireEnemy resistance 11 with strength 6', () => {
    const state = createTestState('ryu');
    const fireEnemy = makeEnemy('fire_enemy', 200, 200);

    damageEnemy(state, fireEnemy, 4, [], 200, 'other', 6, 'ryu_fire_dragon_ball');

    expect(fireEnemy.hp).toBe(0);
    expect(fireEnemy.state).toBe('active');
  });
});

describe('source enemy combat runtime integration', () => {
  it('initializes static enemies and Bowser from source health for the selected character', () => {
    expect(makeEnemy('goomba', 100, 100).hp).toBe(2.5);
    expect(makeEnemy('hammer_bro', 100, 100).hp).toBe(8);
    expect(makeEnemy('bowser', 100, 100, { BowserType: 'Hammer' }, 'mario').hp).toBe(50);
    expect(makeEnemy('bowser', 100, 100, { BowserType: 'Hammer' }, 'link').hp).toBe(36);
    expect(makeEnemy('fire_enemy', 100, 100)).toMatchObject({ hp: 0, maxHp: 0, pierceResistance: 11 });
  });

  it('applies source attack damage and AttackStrength once before subtracting normalized HP', () => {
    const strongState = createTestState('mario');
    strongState.settingsSnapshot = { ...DEFAULT_SETTINGS, attackStrength: 'strong' };
    const strongTarget = makeEnemy('goomba', 200, 160);
    damageEnemy(strongState, strongTarget, 1, [], 180, 'other', 0, 'bill_normal_shot');
    expect(strongTarget.hp).toBeCloseTo(0.75);

    const weakState = createTestState('mario');
    weakState.settingsSnapshot = { ...DEFAULT_SETTINGS, attackStrength: 'veryWeak' };
    const weakTarget = makeEnemy('goomba', 200, 160);
    damageEnemy(weakState, weakTarget, 1, [], 180, 'other', 0, 'bill_normal_shot');
    expect(weakTarget.hp).toBeCloseTo(1.84);
  });

  it('transitions a damaged flying Koopa to walking, then to shell at source thresholds', () => {
    const state = createTestState('mario');
    const koopa = makeEnemy('parakoopa_green', 200, 160);
    damageEnemy(state, koopa, 3, [], 180);
    expect(koopa.hp).toBe(6);
    expect(koopa.kind).toBe('koopa_green');
    expect(koopa.winged).toBe(false);
    expect(koopa.gravityAffected).toBe(true);
    expect(koopa.state).toBe('active');

    damageEnemy(state, koopa, 4, [], 180);
    expect(koopa.hp).toBe(2);
    expect(koopa.state).toBe('shell');
    expect(koopa.stateTimer).toBeCloseTo(4.95);
    expect(koopa.height).toBe(getEnemyDimensions('koopa_green').shellHeight);
  });
});


describe('dynamic enemy spawn health normalization', () => {
  it('uses source health for both Bullet Bill spawners, Lakitu, flying Cheep and Spiny', () => {
    const groundBlasterState = createTestState('mario');
    groundBlasterState.tiles[4][8] = makeTile('empty', { token: 'groundBillBlasterTop', blasterCooldown: 0.01 });
    updateEnemiesAndHazards(groundBlasterState, 0.02);
    expect(groundBlasterState.enemies.find(enemy => enemy.kind === 'bullet_bill')?.hp).toBe(4);

    const xmlBulletState = createTestState('mario');
    xmlBulletState.spawners.push({ kind: 'bulletStart', x: 0, y: 0, timer: 0.01 });
    updateEnemiesAndHazards(xmlBulletState, 0.02);
    expect(xmlBulletState.enemies.find(enemy => enemy.kind === 'bullet_bill')?.hp).toBe(4);

    const lakituState = createTestState('mario');
    lakituState.player.x = 64;
    lakituState.spawners.push({ kind: 'lakituStart', x: 0, y: 0, timer: 0.01 });
    updateEnemiesAndHazards(lakituState, 0.02);
    expect(lakituState.enemies.find(enemy => enemy.kind === 'lakitu')?.hp).toBe(8);

    const cheepState = createTestState('mario');
    cheepState.player.x = 64;
    cheepState.spawners.push({ kind: 'flyingCheepStart', x: 0, y: 0, timer: 0.01 });
    updateEnemiesAndHazards(cheepState, 0.02);
    expect(cheepState.enemies.find(enemy => enemy.kind === 'cheep_flying')?.hp).toBe(2);

    const spinyState = createTestState('mario');
    const lakitu = makeEnemy('lakitu', 200, 120);
    lakitu.shootTimer = 0.01;
    lakitu.baseY = 1000;
    spinyState.enemies.push(lakitu);
    updateEnemiesAndHazards(spinyState, 0.02);
    expect(spinyState.enemies.find(enemy => enemy.kind === 'spiny')?.hp).toBe(3.5);
  });
});


describe('special attack damage policies in live combat', () => {
  it('uses instant-defeat attack policies independently of legacy projectile damage', () => {
    const state = createTestState('mario');
    const goomba = makeEnemy('goomba', 200, 160);
    damageEnemy(state, goomba, 0.01, [], 180, 'other', 0, 'mario_hammer');
    expect(goomba.hp).toBe(0);
    expect(goomba.state).toBe('dead');
  });

  it('does not subtract HP for control-only attack policies', () => {
    const state = createTestState('link');
    const goomba = makeEnemy('goomba', 200, 160);
    damageEnemy(state, goomba, 10, [], 180, 'other', 0, 'link_boomerang');
    expect(goomba.hp).toBe(2.5);
    expect(goomba.state).toBe('active');
  });
});


describe('FireEnemy source zero-health special policy', () => {
  it('keeps zero HP alive behind resistance 11 and only permits strength 11 or higher', () => {
    const state = createTestState('mario');
    const fireEnemy = makeEnemy('fire_enemy', 300, 160);
    expect(fireEnemy).toMatchObject({ hp: 0, maxHp: 0, pierceResistance: 11, state: 'active' });

    damageEnemy(state, fireEnemy, 1, [], 280);
    expect(fireEnemy).toMatchObject({ hp: 0, state: 'active' });

    damageEnemy(state, fireEnemy, 1, [], 280, 'other', 10);
    expect(fireEnemy).toMatchObject({ hp: 0, state: 'active' });

    damageEnemy(state, fireEnemy, 1, ['explosive'], 280);
    expect(fireEnemy).toMatchObject({ hp: 0, state: 'active' });

    damageEnemy(state, fireEnemy, 1, [], 280, 'other', 11);
    expect(fireEnemy.hp).toBe(0);
    expect(fireEnemy.state).toBe('dead');
  });
});


describe('Simon source whip contact window', () => {
  it.each([-1, 1] as const)('hits once on attackEnd while facing %s and ignores the startup frames', facing => {
    const state = createTestState('simon');
    state.player.x = 176;
    state.player.y = 448;
    state.player.facing = facing;
    const enemy = makeEnemy('goomba', facing > 0 ? 220 : 132, 420);
    enemy.hp = 20;
    enemy.maxHp = 20;
    state.enemies.push(enemy);

    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 0.01);
    expect(enemy.hp).toBe(20);
    expect(state.player.simonWhipElapsed).toBe(0);

    for (let frame = 0; frame < 4; frame++) {
      handlePlayerCombat(state, emptyInput(), emptyInput(), 0.05);
    }
    expect(enemy.hp).toBe(20);

    handlePlayerCombat(state, emptyInput(), emptyInput(), 0.05);
    expect(enemy.hp).toBe(18);

    handlePlayerCombat(state, emptyInput(), emptyInput(), 0.05);
    expect(enemy.hp).toBe(18);
  });

  it('cancels the pending whip contact when Simon takes damage', () => {
    const state = createTestState('simon');
    state.player.x = 176;
    state.player.y = 448;
    state.player.powerTier = 1;
    state.player.hp = 2;
    state.player.maxHp = 2;
    const enemy = makeEnemy('goomba', 220, 420);
    enemy.hp = 20;
    enemy.maxHp = 20;
    state.enemies.push(enemy);

    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 0.01);
    expect(state.player.simonWhipElapsed).toBe(0);
    damagePlayer(state, 500);

    expect(state.player.simonWhipElapsed).toBeUndefined();
    expect(state.player.attackTimer).toBe(0);
    handlePlayerCombat(state, emptyInput(), emptyInput(), 0.3);
    expect(enemy.hp).toBe(20);
  });

  it('uses the lower source rectangle while crouching and the extended flame-whip width', () => {
    const state = createTestState('simon');
    state.player.x = 176;
    state.player.y = 448;
    state.player.crouching = true;
    state.player.powerTier = 2;
    state.player.upgrades.push('whipLevel3');
    const enemy = makeEnemy('goomba', 270, 435);
    enemy.hp = 20;
    enemy.maxHp = 20;
    state.enemies.push(enemy);

    handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 0.01);
    for (let frame = 0; frame < 5; frame++) {
      handlePlayerCombat(state, emptyInput(), emptyInput(), 0.05);
    }

    expect(enemy.hp).toBe(16);
  });
});

describe('Simon source upgrade pickups', () => {
  it('starts with the source-defined Dagger subweapon', () => {
    const player = createHeroEntity('simon', 0, 0, 0);
    expect(player.subWeapon).toBe('dagger');
    expect(player.unlockedWeapons).toContain('dagger');
    expect(player.upgrades).toContain('UPG_dagger');
  });

  it.each([
    ['UPG_dagger', 'dagger'], ['UPG_holyWater', 'holy_water'], ['UPG_stopWatch', 'stopwatch'],
    ['UPG_cross', 'cross'], ['UPG_axe', 'axe'],
  ] as const)('applies %s as an independently obtainable weapon', (pickup, weapon) => {
    const state = createTestState('simon');
    state.player.upgrades = [];
    state.player.unlockedWeapons = [];
    state.player.subWeapon = 'none';
    applyPickupToHero(state, pickup);
    expect(state.player.upgrades).toContain(pickup);
    expect(state.player.unlockedWeapons).toContain(weapon);
    expect(state.player.subWeapon).toBe(weapon);
    expect(state.player.survivalObtainedUpgrades).toContain(pickup);
  });

  it('keeps Simon source weapon priority when multiple subweapons are owned', () => {
    const state = createTestState('simon');
    applyPickupToHero(state, 'UPG_axe');
    applyPickupToHero(state, 'UPG_cross');
    expect(state.player.subWeapon).toBe('axe');
  });

  it('applies Whip Level 3 and replaces Double with Triple', () => {
    const state = createTestState('simon');
    applyPickupToHero(state, 'UPG_whipLevel3');
    expect(state.player.upgrades).toContain('whipLevel3');
    expect(state.player.survivalObtainedUpgrades).toContain('UPG_whipLevel3');
    applyPickupToHero(state, 'UPG_double');
    expect(state.player.upgrades).toContain('UPG_double');
    applyPickupToHero(state, 'UPG_triple');
    expect(state.player.upgrades).toContain('UPG_triple');
    expect(state.player.upgrades).not.toContain('UPG_double');
    expect(state.player.survivalObtainedUpgrades).toEqual(['UPG_whipLevel3', 'UPG_double', 'UPG_triple']);
  });

  it.each([
    { pickup: 'UPG_double', expected: 2 }, { pickup: 'UPG_triple', expected: 3 },
  ])('limits active Simon projectiles to $expected with $pickup', ({ pickup, expected }) => {
    const state = createTestState('simon');
    applyPickupToHero(state, pickup);
    state.player.simonHearts = 99;
    for (let shot = 0; shot < 3; shot++) {
      state.player.attackCooldown = 0;
      handlePlayerCombat(state, emptyInput({ run: true }), emptyInput(), 1 / 60);
    }
    expect(state.projectiles.filter(projectile => projectile.owner === 'player')).toHaveLength(expected);
  });

  it('does not apply Simon pickups to another character', () => {
    const state = createTestState('mario');
    applyPickupToHero(state, 'UPG_axe');
    expect(state.player.unlockedWeapons).not.toContain('axe');
    expect(state.player.survivalObtainedUpgrades).not.toContain('UPG_axe');
  });
});


describe('source Classic power-up bundles', () => {
  const classic = { ...DEFAULT_SETTINGS, classicUpgrades: false, powerupMode: 'classic' as const };

  it('grants Link the default Bomb and Blue Ring from Mushroom', () => {
    const state = createTestState('link');
    state.settingsSnapshot = classic;
    applyPickupToHero(state, 'mushroom', false);
    expect(state.player.upgrades).toEqual(expect.arrayContaining(['UPG_blueRing', 'blueRing', 'UPG_bomb', 'bomb']));
    expect(state.player.unlockedWeapons).toContain('bomb');
    expect(state.player.subWeapon).toBe('bomb');
  });

  it('grants Link Red Ring, Magic Boomerang, Magic Sword, Bomb Bag and Quiver from Fire Flower', () => {
    const state = createTestState('link');
    state.settingsSnapshot = classic;
    state.player.subWeapon = 'bomb';
    applyPickupToHero(state, 'fireFlower', false);
    expect(state.player.upgrades).toEqual(expect.arrayContaining([
      'UPG_redRing', 'redRing', 'UPG_magicBoomerang', 'magicBoomerang',
      'UPG_magicSword', 'magicSword', 'UPG_bombBag', 'bombBag', 'UPG_quiver', 'quiver',
    ]));
    expect(state.player.linkBombAmmoMax).toBe(40);
    expect(state.player.linkArrowAmmoMax).toBe(40);
    expect(state.player.subWeapon).toBe('bomb');
  });

  it('grants Samus Long Beam and Missile from Mushroom, then configured Beam, Screw Attack and Missile Expansion from Fire Flower', () => {
    const state = createTestState('samus');
    state.settingsSnapshot = classic;
    applyPickupToHero(state, 'mushroom', false);
    expect(state.player.upgrades).toEqual(expect.arrayContaining(['UPG_longBeam', 'longBeam', 'UPG_missile', 'missile']));
    expect(state.player.unlockedWeapons).toContain('missile');

    applyPickupToHero(state, 'fireFlower', false);
    expect(state.player.upgrades).toEqual(expect.arrayContaining([
      'waveBeam', 'UPG_screwAttack', 'screwAttack', 'UPG_missileExpansion', 'missileExpansion',
    ]));
    expect(state.player.upgrades).not.toContain('iceBeam');
    expect(state.player.samusMissileAmmoMax).toBe(99);
    expect(state.player.subWeapon).toBe('missile');
  });

  it('resolves Samus Classic Fire Flower to the configured Ice Beam and replaces Wave Beam', () => {
    const state = createTestState('samus');
    state.settingsSnapshot = { ...classic, samusWeapon: 'ice_beam' };
    applyPickupToHero(state, 'fireFlower', false);
    expect(state.player.upgrades).toContain('UPG_iceBeam');
    expect(state.player.upgrades).toContain('iceBeam');
    expect(state.player.upgrades).not.toContain('UPG_waveBeam');
    expect(state.player.upgrades).not.toContain('waveBeam');
  });

  it('grants Simon Whip Level 2 and Double from Mushroom, then Whip Level 3 and Triple from Fire Flower', () => {
    const state = createTestState('simon');
    state.settingsSnapshot = classic;
    const initialWeapon = state.player.subWeapon;
    applyPickupToHero(state, 'mushroom', false);
    expect(state.player.upgrades).toContain('UPG_whipLevel2');
    expect(state.player.upgrades).toContain('UPG_double');
    expect(state.player.upgrades).not.toContain('UPG_whipLevel3');
    expect(state.player.subWeapon).toBe(initialWeapon);

    applyPickupToHero(state, 'fireFlower', false);
    expect(state.player.upgrades).toContain('UPG_whipLevel3');
    expect(state.player.upgrades).toContain('UPG_triple');
    expect(state.player.upgrades).not.toContain('UPG_double');
    expect(state.player.subWeapon).toBe(initialWeapon);
  });

  it.each([["super_arm","super_arm","UPG_superArm"],["metal_blade","metal_blade","UPG_metalBlade"],["hard_knuckle","hard_knuckle","UPG_hardKnuckle"],["pharaoh_shot","pharaoh_shot","UPG_pharaohShot"],["charge_kick","charge_kick","UPG_chargeKick"],["flame_blast","flame_blast","UPG_flameBlast"],["magma_bazooka","magma_bazooka","UPG_magmaBazooka"],["water_shield","water_shield","UPG_waterShield"],["screw_crusher","screw_crusher","UPG_screwCrusher"]] as const)('megaman Classic Fire Flower selects %s', (choice, weapon, pickup) => {
    const state = createTestState('megaman');
    state.settingsSnapshot = { ...classic, megaManWeapon: choice };
    applyPickupToHero(state, 'fireFlower', false);
    expect(state.player.upgrades).toContain(pickup);
    expect(state.player.unlockedWeapons).toContain(weapon);
    expect(state.player.subWeapon).toBe(weapon);
  });

  it.each([["super_arm","super_arm","UPG_superArm"],["metal_blade","metal_blade","UPG_metalBlade"],["hard_knuckle","hard_knuckle","UPG_hardKnuckle"],["pharaoh_shot","pharaoh_shot","UPG_pharaohShot"],["charge_kick","charge_kick","UPG_chargeKick"],["flame_blast","flame_blast","UPG_flameBlast"],["magma_bazooka","magma_bazooka","UPG_magmaBazooka"],["water_shield","water_shield","UPG_waterShield"],["screw_crusher","screw_crusher","UPG_screwCrusher"]] as const)('bass Classic Fire Flower selects %s', (choice, weapon, pickup) => {
    const state = createTestState('bass');
    state.settingsSnapshot = { ...classic, bassWeapon: choice };
    applyPickupToHero(state, 'fireFlower', false);
    expect(state.player.upgrades).toContain(pickup);
    expect(state.player.unlockedWeapons).toContain(weapon);
    expect(state.player.subWeapon).toBe(weapon);
  });

  it('grants Charge Shot to Mega Man and Bass from Classic Mushroom', () => {
    for (const character of ['megaman', 'bass'] as const) {
      const state = createTestState(character);
      state.settingsSnapshot = classic;
      applyPickupToHero(state, 'mushroom', false);
      expect(state.player.upgrades).toEqual(expect.arrayContaining(['UPG_chargeShot', 'chargeShot']));
    }
  });

  it('grants Bill the source default Machine Gun and Spread weapons in Classic', () => {
    const state = createTestState('bill');
    state.settingsSnapshot = classic;
    applyPickupToHero(state, 'mushroom', false);
    expect(state.player.upgrades).toContain('UPG_machine');
    expect(state.player.subWeapon).toBe('machine_gun');
    applyPickupToHero(state, 'fireFlower', false);
    expect(state.player.upgrades).toContain('UPG_spread');
    expect(state.player.subWeapon).toBe('spread_gun');
    expect(state.player.upgrades).not.toContain('UPG_laser');
  });

  it('grants Sophia the exact Classic Mushroom and Fire Flower bundles', () => {
    const state = createTestState('sophia');
    state.settingsSnapshot = classic;
    applyPickupToHero(state, 'mushroom', false);
    expect(state.player.upgrades).toEqual(expect.arrayContaining(['UPG_hyper', 'UPG_hover']));
    expect(state.player.upgrades).not.toContain('UPG_crusher');

    applyPickupToHero(state, 'fireFlower', false);
    expect(state.player.upgrades).toEqual(expect.arrayContaining([
      'UPG_crusher', 'UPG_wallClimb', 'UPG_ceilingClimb',
    ]));
    expect(state.player.unlockedWeapons).toContain('sophia_missile');
    expect(state.player.subWeapon).toBe('sophia_missile');
  });

  it('grants only each source Modern Mushroom tier, not Classic-only additions', () => {
    const link = createTestState('link');
    applyPickupToHero(link, 'mushroom', false);
    expect(link.player.upgrades).toContain('UPG_blueRing');
    expect(link.player.upgrades).not.toContain('UPG_bomb');

    const samus = createTestState('samus');
    applyPickupToHero(samus, 'mushroom', false);
    expect(samus.player.upgrades).toContain('UPG_longBeam');
    expect(samus.player.upgrades).not.toContain('UPG_missile');

    const simon = createTestState('simon');
    applyPickupToHero(simon, 'mushroom', false);
    expect(simon.player.upgrades).toContain('UPG_whipLevel2');
    expect(simon.player.upgrades).not.toContain('UPG_double');

    const bass = createTestState('bass');
    applyPickupToHero(bass, 'mushroom', false);
    expect(bass.player.upgrades).not.toContain('UPG_chargeShot');
  });

  it('raises Bass Buster concurrency from three to four after Mushroom', () => {
    const state = createTestState('bass');
    const fire = () => {
      state.player.attackCooldown = 0;
      handlePlayerCombat(state, emptyInput({ attack: true }), emptyInput(), 1 / 60);
    };
    fire();
    fire();
    fire();
    expect(state.projectiles.filter(projectile => projectile.kind === 'bass_buster')).toHaveLength(3);
    fire();
    expect(state.projectiles.filter(projectile => projectile.kind === 'bass_buster')).toHaveLength(3);

    applyPickupToHero(state, 'mushroom', false);
    fire();
    expect(state.projectiles.filter(projectile => projectile.kind === 'bass_buster')).toHaveLength(4);
  });

  it('does not leak Classic-only bonus tiers into Modern bundles', () => {
    const state = createTestState('sophia');
    state.settingsSnapshot = { ...DEFAULT_SETTINGS, classicUpgrades: false, powerupMode: 'modern' };
    applyPickupToHero(state, 'mushroom', false);
    expect(state.player.upgrades).toContain('hyper');
    expect(state.player.upgrades).toContain('UPG_hyper');
    expect(state.player.upgrades).not.toContain('UPG_hover');
  });
});

describe('Ryu Classic power-up bundles', () => {
  it('grants Sword Extension from Classic Mushroom, not the separate Jump Slash tier', () => {
    const state = createTestState('ryu');
    state.settingsSnapshot = { ...DEFAULT_SETTINGS, classicUpgrades: false, powerupMode: 'classic' };
    applyPickupToHero(state, 'mushroom', false);
    expect(state.player.upgrades).toContain('UPG_swordExtension');
    expect(state.player.upgrades).toContain('swordExtension');
    expect(state.player.upgrades).not.toContain('UPG_jumpSlash');
    expect(state.player.upgrades).not.toContain('jumpSlash');
  });

  it('grants Scroll from Classic Fire Flower without changing Ryu weapon selection', () => {
    const state = createTestState('ryu');
    state.settingsSnapshot = { ...DEFAULT_SETTINGS, classicUpgrades: false, powerupMode: 'classic' };
    state.player.subWeapon = 'shuriken';
    applyPickupToHero(state, 'fireFlower', false);
    expect(state.player.upgrades).toContain('UPG_scroll');
    expect(state.player.upgrades).toContain('scroll');
    expect(state.player.ryuNinjitsuAmmoMax).toBe(200);
    expect(state.player.subWeapon).toBe('shuriken');
    expect(state.player.unlockedWeapons).not.toContain('fire_wheel');
    expect(state.player.unlockedWeapons).not.toContain('windmill_shuriken');
  });

  it('does not grant a Survival tier upgrade from Modern Mushroom', () => {
    const state = createTestState('ryu');
    applyPickupToHero(state, 'mushroom', false);
    expect(state.player.upgrades).not.toContain('UPG_swordExtension');
    expect(state.player.upgrades).not.toContain('UPG_jumpSlash');
  });
});

describe('Simon source projectile launch physics', () => {
  it.each([
    { weapon: 'dagger', kind: 'dagger', vx: 500, vy: 0, gravityScale: 0 },
    { weapon: 'axe', kind: 'simon_axe', vx: 250, vy: -560, gravityScale: 1.25 },
    { weapon: 'cross', kind: 'simon_cross', vx: 200, vy: 0, gravityScale: 0 },
    { weapon: 'holy_water', kind: 'holy_water', vx: 250, vy: -100, gravityScale: 1 },
  ] as const)('uses source launch constants for $weapon', ({ weapon, kind, vx, vy, gravityScale }) => {
    const state = createTestState('simon');
    state.player.subWeapon = weapon;
    state.player.simonHearts = 99;
    handlePlayerCombat(state, emptyInput({ run: true }), emptyInput(), 1 / 60);
    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0]).toMatchObject({
      kind, x: state.player.x + 22, y: state.player.y - 50,
      vx, vy, gravityScale,
    });
  });

  it('uses the crouching Simon throw origin', () => {
    const state = createTestState('simon');
    state.player.subWeapon = 'dagger';
    state.player.crouching = true;
    state.player.simonHearts = 99;
    handlePlayerCombat(state, emptyInput({ run: true }), emptyInput(), 1 / 60);
    expect(state.projectiles[0]).toMatchObject({ x: state.player.x + 22, y: state.player.y - 30 });
  });

  it('caps Simon Axe downward speed at the source 900 px/s limit', () => {
    const state = createTestState('simon');
    state.projectiles.push({
      id: 'axe-cap', owner: 'player', kind: 'simon_axe', attackId: 'simon_axe',
      x: 200, y: 200, vx: 250, vy: 890, width: 24, height: 24, damage: 3,
      facing: 1, age: 0, maxAge: 1.8, bounces: 0, gravityScale: 1.25,
      properties: ['pierce_always'], pierceStrength: 0,
    });
    updateProjectiles(state, 1 / 60);
    expect(state.projectiles[0]?.vy).toBe(900);
  });
});


describe('Classic damage upgrade loss', () => {
  function classicState(character: CharacterId, response: 'instant_death' | 'lose_everything' | 'lose_current' = 'lose_current') {
    const state = createTestState(character, 20, 15, 2);
    state.settingsSnapshot = { ...DEFAULT_SETTINGS, powerupMode: 'classic', classicDamageResponse: response };
    state.player.hp = character === 'link' || character === 'samus' || character === 'sophia' ? 3 : 1;
    return state;
  }

  it('loses Link Fire Flower upgrades but keeps Mushroom upgrades with Previous State', () => {
    const state = classicState('link');
    state.player.upgrades = [
      'UPG_blueRing', 'blueRing', 'UPG_redRing', 'redRing',
      'UPG_magicBoomerang', 'magicBoomerang', 'UPG_magicSword', 'magicSword',
      'UPG_bomb', 'bomb',
    ];
    damagePlayer(state);

    expect(state.player.powerTier).toBe(1);
    expect(state.player.upgrades).toContain('UPG_blueRing');
    expect(state.player.upgrades).toContain('UPG_bomb');
    expect(state.player.upgrades).not.toContain('UPG_redRing');
    expect(state.player.upgrades).not.toContain('magicBoomerang');
    expect(state.player.upgrades).not.toContain('magicSword');
  });

  it('loses both Link Classic upgrade groups with Lose Everything', () => {
    const state = classicState('link', 'lose_everything');
    state.player.upgrades = [
      'UPG_blueRing', 'blueRing', 'UPG_redRing', 'redRing',
      'UPG_magicBoomerang', 'magicBoomerang', 'UPG_bomb', 'bomb',
    ];
    damagePlayer(state);

    expect(state.player.powerTier).toBe(0);
    expect(state.player.upgrades).not.toContain('UPG_blueRing');
    expect(state.player.upgrades).not.toContain('UPG_redRing');
    expect(state.player.upgrades).not.toContain('magicBoomerang');
    expect(state.player.upgrades).toContain('UPG_bomb');
  });

  it('removes the configured Samus beam and Screw Attack, but keeps missile capacity', () => {
    const state = classicState('samus');
    state.settingsSnapshot = { ...state.settingsSnapshot!, samusWeapon: 'ice_beam' };
    state.player.upgrades = [
      'UPG_iceBeam', 'iceBeam', 'UPG_screwAttack', 'screwAttack',
      'UPG_missileExpansion', 'missileExpansion',
    ];
    damagePlayer(state);

    expect(state.player.powerTier).toBe(1);
    expect(state.player.upgrades).not.toContain('UPG_iceBeam');
    expect(state.player.upgrades).not.toContain('screwAttack');
    expect(state.player.upgrades).toContain('UPG_missileExpansion');
  });

  it('downgrades Simon Triple to Double when only the Fire Flower is lost', () => {
    const state = classicState('simon');
    state.player.upgrades = [
      'UPG_whipLevel2', 'whipLevel2', 'UPG_double',
      'UPG_whipLevel3', 'whipLevel3', 'UPG_triple',
    ];
    state.player.doubleShotLevel = 3;
    damagePlayer(state);

    expect(state.player.powerTier).toBe(1);
    expect(state.player.upgrades).toContain('UPG_whipLevel2');
    expect(state.player.upgrades).toContain('UPG_double');
    expect(state.player.upgrades).not.toContain('UPG_whipLevel3');
    expect(state.player.upgrades).not.toContain('UPG_triple');
    expect(state.player.doubleShotLevel).toBe(2);
  });

  it('removes the configured Mega Man secondary weapon and selection on Classic damage', () => {
    const state = classicState('megaman');
    state.settingsSnapshot = { ...state.settingsSnapshot!, megaManWeapon: 'metal_blade' };
    state.player.subWeapon = 'metal_blade';
    state.player.unlockedWeapons.push('metal_blade');
    state.player.upgrades = ['UPG_metalBlade', 'metalBlade'];
    state.player.megaManPrimaryEnergyWeapon = 'metalBlade';

    damagePlayer(state);

    expect(state.player.powerTier).toBe(1);
    expect(state.player.upgrades).not.toContain('UPG_metalBlade');
    expect(state.player.unlockedWeapons).not.toContain('metal_blade');
    expect(state.player.subWeapon).toBe('none');
    expect(state.player.megaManPrimaryEnergyWeapon).toBeUndefined();
  });

  it('removes Ryu Sword Extension on Mushroom loss but retains the source-protected Scroll', () => {
    const state = classicState('ryu');
    state.player.powerTier = 1;
    state.player.upgrades = ['UPG_swordExtension', 'swordExtension', 'UPG_scroll', 'scroll'];
    damagePlayer(state);
    expect(state.player.powerTier).toBe(0);
    expect(state.player.upgrades).not.toContain('UPG_swordExtension');
    expect(state.player.upgrades).toContain('UPG_scroll');
  });

  it('removes Sophia Fire Flower movement upgrades while retaining its configured missile', () => {
    const state = classicState('sophia');
    state.player.upgrades = [
      'UPG_hyper', 'UPG_hover', 'UPG_crusher', 'crusher', 'UPG_wallClimb', 'UPG_ceilingClimb',
    ];
    state.player.subWeapon = 'homing_missile';
    state.player.unlockedWeapons.push('homing_missile');
    damagePlayer(state);
    expect(state.player.powerTier).toBe(1);
    expect(state.player.upgrades).toContain('UPG_hyper');
    expect(state.player.upgrades).toContain('UPG_hover');
    expect(state.player.upgrades).not.toContain('UPG_crusher');
    expect(state.player.upgrades).not.toContain('UPG_wallClimb');
    expect(state.player.upgrades).not.toContain('UPG_ceilingClimb');
    expect(state.player.subWeapon).toBe('homing_missile');
  });

  it('removes Mega Man Charge Shot when Classic damage loses the Mushroom tier', () => {
    const state = classicState('megaman');
    state.player.powerTier = 1;
    state.player.upgrades = ['UPG_chargeShot', 'chargeShot'];
    damagePlayer(state);
    expect(state.player.powerTier).toBe(0);
    expect(state.player.upgrades).not.toContain('UPG_chargeShot');
    expect(state.player.upgrades).not.toContain('chargeShot');
  });

  it('removes Bass configured Classic Fire Flower weapon', () => {
    const state = classicState('bass');
    state.settingsSnapshot = { ...state.settingsSnapshot!, bassWeapon: 'water_shield' };
    state.player.subWeapon = 'water_shield';
    state.player.unlockedWeapons.push('water_shield');
    state.player.upgrades = ['UPG_waterShield', 'waterShield'];
    damagePlayer(state);
    expect(state.player.powerTier).toBe(1);
    expect(state.player.upgrades).not.toContain('UPG_waterShield');
    expect(state.player.unlockedWeapons).not.toContain('water_shield');
    expect(state.player.subWeapon).toBe('none');
  });

  it('requires the source Mushroom power state before Link can survive Classic damage', () => {
    const state = classicState('link');
    state.player.powerTier = 0;
    damagePlayer(state);
    expect(state.player.dead).toBe(true);
  });

  it('honors Instant Death even when the character has Classic power-ups', () => {
    const state = classicState('mario', 'instant_death');
    damagePlayer(state);
    expect(state.player.dead).toBe(true);
    expect(state.player.powerTier).toBe(2);
  });

  it('preserves Bill source behavior: Classic damage is fatal because he cannot get a Mushroom', () => {
    const state = classicState('bill');
    damagePlayer(state);
    expect(state.player.dead).toBe(true);
  });
});


describe('Mega Man weapon energy refill freeze', () => {
  it('advances the refill timer while freezing gameplay and scenery', () => {
    const state = createTestState('megaman');
    const elapsedBefore = state.elapsedTime;
    const playerXBefore = state.player.x;
    state.player.megaManWeaponEnergy.metalBlade = 100;
    state.player.megaManEnergyRefillWeapon = 'metalBlade';
    state.player.megaManEnergyRefillTicksRemaining = 2;
    state.player.megaManEnergyRefillTimer = 0.05;

    updateGameState(state, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);
    expect(state.player.megaManWeaponEnergy.metalBlade).toBe(104);
    expect(state.elapsedTime).toBe(elapsedBefore);
    expect(state.player.x).toBe(playerXBefore);
    expect(state.player.megaManEnergyRefillWeapon).toBe('metalBlade');

    updateGameState(state, emptyInput(), emptyInput(), 0.05, NOOP_CALLBACKS);
    expect(state.player.megaManWeaponEnergy.metalBlade).toBe(108);
    expect(state.elapsedTime).toBeCloseTo(elapsedBefore + 0.05);
    expect(state.player.megaManEnergyRefillWeapon).toBeUndefined();
  });
});


describe('Mega Man source charge-shot timing', () => {
  function releaseCharge(duration: number, skinNum = 0, onGround = true, facing: 1 | -1 = 1) {
    const state = createTestState('megaman');
    state.player.skinNum = skinNum;
    state.player.onGround = onGround;
    state.player.facing = facing;
    state.player.upgrades.push('chargeShot');
    const held = emptyInput({ attack: true });
    handlePlayerCombat(state, held, emptyInput(), 0);
    state.projectiles = [];
    handlePlayerCombat(state, held, held, duration);
    handlePlayerCombat(state, emptyInput(), held, 0);
    return state;
  }

  it('does not create a charged projectile before the 800ms weak-charge boundary', () => {
    const state = releaseCharge(0.799);
    expect(state.projectiles.filter(projectile => projectile.kind.startsWith('mega_charge'))).toHaveLength(0);
  });

  it('fires the weak charge from 800ms until full charge at 1450ms', () => {
    const weak = releaseCharge(0.8);
    const shot = weak.projectiles.find(projectile => projectile.kind === 'mega_charge_weak');
    expect(shot).toMatchObject({
      attackId: 'megaman_weak_charge_shot',
      vx: 450,
      damage: 2,
    });

    const full = releaseCharge(1.449);
    expect(full.projectiles.some(projectile => projectile.kind === 'mega_charge_weak')).toBe(true);
    expect(full.projectiles.some(projectile => projectile.kind === 'mega_charge')).toBe(false);
  });

  it('uses the original muzzle origin and skin-specific vertical offsets', () => {
    const standardGround = releaseCharge(0.8);
    const standardShot = standardGround.projectiles.find(projectile => projectile.kind === 'mega_charge_weak');
    expect(standardShot?.x).toBe(standardGround.player.x + 38);
    expect(standardShot?.y).toBe(standardGround.player.y - 26);

    const standardAir = releaseCharge(0.8, 0, false);
    const airShot = standardAir.projectiles.find(projectile => projectile.kind === 'mega_charge_weak');
    expect(airShot?.y).toBe(standardAir.player.y - 34);

    const protoMan = releaseCharge(0.8, 3);
    const protoShot = protoMan.projectiles.find(projectile => projectile.kind === 'mega_charge_weak');
    expect(protoShot?.y).toBe(protoMan.player.y - 19);

    const rokko = releaseCharge(0.8, 11);
    const rokkoShot = rokko.projectiles.find(projectile => projectile.kind === 'mega_charge_weak');
    expect(rokkoShot?.y).toBe(rokko.player.y - 22);
  });

  it('uses the SWF HRect dimensions and mirrors its origin offset with projectile facing', () => {
    const weak = releaseCharge(0.8);
    const weakShot = weak.projectiles.find(projectile => projectile.kind === 'mega_charge_weak');
    expect(weakShot).toMatchObject({
      hitboxWidth: 18.00048828125,
      hitboxHeight: 15.00048828125,
      hitboxOffsetX: -0.999755859375,
      hitboxOffsetY: 0.000244140625,
    });

    const weakLeft = releaseCharge(0.8, 0, true, -1);
    expect(weakLeft.projectiles.find(projectile => projectile.kind === 'mega_charge_weak')?.hitboxOffsetX)
      .toBe(0.999755859375);

    const strong = releaseCharge(1.45);
    expect(strong.projectiles.find(projectile => projectile.kind === 'mega_charge')).toMatchObject({
      hitboxWidth: 30.00146484375,
      hitboxHeight: 25.0009765625,
      hitboxOffsetX: -1.999267578125,
      hitboxOffsetY: 0.00048828125,
    });
  });

  it('uses the offset HRect for a contact that the MovieClip origin box would miss', () => {
    const state = createTestState('megaman');
    const enemy = makeEnemy('goomba', 0, 410);
    enemy.hp = 10;
    enemy.x = 180 - 1 - 18.00048828125 / 2 - enemy.width / 2 + 0.5;
    state.enemies.push(enemy);
    state.projectiles.push({
      id: 'megaman-weak-hrect-offset-contact',
      owner: 'player',
      kind: 'mega_charge_weak',
      attackId: 'megaman_weak_charge_shot',
      x: 180,
      y: 400,
      vx: 0,
      vy: 0,
      width: 34,
      height: 26,
      hitboxWidth: 18.00048828125,
      hitboxHeight: 15.00048828125,
      hitboxOffsetX: -1,
      hitboxOffsetY: 0,
      damage: 2,
      facing: 1,
      age: 0,
      maxAge: 1.3,
      bounces: 0,
      gravityScale: 0,
      properties: [],
    });

    updateProjectiles(state, 0);

    expect(enemy.hp).toBe(8);
    expect(state.projectiles).toHaveLength(0);
  });

  it('applies source passthrough and Ice Man freeze properties only to the matching variants', () => {
    const normalFull = releaseCharge(1.45);
    expect(normalFull.projectiles.find(projectile => projectile.kind === 'mega_charge')?.properties)
      .toEqual(['pierce_on_defeat']);

    const cutManFull = releaseCharge(1.45, 13);
    expect(cutManFull.projectiles.find(projectile => projectile.kind === 'mega_charge')?.properties)
      .toEqual(['pierce_always']);

    const iceManFull = releaseCharge(1.45, 14);
    expect(iceManFull.projectiles.find(projectile => projectile.kind === 'mega_charge'))
      .toMatchObject({ properties: ['pierce_on_defeat', 'freeze'], freezeDuration: 2 });
  });

  it('lets Ice Man full charge freeze and damage the same enemy for the source 2s duration', () => {
    const state = createTestState('megaman');
    const enemy = makeEnemy('goomba', 220, 420);
    enemy.hp = 10;
    const initialHp = enemy.hp;
    state.enemies.push(enemy);

    damageEnemy(state, enemy, 3, ['freeze'], 180, 'other', 0, 'megaman_charge_shot', 2);

    expect(enemy.hp).toBe(initialHp - 3);
    expect(enemy.state).toBe('frozen');
    expect(enemy.frozenTimer).toBe(2);
  });

  it('continues a full charge through a defeated enemy but consumes it on a surviving enemy', () => {
    const state = createTestState('megaman');
    const projectileY = 400;
    const first = makeEnemy('goomba', 180, 410);
    const second = makeEnemy('goomba', 180, 410);
    first.hp = 1;
    second.hp = 10;
    state.enemies.push(first, second);
    state.projectiles.push({
      id: 'megaman-pierce-on-defeat-test',
      owner: 'player',
      kind: 'mega_charge',
      attackId: 'megaman_charge_shot',
      x: 180,
      y: projectileY,
      vx: 0,
      vy: 0,
      width: 34,
      height: 26,
      damage: 3,
      facing: 1,
      age: 0,
      maxAge: 1.3,
      bounces: 0,
      gravityScale: 0,
      properties: ['pierce_on_defeat'],
    });

    updateProjectiles(state, 1 / 60);

    expect(first.hp).toBeLessThanOrEqual(0);
    expect(second.hp).toBe(7);
    expect(state.projectiles).toHaveLength(0);
  });

  it('fires the full charge only after the 1450ms source timer sequence', () => {
    const state = releaseCharge(1.45);
    expect(state.projectiles.find(projectile => projectile.kind === 'mega_charge')).toMatchObject({
      attackId: 'megaman_charge_shot',
      vx: 450,
      damage: 3,
    });
  });
});


describe('Mega Man / Bass airborne Super Arm throw pose lifecycle', () => {
  it('keeps the airborne throw pose after the timer and clears it on landing', () => {
    const state = createTestState('megaman');
    const player = state.player;
    player.onGround = false;
    player.y = 200;
    player.vy = 0;
    player.superArmThrowTimer = 0.1;

    updatePlayerPhysics(state, emptyInput(), 1 / 60);
    expect(player.superArmAirThrowPose).toBe(true);

    player.onGround = true;
    player.superArmThrowTimer = 0;
    updatePlayerPhysics(state, emptyInput(), 1 / 60);
    expect(player.superArmAirThrowPose).toBeUndefined();
  });
});
