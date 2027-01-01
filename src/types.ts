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

/** Classic Mode weapon preferences persisted by the original GameSettings.megaManWeapon/bassWeapon fields. */
export type MegaManClassicWeaponId =
  | 'super_arm'
  | 'metal_blade'
  | 'hard_knuckle'
  | 'pharaoh_shot'
  | 'charge_kick'
  | 'flame_blast'
  | 'magma_bazooka'
  | 'water_shield'
  | 'screw_crusher';

export type SamusClassicWeaponId = 'ice_beam' | 'wave_beam';
export type RyuClassicWeaponId = 'shuriken' | 'windmill_shuriken' | 'jump_slash' | 'fire_wheel' | 'fire_dragon_ball';
export type SimonClassicWeaponId = 'dagger' | 'axe' | 'holy_water' | 'cross' | 'stopwatch';
export type LinkClassicWeaponId = 'bomb' | 'bow_and_arrow';
export type BillClassicWeaponId = 'flare_gun' | 'laser_gun' | 'machine_gun' | 'spread_gun';
export type ClassicDamageResponse = 'instant_death' | 'lose_everything' | 'lose_current';

export type ScreenTheme = 'nes' | 'midnight' | 'forest' | 'gameboy';

export type StatusPropertyTag =
  | 'pierce_armor'
  | 'pierce_always'
  | 'pierce_on_defeat'
  | 'freeze'
  | 'fire'
  | 'explosive'
  | 'knockback'
  | 'stop_time'
  | 'star'
  | 'deflectable';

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
  | 'super_arm'
  | 'pharaoh_shot'
  | 'charge_kick'
  | 'flame_blast'
  | 'screw_crusher'
  | 'water_shield'
  | 'hard_knuckle'
  | 'rush_coil'
  | 'magma_bazooka'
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
  | 'fire_dragon_ball'
  | 'jump_slash'
  // Sophia
  | 'sophia_missile'
  | 'homing_missile'
  | 'crusher_beam';

export interface CharacterSkinDef {
  /** Original AS3 BMD skin index when the curated menu entry is reindexed. */
  sourceSkinNum?: number;
  /** Original AS3 skin index when this curated port entry maps to one. */

  skinNum: number;
  name: string;
  sourceGame: string;
  consoleTag: string;
  isProtoMan?: boolean;
  isGameBoy?: boolean;
  isLance?: boolean;
}

export interface CharacterMeta {
  id: CharacterId;
  charNum: number;
  name: string;
  title: string;
  originGame: string;
  consoleTag: string;
  accentColor: string;
  controlsHint: string;
  abilities: string[];
  bmdPrefix: string;
  portraitCid: number;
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
  /** Dedicated Special/secondary attack button (Mega Man/Bass source spcBtn). */
  special: string;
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
  special: number;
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
  /** Current Scenery timeline step for animated lava tiles. */
  animationFrame?: number;
  /** Auto-tile variant key matching SimpleGround / Brick / ItemBlock frames. */
  variant?: string;
  item?: string;
  coinsLeft?: number;
  /** Remaining six-second window for a MultiCoin block after its first hit. */
  multiCoinTimer?: number;
  /** Original Brick.lastHit flag: next hit finishes the coin block. */
  multiCoinLastHit?: boolean;
  hitCount?: number;
  bumpOffset?: number;
  bumpVel?: number;
  blasterCooldown?: number;
  broken?: boolean;
  used?: boolean;
  /** Original ground class used for hitResting / hitRestingInvisible art. */
  usedBlockType?: 'brick' | 'qblock';
  usedInvisible?: boolean;
  hidden?: boolean;
  revealed?: boolean;
}

export interface PipeWarp {
  col: number;
  row: number;
  dir: 'down' | 'right' | 'up';
  dest: string; // e.g. 'b', 'a', 'c', '4-1', etc.
  number: number;
  isExitOnly?: boolean;
  exitSide?: 'top' | 'left';
}

export interface TeleporterZone {
  col: number;
  row: number;
  kind: 'start' | 'startOne' | 'end' | 'checkpoint' | 'pitStart' | 'pitEnd';
  number: number;
}

export interface SceneryItem {
  token: string;
  col: number;
  row: number;
  x: number;
  y: number;
  mods: TokenModifiers;
  /** Current MovieClip timeline step retained while this area is inactive. */
  animationFrame?: number;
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
  pulleyLink?: boolean;
  pulleyPartnerId?: string;
  pulleyYMin?: number;
  pulleyYMid?: number;
  pulleyYMax?: number;
  pulleyLoc?: 'top' | 'mid' | 'bottom';
  charOnPlatform?: boolean;
}

