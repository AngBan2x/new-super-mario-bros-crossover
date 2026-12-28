/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { createSceneryAnimationClock } from './sceneryAnimation';
import { getSurvivalCharacterUpgradeCatalog } from './survivalUpgradeCatalog';
import { resolveRuntimeEnemyVitals } from './enemyhealth';
import { CHAR_META, SCREEN_HEIGHT, TILE_SIZE, resolveAreaTheme } from '../data/catalog';
import {
  AreaType,
  CampaignId,
  CharacterId,
  Difficulty,
  EnemyEntity,
  EnemyKind,
  FireBarEntity,
  GameSettingsState,
  GameState,
  HeroEntity,
  LavaFireBallEntity,
  MovingPlatform,
  ParsedArea,
  ParsedLevel,
  PickupEntity,
  RyuClassicWeaponId,
  SimonClassicWeaponId,
  PipeWarp,
  SceneryItem,
  SpawnerZone,
  SpringEntity,
  SubWeaponId,
  TeleporterZone,
  TileData,
  VineEntity,
} from '../types';
import {
  getStoredCellColumn,
  resolveGroundAutoTile,
  shouldSpawnWithModifiers,
  tokenToTileKind,
} from './levelData';

let uidCounter = 1;
export function nextUid(prefix = 'ent'): string {
  uidCounter += 1;
  return `${prefix}_${uidCounter}`;
}

export function getHeroDefaultSubWeapon(charId: CharacterId): SubWeaponId {
  // Link, Simon and Ryu start with their source-catalog primary subweapons.
  return charId === 'link' ? 'boomerang'
    : charId === 'simon' ? 'dagger'
      : charId === 'ryu' ? 'shuriken' : 'none';
}

