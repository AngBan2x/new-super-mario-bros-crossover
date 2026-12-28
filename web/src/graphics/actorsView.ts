import Phaser from 'phaser';
import type { Actor } from '../core/actors.ts';
import { FlyingCoin, CoinExplosion, ScorePop, BrickPiece, Fireball, StarBurst } from '../core/actors.ts';
import { Enemy } from '../core/enemies.ts';
import { FireBar, Podoboo } from '../core/hazards.ts';
import { Hammer, CanonSmoke } from '../core/hammerBro.ts';
import { BowserFireBall, BowserSpark } from '../core/bowser.ts';
import { Pickup } from '../core/pickups.ts';
import { Bubble } from '../core/water.ts';
import { Vine } from '../core/vine.ts';
import { HammerWeapon } from '../core/hammer.ts';
import { MovingPlatform, Spring } from '../core/platforms.ts';
import type { World } from '../core/world.ts';
import { Atlas } from './atlas.ts';
import { DEL, timerPeriod } from '../core/animTiming.ts';
import { SCORE_CELL, scoreLayout } from '../core/scoreFont.ts';

/** Depths: above blocks (3) and Mario, except coins that are still inside their block (behind the ground). */
const DEPTH = { rope: 1.5, platform: 4, behindGround: 1.9, behindBlaster: 3.5, pickup: 5, enemy: 6, effect: 12 } as const;

interface View { show(a: Actor): void; destroy(): void }

/** Mirrors `world.actors` as Phaser images (one image per animation frame, shown/hidden; positions rounded to whole px). */
export class ActorsView {
  private views = new Map<number, View>();
  private seen = new Set<number>();

  constructor(private scene: Phaser.Scene, private atlas: Atlas) {}