export interface SpringEntity {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  kind: 'green' | 'red';
  compressTimer: number;
  /** Player motion saved by AnimatedObject.groundBelow(SpringRed). */
  pendingPlayerVx?: number;
  pendingPlayerX?: number;
}

export interface VineEntity {
  id: string;
  x: number;
  y: number;
  topY: number;
  targetTopY: number;
  active: boolean;
  /** False for a vine spawned from a block; true for a stage-start vine. */
  autoClimb?: boolean;
  autoClimbStarted?: boolean;
  /** Player feet must reach this height before attaching to a block vine. */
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

export type MegaManWeaponEnergyKey =
  | 'superArm' | 'metalBlade' | 'hardKnuckle' | 'rushCoil' | 'pharaohShot'
  | 'chargeKick' | 'flameBlast' | 'magmaBazooka' | 'rushJet' | 'waterShield' | 'screwCrusher';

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
  /** Character.pressJmpBtn() while queued on a spring. */
  springBoost?: boolean;
  /** Ryu's 400ms FLIP_TMR started by springLaunch(). */
  ryuSpringFlipTimer?: number;
  /** Keeps Ryu's five-frame spring flip looping at 30fps until landing. */
  ryuSpringFlipActive?: boolean;
  ryuSpringFlipElapsed?: number;
  /** Ryu's Classic Jump Slash remains active until landing or wall attachment. */
  ryuJumpSlashActive?: boolean;
  /** Enemies contacted in the previous Jump Slash update (source L_HIT_DCT). */
  ryuJumpSlashHitIds?: string[];
  /** Attackable ground tiles contacted in the previous Jump Slash update. */
  ryuJumpSlashHitTileIds?: string[];
  /** Elapsed time since the source Jump Slash start frame. */
  ryuJumpSlashElapsed?: number;
  /** Ryu Classic sword attack's 45ms source frame clock and contact ledgers. */
  ryuSlashElapsed?: number;
  ryuSlashHitIds?: string[];
  ryuSlashHitTileIds?: string[];
  /** Simon's 115ms whip animation clock; contact is active only on attackEnd. */
  simonWhipElapsed?: number;
  simonWhipHitIds?: string[];
  simonWhipHitTileIds?: string[];
  /** Simon's temporary classicMode override after a green-spring launch. */
  launchedFromGreenSpring?: boolean;
  inWater: boolean;
  /** Remaining 10s temporary water-level effect from the original Wing pickup. */
  wingTimer?: number;
  /** Remaining lifetime and 75ms pose timer for the original attached HammerWeapon. */
  hammerWeaponTimer?: number;
  hammerWeaponFrameTimer?: number;
  hammerWeaponPose?: 'above' | 'side';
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
  /** True only while Sophia's timed wall-to-wall animation is running. */
  sophiaWallTransitionActive?: boolean;
  /** Replays held directional inputs after attachToWall() calls setSophiaDirBtns(). */
  sophiaDirectionSyncPending?: boolean;
  sophiaWallTransitionScrollIncrement?: number;
  sophiaWallTransitionFramesRemaining?: number;
  sophiaWallTransitionElapsed?: number;
  /** Sophia's original surface orientation; independent from Ryu wall-cling state. */
  sophiaOrientation?: 'floor' | 'left-wall' | 'ceiling' | 'right-wall';
  /** Sophia upgrades already generated by ItemBlocks, matching StatManager.viewedUpgrades. */
  sophiaViewedUpgrades?: string[];
  /** Original Sophia.vertical movement-axis flag (true on either side wall). */
  sophiaVertical?: boolean;
  /** Original Sophia.revScaleX: visual inversion applied separately from facing. */
  sophiaReverseScaleX?: boolean;
  /** Original Sophia.sophiaScaleX before revScaleX is applied. */
  sophiaScaleX?: 1 | -1;
  /** Surface currently supporting Sophia; none while airborne or detached. */
  sophiaSupport?: 'none' | 'floor' | 'left-wall' | 'ceiling' | 'right-wall';
  morphBall: boolean;
  climbingVine: boolean;
  vineHidden?: boolean;
  vineId?: string;
  /** MegaManBase.vineAnimTmr phase; source climbStart/climbEnd frames advance every 130ms. */
  vineAnimElapsed?: number;
  vineExitPending?: boolean;
  vineAutoClimb?: boolean;
  wallClinging: boolean;
  wallSide: -1 | 0 | 1;
  onPlatform: boolean;
  /** Platform currently supporting the hero, used to apply exact frame-to-frame platform displacement. */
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
  attackTimer: number;
  attackCooldown: number;
  attackStep: number;
  shootAnimTimer: number;
  /** Source MegaManBase Super Arm throw pose timer (200ms shootTmr). */
  superArmThrowTimer?: number;
  /** Airborne Super Arm throws retain their arm pose until landing; Proto Man skins also retain jumpThrow. */
  superArmAirThrowPose?: boolean;
  /** MegaManBase.finalCheck() leaves the arm subclip unchanged outside stand/walk frames. */
  superArmRetainedArmFrame?: 'shoot' | 'throw' | 'fist' | 'standThrow';
  /** Last arm pose explicitly assigned by finalCheck() on grounded stand/walk frames. */
  superArmGroundArmFrame?: 'normal' | 'walk-1' | 'walk-2' | 'walk-3';
  /** MegaManBase.shootStart(stopWalking=true): 200ms movement lock while grounded. */
  stopWhileShootingTimer?: number;
  /** MegaManBase.stopUpdate while an airborne Hard Knuckle appears (5 × 32ms). */
  hardKnuckleStopUpdateTimer?: number;
  chargeTimer: number;
  /** Dedicated Mega Man/Bass Magma Bazooka charge hold (source chargeTmr). */
  magmaBazookaChargeTimer?: number;
  dashTimer: number;
  slideTimer: number;
  /** MegaManBase.slide(): fixed 125px travel endpoint and locked facing direction. */
  slideEndX?: number;
  slideDirection?: -1 | 1;
  slideCeilingExtended?: boolean;
  /** MegaManBase.stopSlide: opposite input under a ceiling ends the slide when clear. */
  slideStopPending?: boolean;
  /** MegaManBase.slide(): one Charge Kick attempt per slide, if equipped and funded. */
  chargeKickSlideStarted?: boolean;
  chargeKickActive?: boolean;
  chargeKickElapsed?: number;
  /** Enemies hit during the previous frame, matching Character.hitIsAllowed(). */
  chargeKickHitIds?: string[];
  chargeKickGroundHitIds?: string[];
  hoverFuel: number;
  maxHoverFuel: number;
  sophiaHovering: boolean;
  /** Sophia's engagedHover state persists after releasing the hover button until deactivation/landing. */
  sophiaHoverEngaged?: boolean;
  /** 60ms hoverTrans wheel transition on the first hover engagement. */
  sophiaHoverTransitionTimer?: number;
  /** 60ms wheel hoverTrans after Sophia deactivates hover on landing/water/damage. */
  sophiaHoverExitTimer?: number;
  /** 25ms wheel timer phase for alternating hover flame frames. */
  sophiaHoverFlameTimer?: number;
  sophiaHoverFlameFrame?: 'big' | 'small';
  sophiaJumpReleased: boolean;
  sophiaWheelTimer?: number;
  /** SophiaBase bounce timer/offset from BASE_VERT_TMR while moving on a surface. */
  sophiaBaseBounceTimer?: number;
  sophiaBaseBounceOffsetY?: 0 | 2;
  sophiaBaseBounceActive?: boolean;
  /** Remaining 60ms BASE_VERT_TMR landing bounce (base offset +4px). */
  sophiaLandingBounceTimer?: number;
  /** Persistent +4px landing pose while landOnGround() runs during ST_WALL_TRANS. */
  sophiaLandingBouncePose?: boolean;
  /** Remaining duration of SophiaBase's two-step direction-change clip. */
  sophiaTurnTimer?: number;
  /** 60ms BASE_VERT_TMR delay between Sophia's jump press and takeoff. */
  sophiaJumpStartTimer?: number;
  /** 0..1 progress of Sophia's 50ms-per-step up-aim chassis/wheel transition. */
  sophiaAimUpProgress?: number;
  sophiaAimPoseTimer?: number;
  sophiaHoverDrainTimer: number;
  sophiaHoverRechargeTimer: number;
  /** Legacy shared resource retained for characters not migrated to typed reserves yet. */
  ammo: number;
  maxAmmo: number;
  /** Original Super Arm Brick held in Mega Man/Bass's arm. */

