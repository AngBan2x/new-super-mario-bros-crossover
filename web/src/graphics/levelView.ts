import Phaser from 'phaser';
import type { Area, Cell } from '../core/levelParser.ts';
import { TILE } from '../core/tiles.ts';
import { Atlas, type Sprite } from './atlas.ts';
import { groundLabel, type Neighbors } from './groundLabels.ts';
import { DEL, cycleFrame, tickAt } from '../core/animTiming.ts';

/** Dibuja un area con los graficos reales. Los objetos sin grafico propio (enemigos, inicio, etc.) no se dibujan. */
const DEPTH = { scenery: 0, bush: 1, ground: 2, block: 3, coin: 4 } as const;

/** Animacion ciclica: frames `first..last` del clip, un frame por tick del timer (delayMs), con retardo extra en el primero. */
interface Animated { img: Phaser.GameObjects.Image; clip: string; first: number; n: number; delayMs: number; startDelay: number; origin: { x: number; y: number }; tick: number }

/** Ticks extra del primer frame de los items animados (de la hoja de paletas del skin). */
export interface FrameDelays { itemBlock: number; coin: number; brick: number }

const BLOCK_NAMES = new Set(['brick', 'itemBlock']);

function baseName(n: string): string { return n; }

export class LevelView {
  private anim: Animated[] = [];
  private objs: Phaser.GameObjects.Image[] = [];
  /** etiquetas pedidas que no existen en el atlas (para pruebas y depuracion) */
  readonly missing = new Set<string>();

  constructor(private scene: Phaser.Scene, private atlas: Atlas, private area: Area, private delays: FrameDelays = { itemBlock: 0, coin: 0, brick: 0 }) {
    for (let r = 0; r < area.rows; r++) for (let c = 0; c < area.cols; c++) this.drawCell(r, c, area.cells[r]![c]!);
  }

  update(timeMs: number): void {
    for (const a of this.anim) {
      const tick = tickAt(timeMs, a.delayMs);
      if (tick === a.tick) continue;
      a.tick = tick;
      const s = this.atlas.sprite(a.clip, a.first + cycleFrame(tick, a.n, a.startDelay));
      if (s) a.img.setTexture(s.tex, s.frame).setPosition(a.origin.x + s.offX, a.origin.y + s.offY);
    }
  }

  /** Registra una animacion de `start` a `end` (etiquetas) si el clip la tiene. */
  private animate(img: Phaser.GameObjects.Image, clip: string, start: string, end: string, delayMs: number, startDelay: number, ox: number, oy: number): void {
    const f = this.atlas.indexOf(clip, start), e = this.atlas.indexOf(clip, end);
    if (f < 0 || e <= f) return;
    this.anim.push({ img, clip, first: f, n: e - f + 1, delayMs, startDelay, origin: { x: ox, y: oy }, tick: -1 });
  }

  private put(s: Sprite, x: number, y: number, depth: number): Phaser.GameObjects.Image {
    const img = this.scene.add.image(x + s.offX, y + s.offY, s.tex, s.frame).setOrigin(0).setDepth(depth);
    this.objs.push(img);
    return img;
  }

  destroy(): void { for (const o of this.objs) o.destroy(); this.objs = []; this.anim = []; }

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

  private drawCell(r: number, c: number, cell: Cell): void {
    const x = c * TILE, y = r * TILE;
    for (const o of cell) {
      const n = baseName(o.name);
      let s: Sprite | null = null;
      if (n === 'groundNormal' || n === 'groundBlock') {
        const label = groundLabel(n, this.neighbors(r, c, n));
        s = this.atlas.spriteByLabel('GroundThemeMc', label) ?? this.sprite('GroundThemeMc', n === 'groundBlock' ? 'groundBlock' : label);
        if (s) this.put(s, x, y, DEPTH.ground);
      } else if (n === 'groundFlagPoleBlock') {
        s = this.sprite('GroundThemeMc', n); if (s) this.put(s, x, y, DEPTH.ground);
      } else if (n.startsWith('groundPipe') || n.startsWith('groundBillBlaster') || n === 'groundUnbreakableBrick') {
        s = this.atlas.spriteByLabel('SimpleGroundMc', n);
        if (s) this.put(s, x, y, DEPTH.ground); else this.missing.add(`SimpleGroundMc:${n}`);
      } else if (BLOCK_NAMES.has(n)) {
        const clip = n === 'brick' ? 'BrickMc' : 'ItemBlockMc';
        s = this.sprite(clip, n === 'brick' ? 'brick' : 'start');
        if (s) {
          const img = this.put(s, x, y, DEPTH.block);
          if (n === 'itemBlock') this.animate(img, 'ItemBlockMc', 'start', 'end', DEL.SLOWEST, this.delays.itemBlock, x, y);
          else this.animate(img, 'BrickMc', 'brick', 'brickEnd', DEL.SLOWEST, this.delays.brick, x, y);
        }
      } else if (n === 'coin') {
        s = this.sprite('CoinMc', 'start');
        if (s) {
          const img = this.put(s, x + TILE / 2, y + TILE, DEPTH.coin);
          this.animate(img, 'CoinMc', 'start', 'end', DEL.SLOWEST, this.delays.coin, x + TILE / 2, y + TILE);
        }
      } else if (n === 'bushGreen') {
        const bl = this.bushLabel(r, c);
        s = this.sprite('SceneryThemeMc', bl);
        if (s) { const img = this.put(s, x, y, DEPTH.bush); this.animate(img, 'SceneryThemeMc', bl, bl + 'End', DEL.SUPER_SLOWEST, 0, x, y); }
      } else if (this.atlas.indexOf('SceneryMc', n) >= 0) {
        // La bandera cuelga a la izquierda del asta: FlagPole.rcvFlag() hace flag.x = nx - TILE, con nx = celda + TILE/2.
        const fx = n === 'flag' ? x - TILE / 2 : x;
        s = this.atlas.spriteByLabel('SceneryMc', n);
        if (s) { const img = this.put(s, fx, y, DEPTH.scenery); if (n === 'flag') this.animate(img, 'SceneryMc', 'flag', 'flagEnd', DEL.SLOWEST, 0, fx, y); }
      }
    }
  }
}
