import { DEL, timerPeriod } from '../core/animTiming.ts';
import { TILE } from '../core/tiles.ts';
import { World } from '../core/world.ts';
import type { Rules } from '../core/rules.ts';
import type { BrickState } from '../core/blocks.ts';
import type { Area } from '../core/levelParser.ts';
import { Spring, platformCeiling, platformSide, PLATFORM_HEIGHT, type MovingPlatform } from '../core/platforms.ts';
import * as W from '../core/water.ts';

/**
 * Fisica de Mario portada de MarioBase.as / Mario.as (unidades originales: px y px/s, tile = 32 px).
 * Caminar/correr, derrape, salto variable, colision con tiles y nado (4J).
 * x = centro horizontal, y = pies. Eje Y hacia abajo.
 */
export interface Input { left: boolean; right: boolean; run: boolean; jump: boolean; down?: boolean; up?: boolean }

// Constantes (Mario.as / MarioBase.as)
const GRAVITY = 1500;
const AX = 350;
const MAX_WALK = 175;
const MAX_RUN = 300;
const MIN_WALK_SPEED = 40;
const FX_WALK = 0.075;
const FX_SKID = 0.03;
const FX_RUN_TO_WALK = 0.02;
const FY = 0.000001;
const VY_MAX_FALL = 600;
const JUMP_RUN_VX = 175;
const JUMP = { normal: { speed: 400, height: 84 }, run: { speed: 420, height: 112 } };
const JUMP_HEIGHT_MIN = 38;

/** Cajas de colision (HRect del atlas, MarioMc): chico stand_1, grande stand_2, agachado crouch_2. */
export interface HitSize { w: number; h: number }
/** Character.STUCK_IN_WALL_SHIFT: px per FRAME Mario is pushed out when stuck inside solid tiles. The original runs at 30 fps by default (FRAME_RATE_LOCKED), so this is 90 px/s. */
const STUCK_IN_WALL_SHIFT = 3;
const ORIGINAL_FPS = 30;

export const DEFAULT_HITBOXES: Record<'small' | 'big' | 'crouch', HitSize> = {
  small: { w: 26, h: 30 }, big: { w: 26, h: 56 }, crouch: { w: 26, h: 30 },
};

// Transiciones (MarioBase.as / Character.as)
export const DIE_FREEZE = 0.25;       // DIE_FREEZE_TMR_DUR
export const DIE_BOOST = 500;         // DIE_BOOST
export const DIE_GRAVITY = 1200;      // DIE_GRAVITY
export const DIE_VY_MAX = 540;        // DIE_VY_MAX_PSV
export const DIE_RESPAWN = 3.0;       // DIE_TMR_DEL_NORMAL / _PIT
export const INVULN_TIME = 1.25;      // noDamageTmrDur
/** Max px Mario is moved down when he grows with his head inside a ceiling (big hit height - small hit height + margin). */
const GROW_DROP_MAX = 32;

/** Freeze while big Mario powers up to fire (Character.FREEZE_GAME_TMR_DEL) and palette flash period (ANIM_FAST_TMR approx). */
export const POWER_UP_FREEZE = 1;
export const POWER_FLASH_TIME = timerPeriod(DEL.FAST) / 1000;
/** Character.STAR_PWR_TMR_1/2/3_DUR (9500 / 1200 / 1300 ms): fast flash, then slow flash while the music ends, then the power ends. */
export const STAR_FAST_TIME = 9.5;
export const STAR_TOTAL_TIME = 9.5 + 1.2 + 1.3;
export const STAR_SLOW_FLASH_TIME = timerPeriod(DEL.SLOW) / 1000; // STAR_PWR_SLOW_FLASH_ANIM_TMR // Character.flashAnimTmr = ANIM_FAST_TMR
export const GROW_FRAME_TIME = 0.05;  // ANIM_MIN_FAST_TMR (50 ms) por frame de growStart..growEnd
export const HURT_FRAME_TIME = 0.075; // ANIM_MODERATE_TMR (75 ms) por frame de takeDamageStart..End
export type Power = 'small' | 'big';
export type Phase = 'normal' | 'powering' | 'growing' | 'shrinking' | 'dying' | 'flagSlide' | 'pipe' | 'vine';
export type PipeMode = 'enterV' | 'enterH' | 'exitV';
/** Character.vertPipeSpeed / horzPipeSpeed (px/s). */
const PIPE_SPEED = 50;

/** Duration of the throwing pose after a fireball (SHOOT_TMR = CustomTimer(75, 1)). */
export const SHOOT_POSE_TIME = 0.075;

/** Max px Mario may be below a ledge top and still be lifted onto it when running into it. */
const SINK_FORGIVENESS = 6;

/** HitTester.CORNER_ROUNDING_AMOUNT: a head that clips a corner by less than this slides past it. */
const CORNER_ROUNDING = 9;