  superArmCarry?: { variant?: string };
  /** Independent original weapon-energy pools for Mega Man and Bass. */
  megaManWeaponEnergy: Partial<Record<MegaManWeaponEnergyKey, number>>;
  megaManWeaponEnergyMax: number;
  /** Classic Mode attack-button assignment; source StatManager swap state. */
  attackButtonsSwapped?: boolean;
  /** Mega Man's 350ms Classic Mode Select hold timer and completion latch. */
  classicSelectElapsed?: number;
  classicSelectTriggered?: boolean;
  /** Classic Mode secondary Charge Kick toggle from the Special button. */
  chargeKickSecondaryEnabled?: boolean;
  megaManPrimaryEnergyWeapon?: MegaManWeaponEnergyKey;
  megaManEnergyRefillWeapon?: MegaManWeaponEnergyKey;
  megaManEnergyRefillTicksRemaining: number;
  megaManEnergyRefillTimer: number;
  megaManEnergyPickupQueue: number[];
  /** Link's independent bomb and arrow reserves from Link.AMMO_ARR. */
  linkBombAmmo: number;
  linkBombAmmoMax: number;
  linkArrowAmmo: number;
  linkArrowAmmoMax: number;
  /** Classic Samus toggles her primary attack between beam and missiles. */
  samusMissileMode?: boolean;
  /** Samus's independent missile reserve. */
  samusMissileAmmo: number;
  samusMissileAmmoMax: number;
  /** Simon's shared hearts reserve for all subweapons. */
  simonHearts: number;
  simonHeartsMax: number;
  /** Ryu's shared ninjitsu reserve for all subweapons. */
  ryuNinjitsuAmmo: number;
  ryuNinjitsuAmmoMax: number;
  /** Ryu subweapon throw animation; source projectile is created on frame label "-2". */
  ryuThrowTimer?: number;
  ryuThrowWeapon?: 'shuriken' | 'windmill_shuriken' | 'fire_wheel' | 'fire_dragon_ball';
  ryuThrowPose?: 'stand' | 'crouch' | 'fall' | 'climb' | 'climbBackwards';
  ryuThrowFacing?: -1 | 1;
  sophiaMissileAmmo?: number;
  sophiaHomingMissileAmmo?: number;
  subWeapon: SubWeaponId;
  unlockedWeapons: SubWeaponId[];
  /** Character upgrade flags synced with PickupInfo strings. */
  upgrades: string[];
  /** Canonical source pickup IDs whose direct Survival effects were actually applied. */
  survivalObtainedUpgrades?: string[];
  /** Sophia's source StatManager available-upgrade pool, consumed when a block reveals a pickup. */
  sophiaAvailableUpgrades?: string[];
  animTimer: number;
  walkFrame: number;
  /** Samus.flipStartPos: 60px above takeoff; undefined outside an eligible jump. */
  samusFlipStartY?: number;
  /** Samus's flip has crossed the rise threshold and remains active until its exit condition. */
  samusFlipActive?: boolean;
  /** True only when flipStart() began a non-Star Screw Attack color flash. */
  samusScrewAttackFlashActive?: boolean;
  /** Elapsed Screw Attack flash time; source Character.flash() advances at 30fps. */
  samusScrewAttackFlashElapsed?: number;
  /** Bill's source `jumped` flag remains true for the full airborne jump, including descent. */
  billJumped?: boolean;
  /** Original Mario-family fixed apex target and variable-jump state. */
  jumpRise?: boolean;
  /** Sophia wall-jump target along the horizontal normal axis. */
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
  };
  /** Flagpole slide & castle walk state. */
  goalState?: {
    phase: 'sliding' | 'flag_delay' | 'walking' | 'entering' | 'bridge_break' | 'time_bonus' | 'celebrating' | 'done';
    timer: number;
    flagY: number;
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
    winMusicTrack?: 'win' | 'winCastle';
    waitForWinMusic?: boolean;
    fireworkTargetX?: number;
  };
  /** Link / Simon / Samus / Bill / MegaMan / Sophia state extras. */
  shieldActive?: boolean;
  doubleShotLevel?: 1 | 2 | 3;
  rapidLevel?: 0 | 1 | 2;
  /** Bill's six-shot machine-gun burst counter and source 50ms reset timer. */
  billMachineBurstShots?: number;
  billMachinePauseTimer?: number;
  /** Bowser stomp / bounce protection frames. */
  coyoteTimer: number;
  jumpBufferTimer: number;
  stompCombo: number;
  /** Same-update stomp flag used by Goomba/Beetle double-stomp scoring. */
  stompedEnemyThisFrame?: boolean;
  canSwitchCharTimer: number;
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
  /** Link boomerang stop effect; freezes enemy updates for the source-defined 3s. */
  stoppedTimer?: number;
  hitFlashTimer: number;
  /** Original Enemy.MIN_HIT_DELAY_TMR used by Ryu's windmill shuriken on hRect2. */
  ryuHitDelayTimer?: number;
  animTimer: number;
  baseX: number;
  baseY: number;
  winged: boolean;
  gravityAffected: boolean;
  /** Per-enemy gravity override used by original Brick.gBounceHit reactions. */
  gravity?: number;
  /** Crab enters its faster angry state after a block bounce. */
  angry?: boolean;
  /** Consecutive enemy defeats credited to this kicked Koopa shell. */
  shellEnemyHits?: number;
  /** Source Enemy.die() entities persist until they leave the viewport. */
  deathOffscreen?: boolean;
  /** Source death clip replaces the enemy sprite until its MovieClip ends. */
  deathVisualHandled?: boolean;
  shellSpeed: number;
  shootTimer: number;
  jumpTimer: number;
  /** Fly.as grounded cycle and takeoff reference. */
  flyOnGround?: boolean;
  flyJumpStartY?: number;
  /** Bowser axe bridge lifecycle; active enemies remain alive while falling. */
  bowserBridgePhase?: 'breaking' | 'falling';
  bowserBridgeFrame?: 'fallStart' | 'fallEnd';
  /** Bowser.die() selects die_ + Level.worldNum. */
  bowserDeathLabel?: string;
  /** Bowser/SpikeTop/Piranha metadata */
  armored: boolean;
  /** Original PR_PIERCE_PAS threshold; 0 means no armor-piercing resistance. */
  pierceResistance?: number;
  fireImmune: boolean;
  /** Original AnimatedObject.behindGround depth flag (e.g. pipe Piranhas). */
  behindGround?: boolean;
  upsideDown?: boolean;
  bowserType?: 'Fireball' | 'FireballHammer' | 'Hammer';
  scoreValue: number;
}

