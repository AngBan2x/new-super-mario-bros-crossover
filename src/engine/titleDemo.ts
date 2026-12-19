/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CHAR_META, MAP_SKIN_SETS, SCREEN_WIDTH, TILE_SIZE } from '../data/catalog';
import {
  CharacterId,
  GameSettingsState,
  GameState,
  HeroEntity,
  SubWeaponId,
} from '../types';
import { handlePlayerCombat, updateProjectiles } from './combat';
import { updateEffects } from './effects';
import { updateEnemiesAndHazards } from './enemies';
import { EMPTY_INPUT, InputSnapshot } from './input';
import { createHeroEntity, getHeroDefaultSubWeapon } from './levels';
import { isSolidAt, updatePlayerPhysics } from './physics';

export type TitleSequencerAction =
  | 'pressLftBtn'
  | 'relLftBtn'
  | 'pressRhtBtn'
  | 'relRhtBtn'
  | 'pressUpBtn'
  | 'relUpBtn'
  | 'pressDwnBtn'
  | 'relDwnBtn'
  | 'pressJmpBtn'
  | 'relJmpBtn'
  | 'pressAtkBtn'
  | 'relAtkBtn'
  | 'pressSpcBtn'
  | 'relSpcBtn';

export interface TitleGuestSpec {
  charId: Exclude<CharacterId, 'mario'>;
  startX: number;
  startY: number;
  activateX: number;
  upgrades: readonly string[];
  subWeapon?: SubWeaponId;
  sequence: ReadonlyArray<readonly [number, TitleSequencerAction]>;
}

/**
 * Verbatim AS3 `TitleLevel.STATIC_DATA_DCT` spawn positions, powerups (`TITLE_SCREEN_UPGRADES`),
 * and timed `CharacterSequencer` inputs for the 9 attract-mode guest heroes across `1-1a`.
 */