export class Mario {
  x = 0; y = 0; vx = 0; vy = 0;
  facing: 1 | -1 = 1;
  onGround = false;
  /** Platform Mario stood on at the end of the last step (carried along on the next one). */
  private standingOn: MovingPlatform | Spring | null = null;
  /** Spring state (Character.springBoost): a jump press while compressing a spring boosts the launch. */
  springBoost = false;
  onSpring = false;
  private prevStanding: MovingPlatform | Spring | null = null;
  /** Pared invisible izquierda (borde izquierdo de la camara). null = desactivada. */
  wallX: number | null = null;
  /** Right end of where he can walk (the game sets it every step). */
  wallRight: number | null = null;
  /** true si la pared lo dejo atrapado contra un solido en este paso (aplastado). */
  crushed = false;
  private vxMax = MAX_WALK;
  private jumpRise = false;
  private jumpEnd = 0;
  private jumpEndMin = 0;
  private releasedJump = true;
  private frictionY = false;
  private jumpHeld = false;

  // Estado de apariencia y transiciones
  power: Power = 'small';
  phase: Phase = 'normal';
  phaseTime = 0;
  invuln = 0;
  /** "When Hit" (ClassicDamageResponse). */
  whenHit: Rules['whenHit'] = 'previousState';
  /** The `powering` flash is a hit that took the fire flower: the no-damage time follows it. */
  private hurtFlash = false;
  /** Title screen demo (Character.takeNoDamage). */
  invincible = false;
  /** Seconds since the star was taken (-1 = no star power) and Character.flash tick counter of its palette cycle. */
  starT = -1;
  starTick = 0;
  private starAcc = 0;
  get star(): boolean { return this.starT >= 0; }
  /** Character.starPwrBgmShouldBePlaying: the star song ends before the invincibility does (starPwrTmr3). */
  get starMusic(): boolean { return this.starT >= 0 && this.starT < STAR_FAST_TIME + 1.2; }
  crouching = false;
  /** Up is held with no other direction: standing still he looks up (FL_STAND_UP). */
  lookingUp = false;
  skidding = false;
  hitboxes = { ...DEFAULT_HITBOXES };
  /** duraciones de las animaciones de crecer/dano (segundos); la escena las fija desde el atlas */
  growDuration = 13 * GROW_FRAME_TIME;
  hurtDuration = 20 * HURT_FRAME_TIME;
  needsRespawn = false;
  private pitDeath = false;
  private dieLaunched = false;
  /** El skin tiene frame de agacharse pequeno (crouch_1 con graficos); si no, chico no puede agacharse. */
  canCrouchSmall = false;
  /** Poder de flor de fuego (la pluma de algunos skins solo se muestra con el). Los proyectiles son de la Fase 4. */
  fire = false;
  private fireAfterGrow = false;
  /** Seconds left of the throwing pose (MarioBase.SHOOT_TMR, 75 ms). */
  shootTime = 0;
  /** Called when a fireball is thrown. */
  shoot(): void { this.shootTime = SHOOT_POSE_TIME; }
  /** False once Mario has entered the castle (end of level). */
  visible = true;

  // ---- Water (4J) ----
  /** The Wing forces the level to behave as water (Level.forceWaterLevel). */
  private wingWater = false;
  /** Head below the surface (only meaningful while `waterLevel`). */
  underWater = false;
  /** Character._canStomp = false: set under water, cleared only when the Wing ends or the character is rebuilt. */
  noStomp = false;
  /** Seconds since the last paddle stroke (-1 = floating) and which of the two animations it uses. */
  stroke = -1;
  strokeFast = false;
  /** Gravity on land: 1500, or 1400 after the Wing (Character.forceNonwaterStats). */
  landGravity = GRAVITY;
  private pulledX = 0;
  private pulledDown = false;
  private vacArea: Area | null = null;
  private vacs: W.PitVacuum[] = [];
  get waterLevel(): boolean { return this.wingWater || this.area.type === 'water'; }
  private get swimming(): boolean { return this.waterLevel && this.underWater; }
  /** Wing pickup: Level.forceWaterLevel + Character.forceWaterStats. */
  forceWater(): void { this.wingWater = true; this.underWater = true; this.noStomp = true; this.jumpRise = false; this.frictionY = false; this.stroke = -1; }
  /** The Wing ran out (a water area stays water). */
  forceNonwater(): void {
    if (!this.wingWater) return;
    this.wingWater = false;
    if (this.area.type === 'water') return;
    this.underWater = false; this.noStomp = false; this.stroke = -1; this.landGravity = W.AFTER_WING_GRAVITY;
  }
  /** Cheats.waterMode: forceWaterLevel while it is on, forceNonwaterLevel when it is switched off. */
  private cheatWater = false;
  private checkWaterMode(): void {
    const on = this.world.state.cheats.waterMode === true;
    if (on && !this.wingWater) this.forceWater();
    else if (!on && this.cheatWater) this.forceNonwater();
    this.cheatWater = on;
  }
  /** Forgets every water state (new area or new life: the original builds a new character). */
  private dry(): void { this.wingWater = false; this.underWater = false; this.noStomp = false; this.stroke = -1; this.landGravity = GRAVITY; }