export interface LavaFireBallEntity {
  id: string;
  x: number;
  /** Center-based coordinates, matching Projectile's inherited hitbox contract. */
  y: number;
  vy: number;
  width: number;
  height: number;
  waitTimer: number;
  rising: boolean;
  animTimer: number;
}

/** Stable source-attack identity, separate from presentation/projectile kind. */
export type AttackId =
  | 'mario_fireball'
  | 'mario_hammer'
  | 'bill_normal_shot'
  | 'bill_machine_gun'
  | 'bill_spread'
  | 'bill_laser'
  | 'bill_flare'
  | 'sophia_normal_shot'
  | 'sophia_hyper_shot'
  | 'sophia_crusher_shot'
  | 'sophia_triple_missile'
  | 'sophia_homing_missile'
  | 'megaman_buster'
  | 'bass_buster'
  | 'megaman_charge_shot'
  | 'megaman_weak_charge_shot'
  | 'megaman_metal_blade'
  | 'megaman_pharaoh_shot'
  | 'megaman_charge_kick'
  | 'megaman_flame_blast'
  | 'megaman_magma_bazooka'
  | 'megaman_magma_bazooka_charge'

  | 'megaman_hard_knuckle'
  | 'megaman_screw_crusher'

  | 'megaman_water_shield'
  | 'megaman_super_arm'
  | 'megaman_super_arm_debris'
  | 'samus_screw_attack'
  | 'samus_missile'
  | 'samus_morph_bomb'
  | 'samus_beam'
  | 'samus_ice_beam'
  | 'samus_wave_beam'
  | 'link_sword'
  | 'link_boomerang'
  | 'link_bomb'
  | 'link_arrow'
  | 'link_sword_beam'
  | 'simon_whip'
  | 'simon_dagger'
  | 'simon_axe'
  | 'simon_cross'
  | 'simon_holy_water'
  | 'simon_holy_water_flame'
  | 'ryu_slash'
  | 'ryu_jump_slash'
  | 'ryu_shuriken'
  | 'ryu_windmill_shuriken'
  | 'ryu_fire_wheel'
  | 'ryu_fire_dragon_ball';

