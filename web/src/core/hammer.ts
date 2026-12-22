/**
 * HammerWeapon (Phase 4G.3, AS3 projectiles/HammerWeapon.as): after the Hammer pickup it follows Mario for 10 s, alternating between
 * the `above` frame (over his head) and the `side` frame (in front of him), and kills every enemy it touches (damage int.MAX/4).
 * ASSUMPTION: the original defines no animation timer for it; the frame swap runs at the FAST pace like most weapons (to be checked against the game).
 */
import { ActorBase, StarBurst, STAR_BURST_OFFSET } from './actors.ts';
import { Enemy, awardScore, SCORE_POP_OFFSET_Y } from './enemies.ts';
import { DEL, timerPeriod } from './animTiming.ts';
import type { World } from './world.ts';

export const HAMMER_TIME = 10;
export const HAMMER_SIZE = 31;

export interface HammerOwner { x: number; y: number; hitW: number; hitH: number; facing: number; alive: boolean }

export class HammerWeapon extends ActorBase {
  readonly type = 'hammer';
  /** Frame `above` (true) or `side` (false). */
  above = true;
  private acc = 0;
  readonly owner: HammerOwner;
  constructor(owner: HammerOwner) { super(); this.owner = owner; this.place(); }

  /** HammerWeapon.update: above = over his head (x = nx, y = hTop); side = in front (x = hRht / hLft, y = hBot - 16). */
  private place(): void {
    const o = this.owner;
    if (this.above) { this.x = o.x; this.y = o.y - o.hitH; }
    else { this.x = o.facing > 0 ? o.x + o.hitW / 2 : o.x - o.hitW / 2; this.y = o.y - 16; }
  }

  /** Hit box: `above` -15.5..15.5 x -31..0 around (x, y); `side` 0..31 in front, -15.5..15.5 around y. */
  get box(): { left: number; right: number; top: number; bot: number } {
    if (this.above) return { left: this.x - HAMMER_SIZE / 2, right: this.x + HAMMER_SIZE / 2, top: this.y - HAMMER_SIZE, bot: this.y };
    const l = this.owner.facing > 0 ? this.x : this.x - HAMMER_SIZE;
    return { left: l, right: l + HAMMER_SIZE, top: this.y - HAMMER_SIZE / 2, bot: this.y + HAMMER_SIZE / 2 };
  }

  protected step(dt: number, world: World): void {
    if (!this.owner.alive || this.age >= HAMMER_TIME) { this.removed = true; return; }
    this.acc += dt * 1000;
    const p = timerPeriod(DEL.FAST);
    while (this.acc >= p) { this.acc -= p; this.above = !this.above; }
    this.place();
    const b = this.box;
    for (const a of world.actors) {
      if (!(a instanceof Enemy) || a.removed || !a.live || !a.active || a.untouchable) continue;
      const e = a.box;
      if (b.left < e.rht && b.right > e.lft && b.top < e.bot && b.bot > e.top) {
        awardScore(world, a.scoreAttack, a.x, a.y - a.h - SCORE_POP_OFFSET_Y);
        world.add(new StarBurst(this.x < a.x ? a.x + STAR_BURST_OFFSET : a.x - STAR_BURST_OFFSET, a.y));
        a.die(world);
      }
    }
  }
}