export const TITLE_GUEST_SPECS: readonly TitleGuestSpec[] = [
  {
    charId: 'bass',
    startX: 1094,
    startY: 416,
    activateX: 1094,
    upgrades: ['UPG_mushroom'],
    sequence: [
      [1500, 'pressRhtBtn'],
      [367, 'pressJmpBtn'],
      [434, 'relJmpBtn'],
      [267, 'pressDwnBtn'],
      [67, 'pressAtkBtn'],
      [800, 'relAtkBtn'],
      [18, 'relRhtBtn'],
      [33, 'relDwnBtn'],
      [316, 'pressLftBtn'],
      [33, 'pressDwnBtn'],
      [67, 'pressJmpBtn'],
      [84, 'relJmpBtn'],
      [20, 'relDwnBtn'],
      [65, 'pressJmpBtn'],
      [817, 'relJmpBtn'],
      [50, 'relLftBtn'],
    ],
  },
  {
    charId: 'bill',
    startX: 4633,
    startY: 416,
    activateX: 4633,
    upgrades: [],
    sequence: [
      [4000, 'pressRhtBtn'],
      [534, 'pressJmpBtn'],
      [347, 'relJmpBtn'],
      [800, 'pressJmpBtn'],
      [152, 'relJmpBtn'],
      [1568, 'pressJmpBtn'],
      [99, 'relJmpBtn'],
      [1400, 'pressDwnBtn'],
      [21, 'relRhtBtn'],
      [450, 'pressAtkBtn'],
      [66, 'relAtkBtn'],
      [86, 'pressAtkBtn'],
      [81, 'relAtkBtn'],
      [84, 'pressAtkBtn'],
      [82, 'relAtkBtn'],
      [86, 'pressAtkBtn'],
      [82, 'relAtkBtn'],
      [85, 'pressAtkBtn'],
      [101, 'relAtkBtn'],
      [80, 'pressAtkBtn'],
      [118, 'relAtkBtn'],
      [81, 'pressAtkBtn'],
      [100, 'relAtkBtn'],
      [87, 'pressAtkBtn'],
      [99, 'relAtkBtn'],
      [367, 'relDwnBtn'],
      [98, 'pressRhtBtn'],
      [184, 'pressUpBtn'],
      [133, 'pressAtkBtn'],
      [66, 'relAtkBtn'],
      [85, 'pressAtkBtn'],
      [101, 'relAtkBtn'],
      [67, 'pressAtkBtn'],
      [14, 'relRhtBtn'],
      [84, 'relAtkBtn'],
      [82, 'pressAtkBtn'],
      [0, 'pressLftBtn'],
      [86, 'relAtkBtn'],
      [48, 'relLftBtn'],
      [34, 'pressAtkBtn'],
      [99, 'relAtkBtn'],
      [0, 'pressLftBtn'],
      [85, 'pressAtkBtn'],
      [82, 'relAtkBtn'],
      [19, 'relLftBtn'],
      [80, 'pressAtkBtn'],
      [86, 'relAtkBtn'],
      [82, 'pressAtkBtn'],
      [99, 'relAtkBtn'],
      [34, 'pressLftBtn'],
      [33, 'pressAtkBtn'],
      [100, 'relAtkBtn'],
      [34, 'relLftBtn'],
      [51, 'pressAtkBtn'],
      [99, 'relAtkBtn'],
      [82, 'pressAtkBtn'],
      [100, 'relAtkBtn'],
      [134, 'pressLftBtn'],
      [66, 'relUpBtn'],
      [401, 'pressJmpBtn'],
      [166, 'relJmpBtn'],
    ],
  },
  {
    charId: 'link',
    startX: 1514,
    startY: 288,
    activateX: 1514,
    upgrades: ['UPG_mushroom'],
    subWeapon: 'boomerang',
    sequence: [
      [1100, 'pressRhtBtn'],
      [31, 'pressJmpBtn'],
      [269, 'relJmpBtn'],
      [252, 'pressDwnBtn'],
      [150, 'relRhtBtn'],
      [900, 'pressRhtBtn'],
      [52, 'relDwnBtn'],
      [182, 'relRhtBtn'],
      [84, 'pressLftBtn'],
      [118, 'pressSpcBtn'],
      [13, 'relLftBtn'],
      [118, 'relSpcBtn'],
      [680, 'pressLftBtn'],
      [200, 'pressJmpBtn'],
      [600, 'relJmpBtn'],
      [567, 'relLftBtn'],
    ],
  },
  {
    charId: 'luigi',
    startX: 2066,
    startY: 416,
    activateX: 2066,
    upgrades: ['UPG_mushroom'],
    sequence: [
      [1500, 'pressJmpBtn'],
      [421, 'relJmpBtn'],
      [512, 'pressLftBtn'],
      [574, 'pressAtkBtn'],
      [257, 'pressJmpBtn'],
      [158, 'relLftBtn'],
      [167, 'pressLftBtn'],
      [374, 'relJmpBtn'],
      [26, 'relLftBtn'],
      [134, 'relAtkBtn'],
    ],
  },
  {
    charId: 'megaman',
    startX: 567,
    startY: 161,
    activateX: 567,
    upgrades: ['UPG_mushroom', 'UPG_chargeShot'],
    sequence: [
      [1, 'pressLftBtn'],
      [665, 'relLftBtn'],
      [49, 'pressRhtBtn'],
      [266, 'relRhtBtn'],
      [300, 'pressAtkBtn'],
      [67, 'relAtkBtn'],
      [81, 'pressAtkBtn'],
      [84, 'relAtkBtn'],
      [234, 'pressAtkBtn'],
      [133, 'pressRhtBtn'],
      [649, 'relRhtBtn'],
      [752, 'pressRhtBtn'],
      [48, 'pressJmpBtn'],
      [133, 'relJmpBtn'],
      [53, 'relAtkBtn'],
      [32, 'relRhtBtn'],
      [335, 'pressLftBtn'],
      [247, 'pressDwnBtn'],
      [52, 'pressJmpBtn'],
      [133, 'relJmpBtn'],
      [66, 'pressJmpBtn'],
      [116, 'relJmpBtn'],
      [84, 'pressJmpBtn'],
      [116, 'relJmpBtn'],
      [66, 'pressJmpBtn'],
      [134, 'relJmpBtn'],
      [45, 'relLftBtn'],
      [0, 'relDwnBtn'],
    ],
  },
  {
    charId: 'ryu',
    startX: 2766,
    startY: 496,
    activateX: 2766,
    upgrades: ['UPG_mushroom', 'UPG_shuriken'],
    subWeapon: 'windmill_shuriken',
    sequence: [
      [1, 'pressLftBtn'],
      [2, 'relLftBtn'],
      [500, 'pressRhtBtn'],
      [73, 'pressJmpBtn'],
      [127, 'relJmpBtn'],
      [1000, 'relRhtBtn'],
      [67, 'pressRhtBtn'],
      [28, 'pressUpBtn'],
      [351, 'relRhtBtn'],
      [0, 'relUpBtn'],
      [900, 'pressSpcBtn'],
      [140, 'relSpcBtn'],
      [860, 'pressSpcBtn'],
      [171, 'relSpcBtn'],
      [649, 'pressLftBtn'],
      [0, 'pressUpBtn'],
      [33, 'pressJmpBtn'],
      [152, 'relJmpBtn'],
      [466, 'pressJmpBtn'],
      [114, 'relJmpBtn'],
      [151, 'relUpBtn'],
      [249, 'relLftBtn'],
    ],
  },
  {
    charId: 'samus',
    startX: 3248,
    startY: 288,
    activateX: 3248,
    upgrades: ['UPG_mushroom', 'UPG_longBeam', 'UPG_morphBall'],
    sequence: [
      [200, 'pressDwnBtn'],
      [128, 'relDwnBtn'],
      [100, 'pressDwnBtn'],
      [133, 'relDwnBtn'],
      [67, 'pressAtkBtn'],
      [133, 'relAtkBtn'],
      [34, 'pressLftBtn'],
      [200, 'pressAtkBtn'],
      [100, 'relLftBtn'],
      [33, 'relAtkBtn'],
      [34, 'pressUpBtn'],
      [100, 'pressRhtBtn'],
      [33, 'relUpBtn'],
      [100, 'relRhtBtn'],
      [134, 'pressJmpBtn'],
      [333, 'pressRhtBtn'],
      [103, 'relJmpBtn'],
      [64, 'relRhtBtn'],
      [505, 'pressRhtBtn'],
      [800, 'pressUpBtn'],
      [230, 'pressAtkBtn'],
      [136, 'relAtkBtn'],
      [466, 'pressAtkBtn'],
      [166, 'relAtkBtn'],
      [535, 'pressAtkBtn'],
      [133, 'relAtkBtn'],
      [382, 'relRhtBtn'],
      [51, 'pressLftBtn'],
      [66, 'relUpBtn'],
      [3000, 'relLftBtn'],
    ],
  },
  {
    charId: 'simon',
    startX: 2154,
    startY: 416,
    activateX: 2154,
    upgrades: ['UPG_mushroom', 'UPG_whipLevel3', 'UPG_axe', 'UPG_doubleShot', 'UPG_tripleShot'],
    subWeapon: 'axe',
    sequence: [
      [2500, 'pressRhtBtn'],
      [244, 'pressJmpBtn'],
      [123, 'relJmpBtn'],
      [809, 'pressJmpBtn'],
      [99, 'relJmpBtn'],
      [168, 'pressAtkBtn'],
      [167, 'relAtkBtn'],
      [100, 'relRhtBtn'],
      [534, 'pressSpcBtn'],
      [133, 'relSpcBtn'],
      [559, 'pressSpcBtn'],
      [174, 'relSpcBtn'],
      [693, 'pressSpcBtn'],
      [174, 'relSpcBtn'],
      [1428, 'pressLftBtn'],
      [734, 'pressJmpBtn'],
      [105, 'relJmpBtn'],
      [595, 'relLftBtn'],
    ],
  },
  {
    charId: 'sophia',
    startX: 3808,
    startY: 416,
    activateX: 3808,
    upgrades: ['UPG_mushroom', 'UPG_hyper', 'UPG_wallClimb', 'UPG_ceilingClimb'],
    sequence: [
      [1200, 'pressAtkBtn'],
      [81, 'relAtkBtn'],
      [85, 'pressAtkBtn'],
      [82, 'relAtkBtn'],
      [85, 'pressAtkBtn'],
      [81, 'relAtkBtn'],
      [86, 'pressAtkBtn'],
      [101, 'relAtkBtn'],
      [99, 'pressAtkBtn'],
      [99, 'relAtkBtn'],
      [66, 'pressAtkBtn'],
      [101, 'relAtkBtn'],
      [48, 'pressAtkBtn'],
      [101, 'relAtkBtn'],
      [66, 'pressAtkBtn'],
      [53, 'pressRhtBtn'],
      [47, 'relAtkBtn'],
      [651, 'pressAtkBtn'],
      [84, 'relAtkBtn'],
      [66, 'pressAtkBtn'],
      [84, 'relAtkBtn'],
      [66, 'pressAtkBtn'],
      [84, 'relAtkBtn'],
      [84, 'pressAtkBtn'],
      [82, 'relAtkBtn'],
      [67, 'pressAtkBtn'],
      [84, 'relAtkBtn'],
      [67, 'pressAtkBtn'],
      [83, 'relAtkBtn'],
      [250, 'pressJmpBtn'],
      [283, 'relJmpBtn'],
      [216, 'pressUpBtn'],
      [101, 'relRhtBtn'],
      [167, 'pressLftBtn'],
      [184, 'relUpBtn'],
      [50, 'relLftBtn'],
      [199, 'pressJmpBtn'],
      [251, 'pressLftBtn'],
      [50, 'relJmpBtn'],
      [99, 'relLftBtn'],
      [234, 'pressRhtBtn'],
      [167, 'relRhtBtn'],
      [115, 'pressLftBtn'],
      [433, 'pressJmpBtn'],
      [967, 'relJmpBtn'],
      [320, 'relLftBtn'],
    ],
  },
];