export function createHeroEntity(
  charId: CharacterId,
  skinNum: number,
  x: number,
  y: number,
  prev?: Partial<HeroEntity>,
  powerupMode: GameSettingsState['powerupMode'] = 'modern'
): HeroEntity {
  const meta = CHAR_META[charId];
  const powerTier = prev?.powerTier ?? 0;
  const height = powerTier > 0 ? meta.tallHeight : meta.baseHeight;
  const subWeapon = prev?.subWeapon ?? getHeroDefaultSubWeapon(charId);

  return {
    id: 'player',
    type: charId,
    skinNum,
    x,
    y,
    vx: 0,
    vy: 0,
    width: meta.baseWidth,
    height,
    facing: 1,
    aimX: 1,
    aimY: 0,
    onGround: false,
    inWater: false,
    wingTimer: 0,
    hammerWeaponTimer: 0,
    hammerWeaponFrameTimer: 0.075,
    hammerWeaponPose: 'above',
    crouching: false,
    morphBall: false,
    climbingVine: false,
    wallClinging: false,
    wallSide: 0,
    onPlatform: false,
    jumpsRemaining: charId === 'simon' || charId === 'bass' ? 2 : 1,
    maxJumps: charId === 'simon' || charId === 'bass' ? 2 : 1,
    powerTier,
    hp: charId === 'link' || charId === 'samus' || charId === 'sophia' ? 3 : 1,
    maxHp: 3,
    invulnTimer: 0,
    starTimer: 0,
    attackTimer: 0,
    attackCooldown: 0,
    attackStep: 0,
    shootAnimTimer: 0,
    chargeTimer: 0,
    dashTimer: 0,
    slideTimer: 0,
    hoverFuel: charId === 'sophia' ? 8 : 0,
    maxHoverFuel: charId === 'sophia' ? 8 : 0,
    sophiaHovering: false,
    sophiaHoverEngaged: false,
    sophiaHoverTransitionTimer: 0,
    sophiaHoverExitTimer: 0,
    sophiaViewedUpgrades: prev?.type === charId && prev.sophiaViewedUpgrades ? [...prev.sophiaViewedUpgrades] : [],
    sophiaJumpReleased: true,
    sophiaWheelTimer: 0,
    sophiaBaseBounceTimer: 0,
    sophiaBaseBounceOffsetY: 0,
    sophiaBaseBounceActive: false,
    sophiaLandingBounceTimer: 0,
    sophiaLandingBouncePose: false,
    sophiaTurnTimer: 0,
    sophiaJumpStartTimer: 0,
    sophiaAimUpProgress: 0,
    sophiaAimPoseTimer: 0,
    sophiaHoverDrainTimer: 0.3,
    sophiaHoverRechargeTimer: 2,
    ammo: charId === 'sophia' || charId === 'megaman' || charId === 'bass' ? 0 : charId === 'simon' || charId === 'ryu' ? 25 : charId === 'samus' ? 10 : 28,
    maxAmmo: charId === 'sophia' || charId === 'megaman' || charId === 'bass' ? 0 : 99,
    megaManWeaponEnergy: charId === 'megaman' || charId === 'bass'
      ? {
          superArm: prev?.type === charId ? prev.megaManWeaponEnergy?.superArm ?? 112 : 112,
          metalBlade: prev?.type === charId ? prev.megaManWeaponEnergy?.metalBlade ?? 112 : 112,
          hardKnuckle: prev?.type === charId ? prev.megaManWeaponEnergy?.hardKnuckle ?? 112 : 112,
          pharaohShot: prev?.type === charId ? prev.megaManWeaponEnergy?.pharaohShot ?? 112 : 112,
          chargeKick: prev?.type === charId ? prev.megaManWeaponEnergy?.chargeKick ?? 112 : 112,
          flameBlast: prev?.type === charId ? prev.megaManWeaponEnergy?.flameBlast ?? 112 : 112,
          magmaBazooka: prev?.type === charId ? prev.megaManWeaponEnergy?.magmaBazooka ?? 112 : 112,
          waterShield: prev?.type === charId ? prev.megaManWeaponEnergy?.waterShield ?? 112 : 112,
          screwCrusher: prev?.type === charId ? prev.megaManWeaponEnergy?.screwCrusher ?? 112 : 112,
          ...(charId === 'megaman' ? {
            rushCoil: prev?.type === charId ? prev.megaManWeaponEnergy?.rushCoil ?? 112 : 112,
            rushJet: prev?.type === charId ? prev.megaManWeaponEnergy?.rushJet ?? 112 : 112,
          } : {}),
        }
      : {},
    megaManWeaponEnergyMax: 112,
    attackButtonsSwapped: prev?.type === charId ? prev.attackButtonsSwapped ?? false : false,
    classicSelectElapsed: undefined,
    classicSelectTriggered: false,
    chargeKickSecondaryEnabled: prev?.type === charId ? prev.chargeKickSecondaryEnabled ?? false : false,
    chargeKickGroundHitIds: [],
    megaManPrimaryEnergyWeapon: prev?.type === charId ? prev.megaManPrimaryEnergyWeapon : undefined,
    megaManEnergyRefillWeapon: prev?.type === charId ? prev.megaManEnergyRefillWeapon : undefined,
    megaManEnergyRefillTicksRemaining: prev?.type === charId ? prev.megaManEnergyRefillTicksRemaining ?? 0 : 0,
    megaManEnergyRefillTimer: prev?.type === charId ? prev.megaManEnergyRefillTimer ?? 0 : 0,
    megaManEnergyPickupQueue: prev?.type === charId ? [...(prev.megaManEnergyPickupQueue ?? [])] : [],
    linkBombAmmo: charId === 'link'
      ? prev?.type === 'link' ? prev.linkBombAmmo ?? 3 : 3
      : 0,
    linkBombAmmoMax: charId === 'link'
      ? prev?.type === 'link' ? prev.linkBombAmmoMax ?? 20 : 20
      : 0,
    linkArrowAmmo: charId === 'link'
      ? prev?.type === 'link' ? prev.linkArrowAmmo ?? 10 : 10
      : 0,
    linkArrowAmmoMax: charId === 'link'
      ? prev?.type === 'link' ? prev.linkArrowAmmoMax ?? 20 : 20
      : 0,
    samusMissileAmmo: charId === 'samus'
      ? prev?.type === 'samus' ? prev.samusMissileAmmo ?? 8 : 8
      : 0,
    samusMissileAmmoMax: charId === 'samus'
      ? prev?.type === 'samus' ? prev.samusMissileAmmoMax ?? 40 : 40
      : 0,
    simonHearts: charId === 'simon'
      ? prev?.type === 'simon' ? prev.simonHearts ?? (powerupMode === 'classic' ? 10 : 15) : powerupMode === 'classic' ? 10 : 15
      : 0,
    simonHeartsMax: charId === 'simon' ? 99 : 0,
    ryuNinjitsuAmmo: charId === 'ryu'
      ? prev?.type === 'ryu' ? prev.ryuNinjitsuAmmo ?? (powerupMode === 'classic' ? 25 : 50) : powerupMode === 'classic' ? 25 : 50
      : 0,
    ryuNinjitsuAmmoMax: charId === 'ryu'
      ? prev?.type === 'ryu' ? prev.ryuNinjitsuAmmoMax ?? 99 : 99
      : 0,
    sophiaMissileAmmo: charId === 'sophia' ? 9 : 0,
    sophiaHomingMissileAmmo: charId === 'sophia' ? 3 : 0,
    subWeapon,
    unlockedWeapons: prev?.unlockedWeapons ?? (charId === 'megaman' ? ['rush_coil'] : [subWeapon]),
    upgrades: prev?.upgrades ?? (
      charId === 'simon' ? ['UPG_dagger']
        : charId === 'ryu' ? ['UPG_shuriken'] : []
    ),
    survivalObtainedUpgrades: prev?.type === charId ? [...(prev.survivalObtainedUpgrades ?? [])] : [],
    sophiaAvailableUpgrades: charId === 'sophia'
      ? prev?.type === charId && prev.sophiaAvailableUpgrades
        ? [...prev.sophiaAvailableUpgrades]
        : [...(getSurvivalCharacterUpgradeCatalog('sophia')?.tiers[0] ?? [])]
      : [],
    animTimer: 0,
    walkFrame: 0,
    samusFlipStartY: undefined,
    samusFlipActive: false,
    samusScrewAttackFlashActive: false,
    samusScrewAttackFlashElapsed: 0,
    dead: false,
    deathTimer: 0,
    doubleShotLevel: 1,
    rapidLevel: 0,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    stompCombo: 0,
    canSwitchCharTimer: 0,
  };
}


