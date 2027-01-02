/**
 * Koopa Troopa and Paratroopa (Phase 4B), green and red, walking, winged and shell.
 * AS3 sources: enemies/KoopaGreen.as, enemies/KoopaRed.as, data/HitTester.as (checkNextTile), data/ScoreValue.as,
 * data/HealthValue.as, graphics/StarBurst.as, characters/Character.as (hitEnemy).
 *
 * States: walk, fly (winged), shell (stomped), kicked (spinning shell).
 *  - Stomp: a walking Koopa becomes a shell; a winged one loses its wings and walks (and stops being red: the ledge check
 *    is off, but the sprite stays red like in the original); stomping a kicked shell stops it.
 *  - Shell: still; after 3800 ms the legs start to show, 900 ms later the "kick bonus" window ends and 250 ms after that it walks again.
 *    Touching it kicks it (400/500/1000 points depending on the timers and Mario's stomp streak).
 *  - Kicked: 360 px/s on the ground (190 in the air), bounces off walls, breaks bricks, kills every enemy it touches
 *    (500, 800, 1000, 2000, 4000, 5000, 8000, then a life) and hurts Mario after a 250 ms grace period.
 *  - Red: turns around at ledges (HitTester.checkNextTile probes the tile 2 px ahead of the centre).
 *  - Winged: green jumps (vy -400 on every landing), green "horizontal" hovers on a sine wave with a slow vertical sweep,
 *    red "vertical" moves on a sine wave up and down. The two scripted ones ignore the terrain, like the original (they hover in open air).
 *  - Timers (CustomTimer) are paused while the object is off screen (LevObj.removedLsr -> stopTimers), so they only run while it is active.
 */
import { active } from './rules.ts';
import { Enemy, ONE_UP, SCORE_POP_OFFSET_Y, awardScore, type MarioBody, type StompState } from './enemies.ts';
import { StarBurst, STAR_BURST_OFFSET, type Fireball } from './actors.ts';
import type { LevelEntity } from './levelEntities.ts';
import type { World } from './world.ts';
import { TILE } from './tiles.ts';
import { DEL, tickAt, timerPeriod } from './animTiming.ts';
import { breakBrick, bounce } from './blocks.ts';

const KICK_SPEED_GROUND = 360;
const KICK_SPEED_AIR = 190;
const BOUNCE_AMT = 350; // gBounceHit hop
const BOUNCE_GRAVITY = 1500;
const JUMP_SPEED = 400; // ySpeed of the green Paratroopa
const GRAVITY = 1300; // Enemy.enemyGravDef
const VY_MAX = 800; // Enemy.enemyVYMaxPsvDef
const HORZ_FLY_VERT_SPEED = 25;
const WAVE_SPEED = 1.5; // rad/s
const WAVE_RANGE = 85;
const HEALTH_WALKING = 600, HEALTH_FLYING = 900; // HealthValue.KOOPA_*
/** CustomTimer delays (ms): legs start to appear / bonus window / start walking / kick grace period. */
const SHELL_TMR_1 = timerPeriod(3800) / 1000, SHELL_TMR_2 = timerPeriod(900) / 1000, SHELL_TMR_3 = timerPeriod(250) / 1000, NO_HIT_TMR = timerPeriod(250) / 1000;
/** ScoreValue.KICK_SHELL_* and SHELL_KICK_SEQ_1..7 (then a life). */
const KICK_NORMAL = 400, KICK_AFTER_STOMP = 500, KICK_LEGS_OUT = 500, KICK_BEFORE_WALK = 1000;
const SHELL_KICK_SEQ = [500, 800, 1000, 2000, 4000, 5000, 8000] as const;
const BODY_FULL = 98, BODY_SHELL = 48; // bitmap height of the walking / wing frames and of the shell frames

// Frames of KoopaGreenMc / KoopaRedMc.
const F_WING = 0, F_WALK = 2, F_SHELL = 4, F_SPIN = 5, F_SHELL_FEET = 10;
/** Frame numbers of BeetleMc: walkStart/End, shell, shellSpinStart..End, and the last (unlabelled) one used for the legs. */
const B_WALK = 0, B_SHELL = 2, B_SPIN = 3, B_SHELL_FEET = 7;

type FlyType = 'jump' | 'horz' | 'vert';

export class Koopa extends Enemy {
  readonly clip: string;
  /** Turns around at ledges. Lost when a winged one is stomped. */
  red: boolean;
  /** 1 green, 2 red, 3 blue (palette: Phase 4I). */
  readonly colorNum: 1 | 2 | 3;
  private flyType: FlyType | null = null;
  private falling = false;
  private bounced = false;
  private t1 = -1; protected t2 = -1; private t3 = -1; private noHit = -1;
  private legsActive = false; private legsFeet = false; private lastLegsTick = -1;
  private numContEnemiesHit = 0;
  private waveAngle = 0;
  private centerX = 0; private centerY = 0; private yTop = 0; private yBot = 0;

