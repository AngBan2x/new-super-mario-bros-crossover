import { BitmapText, type FontSet } from './bitmapText.ts';
import { sceneryText } from '../core/sceneryText.ts';
import { castleHidden } from './castles.ts';
import { waveVeil, wavesInFront, WAVES_FRONT_DEPTH } from './backgrounds.ts';
import { BRIDGE_BREAK_FRAME, BRIDGE_BREAK_FRAMES } from '../core/game.ts';
import Phaser from 'phaser';
import type { Area, Cell } from '../core/levelParser.ts';
import type { World } from '../core/world.ts';
import type { LevelEntity } from '../core/levelEntities.ts';
import { visualOf, type BlockVisual } from '../core/blocks.ts';
import { TILE } from '../core/tiles.ts';
import { Atlas, type Sprite } from './atlas.ts';
import { groundLabel, type Neighbors } from './groundLabels.ts';
import { DEL, cycleFrame, tickAt, timerPeriod } from '../core/animTiming.ts';

/** Dibuja un area con los graficos reales. Los objetos sin grafico propio (enemigos, inicio, etc.) no se dibujan. */
const DEPTH = { scenery: 0, bush: 1, ground: 2, block: 3, blaster: 3.6, coin: 4 } as const;

/** Animacion ciclica: frames `first..last` del clip, un frame por tick del timer (delayMs), con retardo extra en el primero. */
interface Animated { owner?: BlockView; entity?: LevelEntity; imgs: (Phaser.GameObjects.Image | null)[]; n: number; delayMs: number; startDelay: number; tick: number; shown: number }

/** Ticks extra del primer frame de los items animados (de la hoja de paletas del skin). */
export interface FrameDelays { itemBlock: number; coin: number; brick: number }

const BLOCK_NAMES = new Set(['brick', 'itemBlock', 'itemBlockInvisible']);

/** Images of a brick/item block: animated frames (normal state) plus the hit sprites. Shown/hidden according to `visualOf`. */
interface BlockView { e: LevelEntity; baseY: number; normal: Phaser.GameObjects.Image[]; hit: Partial<Record<BlockVisual, Phaser.GameObjects.Image>>; all: { img: Phaser.GameObjects.Image; y: number }[]; shown: BlockVisual | null; animOf: Animated | null }

function baseName(n: string): string { return n; }

export class LevelView {
  private anim: Animated[] = [];
  private blockViews: BlockView[] = [];
  private flagViews: { imgs: Phaser.GameObjects.Image[]; baseY: number[] } | null = null;
  private castleImgs: (Phaser.GameObjects.Image | null)[] = [];
  private castleFirst = 0;
  /** Drawn castles (scenery `castle*`): their sprites are opaque sky blue between the merlons, so the flag only shows above their top edge. */
  private castles: { x0: number; x1: number; top: number }[] = [];
  private axeViews: { e?: LevelEntity; imgs: Phaser.GameObjects.Image[]; hit?: Phaser.GameObjects.Image }[] = [];
  /** Bowser's bridge: one image per piece, the chain, and the break animations in progress. */
  private bridgeViews: { e?: LevelEntity; img: Phaser.GameObjects.Image }[] = [];
  private chainViews: { e?: LevelEntity; img: Phaser.GameObjects.Image }[] = [];
  private breakViews = new Map<object, Phaser.GameObjects.Image[]>();
  private coinViews: { e: LevelEntity; imgs: Phaser.GameObjects.Image[]; done: boolean }[] = [];
  private objs: (Phaser.GameObjects.Image | Phaser.GameObjects.Layer)[] = [];
  private texts: BitmapText[] = [];
  /** etiquetas pedidas que no existen en el atlas (para pruebas y depuracion) */
  readonly missing = new Set<string>();