function applyClassicStartWeaponPreference(player: HeroEntity, settings: GameSettingsState): void {
  if (settings.powerupMode !== 'classic') return;

  if (player.type === 'ryu') {
    const upgradeByWeapon: Record<RyuClassicWeaponId, string> = {
      shuriken: 'UPG_shuriken',
      windmill_shuriken: 'UPG_windmillShuriken',
      jump_slash: 'UPG_jumpSlash',
      fire_wheel: 'UPG_artOfFireWheel',
      fire_dragon_ball: 'UPG_fireDragonBall',
    };
    const weapon = settings.ryuStartWeapon;
    player.upgrades = [...player.upgrades];
    player.unlockedWeapons = [...player.unlockedWeapons];
    const upgrade = upgradeByWeapon[weapon];
    if (!player.upgrades.includes(upgrade)) player.upgrades.push(upgrade);
    if (!player.unlockedWeapons.includes(weapon)) player.unlockedWeapons.push(weapon);
    const priority: Array<[SubWeaponId, string]> = [
      ['fire_wheel', 'UPG_artOfFireWheel'],
      ['fire_dragon_ball', 'UPG_fireDragonBall'],
      ['jump_slash', 'UPG_jumpSlash'],
      ['shuriken', 'UPG_shuriken'],
      ['windmill_shuriken', 'UPG_windmillShuriken'],
    ];
    player.subWeapon = priority.find(([, id]) => player.upgrades.includes(id))?.[0] ?? 'none';
  } else if (player.type === 'simon') {
    const upgradeByWeapon: Record<SimonClassicWeaponId, string> = {
      dagger: 'UPG_dagger',
      axe: 'UPG_axe',
      holy_water: 'UPG_holyWater',
      cross: 'UPG_cross',
      stopwatch: 'UPG_stopWatch',
    };
    const weapon = settings.simonStartWeapon;
    player.upgrades = [...player.upgrades];
    player.unlockedWeapons = [...player.unlockedWeapons];
    const upgrade = upgradeByWeapon[weapon];
    if (!player.upgrades.includes(upgrade)) player.upgrades.push(upgrade);
    if (!player.unlockedWeapons.includes(weapon)) player.unlockedWeapons.push(weapon);
    const priority: Array<[SubWeaponId, string]> = [
      ['axe', 'UPG_axe'],
      ['cross', 'UPG_cross'],
      ['dagger', 'UPG_dagger'],
      ['holy_water', 'UPG_holyWater'],
      ['stopwatch', 'UPG_stopWatch'],
    ];
    player.subWeapon = priority.find(([, id]) => player.upgrades.includes(id))?.[0] ?? 'none';
  }
}

export function getEnemyDimensions(kind: EnemyKind): {
  width: number;
  height: number;
  shellHeight?: number;
} {
  switch (kind) {
    case 'goomba':
      return { width: 28, height: 30 };
    case 'koopa_green':
    case 'koopa_red':
    case 'parakoopa_green':
    case 'parakoopa_green_horiz':
    case 'parakoopa_red':
      return { width: 28, height: 28, shellHeight: 26 };
    case 'beetle':
      return { width: 27, height: 32, shellHeight: 26 };
    case 'spiketop':
    case 'crab':
    case 'fly':
    case 'barrel':
    case 'icicle':
      return { width: 27, height: 32 };
    case 'spiny':
      return { width: 28, height: 26 };
    case 'piranha_green':
    case 'piranha_red':
    case 'piranha_green_down':
    case 'piranha_red_down':
      return { width: 28, height: 38 };
    case 'cheep_slow':
    case 'cheep_fast':
    case 'cheep_flying':
    case 'fire_enemy':
      return { width: 30, height: 30 };
    case 'bullet_bill':
      return { width: 32, height: 28 };
    case 'lakitu':
      return { width: 32, height: 32 };
    case 'blooper':
      return { width: 30, height: 48 };
    case 'hammer_bro':
    case 'hammer_bro_chase':
      return { width: 20, height: 36 };
    case 'bowser':
    case 'bowser_fake':
      return { width: 29, height: 48 };
  }
}

export function makeEnemy(
  kind: EnemyKind,
  x: number,
  y: number,
  mods?: { BowserType?: 'Fireball' | 'FireballHammer' | 'Hammer' },
  playerType: CharacterId = 'mario'
): EnemyEntity {
  const { width, height } = getEnemyDimensions(kind);
  const isBowser = kind === 'bowser' || kind === 'bowser_fake';
  const vitals = resolveRuntimeEnemyVitals(kind, { playerType, bowserType: mods?.BowserType });
  const hp = vitals.policy === 'finite' ? vitals.hp : vitals.sourceHealth / 100;
  const maxHp = vitals.policy === 'finite' ? vitals.maxHp : vitals.sourceHealth / 100;

  const isFlyer =
    kind === 'lakitu' ||
    kind === 'bullet_bill' ||
    kind === 'blooper' ||
    kind === 'cheep_slow' ||
    kind === 'cheep_fast' ||
    kind === 'cheep_flying' ||
    kind === 'parakoopa_green_horiz' ||
    kind === 'parakoopa_red' ||
    kind === 'fly' ||
    kind === 'icicle' ||
    kind.startsWith('piranha');

  return {
    id: nextUid('en'),
    kind,
    x,
    y,
    vx: kind === 'fly' || kind.startsWith('piranha') || kind === 'icicle' ? 0 : kind === 'cheep_fast' ? -130 : -65,
    vy: 0,
    width,
    height,
    facing: -1,
    hp,
    maxHp,
    state: 'active',
    stateTimer: 0,
    frozenTimer: 0,
    hitFlashTimer: 0,
    animTimer: Math.random() * 0.5,
    baseX: x,
    baseY: y,
    winged: kind.startsWith('parakoopa'),
    gravityAffected: kind === 'fly' || !isFlyer,
    ...(kind === 'fly' ? { gravity: 560, flyOnGround: false, flyJumpStartY: y } : {}),
    shellSpeed: 310,
    shootTimer: 1.4 + Math.random(),
    jumpTimer: kind === 'fly' ? 0.15 : 1.5 + Math.random(),
    armored: kind === 'beetle' || kind === 'spiketop' || kind === 'spiny',
    pierceResistance: vitals.policy === 'zeroHealthSpecial' ? vitals.pierceResistance :
      kind === 'beetle' || kind === 'spiketop' || kind === 'spiny' || kind === 'bullet_bill' || kind === 'barrel' ? 5 : 0,
    behindGround: kind.startsWith('piranha'),
    fireImmune: kind === 'beetle' || kind === 'spiketop' || kind === 'fire_enemy',
    upsideDown: kind.endsWith('_down'),
    bowserType: mods?.BowserType || 'Fireball',
    scoreValue: isBowser ? 5000 : kind === 'hammer_bro' || kind === 'hammer_bro_chase' ? 1000 : kind === 'lakitu' ? 800 : 100,
  };
}