export interface CharacterSequencerRuntime {
  events: ReadonlyArray<readonly [number, TitleSequencerAction]>;
  cursor: number;
  elapsedMs: number;
  input: InputSnapshot;
  prevInput: InputSnapshot;
  finished: boolean;
}

export interface TitleGuestRuntime {
  spec: TitleGuestSpec;
  hero: HeroEntity;
  activated: boolean;
  sequencer: CharacterSequencerRuntime;
}

export interface TitleDemoRuntime {
  waitElapsedMs: number;
  marioPrevInput: InputSnapshot;
  guests: TitleGuestRuntime[];
  needsReset: boolean;
}

function applySequencerAction(input: InputSnapshot, action: TitleSequencerAction): void {
  switch (action) {
    case 'pressLftBtn':
      input.left = true;
      break;
    case 'relLftBtn':
      input.left = false;
      break;
    case 'pressRhtBtn':
      input.right = true;
      break;
    case 'relRhtBtn':
      input.right = false;
      break;
    case 'pressUpBtn':
      input.up = true;
      break;
    case 'relUpBtn':
      input.up = false;
      break;
    case 'pressDwnBtn':
      input.down = true;
      break;
    case 'relDwnBtn':
      input.down = false;
      break;
    case 'pressJmpBtn':
      input.jump = true;
      break;
    case 'relJmpBtn':
      input.jump = false;
      break;
    case 'pressAtkBtn':
      input.attack = true;
      break;
    case 'relAtkBtn':
      input.attack = false;
      break;
    case 'pressSpcBtn':
      input.run = true;
      break;
    case 'relSpcBtn':
      input.run = false;
      break;
  }
}