  constructor(private scene: Phaser.Scene, private atlas: Atlas, private area: Area, private world: World, private delays: FrameDelays = { itemBlock: 0, coin: 0, brick: 0 }, private skin = 0, private fonts?: FontSet) {
    for (let r = 0; r < area.rows; r++) for (let c = 0; c < area.cols; c++) this.drawCell(r, c, area.cells[r]![c]!);
  }

  update(timeMs: number): void {
    for (const a of this.anim) {
      if (a.owner && a.owner.shown !== 'normal') continue;
      if (a.entity?.removed || (a.entity && a.entity === this.world.axeTouched)) continue;
      const tick = tickAt(timeMs, a.delayMs);
      if (tick === a.tick) continue;
      a.tick = tick;
      let f = cycleFrame(tick, a.n, a.startDelay);
      // Un frame sin graficos mantiene el anterior (no se oculta el objeto).
      if (!a.imgs[f]) f = a.shown;
      if (f === a.shown) continue;
      a.imgs[a.shown]?.setVisible(false);
      a.imgs[f]!.setVisible(true);
      a.shown = f;
    }
  }

  /**
   * Registra una animacion ciclica. Como en el original (Brick/ItemBlock/Coin) son NUM_ANIM_FRAMES = 4 frames desde
   * el inicial, recortando los vacios del final. Cada frame es una imagen propia que se muestra/oculta (no se cambia
   * la textura de una imagen viva, lo que producia parpadeos).
   */
  private animate(first: Phaser.GameObjects.Image, clip: string, start: string, delayMs: number, startDelay: number, ox: number, oy: number, nFrames = 4, endLabel?: string, owner?: BlockView, entity?: LevelEntity): Animated | null {
    const f = this.atlas.indexOf(clip, start);
    if (f < 0) return null;
    let n = endLabel ? this.atlas.indexOf(clip, endLabel) - f + 1 : nFrames;
    if (endLabel && n < 2) return null;
    while (n > 1 && this.atlas.frameIsEmpty(clip, f + n - 1)) n--;
    if (n < 2) return null;
    const imgs: (Phaser.GameObjects.Image | null)[] = [first];
    for (let i = 1; i < n; i++) {
      const s = this.atlas.sprite(clip, f + i);
      if (!s) { imgs.push(null); continue; }
      const im = this.scene.add.image(ox + s.offX, oy + s.offY, s.tex, s.frame).setOrigin(0).setDepth(first.depth).setVisible(false);
      this.objs.push(im); imgs.push(im);
      owner?.all.push({ img: im, y: s.offY });
    }
    const a: Animated = { owner, entity, imgs, n, delayMs, startDelay, tick: -1, shown: 0 };
    this.anim.push(a);
    return a;
  }

  private wave(s: Sprite, label: string, x: number, y: number, name: string): void {
    const front = wavesInFront(this.skin, name);
    const draw = (depth: number): Phaser.GameObjects.Image[] => {
      const img = this.put(s, x, y, depth);
      const a = this.animate(img, 'SceneryMc', label, DEL.SLOWEST, 0, x, y, 0, label + 'End');
      return (a ? a.imgs : [img]).filter((i): i is Phaser.GameObjects.Image => !!i);
    };
    draw(front ? WAVES_FRONT_DEPTH : DEPTH.scenery);
    const tint = waveVeil(this.skin, name);
    if (!front || tint === null) return;
    // A tinted copy of the wave, screen-blended over it (see waveVeil).
    if (!this.veil) { this.veil = this.scene.add.layer().setDepth(WAVES_FRONT_DEPTH + 0.1).setVisible(this.hazeOn); this.objs.push(this.veil); }
    for (const i of draw(WAVES_FRONT_DEPTH + 0.1)) this.veil.add(i.setTint(tint).setTintMode(Phaser.TintModes.FILL).setBlendMode(Phaser.BlendModes.SCREEN));
  }

  /** Whether the area has a water haze layer (the waves are veiled only then). */
  setHaze(on: boolean): void {
    this.hazeOn = on;
    this.veil?.setVisible(on);
  }