function tokenToEnemyKind(token: string): EnemyKind | null {
  switch (token) {
    case 'enemyGoomba':
      return 'goomba';
    case 'enemyKoopaGreen':
      return 'koopa_green';
    case 'enemyKoopaRed':
      return 'koopa_red';
    case 'enemyWingedKoopaGreen':
      return 'parakoopa_green';
    case 'enemyWingedKoopaHorizontalGreen':
      return 'parakoopa_green_horiz';
    case 'enemyWingedKoopaRed':
      return 'parakoopa_red';
    case 'enemyBeetle':
      return 'beetle';
    case 'enemySpikeTop':
      return 'spiketop';
    case 'enemySpiney':
      return 'spiny';
    case 'enemyPiranhaGreen':
      return 'piranha_green';
    case 'enemyPiranhaRed':
      return 'piranha_red';
    case 'enemyPiranhaGreenUpsideDown':
      return 'piranha_green_down';
    case 'enemyPiranhaRedUpsideDown':
      return 'piranha_red_down';
    case 'enemyBlooper':
      return 'blooper';
    case 'enemyCheepSlow':
      return 'cheep_slow';
    case 'enemyCheepFast':
      return 'cheep_fast';
    case 'enemyHamBro':
      return 'hammer_bro';
    case 'enemyHamBroChase':
      return 'hammer_bro_chase';
    case 'enemyBowser':
      return 'bowser';
    case 'enemyBowserFake':
      return 'bowser_fake';
    case 'enemyCrab':
      return 'crab';
    case 'enemyFly':
      return 'fly';
    case 'enemyFireEnemy':
      return 'fire_enemy';
    case 'enemyBarrel':
      return 'barrel';
    case 'enemyIcicle':
      return 'icicle';
    default:
      return null;
  }
}

export function classifyBushScenery(scenery: SceneryItem[]): void {
  const groups: SceneryItem[][] = [];

  for (const item of scenery) {
    const currentGroup = groups[groups.length - 1];
    if (!currentGroup || currentGroup[0].x !== item.x || currentGroup[0].y !== item.y) {
      groups.push([item]);
    } else {
      currentGroup.push(item);
    }
  }

  const groupHasBushAt = (group: SceneryItem[] | undefined, x: number): boolean =>
    group?.some((item) => item.token.includes('bushGreen') && item.x === x) ?? false;

  for (let i = 0; i < groups.length; i++) {
    const leftGroup = groups[i - 1];
    const currentGroup = groups[i];
    const rightGroup = groups[i + 1];

    for (const item of currentGroup) {
      if (item.token !== 'bushGreen') continue;

      const hasLeft = groupHasBushAt(leftGroup, item.x - TILE_SIZE);
      const hasRight = groupHasBushAt(rightGroup, item.x + TILE_SIZE);

      item.token = hasLeft
        ? hasRight ? 'bushGreenMid' : 'bushGreenRight'
        : hasRight ? 'bushGreenLeft' : 'bushGreenSmall';
    }
  }
}