  constructor(cell: LevelEntity) {
    super(cell);
    const n = cell.name;
    this.clip = n.includes('Beetle') ? 'BeetleMc' : n.includes('Red') ? 'KoopaRedMc' : 'KoopaGreenMc'; // KoopaRed extends KoopaGreen, with its own clip; Beetle too
    this.red = n.includes('Red');
    this.colorNum = n.includes('Red') ? 2 : n.includes('Blue') ? 3 : 1;
    if (n.includes('WingedKoopaHorizontal')) this.flyType = 'horz';
    else if (n.includes('WingedKoopa')) this.flyType = n.includes('Red') ? 'vert' : 'jump';
    this.halfW = 14; this.h = 28;
    this.gravity = GRAVITY; this.vyMax = VY_MAX;
    this.stompable = true;
    this.state = this.flyType ? 'fly' : 'walk';
    this.setFlyingStats(!!this.flyType);
    if (this.flyType === 'horz' || this.flyType === 'vert') {
      this.vx = 0; this.centerX = this.x; this.centerY = this.y; this.onGround = false;
      if (this.flyType === 'horz') { this.defyGrav = true; this.yTop = this.y - TILE / 2; this.yBot = this.y + TILE / 2; this.vy = -HORZ_FLY_VERT_SPEED; this.facing = 1; }
      else { this.defyGrav = true; this.facing = -1; }
    } else this.updDirection();
  }

  /** KoopaGreen.overwriteInitialStats: health and score values depend on the state it starts in. */
  private setFlyingStats(flying: boolean): void {
    this.health = flying ? HEALTH_FLYING : HEALTH_WALKING;
    this.scoreAttack = 200; this.scoreBelow = 100; this.scoreStar = 200;
    this.scoreStomp = flying ? 400 : 100;
  }

  private get scripted(): boolean { return this.state === 'fly' && (this.flyType === 'horz' || this.flyType === 'vert'); }
  override get harmless(): boolean { return this.state === 'shell' || this.noHit > 0; }
  protected override bodyHeight(): number { return this.state === 'walk' || this.state === 'fly' ? BODY_FULL : BODY_SHELL; }
  protected override animCycle(): number { return this.state === 'kicked' ? 4 : 2; }

  animFrame(): number {
    if (this.clip === 'BeetleMc') {
      switch (this.state) {
        case 'shell': return this.legsFeet ? B_SHELL_FEET : B_SHELL;
        case 'kicked': return B_SPIN + this.walkFrame;
        case 'die': return B_SHELL;
        default: return B_WALK + this.walkFrame;
      }
    }
    switch (this.state) {
      case 'shell': return this.legsFeet ? F_SHELL_FEET : F_SHELL;
      case 'kicked': return F_SPIN + this.walkFrame;
      case 'fly': return F_WING + this.walkFrame;
      case 'die': return F_SHELL; // KoopaGreen.die: setStopFrame(shell)
      default: return F_WALK + this.walkFrame;
    }
  }

  // ---------------------------------------------------------------- update

  protected override preMove(dt: number, world: World): void {
    this.runTimers(dt, world);
    this.tickLegs(world);
    this.checkState(dt, world);
    // KoopaGreen.updateStats (after Enemy.updateStats ran checkState)
    if (this.state === 'kicked') {
      const sp = this.onGround ? KICK_SPEED_GROUND : KICK_SPEED_AIR;
      this.vx = this.vx > 0 ? sp : -sp;
    } else if (this.state === 'shell' && this.onGround) this.vx = 0;
  }

  protected override walk(dt: number, world: World): void {
    if (!this.scripted) { super.walk(dt, world); return; }
    // The scripted flyers are placed by checkState; only the vertical sweep of the "horizontal" one integrates vy.
    if (this.flyType === 'horz') this.y += this.vy * dt;
  }