  sync(world: World): void {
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
    if (a instanceof Vine) return this.vine();
    if (a instanceof Bubble) return this.frames(a, 'BubbleMc', 0, 1, 0);
    if (a instanceof FlyingCoin) return this.frames(a, 'FlyingCoinMc', 0, 5, DEL.FAST);
    if (a instanceof CoinExplosion) return this.frames(a, 'CoinExplosionMc', 0, 8, 0);
    if (a instanceof StarBurst) return this.frames(a, 'StarBurstMc', 0, 6, 0);
    if (a instanceof Enemy) return this.enemy(a);
    if (a instanceof FireBar) return this.fireBar(a);
    if (a instanceof Podoboo) return this.podoboo();
    if (a instanceof Hammer) return this.hammer(a.first);
    if (a instanceof BowserFireBall) return this.bowserFireBall(a);
    if (a instanceof BowserSpark) return this.bowserSpark(a);
    if (a instanceof CanonSmoke) return this.canonSmoke();
    if (a instanceof Pickup && a.kind === 'star') return this.frames(a, 'StarMc', 0, 4, DEL.FAST); // Star.as: ANIM_FAST_TMR, checkFrame loops on totalFrames (frame 5 is the loop end)
    if (a instanceof HammerWeapon) return this.hammerView();
    if (a instanceof Pickup && (a.kind === 'clock' || a.kind === 'atom' || a.kind === 'bee' || a.kind === 'rabbit' || a.kind === 'hammer' || a.kind === 'wing')) return this.frames(a, { clock: 'ClockMc', atom: 'AtomMc', bee: 'HudsonBeeMc', rabbit: 'ExplodingRabbitPowerupMc', hammer: 'HammerPickupMc', wing: 'WingMc' }[a.kind], 0, 4, DEL.MODERATE); // ANIM_MODERATE_TMR
    if (a instanceof Pickup) return a.kind === 'fireFlower' ? this.frames(a, 'FireFlowerMc', 0, 5, DEL.FAST) : this.frames(a, 'MushroomMc', a.kind === 'oneUp' ? 10 : a.kind === 'poison' ? 5 : 0, 5, DEL.SLOW);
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

  /** An enemy: frame from the enemy, mirrored by its direction; a dead one is mirrored about its origin (scaleY = -1). */
  private enemy(e: Enemy): View {
    const n = this.atlas.frameCount(e.clip);
    if (n === 0) console.warn(`Atlas has no clip '${e.clip}': regenerate atlas.json (python3 tools/extract_atlas.py <exe> web/public/assets/atlas.json)`);
    const sps = Array.from({ length: n }, (_, i) => this.atlas.sprite(e.clip, i));
    const imgs = sps.map((s) => (s ? this.scene.add.image(0, 0, s.tex, s.frame).setOrigin(0).setVisible(false).setDepth(e.behindGround ? (e.clip === 'BulletBill' ? DEPTH.behindBlaster : DEPTH.behindGround) : DEPTH.enemy) : null));
    let shown = -1;
    return {
      show: (act) => {
        const en = act as Enemy;
        let f = en.animFrame();
        if (!imgs[f]) f = Math.max(0, shown);
        if (f !== shown) { imgs[shown]?.setVisible(false); shown = f; }
        const im = imgs[f], sp = sps[f]; if (!im || !sp) return;
        im.setDepth(en.behindGround ? (en.clip === 'BulletBill' ? DEPTH.behindBlaster : DEPTH.behindGround) : DEPTH.enemy); // bullets leave the blaster's back after one tile
        const flipY = en.state === 'die' || en.upsideDown, flipX = en.facing < 0;
        const x = en.x + (flipX ? -(sp.offX + sp.w) : sp.offX);
        const y = flipY ? en.y - sp.offY - sp.h : en.y + sp.offY; // flipped about the origin (scaleY = -1)
        im.setVisible(true).setFlip(flipX, flipY).setPosition(Math.round(x), Math.round(y));
      },
      destroy: () => { for (const i of imgs) i?.destroy(); },
    };
  }

  /** Fire bar: the fire balls (FireBarChildMc: checkFrame jumps back to `start` on reaching `end`, so only the first 4 frames show; SLOW timer) rotated with the bar around its pivot, like the original. */
  private fireBar(b: FireBar): View {
    const frames = 4, PAD = 8;
    // Each frame is copied into its own canvas with a transparent margin: a rotated quad of the raw sheet frame samples the neighbouring cells at its edges.
    const tex = Array.from({ length: frames }, (_, i) => {
      const sp = this.atlas.sprite('FireBarChildMc', i); if (!sp) return null;
      const t = this.scene.textures.get(sp.tex), fr = t.get(sp.frame);
      const id = `firebar-ball-${i}`;
      if (!this.scene.textures.exists(id)) {
        const c = this.scene.textures.createCanvas(id, Math.round(sp.w) + 2 * PAD, Math.round(sp.h) + 2 * PAD)!;
        c.getContext().drawImage(t.getSourceImage() as CanvasImageSource, fr.cutX, fr.cutY, fr.cutWidth, fr.cutHeight, PAD, PAD, Math.round(sp.w), Math.round(sp.h));
        c.refresh();
      }
      return { id, sp };
    });
    const imgs = Array.from({ length: b.count }, () => tex.map((t) => (t ? this.scene.add.image(0, 0, t.id).setVisible(false).setDepth(DEPTH.enemy) : null)));
    let shown = -1;
    return {
      show: () => {
        const f = Math.floor(b.age / (timerPeriod(DEL.SLOW) / 1000)) % frames;
        const t = tex[f]; if (!t) return;
        for (let i = 0; i < imgs.length; i++) {
          const p = b.ballAt(i);
          if (shown >= 0 && shown !== f) imgs[i]![shown]?.setVisible(false);
          const im = imgs[i]![f]; if (!im) continue;
          // Pivot of the rotation = the clip origin (the sprite is offset by offX/offY inside its padded canvas).
          im.setOrigin((PAD - t.sp.offX) / (Math.round(t.sp.w) + 2 * PAD), (PAD - t.sp.offY) / (Math.round(t.sp.h) + 2 * PAD)).setVisible(true)
            .setPosition(Math.round(p.x), Math.round(p.y)).setRotation((b.angle * Math.PI) / 180);
        }
        shown = f;
      },
      destroy: () => { for (const row of imgs) for (const i of row) i?.destroy(); },
    };
  }

  /** HammerWeapon: `above` / `side` frames of HammerWeaponMc, mirrored with Mario's facing. */
  private hammerView(): View {
    const sps = [0, 1].map((i) => this.atlas.sprite('HammerWeaponMc', i));
    const ims = sps.map((sp) => (sp ? this.scene.add.image(0, 0, sp.tex, sp.frame).setOrigin(0).setVisible(false).setDepth(DEPTH.enemy) : null));
    return {
      show: (act) => {
        const h = act as HammerWeapon, i = h.above ? 0 : 1, sp = sps[i], im = ims[i];
        ims[1 - i]?.setVisible(false);
        if (!sp || !im) return;
        const flip = h.owner.facing < 0;
        im.setVisible(true).setFlip(flip, false).setPosition(Math.round(h.x + (flip ? -(sp.offX + sp.w) : sp.offX)), Math.round(h.y + sp.offY));
      },
      destroy: () => { for (const i of ims) i?.destroy(); },
    };
  }

  /** Vine: head (VineMc) above `y` and one VineSegmentMc per 32 px below it; 4 frames at ANIM_SLOWEST_TMR, always behind the ground. */
  private vine(): View {
    const head = Array.from({ length: 4 }, (_, i) => this.atlas.sprite('VineMc', i));
    const seg = Array.from({ length: 4 }, (_, i) => this.atlas.sprite('VineSegmentMc', i));
    const mk = (sp: typeof head[number]) => (sp ? this.scene.add.image(0, 0, sp.tex, sp.frame).setOrigin(0).setVisible(false).setDepth(DEPTH.behindGround) : null);
    const heads = head.map(mk);
    const segs: (Phaser.GameObjects.Image | null)[][] = []; // segs[k][frame]
    let shown = -1;
    return {
      show: (act) => {
        const v = act as Vine;
        const f = Math.floor(v.age / (timerPeriod(DEL.SLOWEST) / 1000)) % 4;
        while (segs.length < v.segments) segs.push(seg.map(mk));
        const x = Math.round(v.x), y = Math.round(v.y);
        if (f !== shown) { heads[shown]?.setVisible(false); for (const row of segs) row[shown]?.setVisible(false); shown = f; }
        const h = heads[f], hs = head[f]; if (h && hs) h.setVisible(true).setPosition(x + hs.offX, y + hs.offY);
        for (let k = 0; k < segs.length; k++) { const im = segs[k]![f], ss = seg[f]; if (im && ss) im.setVisible(k < v.segments).setPosition(x + ss.offX, y + k * 32 + ss.offY); }
      },
      destroy: () => { for (const i of heads) i?.destroy(); for (const r of segs) for (const i of r) i?.destroy(); },
    };
  }

  /** Podoboo (LavaFireBallMc: the frame after `end` is never shown, so the cycle is the first 3 frames; SLOW timer), mirrored vertically while it falls. */
  private podoboo(): View {
    const sps = Array.from({ length: 3 }, (_, i) => this.atlas.sprite('LavaFireBallMc', i));
    const imgs = sps.map((s) => (s ? this.scene.add.image(0, 0, s.tex, s.frame).setOrigin(0).setVisible(false).setDepth(DEPTH.enemy) : null));
    let shown = -1;
    return {
      show: (act) => {
        const p = act as Podoboo;
        const f = Math.floor(p.age / (timerPeriod(DEL.SLOW) / 1000)) % 3;
        if (f !== shown) { imgs[shown]?.setVisible(false); shown = f; }
        const im = imgs[f], sp = sps[f]; if (!im || !sp) return;
        im.setVisible(true).setFlipY(p.flipped).setPosition(Math.round(p.x + sp.offX), Math.round(p.y + (p.flipped ? -sp.offY - sp.h : sp.offY)));
      },
      destroy: () => { for (const i of imgs) i?.destroy(); },
    };
  }

  /** CanonSmokeMc `start`..`end` (the `end` frame is never shown), mirrored for the left side. */
  private canonSmoke(): View {
    const sps = Array.from({ length: 4 }, (_, i) => this.atlas.sprite('CanonSmokeMc', i));
    const imgs = sps.map((s) => (s ? this.scene.add.image(0, 0, s.tex, s.frame).setOrigin(0).setVisible(false).setDepth(DEPTH.effect) : null));
    let shown = -1;
    return {
      show: (act) => {
        const c = act as CanonSmoke, f = Math.min(3, c.frame);
        if (f !== shown) { imgs[shown]?.setVisible(false); shown = f; }
        const im = imgs[f], sp = sps[f]; if (!im || !sp) return;
        const flip = c.dir < 0;
        im.setVisible(true).setFlipX(flip).setPosition(Math.round(c.x + (flip ? -(sp.offX + sp.w) : sp.offX)), Math.round(c.y + sp.offY));
      },
      destroy: () => { for (const i of imgs) i?.destroy(); },
    };
  }

  /** Hammer (HammerMc normalStart..normalEnd; the last frame is never shown), mirrored when thrown to the left. */
  private hammer(first = 0): View {
    const sps = Array.from({ length: 4 }, (_, i) => this.atlas.sprite('HammerMc', first + i));
    const imgs = sps.map((s) => (s ? this.scene.add.image(0, 0, s.tex, s.frame).setOrigin(0).setVisible(false).setDepth(DEPTH.enemy) : null));
    let shown = -1;
    return {
      show: (act) => {
        const h = act as Hammer, f = h.frame;
        if (f !== shown) { imgs[shown]?.setVisible(false); shown = f; }
        const im = imgs[f], sp = sps[f]; if (!im || !sp) return;
        const flip = h.dir < 0;
        im.setVisible(true).setFlipX(flip).setPosition(Math.round(h.x + (flip ? -(sp.offX + sp.w) : sp.offX)), Math.round(h.y + sp.offY));
      },
      destroy: () => { for (const i of imgs) i?.destroy(); },
    };
  }

  /** BowserFireBallMc: 2 frames, mirrored (it flies left). */
  private bowserFireBall(fb: BowserFireBall): View {
    const sps = [0, 1].map((i) => this.atlas.sprite(fb.clip, i));
    const imgs = sps.map((s) => (s ? this.scene.add.image(0, 0, s.tex, s.frame).setOrigin(0).setVisible(false).setDepth(DEPTH.enemy) : null));
    let shown = -1;
    return {
      show: (act) => {
        const b = act as BowserFireBall, f = b.frame;
        if (f !== shown) { imgs[shown]?.setVisible(false); shown = f; }
        const im = imgs[f], sp = sps[f]; if (!im || !sp) return;
        im.setVisible(true).setFlipX(true).setPosition(Math.round(b.x - (sp.offX + sp.w)), Math.round(b.y + sp.offY));
      },
      destroy: () => { for (const i of imgs) i?.destroy(); },
    };
  }

  /** BowserFireBallSparkMc `start`..`end` (the `end` frame is never shown). */
  private bowserSpark(s0: BowserSpark): View {
    const sps = [0, 1, 2].map((i) => this.atlas.sprite(s0.clip, i));
    const imgs = sps.map((s) => (s ? this.scene.add.image(0, 0, s.tex, s.frame).setOrigin(0).setVisible(false).setDepth(DEPTH.effect) : null));
    let shown = -1;
    return {
      show: (act) => {
        const s = act as BowserSpark, f = Math.min(2, s.frame);
        if (f !== shown) { imgs[shown]?.setVisible(false); shown = f; }
        const im = imgs[f], sp = sps[f]; if (!im || !sp) return;
        im.setVisible(true).setPosition(Math.round(s.x + sp.offX), Math.round(s.y + sp.offY));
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
      const s = this.atlas.fxSprite('MarioFireBallMc', i); // keeps the fire colors while Mario flashes (star)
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

  /** Score text with FontCharScoreMc digits (frame i = digit i). */
  private score(a: ScorePop): View {
    if (a.kind === '1up') {
      const s = this.atlas.sprite('OneUpMc', 0);
      const im = s ? this.scene.add.image(0, 0, s.tex, s.frame).setOrigin(0).setDepth(DEPTH.effect + 1) : null;
      const place = this.popAnchor(a);
      return {
        show: (act) => { if (!im) return; const p = place(act.x - im.width / 2, act.y - im.height / 2); im.setScrollFactor(0).setPosition(Math.round(p.x), Math.round(p.y)); },
        destroy: () => im?.destroy(),
      };
    }
    const digits = String(a.points).split('').map(Number);
    const imgs = digits.map((d) => {
      const s = this.atlas.sprite('FontCharScoreMc', d);
      return s ? this.scene.add.image(0, 0, s.tex, s.frame).setOrigin(0).setDepth(DEPTH.effect + 1) : null;
    });
    const { xs, width } = scoreLayout(digits.map((d) => this.atlas.scoreAdvance[d] ?? SCORE_CELL));
    const h = imgs[0]?.height ?? 0;
    const place = this.popAnchor(a);
    return {
      show: (act) => {
        // FlagPole's text is a level object anchored at its top left; ScorePop is centred and fixed to the screen.
        const { x, y } = a.tracksFlag ? act : place(act.x - width / 2, act.y - h / 2);
        imgs.forEach((i, k) => i?.setPosition(Math.round(x + xs[k]!), Math.round(y)).setScrollFactor(a.tracksFlag ? 1 : 0));
      },
      destroy: () => { for (const i of imgs) i?.destroy(); },
    };
  }

  /** ScorePop lives on the HUD (LevelForeground): it keeps the screen position it appeared at while the camera moves. */
  private popAnchor(_a: ScorePop): (x: number, y: number) => { x: number; y: number } {
    const scroll = this.scene.cameras.main.scrollX;
    return (x, y) => ({ x: x - scroll, y });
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