  private put(s: Sprite, x: number, y: number, depth: number, castle = false): Phaser.GameObjects.Image {
    if (castle) this.castles.push({ x0: x + s.offX, x1: x + s.offX + s.w, top: y + s.offY });
    const img = this.scene.add.image(x + s.offX, y + s.offY, s.tex, s.frame).setOrigin(0).setDepth(depth);
    this.objs.push(img);
    return img;
  }

  private veil: Phaser.GameObjects.Layer | null = null;
  private hazeOn = false;

  destroy(): void { for (const o of this.objs) o.destroy(); for (const s of this.texts) s.destroy(); this.texts = []; this.veil = null; this.objs = []; this.anim = []; this.blockViews = []; this.coinViews = []; this.flagViews = null; this.axeViews = []; this.bridgeViews = []; this.chainViews = []; this.breakViews.clear(); this.castleImgs = []; this.castleFirst = 0; this.castles = []; }

  private sameGround(cell: Cell | undefined, base: string): boolean {
    if (!cell) return false;
    return cell.some((o) => {
      const n = o.name;
      if (n === base) return true;
      if (base === 'groundNormal' && n.startsWith('box')) return true;
      if (base === 'groundBlock' && n === 'groundNormal') return true;
      return false;
    });
  }

  private neighbors(r: number, c: number, base: string): Neighbors {
    const { rows, cols, cells } = this.area;
    const at = (rr: number, cc: number): boolean => {
      if (cc < 0 || cc >= cols || rr >= rows) return true; // los bordes cuentan como suelo
      if (rr < 0) return false;
      return this.sameGround(cells[rr]![cc], base);
    };
    return {
      above: at(r - 1, c), below: at(r + 1, c), left: at(r, c - 1), right: at(r, c + 1),
      aboveLeft: at(r - 1, c - 1), aboveRight: at(r - 1, c + 1), belowLeft: at(r + 1, c - 1), belowRight: at(r + 1, c + 1),
    };
  }

  private bushLabel(r: number, c: number): string {
    const has = (cc: number) => this.area.cells[r]![cc]?.some((o) => o.name === 'bushGreen') ?? false;
    const l = has(c - 1), rt = has(c + 1);
    return l && rt ? 'bushGreenMid' : rt ? 'bushGreenLeft' : l ? 'bushGreenRight' : 'bushGreenSmall';
  }

  private sprite(clip: string, label: string): Sprite | null {
    const s = this.atlas.spriteByLabel(clip, label);
    if (!s) this.missing.add(`${clip}:${label}`);
    return s;
  }

  /** Block (brick / item block / invisible block): normal animation plus hit sprites; state comes from the entity. */
  private drawBlock(n: string, x: number, y: number, r: number, c: number): void {
    if (this.world.brokenBlockAt(c, r)) return; // destroyed bricks stay gone when the view is rebuilt (theme / skin change)
    const e = this.world.blockAt(c, r);
    const isBrick = n === 'brick';
    const clip = isBrick ? 'BrickMc' : 'ItemBlockMc';
    const s = this.sprite(clip, isBrick ? 'brick' : 'start');
    if (!s) return;
    const img = this.put(s, x, y, DEPTH.block);
    if (!e) { if (!isBrick) this.animate(img, clip, 'start', DEL.SLOWEST, this.delays.itemBlock, x, y); return; }
    const bv: BlockView = { e, baseY: y, normal: [img], hit: {}, all: [{ img, y: s.offY }], shown: null, animOf: null };
    bv.animOf = isBrick ? this.animate(img, clip, 'brick', DEL.SLOWEST, this.delays.brick, x, y, 4, undefined, bv)
      : this.animate(img, clip, 'start', DEL.SLOWEST, this.delays.itemBlock, x, y, 4, undefined, bv);
    if (bv.animOf) bv.normal = bv.animOf.imgs.filter((i): i is Phaser.GameObjects.Image => !!i);
    for (const label of (isBrick ? ['hitMoving', 'hitResting'] : ['hitMoving', 'hitResting', 'hitRestingInvisible']) as ('hitMoving' | 'hitResting' | 'hitRestingInvisible')[]) {
      const hs = this.sprite(clip, label);
      if (!hs) continue;
      const him = this.put(hs, x, y, DEPTH.block).setVisible(false);
      bv.hit[label] = him; bv.all.push({ img: him, y: hs.offY });
    }
    this.blockViews.push(bv);
  }