  private updateSurface(): void {
    if (!this.waterLevel) return;
    this.underWater = this.y - this.hitH > W.SURFACE_Y;
    if (this.underWater) this.noStomp = true;
  }

  /** PitVacuum.pull: every column over a pit drags Mario down and towards the middle of it, at any height. */
  private pull(dt: number): void {
    this.pulledX = 0; this.pulledDown = false;
    if (this.vacArea !== this.area) { this.vacArea = this.area; this.vacs = W.pitVacuums(this.area); }
    const l = this.x - this.hitW / 2, r = this.x + this.hitW / 2;
    let left = false, right = false;
    for (const v of this.vacs) {
      if (r < v.col * TILE || l > (v.col + 1) * TILE) continue;
      if (v.dir < 0 && !left) { left = true; this.vx -= W.VAC_PULL_X * dt; }
      else if (v.dir > 0 && !right) { right = true; this.vx += W.VAC_PULL_X * dt; }
      this.pulledDown = true;
    }
    this.pulledX = left || right ? 1 : 0;
  }

  private area: Area;
  private world: World;
  constructor(area: Area, world: World = new World(area)) { this.area = area; this.world = world; }
  /** Swaps the world (the level is rebuilt after a death, as the original reloads it). */
  attach(world: World, area?: Area): void { this.world = world; if (area) this.area = area; }

  /** Pipe sequence (3F): `pipeMode` is set while Mario slides in or out of a pipe; `pipeDone` once he is fully inside. */
  pipeMode: PipeMode | null = null;
  pipeDone = false;
  private pipeRef = 0;
  /** Starts sinking into a pipe (`enterV`: down, `enterH`: right) or rising out of one (`exitV`; `top` = pipe mouth y). */
  startPipe(mode: PipeMode, top = 0): void {
    if (this.phase === 'dying') return;
    this.world.state.sfx.add('pipe');
    this.phase = 'pipe'; this.pipeMode = mode; this.pipeDone = false; this.phaseTime = 0;
    this.vx = 0; this.vy = 0; this.crouching = false; this.skidding = false; this.jumpRise = false;
    // Done when the head passes the starting feet line / the body passes the starting right edge.
    this.pipeRef = mode === 'enterV' ? this.y : mode === 'enterH' ? this.x + this.hitW / 2 : top;
  }
  /** Teleports Mario (new area) keeping power, state and facing. */
  relocate(x: number, y: number): void {
    Object.assign(this, { x, y, vx: 0, vy: 0, onGround: false, standingOn: null, visible: true, phase: 'normal', pipeMode: null, pipeDone: false, phaseTime: 0 });
    this.dry();
  }

  get hitW(): number { return this.currentHit().w; }
  get hitH(): number { return this.currentHit().h; }
  /** true mientras una transicion congela el resto del mundo (como freezeGame() del original) */
  get freezesWorld(): boolean { return this.phase === 'growing' || this.phase === 'shrinking' || this.phase === 'powering'; }
  /** Tick of the power-up palette flash (Character.flash), or -1 when not powering up. */
  get flashStep(): number { return this.phase === 'powering' ? Math.floor(this.phaseTime / POWER_FLASH_TIME) : this.star ? this.starTick : -1; }
  /** Which palette the flash cycles: item 2 (power-up) or item 3 (star) of the character palette sheet. */
  get flashPalette(): 'power' | 'star' { return this.phase === 'powering' ? 'power' : 'star'; }
  /** Character.activateStarPwr (restarts the timers if already active). */
  activateStar(): void { this.starT = 0; this.starTick = 0; this.starAcc = 0; }
  get alive(): boolean { return this.phase !== 'dying'; }
  /** How Mario treats bricks: small bounces them, big breaks them (MarioBase brickState). */
  get brickState(): BrickState { return this.phase === 'dying' ? 'none' : this.power === 'big' ? 'breaker' : 'bouncer'; }
  /** Tiles bumped with the head in the last step (cleared at the start of each step). */
  readonly headHits: { col: number; row: number }[] = [];

  private currentHit(): HitSize {
    if (this.power === 'small') return this.hitboxes.small;
    return this.crouching ? this.hitboxes.crouch : this.hitboxes.big;
  }

  /** Recoge un hongo: chico -> grande (con animacion y congelando el mundo). */
  grow(): void {
    if (this.phase !== 'normal' || this.power === 'big') return;
    this.phase = 'growing'; this.phaseTime = 0;
  }

  /** Hongo o flor de fuego recogidos (3D): el hongo agranda; la flor agranda y da el poder de fuego. */
  collect(kind: 'mushroom' | 'fireFlower' | 'star' | 'rabbit'): void {
    if (this.phase !== 'normal') return;
    // Character.fullyPowerup (classic mode): mushroom and fire flower together.
    if (kind === 'rabbit') { if (this.power === 'small') { this.grow(); this.fireAfterGrow = true; } else if (!this.fire) this.collect('fireFlower'); return; }
    if (kind === 'star') { this.activateStar(); return; }
    // MarioBase.hitPickup: a flower picked up by small Mario only works as a mushroom.
    if (this.power === 'small') { this.fireAfterGrow = false; this.grow(); }
    else if (kind === 'fireFlower' && !this.fire) {
      // Big -> fire (Character.getMushroom): 1 s freeze on the current frame, palette flashing; no grow frames.
      this.fire = true; this.fireAfterGrow = false; this.phase = 'powering'; this.phaseTime = 0;
    }
  }