export function buildGameStateFromParsedLevel(params: {
  campaignId: CampaignId;
  level: ParsedLevel;
  areaId: string;
  charId: CharacterId;
  settings: GameSettingsState;
  carryPlayer?: Partial<HeroEntity>;
  carryScore?: number;
  carryCoins?: number;
  carryLives?: number;
  spawnAtPipeNumber?: number;
  spawnAtCheckpoint?: boolean;
  isPlaytestingEditor?: boolean;
  sceneryWaveVariantCursor?: 'odd' | 'even';
}): GameState {
  const { campaignId, level, areaId, charId, settings } = params;
  const area: ParsedArea =
    level.areas.find((a) => a.id === areaId) || level.areas[0];
  const areaType: AreaType = area.type || 'normal';
  const rows = Math.max(15, area.height || 15);
  const cols = Math.max(20, area.width || 20);
  const { themeNum, setNum } = resolveAreaTheme(level.id, area.id, areaType);

  const tiles: TileData[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({
      kind: 'empty',
      token: '0',
      mods: {},
    }))
  );

  const scenery: SceneryItem[] = [];
  let nextSceneryWaveVariant = params.sceneryWaveVariantCursor ?? 'even';
  const pipeWarps: PipeWarp[] = [];
  const teleporters: TeleporterZone[] = [];
  const spawners: SpawnerZone[] = [];
  const platforms: MovingPlatform[] = [];
  const springs: SpringEntity[] = [];
  const vines: VineEntity[] = [];
  const fireBars: FireBarEntity[] = [];
  const enemies: EnemyEntity[] = [];
  const lavaFireBalls: LavaFireBallEntity[] = [];
  const pickups: PickupEntity[] = [];

  let playerStart = { x: TILE_SIZE * 2.5, y: (rows - 3) * TILE_SIZE };
  let flagpole: GameState['flagpole'] = null;
  let axe: GameState['axe'] = null;
  let castleDoor: GameState['castleDoor'] = null;
  let castleFlag: GameState['castleFlag'] = null;
  let levelExitAnchor: { x: number; y: number } | null = null;
  let checkpoint: GameState['checkpoint'] = null;

  const difficulty: Difficulty = settings.difficulty;

  for (let r = 0; r < area.grid.length; r++) {
    const rowItems = area.grid[r];
    for (const item of rowItems) {
      const c = getStoredCellColumn(item);
      if (c < 0 || c >= cols) continue;
      if (!shouldSpawnWithModifiers(item.mods, difficulty, charId)) continue;

      const t = item.token;
      const shiftX = item.mods.shiftRight ? TILE_SIZE / 2 : 0;
      const shiftY = item.mods.shiftUp ? -TILE_SIZE / 2 : 0;
      const centerX = c * TILE_SIZE + TILE_SIZE / 2 + shiftX;
      const bottomY = (r + 1) * TILE_SIZE + shiftY;

      // 1. Solid & fluid tiles
      const tileKind = tokenToTileKind(t);
      if (tileKind) {
        const isInvisible = Boolean(item.mods.Invisible) || t === 'itemBlockInvisible';
        const contained = item.mods.ContainedItem;
        tiles[r][c] = {
          kind: tileKind,
          token: t,
          mods: item.mods,
          // ItemBlock.getPickup() converts MultiCoin to a single Coin;
          // only ordinary Brick instances retain the 15-coin behavior.
          item: tileKind === 'qblock' && contained === 'MultiCoin'
            ? 'Coin'
            : contained || (tileKind === 'qblock' ? 'Coin' : undefined),
          coinsLeft: tileKind === 'brick' && contained === 'MultiCoin'
            ? 15
            : tileKind === 'qblock' || contained ? 1 : 0,
          hidden: isInvisible,
          revealed: !isInvisible,
        };
      }

      // 2. FireBar attachable blocks
      if (t === 'fireBarLeft' || t === 'fireBarRight' || t === 'fireBarLongLeft' || t === 'fireBarLongRight') {
        const isLong = t.includes('Long');
        const dir = t.includes('Left') ? -1 : 1;
        fireBars.push({
          id: nextUid('fb'),
          x: c * TILE_SIZE + TILE_SIZE / 2,
          y: r * TILE_SIZE + TILE_SIZE / 2,
          angle: 0,
          speed: 1.65 * dir,
          length: isLong ? 12 : 6,
        });
      }

      // 3. Player spawn, checkpoints & goals
      if (t === 'playerStart') {
        playerStart = { x: centerX, y: bottomY };
      } else if (t === 'halfwayPoint') {
        checkpoint = { col: c, row: r, areaId: area.id, reached: false };
      } else if (t === 'flagPole' || t === 'flagPoleTop') {
        // FlagPole.as anchors its 12x300px hitbox at SCREEN_HEIGHT - 3 tiles.
        // These map tokens are also Scenery clips in the original level.
        const poleBottomY = SCREEN_HEIGHT - TILE_SIZE * 3;
        const poleTopY = poleBottomY - 300;
        if (!flagpole) {
          flagpole = {
            x: c * TILE_SIZE + TILE_SIZE / 2,
            topY: poleTopY,
            bottomY: poleBottomY,
            flagY: poleTopY + TILE_SIZE / 2,
            triggered: false,
          };
        }
        scenery.push({
          token: t,
          col: c,
          row: r,
          x: c * TILE_SIZE + shiftX,
          y: r * TILE_SIZE + shiftY,
          mods: item.mods,
        });
      } else if (t === 'bowserAxe') {
        axe = { x: centerX, y: bottomY, triggered: false };
      } else if (t === 'levelExit' || t === 'castleSmall' || t === 'castleBig' || t === 'peach' || t === 'toad') {
        if (t === 'levelExit' || t === 'peach' || t === 'toad') {
          castleDoor = { x: c * TILE_SIZE + shiftX, y: r * TILE_SIZE + shiftY };
        }
        if (t === 'levelExit') {
          levelExitAnchor = { x: c * TILE_SIZE + shiftX, y: r * TILE_SIZE + shiftY };
        }
        if (t !== 'levelExit') {
          scenery.push({ token: t, col: c, row: r, x: c * TILE_SIZE + shiftX, y: r * TILE_SIZE + shiftY, mods: item.mods });
        }
      } else if (t === 'pipeTransporterGlobalVert' || t === 'pipeTransporterGlobalVertEnd') {
        pipeWarps.push({
          col: c,
          row: r,
          dir: 'down',
          dest: item.mods.pTransDest || level.mainArea,
          number: item.mods.number ?? 0,
          isExitOnly: t === 'pipeTransporterGlobalVertEnd' && !item.mods.pTransDest,
          exitSide: 'top',
        });
      } else if (t === 'pipeTransporterGlobalHorz') {
        pipeWarps.push({
          col: c,
          row: r,
          dir: 'right',
          dest: item.mods.pTransDest || level.mainArea,
          number: item.mods.number ?? 0,
          exitSide: 'left',
        });
      } else if (
        t === 'teleporterStart' ||
        t === 'teleporterStartOne' ||
        t === 'teleporterEnd' ||
        t === 'teleporterCheckPoint' ||
        t === 'pitTransferStart' ||
        t === 'pitTransferEnd'
      ) {
        const kind =
          t === 'teleporterStart'
            ? 'start'
            : t === 'teleporterStartOne'
              ? 'startOne'
              : t === 'teleporterEnd'
                ? 'end'
                : t === 'teleporterCheckPoint'
                  ? 'checkpoint'
                  : t === 'pitTransferStart'
                    ? 'pitStart'
                    : 'pitEnd';
        teleporters.push({ col: c, row: r, kind, number: item.mods.number ?? 0 });
      } else if (
        t === 'lakituStart' ||
        t === 'lakituEnd' ||
        t === 'lakituEndMiddle' ||
        t === 'bulletBillStart' ||
        t === 'bulletBillEnd' ||
        t === 'flyingCheepStart' ||
        t === 'flyingCheepEnd' ||
        t === 'bowserFireBallStart'
      ) {
        const sk =
          t === 'lakituStart'
            ? 'lakituStart'
            : t === 'lakituEnd' || t === 'lakituEndMiddle'
              ? 'lakituEnd'
              : t === 'bulletBillStart'
                ? 'bulletStart'
                : t === 'bulletBillEnd'
                  ? 'bulletEnd'
                  : t === 'flyingCheepStart'
                    ? 'flyingCheepStart'
                    : t === 'bowserFireBallStart'
                      ? 'bowserFireStart'
                      : 'flyingCheepEnd';
        spawners.push({ kind: sk, x: c * TILE_SIZE, y: r * TILE_SIZE });
      } else if (t === 'movingPlatform') {
        const wTiles = item.mods.width || 3;
        // AS3 Level places Platform at currentX + TILE_SIZE/2 (its center
        // pivot). Store the equivalent left edge for web collision/rendering.
        const platformWidth = wTiles * TILE_SIZE;
        const platformAnchorX = c * TILE_SIZE + TILE_SIZE / 2 + shiftX;
        const platformLeftX = platformAnchorX - platformWidth / 2;
        platforms.push({
          id: nextUid('plat'),
          x: platformLeftX,
          y: r * TILE_SIZE + shiftY,
          width: platformWidth,
          height: 16,
          vx: 0,
          vy: 0,
          baseX: platformLeftX,
          baseY: r * TILE_SIZE + shiftY,
          anchorX: c * TILE_SIZE,
          platformType: (item.mods.type || 'WaveVertical').toLowerCase() === 'pully' ? 'Pully' : item.mods.type || 'WaveVertical',
          phase: 0,
          falling: false,
          triggered: false,
        });
      } else if (t === 'springGreen' || t === 'springRed') {
        springs.push({
          id: nextUid('spr'),
          x: centerX,
          y: bottomY,
          width: 28,
          height: 32,
          kind: t === 'springRed' ? 'red' : 'green',
          compressTimer: 0,
        });
      } else if (t === 'vineStart') {
        vines.push({
          id: nextUid('vine'),
          x: centerX,
          y: bottomY,
          topY: bottomY,
          targetTopY: bottomY - TILE_SIZE * 5,
          active: true,
          autoClimb: true,
          yStart: bottomY,
          vineDest: item.mods.pTransDest || '',
          vineExitNumber: item.mods.number || 0,
        });
      } else if (t === 'coin') {
        pickups.push({
          id: nextUid('coin'),
          kind: 'coin',
          boomerangGrabbable: true,
          x: centerX,
          y: bottomY - 2,
          vx: 0,
          vy: 0,
          width: 22,
          height: 28,
          emergeTimer: 0,
          emergeStartY: bottomY,
          bounces: false,
          gravityScale: 0,
          age: 0,
          collected: false,
        });
      }

      // 4. Enemies and dedicated projectile hazards
      if (t === 'podoboo') {
        const width = 30;
        const height = 30;
        lavaFireBalls.push({
          id: nextUid('lava'),
          x: centerX,
          y: SCREEN_HEIGHT + height / 2,
          vy: 0,
          width,
          height,
          waitTimer: 0.75,
          rising: false,
          animTimer: 0,
        });
      }
      const eKind = tokenToEnemyKind(t);
      if (eKind) {
        enemies.push(makeEnemy(eKind, centerX, bottomY, item.mods, charId));
      }

      // 5. Non-solid visual Scenery
      if (
        !tileKind &&
        t !== 'playerStart' &&
        t !== 'halfwayPoint' &&
        t !== 'coin' &&
        t !== 'podoboo' &&
        !eKind &&
        !t.startsWith('pipeTransporter') &&
        !t.startsWith('teleporter') &&
        !t.startsWith('pitTransfer') &&
        !t.startsWith('lakitu') &&
        !t.startsWith('bulletBill') &&
        !t.startsWith('flyingCheep') &&
        t !== 'bowserFireBallStart' &&
        t !== 'movingPlatform' &&
        t !== 'springGreen' &&
        t !== 'springRed' &&
        t !== 'vineStart' &&
        t !== 'levelExit'
      ) {
        let sceneryToken = t;
        if (t.includes('wavesDay')) {
          sceneryToken = nextSceneryWaveVariant === 'even' ? 'wavesDayEven' : 'wavesDayOdd';
          nextSceneryWaveVariant = nextSceneryWaveVariant === 'even' ? 'odd' : 'even';
        }
        scenery.push({ token: sceneryToken, col: c, row: r, x: c * TILE_SIZE + shiftX, y: r * TILE_SIZE + shiftY, mods: item.mods });
      }
    }
  }

  classifyBushScenery(scenery);

  // Rebuild the paired Pully geometry from the same ordered corner markers
  // used by Level.pullyCornerVec / Platform.getPartnerStep1() in the AS3 game.
  const pulleyPlatforms = platforms.filter(
    (platform) => platform.platformType.toLowerCase() === 'pully'
  );
  const pulleyCorners = scenery.filter((item) => {
    const token = item.token.toLowerCase();
    return token.includes('pullycornerleft') || token.includes('pullycornerright');
  });
  for (const platform of pulleyPlatforms) {
    const platformCol = Math.round((platform.anchorX ?? platform.baseX) / TILE_SIZE);
    const cornerIndex = pulleyCorners.findIndex((corner) => corner.col === platformCol);
    if (cornerIndex < 0) continue;
    const corner = pulleyCorners[cornerIndex];
    const isLeftCorner = corner.token.toLowerCase().includes('left');
    const partnerCorner = isLeftCorner
      ? pulleyCorners[cornerIndex + 1]
      : pulleyCorners[cornerIndex - 1];
    if (!partnerCorner) continue;
    const partner = pulleyPlatforms.find(
      (candidate) =>
        candidate.id !== platform.id &&
        Math.round((candidate.anchorX ?? candidate.baseX) / TILE_SIZE) === partnerCorner.col
    );
    if (!partner) continue;

    const ownMin = corner.y + TILE_SIZE;
    const partnerMin = partnerCorner.y + TILE_SIZE;
    const ownRange = platform.y - ownMin;
    const partnerRange = partner.y - partnerMin;
    const ownMax = ownMin + ownRange + partnerRange;
    platform.pulleyPartnerId = partner.id;
    platform.pulleyYMin = ownMin;
    platform.pulleyYMax = ownMax;
    platform.pulleyYMid = (ownMin + ownMax) / 2;
    platform.pulleyLoc = 'mid';
  }

  // Compute 8-neighbor SimpleGround auto-tile variants
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (tiles[r][c].kind !== 'empty') {
        tiles[r][c].variant = resolveGroundAutoTile(tiles, r, c, rows, cols);
      }
    }
  }

  // Adjust spawn point if entering via pipe or checkpoint
  let spawnX = playerStart.x;
  let spawnY = playerStart.y;
  let exitPipeState: HeroEntity['pipeState'] | undefined;

  if (params.spawnAtCheckpoint && checkpoint) {
    spawnX = checkpoint.col * TILE_SIZE + TILE_SIZE / 2;
    spawnY = (checkpoint.row + 1) * TILE_SIZE;
    checkpoint.reached = true;
  } else if (params.spawnAtPipeNumber !== undefined) {
    const destPipe = pipeWarps.find((p) => p.number === params.spawnAtPipeNumber) || pipeWarps[0];
    if (destPipe) {
      spawnX = destPipe.col * TILE_SIZE + TILE_SIZE;
      spawnY = destPipe.row * TILE_SIZE;
      exitPipeState = {
        phase: 'exit',
        dir: 'up',
        timer: 0.45,
        dest: area.id,
        number: destPipe.number,
      };
    }
  }

  const charSkin = settings.perCharSkin[charId] ?? 0;
  const player = createHeroEntity(charId, charSkin, spawnX, spawnY, params.carryPlayer, settings.powerupMode);
  applyClassicStartWeaponPreference(player, settings);
  player.vineHidden = vines.some(vine => vine.autoClimb && !vine.autoClimbStarted);
  player.inWater = areaType === 'water' || Boolean(settings.cheats?.waterMode);
  if (exitPipeState) player.pipeState = exitPipeState;

  // Original Level creates CastleFlag only for a flagpole/flag exit and
  // positions it relative to the levelExit tile (not the castle sprite).
  const hasGoalFlag = Boolean(flagpole) || scenery.some((sc) => sc.token.toLowerCase().includes('flag') && !sc.token.toLowerCase().includes('flagpole'));
  const hasBigCastle = scenery.some((sc) => sc.token === 'castleBig');
  if (levelExitAnchor && hasGoalFlag && !hasBigCastle) {
    castleFlag = {
      x: levelExitAnchor.x - TILE_SIZE * 1.5,
      y: levelExitAnchor.y - TILE_SIZE * 4,
      endY: levelExitAnchor.y - TILE_SIZE * 4.85,
    };
  }

  const worldWidth = cols * TILE_SIZE;
  const worldHeight = Math.max(SCREEN_HEIGHT, rows * TILE_SIZE);

  return {
    mode: 'playing',
    campaignId,
    levelId: level.id,
    areaId: area.id,
    mainAreaId: level.mainArea || area.id,
    areaType,
    themeNum,
    themeSet: setNum,
    score: params.carryScore ?? 0,
    numEnemiesDefeated: 0,
    numArmoredEnemiesDefeated: 0,
    coins: params.carryCoins ?? 0,
    lives: params.carryLives ?? 5,
    timeLeft: level.time || 400,
    hurryUp: false,
    timeWarningIntro: false,
    stopwatchTimer: 0,
    cameraX: 0,
    cameraY: 0,
    cameraScrollsLeft: true,
    worldWidth,
    worldHeight,
    rows,
    cols,
    tiles,
    scenery,
    nextSceneryWaveVariant,
    pipeWarps,
    teleporters,
    spawners,
    platforms,
    springs,
    vines,
    fireBars,
    flagpole,
    axe,
    castleDoor,
    castleFlag,
    checkpoint,
    playerStart,
    player,
    enemies,
    lavaFireBalls,
    projectiles: [],
    pickups,
    effects: [],
    elapsedTime: 0,
    sceneryAnimation: createSceneryAnimationClock(),
    hitFreezeTimer: 0,
    activeEventBanner: null,
    eventBannerTimer: 0,
    isPlaytestingEditor: Boolean(params.isPlaytestingEditor),
    activeCheats: settings.cheats,
    settingsSnapshot: settings,
  };
}

