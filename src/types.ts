/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type CampaignId = 'smb' | 'lostLevels' | 'special' | 'custom';
export type Difficulty = 'easy' | 'normal' | 'hard';
export type AreaType =
  | 'normal'
  | 'underGround'
  | 'water'
  | 'castle'
  | 'platform'
  | 'pipeBonus'
  | 'coinHeaven'
  | 'cheepCheep';

export type CharacterId =
  | 'mario'
  | 'luigi'
  | 'link'
  | 'megaman'
  | 'bass'
  | 'samus'
  | 'simon'
  | 'bill'
  | 'ryu'
  | 'sophia';

export type CharacterType = CharacterId;

export type ScreenTheme = 'nes' | 'midnight' | 'forest' | 'gameboy';

export type StatusPropertyTag =
  | 'pierce_armor'
  | 'pierce_always'
  | 'freeze'
  | 'fire'
  | 'explosive'
  | 'knockback'
  | 'stop_time'
  | 'star'
  | 'deflectable'
  | 'mario_fireball';

export type SubWeaponId =
  | 'none'
  // Mario / Luigi
  | 'fire_flower'
  | 'hammer'
  // Link
  | 'boomerang'
  | 'magic_boomerang'
  | 'bomb'
  | 'bow'
  // Mega Man / Bass
  | 'metal_blade'
  | 'pharaoh_shot'
  | 'flame_blast'
  | 'screw_crusher'
  | 'water_shield'
  | 'hard_knuckle'
  | 'super_arm'
  | 'charge_kick'
  | 'magma_bazooka'
  | 'rush_coil'
  // Samus
  | 'missile'
  | 'ice_beam'
  | 'wave_beam'
  | 'bomb_morph'
  // Simon
  | 'dagger'
  | 'axe'
  | 'cross'
  | 'holy_water'
  | 'stopwatch'
  // Bill
  | 'machine_gun'
  | 'spread_gun'
  | 'laser_gun'
  | 'flare_gun'
  // Ryu
  | 'shuriken'
  | 'windmill_shuriken'
  | 'fire_wheel'
  // Sophia
  | 'sophia_missile'
  | 'homing_missile'
  | 'crusher_beam';

export interface CharacterSkinDef {
  skinNum: number;
  name: string;
  hudName?: string;
  princessName?: string;
  sourceGame: string;
  consoleTag: string;
  description?: string;
  isProtoMan?: boolean;
  isGameBoy?: boolean;
  isLance?: boolean;
}

export interface CharacterMeta {
  id: CharacterId;
  charNum: number;
  name: string;
  shortName: string;
  dialogName: string;
  title: string;
  originGame: string;
  consoleTag: string;
  accentColor: string;
  controlsHint: string;
  abilities: string[];
  bmdPrefix: string;
  portraitCid: number;
  charSelEndDur: number;
  defaultPrincess: string;
  defaultSkins: CharacterSkinDef[];
  /** Physical AABB width & height in 512x480 stage space (1 tile = 32px). */
  baseWidth: number;
  baseHeight: number;
  tallHeight: number;
  walkSpeed: number;
  runSpeed: number;
  jumpPower: number;
  gravity: number;
  /** Original character movement constants (stage pixels / second). */
  acceleration?: number;
  runAcceleration?: number;
  groundFriction?: number;
  skidFriction?: number;
  crouchFriction?: number;
  jumpSpeedNormal?: number;
  jumpSpeedRun?: number;
  jumpRunThreshold?: number;
  maxFallSpeed?: number;
  jumpHeightMin?: number;
  jumpHeightNormal?: number;
  jumpHeightRun?: number;
  jumpCutFriction?: number;
  gravityWater?: number;
  jumpPowerWater?: number;
  jumpPowerHighJump?: number;
  jumpPowerWaterHighJump?: number;
  maxFallSpeedWater?: number;
  bouncyPitPower?: number;
  bouncePower?: number;
  hasVariableJump?: boolean;
  instantMove?: boolean;
  preservesAirVxOnRelease?: boolean;
  canSprint?: boolean;
}