  /** Flag pole (3E): Mario hangs on the pole at `x` and slides down at `speed`; input is ignored. */
  startFlagSlide(x: number, speed: number): void {
    if (this.phase === 'dying') return;
    this.phase = 'flagSlide'; this.phaseTime = 0; this.x = x; this.vx = 0; this.vy = speed; this.facing = 1;
    this.crouching = false; this.skidding = false; this.jumpRise = false; this.invuln = 0;
  }
  /** Character.getOnVine: Mario hangs on a vine at (x, y = feet); Game moves him with vy. */
  startVine(x: number, y: number): void {
    this.phase = 'vine'; this.phaseTime = 0; this.x = x; this.y = y; this.vx = 0; this.vy = 0;
    this.crouching = false; this.skidding = false; this.jumpRise = false; this.frictionY = false; this.onGround = false;
  }
  endVine(): void { if (this.phase === 'vine') { this.phase = 'normal'; this.vy = 0; this.vx = 0; } }
  /** Releases Mario from the pole: gravity applies again. */
  endFlagSlide(): void { if (this.phase === 'flagSlide') { this.phase = 'normal'; this.vy = 0; } }
  /** Stops the slide in place (the pole's flag reached the bottom before Mario did). */
  // FlagPole.stopFlagPoleSlide -> MarioBase: vy = 0, scaleX = -scaleX (he faces left) and the frame is locked on climbStart.
  holdOnPole(): void { if (this.phase === 'flagSlide') { this.vy = 0; this.facing = -1; } }

  /** Character.bounce: stomping an enemy throws Mario up at 300 px/s (his feet are put on the enemy's top). */
  bounce(enemyTop: number): void {
    this.vy = -300;
    if (this.y > enemyTop) this.y = enemyTop;
    this.onGround = false; this.jumpRise = false; this.frictionY = false; this.standingOn = null;
  }

  /** Character.TD_ALPHA applies from the hit (MarioBase.takeDamageStart) until the no-damage timer ends. */
  get translucent(): boolean {
    return this.phase === 'shrinking' || this.hurtFlash || this.invuln > 0;
  }

  /** Character.takeDamage (classic): fire -> big -> small -> death; see `whenHit`. */
  hit(): void {
    if (this.invincible || this.world.state.cheats.invincible || this.phase !== 'normal' || this.invuln > 0 || this.star) return; // starPwr: damage does nothing
    if (this.power !== 'big' || this.whenHit === 'instantDeath') { this.die(); return; }
    this.world.state.sfx.add('pipe');
    const losesOnlyFlower = this.fire && this.whenHit === 'previousState';
    this.fire = false; this.phaseTime = 0;
    if (losesOnlyFlower) { this.phase = 'powering'; this.hurtFlash = true; } // MarioBase.takeDamageStart: color flash, no shrinking
    else { this.phase = 'shrinking'; this.crouching = false; }
  }

  /** Muerte: congelado 250 ms, salto de -500 px/s y caida sin colisiones. En un pozo no hay pausa ni salto. */
  die(pit = false): void {
    if (this.phase === 'dying') return;
    this.starT = -1; // Character.die ends the star power
    this.phase = 'dying'; this.phaseTime = 0; this.pitDeath = pit; this.dieLaunched = false;
    this.vx = 0; this.crouching = false; this.jumpRise = false; this.frictionY = false;
    this.vy = 0;
  }

  /** Vuelve al estado inicial (reaparicion). */
  reset(x: number, y: number): void {
    Object.assign(this, { x, y, vx: 0, vy: 0, power: 'small', fire: false, visible: true, fireAfterGrow: false, hurtFlash: false, shootTime: 0, phase: 'normal', phaseTime: 0, pipeMode: null, pipeDone: false, invuln: 0, starT: -1, starTick: 0, starAcc: 0, crouching: false,
      skidding: false, needsRespawn: false, onGround: false });
    this.jumpRise = false; this.frictionY = false; this.releasedJump = true; this.jumpHeld = false; this.vxMax = MAX_WALK;
    this.dry();
  }