export interface ProjectileEntity {
  id: string;
  owner: 'player' | 'enemy';
  kind: string;
  /** Source attack identity used for enemy-specific combat rules. */
  attackId?: AttackId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  /** Source HRect geometry, independent from the rendered MovieClip bounds. */
  hitboxWidth?: number;
  hitboxHeight?: number;
  hitboxOffsetX?: number;
  hitboxOffsetY?: number;
  damage: number;
  facing: -1 | 1;
  age: number;
  maxAge: number;
  /** Hard Knuckle's 5-frame, 32ms appearance animation before it can hit/move. */
  startupTimer?: number;
  startupElapsed?: number;
  bounces: number;
  gravityScale: number;
  properties: StatusPropertyTag[];
  /** Source Flame Blast ground-contact transition into its 15-frame flame burst. */
  flameBlastExploded?: boolean;
  flameBlastElapsed?: number;
  /** Enemies currently overlapping Flame Blast; reset after separation like source hit dictionaries. */
  flameBlastHitIds?: string[];
  /** Block contacts currently overlapping the Flame Blast bullet; cleared on separation. */
  flameBlastHitTileIds?: string[];
  /** Original Screw Crusher attackObjNonPiercing() sets stopHit after its first enemy contact. */
  screwCrusherStopHit?: boolean;
  /** Original Metal Blade attackObjNonPiercing() sets stopHit after its first deflection. */
  metalBladeStopHit?: boolean;
  /** Source StatFxFreeze duration in seconds; defaults to the generic 4.5s effect. */
  freezeDuration?: number;
  /** Original PR_PIERCE_AGG numeric strength; absent values use the source default 0. */
  pierceStrength?: number;
  /** Ryu Windmill Shuriken's spring side and reversal state around its owner. */
  ryuWindmillOnRightSide?: boolean;
  ryuWindmillReverse?: boolean;
  /** Windmill's source C_HIT_DCT/L_HIT_DCT de-duplication for attackable tiles. */
  ryuWindmillHitTileIds?: string[];
  /** Extra fields for boomerang return, spread scale, flare orbit, sword attach, water shield */
  orbitAngle?: number;
  orbitRadius?: number;
  orbitDirection?: -1 | 1;
  stopHit?: boolean;
  waterShieldExpanding?: boolean;
  waterShieldExpandX?: number;
  waterShieldExpandY?: number;
  returning?: boolean;
  /** Simon Cross source distance-triggered return lifecycle. */
  simonCrossTurnX?: number;
  simonCrossDirection?: -1 | 1;
  simonCrossAccelerationStarted?: boolean;
  /** Link boomerang source position and original outbound-turn parameters. */
  boomerangStartX?: number;
  boomerangStartY?: number;
  boomerangTurnDistance?: number;
  boomerangFollowAcceleration?: number;
  boomerangFrictionStarted?: boolean;
  pierceCount?: number;
  hitIds?: string[];
  color?: string;
  /** Pharaoh Balloon delayed visibility, charge tier, and attached/detached lifecycle. */
  visible?: boolean;
  pharaohChargeLevel?: 0 | 1 | 2;
  pharaohAttached?: boolean;
  pharaohDetached?: boolean;
  /** Source stopHit flag after the balloon's first enemy deflection. */
  pharaohStopHit?: boolean;
  pharaohReleasePending?: boolean;
  pharaohLaunchFacing?: -1 | 1;
  pharaohLaunchUp?: boolean;
  pharaohLaunchDown?: boolean;
  /** Sophia missile steering metadata. */
  missileAxis?: 'x' | 'y';
  missileDirection?: -1 | 1;
  missileSpeed?: number;
  targetEnemyId?: string;
  inactiveTimer?: number;
  rotationDeg?: number;
  /** Bill laser trailing segments stay hidden and non-colliding until they reach the leader's activation point. */
  laserActive?: boolean;
  laserAppearX?: number;
  laserAppearY?: number;
  /** Bill spread projectile's Flash scaleX/scaleY growth, capped at 1.6. */
  spreadScale?: number;
  /** Bill's source FL_END state holds the projectile for 50 ms after a confirmed hit. */
  billHitTimer?: number;
  /** Bill flare's invisible linear center and visible orbit phase. */
  flareCenterX?: number;
  flareCenterY?: number;
  flareAngle?: number;
  flareRotationDirection?: -1 | 1;
  /** Super Arm Brick payload and one-time impact guard. */
  superArmBrickVariant?: string;
  superArmImpactHandled?: boolean;
}