  /** BowserBridge.startBreak: the break clip (BowserBridgeMc frames 1..9) plays once at ANIM_MIN_FAST on each broken piece. */
  private syncBridgeBreaks(): void {
    const live = new Set<object>(this.world.bridgeBreaks);
    for (const [k, imgs] of this.breakViews) if (!live.has(k)) { for (const im of imgs) im.destroy(); this.breakViews.delete(k); }
    for (const b of this.world.bridgeBreaks) {
      let imgs = this.breakViews.get(b);
      if (!imgs) {
        imgs = [];
        for (let i = 0; i < BRIDGE_BREAK_FRAMES; i++) {
          const sp = this.atlas.sprite('BowserBridgeMc', 1 + i);
          imgs.push(sp ? this.scene.add.image(b.x + sp.offX, b.y + sp.offY, sp.tex, sp.frame).setOrigin(0).setDepth(DEPTH.ground).setVisible(false) : (null as never));
        }
        this.breakViews.set(b, imgs);
      }
      const f = Math.min(BRIDGE_BREAK_FRAMES - 1, Math.floor(b.t / BRIDGE_BREAK_FRAME));
      imgs.forEach((im, i) => im?.setVisible(i === f));
    }
  }

  /** Brings block images in line with the entities (visual state and bounce offset). Call once per frame. */
  syncBlocks(timeMs = 0): void {
    const pole = this.world.pole;
    if (pole && this.flagViews) { const dy = Math.round(pole.flagY - pole.flagStartY); this.flagViews.imgs.forEach((im, i) => { im.y = this.flagViews!.baseY[i]! + dy; }); }
    this.syncCastleFlag(timeMs);
    for (const av of this.axeViews) {
      if (av.e?.removed) { for (const im of av.imgs) im.setVisible(false); av.hit?.setVisible(false); }
      else if (av.e && av.e === this.world.axeTouched) { for (const im of av.imgs) im.setVisible(false); av.hit?.setVisible(true); }
    }
    for (const bv of this.bridgeViews) if (bv.e?.removed) bv.img.setVisible(false);
    for (const cv of this.chainViews) if (cv.e?.removed) cv.img.setVisible(false);
    this.syncBridgeBreaks();
    for (const cv of this.coinViews) if (!cv.done && cv.e.removed) { cv.done = true; for (const im of cv.imgs) im.setVisible(false); }
    for (const bv of this.blockViews) {
      const v = visualOf(bv.e);
      if (v !== bv.shown) {
        bv.shown = v;
        for (const im of bv.normal) im.setVisible(false);
        for (const im of Object.values(bv.hit)) im?.setVisible(false);
        if (v === 'normal') { const a = bv.animOf; (a ? a.imgs[a.shown] ?? bv.normal[0] : bv.normal[0])?.setVisible(true); }
        else if (v !== 'hidden') (bv.hit[v] ?? bv.hit.hitResting ?? bv.hit.hitMoving)?.setVisible(true);
      }
      const off = bv.e.block ? Math.round(bv.e.block.offY) : 0;
      for (const o of bv.all) o.img.y = bv.baseY + o.y + off;
    }
  }