  private stepPhase(dt: number): boolean {
    this.phaseTime += dt;
    if (this.phase === 'powering') {
      if (this.phaseTime >= POWER_UP_FREEZE) {
        this.phase = 'normal';
        if (this.hurtFlash) { this.hurtFlash = false; this.invuln = INVULN_TIME; }
      }
      return true;
    }
    if (this.phase === 'growing') {
      if (this.phaseTime >= this.growDuration) { this.phase = 'normal'; this.power = 'big'; this.fire = this.fireAfterGrow; this.fireAfterGrow = false; }
      return true;
    }
    if (this.phase === 'shrinking') {
      if (this.phaseTime >= this.hurtDuration) { this.phase = 'normal'; this.power = 'small'; this.fire = false; this.invuln = INVULN_TIME; }
      return true;
    }
    if (this.phase === 'pipe') {
      if (this.pipeMode === 'enterV') { this.y += PIPE_SPEED * dt; if (this.y - this.hitH > this.pipeRef) this.pipeDone = true; }
      else if (this.pipeMode === 'enterH') { this.x += PIPE_SPEED * dt; if (this.x - this.hitW / 2 > this.pipeRef) this.pipeDone = true; }
      else if (this.pipeMode === 'exitV') {
        this.y -= PIPE_SPEED * dt;
        if (this.y <= this.pipeRef) { this.y = this.pipeRef; this.phase = 'normal'; this.pipeMode = null; this.onGround = true; }
      }
      return true;
    }
    if (this.phase === 'flagSlide') {
      const ny = this.y + this.vy * dt;
      if (this.vy > 0 && this.overlaps(this.x, ny)) { this.y = Math.floor(ny / TILE) * TILE; this.vy = 0; this.onGround = true; }
      else this.y = ny;
      return true;
    }
    if (this.phase === 'vine') { this.y += this.vy * dt; return true; } // climbing: Game sets vy, nothing collides
    if (this.phase === 'dying') {
      if (!this.pitDeath && this.phaseTime < DIE_FREEZE) return true;
      if (!this.dieLaunched) { this.dieLaunched = true; if (!this.pitDeath) this.vy = -DIE_BOOST; }
      this.vy = Math.min(this.vy + DIE_GRAVITY * dt, DIE_VY_MAX); this.y += this.vy * dt;
      if (this.phaseTime >= DIE_RESPAWN) this.needsRespawn = true;
      return true;
    }
    return false;
  }

  step(dt: number, inp: Input): void {
    this.checkWaterMode();
    if (this.starT >= 0) {
      this.starT += dt; this.starAcc += dt;
      const period = this.starT < STAR_FAST_TIME ? POWER_FLASH_TIME : STAR_SLOW_FLASH_TIME;
      while (this.starAcc >= period) { this.starAcc -= period; this.starTick++; }
      if (this.starT >= STAR_TOTAL_TIME) { this.starT = -1; this.starTick = 0; }
    }
    this.headHits.length = 0;
    this.lookingUp = !!inp.up && !inp.down && !inp.left && !inp.right;
    if (this.stepPhase(dt)) return;
    if (this.invuln > 0) this.invuln = Math.max(0, this.invuln - dt);
    if (this.shootTime > 0) this.shootTime = Math.max(0, this.shootTime - dt);
    this.updateSurface();
    if (this.stroke >= 0) {
      this.stroke += dt;
      if (this.stroke >= (this.strokeFast ? W.STROKE_FRAMES.fast : W.STROKE_FRAMES.slow) * W.SWIM_FRAME_TIME) this.stroke = -1;
    }
    this.updateCrouch(inp);
    // Original stuckInWall (Character.as): a big Mario inside solid tiles (stood up / grew in a one-tile gap) has movePlayer skipped,
    // vx = vy = 0 and is shifted STUCK_IN_WALL_SHIFT = 3 px per frame against the direction he faces until he is free.
    if (this.power === 'big' && !this.crouching && this.overlaps(this.x, this.y)) {
      // Port fix (the original keeps shifting sideways until he reaches the screen edge and is crushed): a Mario who grew in mid-air with his head
      // inside a ceiling first drops down if the space below is free (at most one growth height).
      if (!this.onGround) {
        for (let d = 1; d <= GROW_DROP_MAX; d++) {
          if (!this.overlaps(this.x, this.y + d)) { this.y += d; this.vy = 0; this.jumpRise = false; return; }
        }
      }
      this.vx = 0; this.vy = 0; this.jumpRise = false;
      this.x += (this.facing > 0 ? -1 : 1) * STUCK_IN_WALL_SHIFT * ORIGINAL_FPS * dt;
      return;
    }
    if (this.crouching && this.onGround) inp = { ...inp, left: false, right: false };
    this.horizontal(dt, inp);
    this.vertical(dt, inp);
    this.pull(dt);
    if (this.swimming && this.onGround) this.vx = Math.max(-W.WATER_GROUND_VX_MAX, Math.min(W.WATER_GROUND_VX_MAX, this.vx));
    this.carry();
    this.moveX(dt);
    this.moveY(dt);
    if (this.onGround) this.stroke = -1;
  }