export interface MapSkinSetDef {
  skinNum: number;
  name: string;
  shortName: string;
  consoleTag: string;
}

export interface ActionMappings {
  left: string;
  right: string;
  up: string;
  down: string;
  jump: string;
  attack: string;
  run: string;
  start: string;
  select: string;
}

export interface GamepadMappings {
  left: number;
  right: number;
  up: number;
  down: number;
  jump: number;
  attack: number;
  run: number;
  start: number;
  select: number;
}

export interface CampaignLevelSummary {
  id: string;
  time: number;
  mainArea: string;
  hwArea: string;
  lockedCp: boolean;
  areas: Array<{
    id: string;
    type: AreaType;
    music: string;
    width: number;
    height: number;
  }>;
}

export interface TokenModifiers {
  ContainedItem?: string;
  HideOnDifficulties?: string;
  WideCharacter?: 'Hide' | 'Show';
  BadSwimmer?: 'Hide' | 'Show';
  charHorz?: 'Hide' | 'Show';
  charVert?: 'Hide' | 'Show';
  Invisible?: boolean;
  shiftRight?: boolean;
  shiftUp?: boolean;
  pTransDest?: string;
  BowserType?: 'Fireball' | 'FireballHammer' | 'Hammer';
  poorBowserFighter?: boolean;
  number?: number;
  type?: string;
  width?: number;
}

export interface CellTokenItem {
  token: string;
  mods: TokenModifiers;
}

export interface ParsedArea {
  id: string;
  type: AreaType;
  music: string;
  width: number;
  height: number;
  /** Row-major grid [row][col] of stacked token items. */
  grid: CellTokenItem[][];
}

export interface ParsedLevel {
  id: string;
  time: number;
  mainArea: string;
  hwArea: string;
  lockedCp: boolean;
  areas: ParsedArea[];
  rawXml?: string;
}

export type TileKind =
  | 'empty'
  | 'ground'
  | 'brick'
  | 'qblock'
  | 'hard'
  | 'pipe_tl'
  | 'pipe_tr'
  | 'pipe_bl'
  | 'pipe_br'
  | 'pipe_hl'
  | 'pipe_hr'
  | 'bridge'
  | 'blaster'
  | 'lava'
  | 'water'
  | 'ice_block';

export interface TileData {
  kind: TileKind;
  token: string;
  mods: TokenModifiers;
  /** Auto-tile variant key matching SimpleGround / Brick / ItemBlock frames. */
  variant?: string;
  item?: string;
  coinsLeft?: number;
  /** Remaining multi-coin timer in seconds (Brick.as: 6000ms from first hit). */
  multiCoinTimer?: number;
  multiCoinStarted?: boolean;
  multiCoinLastHit?: boolean;
  hitCount?: number;
  bumpOffset?: number;
  bumpVel?: number;
  blasterCooldown?: number;
  broken?: boolean;
  used?: boolean;
  usedBlockType?: string;
  usedInvisible?: boolean;
  hidden?: boolean;
  revealed?: boolean;
}

export interface PipeWarp {
  col: number;
  row: number;
  x?: number;
  y?: number;
  dir: 'down' | 'right' | 'up';
  dest: string; // e.g. 'b', 'a', 'c', '4-1', etc.
  number: number;
  isExitOnly?: boolean;
  exitSide?: 'top' | 'left';
}

export interface TeleporterZone {
  col: number;
  row: number;
  x?: number;
  y?: number;
  kind: 'start' | 'startOne' | 'end' | 'checkpoint' | 'pitStart' | 'pitEnd';
  number: number;
  hit?: boolean;
}

export interface SceneryItem {
  token: string;
  col: number;
  row: number;
  x: number;
  y: number;
  mods: TokenModifiers;
}

export interface SpawnerZone {
  kind:
    | 'lakituStart'
    | 'lakituEnd'
    | 'bulletStart'
    | 'bulletEnd'
    | 'flyingCheepStart'
    | 'flyingCheepEnd'
    | 'bowserFireStart';
  x: number;
  y: number;
  timer?: number;
}

