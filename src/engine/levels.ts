/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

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
  MovingPlatform,
  ParsedArea,
  ParsedLevel,
  PickupEntity,
  PipeWarp,
  PitVacuumZone,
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
import { initializeHeroUpgrades } from './upgrades';

let uidCounter = 1;
export function nextUid(prefix = 'ent'): string {
  uidCounter += 1;
  return `${prefix}_${uidCounter}`;
}

export function getHeroDefaultSubWeapon(charId: CharacterId): SubWeaponId {
  return charId === 'link' ? 'boomerang' : 'none';
}

export function createHeroEntity(
  charId: CharacterId,
  skinNum: number,
  x: number,
  y: number,
  prev?: Partial<HeroEntity>
): HeroEntity {
  const meta = CHAR_META[charId];
  const powerTier = prev?.powerTier ?? 0;
  const height = powerTier > 0 ? meta.tallHeight : meta.baseHeight;
  const subWeapon = prev?.subWeapon ?? getHeroDefaultSubWeapon(charId);

  const hero: HeroEntity = {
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
    crouching: false,
    morphBall: false,
    climbingVine: false,
    wallClinging: false,
    wallSide: 0,
    wallRotation: 0,
    onPlatform: false,
    jumpsRemaining:
      charId === 'simon' || (charId === 'bass' && skinNum !== 7 && skinNum !== 8) ? 2 : 1,
    maxJumps:
      charId === 'simon' || (charId === 'bass' && skinNum !== 7 && skinNum !== 8) ? 2 : 1,
    powerTier,
    hp: prev?.hp ?? (charId === 'link' || charId === 'samus' || charId === 'sophia' ? 3 : 1),
    maxHp: 3,
    invulnTimer: 0,
    starTimer: prev?.starTimer ?? 0,
    wingTimer: prev?.wingTimer ?? 0,
    hammerTimer: prev?.hammerTimer ?? 0,
    hammerWeaponTimer: prev?.hammerWeaponTimer ?? prev?.hammerTimer ?? 0,
    hammerWeaponFrameTimer: 0.075,
    hammerWeaponPose: 'above',
    attackTimer: 0,
    attackCooldown: 0,
    attackStep: 0,
    shootAnimTimer: 0,
    chargeTimer: 0,
    pharaohCharging: false,
    dashTimer: 0,
    slideTimer: 0,
    hoverFuel: charId === 'sophia' ? (prev?.hoverFuel ?? 8) : 0,
    maxHoverFuel: charId === 'sophia' ? 8 : 0,
    sophiaHovering: false,
    sophiaHoverEngaged: false,
    sophiaHoverTransitionTimer: 0,
    sophiaHoverExitTimer: 0,
    sophiaViewedUpgrades: prev?.sophiaViewedUpgrades ? [...prev.sophiaViewedUpgrades] : [],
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
    sophiaOrientation: 'floor',
    sophiaSupport: 'none',
    sophiaVertical: false,
    sophiaScaleX: 1,
    sophiaReverseScaleX: false,
    ammo: prev?.ammo ?? (charId === 'sophia' ? 0 : charId === 'simon' || charId === 'ryu' ? 25 : charId === 'samus' ? 10 : 28),
    maxAmmo: prev?.maxAmmo ?? (charId === 'sophia' ? 0 : charId === 'link' ? 20 : charId === 'samus' ? 40 : 99),
    sophiaMissileAmmo: prev?.sophiaMissileAmmo ?? (charId === 'sophia' ? 9 : 0),
    sophiaHomingMissileAmmo: prev?.sophiaHomingMissileAmmo ?? (charId === 'sophia' ? 3 : 0),
    weaponEnergy: prev?.weaponEnergy ? { ...prev.weaponEnergy } : {},
    subWeapon,
    unlockedWeapons: prev?.unlockedWeapons ? [...prev.unlockedWeapons] : [subWeapon],
    upgrades: prev?.upgrades ? [...prev.upgrades] : [],
    upgradeTier: prev?.upgradeTier,
    availableUpgrades: prev?.availableUpgrades ? [...prev.availableUpgrades] : undefined,
    viewedUpgrades: prev?.viewedUpgrades ? [...prev.viewedUpgrades] : [],
    storedUpgrades: prev?.storedUpgrades ? [...prev.storedUpgrades] : undefined,
    storedViewedUpgrades: prev?.storedViewedUpgrades ? [...prev.storedViewedUpgrades] : undefined,
    storedUpgradeTier: prev?.storedUpgradeTier,
    animTimer: 0,
    walkFrame: 0,
    jumpSpinTimer: 0,
    dead: false,
    deathTimer: 0,
    doubleShotLevel: prev?.doubleShotLevel ?? 1,
    rapidLevel: prev?.rapidLevel ?? 0,
    classicSimonLockedVx: null,
    launchedFromGreenSpring: false,
    carryingBrick: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    stompCombo: 0,
    canSwitchCharTimer: 0,
  };
  initializeHeroUpgrades(hero, prev);
  return hero;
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
      return { width: 28, height: 38 };
    case 'piranha_green_down':
    case 'piranha_red_down':
      return { width: 28, height: 46 };
    case 'cheep_slow':
    case 'cheep_fast':
    case 'cheep_flying':
    case 'fire_enemy':
    case 'podoboo':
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

export function getBowserFakeDisguise(levelId: string): EnemyKind {
  const world = parseInt(levelId.split('-')[0] || '1', 10);
  switch (world) {
    case 1:
      return 'goomba';
    case 2:
      return 'koopa_green';
    case 3:
      return 'beetle';
    case 4:
      return 'spiny';
    case 5:
      return 'lakitu';
    case 6:
      return 'blooper';
    case 7:
      return 'hammer_bro';
    default:
      return 'goomba';
  }
}

export function getEnemyMaxHp(
  kind: EnemyKind,
  bowserType: 'Fireball' | 'FireballHammer' | 'Hammer' = 'Fireball'
): number {
  switch (kind) {
    case 'goomba':
      return 250;
    case 'koopa_green':
    case 'koopa_red':
    case 'beetle':
    case 'spiketop':
    case 'blooper':
    case 'crab':
      return 600;
    case 'parakoopa_green':
    case 'parakoopa_green_horiz':
    case 'parakoopa_red':
      return 900;
    case 'spiny':
    case 'fly':
      return 350;
    case 'piranha_green':
    case 'piranha_red':
    case 'piranha_green_down':
    case 'piranha_red_down':
      return 275;
    case 'cheep_slow':
    case 'cheep_fast':
      return 300;
    case 'cheep_flying':
      return 200;
    case 'bullet_bill':
    case 'barrel':
      return 400;
    case 'hammer_bro':
    case 'hammer_bro_chase':
    case 'lakitu':
      return 800;
    case 'icicle':
      return 25;
    case 'fire_enemy':
    case 'podoboo':
      return 999999;
    case 'bowser_fake':
      return 3600;
    case 'bowser':
      if (bowserType === 'FireballHammer') return 4400;
      if (bowserType === 'Hammer') return 3600;
      return 2400;
  }
}

export function makeEnemy(
  kind: EnemyKind,
  x: number,
  y: number,
  mods?: { BowserType?: 'Fireball' | 'FireballHammer' | 'Hammer'; poorBowserFighter?: boolean },
  levelId = '1-1'
): EnemyEntity {
  const { width, height } = getEnemyDimensions(kind);
  const isBowser = kind === 'bowser' || kind === 'bowser_fake';
  const bType = mods?.BowserType || 'Fireball';
  const maxHp = getEnemyMaxHp(kind, bType);

  const isFlyer =
    kind === 'lakitu' ||
    kind === 'bullet_bill' ||
    kind === 'podoboo' ||
    kind === 'blooper' ||
    kind === 'cheep_slow' ||
    kind === 'cheep_fast' ||
    kind === 'cheep_flying' ||
    kind === 'parakoopa_green_horiz' ||
    kind === 'parakoopa_red' ||
    kind === 'fly' ||
    kind === 'icicle' ||
    kind.startsWith('piranha');

  const isPiranha = kind.startsWith('piranha');
  const isUpsideDownPiranha = isPiranha && kind.endsWith('_down');
  const isHammerBro = kind === 'hammer_bro' || kind === 'hammer_bro_chase';

  return {
    id: nextUid('en'),
    kind,
    x,
    y: isPiranha ? (isUpsideDownPiranha ? y - 46 : y + 46) : y,
    vx:
      isPiranha || kind === 'podoboo' || kind === 'icicle' || kind === 'fly'
        ? 0
        : isHammerBro
          ? 30
          : isBowser
            ? -30
            : kind === 'cheep_fast'
              ? -130
              : -65,
    vy: 0,
    width,
    height,
    facing: -1,
    hp: maxHp,
    maxHp,
    state: 'active',
    stateTimer: 0,
    frozenTimer: 0,
    hitFlashTimer: 0,
    animTimer: Math.random() * 0.5,
    baseX: x,
    baseY: y,
    winged: kind.startsWith('parakoopa'),
    gravityAffected: !isFlyer || kind === 'fly',
    gravity: isHammerBro ? 1250 : kind === 'fly' ? 560 : undefined,
    shellSpeed: 360,
    shootTimer:
      isPiranha
        ? 0
        : kind === 'fire_enemy'
          ? 0.25
          : isHammerBro
            ? 0.3 + Math.random() * 0.9
            : isBowser
              ? 0
              : 1.4 + Math.random(),
    jumpTimer:
      kind === 'fly'
        ? 0.15
        : isHammerBro
          ? 0.6 + Math.random() * 1.4
          : isBowser
            ? 0.4 + Math.random() * 2.6
            : 1.5 + Math.random(),
    armored: kind === 'beetle' || kind === 'spiketop' || kind === 'spiny',
    fireImmune: kind === 'beetle' || kind === 'spiketop' || kind === 'podoboo' || kind === 'fire_enemy',
    upsideDown: kind.endsWith('_down'),
    behindGround: isPiranha,
    piranhaState: isPiranha ? 'below' : undefined,
    piranhaOffset: isPiranha ? 0 : undefined,
    hammerBroChase: kind === 'hammer_bro_chase' ? true : undefined,
    hammerBroWalkLeft: isHammerBro ? x - TILE_SIZE * 0.5 : undefined,
    hammerBroWalkRight: isHammerBro ? x + TILE_SIZE * 0.5 : undefined,
    hammerBroWindupTimer: isHammerBro ? 0 : undefined,
    bowserType: bType,
    poorBowserFighter: Boolean(mods?.poorBowserFighter),
    fakeDisguiseKind: kind === 'bowser_fake' ? getBowserFakeDisguise(levelId) : undefined,
    bowserFirstFire: isBowser ? true : undefined,
    bowserHammerTimer: isBowser ? 0.04 + Math.random() * 0.16 : undefined,
    bowserPrepareTimer: isBowser ? 0 : undefined,
    bowserAfterFireTimer: isBowser ? 0 : undefined,
    bowserXMin: kind === 'bowser_fake' ? x - TILE_SIZE * 5 : isBowser ? x - TILE_SIZE * 7 : undefined,
    bowserXMax: kind === 'bowser_fake' ? x + TILE_SIZE * 5 : isBowser ? x + TILE_SIZE : undefined,
    crawlDir: 0,
    prevOnGround: true,
    scoreValue: isBowser
      ? 5000
      : isHammerBro
        ? 1000
        : kind === 'goomba' || kind === 'beetle' || kind === 'fly' || kind === 'barrel'
          ? 100
          : 200,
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
    case 'podoboo':
      return 'podoboo';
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
}): GameState {
  const { campaignId, level, areaId, charId, settings } = params;
  const area: ParsedArea = level.areas.find((a) => a.id === areaId) || level.areas[0];
  const areaType: AreaType = area.type || 'normal';
  const rows = Math.max(15, area.height || 15);
  const cols = Math.max(20, area.width || 20);
  const resolvedMapSkin = settings.disableSkins ? 0 : settings.mapSkin;
  const { themeNum, setNum } = resolveAreaTheme(
    level.id,
    area.id,
    areaType,
    resolvedMapSkin,
    campaignId
  );

  const tiles: TileData[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({
      kind: 'empty',
      token: '0',
      mods: {},
    }))
  );

  const scenery: SceneryItem[] = [];
  const pipeWarps: PipeWarp[] = [];
  const teleporters: TeleporterZone[] = [];
  const spawners: SpawnerZone[] = [];
  const platforms: MovingPlatform[] = [];
  const springs: SpringEntity[] = [];
  const vines: VineEntity[] = [];
  const fireBars: FireBarEntity[] = [];
  const pitVacuums: PitVacuumZone[] = [];
  const enemies: EnemyEntity[] = [];
  const pickups: PickupEntity[] = [];

  const pullyCorners: Array<{ x: number; y: number; side: 'left' | 'right' }> = [];
  const pullyPlats: Array<{ plat: MovingPlatform; cornerX: number }> = [];
  const pipeTopLeftLocations: Array<{ x: number; y: number; upsideDown: boolean }> = [];

  let playerStart = { x: TILE_SIZE * 2.5, y: (rows - 3) * TILE_SIZE };
  let flagpole: GameState['flagpole'] = null;
  let axe: GameState['axe'] = null;
  let castleDoor: GameState['castleDoor'] = null;
  let castleFlag: GameState['castleFlag'] = null;
  let levelExitAnchor: { x: number; y: number } | null = null;
  let checkpoint: GameState['checkpoint'] = null;

  const difficulty: Difficulty = settings.mapDifficulty || settings.difficulty;
  const charSkin = settings.disableSkins ? 0 : (settings.perCharSkin[charId] ?? 0);
  let pitTransferDest: string | undefined;
  const piranhaSpawnType = settings.piranhaSpawnType || 'some';
  const forcePiranhaColor: 'green' | 'red' | null =
    piranhaSpawnType === 'green_some' || piranhaSpawnType === 'green_all'
      ? 'green'
      : piranhaSpawnType === 'red_some' || piranhaSpawnType === 'red_all'
        ? 'red'
        : null;

  for (let r = 0; r < area.grid.length; r++) {
    const rowItems = area.grid[r];
    for (const item of rowItems) {
      const c = getStoredCellColumn(item);
      if (c < 0 || c >= cols) continue;
      if (!shouldSpawnWithModifiers(item.mods, difficulty, charId, charSkin)) continue;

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
        const isMultiCoin = contained === 'MultiCoin';
        tiles[r][c] = {
          kind: tileKind,
          token: t,
          mods: item.mods,
          item: contained || (tileKind === 'qblock' ? 'Coin' : undefined),
          coinsLeft: isMultiCoin ? 15 : tileKind === 'qblock' || contained ? 1 : 0,
          multiCoinTimer: 0,
          multiCoinStarted: false,
          hidden: isInvisible,
          revealed: !isInvisible,
        };
        if (t === 'groundPipeTopLeft') {
          pipeTopLeftLocations.push({ x: (c + 1) * TILE_SIZE, y: r * TILE_SIZE, upsideDown: false });
        } else if (t === 'groundPipeBottomLeft') {
          pipeTopLeftLocations.push({ x: (c + 1) * TILE_SIZE, y: (r + 1) * TILE_SIZE, upsideDown: true });
        }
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

      // Track Pully corners for paired pulley platforms
      if (t === 'pullyCornerLeft' || t === 'pullyCornerRight') {
        pullyCorners.push({
          x: c * TILE_SIZE,
          y: r * TILE_SIZE,
          side: t === 'pullyCornerLeft' ? 'left' : 'right',
        });
      }

      // 3. Player spawn, checkpoints & goals
      if (t === 'playerStart') {
        playerStart = { x: centerX, y: bottomY };
      } else if (t === 'halfwayPoint') {
        const isLocked =
          level.lockedCp &&
          !settings.cheats?.extraCheckpoints &&
          settings.mapDifficulty === 'normal';
        checkpoint = { col: c, row: r, areaId: area.id, reached: false, locked: isLocked };
      } else if (t === 'flagPole' || t === 'flagPoleTop') {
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
        const rawDest = item.mods.pTransDest;
        const dest = rawDest === '0' ? area.id : (rawDest || level.mainArea);
        pipeWarps.push({
          col: c,
          row: r,
          x: centerX,
          y: bottomY,
          dir: 'down',
          dest,
          number: item.mods.number ?? 0,
          isExitOnly: t === 'pipeTransporterGlobalVertEnd',
          exitSide: 'top',
        });
      } else if (t === 'pipeTransporterGlobalHorz') {
        const rawDest = item.mods.pTransDest;
        const dest = rawDest === '0' ? area.id : (rawDest || level.mainArea);
        pipeWarps.push({
          col: c,
          row: r,
          x: centerX,
          y: bottomY,
          dir: 'right',
          dest,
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
        if (t === 'pitTransferStart' && item.mods.pTransDest) {
          pitTransferDest = item.mods.pTransDest === '0' ? area.id : item.mods.pTransDest;
        }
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
        teleporters.push({ col: c, row: r, x: centerX, y: bottomY, kind, number: item.mods.number ?? 0, hit: false });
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
        const isCloud = (item.mods.type || '').includes('Cloud');
        let wTiles = item.mods.width || (isCloud ? 6 : 3);
        if (difficulty === 'hard') {
          wTiles = Math.max(2, wTiles - 2);
        }
        const platType = isCloud ? 'StepConstantRight' : item.mods.type || 'WaveVertical';
        const platformWidth = wTiles * TILE_SIZE;
        const platformAnchorX = c * TILE_SIZE + TILE_SIZE / 2 + shiftX;
        const platformLeftX = platformAnchorX - platformWidth / 2;
        const plat: MovingPlatform = {
          id: nextUid('plat'),
          x: platformLeftX,
          y: r * TILE_SIZE + shiftY,
          width: platformWidth,
          height: 16,
          vx: 0,
          vy: 0,
          baseX: platformLeftX,
          baseY: r * TILE_SIZE + shiftY,
          anchorX: platformAnchorX,
          platformType: platType,
          phase: 0,
          falling: false,
          triggered: false,
          moved: false,
        };
        platforms.push(plat);
        if (platType === 'Pully') {
          pullyPlats.push({ plat, cornerX: c * TILE_SIZE });
        }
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
        const vineColor = t.toLowerCase().includes('blue') ? 'blue' : 'green';
        vines.push({
          id: nextUid('vine'),
          x: centerX,
          y: bottomY,
          topY: bottomY,
          targetTopY: bottomY - TILE_SIZE * 5,
          active: true,
          autoClimb: true,
          yStart: bottomY,
          color: vineColor,
          dest: item.mods.pTransDest || undefined,
          pipeNum: item.mods.number,
          vineDest: item.mods.pTransDest || '',
          vineExitNumber: item.mods.number || 0,
          fromBottom: true,
        });
      } else if (t === 'coin') {
        pickups.push({
          id: nextUid('coin'),
          kind: 'coin',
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

      // 4. Enemies
      let eKind = tokenToEnemyKind(t);
      if (eKind) {
        if (settings.cheats?.allHammerBros && eKind !== 'bowser' && eKind !== 'bowser_fake') {
          eKind = 'hammer_bro';
        } else if (eKind === 'goomba' && settings.goombaReplacementType && settings.goombaReplacementType !== 'goomba') {
          eKind = settings.goombaReplacementType;
        } else if (eKind.startsWith('piranha') && forcePiranhaColor) {
          const isDown = eKind.endsWith('_down');
          eKind =
            forcePiranhaColor === 'red'
              ? isDown
                ? 'piranha_red_down'
                : 'piranha_red'
              : isDown
                ? 'piranha_green_down'
                : 'piranha_green';
        }
        enemies.push(makeEnemy(eKind, centerX, bottomY, item.mods, level.id));
      }

      // 5. Non-solid visual Scenery
      if (
        !tileKind &&
        t !== 'playerStart' &&
        t !== 'halfwayPoint' &&
        t !== 'coin' &&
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
        t !== 'levelExit' &&
        t !== 'gameStateWatch'
      ) {
        scenery.push({ token: t, col: c, row: r, x: c * TILE_SIZE + shiftX, y: r * TILE_SIZE + shiftY, mods: item.mods });
      }
    }
  }

  // Apply Cheats.allGroundIsBricks (Level.as:823)
  if (settings.cheats?.allGroundIsBricks) {
    const flagLimitX = flagpole ? flagpole.x : Infinity;
    const axeLimitX = axe ? axe.x - TILE_SIZE : Infinity;
    const limitX = Math.min(flagLimitX, axeLimitX);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const tile = tiles[r][c];
        if (!tile || tile.kind === 'empty') continue;
        const tok = tile.token;
        if (c * TILE_SIZE >= limitX) continue;
        if (tok.includes('Pipe') || tok.includes('UnbreakableBrick') || tok.includes('BillBlaster')) continue;
        if (tile.kind === 'ground' || tile.kind === 'hard') {
          const topRight = tiles[r - 1]?.[c + 1];
          const hasSidePipeCoin = topRight && topRight.token.includes('PipeEnd');
          tile.kind = 'brick';
          tile.token = 'brick';
          if (hasSidePipeCoin) {
            tile.item = 'Coin';
            tile.coinsLeft = 1;
          }
        }
      }
    }
  }

  // Spawn Piranha Plants on every upright/inverted pipe if piranhaSpawnType is *_all (Level.as:830)
  if (piranhaSpawnType === 'all' || piranhaSpawnType === 'green_all' || piranhaSpawnType === 'red_all') {
    for (const loc of pipeTopLeftLocations) {
      const piranhaKind: EnemyKind =
        forcePiranhaColor === 'red'
          ? loc.upsideDown
            ? 'piranha_red_down'
            : 'piranha_red'
          : loc.upsideDown
            ? 'piranha_green_down'
            : 'piranha_green';
      const exists = enemies.some(
        (en) =>
          en.kind.startsWith('piranha') &&
          Boolean(en.upsideDown) === loc.upsideDown &&
          Math.abs(en.baseX - loc.x) < 12 &&
          Math.abs(en.baseY - loc.y) < 16
      );
      if (!exists) {
        enemies.push(makeEnemy(piranhaKind, loc.x, loc.y, undefined, level.id));
      }
    }
  }

  // Bowser.as:69 MarioBase kills Bowser in 5 fireballs (5000 HP) & Bowser.as:136 bridge xMin/xMax bounds
  let bridgeStartX = Infinity;
  let bridgeEndX = -Infinity;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (tiles[r][c]?.kind === 'bridge') {
        const bx = c * TILE_SIZE;
        if (bx < bridgeStartX) bridgeStartX = bx;
        if (bx > bridgeEndX) bridgeEndX = bx;
      }
    }
  }
  for (const en of enemies) {
    if (en.kind === 'bowser' || en.kind === 'bowser_fake') {
      if (charId === 'mario' || charId === 'luigi') {
        en.hp = 5000;
        en.maxHp = 5000;
      }
      if (en.kind === 'bowser' && bridgeEndX >= bridgeStartX) {
        en.bowserXMin = bridgeStartX + TILE_SIZE * 3;
        en.bowserXMax = bridgeEndX + TILE_SIZE;
      }
    }
  }

  // Pair Pully platforms with pullyCorners (Platform.as:219-261)
  if (pullyPlats.length > 0 && pullyCorners.length > 0) {
    pullyCorners.sort((a, b) => a.x - b.x);
    const meta = new Map<string, { partnerCornerX: number; yMin: number; yMaxTemp: number }>();
    for (const entry of pullyPlats) {
      const idx = pullyCorners.findIndex((pc) => Math.abs(pc.x - entry.cornerX) < TILE_SIZE * 0.6);
      if (idx >= 0) {
        const corner = pullyCorners[idx];
        const partnerIdx = corner.side === 'left' ? idx + 1 : idx - 1;
        const partnerCorner = pullyCorners[partnerIdx];
        const yMin = corner.y + TILE_SIZE;
        const yMaxTemp = Math.max(TILE_SIZE, entry.plat.y - yMin);
        entry.plat.yMin = yMin;
        entry.plat.pulleyYMin = yMin;
        entry.plat.ropeX = corner.x + TILE_SIZE * 0.5;
        entry.plat.ropeTopY = yMin;
        entry.plat.ropeHeight = Math.max(0, entry.plat.y - yMin);
        entry.plat.pullyLoc = 'mid';
        entry.plat.pulleyLoc = 'mid';
        if (partnerCorner) {
          meta.set(entry.plat.id, { partnerCornerX: partnerCorner.x, yMin, yMaxTemp });
        }
      }
    }
    for (const entry of pullyPlats) {
      const m = meta.get(entry.plat.id);
      if (!m) continue;
      const partnerEntry = pullyPlats.find((other) => Math.abs(other.cornerX - m.partnerCornerX) < TILE_SIZE * 0.6);
      if (partnerEntry) {
        const partnerMeta = meta.get(partnerEntry.plat.id);
        entry.plat.partnerId = partnerEntry.plat.id;
        entry.plat.pulleyPartnerId = partnerEntry.plat.id;
        const pMaxTemp = partnerMeta ? partnerMeta.yMaxTemp : m.yMaxTemp;
        const ownMax = m.yMin + m.yMaxTemp + pMaxTemp;
        entry.plat.yMax = ownMax;
        entry.plat.pulleyYMax = ownMax;
        entry.plat.yMid = (m.yMin + ownMax) * 0.5;
        entry.plat.pulleyYMid = entry.plat.yMid;
      }
    }
  }

  // Build water-level PitVacuumZones along bottom pit gaps (Level.as:1698 setUpPitVacs)
  if (areaType === 'water') {
    const botRow = rows - 1;
    let c = 0;
    while (c < cols) {
      if (tiles[botRow][c].kind === 'empty') {
        const startC = c;
        while (c < cols && tiles[botRow][c].kind === 'empty') c++;
        const endC = c - 1;
        const mid = (startC + endC) / 2;
        for (let vc = startC; vc <= endC; vc++) {
          const dir: PitVacuumZone['dir'] =
            vc < mid ? 'right' : vc > mid ? 'left' : 'down';
          pitVacuums.push({
            x: vc * TILE_SIZE,
            y: botRow * TILE_SIZE,
            width: TILE_SIZE,
            height: TILE_SIZE,
            dir,
          });
        }
      } else {
        c++;
      }
    }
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

  if (params.spawnAtCheckpoint && checkpoint && (!checkpoint.locked || settings.cheats?.extraCheckpoints)) {
    spawnX = checkpoint.col * TILE_SIZE + TILE_SIZE / 2;
    spawnY = (checkpoint.row + 1) * TILE_SIZE;
    checkpoint.reached = true;
  }

  const carry = params.carryPlayer ? { ...params.carryPlayer } : undefined;
  let player: HeroEntity;
  if (settings.startWithMushroom && charId !== 'bill' && (!carry || (carry.powerTier ?? 0) === 0)) {
    const nextUpgrades = carry?.upgrades ? [...carry.upgrades] : [];
    if (!nextUpgrades.includes('mushroom')) nextUpgrades.push('mushroom');
    const patchedCarry: Partial<HeroEntity> = {
      ...carry,
      powerTier: Math.max(1, carry?.powerTier ?? 0) as 0 | 1 | 2,
      upgrades: nextUpgrades,
    };
    player = createHeroEntity(charId, charSkin, spawnX, spawnY, patchedCarry);
  } else {
    player = createHeroEntity(charId, charSkin, spawnX, spawnY, carry);
  }

  if (params.spawnAtPipeNumber !== undefined) {
    if (params.spawnAtPipeNumber === -1) {
      const pitEnd = teleporters.find((tp) => tp.kind === 'pitEnd');
      if (pitEnd) {
        player.x = pitEnd.x ?? (pitEnd.col * TILE_SIZE + TILE_SIZE / 2);
        player.y = pitEnd.y ?? (pitEnd.row + 1) * TILE_SIZE;
      }
    } else {
      const destPipe =
        pipeWarps.find((p) => p.isExitOnly && p.number === params.spawnAtPipeNumber) ||
        pipeWarps.find((p) => p.isExitOnly) ||
        pipeWarps.find((p) => p.number === params.spawnAtPipeNumber) ||
        pipeWarps[0];
      if (destPipe) {
        const pipeTopY = destPipe.y !== undefined ? destPipe.y - TILE_SIZE : destPipe.row * TILE_SIZE;
        player.x = destPipe.x ?? (destPipe.col * TILE_SIZE + TILE_SIZE);
        player.y = pipeTopY + player.height;
        exitPipeState = {
          phase: 'exit',
          dir: 'up',
          timer: player.height / 50,
          dest: area.id,
          number: destPipe.number,
          targetY: pipeTopY,
        };
      }
    }
  }
  player.vineHidden = vines.some((vine) => vine.autoClimb && !vine.autoClimbStarted);
  player.inWater = areaType === 'water' || Boolean(settings.cheats?.waterMode);
  if (exitPipeState) player.pipeState = exitPipeState;

  const hasGoalFlag =
    Boolean(flagpole) ||
    scenery.some((sc) => sc.token.toLowerCase().includes('flag') && !sc.token.toLowerCase().includes('flagpole'));
  const hasBigCastle = scenery.some((sc) => sc.token === 'castleBig');
  if (levelExitAnchor && hasGoalFlag && !hasBigCastle) {
    castleFlag = {
      x: levelExitAnchor.x - TILE_SIZE,
      y: levelExitAnchor.y - TILE_SIZE * 4,
      endY: levelExitAnchor.y - TILE_SIZE * 4.85,
    };
  }

  const worldWidth = cols * TILE_SIZE;
  const worldHeight = Math.max(SCREEN_HEIGHT, rows * TILE_SIZE);
  const startCamX = Math.max(0, player.x - 180);

  return {
    mode: 'playing',
    campaignId,
    levelId: level.id,
    areaId: area.id,
    areaType,
    pitTransferDest,
    baseWaterLevel: areaType === 'water',
    themeNum,
    themeSet: setNum,
    score: params.carryScore ?? 0,
    coins: params.carryCoins ?? 0,
    lives: params.carryLives ?? settings.initialLivesCount ?? 3,
    timeLeft: (level.time || 400) + (settings.difficulty === 'easy' ? 100 : 0),
    hurryUp: false,
    stopwatchTimer: 0,
    cameraX: startCamX,
    cameraY: Math.max(0, worldHeight - SCREEN_HEIGHT),
    minCameraX: startCamX,
    cameraScrollsLeft: true,
    worldWidth,
    worldHeight,
    rows,
    cols,
    tiles,
    scenery,
    pipeWarps,
    teleporters,
    spawners,
    platforms,
    springs,
    vines,
    fireBars,
    pitVacuums,
    flagpole,
    axe,
    castleDoor,
    castleFlag,
    checkpoint,
    playerStart,
    player,
    enemies,
    projectiles: [],
    pickups,
    effects: [],
    fireworkQueue: [],
    elapsedTime: 0,
    hitFreezeTimer: 0,
    activeEventBanner: null,
    eventBannerTimer: 0,
    isPlaytestingEditor: Boolean(params.isPlaytestingEditor),
    activeCheats: settings.cheats,
    settingsSnapshot: settings,
    statDeltas: {},
  };
}