  /**
   * HitTester's corner rounding: a rising head that clips the end of a row of blocks by less than CORNER_ROUNDING px is pushed
   * sideways past it (groundOnSide) and keeps rising. Returns whether it did.
   */
  private roundCorner(row: number, ny: number): boolean {
    const half = this.hitW / 2, l = this.x - half, r = this.x + half;
    const solid = (c: number) => this.solidAt(c, row) || this.world.hiddenBlockAt(c, row);
    const c0 = Math.floor(l / TILE), c1 = Math.floor((r - 1e-6) / TILE);
    let x: number | null = null;
    if (solid(c1) && !solid(c1 - 1) && r - c1 * TILE < CORNER_ROUNDING) x = c1 * TILE - half;
    else if (solid(c0) && !solid(c0 + 1) && (c0 + 1) * TILE - l < CORNER_ROUNDING) x = (c0 + 1) * TILE + half;
    if (x === null || this.overlaps(x, ny)) return false;
    this.x = x;
    return true;
  }

  /** Head against the underside of a platform, with the original's corner rounding. Returns the new feet y. */
  private platformAbove(ny: number, hh: number): number {
    const half = this.hitW / 2;
    const p = platformCeiling(this.world.platforms, this.x, this.y - hh, ny - hh, half);
    if (!p) return ny;
    const clipL = this.x + half - p.left, clipR = p.right - (this.x - half);
    if (this.vy < 0 && clipL < CORNER_ROUNDING && !this.overlaps(p.left - half, ny)) { this.x = p.left - half; return ny; }
    if (this.vy < 0 && clipR < CORNER_ROUNDING && !this.overlaps(p.right + half, ny)) { this.x = p.right + half; return ny; }
    const below = p.top + PLATFORM_HEIGHT + hh;
    if (this.overlaps(this.x, below)) return ny; // never pushes him into the floor
    if (this.vy < 0) { if (!this.crouching) this.world.state.sfx.add('hitCeiling'); this.endRise(); this.vy = 0; }
    return below;
  }

  /** A platform moves its rider with it (Platform.as moves whoever stands on it). */
  private carry(): void {
    const p = this.standingOn;
    if (!p || p.removed || !(p instanceof Spring ? this.world.springs.includes(p) : this.world.platforms.includes(p))) { this.standingOn = null; return; }
    if (this.vy < 0) return;
    // A platform that wrapped around the stage (or squeezes Mario into a ceiling) lets go of him instead of dragging him along.
    if (Math.abs(p.top - this.y) > 24 || this.overlaps(this.x + p.dx, p.top)) { this.standingOn = null; return; }
    this.x += p.dx;
    this.y = p.top;
    if (p instanceof Spring) this.x = p.sprX;
  }

  /** Landing on moving platforms (AnimatedObject.groundBelow platform branch); returns the landing y or null. */
  private landOnPlatform(prevY: number, ny: number): number | null {
    if (this.vy < 0) return null;
    const l = this.x - this.hitW / 2, r = this.x + this.hitW / 2;
    for (const p of this.world.platforms) {
      if (r <= p.left || l >= p.right) continue;
      const tol = 4 + Math.abs(p.dy);
      if (prevY <= p.top + tol && ny >= p.top - 1e-6 || prevY === p.top) { p.charOnPlat = true; this.standingOn = p; return p.top; }
    }
    for (const sp of this.world.springs) {
      if (r <= sp.left || l >= sp.right) continue;
      if (prevY <= sp.top + 20 && ny >= sp.top - 1e-6 || prevY === sp.top) {
        // groundBelow, spring branch: Mario is held in place (vx = 0, x kept) while it compresses; he is not "on ground" (no jumping).
        if (this.prevStanding !== sp) { sp.sprVX = this.vx; sp.sprX = this.x; }
        this.vx = 0; this.x = sp.sprX;
        sp.bounce(this); this.standingOn = sp; this.onSpring = true;
        return sp.top;
      }
    }
    return null;
  }

  /** Character.bouncePit (bouncy pits cheat): vy = -boostSpringPwr, which MarioBase sets to 950. */
  bouncePit(): void { this.vy = -950; this.onGround = false; this.jumpRise = false; this.frictionY = false; this.releasedJump = true; }

  /** Called by the spring when it launches Mario (Character.springLaunch). */
  springLaunched(): void { this.standingOn = null; this.onSpring = false; this.jumpRise = false; this.frictionY = false; }

  private updateCrouch(i: Input): void {
    if (this.power !== 'big') {
     
      if (!this.canCrouchSmall) { this.crouching = false; return; }
    }
    // Crouch jump: the crouch frame is a stop frame in the original (MarioBase.jump), so releasing down in the air does not stand Mario up; he does on landing.
    if (!this.onGround && this.crouching) return;
    const want = !!i.down && this.onGround;
    if (want) { this.crouching = true; return; }
    if (this.crouching) {
      this.crouching = false; // standing up under a ceiling leaves Mario inside it: step() then shoves him out (stuckInWall)
    }
  }