  /** KoopaGreen.checkState + Enemy.checkState (direction from vx). */
  private checkState(dt: number, world: World): void {
    if (!this.onGround) {
      if (this.state === 'fly') {
        if (this.flyType === 'vert') {
          this.y = this.centerY + Math.sin(this.waveAngle) * WAVE_RANGE; this.waveAngle += WAVE_SPEED * dt;
        } else if (this.flyType === 'horz') {
          const last = this.x;
          this.x = this.centerX + Math.sin(this.waveAngle) * WAVE_RANGE; this.waveAngle += WAVE_SPEED * dt;
          this.facing = this.x > last ? 1 : -1;
          if (this.y <= this.yTop) this.vy = HORZ_FLY_VERT_SPEED; else if (this.y >= this.yBot) this.vy = -HORZ_FLY_VERT_SPEED;
        }
      } else this.falling = true;
    } else {
      if (this.state === 'fly' && this.flyType === 'jump') this.vy = -JUMP_SPEED;
      else if (this.state === 'walk') {
        if (this.falling) this.vx = world.playerX >= this.x ? active.walkSpeed : -active.walkSpeed;
        if (this.red && !this.groundAhead(world)) { this.vx = -this.vx; this.updDirection(); }
      }
      this.falling = false;
    }
    if (!this.scripted) this.updDirection();
  }

  /** HitTester.checkNextTile: ground under the feet at 2 px ahead of the centre (only meaningful while resting on the ground). */
  private groundAhead(world: World): boolean {
    if (this.vy !== 0) return true;
    const px = this.x + (this.vx > 0 ? 2 : -2);
    const c = Math.floor(px / TILE), r = Math.floor(this.y / TILE);
    if (world.solidAt(c, r) || (this.y % TILE === 0 && world.solidAt(c, r - 1))) return true;
    return world.platforms.some((p) => !p.removed && px >= p.left && px <= p.right && Math.abs(p.top - this.y) <= 1);
  }

  // ---------------------------------------------------------------- shell timers

  private runTimers(dt: number, world: World): void {
    if (this.noHit > 0) this.noHit -= dt; if (this.noHit <= 0) this.noHit = -1;
    if (this.t1 >= 0) { this.t1 -= dt; if (this.t1 <= 0) { this.t1 = -1; if (this.state === 'shell') this.shellTmr1(); } }
    else if (this.t2 >= 0) { this.t2 -= dt; if (this.t2 <= 0) { this.t2 = -1; if (this.state === 'shell') this.t3 = SHELL_TMR_3; } }
    else if (this.t3 >= 0) { this.t3 -= dt; if (this.t3 <= 0) { this.t3 = -1; if (this.state === 'shell') this.startWalk(world); } }
  }

  /** KoopaGreen.shellTmr1Handler: the legs start to show, and the bonus window begins. (Beetle: no legs.) */
  protected shellTmr1(): void { this.legsActive = true; this.t2 = SHELL_TMR_2; }

  /** Legs flicker: every tick of the VERY_SLOW timer while the bonus window / pre-walk timer runs (KoopaGreen.animate). */
  private tickLegs(world: World): void {
    const t = tickAt(world.time * 1000, DEL.VERY_SLOW);
    if (this.lastLegsTick >= 0 && t !== this.lastLegsTick && this.legsActive && this.state === 'shell' && (this.t2 >= 0 || this.t3 >= 0)) this.legsFeet = !this.legsFeet;
    this.lastLegsTick = t;
  }

  // ---------------------------------------------------------------- state changes

  private enterShell(): void {
    this.defyGrav = false; this.destroyOffScreen = false;
    this.state = 'shell'; this.stompable = false;
    this.legsActive = false; this.legsFeet = false;
    this.t1 = SHELL_TMR_1; this.t2 = -1; this.t3 = -1;
    if (!this.bounced) this.vx = 0;
    this.bounced = false;
  }

  /** KoopaGreen.startWalk: walks again in its facing direction (towards Mario if it is in the air). */
  private startWalk(world: World): void {
    this.defyGrav = false; this.destroyOffScreen = false;
    this.walkFrame = 0; this.state = 'walk'; this.stompable = true;
    this.legsActive = false; this.legsFeet = false; this.flyType = null;
    this.vx = this.facing > 0 ? active.walkSpeed : -active.walkSpeed;
    if (!this.onGround) { this.vy = 0; this.vx = world.playerX > this.x ? active.walkSpeed : -active.walkSpeed; }
    this.facing = this.vx > 0 ? 1 : -1;
  }

  protected onStomped(): void { /* replaced by stomp() below */ }

  /** KoopaGreen.stomp (the base class already gave the points). */
  override stomp(world: World, st: StompState): void {
    if (this.noHit > 0 || this.state === 'shell') return;
    const was = this.state;
    super.stomp(world, st);
    if (was === 'fly') { this.red = false; this.startWalk(world); }
    else if (was === 'walk' || was === 'kicked') this.enterShell();
  }