export interface MovingPlatform {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  vx: number;
  vy: number;
  baseX: number;
  baseY: number;
  /** Original XML cell anchor; platform.x/baseX are the rendered left edge. */
  anchorX?: number;
  platformType: string;
  phase: number;
  falling: boolean;
  triggered: boolean;
  charOnPlat?: boolean;
  charOnPlatform?: boolean;
  moved?: boolean;
  /** Paired Pully & PullyRope fields from Platform.as */
  partnerId?: string;
  pullyLoc?: 'top' | 'mid' | 'bottom';
  yMin?: number;
  yMid?: number;
  yMax?: number;
  ropeX?: number;
  ropeTopY?: number;
  ropeHeight?: number;
  pulleyLink?: boolean;
  pulleyPartnerId?: string;
  pulleyYMin?: number;
  pulleyYMid?: number;
  pulleyYMax?: number;
  pulleyLoc?: 'top' | 'mid' | 'bottom';
}

export interface SpringEntity {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  kind: 'green' | 'red';
  compressTimer: number;
  pendingLaunch?: boolean;
  pendingJumpBoost?: boolean;
}

export interface VineEntity {
  id: string;
  x: number;
  y: number;
  topY: number;
  targetTopY: number;
  active: boolean;
  color?: 'green' | 'blue';
  dest?: string;
  pipeNum?: number;
  fromBottom?: boolean;
  autoClimb?: boolean;
  autoClimbStarted?: boolean;
  yStart?: number;
  vineDest?: string;
  vineExitNumber?: number;
}

export interface FireBarEntity {
  id: string;
  x: number;
  y: number;
  angle: number;
  speed: number; // rad/s
  length: number; // number of fireballs (6 or 12)
}

export interface PitVacuumZone {
  x: number;
  y: number;
  dir: 'left' | 'right' | 'down';
  width: number;
  height: number;
}