  private horizontal(dt: number, i: Input): void {
    const dirPressed = i.left !== i.right;
    this.skidding = this.onGround && ((i.right && !i.left && this.vx < -MIN_WALK_SPEED) || (i.left && !i.right && this.vx > MIN_WALK_SPEED));
    const water = this.waterLevel;
    // MarioBase.checkState: air acceleration while a pit vacuum drags him sideways.
    const ax = water && !this.onGround && this.pulledX ? (Math.abs(this.vx) > 0 && Math.abs(this.vx) < 60 ? W.AX_PIT_VACUUM_SLOW : W.AX_PIT_VACUUM) : AX;
    if (i.right && !i.left) {
      this.vx += ax * dt;
      if (water) this.facing = 1; // swimming, he turns in mid-water too
      if (this.onGround) { this.facing = 1; if (this.vx < 0) this.vx *= Math.pow(FX_SKID, dt); }
    } else if (i.left && !i.right) {
      this.vx -= ax * dt;
      if (water) this.facing = -1;
      if (this.onGround) { this.facing = -1; if (this.vx > 0) this.vx *= Math.pow(FX_SKID, dt); }
    } else if ((i.left && i.right) || (!i.left && !i.right && this.onGround)) {
      this.vx *= Math.pow(FX_WALK, dt);
      if (Math.abs(this.vx) < MIN_WALK_SPEED) this.vx = 0;
    }
    if (i.run && !water) this.vxMax = MAX_RUN;
    this.vx = Math.max(-this.vxMax, Math.min(this.vxMax, this.vx));
    if (water) this.vxMax = Math.min(this.vxMax, MAX_WALK);
    if (!i.run) {
      if (Math.abs(this.vx) > MAX_WALK) { if (dirPressed) this.vx *= Math.pow(FX_RUN_TO_WALK, dt); }
      else this.vxMax = MAX_WALK;
    }
  }

  private endRise(): void {
    if (!this.jumpRise) return;
    this.jumpRise = false;
    if (this.releasedJump) this.frictionY = true;
  }

  private vertical(dt: number, i: Input): void {
    // Flanco de subida / bajada del boton de salto
    const water = this.waterLevel;
    if (i.jump && !this.jumpHeld && water && (this.onGround || this.underWater)) {
      // MarioBase.jump in water: one stroke per press, no variable height.
      this.vy = -W.WATER_STROKE; this.onGround = false; this.jumpRise = false; this.frictionY = false; this.releasedJump = true;
      this.world.state.sfx.add('stomp'); // MarioBase.jump in water
      this.crouching = false; this.stroke = 0; this.strokeFast = Math.abs(this.vx) > W.PADDLE_FAST_VX;
    } else if (i.jump && !this.jumpHeld && this.onGround) {
      const j = Math.abs(this.vx) >= JUMP_RUN_VX ? JUMP.run : JUMP.normal;
      this.jumpEnd = this.y - j.height;
      this.jumpEndMin = this.y - JUMP_HEIGHT_MIN;
      this.vy = -j.speed;
      this.world.state.sfx.add(this.power === 'big' ? 'jumpBig' : 'jumpSmall');
      this.onGround = false;
      this.jumpRise = true;
      this.frictionY = false;
      this.releasedJump = false;
    }
    if (!i.jump && this.jumpHeld && !this.releasedJump) {
      this.releasedJump = true;
      if (this.y <= this.jumpEndMin) { this.frictionY = true; this.jumpRise = false; }
    }
    if (i.jump && !this.jumpHeld && this.onSpring) this.springBoost = true;
    this.jumpHeld = i.jump;

    if (!this.onGround && this.jumpRise) {
      if (this.y <= this.jumpEnd) { this.y = this.jumpEnd; this.endRise(); }
      else if (this.releasedJump && this.y <= this.jumpEndMin) { this.y = this.jumpEndMin; this.endRise(); }
    }
    if (this.frictionY) { if (this.vy < 0) this.vy *= Math.pow(FY, dt); else this.frictionY = false; }
    if (water) {
      // gravityPull + vyMaxPsv, then the vacuum, then the underwater cap (skipped while a vacuum pulls down).
      this.vy = Math.min(this.vy + (this.underWater ? W.WATER_GRAVITY : W.SURFACE_GRAVITY) * dt, W.SURFACE_VY_MAX);
      if (this.pulledDown) this.vy += W.VAC_PULL_Y * dt;
      else if (this.underWater) this.vy = Math.min(this.vy, W.WATER_VY_MAX);
    } else if (!this.jumpRise) this.vy = Math.min(this.vy + this.landGravity * dt, VY_MAX_FALL);
  }

  private solidAt(col: number, row: number): boolean {
    if (col < 0 || col >= this.area.cols) return col < 0; // pared invisible a la izquierda
    if (row < 0) return false;
    if (row >= this.area.rows) return false;
    return this.world.solidAt(col, row);
  }

  private overlaps(x: number, y: number): boolean {
    const hw = this.hitW, hh = this.hitH;
    const c0 = Math.floor((x - hw / 2) / TILE), c1 = Math.floor((x + hw / 2 - 1e-6) / TILE);
    const r0 = Math.floor((y - hh) / TILE), r1 = Math.floor((y - 1e-6) / TILE);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (this.solidAt(c, r)) return true;
    return false;
  }