  /** Enemy.hitCharacter: a resting shell is kicked by whoever touches it. */
  override onMarioContact(world: World, m: MarioBody, st: StompState): void {
    if (this.state !== 'shell') return;
    const pts = this.t3 >= 0 ? KICK_BEFORE_WALK : this.t2 >= 0 ? KICK_LEGS_OUT : st.streak > 0 ? KICK_AFTER_STOMP : KICK_NORMAL;
    this.t1 = this.t2 = this.t3 = -1; this.legsActive = false; this.legsFeet = false;
    this.stompable = true;
    awardScore(world, pts, this.x, this.y - this.h - SCORE_POP_OFFSET_Y);
    this.vx = m.x >= this.x ? -KICK_SPEED_GROUND : KICK_SPEED_GROUND;
    world.add(new StarBurst(this.x, this.y)); // StarBurst.TYPE_SHELL_KICK
    world.state.sfx.add('kickShell');
    this.state = 'kicked'; this.numContEnemiesHit = 0; this.walkFrame = 0;
    this.noHit = NO_HIT_TMR; this.destroyOffScreen = true;
  }

  /** KoopaGreen.gBounceHit: a block bumped from below throws the Koopa up as a shell instead of killing it. */
  protected override bumpedFromBelow(world: World, block: LevelEntity): void {
    this.vy = -BOUNCE_AMT; this.gravity = BOUNCE_GRAVITY;
    this.onGround = false; this.standingOn = null; this.bounced = true;
    this.y += this.vy / 60; // updateLoc()
    this.vx = block.x + TILE / 2 > this.x ? -active.walkSpeed : active.walkSpeed;
    this.enterShell();
    void world;
  }

  /** KoopaGreen.groundOnSide: a kicked shell that hits a wall makes a burst and breaks bricks (or bounces item blocks). */
  protected override onWallHit(world: World, side: 'left' | 'right'): void {
    if (this.state !== 'kicked') return;
    world.state.sfx.add('hitCeiling');
    world.add(new StarBurst(this.x + STAR_BURST_OFFSET * this.facing, this.y)); // StarBurst.TYPE_SHELL_WALL (after the turn: offset along the new direction)
    const col = Math.floor((side === 'right' ? this.x + this.halfW + 1 : this.x - this.halfW - 1) / TILE);
    const r0 = Math.floor((this.y - this.h) / TILE), r1 = Math.floor((this.y - 1e-6) / TILE);
    for (let r = r0; r <= r1; r++) {
      const b = world.blockAt(col, r);
      if (!b || b.removed || !b.block) continue;
      if (b.kind === 'brick') breakBrick(world, b); else if (!b.block.spent) bounce(world, b); // ItemBlock.breakBrick = bounce
    }
  }

  override get kickedShell(): boolean { return this.state === 'kicked'; }
  override shellSmash(world: World, o: Enemy): void { this.hitEnemy(world, o, o.x >= this.x ? 'right' : 'left'); }

  /** KoopaGreen.hitEnemy: a kicked shell kills whatever it touches; a resting one ignores everybody. */
  protected override hitEnemy(world: World, o: Enemy, side: 'left' | 'right'): void {
    if (!o.live || !this.live || this.state === 'shell') return;
    if (this.state === 'kicked') {
      world.add(new StarBurst(this.x + STAR_BURST_OFFSET * this.facing, this.y)); // StarBurst.TYPE_SHELL_ENEMY
      o.die(world);
      this.numContEnemiesHit++;
      const pts = this.numContEnemiesHit <= SHELL_KICK_SEQ.length ? SHELL_KICK_SEQ[this.numContEnemiesHit - 1]! : ONE_UP;
      awardScore(world, pts, this.x, this.y - this.h - SCORE_POP_OFFSET_Y);
      return;
    }
    super.hitEnemy(world, o, side);
  }
}

/**
 * Beetle (enemies/Beetle.as, extends KoopaGreen): a black shell walker that does not turn at ledges. Fireballs bounce off it (PR_PIERCE_PAS armored),
 * a stomp turns it into a shell like a Koopa, and its shell skips the legs phase (shellTmr1Handler starts the bonus-window timer directly).
 */
export class Beetle extends Koopa {
  constructor(cell: LevelEntity) {
    super(cell);
    this.health = 600; // HealthValue.BEETLE
    this.scoreBelow = 100; this.scoreAttack = 100; this.scoreStar = 200; this.scoreStomp = 100;
    this.doubleStompable = true;
  }
  protected override bodyHeight(): number { return 48; }
  protected override shellTmr1(): void { this.t2 = SHELL_TMR_2; }
  /** Armored: the fireball is spent but the Beetle takes no damage. */
  override readonly armored = true;
  override hitByFireball(world: World, fb: Fireball): void {
    if (world.state.cheats.allWeaponsPierce) super.hitByFireball(world, fb); else if (this.live) fb.hitEnemy(true);
  }
}