export interface PickupEntity {
  id: string;
  kind: string; // e.g. 'mushroom', 'fireFlower', 'star', 'oneUp', 'poisonMushroom', 'coin', 'hammer', 'clock', 'wing', 'hudsonBee', 'atom', 'explodingRabbit', 'charUpgrade'
  upgradeKey?: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  emergeTimer: number;
  /** Optional delay before Brick.exitBrickStart() begins moving the pickup upward. */
  emergeDelay?: number;
  /** Duration of the original 40px/s pickup rise from one tile below its block. */
  emergeDuration?: number;
  emergeStartY: number;
  bounces: boolean;
  gravityScale: number;
  age: number;
  /** Optional original drop lifetime: fadeAt begins alpha reduction; expiresAt removes it. */
  fadeAt?: number;
  expiresAt?: number;
  collected: boolean;
  /** Original Pickup.boomerangGrabbable contract; false for NON_ pickups such as vines. */
  boomerangGrabbable?: boolean;
  /** Active Link boomerang holding this pickup (equivalent to Pickup.stopHit). */
  boomerangCapturedBy?: string;
}

export interface EffectEntity {
  id: string;
  kind: 'text' | 'brick' | 'spark' | 'explosion' | 'fireball_pop' | 'coin_pop' | 'firework' | 'star_burst' | 'slash_arc' | 'sophia_explosion' | 'enemy_death_clip' | 'bridge_break_clip';
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  text?: string;
  color?: string;
  scale?: number;
  sophiaExplosionType?: 'bullet' | 'enemy' | 'player';
  /** Source character-specific Enemy.die() MovieClip timeline. */
  deathClipName?: string;
  deathClipFrameStart?: number;
  deathClipFrameEnd?: number;
  deathClipFrameInterval?: number;
  /** SamusSimpleGraphics spawns four SamusGuts pieces for non-normal/non-wave hits. */
  deathClipGravity?: number;
  deathClipEndX?: number;
  /** BowserBridge.startBreak() timeline. */
  bridgeClipFrameStart?: number;
  bridgeClipFrameEnd?: number;
  bridgeClipFrameInterval?: number;
  frameStart?: number;
  frameEnd?: number;
  /** Sophia ammo generated after the enemy-death clip reaches its terminal frame. */
  pendingPickup?: PickupEntity;
  /** FlyingCoin transitions into its stationary CoinExplosion clip at this age. */
  explodedAt?: number;
  explosionX?: number;
  explosionY?: number;
  scoreY?: number;
  /** Original BrickPiece.destroyOffScreen lifecycle. */
  destroyOffScreen?: boolean;
}