export function getHeroReconstructionCarry(player: HeroEntity): Partial<HeroEntity> {
  return {
    type: player.type,
    powerTier: player.powerTier,
    subWeapon: player.subWeapon,
    unlockedWeapons: player.unlockedWeapons,
    megaManWeaponEnergy: player.megaManWeaponEnergy,
    megaManWeaponEnergyMax: player.megaManWeaponEnergyMax,
    megaManPrimaryEnergyWeapon: player.megaManPrimaryEnergyWeapon,
    megaManEnergyRefillWeapon: player.megaManEnergyRefillWeapon,
    megaManEnergyRefillTicksRemaining: player.megaManEnergyRefillTicksRemaining,
    megaManEnergyRefillTimer: player.megaManEnergyRefillTimer,
    megaManEnergyPickupQueue: player.megaManEnergyPickupQueue,
    upgrades: player.upgrades,
    survivalObtainedUpgrades: [...(player.survivalObtainedUpgrades ?? [])],
    sophiaAvailableUpgrades: [...(player.sophiaAvailableUpgrades ?? [])],
    sophiaViewedUpgrades: [...(player.sophiaViewedUpgrades ?? [])],
    ammo: player.ammo,
    sophiaMissileAmmo: player.sophiaMissileAmmo,
    sophiaHomingMissileAmmo: player.sophiaHomingMissileAmmo,
    linkBombAmmo: player.linkBombAmmo,
    linkBombAmmoMax: player.linkBombAmmoMax,
    linkArrowAmmo: player.linkArrowAmmo,
    linkArrowAmmoMax: player.linkArrowAmmoMax,
    samusMissileAmmo: player.samusMissileAmmo,
    samusMissileAmmoMax: player.samusMissileAmmoMax,
    simonHearts: player.simonHearts,
    ryuNinjitsuAmmo: player.ryuNinjitsuAmmo,
    ryuNinjitsuAmmoMax: player.ryuNinjitsuAmmoMax,
    hp: player.hp,
    attackButtonsSwapped: player.attackButtonsSwapped,
    chargeKickSecondaryEnabled: player.chargeKickSecondaryEnabled,
  };
}