  /** CastleFlagMc appears when it starts to rise at the castle door (Level.raiseFlag) and waves while it goes up. */
  private syncCastleFlag(timeMs: number): void {
    const cf = this.world.castle;
    if (!cf || (!cf.raising && cf.y >= cf.startY)) return;
    if (!this.castleImgs.length) {
      // CastleFlag.checkFrame: when the animation reaches the frame labelled "end" it jumps back to "start" in the same tick, so that frame
      // is never shown (here it repeats the last visible one: it was drawn twice). Cycle = frames start .. end-1, trailing empties trimmed.
      const first = Math.max(0, this.atlas.indexOf('CastleFlagMc', 'start'));
      const end = this.atlas.indexOf('CastleFlagMc', 'end');
      let n = end > first ? end - first : 4;
      while (n > 1 && this.atlas.frameIsEmpty('CastleFlagMc', first + n - 1)) n--;
      for (let i = 0; i < n; i++) {
        const s = this.atlas.sprite('CastleFlagMc', first + i);
        this.castleImgs.push(s ? this.put(s, cf.x, cf.y, DEPTH.scenery - 1).setVisible(false) /* addChildAt(castleFlag, 1): behind the castle */ : null);
      }
      this.castleFirst = first;
    }
    const n = this.castleImgs.length;
    const f = Math.floor(timeMs / timerPeriod(DEL.SLOWEST)) % Math.max(1, n); // MAIN_ANIM_TMR = ANIM_SLOWEST_TMR
    this.castleImgs.forEach((im, i) => {
      if (!im) return;
      const s = this.atlas.sprite('CastleFlagMc', this.castleFirst + i)!;
      im.setVisible(i === f).setPosition(Math.round(cf.x + s.offX), Math.round(cf.y + s.offY));
      // No cropping: the flag sits behind the castle (addChildAt(castleFlag, 1)) and the castle sprite itself is opaque
      // (sky-blue between the merlons), so it hides exactly what the original hides.
    });
  }