export type GameModeOption = 'standard' | 'single_char' | 'random_char' | 'survival';
export type PowerupModeOption = 'modern' | 'classic';
export type AttackStrength = 'veryWeak' | 'weak' | 'normal' | 'strong' | 'veryStrong';

export interface CheatSettings {
  unlockedAll: boolean;
  levelSelectUnlocked: boolean;
  invincible: boolean;
  infiniteLives: boolean;
  infiniteTime: boolean;
  infiniteAmmo: boolean;
  allWeaponsPierce: boolean;
  alwaysBreakBricks: boolean;
  everyoneCanStomp: boolean;
  waterMode: boolean;
}

export interface GameSettingsState {
  difficulty: Difficulty;
  /** Original GameSettings.attackStrength; applied during the coordinated combat migration. */
  attackStrength: AttackStrength;
  gameMode: GameModeOption;
  powerupMode: PowerupModeOption;
  mapSkin: number; // 0..16
  /** Original MusicSets enum: CHARACTER=0, MAP=1, RANDOM=2. */
  musicSet?: 0 | 1 | 2;
  /** Original ConsoleType enum: NES=0, SNES=1, GB=2, CHARACTER=3, MAP=4, RANDOM=5. */
  musicType?: 0 | 1 | 2 | 3 | 4 | 5;
  randomMapSkin: boolean;
  enemySkin: number; // -1 = match map, or 0..15
  interfaceSkin: number; // -1 = match map, or 0..16
  gameBoyFilter: boolean;
  crtScanlines: boolean;
  sfxEnabled: boolean;
  bgmEnabled: boolean;
  sfxVolume: number;
  bgmVolume: number;
  classicUpgrades: boolean;
  /** Original GameSettings.classicDamageResponse; resetClassicSettings() defaults to Lose Everything. */
  classicDamageResponse: ClassicDamageResponse;
  /** Original GameSettings.linkWeapon; source default is Bomb. */
  linkWeapon: LinkClassicWeaponId;
  /** Original GameSettings.billFirstWeapon; source default is Machine Gun. */
  billFirstWeapon: BillClassicWeaponId;
  /** Original GameSettings.billSecondWeapon; source default is Spread. */
  billSecondWeapon: BillClassicWeaponId;
  /** Original GameSettings.megaManWeapon preference; defaults to Metal Blade. */
  megaManWeapon: MegaManClassicWeaponId;
  /** Original GameSettings.bassWeapon preference; defaults to Water Shield. */
  bassWeapon: MegaManClassicWeaponId;
  /** Original GameSettings.samusWeapon preference; defaults to Wave Beam. */
  samusWeapon: SamusClassicWeaponId;
  /** Original GameSettings.ryuStartWeapon / ryuExtraWeapon preferences. */
  ryuStartWeapon: RyuClassicWeaponId;
  ryuExtraWeapon: RyuClassicWeaponId;
  /** Original GameSettings.simonStartWeapon / simonExtraWeapon preferences. */
  simonStartWeapon: SimonClassicWeaponId;
  simonExtraWeapon: SimonClassicWeaponId;
  /** Original GameSettings.sophiaWeapon preference for classic Fire Flower upgrades. */
  sophiaWeapon: 'triple_missile' | 'homing_missile';
  classicSpecialInput: boolean;
  tutorials: boolean;
  cheatNotify: boolean;
  perCharSkin: Record<CharacterId, number>;
  cheats: CheatSettings;
}