export interface HeroEntity {
  id: string;
  type: CharacterId;
  skinNum: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  facing: 1 | -1;
  aimX: number; // -1, 0, 1
  aimY: number; // -1 (up), 0, 1 (down)
  onGround: boolean;
  inWater: boolean;
  crouching: boolean;
  /** Mario/Luigi keep their crouch pose and low hitbox during a crouch jump. */
  crouchJump?: boolean;
  /** Original Character.screenScrollPosOffset, applied only to camera threshold checks. */
  screenScrollPosOffset?: number;
  /** Original Sophia.scrollDist, used to ease camera offset between surface changes. */
  screenScrollDist?: number;
  /** Final transform applied when Sophia's original wall-transfer timer completes. */
  sophiaWallTransition?: {
    orientation: 'floor' | 'left-wall' | 'ceiling' | 'right-wall';
    x: number;
    y: number;
    vx: number;
    vy: number;
    reverseScaleX: boolean;
    frameIndex: number;
    platformId?: string;
    platformX?: number;
    platformY?: number;
  };
  sophiaWallTransitionFrameIndex?: number;
  sophiaWallTransitionActive?: boolean;
  sophiaDirectionSyncPending?: boolean;
  sophiaWallTransitionScrollIncrement?: number;
  sophiaWallTransitionFramesRemaining?: number;
  sophiaWallTransitionElapsed?: number;
  sophiaOrientation?: 'floor' | 'left-wall' | 'ceiling' | 'right-wall';
  sophiaViewedUpgrades?: string[];
  sophiaVertical?: boolean;
  sophiaReverseScaleX?: boolean;
  sophiaScaleX?: 1 | -1;
  sophiaSupport?: 'none' | 'floor' | 'left-wall' | 'ceiling' | 'right-wall';
  morphBall: boolean;
  climbingVine: boolean;
  activeVineId?: string;
  vineHidden?: boolean;
  vineId?: string;
  vineExitPending?: boolean;
  vineAutoClimb?: boolean;
  wallClinging: boolean;
  wallSide: -1 | 0 | 1;
  /** Sophia wall/ceiling rotation in degrees (0=floor, 90=leftWall, -90=rightWall, 180=ceiling). */
  wallRotation: 0 | 90 | -90 | 180;
  onPlatform: boolean;
  standingPlatformId?: string;
  standingPlatformX?: number;
  standingPlatformY?: number;
  jumpsRemaining: number;
  maxJumps: number;
  powerTier: 0 | 1 | 2; // 0=base/small, 1=super/mushroom, 2=fire/varia/powered
  hp: number;
  maxHp: number;
  invulnTimer: number;
  starTimer: number;
  wingTimer: number;
  hammerTimer: number;
  hammerFrame?: 'above' | 'side';
  hammerWeaponTimer?: number;
  hammerWeaponFrameTimer?: number;
  hammerWeaponPose?: 'above' | 'side';
  attackTimer: number;
  attackCooldown: number;
  attackStep: number;
  shootAnimTimer: number;
  chargeTimer: number;
  pharaohCharging?: boolean;
  dashTimer: number;
  slideTimer: number;
  hoverFuel: number;
  maxHoverFuel: number;
  sophiaHovering?: boolean;
  sophiaHoverEngaged?: boolean;
  sophiaHoverTransitionTimer?: number;
  sophiaHoverExitTimer?: number;
  sophiaHoverFlameTimer?: number;
  sophiaHoverFlameFrame?: 'big' | 'small';
  sophiaJumpReleased?: boolean;
  sophiaWheelTimer?: number;
  sophiaBaseBounceTimer?: number;
  sophiaBaseBounceOffsetY?: 0 | 2;
  sophiaBaseBounceActive?: boolean;
  sophiaLandingBounceTimer?: number;
  sophiaLandingBouncePose?: boolean;
  sophiaTurnTimer?: number;
  sophiaJumpStartTimer?: number;
  sophiaAimUpProgress?: number;
  sophiaAimPoseTimer?: number;
  sophiaHoverDrainTimer?: number;
  sophiaHoverRechargeTimer?: number;
  /** Generic weapon/ammo resource (hearts, missiles, energy, ninjitsu). */
  ammo: number;
  maxAmmo: number;
  sophiaMissileAmmo?: number;
  sophiaHomingMissileAmmo?: number;
  /** Per-weapon energy bars (Mega Man / Bass MAX_WPN_ENGY = 112). */
  weaponEnergy: Record<string, number>;
  subWeapon: SubWeaponId;
  unlockedWeapons: SubWeaponId[];
  /** Character upgrade flags synced with PickupInfo strings. */
  upgrades: string[];
  /** AS3 StatManager per-character upgrade pool & damage-restore state. */
  upgradeTier?: number;
  availableUpgrades?: string[];
  viewedUpgrades?: string[];
  storedUpgrades?: string[];
  storedViewedUpgrades?: string[];
  storedUpgradeTier?: number | null;
  animTimer: number;
  walkFrame: number;
  jumpSpinTimer: number;
  jumpRise?: boolean;
  sophiaJumpTargetX?: number;
  jumpTargetY?: number;
  jumpMinY?: number;
  jumpReleased?: boolean;
  dead: boolean;
  deathTimer: number;
  /** Pipe transition animation state. */
  pipeState?: {
    phase: 'enter' | 'exit';
    dir: 'down' | 'right' | 'up';
    timer: number;
    dest: string;
    number: number;
    targetY?: number;
  };
  /** Flagpole slide & castle walk state. */
  goalState?: {
    phase: 'sliding' | 'flag_delay' | 'walking' | 'counting' | 'entering' | 'bridge_break' | 'time_bonus' | 'celebrating' | 'done';
    timer: number;
    flagY: number;
    tickAccum?: number;
    fireworkPositions?: Array<{ x: number; y: number }>;
    fireworkIndex?: number;
    fireworkTimer?: number;
    fireworksFinished?: boolean;
    celebrationDuration?: number;
    timeBonusRemaining?: number;
    timeBonusAccumulator?: number;
    fireworkDigit?: number;
    winMusicDelay?: number;
    winMusicRemaining?: number;
    waitForWinMusic?: boolean;
    fireworkTargetX?: number;
  };
  /** Link / Simon / Samus / Bill / MegaMan / Sophia state extras. */
  shieldActive?: boolean;
  samusMissileMode?: boolean;
  doubleShotLevel?: 1 | 2 | 3;
  rapidLevel?: 0 | 1 | 2;
  /** Simon classic trajectory lock & spring state */
  classicSimonLockedVx?: number | null;
  launchedFromGreenSpring?: boolean;
  /** Ryu / MegaMan grabbed brick state */
  carryingBrick?: boolean;
  /** AS3 Hero contact-attack and brickState parity flags */
  linkThrust?: 'up' | 'down';
  linkThrustTimer?: number;
  attackSlide?: boolean;
  jumpSlashActive?: boolean;
  ryuWallJumpNoBrick?: boolean;
  stompedEnemyThisCycle?: boolean;
  /** Coyote / Buffer / Combo / Samus step SFX */
  samusStepTimer?: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  stompCombo: number;
  canSwitchCharTimer: number;
  /** AS3 1000ms freeze/palette powerup & damage transition state */
  transitionTimer?: number;
  transitionDuration?: number;
  transitionKind?: 'grow' | 'shrink' | 'upgrade' | 'damage' | 'bill_electrocute';
  transitionFromTier?: 0 | 1 | 2;
  transitionToTier?: 0 | 1 | 2;
  liftingPickupKind?: string;
  /** AS3 Character.touchLevelExit sets visible = false upon reaching castle door */
  goalHidden?: boolean;
  /** Character Select room celebration & fallen-pose overrides */
  charSelPose?: string;
  charSelFallen?: boolean;
  charSelJason?: { x: number; y: number; vy: number };
}