export function createCharacterSequencer(
  events: ReadonlyArray<readonly [number, TitleSequencerAction]>
): CharacterSequencerRuntime {
  return {
    events,
    cursor: 0,
    elapsedMs: 0,
    input: { ...EMPTY_INPUT },
    prevInput: { ...EMPTY_INPUT },
    finished: events.length === 0,
  };
}

export function stepCharacterSequencer(
  seq: CharacterSequencerRuntime,
  dtMs: number
): InputSnapshot {
  seq.prevInput = { ...seq.input };
  if (seq.finished || seq.cursor >= seq.events.length) {
    seq.finished = true;
    return seq.input;
  }

  seq.elapsedMs += dtMs;
  while (seq.cursor < seq.events.length) {
    const [delayMs, action] = seq.events[seq.cursor];
    if (seq.elapsedMs < delayMs) break;
    seq.elapsedMs -= delayMs;
    applySequencerAction(seq.input, action);
    seq.cursor += 1;
  }

  if (seq.cursor >= seq.events.length) {
    seq.finished = true;
  }
  return seq.input;
}

/**
 * AS3 `TitleLevel.setCorrectCharSkin()` skin adaptation for lead Mario and guest heroes
 * against the active `mapSkin` theme.
 */
export function resolveTitleCharSkin(
  charId: CharacterId,
  settings: GameSettingsState
): number {
  const ms = settings.disableSkins ? 0 : settings.mapSkin;
  // Exact BmdInfo.SKIN_NUM_* -> Character skin mapping from TitleLevel.as:382-446
  if (ms === 3) {
    // SMB3 NES
    if (charId === 'mario') return 3;
    if (charId === 'luigi') return 3;
  } else if (ms === 4) {
    // SMB3 SNES
    if (charId === 'mario') return 9;
    if (charId === 'luigi') return 7;
  } else if (ms === 10) {
    // SMW SNES
    if (charId === 'mario') return 6;
    if (charId === 'luigi') return 6;
  } else if (ms === 5) {
    // Demon Returns
    if (charId === 'mario') return 4;
  } else if (ms === 8) {
    // Atari
    const atari = CHAR_META[charId].defaultSkins.find((s) =>
      s.name.toLowerCase().includes('atari')
    );
    if (atari) return atari.skinNum;
  } else if (ms === 14) {
    // SMB Special / Sharp X1
    const sp = CHAR_META[charId].defaultSkins.find(
      (s) => s.name.toLowerCase().includes('x1') || s.name.toLowerCase().includes('special')
    );
    if (sp) return sp.skinNum;
  } else if (ms === 12) {
    // SMB2 NES
    if (charId === 'mario') return 7;
    if (charId === 'luigi') return 4;
  } else if (ms === 13) {
    // SMB2 SNES
    if (charId === 'mario') return 8;
    if (charId === 'luigi') return 5;
  }

  // Fallback matches gm.getCurrentMapConsoleType() (ConsoleType: 0=NES, 1=SNES, 2=GB)
  const consoleTag = MAP_SKIN_SETS.find((m) => m.skinNum === ms)?.consoleTag ?? 'NES';
  if (consoleTag === 'GB') {
    const gbSkin = CHAR_META[charId].defaultSkins.find((s) => s.consoleTag === 'GB');
    if (gbSkin) return gbSkin.skinNum;
  } else if (consoleTag === 'SNES') {
    const snesSkin = CHAR_META[charId].defaultSkins.find((s) => s.consoleTag === 'SNES');
    if (snesSkin) return snesSkin.skinNum;
  }
  return 0;
}