  private drawCell(r: number, c: number, cell: Cell): void {
    const x = c * TILE, y = r * TILE;
    for (const o of cell) {
      const n = baseName(o.name);
      let s: Sprite | null = null;
      if (n === 'groundNormal' || n === 'groundBlock') {
        const label = groundLabel(n, this.neighbors(r, c, n));
        s = this.atlas.spriteByLabel('GroundThemeMc', label) ?? this.sprite('GroundThemeMc', n === 'groundBlock' ? 'groundBlock' : label);
        if (s) this.put(s, x, y, DEPTH.ground); else this.missing.add(`GroundThemeMc:${label}`);
      } else if (n === 'groundWideNormal') {
        // SimpleGround.getWideGround: 2x2 checkerboard of Lft/Rht halves; an end without a neighbour becomes Sin.
        const has = (cc: number) => this.sameGround(this.area.cells[r]![cc], n);
        const xEven = c % 2 === 0, yEven = r % 2 === 0;
        let suffix = xEven === yEven ? 'Rht' : 'Lft';
        if ((suffix === 'Lft' && !has(c + 1)) || (suffix === 'Rht' && !has(c - 1))) suffix = 'Sin';
        s = this.atlas.spriteByLabel('GroundThemeMc', `groundWide${suffix}`);
        if (s) this.put(s, x, y, DEPTH.ground); else this.missing.add(`GroundThemeMc:groundWide${suffix}`);
      } else if (n === 'groundCoral' || n === 'groundRail') {
        // Coral stacks only vertically, rails only horizontally (like groundMushroom); labels groundCoral{Top,Mid,Bot,Sin}Sin / groundRailSin{Lft,Mid,Rht,Sin}.
        const nb = this.neighbors(r, c, n);
        const none = { aboveLeft: false, aboveRight: false, belowLeft: false, belowRight: false };
        const label = groundLabel(n, n === 'groundCoral' ? { ...nb, ...none, left: false, right: false } : { ...nb, ...none, above: false, below: false });
        s = this.atlas.spriteByLabel('GroundThemeMc', label) ?? this.atlas.spriteByLabel('GroundThemeMc', n);
        if (s) this.put(s, x, y, DEPTH.ground); else this.missing.add(`GroundThemeMc:${label}`);
      } else if (n === 'groundSinglePiece') {
        s = this.atlas.spriteByLabel('GroundThemeMc', n);
        if (s) this.put(s, x, y, DEPTH.ground); else this.missing.add(`GroundThemeMc:${n}`);
      } else if (n === 'boxGray') {
        s = this.atlas.spriteByLabel('GroundThemeMc', n);
        if (s) this.put(s, x, y, DEPTH.ground); else this.missing.add(`GroundThemeMc:${n}`);
      } else if (n === 'groundMushroom') {
        // HORIZONTAL_ONLY ground: only left/right neighbours pick the label (groundMushroomSin{Lft,Mid,Rht,Sin}).
        const nb = this.neighbors(r, c, n);
        const label = groundLabel(n, { ...nb, above: false, below: false, aboveLeft: false, aboveRight: false, belowLeft: false, belowRight: false });
        s = this.atlas.spriteByLabel('GroundThemeMc', label);
        if (s) this.put(s, x, y, DEPTH.ground); else this.missing.add(`GroundThemeMc:${label}`);
      } else if (n.startsWith('standardPlatformStem')) {
        // Platform stems are not in Scenery.as BACK_LAYER_DCT, so Level.setIndexOfStgObjs stacks them above the back layer (clouds, hills, bushes, trees).
        s = this.atlas.spriteByLabel('SceneryThemeMc', n);
        if (s) this.put(s, x, y, DEPTH.scenery + 0.25); else this.missing.add(`SceneryThemeMc:${n}`);
      } else if (n === 'groundFlagPoleBlock') {
        s = this.sprite('GroundThemeMc', n); if (s) this.put(s, x, y, DEPTH.ground);
      } else if (n === 'groundBillBlasterTop') {
        // The Top tile is a Canon object (ground/Canon.as): its art is the CanonMc clip, not a SimpleGroundMc label.
        s = this.atlas.sprite('CanonMc', 0);
        if (s) this.put(s, x, y, DEPTH.blaster); else this.missing.add('CanonMc');
      } else if (n.startsWith('groundPipe') || n.startsWith('groundBillBlaster') || n === 'groundUnbreakableBrick') {
        s = this.atlas.spriteByLabel('SimpleGroundMc', n);
        if (s) this.put(s, x, y, n.startsWith('groundBillBlaster') ? DEPTH.blaster : DEPTH.ground); else this.missing.add(`SimpleGroundMc:${n}`);
      } else if (BLOCK_NAMES.has(n)) {
        this.drawBlock(n, x, y, r, c);
      } else if (n === 'coin') {
        s = this.sprite('CoinMc', 'start');
        if (s) {
          // shiftRight/shiftUp move pickups half a tile (Level.as).
          const cx = x + TILE / 2 + (o.props['shiftRight'] !== undefined ? TILE / 2 : 0);
          const cy = y + TILE - (o.props['shiftUp'] !== undefined ? TILE / 2 : 0);
          const img = this.put(s, cx, cy, DEPTH.coin);
          const e = this.world.coinAt(c, r);
          const a = this.animate(img, 'CoinMc', 'start', DEL.SLOWEST, this.delays.coin, cx, cy, 4, undefined, undefined, e);
          if (e) this.coinViews.push({ e, imgs: a ? a.imgs.filter((i): i is Phaser.GameObjects.Image => !!i) : [img], done: false });
        }
      } else if (n.startsWith('sceneryText')) {
        const sign = sceneryText(n, o.props['shiftRight'] !== undefined);
        if (sign && this.fonts) this.texts.push(new BitmapText(this.scene, this.fonts, x + sign.cx, y + sign.dy, { depth: DEPTH.scenery + 0.25, center: true, world: true }).setText(sign.text));
      } else if (n === 'bushGreen') {
        const bl = this.bushLabel(r, c);
        s = this.sprite('SceneryThemeMc', bl);
        if (s) { const img = this.put(s, x, y, DEPTH.scenery); this.animate(img, 'SceneryThemeMc', bl, DEL.SUPER_SLOWEST, 0, x, y, 0, bl + 'End'); }
      } else if (n === 'wavesDay' || n === 'wavesNight' || n === 'wavesLava') {
        // Scenery.as: water surface; 'wavesDay' alternates the Even / Odd art tile by tile. Animated at ANIM_SLOWEST_TMR.
        const bl = n === 'wavesDay' ? (c % 2 === 0 ? 'wavesDayEven' : 'wavesDayOdd') : n;
        s = this.sprite('SceneryMc', bl);
        if (s) this.wave(s, bl, x, y, n);
      } else if (n === 'bowserBridge') {
        // BowserBridge extends Ground: drawn like ground (it is solid).
        s = this.atlas.spriteByLabel('GroundThemeMc', 'bowserBridge');
        if (s) this.bridgeViews.push({ e: this.world.entities.find((en) => en.name === 'bowserBridge' && en.col === c && en.row === r), img: this.put(s, x, y, DEPTH.ground) }); else this.missing.add('GroundThemeMc:bowserBridge');
      } else if (n === 'bowserAxe') {
        // Pickup anchored at the bottom centre of its cell; animated until grabbed (Level.getEntity removes it then).
        s = this.sprite('BowserAxeMc', 'start');
        if (s) {
          const cx = x + TILE / 2, cy = y + TILE;
          const img = this.put(s, cx, cy, DEPTH.coin);
          const e = this.world.byKind('axe').find((a) => a.col === c && a.row === r);
          const a = this.animate(img, 'BowserAxeMc', 'start', DEL.SLOWEST, 0, cx, cy, 4, 'end', undefined, e);
          const hs = this.sprite('BowserAxeMc', 'hitStart');
          const hit = hs ? this.put(hs, cx, cy, DEPTH.coin).setVisible(false) : undefined;
          this.axeViews.push({ e, imgs: (a ? a.imgs : [img]).filter((i): i is Phaser.GameObjects.Image => !!i), hit });
        }
      } else if (n === 'toad' || n === 'peach') {
        // Scenery.as turns the bottom label into an NPC drawn from the character's icon clip (MarioBaseIconMc 'toad' / 'princess').
        s = this.sprite('MarioBaseIconMc', n === 'toad' ? 'toad' : 'princess');
        if (s) this.put(s, x + TILE / 2, y + TILE, DEPTH.scenery + 0.25);
      } else if (castleHidden(n, r, this.skin)) {
        // top castle of a stacked castle: not drawn in these skins
      } else if (this.atlas.indexOf('SceneryMc', n) >= 0) {
        // La bandera cuelga a la izquierda del asta: FlagPole.rcvFlag() hace flag.x = nx - TILE, con nx = celda + TILE/2.
        const fx = n === 'flag' ? x - TILE / 2 : x;
        s = this.atlas.spriteByLabel('SceneryMc', n);
        // Scenery.as FRONT_LAYER_DCT (castles, railing) is drawn after the normal scenery (bushes); BACK_LAYER_DCT (waves, colour fills) before it.
        const depth = n.startsWith('castle') || n === 'railing' ? DEPTH.bush + 0.5 : /^(waves|color)/.test(n) ? DEPTH.scenery - 0.5 : n === 'flag' ? DEPTH.scenery + 0.2 : DEPTH.scenery; // the flag stays over the pole cells below it
        if (s) { const img = this.put(s, fx, y, depth, n.startsWith('castle')); if (n === 'bridgeChain') this.chainViews.push({ e: this.world.entities.find((en) => en.name === 'bridgeChain' && en.col === c && en.row === r), img }); if (n === 'flag') { const a = this.animate(img, 'SceneryMc', 'flag', DEL.SLOWEST, 0, fx, y, 0, 'flagEnd'); const imgs = (a ? a.imgs : [img]).filter((i): i is Phaser.GameObjects.Image => !!i); this.flagViews = { imgs, baseY: imgs.map((i) => i.y) }; } }
      }
    }
  }
}