export type EnemyKind =
  | 'goomba'
  | 'koopa_green'
  | 'koopa_red'
  | 'parakoopa_green'
  | 'parakoopa_green_horiz'
  | 'parakoopa_red'
  | 'beetle'
  | 'spiketop'
  | 'spiny'
  | 'piranha_green'
  | 'piranha_red'
  | 'piranha_green_down'
  | 'piranha_red_down'
  | 'blooper'
  | 'cheep_slow'
  | 'cheep_fast'
  | 'cheep_flying'
  | 'hammer_bro'
  | 'hammer_bro_chase'
  | 'lakitu'
  | 'bullet_bill'
  | 'podoboo'
  | 'bowser'
  | 'bowser_fake'
  | 'crab'
  | 'fly'
  | 'fire_enemy'
  | 'barrel'
  | 'icicle';

export interface EnemyEntity {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  facing: -1 | 1;
  hp: number;
  maxHp: number;
  state: 'active' | 'shell' | 'sliding_shell' | 'squished' | 'dead' | 'frozen';
  stateTimer: number;
  frozenTimer: number;
  hitFlashTimer: number;
  animTimer: number;
  baseX: number;
  baseY: number;
  winged: boolean;
  gravityAffected: boolean;
  gravity?: number;
  angry?: boolean;
  shellSpeed: number;
  noHitShellTimer?: number;
  shellStage?: 1 | 2 | 3;
  shellCombo?: number;
  shootTimer: number;
  jumpTimer: number;
  /** Bowser/SpikeTop/Piranha/Special AI metadata */
  armored: boolean;
  fireImmune: boolean;
  behindGround?: boolean;
  upsideDown?: boolean;
  bowserType?: 'Fireball' | 'FireballHammer' | 'Hammer';
  poorBowserFighter?: boolean;
  /** BowserFake true disguise per world (1=Goomba..7=Lakitu) */
  fakeDisguiseKind?: EnemyKind;
  /** SpikeTop / ceiling/wall crawl orientation (0=floor,1=rightWall,2=ceiling,3=leftWall) */
  crawlDir?: number;
  /** PiranhaGreen/PiranhaRed AS3 state & rise height [0..46] */
  piranhaState?: 'below' | 'rise' | 'above' | 'lower';
  piranhaOffset?: number;
  /** HammerBro AS3 wave/jump/throw/chase state */
  hammerBroChase?: boolean;
  hammerBroPassThrough?: boolean;
  hammerBroHighJump?: boolean;
  hammerBroJumped?: boolean;
  hammerBroJumpStartY?: number;
  hammerBroWalkLeft?: number;
  hammerBroWalkRight?: number;
  hammerBroWindupTimer?: number;
  hammerBroFlying?: boolean;
  /** Bowser/BowserFake AS3 fire/hammer/bridge bounds & timers */
  bowserPrepareTimer?: number;
  bowserAfterFireTimer?: number;
  bowserHammerTimer?: number;
  bowserFirstFire?: boolean;
  bowserXMin?: number;
  bowserXMax?: number;
  bowserFallingBridge?: boolean;
  /** Grounded state tracking for Crab/SpikeTop turn-toward-player on landing */
  prevOnGround?: boolean;
  bounced?: boolean;
  scoreValue: number;
}