function buildTitleGuestHero(
  _basePlayer: HeroEntity,
  spec: TitleGuestSpec,
  settings: GameSettingsState
): HeroEntity {
  const defaultSub = getHeroDefaultSubWeapon(spec.charId);
  const subWeapon = spec.subWeapon ?? defaultSub;
  const hasMushroom = spec.upgrades.includes('UPG_mushroom');
  const skinNum = resolveTitleCharSkin(spec.charId, settings);
  const hero = createHeroEntity(spec.charId, skinNum, spec.startX, spec.startY, {
    powerTier: hasMushroom ? 1 : 0,
    subWeapon,
    unlockedWeapons: spec.subWeapon && spec.subWeapon !== defaultSub ? [defaultSub, spec.subWeapon] : [subWeapon],
    upgrades: [...spec.upgrades],
    viewedUpgrades: [...spec.upgrades],
    ammo: 99,
    maxAmmo: 99,
    doubleShotLevel: spec.upgrades.includes('UPG_tripleShot')
      ? 3
      : spec.upgrades.includes('UPG_doubleShot')
        ? 2
        : 1,
  });
  hero.id = `attract_${spec.charId}`;
  hero.onGround = spec.startY === 416 || spec.startY === 288;
  hero.invulnTimer = 999;
  return hero;
}

export function createTitleDemoRuntime(
  state: GameState,
  settings: GameSettingsState
): TitleDemoRuntime {
  const lead = state.player;
  const marioMeta = CHAR_META.mario;
  lead.type = 'mario';
  lead.powerTier = 0;
  lead.upgrades = [];
  lead.width = marioMeta.baseWidth;
  lead.height = marioMeta.baseHeight;
  lead.skinNum = resolveTitleCharSkin('mario', settings);
  lead.invulnTimer = 999;
  lead.dead = false;
  lead.vx = 0;
  lead.vy = 0;

  const guests: TitleGuestRuntime[] = TITLE_GUEST_SPECS.map((spec) => ({
    spec,
    hero: buildTitleGuestHero(lead, spec, settings),
    activated: false,
    sequencer: createCharacterSequencer(spec.sequence),
  }));

  state.attractHeroes = guests.map((g) => g.hero);

  return {
    waitElapsedMs: 0,
    marioPrevInput: { ...EMPTY_INPUT },
    guests,
    needsReset: false,
  };
}

/**
 * Verbatim AS3 `TitleLevel.checkForJump()` for the lead Mario runner on `1-1a`.
 */
