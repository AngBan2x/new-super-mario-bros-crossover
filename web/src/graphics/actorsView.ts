import Phaser from 'phaser';
import type { Actor } from '../core/actors.ts';
import { FlyingCoin, CoinExplosion, ScorePop, BrickPiece, Fireball, StarBurst } from '../core/actors.ts';
import { Enemy } from '../core/enemies.ts';
import { Pickup } from '../core/pickups.ts';
import { MovingPlatform, Spring } from '../core/platforms.ts';
import type { World } from '../core/world.ts';
import { Atlas } from './atlas.ts';
import { DEL, timerPeriod } from '../core/animTiming.ts';

/** Depths: above blocks (3) and Mario, except coins that are still inside their block (behind the ground). */
const DEPTH = { rope: 1.5, platform: 4, behindGround: 1.9, pickup: 5, enemy: 6, effect: 12 } as const;

interface View { show(a: Actor): void; destroy(): void }

/** Mirrors `world.actors` as Phaser images (one image per animation frame, shown/hidden; positions rounded to whole px). */
export class ActorsView {
  private views = new Map<number, View>();
  private seen = new Set<number>();
  private timeMs = 0;

  constructor(private scene: Phaser.Scene, private atlas: Atlas) {}

  /** `timeMs` = world time (the global animation timers of the original). */
  sync(world: World, timeMs = 0): void {
    this.timeMs = timeMs;
    this.seen.clear();
    for (const a of [...world.platforms, ...world.springs, ...world.actors]) {
      if (a.removed) continue;
      this.seen.add(a.id);
      let v = this.views.get(a.id);
      if (!v) { const nv = this.create(a); if (!nv) continue; v = nv; this.views.set(a.id, v); }
      v.show(a);
    }
    for (const [id, v] of this.views) if (!this.seen.has(id)) { v.destroy(); this.views.delete(id); }
  }

  destroy(): void { for (const v of this.views.values()) v.destroy(); this.views.clear(); }

  private create(a: Actor): View | null {
    if (a instanceof FlyingCoin) return this.frames(a, 'FlyingCoinMc', 0, 5, DEL.FAST);
    if (a instanceof CoinExplosion) return this.frames(a, 'CoinExplosionMc', 0, 8, 0);
    if (a instanceof StarBurst) return this.frames(a, 'StarBurstMc', 0, 6, 0);
    if (a instanceof Enemy) return this.enemy(a);
    if (a instanceof Pickup) return a.kind === 'fireFlower' ? this.frames(a, 'FireFlowerMc', 0, 5, DEL.FAST) : this.frames(a, 'MushroomMc', a.kind === 'oneUp' ? 10 : 0, 5, DEL.SLOW);
    if (a instanceof MovingPlatform) return this.platform(a);
    if (a instanceof Spring) return this.spring(a);
    if (a instanceof Fireball) return this.fireball();
    if (a instanceof ScorePop) return this.score(a);
    if (a instanceof BrickPiece) return this.piece(a);
    return null;
  }