export interface ProjectileEntity {
  id: string;
  owner: 'player' | 'enemy';
  kind: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  damage: number;
  facing: -1 | 1;
  age: number;
  maxAge: number;
  bounces: number;
  gravityScale: number;
  properties: StatusPropertyTag[];
  /** Extra fields for boomerang return, spread scale, flare orbit, sword attach, water shield, wave sine */
  orbitAngle?: number;
  orbitRadius?: number;
  baseY?: number;
  phase?: number;
  returning?: boolean;
  releasedShield?: boolean;
  pierceCount?: number;
  hitIds?: string[];
  color?: string;
  /** Sophia missile steering metadata. */
  missileAxis?: 'x' | 'y';
  missileDirection?: -1 | 1;
  missileSpeed?: number;
  targetEnemyId?: string;
  inactiveTimer?: number;
  rotationDeg?: number;
}

export interface PickupEntity {
  id: string;
  kind: string; // e.g. 'mushroom', 'fireFlower', 'star', 'oneUp', 'poisonMushroom', 'coin', 'hammer', 'clock', 'wing', 'hudsonBee', 'atom', 'explodingRabbit', 'charUpgrade', 'rush_companion', 'ammo'
  upgradeKey?: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  emergeTimer: number;
  emergeStartY: number;
  emergeDelay?: number;
  emergeDuration?: number;
  bounces: boolean;
  gravityScale: number;
  age: number;
  fadeAt?: number;
  expiresAt?: number;
  collected: boolean;
  /** AS3 Mushroom.as: stored restorable upgrades attached when lose_some damage spawns a Mushroom. */
  storedUpgrades?: string[];
  storedViewedUpgrades?: string[];
  storedUpgradeTier?: number | null;
  rushState?: 'fall' | 'land' | 'wait' | 'spring' | 'exit';
  rushTimer?: number;
}

export interface EffectEntity {
  id: string;
  kind:
    | 'text'
    | 'brick'
    | 'spark'
    | 'explosion'
    | 'fireball_pop'
    | 'coin_pop'
    | 'firework'
    | 'star_burst'
    | 'slash_arc'
    | 'sophia_explosion'
    | 'canon_smoke'
    | 'bowser_fire_spark';
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  text?: string;
  color?: string;
  scale?: number;
  scoreY?: number;
  destroyOffScreen?: boolean;
  explodedAt?: number;
  explosionX?: number;
  explosionY?: number;
  sophiaExplosionType?: 'bullet' | 'enemy' | 'player';
  clipName?: string;
  clipFps?: number;
  frameStart?: number;
  frameEnd?: number;
  /** Sophia ammo generated after the enemy-death clip reaches its terminal frame. */
  pendingPickup?: PickupEntity;
}

export type GameModeOption = 'standard' | 'single_char' | 'random_char' | 'survival';
export type PowerupModeOption = 'modern' | 'classic';
export type AttackStrengthOption = 'very_weak' | 'weak' | 'normal' | 'strong' | 'very_strong';
export type EnemySpeedOption = 'normal' | 'fast';
export type GoombaReplacementOption =
  | 'goomba'
  | 'koopa_green'
  | 'koopa_red'
  | 'beetle'
  | 'spiny'
  | 'spiketop'
  | 'hammer_bro'
  | 'hammer_bro_chase';