/**
 * Campaign progression that survives the original game's ordinary death/reload path.
 * Power tier and in-flight refill state are reset; HP remains at the port's constructor baseline.
 */
export function getHeroDeathCarry(player: HeroEntity): Partial<HeroEntity> {
  return {
    type: player.type,
    subWeapon: player.subWeapon,
    unlockedWeapons: [...player.unlockedWeapons],
    megaManWeaponEnergy: { ...player.megaManWeaponEnergy },
    megaManWeaponEnergyMax: player.megaManWeaponEnergyMax,
    megaManPrimaryEnergyWeapon: player.megaManPrimaryEnergyWeapon,
    upgrades: [...player.upgrades],
    survivalObtainedUpgrades: [...(player.survivalObtainedUpgrades ?? [])],
    sophiaAvailableUpgrades: [...(player.sophiaAvailableUpgrades ?? [])],
    sophiaViewedUpgrades: [...player.sophiaViewedUpgrades],
    ammo: player.ammo,
    maxAmmo: player.maxAmmo,
    sophiaMissileAmmo: player.sophiaMissileAmmo,
    sophiaHomingMissileAmmo: player.sophiaHomingMissileAmmo,
    linkBombAmmo: player.linkBombAmmo,
    linkBombAmmoMax: player.linkBombAmmoMax,
    linkArrowAmmo: player.linkArrowAmmo,
    linkArrowAmmoMax: player.linkArrowAmmoMax,
    samusMissileAmmo: player.samusMissileAmmo,
    samusMissileAmmoMax: player.samusMissileAmmoMax,
    simonHearts: player.simonHearts,
    ryuNinjitsuAmmo: player.ryuNinjitsuAmmo,
    ryuNinjitsuAmmoMax: player.ryuNinjitsuAmmoMax,
    attackButtonsSwapped: player.attackButtonsSwapped,
    chargeKickSecondaryEnabled: player.chargeKickSecondaryEnabled,
  };
}