  /** Frames [first, first+n) of a clip; frame index from the actor (`frame`) or from its age at a timer period. */
  private frames(_a: Actor, clip: string, first: number, n: number, delay: number): View {
    const imgs: (Phaser.GameObjects.Image | null)[] = [];
    const offs: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const s = this.atlas.sprite(clip, first + i);
      offs.push([s?.offX ?? 0, s?.offY ?? 0]);
      imgs.push(s ? this.scene.add.image(0, 0, s.tex, s.frame).setOrigin(0).setVisible(false) : null);
    }
    let shown = -1;
    return {
      show: (act) => {
        let f = 0;
        if (act instanceof CoinExplosion || act instanceof StarBurst) f = act.frame;
        else f = Math.floor(act.age / (timerPeriod(delay) / 1000)) % n;
        if (!imgs[f]) f = Math.max(0, shown);
        if (f !== shown) { imgs[shown]?.setVisible(false); shown = f; }
        const im = imgs[f]; if (!im) return;
        const hidden = act instanceof FlyingCoin && act.hidden;
        im.setVisible(!hidden).setPosition(Math.round(act.x + offs[f]![0]), Math.round(act.y + offs[f]![1]))
          .setDepth(act instanceof FlyingCoin && act.behindGround || act instanceof Pickup && act.inBox ? DEPTH.behindGround : act instanceof Pickup ? DEPTH.pickup : DEPTH.effect);
      },
      destroy: () => { for (const i of imgs) i?.destroy(); },
    };
  }

  /** An enemy: frame from the enemy, mirrored by its direction; a dead one is flipped upside down about the middle of its hit box. */
  private enemy(e: Enemy): View {
    const n = this.atlas.frameCount(e.clip);
    const sps = Array.from({ length: n }, (_, i) => this.atlas.sprite(e.clip, i));
    const imgs = sps.map((s) => (s ? this.scene.add.image(0, 0, s.tex, s.frame).setOrigin(0).setVisible(false).setDepth(DEPTH.enemy) : null));
    let shown = -1;
    return {
      show: (act) => {
        const en = act as Enemy;
        let f = en.animFrame(this.timeMs);
        if (!imgs[f]) f = Math.max(0, shown);
        if (f !== shown) { imgs[shown]?.setVisible(false); shown = f; }
        const im = imgs[f], sp = sps[f]; if (!im || !sp) return;
        const flipY = en.state === 'die', flipX = en.facing < 0;
        const x = en.x + (flipX ? -(sp.offX + sp.w) : sp.offX);
        const y = flipY ? en.y - en.h - sp.offY - sp.h : en.y + sp.offY;
        im.setVisible(true).setFlip(flipX, flipY).setPosition(Math.round(x), Math.round(y));
      },
      destroy: () => { for (const i of imgs) i?.destroy(); },
    };
  }

  /** PlatformMc `normal-N` (N = width in half tiles) plus the pulley rope, a 2 px line from the wheel down to the platform. */
  private platform(p: MovingPlatform): View {
    const sp = this.atlas.spriteByLabel('PlatformMc', `normal-${p.units}`);
    const im = sp ? this.scene.add.image(0, 0, sp.tex, sp.frame).setOrigin(0).setDepth(DEPTH.platform) : null;
    const rope = p.pulley || p.platType === 'PullyFalling' ? this.scene.add.rectangle(0, 0, 2, 1, p.ropePink ? 0xf8a0b8 : 0xb8b8b8).setOrigin(0).setDepth(DEPTH.rope) : null;
    return {
      show: (act) => {
        const a = act as MovingPlatform;
        if (im && sp) im.setPosition(Math.round(a.x + sp.offX), Math.round(a.y + sp.offY));
        if (rope) { rope.setVisible(!!a.pulley); rope.setPosition(Math.round(a.ropeX) - 1, Math.round(a.ropeTop)).setSize(2, Math.max(1, Math.round(a.y - a.ropeTop))); }
      },
      destroy: () => { im?.destroy(); rope?.destroy(); },
    };
  }

  /** SpringRedMc / SpringGreenMc: frame chosen by the spring (compression animation), drawn at the tile like in the original. */
  private spring(sp: Spring): View {
    const clip = sp.green ? 'SpringGreenMc' : 'SpringRedMc';
    const imgs = [0, 1, 2, 3, 4, 5].map((i) => { const s = this.atlas.sprite(clip, i); return s ? { im: this.scene.add.image(0, 0, s.tex, s.frame).setOrigin(0).setVisible(false).setDepth(DEPTH.platform), s } : null; });
    let shown = -1;
    return {
      show: (act) => {
        const a = act as Spring;
        if (a.frame !== shown) { imgs[shown]?.im.setVisible(false); shown = a.frame; }
        const o = imgs[shown]; if (o) o.im.setVisible(true).setPosition(Math.round(a.x + o.s.offX), Math.round(a.y + o.s.offY));
      },
      destroy: () => { for (const o of imgs) o?.im.destroy(); },
    };
  }

  /** Mario's fireball: fly loop / explosion frames come from the actor; mirrored when shot to the left. */
  private fireball(): View {
    const imgs: (Phaser.GameObjects.Image | null)[] = [];
    const offs: number[][] = [];
    for (let i = 0; i < 10; i++) {
      const s = this.atlas.sprite('MarioFireBallMc', i);
      offs.push([s?.offX ?? 0, s?.offY ?? 0, s?.w ?? 0]);
      imgs.push(s ? this.scene.add.image(0, 0, s.tex, s.frame).setOrigin(0).setVisible(false).setDepth(DEPTH.effect) : null);
    }
    let shown = -1;
    return {
      show: (act) => {
        const fb = act as Fireball, f = fb.frame;
        if (f !== shown) { imgs[shown]?.setVisible(false); shown = f; }
        const im = imgs[f]; if (!im) return;
        // Mirroring about the centre: the clip's offsets are symmetric (-34 / width 68).
        im.setVisible(true).setFlipX(fb.dir < 0).setPosition(Math.round(fb.x + offs[f]![0]!), Math.round(fb.y + offs[f]![1]!));
      },
      destroy: () => { for (const i of imgs) i?.destroy(); },
    };
  }

  /** Score text with FontCharScoreMc digits (frame i = digit i), centred on the actor. */
  private score(a: ScorePop): View {
    if (a.kind === '1up') {
      const s = this.atlas.sprite('OneUpMc', 0);
      const im = s ? this.scene.add.image(0, 0, s.tex, s.frame).setOrigin(0).setDepth(DEPTH.effect + 1) : null;
      return { show: (act) => { if (im) im.setPosition(Math.round(act.x - im.width / 2), Math.round(act.y - im.height / 2)); }, destroy: () => im?.destroy() };
    }
    const digits = String(a.points).split('');
    const imgs = digits.map((d) => {
      const s = this.atlas.sprite('FontCharScoreMc', Number(d));
      return s ? this.scene.add.image(0, 0, s.tex, s.frame).setOrigin(0).setDepth(DEPTH.effect + 1) : null;
    });
    const w = imgs.reduce((acc, i) => acc + (i?.width ?? 0), 0);
    const h = imgs[0]?.height ?? 0;
    return {
      show: (act) => {
        let x = act.x - w / 2;
        for (const i of imgs) { if (!i) continue; i.setPosition(Math.round(x), Math.round(act.y - h / 2)); x += i.width; }
      },
      destroy: () => { for (const i of imgs) i?.destroy(); },
    };
  }

  /** A brick piece: the original `BrickPiece` clip (frame 'brown'; static, stopAnim = true), centred on the actor. */
  private piece(_a: BrickPiece): View {
    const sp = this.atlas.spriteByLabel('BrickPiece', 'brown');
    const im = sp ? this.scene.add.image(0, 0, sp.tex, sp.frame).setOrigin(0).setDepth(DEPTH.effect) : null;
    return {
      show: (act) => { if (im && sp) im.setPosition(Math.round(act.x + sp.offX), Math.round(act.y + sp.offY)); },
      destroy: () => im?.destroy(),
    };
  }
}