export type DamageResponseOption = 'lose_everything' | 'lose_some' | 'keep';
export type ClassicDamageResponseOption = 'instant_death' | 'lose_everything' | 'lose_current';
export type PiranhaSpawnOption = 'some' | 'all' | 'green_some' | 'green_all' | 'red_some' | 'red_all';
export type ItemDropRateOption = 'very_low' | 'low' | 'normal' | 'high' | 'very_high';
export type CoinSoundOption = 'normal' | 'quiet' | 'off';
export type MusicConsoleOption = 'character' | 'map' | 'nes' | 'snes' | 'gb' | 'random';
export type MusicSetOption = 'character' | 'map' | 'random';

export interface ClassicWeaponsConfig {
  bass: SubWeaponId;
  billFirst: SubWeaponId;
  billSecond: SubWeaponId;
  link: SubWeaponId;
  megaman: SubWeaponId;
  ryuStart: SubWeaponId;
  ryuExtra: SubWeaponId;
  samus: SubWeaponId;
  simonStart: SubWeaponId;
  simonExtra: SubWeaponId;
  sophia: SubWeaponId;
}

export interface CheatSettings {
  unlockedAll: boolean;
  allHammerBros: boolean;
  allWeaponsPierce: boolean;
  allGroundIsBricks: boolean;
  alwaysBreakBricks: boolean;
  bouncyPits: boolean;
  classicSamus: boolean;
  classicScreenScroll: boolean;
  classicSimon: boolean;
  everyoneCanStomp: boolean;
  evilHammerBros: boolean;
  extraCheckpoints: boolean;
  infiniteAmmo: boolean;
  infiniteLives: boolean;
  infiniteTime: boolean;
  invincible: boolean;
  levelSelectUnlocked: boolean;
  waterMode: boolean;
}

export interface StatDelta {
  bricksBroken?: number;
  enemiesStomped?: number;
  enemiesDefeated?: number;
  cheepCheepsDefeated?: number;
  hammerBrosDefeated?: number;
  armoredEnemiesDefeated?: number;
  ammoPickupsCollected?: number;
}

export interface StatProgressState {
  enemiesDefeated: number;
  enemiesStomped: number;
  cheepCheepsDefeated: number;
  hammerBrosDefeated: number;
  continuesUsed: number;
  ammoPickupsCollected: number;
  armoredEnemiesDefeated: number;
  bricksBroken: number;
  unlockedCheatKeys: Array<keyof CheatSettings>;
  beatGameStatus: Record<'smb' | 'lostLevels' | 'special', 'none' | 'easy' | 'normal' | 'hard'>;
}

export interface GameSettingsState {
  difficulty: Difficulty;
  mapDifficulty: Difficulty;
  gameMode: GameModeOption;
  powerupMode: PowerupModeOption;
  mapSkin: number; // 0..16
  randomMapSkin: boolean;
  enemySkin: number; // -1 = match map, -2 = random, or 0..16 (skipping 11)
  interfaceSkin: number; // -1 = match map, -2 = random, or 0..16
  disableSkins: boolean;
  gameBoyFilter: boolean;
  crtScanlines: boolean;
  sfxEnabled: boolean;
  bgmEnabled: boolean;
  sfxVolume: number;
  bgmVolume: number;
  coinSoundType: CoinSoundOption;
  musicConsole: MusicConsoleOption;
  musicSet: MusicSetOption;
  classicUpgrades: boolean;
  classicSpecialInput: boolean;
  classicDamageResponse: ClassicDamageResponseOption;
  classicWeapons: ClassicWeaponsConfig;
  sophiaWeapon?: 'triple_missile' | 'sophia_missile' | 'homing_missile';
  initialLivesCount: 1 | 3 | 5 | 10 | 99;
  attackStrength: AttackStrengthOption;
  enemySpeed: EnemySpeedOption;
  goombaReplacementType: GoombaReplacementOption;
  damageResponse: DamageResponseOption;
  piranhaSpawnType: PiranhaSpawnOption;
  itemDropRate: ItemDropRateOption;
  startWithMushroom: boolean;
  lockFrameRate: boolean;
  tutorials: boolean;
  cheatNotify: boolean;
  perCharSkin: Record<CharacterId, number>;
  enabledCharacters?: Record<CharacterId, boolean>;
  disabledCharSkins?: Partial<Record<CharacterId, number[]>>;
  disabledMapSkins?: number[];
  cheats: CheatSettings;
}