  /** SpringRed/SpringGreen are `Ground` objects: solid also from the sides (their box is x..x+TILE, top..bottom of the tile). */
  private springSides(x0: number, nx: number): number {
    const half = this.hitW / 2;
    for (const sp of this.world.springs) {
      const bottom = sp.y + TILE;
      if (this.y <= sp.top + 1 || this.y - this.hitH >= bottom) continue; // standing on it / above it / below it
      const wasOut = x0 + half <= sp.left || x0 - half >= sp.right;
      if (!wasOut || (nx + half <= sp.left || nx - half >= sp.right)) continue;
      this.vx = 0;
      return x0 + half <= sp.left ? sp.left - half : sp.right + half;
    }
    return nx;
  }

  private moveX(dt: number): void {
    let nx = this.x + this.vx * dt;
    // Crossing a one-tile gap at full speed: a few px of sink while over the gap must not turn the far ledge into a wall.
    if (this.vy >= 0 && this.overlaps(nx, this.y)) {
      const top = Math.floor(this.y / TILE) * TILE;
      if (this.y - top <= SINK_FORGIVENESS && top < this.y && !this.overlaps(nx, top)) { this.y = top; this.vy = 0; }
    }
    if (this.overlaps(nx, this.y)) {
      // Ajusta al borde del tile contra el que choca
      const half = this.hitW / 2;
      nx = this.vx > 0 ? Math.floor((nx + half) / TILE) * TILE - half : (Math.floor((nx - half) / TILE) + 1) * TILE + half;
      this.vx = 0;
    }
    const wall = platformSide(this.world.platforms, this.x, nx, this.y, this.hitW / 2, this.hitH);
    if (wall && !this.overlaps(wall.x, this.y)) { nx = wall.x; this.vx = 0; } // Character.groundOnSide
    nx = this.springSides(this.x, nx);
    this.x = nx;
    this.crushed = false;
    if (this.wallRight !== null && this.x + this.hitW / 2 > this.wallRight) {
      this.x = this.wallRight - this.hitW / 2;
      if (this.vx > 0) this.vx = 0;
    }
    if (this.wallX !== null && this.x - this.hitW / 2 < this.wallX) {
      this.x = this.wallX + this.hitW / 2;
      if (this.vx < 0) this.vx = 0;
      // Empujado contra la pared y contra un solido a la vez: aplastado (como en la NES).
      if (this.overlaps(this.x, this.y)) this.crushed = true;
    }
  }

  private moveY(dt: number): void {
    this.prevStanding = this.standingOn; this.standingOn = null; this.onSpring = false;
    let ny = this.y + this.vy * dt;
    this.onGround = false;
    const hw = this.hitW, hh = this.hitH;
    const c0 = Math.floor((this.x - hw / 2) / TILE), c1 = Math.floor((this.x + hw / 2 - 1e-6) / TILE);
    if (this.overlaps(this.x, ny)) {
      if (this.vy > 0) { ny = Math.floor(ny / TILE) * TILE; this.onGround = true; }
      else if (!this.roundCorner(Math.floor((ny - hh) / TILE), ny)) {
        const row = Math.floor((ny - hh) / TILE);
        for (let c = c0; c <= c1; c++) if (this.world.solidAt(c, row)) this.headHits.push({ col: c, row });
        if (!this.crouching) this.world.state.sfx.add('hitCeiling'); // MarioBase.groundAbove: any ground, silent while crouching
        ny = (row + 1) * TILE + hh; this.endRise(); this.vy = 0;
      }
      if (this.onGround) this.vy = 0;
    } else if (this.vy < 0) {
      // Invisible blocks: they do not collide from the side or above, but stop Mario when his head rises into them.
      const row = Math.floor((ny - hh) / TILE);
      if (this.y - hh >= (row + 1) * TILE - 1e-6) {
        let hit = false;
        for (let c = c0; c <= c1; c++) if (this.world.hiddenBlockAt(c, row)) { hit = true; break; }
        if (hit && !this.roundCorner(row, ny)) {
          for (let c = c0; c <= c1; c++) if (this.world.solidAt(c, row) || this.world.hiddenBlockAt(c, row)) this.headHits.push({ col: c, row });
          ny = (row + 1) * TILE + hh; this.endRise(); this.vy = 0;
        }
      }
    }
    ny = this.platformAbove(ny, hh);
    if (this.vy < 0) { // head against the underside of a spring
      const half = this.hitW / 2;
      for (const sp of this.world.springs) {
        const bottom = sp.y + TILE;
        if (this.x + half <= sp.left || this.x - half >= sp.right) continue;
        if (this.y - hh >= bottom - 1e-6 && ny - hh < bottom && ny > sp.top) { ny = bottom + hh; this.endRise(); this.vy = 0; }
      }
    }
    if (!this.onGround) {
      const py = this.landOnPlatform(this.y, ny);
      if (py !== null) { ny = py; this.vy = 0; this.onGround = !this.onSpring; }
    }
    if (!this.onSpring) this.springBoost = false;
    this.y = ny;
  }
}