export function checkForTitleMarioJump(state: GameState, p: HeroEntity): boolean {
  if (!(p.onGround || (p.inWater && p.vy >= 0))) return false;

  const col = Math.round(p.x / TILE_SIZE);
  const footRow = Math.floor(p.y / TILE_SIZE);
  const bodyRow = Math.floor((p.y - TILE_SIZE) / TILE_SIZE);

  if (isSolidAt(state, col + 1, bodyRow) || isSolidAt(state, col, bodyRow)) {
    return true;
  }
  const bottomRow = state.rows - 1;
  if (!isSolidAt(state, col - 1, footRow) && !isSolidAt(state, col, bottomRow)) {
    return true;
  }
  if (p.inWater && p.vx === 0) {
    return true;
  }
  return false;
}

export function stepTitleDemoSimulation(
  state: GameState,
  runtime: TitleDemoRuntime,
  settings: GameSettingsState,
  dt: number,
  pausedByMenu: boolean
): void {
  const stepDt = Math.min(dt, 0.04);
  state.elapsedTime += stepDt;

  const p = state.player;
  p.skinNum = resolveTitleCharSkin('mario', settings);
  p.invulnTimer = 999;
  p.dead = false;

  for (const g of runtime.guests) {
    g.hero.skinNum = resolveTitleCharSkin(g.spec.charId, settings);
    g.hero.invulnTimer = 999;
    g.hero.dead = false;
  }

  if (pausedByMenu || p.goalState?.phase === 'done') {
    if (p.goalState?.phase === 'done') {
      runtime.needsReset = true;
    }
    return;
  }

  runtime.waitElapsedMs += stepDt * 1000;
  const marioWaiting = runtime.waitElapsedMs < 5000;

  let marioInput: InputSnapshot = EMPTY_INPUT;
  if (!marioWaiting && !state.flagpole?.triggered && !p.goalState) {
    const jumpNow = !runtime.marioPrevInput.jump && checkForTitleMarioJump(state, p);
    marioInput = {
      ...EMPTY_INPUT,
      right: true,
      jump: jumpNow,
    };
  }

  updatePlayerPhysics(state, marioInput, runtime.marioPrevInput, stepDt, {
    onChangeArea: () => {},
    onLevelClear: () => {
      runtime.needsReset = true;
    },
    onPlayerDeath: () => {
      runtime.needsReset = true;
    },
  });
  runtime.marioPrevInput = { ...marioInput };

  if (marioWaiting) {
    p.vx = 0;
  } else if (!state.flagpole?.triggered && !p.goalState) {
    p.vx = Math.min(p.vx, 110);
  }

  // Activate guest heroes strictly when locStgRht + 20 > activateX (TitleLevel.as:343)
  const locStgRht = state.cameraX + SCREEN_WIDTH;
  for (const g of runtime.guests) {
    if (!g.activated && locStgRht + 20 > g.spec.activateX) {
      g.activated = true;
    }
  }

  // Step active guest heroes via their CharacterSequencer inside real physics + combat
  const leadPlayer = state.player;
  const savedCamX = state.cameraX;
  for (const g of runtime.guests) {
    if (!g.activated || g.sequencer.finished) continue;
    const gInput = stepCharacterSequencer(g.sequencer, stepDt * 1000);
    if (g.sequencer.finished) continue;

    state.player = g.hero;
    updatePlayerPhysics(state, gInput, g.sequencer.prevInput, stepDt, {
      isGuest: true,
      onChangeArea: () => {},
      onLevelClear: () => {},
      onPlayerDeath: () => {},
    });
    handlePlayerCombat(state, gInput, g.sequencer.prevInput, stepDt);
  }
  state.player = leadPlayer;
  state.attractHeroes = runtime.guests
    .filter((g) => !g.sequencer.finished)
    .map((g) => g.hero);

  updateProjectiles(state, stepDt);
  updateEnemiesAndHazards(state, stepDt);
  updateEffects(state, stepDt);

  state.cameraX = Math.max(0, Math.min(state.worldWidth - SCREEN_WIDTH, savedCamX));
  const targetCam = Math.max(0, Math.min(state.worldWidth - SCREEN_WIDTH, leadPlayer.x - 160));
  state.cameraX = targetCam;

  if (leadPlayer.y > state.worldHeight + 16 || leadPlayer.x >= state.worldWidth - 160) {
    runtime.needsReset = true;
  }
}