export interface GameState {
  mode: 'title' | 'playing' | 'paused' | 'level_clear' | 'game_over' | 'victory' | 'editor';
  campaignId: CampaignId;
  levelId: string;
  areaId: string;
  areaType: AreaType;
  baseWaterLevel: boolean;
  themeNum: number;
  themeSet: number;
  score: number;
  coins: number;
  lives: number;
  timeLeft: number;
  timeAtGoalTouch?: number;
  hurryUp: boolean;
  stopwatchTimer: number;
  cameraX: number;
  cameraY: number;
  minCameraX: number;
  cameraDisabled?: boolean;
  cameraScrollsLeft?: boolean;
  cameraForceScrollLeft?: boolean;
  cameraPlayerUncentered?: boolean;
  cameraRightScrollOverride?: number;
  cameraLeftScrollOverride?: number;
  cameraLeftScrollPosition?: number;
  cameraRightScrollPosition?: number;
  cameraForceShiftToPlayer?: boolean;
  cameraKeepPlayerOnRight?: boolean;
  cameraAutoScroll?: boolean;
  cameraAutoScrollSpeed?: number;
  worldWidth: number;
  worldHeight: number;
  rows: number;
  cols: number;
  tiles: TileData[][];
  scenery: SceneryItem[];
  pipeWarps: PipeWarp[];
  teleporters: TeleporterZone[];
  pitTransferDest?: string;
  spawners: SpawnerZone[];
  platforms: MovingPlatform[];
  springs: SpringEntity[];
  vines: VineEntity[];
  fireBars: FireBarEntity[];
  pitVacuums: PitVacuumZone[];
  flagpole: {
    x: number;
    topY: number;
    bottomY: number;
    flagY: number;
    triggered: boolean;
    bonus?: number;
    scoreY?: number;
  } | null;
  axe: {
    x: number;
    y: number;
    triggered: boolean;
  } | null;
  castleDoor: {
    x: number;
    y: number;
    castleFlagY?: number;
  } | null;
  castleFlag?: {
    x: number;
    y: number;
    endY: number;
  } | null;
  checkpoint: {
    col: number;
    row: number;
    areaId: string;
    reached: boolean;
    locked?: boolean;
  } | null;
  playerStart: {
    x: number;
    y: number;
  };
  player: HeroEntity;
  enemies: EnemyEntity[];
  projectiles: ProjectileEntity[];
  pickups: PickupEntity[];
  effects: EffectEntity[];
  fireworkQueue?: Array<{ x: number; y: number; timer: number }>;
  elapsedTime: number;
  hitFreezeTimer: number;
  activeEventBanner: string | null;
  eventBannerTimer: number;
  isPlaytestingEditor: boolean;
  activeCheats?: CheatSettings;
  settingsSnapshot?: GameSettingsState;
  /** Accumulated gameplay stat deltas flushed to React StatProgressState */
  statDeltas?: StatDelta;
  /** Bridge collapse animation when axe is touched */
  bridgeCollapse?: {
    tiles: Array<{ row: number; col: number }>;
    timer: number;
  };
  /** Guest attract-mode characters rendered on TitleLevel */
  attractHeroes?: HeroEntity[];
  /** Tutorial IDs triggered during gameplay to drain into the AS3 MessageBox queue */
  pendingTutorials?: string[];
  /** Latched boss BGM track when living Bowser enters the screen */
  bossBgmTrack?: 'BOSS' | 'FINAL_BOSS';
}