export interface SceneryAnimationClock {
  slowestTicks: number;
  superSlowestTicks: number;
  slowestRemaining: number;
  superSlowestRemaining: number;
}

export interface GameState {
  mode: 'title' | 'playing' | 'paused' | 'level_clear' | 'game_over' | 'victory' | 'editor';
  campaignId: CampaignId;
  levelId: string;
  areaId: string;
  /** Main area identifier used to preserve the original primary/secondary music players. */
  mainAreaId?: string;
  areaType: AreaType;
  themeNum: number;
  themeSet: number;
  score: number;
  /** Original StatManager enemy-death counters. */
  numEnemiesDefeated?: number;
  numArmoredEnemiesDefeated?: number;
  coins: number;
  lives: number;
  timeLeft: number;
  hurryUp: boolean;
  /** True while the original 100-second warning track plays before hurry music. */
  timeWarningIntro?: boolean;
  stopwatchTimer: number;
  cameraX: number;
  cameraY: number;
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
  /** Next odd/even day-wave label, carried across Level/area rebuilds. */
  nextSceneryWaveVariant: 'odd' | 'even';
  pipeWarps: PipeWarp[];
  teleporters: TeleporterZone[];
  spawners: SpawnerZone[];
  platforms: MovingPlatform[];
  springs: SpringEntity[];
  vines: VineEntity[];
  fireBars: FireBarEntity[];
  flagpole: {
    x: number;
    topY: number;
    bottomY: number;
    flagY: number;
    triggered: boolean;
  } | null;
  axe: {
    x: number;
    y: number;
    triggered: boolean;
    /** elapsedTime when BowserAxe.touchPlayer() enters its hit animation. */
    triggeredAt?: number;
  } | null;
  castleDoor: {
    x: number;
    y: number;
  } | null;
  /** Castle flag, raised after clearing a flagpole level (AS3 Level/CastleFlag). */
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
  } | null;
  playerStart: {
    x: number;
    y: number;
  };
  player: HeroEntity;
  enemies: EnemyEntity[];
  lavaFireBalls: LavaFireBallEntity[];
  projectiles: ProjectileEntity[];
  pickups: PickupEntity[];
  effects: EffectEntity[];
  elapsedTime: number;
  /** Shared Level-scoped Scenery timer streams (130ms and 280ms). */
  sceneryAnimation: SceneryAnimationClock;
  hitFreezeTimer: number;
  activeEventBanner: string | null;
  eventBannerTimer: number;
  isPlaytestingEditor: boolean;
  activeCheats?: CheatSettings;
  /** Immutable settings snapshot used by simulation rules for this run. */
  settingsSnapshot?: GameSettingsState;
  /** Bridge collapse animation when axe is touched */
  bridgeCollapse?: {
    tiles: Array<{ row: number; col: number }>;
    timer: number;
  };
}
